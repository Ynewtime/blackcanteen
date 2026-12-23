import type { ReferenceId } from './references.ts'
import { labelOnly, type Assay } from './assays.ts'

// These are editorial attention labels for a named test, never clinical triage,
// a regulatory risk classification, a probability or a score for a company.
export const grades = {
  serious: '重点关注',
  caution: '需留意',
  indicator: '指标提示',
  unclear: '资料不足',
} as const
export type Grade = keyof typeof grades
export const gradeKeys = Object.keys(grades) as Grade[]
export const gradeNotes:Record<Grade,string> = {
  serious: '在特定剂量、长期摄入或易感人群中，可能出现严重后果，需要特别关注。',
  caution: '有条件性的健康影响，例如过量摄入后的胃肠不适。实际影响取决于吃了多少、吃了多久和个人情况。',
  indicator: '主要反映卫生、品质、营养或标示问题。单凭这项结果无法认定患病，也不能当作合格。',
  unclear: '项目、成分或健康证据不足，暂时无法说明对人的具体影响。',
}
export const asGrade = (g?:string|null):Grade|'' => g && Object.hasOwn(grades,g) ? g as Grade : ''

// Possible severity under the conditions stated by the source. Do not
// upscale this from a lab-to-limit ratio or infer a dose for the reader.
export const degrees = {
  unknown:'现有资料不足，无法判断',
  quality:'单凭这项指标无法判断身体损害',
  selection:'可能影响饮食选择，身体影响因人而异',
  pku:'特定代谢疾病患者需严格控制摄入',
  discomfort:'可能出现不适，轻重取决于摄入量和个人情况',
  infection:'感染后轻重不一，重症可危及生命',
  newborn:'婴儿重症感染可能留下长期损害',
  weak:'免疫功能较弱者感染风险较高',
  development:'长期接触可能造成持久的发育损害',
  accumulated:'长期过量摄入可能造成器官或系统损害',
  liver:'高剂量可致严重肝损伤，长期也有风险',
  preclinical:'仅有动物研究提示，人体影响程度仍不确定',
  cancer:'主要关注长期暴露带来的严重后果',
  organs:'高剂量下可能损害器官或系统功能',
  toxic:'急性中毒时，重症可危及生命',
  exposure:'需结合长期摄入量评估，单次结果无法定轻重',
  poison:'达到中毒剂量时可能需要紧急救治',
  dose:'高剂量下可出现不适，无法从残留量推定轻重',
  sulfa:'因人而异，长期过量摄入可能造成损害',
  sedative:'大剂量时可能严重影响意识状态',
  breathing:'敏感者反应严重时可影响呼吸',
  sensitive:'个人反应差异大，敏感者需特别留意',
} as const
export type Degree = keyof typeof degrees

export type Profile = {
  degree: Degree
  grade: Grade
  headline: string
  effect: string
  detail: string
  refs: readonly ReferenceId[]
}
function note(grade:Grade,degree:Degree,headline:string,effect:string,detail:string,...refs:ReferenceId[]):Profile {
  return {grade,degree,headline,effect,detail,refs}
}

const unspecified = note('unclear','unknown','暂难判断具体影响','项目资料有限，无法判断具体影响',
  '请先对照原通报核实项目、商品和批次。资料不足时不推测症状。')
const pku = note('serious','pku','苯丙酮尿症患者需限量','苯丙酮尿症患者需避免或限制摄入',
  '阿斯巴甜可提供苯丙氨酸。苯丙酮尿症患者代谢这种氨基酸有困难，需按医生给出的饮食方案处理。该提示针对这一特定人群。','aspartame')
const byName = new Map<string,Profile>()
function register(names:string, profile:Profile) {
  for (const key of names.split(' ')) {
    if (byName.has(key)) throw Error('检验项目重复 ' + key)
    byName.set(key,profile)
  }
}

