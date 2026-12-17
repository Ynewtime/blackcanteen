import { chaqi, husi, jinrui, senang, tianyang } from './dining.ts'
import { furun, huakang } from './furun.ts'
import { chuanniufu, mingyang, shufuxiang } from './processing.ts'
import { dingyuan, fuluosida, haitianxia, hema, hongxuan, qiming, siqixiang, tianyuan, wujia, xunxin, yanglin } from './sampling.ts'
import type { Supplier } from './schema.ts'
import { addRegionalRecords, chudaniang } from './regional.ts'
import { jilin } from './jilin.ts'
import { procurement } from './procurement.ts'
import { shenzhen } from './shenzhen.ts'

export const reviewedOn = '2026-12-17'

// Older records remain in the source. Public samples and documented trade are projected separately in index.ts and downstream/.
export const sourceSuppliers: Supplier[] = [
  furun, husi, chaqi, shufuxiang, qiming, chuanniufu,
  hema, hongxuan, wujia, tianyang, senang, xunxin,
  dingyuan, fuluosida, huakang, jinrui, siqixiang, mingyang,
  yanglin, haitianxia, tianyuan, ...shenzhen, ...procurement, chudaniang, ...jilin,
].map(addRegionalRecords)
