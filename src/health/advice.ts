import type { Impact } from './impact.ts'
import { projectName } from './profiles.ts'
import type { ReferenceId } from './references.ts'

// Advice appears only alongside the tests that warrant it. No symptoms or
// exposure can be inferred from a brand, merchant, supplier or test result.
type Advice = { text:string; ref:ReferenceId }
const actions = new Map<string,Advice>([
  ['甲醇',{text:'怀疑甲醇中毒时，请立即到医院就医。症状可能延迟出现，不要等到视力模糊。',ref:'methanol'}],
  ['铅',{text:'如果孩子可能吃过含铅的这批食品，即使没有症状，也请联系儿科医生，说明吃过多少、多久，咨询是否需要查血铅。',ref:'leadChild'}],
  ['亚硝酸盐',{text:'若出现口唇发紫、呼吸困难或意识异常，立即呼叫急救，告知可能接触了亚硝酸盐。',ref:'nitrite'}],
  ['单核细胞增生李斯特氏菌',{text:'吃过该批次后出现发热，并伴乏力或肌肉酸痛，请尽快就医并提及这次进食。孕妇、老人和免疫力较弱者尤其需要留意。',ref:'listeriaCare'}],
  ['克罗诺杆菌属',{text:'婴儿喝过这批奶粉后，如出现拒奶、发热、异常哭闹或精神差，请立即就医，并带上产品信息。',ref:'crono'}],
  ['沙门氏菌',{text:'儿童和老人尤其要留意脱水。出现反复呕吐、喝不进水或尿量明显减少时，请尽快就医。',ref:'salmonella'}],
  ['克伦特罗',{text:'若有明显心悸、胸痛或呼吸困难，请立即呼叫急救并说明进食情况。',ref:'clenbuterol'}],
])

export function adviceFor(item:Impact):Advice|undefined {
  if (item.grade!=='serious') return
  if (item.degree==='pku') return {
    text:'苯丙酮尿症患者需要严格控制苯丙氨酸。若误食含阿斯巴甜的产品，请按医生给出的饮食方案处理，核对摄入量。',
    ref:'aspartame',
  }
  if (item.degree==='breathing') return {
    text:'对亚硫酸盐敏感的人可能出现喘息。若有呼吸困难或喉咙发紧，请立即呼叫急救，尤其是哮喘患者。',
    ref:'sulfite',
  }
  return actions.get(projectName(item.assay[0]))
}
