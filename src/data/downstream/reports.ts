import type { Citation, CustomerKind, Supply } from './schema.ts'

// Sales tables only. Outstanding receivables, supplier tables and group
// affiliates cannot establish a new purchase or extend an earlier period.
const reports = {
  '2026-H1': ['AN202608101827805403', '2026-08-10', 69],
  '2025': ['AN202604151821237357', '2026-04-15', 10],
  '2025-H1': ['AN202508181729822430', '2025-08-18', 71],
  '2024': ['AN202504161657377099', '2025-04-16', 10],
  '2024-H1': ['AN202408281639512763', '2024-08-28', 72],
  '2023': ['AN202404221630964128', '2024-04-22', 10],
  '2023-H1': ['AN202308241595702848', '2023-08-24', 76],
  '2022': ['AN202304251585799268', '2023-04-25', 15],
  '2021': ['AN202204291562344585', '2022-04-29', 14],
} as const

const brands: Record<string, Citation & {brand: string}> = {
  '深圳秦海餐饮管理有限公司': {
    brand: '老碗会', publisher: '绵阳职业技术学院就业信息网', title: '深圳秦海餐饮管理有限公司招聘介绍', date: '2026-10-27',
    url: 'https://jyc.mypt.edu.cn/index/index/employjobdetail.html?data=MDAwMDAwMDAwMJG6n3_Ed6imi4qQtLh6lt2KubKXxoi3i7igr7-BZHxnkLZ9i8WGpNOaaKLSxKCalom6mNs',
    locator: '企业介绍中的老碗会，仅用于核对品牌',
  },
  '江苏和府餐饮管理有限公司': {
    brand: '和府捞面', publisher: '澎湃新闻', title: '和府捞面客服回应及企业背景', date: '2026-01-07',
    url: 'https://m.thepaper.cn/newsDetail_forward_32335140',
    locator: '末段援引官网与小程序，仅用于核对和府捞面与江苏和府餐饮的品牌关系',
  },
}

// The figures are transcribed in yuan so that every amount can be checked
// against its own row. A report is a period and never a specific delivery day.
function sale(when: keyof typeof reports, name: string, full: string, amount: string,
  kind: CustomerKind = '其他', place = ''): Supply {
  const [number, date, page] = reports[when]
  const half = when.endsWith('-H1')
  const ref: Citation = {
    publisher: '山东龙盛食品股份有限公司',
    title: '龙盛股份 ' + when.slice(0, 4) + (half ? ' 年半年度报告' : ' 年年度报告'),
    url: 'https://pdf.dfcfw.com/pdf/H2_' + number + '_1.pdf#page=' + page, date,
    locator: 'PDF 第 ' + page + ' 页「' + (half ? '本公司前五名客户收入' : '主要客户情况') + '」' + full + '一行',
  }
  const coverage = kind === '其他' ? '未披露具体品项、交付日期及后续买家。' : '仅确认公司层面的交易，未披露具体门店、品项或交付日期。'
  return {
    id: 'longsheng', name, full, kind, place, product: '品项未披露',
    sale: { amount, brand: brands[full]?.brand },
    timing: 'report', when, basis: '销售报告期', state: 'history',
    note: '龙盛股份披露对该客户的销售额为 ' + amount + ' 元。' + coverage,
    refs: brands[full] ? [ref, brands[full]] : [ref],
  }
}

export const reportSales: Supply[] = [
  sale('2026-H1', '上海盒马物联网', '上海盒马物联网有限公司', '8,444,426.64', '商超', '上海'),
  sale('2026-H1', '统幸食品贸易', '统幸食品贸易（上海）有限公司', '31,354,325.51', '其他', '上海'),
  sale('2026-H1', '北京晓酝供应链', '北京晓酝供应链管理有限公司', '1,834,866.22', '其他', '北京'),
  sale('2026-H1', '上海晓酝供应链', '上海晓酝供应链管理有限公司', '899,888.05', '其他', '上海'),
  sale('2026-H1', '上海晓仓供应链', '上海晓仓供应链管理有限公司', '899,953.55', '其他', '上海'),
  sale('2025', '深圳秦海餐饮（老碗会）', '深圳秦海餐饮管理有限公司', '6,895,695.41', '餐饮', '广东 · 深圳'),
  sale('2025', '上海和硕食品技术', '上海和硕食品技术有限公司', '9,683,320.00', '其他', '上海'),
  sale('2025', '河北在心贸易', '河北在心贸易有限公司', '7,541,559.32', '其他', '河北'),
  sale('2025-H1', '前海秦海餐饮', '深圳市前海秦海餐饮服务有限公司', '3,744,474.41', '餐饮', '广东 · 深圳'),
  sale('2024', '今麦郎食品', '今麦郎食品股份有限公司', '6,231,816.78'),
  sale('2024', '成都诺高美生物技术', '诺高美生物技术（成都）有限公司', '9,090,190.00', '其他', '四川 · 成都'),
  sale('2024-H1', '陕西金盛坊餐饮', '陕西金盛坊餐饮管理有限公司', '23,893.81', '餐饮', '陕西'),
  sale('2024-H1', '上海蓉鲜供应链', '上海蓉鲜供应链科技有限公司', '4,070,022.22', '其他', '上海'),
  sale('2023', '四川诺高美生物科技', '四川诺高美生物科技有限责任公司', '5,464,452.00', '其他', '四川'),
  sale('2023-H1', '匀鲜供应链', '匀鲜供应链管理（上海）有限公司', '1,721,929.96', '其他', '上海'),
  sale('2022', '山东阿柚食品', '山东阿柚食品有限公司', '6,674,442.83', '其他', '山东'),
  sale('2022', '合肥昕先食品科技', '合肥昕先食品科技有限公司', '3,169,870.30', '其他', '安徽 · 合肥'),
  sale('2021', '江苏和府餐饮（和府捞面）', '江苏和府餐饮管理有限公司', '4,004,738.10', '餐饮', '江苏 · 南通 · 如皋市'),
  sale('2021', '诸城外贸食品冷藏', '诸城外贸食品冷藏有限公司', '3,342,640.00', '其他', '山东 · 潍坊 · 诸城市'),
  sale('2021', '山东广晟食品配料', '山东广晟食品配料有限公司', '3,484,110.00', '其他', '山东'),
]
