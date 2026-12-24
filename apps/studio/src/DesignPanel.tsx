import { findIssues, WALLS, type LayoutIssue, type Room } from '@studio/design';
import { createQuote } from '@studio/quote';
import { formatUsd, inches, percent } from '@studio/units';
import { LengthField } from './LengthField';
import { SelectField } from './SelectField';
import { catalog, useDesign, useMessages, useStudio } from './store';

const SMALLEST_ROOM = inches(12);
/** Tax rates depend on the job's location; entering them is a roadmap item. */
const NO_TAX = percent(0);

export function DesignPanel() {
  return (
    <aside className="panel">
      <SelectionSection />
      <RoomSection />
      <IssuesSection />
      <QuoteSection />
    </aside>
  );
}

function SelectionSection() {
  const t = useMessages();
  const design = useDesign();
  const run = useStudio((state) => state.run);
  const selectedId = useStudio((state) => state.selectedId);
  const selected = design.placements.find(({ id }) => id === selectedId);

  return (
    <section aria-label={t.selection}>
      <h2>{t.selection}</h2>
      {selected ? (
        // The key resets half-typed input when another cabinet is selected.
        <div key={selected.id}>
          <p>
            <strong>{selected.sku}</strong>
          </p>
          <SelectField
            label={t.wall}
            value={selected.wall}
            options={WALLS.map((id) => ({ id, name: t.walls[id] }))}
            onChange={(wall) => {
              run({ type: 'move-placement', id: selected.id, wall, offset: selected.offset });
            }}
          />
          <LengthField
            label={t.offset}
            value={selected.offset}
            onChange={(offset) => {
              run({ type: 'move-placement', id: selected.id, wall: selected.wall, offset });
            }}
          />
          <button
            onClick={() => {
              run({ type: 'remove-placement', id: selected.id });
            }}
          >
            {t.remove}
          </button>
        </div>
      ) : (
        <p>{t.nothingSelected}</p>
      )}
    </section>
  );
}

function RoomSection() {
  const t = useMessages();
  const { room, doorStyleId, finishId } = useDesign();
  const run = useStudio((state) => state.run);
  const dimensions: readonly (keyof Room)[] = ['width', 'depth', 'height'];

  return (
    <section aria-label={t.room}>
      <h2>{t.room}</h2>
      {dimensions.map((dimension) => (
        <LengthField
          key={dimension}
          label={t[dimension]}
          value={room[dimension]}
          min={SMALLEST_ROOM}
          onChange={(value) => {
            run({ type: 'set-room', room: { ...room, [dimension]: value } });
          }}
        />
      ))}
      <SelectField
        label={t.doorStyle}
        value={doorStyleId}
        options={catalog.doorStyles}
        onChange={(id) => {
          run({ type: 'set-door-style', doorStyleId: id });
        }}
      />
      <SelectField
        label={t.finish}
        value={finishId}
        options={catalog.finishes}
        onChange={(id) => {
          run({ type: 'set-finish', finishId: id });
        }}
      />
    </section>
  );
}

function IssuesSection() {
  const t = useMessages();
  const design = useDesign();
  const issues = findIssues(design, catalog);
  const skuOf = (id: string) => design.placements.find((item) => item.id === id)?.sku ?? id;

  const describe = (issue: LayoutIssue): string => {
    switch (issue.code) {
      case 'unknown-product':
        return t.issueUnknownProduct(skuOf(issue.placementId));
      case 'outside-room':
        return t.issueOutsideRoom(skuOf(issue.placementId));
      case 'overlap':
        return t.issueOverlap(skuOf(issue.placementId), skuOf(issue.otherId));
    }
  };

  return (
    <section aria-label={t.issues}>
      <h2>{t.issues}</h2>
      {issues.length === 0 ? (
        <p>{t.noIssues}</p>
      ) : (
        <ul className="issues">
          {issues.map((issue) => (
            <li key={JSON.stringify(issue)}>{describe(issue)}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

function QuoteSection() {
  const t = useMessages();
  const quote = createQuote(useDesign(), catalog, NO_TAX);

  return (
    <section aria-label={t.quote}>
      <h2>{t.quote}</h2>
      {quote.lines.length === 0 ? (
        <p>{t.emptyQuote}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>{t.quantity}</th>
              <th>{t.item}</th>
              <th className="amount">{t.price}</th>
            </tr>
          </thead>
          <tbody>
            {quote.lines.map((line) => (
              <tr key={line.sku}>
                <td>{line.quantity}</td>
                <td>{line.sku}</td>
                <td className="amount">{formatUsd(line.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2}>{t.subtotal}</th>
              <td className="amount" data-testid="subtotal">
                {formatUsd(quote.subtotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      )}
      {quote.unpricedSkus.length > 0 && (
        <p className="warning">{t.unpriced(quote.unpricedSkus.join(', '))}</p>
      )}
    </section>
  );
}