// Microbiology: an indicator count is not identification of a pathogen.
register('菌落总数',note('indicator','quality','提示卫生状况异常','反映卫生状况，未必有致病菌',
  '菌落总数偏高时，食品可能更快变质。它不能告诉你检出的是哪种细菌，也无法预测吃后是否会腹泻。','indicator'))
register('大肠菌群',note('indicator','quality','提示可能存在污染','提示卫生污染，不能据此确认肠道感染',
  '这是一组用于判断污染状况的细菌。检出大肠菌群不能证明存在某种致病性大肠杆菌。','indicator'))
register('霉菌 霉菌和酵母',note('indicator','quality','食品可能变质','食品可能变质，霉菌数不能推算毒素含量',
  '微生物计数可提示卫生或储存问题。部分霉菌会产生毒素，是否含有某种毒素需要相应的检测结果。','indicator','myco'))
register('酵母 嗜渗酵母计数',note('indicator','quality','可能变质或异常发酵','提示变质或异常发酵，可能影响风味',
  '酵母过多可能影响食品的气味、口感和保存。计数结果不能用来推断感染。','yeast'))
register('挥发性盐基氮',note('indicator','quality','鲜度下降，可能变质','提示鲜度下降，可能已经变质',
  '这是判断动物性食品腐败程度的指标。单看这个数值无法识别具体病原体或预测症状。','indicator'))
register('商业无菌',note('indicator','quality','密封食品也可能变质','密封食品仍可能有微生物繁殖、变质',
  '商业无菌涉及在正常储运条件下能否保持微生物安全。此项不合格不能用来断言检出了某种毒素或致病菌。请勿开封试吃。','cans'))
register('螨',note('caution','discomfort','大量食用可致胃肠不适','大量食入可能引起消化道不适',
  '在食糖中检出螨也反映生产、储运卫生问题。检出结果不能说明你吃进了多少。','oxidation'))
register('沙门氏菌',note('serious','infection','可能腹泻、发热或脱水','可引起腹泻、发热，严重时会脱水',
  '感染可伴腹痛、恶心和呕吐。婴幼儿、老人和免疫功能较弱者更需警惕脱水和重症。','salmonella'))
register('单核细胞增生李斯特氏菌',note('serious','infection','孕妇感染可危及胎儿','孕妇感染可能危及胎儿，重症可引起脑膜炎',
  '可出现发热、肌肉酸痛或腹泻。孕妇、新生儿、老人和免疫功能较弱者更易发生侵袭性感染。若吃过对应批次后出现发热并伴有肌肉酸痛或乏力，请尽快就医。','listeria','listeriaCare'))
register('克罗诺杆菌属',note('serious','newborn','婴儿感染可能很严重','小月龄婴儿感染可发生败血症或脑膜炎',
  '尤其留意低月龄和免疫功能受损的婴儿。若喝过对应批次后出现拒奶、发热或精神差，请立即就医。','crono','infant'))
register('铜绿假单胞菌',note('caution','weak','免疫力低者易感染','免疫功能较弱者更容易发生感染',
  '这是条件致病菌，免疫功能较弱者要特别留意。检出该菌不能说明饮用者一定感染。对应批次的水也不要再用于冲调饮品。','water','pseudomonas'))

// Contaminants. Preserve distinctions such as total arsenic vs inorganic arsenic.
register('铅',note('serious','development','儿童神经发育尤其敏感','反复摄入可损害神经系统，儿童发育尤其敏感',
  '铅可在体内蓄积。儿童即使没有明显症状，学习和认知发育也可能受到影响。怀疑孩子吃过含铅的这批食品时，可带产品信息咨询医生。','lead','leadChild'))
register('镉',note('serious','accumulated','长期过量可损伤肾和骨','长期摄入过多可能损害肾脏和骨骼',
  '镉可在体内积累。这里关注反复摄入带来的总暴露，无法依据一次进食判断肾脏受损。','cadmium'))
