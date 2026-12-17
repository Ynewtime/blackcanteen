// Each bulletin or URL may be cited by dozens of rows. Hoist repeated text
// at build time so one self-contained JS file can still serve offline readers.
export function serializeCatalog(data: object) {
  const counts = new Map<string, number>()
  const json = JSON.stringify(data, (_, value) => {
    if (typeof value === 'string' && value.length > 12) counts.set(value, (counts.get(value) ?? 0) + 1)
    return value
  })
  const refs = new Map([...counts].filter(([, count]) => count > 1).map(([value], i) => [value, 'text' + i]))
  function emit(value: unknown): string {
    if (Array.isArray(value)) return '[' + value.map(emit).join(',') + ']'
    if (value && typeof value === 'object') return '{' + Object.entries(value)
      .map(([key, child]) => JSON.stringify(key) + ':' + emit(child)).join(',') + '}'
    if (typeof value === 'string' && refs.has(value)) return refs.get(value)!
    return JSON.stringify(value)
  }
  return [
    ...Array.from(refs, ([value, name]) => 'const ' + name + '=' + JSON.stringify(value)),
    ...Object.entries(JSON.parse(json)).map(([key, value]) => 'export const ' + key + '=' + emit(value)),
  ].join(';\n')
}
