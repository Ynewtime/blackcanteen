// Native Bun production build + standalone offline single-file HTML packager.
// Uses Bun.build() directly (zero Vite/Rollup dependencies) with a build plugin
// that serializes the reviewed public catalog so excluded passing-only records
// never enter either the online bundle or the offline HTML copy.
import { mkdir, rm } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import type { BunPlugin } from 'bun'
import * as published from '../src/data/legacy.ts'
import * as downstream from '../src/data/downstream/legacy.ts'
import { serializeCatalog } from './serializeCatalog.ts'

const root = process.cwd()
const distDir = resolve(root, 'dist')
const atlasSrcDir = resolve(root, 'public', 'atlas')
const rawBase = Bun.env.BASE_URL || Bun.env.VITE_BASE || '/'
const base = (rawBase.startsWith('/') ? rawBase : '/' + rawBase).replace(/\/?$/, '/')

const legacyPath = resolve(root, 'src', 'data', 'legacy.ts')
const downstreamPath = resolve(root, 'src', 'data', 'downstream', 'legacy.ts')

const publishInspectionSamples: BunPlugin = {
  name: 'publish-inspection-samples',
  setup(build) {
    build.onLoad({ filter: /src[\\/]data[\\/](?:downstream[\\/])?legacy\.ts$/ }, args => {
      const target = resolve(args.path)
      const data = target === legacyPath ? published : target === downstreamPath ? downstream : null
      if (!data) return
      return { contents: serializeCatalog(data), loader: 'js' }
    })
  },
}

const started = performance.now()
await rm(distDir, { recursive: true, force: true })
await mkdir(join(distDir, 'atlas'), { recursive: true })

const result = await Bun.build({
  entrypoints: [resolve(root, 'index.html')],
  outdir: distDir,
  target: 'browser',
  minify: true,
  publicPath: base,
  naming: {
    chunk: 'assets/[name]-[hash].[ext]',
    asset: 'assets/[name]-[hash].[ext]',
  },
  define: {
    __BASE_URL__: JSON.stringify(base),
    __IS_PROD__: 'true',
  },
  plugins: [publishInspectionSamples],
})

if (!result.success) {
  for (const log of result.logs) console.error(log)
  process.exit(1)
}

// Copy public/atlas/* (fetched dynamically at runtime in online mode).
const atlasFiles: string[] = []
for await (const name of new Bun.Glob('*').scan({ cwd: atlasSrcDir })) {
  atlasFiles.push(name)
  await Bun.write(join(distDir, 'atlas', name), Bun.file(join(atlasSrcDir, name)))
}
atlasFiles.sort()

for (const out of result.outputs) {
  const rel = relative(distDir, out.path)
  console.log(`  dist/${rel.padEnd(36)} ${(out.size / 1024).toFixed(2).padStart(8)} KiB`)
}

// Build standalone single-file offline HTML from the exact same Bun.build outputs.
const htmlOut = result.outputs.find(o => o.path.endsWith('.html'))
const jsOutputs = result.outputs.filter(o => o.path.endsWith('.js'))
const cssOutputs = result.outputs.filter(o => o.path.endsWith('.css'))
if (!htmlOut || jsOutputs.length !== 1 || cssOutputs.length !== 1) {
  throw new Error('Offline export expects one HTML, one JS entry, and one CSS bundle.')
}

const [html, js, css] = await Promise.all([htmlOut.text(), jsOutputs[0].text(), cssOutputs[0].text()])
const jsRel = relative(distDir, jsOutputs[0].path).replaceAll('\\', '/')
const cssRel = relative(distDir, cssOutputs[0].path).replaceAll('\\', '/')

const stripTag = (doc: string, re: RegExp, replacement: string) => {
  if (!re.test(doc)) throw new Error('Expected tag not found in built HTML: ' + re)
  return doc.replace(re, () => replacement)
}

let page = html.replace(/\s*<link\s+rel="preload"[^>]*>/gi, '')
page = stripTag(
  page,
  new RegExp(`<link[^>]*href="[^"]*${cssRel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'i'),
  `<style>${css}</style>`,
)
page = stripTag(
  page,
  new RegExp(`<script[^>]*src="[^"]*${jsRel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*></script>`, 'i'),
  `<script type="module">\n${js.replace(/<\/script/gi, '<\\/script')}\n</script>`,
)

// Inline all emitted SVG/WebP assets as base64 data URIs (smaller assets like fresh.webp
// may already be inlined directly into CSS by Bun.build).
for (const out of result.outputs) {
  if (!/\.(svg|webp)$/i.test(out.path)) continue
  const rel = relative(distDir, out.path).replaceAll('\\', '/')
  const mime = out.path.endsWith('.svg') ? 'image/svg+xml' : 'image/webp'
  const b64 = Buffer.from(await out.arrayBuffer()).toString('base64')
  const dataUri = `data:${mime};base64,${b64}`
  const markers = [...new Set([base + rel, '/' + rel, './' + rel, rel])].sort((a, b) => b.length - a.length)
  let matched = false
  for (const marker of markers) {
    if (page.includes(marker)) {
      page = page.replaceAll(marker, () => dataUri)
      matched = true
    }
  }
  if (!matched) throw new Error('Emitted asset not referenced in offline HTML: ' + rel)
}

const webpCount = (page.match(/data:image\/webp;base64,/g) || []).length
const svgCount = (page.match(/data:image\/svg\+xml;base64,/g) || []).length
if (webpCount < 4 || svgCount < 1) {
  throw new Error(`Offline export missing embedded images (webp=${webpCount}, svg=${svgCount})`)
}
if (/(?:src|href|url\()=["']?(?:\/[^"')]*)?(?:assets\/|chunk-)/i.test(page)) {
  throw new Error('Unbundled asset references found in offline export')
}
if (/DBJ26440300003772161|深圳大福来|黑胡椒粉/.test(page)) {
  throw new Error('Excluded passing-only sample leaked into production bundle')
}

// Embed regional atlas JSON & attribution notices for full offline map support.
const embeddedAtlas = await Promise.all(
  atlasFiles.filter(name => name.endsWith('.json')).map(async name => {
    const raw = await Bun.file(join(atlasSrcDir, name)).text()
    return `<script type="application/json" id="atlas-${name.slice(0, -5)}">${raw.replaceAll('<', '\\u003c')}</script>`
  }),
)
const notices = await Promise.all(
  atlasFiles.filter(name => name.endsWith('.txt')).map(name => Bun.file(join(atlasSrcDir, name)).text()),
)
page = page.replace(
  '</body>',
  () => `${embeddedAtlas.join('\n')}<script type="application/json" id="atlas-notices">${JSON.stringify(notices.join('\n\n')).replaceAll('<', '\\u003c')}</script></body>`,
)

const offlinePath = join(distDir, 'blackcanteen.html')
await Bun.write(offlinePath, page)
const elapsed = Math.round(performance.now() - started)
console.log(`Built in ${elapsed}ms · Standalone: dist/blackcanteen.html (${Math.ceil(Buffer.byteLength(page) / 1024)} KiB)`)