register('砷',note('unclear','unknown','未列砷的具体形态','通报没有区分砷的形态，难以判断影响',
  '不同形态的砷毒性不同。项目仅写作砷（As）时，不能把检出值当作无机砷的含量，也无法据此推算个人摄入量。','arsenic'))
register('总砷',note('unclear','unknown','砷的形态未明确','总砷未区分形态，难以判断毒性',
  '无机砷的毒性较高，长期摄入过多会损害健康。总砷还包含其他形态，不能把实测值全部当作无机砷。','arsenic'))
register('铬',note('unclear','unknown','铬的形态未明确','不同形态的铬毒性不同，暂难判断具体影响',
  '通报给的是铬含量，未注明各价态的量。不能把该数值直接当作六价铬的摄入量。','chromium'))
register('铝的残留量',note('caution','accumulated','长期过量可能影响骨骼','长期大量摄入可能影响骨骼和神经系统',
  '主要关注膳食中的累计摄入。不同食品吃的量不同，单次样品检验无法判断身体负担或是否患病。','aluminium','alLimits'))
register('黄曲霉毒素B1',note('serious','liver','大量摄入可能损伤肝脏','大量摄入可损伤肝脏，长期暴露增加肝癌风险',
  '短时间摄入很高剂量时可出现严重的肝损害。长期风险取决于实际摄入，无法用一次抽检预测个人是否患癌。','myco'))
register('玉米赤霉烯酮',note('caution','preclinical','人体影响尚不明确','动物研究提示激素和生殖影响',
  '这种霉菌毒素有类似雌激素的作用。动物在高剂量下观察到生殖影响，不能由此断言吃过该食品的人会出现同样后果。','myco'))
register('苯并[a]芘',note('serious','cancer','长期摄入增加致癌风险','可损伤遗传物质，长期摄入会增加致癌风险',
  '关注总摄入量和长期暴露。检测结果不能折算为某个人的患癌概率。','bap'))
register('N-二甲基亚硝胺',note('serious','cancer','长期接触有致癌风险','长期暴露有致癌方面的健康隐患',
  '部分亚硝胺可损伤遗传物质。动物研究观察到肝脏肿瘤，不能由样品浓度推算个人患癌概率。','ndma'))
register('溴酸盐',note('serious','organs','大量摄入可致呕吐','大量摄入可致呕吐，严重时损害肾脏',
  '摄入高剂量可能引起恶心、呕吐和腹痛，重症可累及肾脏和神经系统。检出浓度和个人剂量要分开看。','bromate'))
register('亚硝酸盐',note('serious','toxic','过量可致缺氧、气促','摄入过量可致缺氧、口唇发紫或呼吸困难',
  '亚硝酸盐中毒会妨碍血液输送氧气。若出现口唇发紫、呼吸困难、意识异常等表现，请立即呼叫急救。','nitrite','nitriteSevere'))
register('甲醇',note('serious','toxic','中毒可能损害视力','中毒可损害视力，症状有时会延迟出现',
  '可出现头痛、恶心、视物模糊等。怀疑甲醇中毒时应立即就医，不要等到视力变化。','methanol'))
register('溶剂残留量',note('caution','accumulated','长期高暴露可影响造血','长期高暴露可能影响神经和造血系统',
  '这里指食用植物油加工溶剂的残留。应结合溶剂种类、含量和长期食用量看待，不能仅凭检出推算症状。','solvent'))

// Conditions in the short text are intentional. High-dose pesticide poisonings
// must not be presented as expected outcomes of eating a sampled product.
const pesticide = (...refs:ReferenceId[])=>note('caution','exposure','关注长期摄入量','主要关注长期摄入过多农药残留的影响',
  '风险与农药种类、食用量、体重和摄入频率有关。少量残留通常不会造成急性中毒，仅凭超出限量无法推断具体症状。',...refs,'dose')
register('噻虫胺 噻虫嗪',note('caution','exposure','关注长期摄入量','需留意长期摄入，少量残留通常不致急性中毒',
  '这是新烟碱类杀虫剂。需要关注的是反复食用残留量偏高的食品。通报没有个人摄入量，无法据此预测哪种症状会发生。','neo','dose'))
