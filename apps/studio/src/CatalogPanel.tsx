import { WALLS, type Wall } from '@studio/design';
import { formatInches, formatUsd } from '@studio/units';
import { useState } from 'react';
import { SelectField } from './SelectField';
import { catalog, useMessages, useStudio } from './store';

export function CatalogPanel() {
  const t = useMessages();
  const addProduct = useStudio((state) => state.addProduct);
  const [wall, setWall] = useState<Wall>('north');

  return (
    <aside className="panel" aria-label={t.catalog}>
      <h2>{t.catalog}</h2>
      <SelectField
        label={t.addToWall}
        value={wall}
        options={WALLS.map((id) => ({ id, name: t.walls[id] }))}
        onChange={setWall}
      />
      <ul className="products">
        {catalog.products.map((product) => (
          <li key={product.sku}>
            <button
              onClick={() => {
                addProduct(product, wall);
              }}
            >
              <strong>{product.sku}</strong>
              <span>{formatUsd(product.listPriceCents)}</span>
              <small>
                {[product.width, product.height, product.depth]
                  .map((size) => formatInches(size))
                  .join(' × ')}
              </small>
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
