import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// The same reviewed bundle runs as a standalone HTML file. Personal data is never
// read here: only static Vite build output can enter the offline copy.
const file = (name) => join('dist', name)
const html = await readFile(file('index.html'), 'utf8')
const script = html.match(/<script [^>]*src="(\/assets\/[^"]+\.js)"[^>]*><\/script>/)
const sheet = html.match(/<link [^>]*href="(\/assets\/[^"]+\.css)"[^>]*>/)
if (!script || !sheet || html.includes('modulepreload')) {
  throw new Error('Offline export expects one JS entry and one CSS bundle.')
}
const [js, css] = await Promise.all([script, sheet].map(m => readFile(file(m[1]), 'utf8')))
let page = html.replace(/\s*<link rel="preload"[^>]*>/, '')
  .replace(sheet[0], () => '<style>' + css + '</style>')
  .replace(script[0], () => '<script type="module">\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>')
for (const [asset, type] of [['mark.svg','svg+xml'], ['trace.webp','webp'], ['food.webp','webp'], ['produce.webp','webp'], ['fresh.webp','webp']]) {
  if (!page.includes('/' + asset)) throw new Error('Missing image ' + asset)
  const data = (await readFile(file(asset))).toString('base64')
  page = page.replaceAll('/' + asset, () => 'data:image/' + type + ';base64,' + data)
}
if (page.includes('src="/assets/') || page.includes('href="/assets/')) {
  throw new Error('Unbundled resources found in offline export')
}
await writeFile(file('blackcanteen.html'), page)
console.log('Standalone version: dist/blackcanteen.html (' + Math.ceil(Buffer.byteLength(page) / 1024) + ' KiB)')