register('乐果 乙酰甲胺磷 倍硫磷 毒死蜱 氧乐果 氯唑磷 水胺硫磷 甲拌磷 甲胺磷 辛硫磷 丙溴磷',note('serious','toxic','大量摄入可致恶心多汗','大量摄入可引起恶心、多汗，重症可呼吸困难',
  '这是有机磷类农药。急性中毒时可出现头晕、流涎、呕吐等，严重时呼吸困难。样品残留超限不能证明达到了中毒剂量。','phosphate','methamidophos','dose'))
register('克百威',note('serious','poison','中毒可致呕吐、多汗','中毒可致呕吐、多汗、视物模糊',
  '克百威是一种高毒杀虫剂。在足以中毒的剂量下，还可能出现头痛、乏力、流口水等。若怀疑中毒请立即就医。','carb','dose'))
register('涕灭威',note('serious','poison','中毒可致腹痛、无力','摄入中毒剂量可致腹痛、呕吐和肌肉无力',
  '食物中毒事件曾报告出汗、恶心、腹泻及视物模糊。出现疑似中毒表现需及时就医。','aldicarb','dose'))
register('吡虫啉',note('caution','dose','大量接触后可能呕吐','大量接触后可能出现呕吐',
  '含吡虫啉制剂的暴露报告中有人出现意识混乱或呕吐。制剂暴露与日常膳食残留的剂量往往相差很大。','imidacloprid','dose'))
register('啶虫脒',pesticide('diclazuril'))
register('阿维菌素',pesticide('avermectin'))
register('多菌灵',pesticide('fungi'))
register('咪鲜胺和咪鲜胺锰盐',pesticide('prochloraz'))
register('吡唑醚菌酯',pesticide('pyraclostrobin'))
register('草甘膦',pesticide('glyphosate'))
register('氯氟氰菊酯和高效氯氟氰菊酯 溴氰菊酯',pesticide('pyreth'))
register('氯氰菊酯和高效氯氰菊酯',note('caution','dose','大量摄入可致头晕恶心','大量摄入可引起头晕、恶心、呕吐',
  '这类拟除虫菊酯在中毒剂量下可影响神经系统。残留超标本身不能说明吃过的人已中毒。','cypermethrin','dose'))
register('联苯菊酯',note('caution','dose','高剂量可致恶心、腹痛','高剂量下可能出现恶心、腹痛',
  '此类中毒表现见于较高暴露。食品中少量残留一般不会引起急性中毒，要关注反复摄入。','bifenthrin','pyreth'))
register('氟虫腈',note('caution','organs','大量摄入可能损害肝肾','大量摄入可能损伤肝、肾和甲状腺',
  '这是杀虫剂的高剂量效应。单份样品超出残留限量不能说明食用者出现了器官损伤。','fipronil','dose'))
register('五氯酚酸钠',note('serious','accumulated','长期摄入可能损害肝肾','长期摄入可能伤及肝、肾和神经系统',
  '食品动物中禁止使用该物质。长期接触要关注器官损害，不能只靠检出结果判断个人伤害。','pcp','sulfa'))
register('4-氯苯氧乙酸钠',note('unclear','unknown','食用后的影响尚不明确','豆芽生产禁用，尚难判断食用后的具体影响',
  '监管说明指出在豆芽生产中使用该物质的安全性尚无定论。禁用要求本身不能换算为中毒概率。','sprout'))
register('2,4-滴和2,4-滴钠盐 三氯杀螨醇 乙螨唑 双甲脒 噻嗪酮 戊唑醇 氟吗啉 灭蝇胺 烯酰吗啉 甲氨基阿维菌素苯甲酸盐 苯醚甲环唑 除虫脲 氰霜唑 氟唑菌酰胺 氯吡脲',pesticide('risk'))
register('农药残留',note('unclear','unknown','未指明农药种类','未指明农药种类，无法推断具体症状',
  '不同农药的毒性和残留限量差异很大，需核对具体成分与实际摄入量。','risk'))
