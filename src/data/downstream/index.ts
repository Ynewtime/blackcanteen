import { supplies as original, reviews as originalReviews } from './legacy.ts'
import { additionalSupplies, additionalReviews } from '../national.ts'

export const supplies = [...original, ...additionalSupplies]
export const reviews = [...originalReviews, ...additionalReviews]
