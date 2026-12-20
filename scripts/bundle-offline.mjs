import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// The same reviewed bundle runs as a standalone HTML file. Personal data is never
// read here: only static Vite build output can enter the offline copy.
const file = (name) => join('dist', name)
const html = await readFile(file('index.html'), 'utf8')
const script = html.match(/<script [^>]*src="([^"]*\/assets\/[^"]+\.js)"[^>]*><\/script>/)
const sheet = html.match(/<link [^>]*href="([^"]*\/assets\/[^"]+\.css)"[^>]*>/)
if (!script || !sheet || html.includes('modulepreload')) {
  throw new Error('Offline export expects one JS entry and one CSS bundle.')
}
const localAsset = url => url.replace(/^\/(?:[^/]+\/)?/, '')
const [js, css] = await Promise.all([script, sheet].map(m => readFile(file(localAsset(m[1])), 'utf8')))
let page = html.replace(/\s*<link rel="preload"[^>]*>/, '')
  .replace(sheet[0], () => '<style>' + css + '</style>')
  .replace(script[0], () => '<script type="module">\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>')
for (const [asset, type] of [['mark.svg','svg+xml'], ['trace.webp','webp'], ['food.webp','webp'], ['produce.webp','webp'], ['fresh.webp','webp']]) {
  const marker = page.includes('/' + asset) ? '/' + asset : page.includes('/blackcanteen/' + asset) ? '/blackcanteen/' + asset : ''
  if (!marker) throw new Error('Missing image ' + asset)
  const data = (await readFile(file(asset))).toString('base64')
  page = page.replaceAll(marker, () => 'data:image/' + type + ';base64,' + data)
}
if (page.match(/(?:src|href)="\/(?:[^/]+\/)?assets\//)) {
  throw new Error('Unbundled resources found in offline export')
}
// Keep the same region files in the standalone version, parsed on demand.
const atlas = await readdir(file('atlas'))
const embedded = await Promise.all(atlas.filter(x=>x.endsWith('.json')).map(async name => {
  const raw = await readFile(file('atlas/' + name),'utf8')
  return '<script type="application/json" id="atlas-' + name.slice(0,-5) + '">' + raw.replaceAll('<','\\u003c') + '</script>'
}))
const credits = await Promise.all(atlas.filter(x=>x.endsWith('.txt')).map(name=>readFile(file('atlas/'+name),'utf8')))
page = page.replace('</body>',()=>embedded.join('\n') + '<script type="application/json" id="atlas-notices">' +
  JSON.stringify(credits.join('\n\n')).replaceAll('<','\\u003c') + '</script></body>')
await writeFile(file('blackcanteen.html'), page)
console.log('Standalone version: dist/blackcanteen.html (' + Math.ceil(Buffer.byteLength(page) / 1024) + ' KiB)')
