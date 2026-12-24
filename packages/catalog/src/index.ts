import sampleData from './sample-catalog.json';
import { parseCatalog, type Catalog } from './schema';

export * from './schema';

/** Invented products for development and tests. Not a real manufacturer's line or prices. */
export const sampleCatalog: Catalog = parseCatalog(sampleData);
