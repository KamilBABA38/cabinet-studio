import { lengthFromNanometres } from '@studio/units';
import { z } from 'zod';
import { WALLS, type DesignDocument } from './document';

const nanometres = z.int().transform(lengthFromNanometres);
const positiveNanometres = z.int().positive().transform(lengthFromNanometres);

/** Bump `formatVersion` and add a migration whenever the saved shape changes. */
const designFileSchema = z.strictObject({
  format: z.literal('cabinet-studio-design'),
  formatVersion: z.literal(1),
  design: z.strictObject({
    name: z.string(),
    catalogId: z.string(),
    doorStyleId: z.string(),
    finishId: z.string(),
    room: z.strictObject({
      width: positiveNanometres,
      depth: positiveNanometres,
      height: positiveNanometres,
    }),
    placements: z
      .array(
        z.strictObject({
          id: z.string().min(1),
          sku: z.string(),
          wall: z.enum(WALLS),
          offset: nanometres,
        }),
      )
      .refine((items) => new Set(items.map(({ id }) => id)).size === items.length, {
        error: 'Placement ids must be unique',
      }),
  }),
});

export function serializeDesign(design: DesignDocument): string {
  const file = { format: 'cabinet-studio-design', formatVersion: 1, design };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Reads a saved design. Throws when the text is not JSON or not a valid design file. */
export function deserializeDesign(text: string): DesignDocument {
  return designFileSchema.parse(JSON.parse(text)).design;
}