register('呲唑醚菌酯',note('unclear','unknown','检验项目名称待核','项目名称待核，暂不推断具体影响',
  '沿用原公告用字，未擅自对应到字形相近的农药。请以监管部门进一步说明为准。'))

// Veterinary drug-specific guidance.
register('恩诺沙星 氧氟沙星',note('caution','discomfort','长期过量可致胃肠不适','长期过量摄入可能引起胃肠不适、头晕',
  '属于喹诺酮类抗菌药。长期摄入过量残留时可能出现胃肠道刺激、头痛等，不能据此诊断一次进食后的不适。','antibiotic'))
register('氯霉素',note('serious','organs','高暴露可能影响造血','高暴露可损害骨髓造血功能',
  '氯霉素可引起严重血液系统不良反应。样品中的残留和治疗用药的暴露量不同，单凭检出无法预测贫血。','antibiotic','chloramphenicol'))
register('氟苯尼考',note('caution','exposure','关注长期残留摄入量','需留意长期摄入残留，无法推断具体症状',
  '此项反映兽药残留。长期食用残留超限的食品可能影响健康，不能直接套用氯霉素的健康后果。','antibiotic'))
register('磺胺类 磺胺类总量',note('caution','sulfa','长期过量可能引起过敏','长期过量摄入可能引起过敏或泌尿系统损害',
  '这里关注磺胺类抗菌药的残留总量。具体影响还与药物组成和个人敏感性有关。','sulfa'))
register('甲氧苄啶',note('caution','exposure','长期过量或影响抗菌治疗','长期过量摄入可能影响抗菌治疗效果',
  '需留意长期摄入抗菌药残留带来的耐药问题。单份样品的结果不能说明个人已经发生耐药感染。','sulfa'))
register('呋喃唑酮代谢物',note('caution','discomfort','长期过量可致胃肠不适','长期大量摄入可能引起恶心、呕吐或腹泻',
  '检测代谢物用于追踪兽药残留。食物中的少量残留通常不会造成急性中毒。','aoz','sulfa'))
register('呋喃西林代谢物',note('unclear','unknown','人体影响尚待评估','动物研究提示发育方面的隐患，人体影响待评估',
  '氨基脲在动物研究中影响骨骼等组织发育。人体风险仍有不确定性。氨基脲还可能有其他来源，不能仅据此断言养殖环节用药。','nitro','sem'))
register('甲硝唑',note('caution','discomfort','长期过量可致胃肠不适','长期大量摄入可能引起胃肠不适、口中金属味',
  '应关注反复摄入较高残留量时的消化道和神经系统反应。少量残留通常不会产生急性毒性。','metronidazole'))
register('多西环素',note('caution','discomfort','长期过量可能引起皮疹','长期大量摄入可能出现胃肠不适或皮疹',
  '这是四环素类抗菌药。一般膳食残留和药物治疗时的剂量不同，不能套用服药后的不良反应发生率。','doxycycline'))
register('地西泮',note('serious','sedative','过量可嗜睡，重则昏迷','摄入过多可嗜睡、动作不协调，重症可昏迷',
  '地西泮有镇静作用。个人反应与摄入剂量有关，检出本身不能说明达到镇静或中毒剂量。','sulfa'))
register('地克珠利',note('unclear','unknown','兽药残留影响尚不明确','检出兽药残留，暂难判断具体健康影响',
  '这是一种抗球虫药。仅凭鸡蛋的残留不合格记录，无法可靠推断食用者会出现什么症状。','diclazuril','veterinary'))
register('尼卡巴嗪',note('unclear','unknown','兽药残留影响尚不明确','检出兽药残留，暂难判断具体健康影响',
  '这是一种抗球虫药。仅凭单份不合格记录，无法可靠推断食用者会出现什么症状。','veterinary'))
