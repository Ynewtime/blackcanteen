import type { Supply } from './schema.ts'

export const disclosures: Supply[] = [
  {
    id: "qiaogeng",
    name: "海底捞",
    full: "海底捞",
    kind: "餐饮",
    place: "",
    product: "客家水咸菜等腌菜产品",
    state: "history",
    when: "2026-05-13",
    basis: "当时直供披露",
    note: "寻乌县政府在车间走访报道中点名该品牌为当时的直供客户。未公开采购主体、具体门店、批次或合同有效期。",
    refs: [
      {
        publisher: "寻乌县人民政府",
        title: "深耕绿色发展 打造圳品高地",
        url: "https://www.xunwu.gov.cn/xwxrmzf/c103705/202605/f255e04517e74208a42ab4dd6b6f9a6f.shtml",
        date: "2026-05-13",
        locator: "巧耕人家车间报道，负责人赵一麟访谈后「如今，巧耕人家的产品」段"
      },
      {
        publisher: "深圳市乡村振兴和协作交流局",
        title: "市乡村振兴促进会赴赣州考察现代农业合作项目",
        url: "https://xczxhxzjlj.sz.gov.cn/gkmlpt/content/12/12377/post_12377102.html",
        date: "2025-09-12",
        locator: "「在寻乌县」段中提及海底捞的部分"
      }
    ],
    timing: "statement"
  },
  {
    id: "qiaogeng",
    name: "探鱼",
    full: "探鱼",
    kind: "餐饮",
    place: "",
    product: "客家水咸菜等腌菜产品",
    state: "history",
    when: "2026-05-13",
    basis: "当时直供披露",
    note: "寻乌县政府在车间走访报道中点名该品牌为当时的直供客户。未公开采购主体、具体门店、批次或合同有效期。",
    refs: [
      {
        publisher: "寻乌县人民政府",
        title: "深耕绿色发展 打造圳品高地",
        url: "https://www.xunwu.gov.cn/xwxrmzf/c103705/202605/f255e04517e74208a42ab4dd6b6f9a6f.shtml",
        date: "2026-05-13",
        locator: "巧耕人家车间报道，负责人赵一麟访谈后「如今，巧耕人家的产品」段"
      }
    ],
    timing: "statement"
  },
  {
    id: "qiaogeng",
    name: "盒马鲜生（上海盒马物联网）",
    full: "上海盒马物联网有限公司",
    sample: { target:'hema-gz', date:'2026-01-23', role:'handled' },
    kind: "商超",
    place: "上海",
    product: "炒酸菜",
    state: "history",
    when: "",
    basis: "经销",
    note: "总局列明该批炒酸菜的经销企业。2025 年 9 月 12 日深圳考察资料另提及盒马鲜生为合作品牌，未给出这家公司的末次采购日期。",
    refs: [
      {
        publisher: "国家市场监管总局",
        date: "2026-01-23",
        title: "关于48批次食品抽检不合格情况的通报",
        url: "https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/spcjs/art/2026/art_8b3a41a2c5d940228439667936a19644.html",
        locator: "第二十五项、附件 10 序号 1，抽样编号 GBJ25000000002630070ZX"
      },
      {
        publisher: "红星新闻（凤凰网转载）",
        title: "盒马炒酸菜多地暂时下架，生产商回应产能问题",
        url: "https://news.ifeng.com/c/8hQGcQYf87c",
        date: "2025-03-03",
        locator: "包装所列经销、生产企业及生产商答复"
      },
      {
        publisher: "深圳市乡村振兴和协作交流局",
        title: "市乡村振兴促进会赴赣州考察现代农业合作项目",
        url: "https://xczxhxzjlj.sz.gov.cn/gkmlpt/content/12/12377/post_12377102.html",
        date: "2025-09-12",
        locator: "「在寻乌县」段中提及盒马鲜生的部分，仅作品牌合作背景"
      }
    ],
    timing: "unknown",
    context: "经销批次 2025-02-13"
  },
  {
    id: "hongxuan",
    name: "大润发（康成投资）",
    full: "康成投资（中国）有限公司",
    kind: "商超",
    place: "",
    product: "鸡蛋",
    state: "history",
    when: "2020-03-19",
    basis: "保供报道",
    note: "《国际家禽》报道点名供货关系。高鑫零售曾在供应商专栏介绍合作，赢时胜的审核回复也列明鸡蛋销售。此处采用保供报道日期。",
    refs: [
      {
        publisher: "《国际家禽》（河南畜牧兽医信息网转载）",
        title: "家禽企业复工和保供情况",
        url: "https://www.hnxmsyzz.com/mobile/index.php?itemid=8856&moduleid=21",
        date: "2020-03-19",
        locator: "「鸿轩农业」小节，点名大润发、永辉、盒马"
      },
      {
        publisher: "赢时胜（巨潮资讯）",
        title: "发行股票审核问询函核查回复报告（二次修订稿）",
        url: "https://static.cninfo.com.cn/finalpage/2020-09-21/1208465290.PDF#page=37",
        date: "2020-09-21",
        locator: "问题 1（2）江苏鸿轩业务背景、问题 1（6）第 2-37 页「主要客户偿债能力、回款情况」"
      },
      {
        publisher: "高鑫零售（香港交易所）",
        title: "2018 年环境、社会及管治报告",
        url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2019/0620/ltn20190620398_c.pdf#page=18",
        date: "2019-06-20",
        locator: "第 18 页「聚焦供应商」，直接列名江苏鸿轩生态农业有限公司"
      },
      {
        publisher: "赢时胜（巨潮资讯）",
        title: "2026 年第三季度报告",
        url: "https://static.cninfo.com.cn/finalpage/2026-10-26/1225619857.PDF#page=6",
        date: "2026-10-26",
        locator: "第三部分「其他重要事项」鸿轩案件和重整进度"
      }
    ],
    timing: "statement"
  },
  {
    id: "hongxuan",
    name: "永辉超市",
    full: "永辉超市",
    kind: "商超",
    place: "",
    product: "鸡蛋",
    state: "history",
    when: "2020-03-19",
    basis: "保供报道",
    note: "行业报道将鸿轩列为永辉的鸡蛋供应商，未列具体门店或送货日期。",
    refs: [
      {
        publisher: "《国际家禽》（河南畜牧兽医信息网转载）",
        title: "家禽企业复工和保供情况",
        url: "https://www.hnxmsyzz.com/mobile/index.php?itemid=8856&moduleid=21",
        date: "2020-03-19",
        locator: "「鸿轩农业」小节，点名大润发、永辉、盒马"
      }
    ],
    timing: "statement"
  },
  {
    id: "hongxuan",
    name: "盒马",
    full: "盒马",
    kind: "商超",
    place: "",
    product: "鸡蛋",
    state: "history",
    when: "2020-03-19",
    basis: "保供报道",
    note: "行业报道将鸿轩列为盒马的鸡蛋供应商。只确认当时的品牌关系，未披露具体门店、配送日期或此后的合同期限。",
    refs: [
      {
        publisher: "《国际家禽》（河南畜牧兽医信息网转载）",
        title: "家禽企业复工和保供情况",
        url: "https://www.hnxmsyzz.com/mobile/index.php?itemid=8856&moduleid=21",
        date: "2020-03-19",
        locator: "「鸿轩农业」小节，点名大润发、永辉、盒马"
      }
    ],
    timing: "statement"
  },
  {
    id: "xunxin",
    name: "杭州涓选安吉递铺分公司（盒马旗下）",
    full: "杭州涓选网络科技有限公司安吉递铺分公司",
    sample: { target:'juanxuan-anji', date:'2026-01-16', role:'tested' },
    kind: "商超",
    place: "浙江 · 湖州 · 安吉县",
    product: "荷兰豆",
    state: "history",
    when: "",
    basis: "确认采购",
    note: "浙江省通告明确写明该分公司向迅鑫采购。9 月 10 日是附件的生产日期或批号，未单列采购日，也无从推断盒马其他门店的进货来源。",
    refs: [
      {
        publisher: "浙江省市场监管局",
        date: "2026-01-16",
        title: "食品安全监督抽检信息通告 2026 年第 1 期 · 第三部分第 1 项",
        url: "https://zjamr.zj.gov.cn/art/2026/1/16/art_1228969898_59050832.html",
        locator: "第三部分第（一）项，明确采购来源"
      },
      {
        publisher: "中国质量新闻网（新浪财经转载）",
        title: "浙江省食品安全监督抽检信息通告（2026 年第 1 期）",
        date: "2026-01-19",
        url: "https://finance.sina.com.cn/jjxw/2026-01-19/doc-inhhvmxv8001412.shtml",
        locator: "第三部分第（一）项、食用农产品表第 1 行"
      },
      {
        publisher: "南方网（南方+）",
        title: "盒马相关门店抽检通报梳理",
        url: "https://news.southcn.com/node_08203b6b14/da281e2d12.shtml",
        date: "2026-06-24",
        locator: "「今年6月」及「此外，1月16日」段，交代杭州涓选与盒马的关系"
      }
    ],
    timing: "unknown",
    context: "生产日期或批号 2025-09-10"
  },
  {
    id: "siqixiang",
    name: "良品铺子",
    full: "湖北良品铺子食品工业有限公司",
    kind: "其他",
    place: "湖北 · 武汉 · 东西湖区",
    product: "手撕牛肉（五香味），计量称重",
    when: "",
    basis: "委托生产",
    state: "history",
    note: "公开表格列明委托企业和生产商，只能确认这一产品的委托关系。未披露实际交货日或代工合同期限。",
    refs: [
      {
        publisher: "四川省市场监管局",
        date: "2024-09-12",
        title: "2024 年第 19 号监督抽检信息 · 附件 2",
        url: "https://scjgj.sc.gov.cn/scsjgj/c104536/2024/9/12/917889760c7e4eb2acdef3a78b038105/files/%E9%99%84%E4%BB%B62-%E5%90%88%E6%A0%BC-2024%E5%B9%B419%E5%8F%B7%E9%A3%9F%E5%93%81%E6%8A%BD%E6%A3%80%E4%BF%A1%E6%81%AF.pdf#page=28",
        locator: "附件 2 第 28 页，序号 280，明确列出委托方和生产商"
      },
      {
        publisher: "四川省市场监管局（广汉市政府转载）",
        title: "2024 年第 19 号监督抽检信息",
        url: "https://www.guanghan.gov.cn/wcm.files/upload/GKghs/202409/20240918164259379002.pdf#page=28",
        date: "2024-09-12",
        locator: "附件 2 第 28 页，序号 280，明确列出委托方和生产商"
      }
    ],
    timing: "unknown",
    context: "委托生产批次 2024-06-22"
  },
  {
    id: "yanglin",
    name: "大润发武汉江汉超市",
    full: "武汉大润发江汉超市发展有限公司",
    sample: { target:'rt-jianghan', date:'2018-10-22', role:'tested' },
    kind: "商超",
    place: "湖北 · 武汉 · 江汉区",
    product: "上海青（普通白菜）",
    state: "history",
    when: "",
    basis: "监管确认配送",
    note: "总局附件在备注中点名供货商和下游商超。只确认这批上海青的供货关系，未列明具体送货日。",
    refs: [
      {
        publisher: "国家市场监管总局（中国政府网）",
        title: "2018 年第 35 号通告附件 6 食用农产品抽检信息",
        url: "https://www.gov.cn/fuwu/2018-10/17/5331488/files/68d49db4fbfc4a5a9fcbb3f8b8765604.xlsx",
        date: "2018-10-22",
        locator: "序号 3，工作表第 10 行，抽样编号 GC18000000005130415，明列供货商"
      },
      {
        publisher: "国家市场监管总局 · 中国政府网",
        date: "2018-10-22",
        title: "市场监管总局通告 39 批次食品不合格情况",
        url: "https://app.www.gov.cn/govdata/gov/201810/22/430953/article.html",
        locator: "第十五项，供货来源和销售方"
      }
    ],
    context: "2018 年通告",
    timing: "unknown"
  },
  {
    id: "haitianxia",
    name: "永辉超市成都双楠店",
    full: "永辉超市成都双楠店",
    kind: "商超",
    place: "四川 · 成都 · 武侯区",
    product: "水鳕鱼（整条）切片",
    state: "history",
    when: "2018-12-05",
    basis: "供货确认",
    note: "记者在双楠店核对了合格证和出厂检验报告，次日供方销售负责人确认提供了该报告。只限当时的切片产品，与杭州家乐福的带鱼段分开。",
    refs: [
      {
        publisher: "成都商报（新浪财经转载）",
        title: "永辉超市成都部分门店下架鳕鱼块",
        url: "https://finance.sina.com.cn/roll/2018-12-06/doc-ihprknvt3258677.shtml",
        date: "2018-12-06",
        locator: "「水鳕鱼商家」段，12 月 5 日供货方销售负责人答复"
      },
      {
        publisher: "成都儿童团（搜狐刊载）",
        title: "永辉成都双楠店鳕鱼块走访",
        url: "https://www.sohu.com/a/279964887_402100",
        date: "2018-12-06",
        locator: "「出厂检验报告上的产品名」段，合格证、报告列出完整企业名"
      }
    ],
    timing: "statement"
  },
  {
    id: "haitianxia",
    name: "沃尔玛",
    full: "沃尔玛",
    kind: "商超",
    place: "",
    product: "生鲜水产",
    state: "history",
    when: "",
    basis: "行业报告列明",
    note: "行业报告将上海海天下冷冻食品有限公司列为该品牌的生鲜供应商。仅限报告所述品牌，未给出实际交易年份、采购公司或分店。",
    refs: [
      {
        publisher: "智研咨询",
        title: "国内冷冻水产品行业回顾及 2020 年展望",
        url: "https://www.chyxx.com/industry/202001/826088.html",
        date: "2020-01-07",
        locator: "「我国冷冻水产品行业主要品牌」表首行，海天下对应的企业简介"
      }
    ],
    timing: "unknown",
    context: "行业报告 2020-01-07"
  },
  {
    id: "haitianxia",
    name: "大润发",
    full: "大润发",
    kind: "商超",
    place: "",
    product: "生鲜水产",
    state: "history",
    when: "",
    basis: "行业报告列明",
    note: "行业报告将上海海天下冷冻食品有限公司列为该品牌的生鲜供应商。仅限报告所述品牌，未给出实际交易年份、采购公司或分店。",
    refs: [
      {
        publisher: "智研咨询",
        title: "国内冷冻水产品行业回顾及 2020 年展望",
        url: "https://www.chyxx.com/industry/202001/826088.html",
        date: "2020-01-07",
        locator: "「我国冷冻水产品行业主要品牌」表首行，海天下对应的企业简介"
      }
    ],
    timing: "unknown",
    context: "行业报告 2020-01-07"
  },
  {
    id: "haitianxia",
    name: "欧尚",
    full: "欧尚",
    kind: "商超",
    place: "",
    product: "生鲜水产",
    state: "history",
    when: "",
    basis: "行业报告列明",
    note: "行业报告将上海海天下冷冻食品有限公司列为该品牌的生鲜供应商。仅限报告所述品牌，未给出实际交易年份、采购公司或分店。",
    refs: [
      {
        publisher: "智研咨询",
        title: "国内冷冻水产品行业回顾及 2020 年展望",
        url: "https://www.chyxx.com/industry/202001/826088.html",
        date: "2020-01-07",
        locator: "「我国冷冻水产品行业主要品牌」表首行，海天下对应的企业简介"
      }
    ],
    timing: "unknown",
    context: "行业报告 2020-01-07"
  },
  {
    id: "haitianxia",
    name: "乐购",
    full: "乐购",
    kind: "商超",
    place: "",
    product: "生鲜水产",
    state: "history",
    when: "",
    basis: "行业报告列明",
    note: "行业报告将上海海天下冷冻食品有限公司列为该品牌的生鲜供应商。仅限报告所述品牌，未给出实际交易年份、采购公司或分店。",
    refs: [
      {
        publisher: "智研咨询",
        title: "国内冷冻水产品行业回顾及 2020 年展望",
        url: "https://www.chyxx.com/industry/202001/826088.html",
        date: "2020-01-07",
        locator: "「我国冷冻水产品行业主要品牌」表首行，海天下对应的企业简介"
      }
    ],
    timing: "unknown",
    context: "行业报告 2020-01-07"
  },
  {
    id: "haitianxia",
    name: "易买得",
    full: "易买得",
    kind: "商超",
    place: "",
    product: "生鲜水产",
    state: "history",
    when: "",
    basis: "行业报告列明",
    note: "行业报告将上海海天下冷冻食品有限公司列为该品牌的生鲜供应商。仅限报告所述品牌，未给出实际交易年份、采购公司或分店。",
    refs: [
      {
        publisher: "智研咨询",
        title: "国内冷冻水产品行业回顾及 2020 年展望",
        url: "https://www.chyxx.com/industry/202001/826088.html",
        date: "2020-01-07",
        locator: "「我国冷冻水产品行业主要品牌」表首行，海天下对应的企业简介"
      }
    ],
    timing: "unknown",
    context: "行业报告 2020-01-07"
  },
  {
    id: "tianyuan",
    name: "杭州益民禽蛋",
    full: "杭州益民禽蛋有限公司",
    sample: { target:'auchan-hz', date:'2018-10-22', role:'handled' },
    kind: "其他",
    place: "浙江 · 杭州",
    product: "营养鲜鸡蛋，20 枚装，1 千克/盒",
    when: "",
    basis: "经销",
    state: "history",
    note: "总局附件同一行明确益民经销、田园生产，杭州欧尚销售。表内没有采购、交货或有效期信息。日期采用中国政府网刊发日。",
    refs: [
      {
        publisher: "国家市场监管总局（中国政府网）",
        title: "2018 年第 35 号通告附件 6 食用农产品抽检信息",
        url: "https://www.gov.cn/fuwu/2018-10/17/5331488/files/68d49db4fbfc4a5a9fcbb3f8b8765604.xlsx",
        date: "2018-10-22",
        locator: "序号 8，工作表第 15 行，抽样编号 GC18000000294931069，明确生产商及经销商"
      },
      {
        publisher: "国家市场监管总局 · 中国政府网",
        date: "2018-10-22",
        title: "市场监管总局通告 39 批次食品不合格情况",
        url: "https://app.www.gov.cn/govdata/gov/201810/22/430953/article.html",
        locator: "第二十项"
      }
    ],
    timing: "unknown",
    context: "经销通告 2018-10-22"
  },
  {
    id: "tianyuan",
    name: "杭州欧尚大关路门店",
    full: "杭州欧尚超市有限公司",
    sample: { target:'auchan-hz', date:'2018-10-22', role:'tested' },
    kind: "商超",
    place: "浙江 · 杭州 · 拱墅区",
    product: "营养鲜鸡蛋，20 枚装，1 千克/盒",
    when: "",
    basis: "经销",
    state: "history",
    via: "杭州益民禽蛋有限公司",
    note: "总局通告明确由杭州益民禽蛋经销，在拱墅区大关路 213 号销售。只记录这批鸡蛋的间接经销路径，刊发日不代表进货日期。",
    refs: [
      {
        publisher: "国家市场监管总局（中国政府网）",
        title: "2018 年第 35 号通告附件 6 食用农产品抽检信息",
        url: "https://www.gov.cn/fuwu/2018-10/17/5331488/files/68d49db4fbfc4a5a9fcbb3f8b8765604.xlsx",
        date: "2018-10-22",
        locator: "序号 8，工作表第 15 行，抽样编号 GC18000000294931069，含经销商及销售地址"
      },
      {
        publisher: "国家市场监管总局 · 中国政府网",
        date: "2018-10-22",
        title: "市场监管总局通告 39 批次食品不合格情况",
        url: "https://app.www.gov.cn/govdata/gov/201810/22/430953/article.html",
        locator: "第二十项"
      }
    ],
    timing: "unknown",
    context: "经销通告 2018-10-22"
  },
  {
    id: "zengqiao",
    name: "海南尚味佳贸易",
    full: "海南省尚味佳贸易有限公司",
    kind: "其他",
    place: "海南",
    product: "山椒凤爪 · 70 克 × 70 袋/件，共 400 件",
    state: "history",
    when: "2026",
    basis: "销售",
    note: "两家媒体据国家企业信用信息公示系统报道，该订单货值 41,760 元，已全部销售。2 月 28 日至 3 月 11 日为生产期，未公开交货日或终端门店。",
    refs: [
      {
        publisher: "重庆晨报",
        title: "曾巧食品被吊销食品生产许可证",
        url: "https://epaper.cqcb.com/html/202607/29/content_530257.html",
        date: "2026-07-29",
        locator: "第 006 版「整改后仍不达标」及处罚决定"
      },
      {
        publisher: "新京报",
        title: "曾巧食品被吊销食品生产许可证",
        url: "https://m.bjnews.com.cn/detail/1785152751169141.html",
        date: "2026-07-27",
        locator: "文中「海南省尚味佳贸易有限公司」一段"
      }
    ],
    timing: "trade"
  },
  {
    id: "xiaoyuer",
    name: "重庆轩福食品",
    full: "重庆轩福食品有限公司",
    kind: "其他",
    place: "重庆 · 沙坪坝区",
    product: "山椒凤爪（辐照食品）· 230 克/袋，泡椒牛板筋、泡椒臭干子 · 各 80 克/袋",
    state: "history",
    when: "",
    basis: "经销",
    note: "四川省局 2026 年两份公开表分别列明小渝儿为制造商、重庆轩福为销售商。山椒凤爪一项的 6 月 4 日是生产日期或批号，未披露交易日或经销期限。",
    refs: [
      {
        publisher: "四川省市场监管局",
        title: "2026 年第 10 号食品监督抽检信息表",
        url: "https://scjgj.sc.gov.cn/scsjgj/c104536/2026/8/28/c36d1c661e5e489eb8d46e4703f220ba/files/1.2026%E5%B9%B4%E7%AC%AC10%E5%8F%B7%E9%A3%9F%E5%93%81%E7%9B%91%E7%9D%A3%E6%8A%BD%E6%A3%80%E5%90%88%E6%A0%BC%E4%BF%A1%E6%81%AF.pdf#page=291",
        date: "2026-08-28",
        locator: "附件 1 第 291 页第 3365 项，「标识生产企业名称」栏"
      },
      {
        publisher: "四川省市场监管局",
        title: "2026 年第 5 号食品监督抽检信息表",
        url: "https://scjgj.sc.gov.cn/scsjgj/c104536/2026/4/27/86a47dde756b45309731c479d27dcd1d/files/%E9%99%84%E4%BB%B61-%E5%90%88%E6%A0%BC-2026%E5%B9%B4%E7%AC%AC5%E5%8F%B7%E9%A3%9F%E5%93%81%E6%8A%BD%E6%A3%80%E4%BF%A1%E6%81%AF.pdf#page=7",
        date: "2026-04-27",
        locator: "附件 1 第 7 页第 50、51 项，「标识生产企业名称」栏"
      },
      {
        publisher: "四川省市场监管局",
        title: "2024 年第 13 号食品安全监督抽检信息表",
        url: "https://scjgj.sc.gov.cn/scsjgj/c104536/2024/7/31/c6704dc270ea461da93a44e3bba01d72/files/%E9%99%84%E4%BB%B62-%E5%90%88%E6%A0%BC-2024%E5%B9%B413%E5%8F%B7%E9%A3%9F%E5%93%81%E6%8A%BD%E6%A3%80%E4%BF%A1%E6%81%AF.pdf#page=180",
        date: "2024-07-31",
        locator: "附件 2 第 180 页第 980 项，早期同一销售商的散装泡椒臭干子"
      }
    ],
    timing: "unknown"
  },
  {
    id: "xiaoyuer",
    name: "武胜展华食品",
    full: "武胜展华食品有限公司",
    kind: "其他",
    place: "四川 · 广安 · 武胜县",
    product: "麻辣牛肉 · 80 克/袋",
    state: "history",
    when: "",
    basis: "经销",
    note: "四川省局 2026 年第 12 号公开表明确列小渝儿为生产商、武胜展华为销售商。6 月 2 日是生产日期或批号，未披露发货日及后续经销期限。",
    refs: [
      {
        publisher: "四川省市场监管局",
        title: "2026 年第 12 号食品监督抽检信息表",
        url: "https://scjgj.sc.gov.cn/scsjgj/c104536/2026/9/30/ca3260922bfe44d7ad50d725318e0db8/files/1.2026%E5%B9%B4%E7%AC%AC12%E5%8F%B7%E9%A3%9F%E5%93%81%E7%9B%91%E7%9D%A3%E6%8A%BD%E6%A3%80%E5%90%88%E6%A0%BC%E4%BF%A1%E6%81%AF.pdf#page=132",
        date: "2026-09-30",
        locator: "附件 1 第 132 页第 1307 项，「标识生产企业名称」栏"
      },
      {
        publisher: "四川省市场监管局",
        title: "2026 年第 12 号食品安全监督抽检通告",
        url: "https://scjgj.sc.gov.cn/scsjgj/c104536/2026/9/30/ca3260922bfe44d7ad50d725318e0db8.shtml",
        date: "2026-09-30",
        locator: "附件 1 第 1307 项"
      }
    ],
    timing: "unknown"
  },
  {
    id: "jl-doulai",
    name: "站前街华丽水果蔬菜综合超市",
    full: "德惠市站前街华丽水果蔬菜综合超市（个体工商户）",
    kind: "商超",
    place: "吉林 · 长春 · 德惠市",
    product: "姜",
    state: "history",
    when: "",
    basis: "监管列明供应商",
    note: "省厅在姜样品的备注栏列出都来经销处。表头合列生产日期、购进日期和批号，未说明 2026 年 1 月 8 日属于哪一项，购进日留空。",
    refs: [
      {
        publisher: "吉林省市场监督管理厅",
        title: "2026 年第 3 期食品抽检通告 · 附件 4",
        url: "https://scjg.jl.gov.cn/jianguan/spcj/202604/P020260402482578082602.pdf#page=146",
        date: "2026-04-02",
        locator: "第 146 页第 437 项，日期栏表头见第 1 页"
      }
    ],
    context: "混合日期栏 2026-01-08",
    timing: "unknown"
  },
  {
    id: "jl-fengdong",
    name: "富佳华超市",
    full: "洮南市富佳华超市",
    kind: "商超",
    place: "吉林 · 白城 · 洮南市",
    product: "绿豆芽",
    state: "history",
    when: "2024-03-20",
    basis: "购进",
    note: "富文西路这家超市的绿豆芽条目同时列出购进日期和凤东豆芽加工部全称，只能确认该笔进货，不能据此判断后续采购。",
    refs: [
      {
        publisher: "吉林省市场监督管理厅",
        title: "2024 年第 9 期食品抽检通告 · 附件 3",
        url: "https://scjg.jl.gov.cn/jianguan/spcj/202406/P020240621492767535839.pdf#page=2",
        date: "2024-06-21",
        locator: "第 2 页第 6 项"
      }
    ],
    timing: "trade"
  },
  {
    id: "jl-ronghe",
    name: "双双水果超市",
    full: "吉林市船营区双双水果超市",
    kind: "商超",
    place: "吉林 · 吉林市 · 船营区",
    product: "桑葚",
    state: "history",
    when: "2025-05-07",
    basis: "购进",
    note: "省厅附表第 104 项同时列明双双水果超市、桑葚、购进日期及荣合合作社全称。",
    refs: [
      {
        publisher: "吉林省市场监督管理厅",
        title: "2025 年第 4 期食品抽检通告 · 附件 4",
        url: "https://scjg.jl.gov.cn/jianguan/spcj/202507/P020250708316423978526.pdf#page=16",
        date: "2025-07-08",
        locator: "第 16 页第 104 项"
      }
    ],
    timing: "trade"
  },
  {
    id: "jl-doulai",
    name: "季小强佰顺生鲜超市",
    full: "朝阳区季小强佰顺生鲜超市",
    kind: "商超",
    place: "吉林 · 长春 · 朝阳区",
    product: "姜",
    state: "history",
    when: "2022-10-26",
    basis: "购进",
    note: "长春市 2023 年第 4 期公示的转载表列出西朝阳市场内这家超市，备注注明供方全名和花莲路粮油市场地址。仅限该笔购进。",
    refs: [
      {
        publisher: "中国质量新闻网（转载长春市市场监督管理局）",
        title: "长春市市场监督管理局抽检379批次食用农产品 不合格6批次",
        url: "https://www.cqn.com.cn/ms/content/2023-01/17/content_8901043.htm",
        date: "2023-01-17",
        locator: "2023 年第 4 期食用农产品不合格样品表第 2 项"
      }
    ],
    timing: "trade"
  },
]
