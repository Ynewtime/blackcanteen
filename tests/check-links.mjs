// Optional network check for maintainers. It sends no searches or user data.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { distinct, sourcesOf } from '../src/catalog.ts'
import { suppliers } from '../src/data/index.ts'

const run = promisify(execFile)
const pool = distinct(suppliers.flatMap(sourcesOf)).map((source, i) => ({ source, i }))
const results = []
async function worker() {
  while (pool.length) {
    const { source, i } = pool.shift()
    const url = new URL(source.url)
    try {
      const args = ['-fsSL', '--max-time', '25', '--connect-timeout', '10', '--max-redirs', '5',
        '--proto', '=https', '--retry', '1', '--retry-delay', '2',
        '-A', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        '-o', '/dev/null', '-w', '%{response_code} %{content_type} %{size_download}', source.url]
      const { stdout } = await run('curl', args)
      results.push([i, source.publisher, url.hostname, stdout])
      if (!stdout.startsWith('200') || (url.pathname.endsWith('.pdf') && !stdout.includes('application/pdf'))) process.exitCode = 1
    } catch (error) {
      results.push([i, source.publisher, url.hostname, error.stderr?.slice(0, 200)])
      process.exitCode = 1
    }
  }
}
await Promise.all(Array.from({ length: 3 }, worker))
for (const row of results.sort((a, b) => a[0] - b[0])) console.log(...row)
