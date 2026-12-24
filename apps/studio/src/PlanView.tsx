import { findIssues, placedCabinets, type Wall } from '@studio/design';
import { formatInches, toInches } from '@studio/units';
import { catalog, useDesign, useMessages, useStudio } from './store';

const MARGIN = 14;

/** Moves floor cabinets' labels out from under the 12" deep wall cabinets above them. */
const LABEL_SHIFT = 6;
const INTO_ROOM: Record<Wall, readonly [x: number, y: number]> = {
  north: [0, 1],
  east: [-1, 0],
  south: [0, -1],
  west: [1, 0],
};

/** Top view, drawn in inches with north up. Wall cabinets are dashed, as on trade drawings. */
export function PlanView() {
  const design = useDesign();
  const t = useMessages();
  const select = useStudio((state) => state.select);
  const selectedId = useStudio((state) => state.selectedId);

  const { room } = design;
  const width = toInches(room.width);
  const depth = toInches(room.depth);
  const problemIds = new Set(
    findIssues(design, catalog).flatMap((issue) =>
      issue.code === 'overlap' ? [issue.placementId, issue.otherId] : [issue.placementId],
    ),
  );
  // Draw from the floor up so wall cabinets stay visible and clickable above base cabinets.
  const cabinets = placedCabinets(design, catalog).sort((a, b) => a.box.minZ - b.box.minZ);

  return (
    <svg
      className="plan"
      role="group"
      aria-label={t.viewPlan}
      viewBox={[-MARGIN, -MARGIN, width + MARGIN * 2, depth + MARGIN * 2].join(' ')}
      onClick={() => {
        select(undefined);
      }}
    >
      <rect className="plan-room" width={width} height={depth} />
      <text className="plan-dimension" x={width / 2} y={-6}>
        {formatInches(room.width)}
      </text>
      <text className="plan-dimension" transform={`translate(-6 ${String(depth / 2)}) rotate(-90)`}>
        {formatInches(room.depth)}
      </text>
      {cabinets.map(({ placement, product, box }) => {
        const x = toInches(box.minX);
        const y = toInches(box.minY);
        const boxWidth = toInches(box.maxX) - x;
        const boxDepth = toInches(box.maxY) - y;
        const shift = product.category === 'wall' ? 0 : LABEL_SHIFT;
        const [shiftX, shiftY] = INTO_ROOM[placement.wall];
        const classes = [
          'plan-cabinet',
          product.category,
          placement.id === selectedId ? 'selected' : '',
          problemIds.has(placement.id) ? 'problem' : '',
        ];
        return (
          <g
            key={placement.id}
            className={classes.join(' ')}
            role="button"
            tabIndex={0}
            aria-label={`${product.sku}, ${t.walls[placement.wall]}`}
            aria-pressed={placement.id === selectedId}
            onClick={(event) => {
              event.stopPropagation();
              select(placement.id);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              select(placement.id);
            }}
          >
            <rect x={x} y={y} width={boxWidth} height={boxDepth} />
            <text x={x + boxWidth / 2 + shift * shiftX} y={y + boxDepth / 2 + shift * shiftY}>
              {product.sku}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
