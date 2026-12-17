// Deduplicate long citations and the repeated field names of catalogue rows.
// Small factories keep each occurrence independent and the offline JS self-contained.
export function serializeCatalog(data: object) {
  const counts = new Map<string, number>()
  const shapes = new Map<string, number>()
  const catalog = JSON.parse(JSON.stringify(data))
  const signature = (row: object) => JSON.stringify(Object.keys(row))
  function count(value: unknown) {
    if (Array.isArray(value)) value.forEach(count)
    else if (value && typeof value === 'object') {
      const shape = signature(value)
      shapes.set(shape, (shapes.get(shape) ?? 0) + 1)
      Object.values(value).forEach(count)
    } else if (typeof value === 'string' && value.length >= 6) {
      counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }
  count(catalog)
  const refs = new Map([...counts].filter(([, n]) => n > 1).map(([value],i) => [value, 'text' + i]))
  const factories = new Map([...shapes].filter(([, n]) => n >= 5).map(([shape],i) => [shape, 'row' + i]))

  function factory(shape: string, name: string) {
    const fields: string[] = JSON.parse(shape)
    const args = fields.map((_,i) => 'v' + i)
    const body = fields.map((key,i) => JSON.stringify(key) + ':' + args[i])
    return 'const ' + name + '=(' + args.join(',') + ')=>({' + body.join(',') + '})'
  }
  function emit(value: unknown): string {
    if (Array.isArray(value)) return '[' + value.map(emit).join(',') + ']'
    if (value && typeof value === 'object') {
      const ctor = factories.get(signature(value))
      if (ctor) return ctor + '(' + Object.values(value).map(emit).join(',') + ')'
      return '{' + Object.entries(value)
        .map(([key, child]) => JSON.stringify(key) + ':' + emit(child)).join(',') + '}'
    }
    if (typeof value === 'string' && refs.has(value)) return refs.get(value)!
    return JSON.stringify(value)
  }
  return [
    ...Array.from(refs, ([value, name]) => 'const ' + name + '=' + JSON.stringify(value)),
    ...Array.from(factories, ([shape,name]) => factory(shape,name)),
    ...Object.entries(catalog).map(([key, value]) => 'export const ' + key + '=' + emit(value)),
  ].join(';\n')
}
