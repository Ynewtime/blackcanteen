// Build-time assembly only. Never export the unfiltered sampling research.
import { purchases } from './purchases.ts'
import { reportSales } from './reports.ts'
import { tracing } from './tracing.ts'
import { disclosures } from './disclosures.ts'
import type { Supply } from './schema.ts'
export { reviews } from './reviews.ts'

export const supplies: Supply[] = [...purchases, ...tracing, ...reportSales, ...disclosures]
