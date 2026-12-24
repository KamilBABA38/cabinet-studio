import { cents, parseLength, percent, type Length } from '@studio/units';
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'Use lowercase letters, digits and dashes');

/** Catalog files hold dimensions the way the trade writes them, e.g. `"34 1/2"`. */
const dimension = z.string().transform((text, context): Length => {
  const length = parseLength(text);
  if (length === undefined) {
    context.addIssue({ code: 'custom', message: `Not a length: ${text}` });
    return z.NEVER;
  }
  return length;
});

const positiveDimension = dimension.refine((length) => length > 0, 'Must be greater than zero');

const productSchema = z.strictObject({
  sku: z.string().regex(/^[A-Z0-9][A-Z0-9-]*$/, 'Use uppercase letters, digits and dashes'),
  name: z.string().min(1),
  category: z.enum(['base', 'wall', 'tall']),
  width: positiveDimension,
  height: positiveDimension,
  depth: positiveDimension,
  /** Height of the bottom of the cabinet above the finished floor. */
  elevation: dimension,
  doors: z.int().min(0).max(4),
  drawers: z.int().min(0).max(6),
  listPriceCents: z.int().nonnegative().transform(cents),
});

const doorStyleSchema = z.strictObject({
  id,
  name: z.string().min(1),
  /** Added to the list price of every cabinet, in percent. */
  upchargePercent: z.number().min(0).max(500).transform(percent),
});

const finishSchema = z.strictObject({
  id,
  name: z.string().min(1),
  color: z.string().regex(/^#[0-9a-f]{6}$/),
});

export const catalogSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    id,
    name: z.string().min(1),
    construction: z.enum(['face-frame', 'frameless']),
    doorStyles: z.array(doorStyleSchema).min(1),
    finishes: z.array(finishSchema).min(1),
    products: z.array(productSchema).min(1),
  })
  .superRefine((catalog, context) => {
    reportDuplicates(
      catalog.products.map((product) => product.sku),
      'products',
    );
    reportDuplicates(
      catalog.doorStyles.map((style) => style.id),
      'doorStyles',
    );
    reportDuplicates(
      catalog.finishes.map((finish) => finish.id),
      'finishes',
    );

    function reportDuplicates(keys: readonly string[], path: string): void {
      keys.forEach((key, index) => {
        if (keys.indexOf(key) !== index) {
          context.addIssue({ code: 'custom', path: [path, index], message: `Duplicate: ${key}` });
        }
      });
    }
  });

export type Catalog = z.output<typeof catalogSchema>;
export type Product = Catalog['products'][number];
export type DoorStyle = Catalog['doorStyles'][number];
export type Finish = Catalog['finishes'][number];
export type ProductCategory = Product['category'];

/** Validates untrusted catalog data. Throws a `ZodError` that lists every problem. */
export function parseCatalog(data: unknown): Catalog {
  return catalogSchema.parse(data);
}

export function findProduct(catalog: Catalog, sku: string): Product | undefined {
  return catalog.products.find((product) => product.sku === sku);
}