register('孔雀石绿',note('serious','cancer','水产禁用，长期有隐患','属于水产禁用药物，长期暴露有致癌等健康隐患',
  '孔雀石绿在水产养殖中禁止使用。其代谢物可在体内停留，长期接触存在致癌、致畸等风险，但单次检出无法折算个人患病概率。','veterinary'))
register('克伦特罗',note('serious','toxic','高剂量可致心跳加快','较高剂量可引起心跳加快、手抖和头晕',
  '若吃了含较高残留的肉制品，还可能出现头痛、紧张等反应。出现明显心悸、胸痛或呼吸困难时应紧急就医。','clenbuterol','emergency'))

// Food additives. Product-specific labelling takes precedence below.
register('二氧化硫 二氧化硫残留 二氧化硫残留量',note('serious','breathing','敏感者可能呼吸困难','敏感者少量摄入也可能喘息或呼吸困难',
  '对亚硫酸盐敏感的人可能出现支气管收缩，哮喘患者尤其需要留意。若出现喘不过气或喉咙发紧，请立即呼叫急救。','sulfite','help'))
register('柠檬黄',note('caution','sensitive','敏感者可能瘙痒','少数敏感者可能出现瘙痒或荨麻疹',
  '柠檬黄是一种食用色素。个别敏感者还可能出现哮喘样反应。此类反应不能仅按样品含量高低来判断。','tartrazine','color'))
register('亮蓝 喹啉黄 日落黄 胭脂红 苋菜红 诱惑红 酸性红',note('caution','sensitive','色素敏感者可能过敏','对食用色素敏感的人需留意过敏反应',
  '食用色素引起的过敏反应报告较少。不同色素和个人反应有差异，使用范围或限量不合规不能直接说明会出现过敏。','color','add'))
register('相同色泽着色剂混合使用时各自用量占其最大使用量的比例之和',note('indicator','quality','色素合计用量不合规','多种色素的合计用量不符合要求',
  '这里比较的是各色素实际用量占允许用量的比例之和，不能据此判断每种色素都超限，也不能用来预测过敏程度。','color','add'))
register('山梨酸及其钾盐',note('caution','exposure','长期过量或增加肝肾负担','长期过量摄入可能增加肝肾负担',
  '这是防腐剂。主要关注长期过量摄入的影响，不能由一次抽检认定器官受损。','preservatives','preservativeLimits'))
register('苯甲酸及其钠盐',note('caution','exposure','长期过量或增加肝肾负担','长期过量摄入可能增加肝肾代谢负担',
  '这类防腐剂有规定的使用范围和限量。是否会影响健康，还取决于实际食用量和长期摄入情况。','preservatives','preservativeLimits'))
register('脱氢乙酸及其钠盐',note('caution','discomfort','长期过量可致胃肠不适','长期过量摄入可能引起恶心、腹痛或腹泻',
  '这是防腐剂。某一类食品中不允许使用，与已经摄入足以引起不适的剂量是两个不同的问题。','preservatives','add'))
register('防腐剂混合使用时各自用量占其最大使用量的比例之和 防腐剂混用比例',note('indicator','quality','混用比例难以推断伤害','混用比例不能直接推算身体影响',
  '这里把多种防腐剂用量与各自上限的比值相加。数值反映混合使用是否合规，不能说明每种都超标，或伤害会增加几倍。','preservativeLimits','add'))
register('纳他霉素',note('caution','exposure','关注防腐剂总摄入量','需留意防腐剂总摄入量，难以预测具体症状',
  '这项检测涉及防腐剂的使用限量。个人实际摄入还与食用量、食用频率有关。','preservativeLimits','add'))
register('糖精钠',note('caution','discomfort','长期过量可能影响食欲','长期过量摄入可能影响消化吸收和食欲',
  '糖精钠是一种甜味剂。这里关注长期过量摄入，不宜把单次食用与具体不适直接联系起来。','saccharin','add'))
