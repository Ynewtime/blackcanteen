import { byName } from './regions.ts'

// Preserve the existing URL format. Only comparable levels belong in one menu.
// The last part of a municipality's location is already a district.
export const separator = ' · '
const municipalities = new Set(['北京','天津','上海','重庆'])
export const isMunicipality = (province: string) => municipalities.has(province)

export function locationParts(key: string) {
  const [province = '', second = '', third = ''] = key.split(separator)
  const direct = isMunicipality(province)
  return { province, city: direct ? '' : second, district: direct ? second : third, direct }
}

export function locationKeys(place: string) {
  if (!place) return ['unknown']
  const parts = place.split(separator)
  return parts.map((_, i) => parts.slice(0,i+1).join(separator))
}

export function inLocation(place: string, region: string) {
  return !region || (region === 'unknown' ? !place : place === region || place.startsWith(region + separator))
}

export type RegionChoice = { value: string; label: string; count: number }

// Count relationships rather than observations. When other filters make the
// current location empty, preserve its path so the user can still edit it.
export function locationChoices(places: string[], selected: string) {
  const counts = new Map<string,number>()
  for (const place of places) for (const key of locationKeys(place)) counts.set(key,(counts.get(key) ?? 0)+1)
  if (selected) for (const key of locationKeys(selected)) if (!counts.has(key)) counts.set(key,0)
  function children(parent: string): RegionChoice[] {
    const prefix = parent ? parent + separator : ''
    const options = [...counts].flatMap(([value,count]) => {
      if (!value.startsWith(prefix)) return []
      const label = value.slice(prefix.length)
      if (label.includes(separator)) return []
      return [{ value, count, label: value === 'unknown' ? '地区未披露' : label }]
    })
    return options.sort((a,b) => Number(a.value==='unknown') - Number(b.value==='unknown') || byName(a.label,b.label))
  }
  const { province, city, direct } = locationParts(selected)
  const districtParent = direct ? province : city ? [province,city].join(separator) : ''
  return {
    provinces: children(''),
    cities: province && !direct ? children(province) : [],
    districts: districtParent ? children(districtParent) : [],
    districtParent, province, direct, city,
  }
}

// Accept both the source's compact place and everyday spellings including 省/市.
// Keep 吉林省 and 吉林市 distinguishable and do not turn province-only records
// into evidence for a particular city.
export function locationTerms(place: string) {
  if (!place) return ['地区未披露', '地区未列明']
  const { province, city, district, direct } = locationParts(place)
  const prov = province + (direct ? '市' : '省')
  const town = !city || city.endsWith('市') ? city : city + '市'
  const end = district.replace('经济技术开发区', '经开区')
  const long = end === '经开区' ? '经济技术开发区' : end
  return [place, prov, town, district, ...[...new Set([end,long])].flatMap(area=>[
    prov + town + area, province + town + area, town + area, city + area, province + city + area,
  ])]
}
