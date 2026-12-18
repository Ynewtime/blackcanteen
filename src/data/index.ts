import { suppliers as base, intermediaries as via, retiredIds as retired } from './legacy.ts'
import { additionalSuppliers, additionalIntermediaries } from './national.ts'

export const reviewedOn = '2026-12-18'
export const suppliers = [...base, ...additionalSuppliers]
export const intermediaries: typeof via = { ...via, ...additionalIntermediaries }
export const retiredIds = retired