register('甜蜜素',note('caution','accumulated','长期过量或影响肝脏','长期过量摄入可能影响肝脏和神经系统',
  '这种甜味剂有规定的使用范围和用量。需结合实际摄入量评估，不能仅凭不合格判定个人中毒。','cyclamate','add'))
register('三氯蔗糖 纽甜 安赛蜜',note('caution','exposure','关注甜味剂长期摄入量','需关注长期甜味剂摄入量，不能推断急性症状',
  '评估甜味剂需结合具体成分、体重和每天的摄入量。样品检验的使用要求与一个人每日可摄入的量含义不同。','aspartame','add'))
register('阿斯巴甜',pku)
register('乙基麦芽酚',note('caution','discomfort','过量可致头痛、恶心','过量摄入可能引起头痛、恶心或呕吐',
  '该成分用于增加香味。某类食品禁止添加时，即使量小也可能被判不合格，不能据此认定中毒。','maltol'))
register('亚铁氰化钾/亚铁氰化钠',note('indicator','quality','涉及抗结剂使用','涉及抗结剂使用，不能据此认定氰化物中毒',
  '亚铁氰化物与游离氰化物的性质不同。请按此类食品的检验要求看待结果。','salt','add'))
register('过氧化苯甲酰',note('indicator','quality','涉及面粉禁用的增白剂','涉及面粉禁用的增白剂，不能推断具体症状',
  '原公告因已无工艺必要性撤销使用许可。不能据此判断食用者是否中毒。此项与油脂的过氧化值不同。','flour'))
register('瓜尔胶 乙二胺四乙酸二钠',note('indicator','quality','添加剂使用不符合要求','添加剂使用不符，单凭检出难以判断身体反应',
  '判断健康影响需要结合具体使用量、食用量和摄入频率。某种食品的使用限制不能直接当作中毒剂量。','add'))

// Deterioration, composition, nutritional quality and labelling.
register('过氧化值',note('caution','discomfort','油脂氧化可致胃肠不适','油脂已氧化，食用后可能肠胃不适或腹泻',
  '过氧化值反映油脂的氧化程度。氧化严重时需留意消化道不适，这项数值无法说明个人症状的严重程度。','oxidation'))
register('酸价 酸值',note('caution','discomfort','油脂可能酸败','油脂可能酸败，过量食用可致恶心、呕吐',
  '酸价反映油脂中的游离脂肪酸含量。油脂酸败可能影响风味，食用较多时可能有胃肠反应。','oxidation'))
register('酒精度',note('indicator','selection','可能误判酒精摄入量','实际酒精含量有偏差，可能误判饮酒量',
  '需结合酒量与实际酒精度判断摄入量。酒精度偏差与甲醇不合格属于不同项目。','alcohol'))
register('糖',note('indicator','selection','可能低估糖摄入量','可能低估糖摄入量，控糖人群尤其要留意',
  '这份样品的糖含量未达到「无糖」的标示要求。控制糖摄入时应对照实测值和食用份量，不能只看包装宣称。','sugar','label'))
register('标签',note('indicator','selection','可能影响忌口选择','标签信息不准确，可能影响选购和忌口判断',
  '请核对通报列出的具体标示问题。标签不合格本身不能说明成分超量或会发生中毒。','claim','label'))
register('检出鸡源性成分',note('indicator','selection','肉类成分影响忌口选择','实际肉类成分可能影响忌口或饮食选择',
  '该项说明检测到鸡源性成分。需要回避鸡肉的人应留意，检出成分本身不能说明存在致病菌。','label'))
register('乳酸菌数',note('indicator','quality','乳酸菌数量未达要求','乳酸菌数量未达要求，可能影响产品预期',
  '检测的是指定菌种的数量。数量不足和检出致病菌是不同的检验结论。','label'))
register('维生素A 维生素B1 维生素B2 维生素B6 每100g产品含维生素B6 维生素B12 维生素C 维生素D 维生素D3 维生素E 硒 叶酸 胆碱 泛酸 烟酸 钙 钠 铁 铜 锌 蛋白质 脂肪 二十二碳六烯酸 亚油酸 亚麻酸 左旋肉碱 牛磺酸',note('indicator','selection','营养摄入可能不符预期','实际营养摄入可能偏离预期',
  '营养成分偏高或偏低，可能影响按标签安排的膳食。尤其是长期依赖特定配方时，请核对每日用量，必要时向医生或营养师咨询。','nutrition','label'))
register('各种食用植物油的比例 山嵛酸 棕榈酸 硬脂酸',note('indicator','selection','油脂组成可能影响选购','油脂组成与要求不符，可能影响膳食选择',
  '这类指标反映油脂组成。单凭成分比例不符不能认定存在有毒物质。','label','claim'))
register('总三萜 咖啡因 茶多酚',note('indicator','selection','摄入量可能不符预期','成分含量未达要求，实际摄入可能偏离预期',
  '需要对照通报中的成分要求和实测结果，不能单凭不合格推断过量或中毒。','label','claim'))
register('氯化钙',note('indicator','quality','添加剂含量不符','添加剂本身的含量不符，无法推断摄入量',
  '这里检验的是食品添加剂本身的氯化钙含量。要估算吃进多少，还需要成品中的实际添加量和食用量。','add'))
register('总灰分',note('indicator','quality','无机物总量偏离要求','总灰分反映无机物总量，无法区分具体成分',
  '总灰分只能粗略反映无机物总量。判断某种金属是否超标，需单独核对该金属的检验结果。','ash'))
register('水分 干燥失重',note('indicator','quality','可能影响储存稳定性','可能影响储存稳定性，不能据此认定感染',
  '水分相关指标不合格可能影响产品品质。是否已经发生微生物污染，需要查看相应的检测结果。','claim','indicator'))
register('电导率 界限指标-偏硅酸 耗氧量 锶',note('indicator','quality','饮用水理化指标异常','饮用水理化指标异常，难以推断具体症状',
  '需结合这类水的品质和成分要求理解。不能由这一项推断检出某种病原体或有毒物质。','claim'))
register('不挥发酸 总酸 酸度 氨基酸态氮 铵盐 全氮 谷氨酸钠 呈味核苷酸二钠 氯化物',note('indicator','quality','可能影响成分或风味','主要影响成分或风味，不能推断中毒',
  '这些是评估产品组成或品质的指标。单凭这项未达要求，无法预测食用后会有什么症状。','quality','claim'))
register('二氧化碳气容量 不溶于水杂质 总糖分 还原糖分 色值 果糖和葡萄糖 蔗糖 蔗糖分 麦芽糖含量',note('indicator','quality','品质或成分有偏差','产品品质或成分有偏差，无法推断身体不适',
  '按所列产品要求核对这项结果。质量指标与毒理指标含义不同，不能用它推断个人会否中毒。','claim'))
register('相关项目 项目未披露',unspecified)

// Match whole normalized names only. Never use partial matches such as 铅/氯/螨.
export const projectName = (input:string) => input.normalize('NFKC').split('(')[0].replace(/\s/g,'')
export function profileFor(a:Assay):Profile {
  const name=projectName(a[0])
  if (name==='标签' && a[1]?.includes('阿斯巴甜')) return {
    ...pku, effect:'漏标阿斯巴甜，苯丙酮尿症患者需特别留意',
  }
  if (labelOnly(a[4]) && name!=='糖' && name!=='酒精度') return note('indicator','selection','可能误判成分或摄入量',
    '按包装选购时，可能误判成分或摄入量',
    a[4]==='within' ? '实测值在所列数值范围内，但没有满足明示要求。请对照实测结果核对成分或营养摄入。'
    : '通报列出的是产品明示要求。不能由标签不符推断超过国家标准限量。','label','claim')
  return byName.get(name) ?? unspecified
}

export function hasProfile(project:string) {
  return byName.has(projectName(project))
}
