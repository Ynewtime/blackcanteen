// Native Bun dev (HMR HTML bundler) & preview (static dist/) HTTP server.
// Usage:
//   bun scripts/serve.ts --dev [--host 127.0.0.1] [--port 5173]
//   bun scripts/serve.ts --preview [--host 127.0.0.1] [--port 5184] [--strictPort]
import { resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    dev: { type: 'boolean', default: false },
    preview: { type: 'boolean', default: false },
    host: { type: 'string', default: '127.0.0.1' },
    port: { type: 'string' },
    strictPort: { type: 'boolean', default: false },
  },
  strict: false,
})

const mode = values.preview || positionals.includes('preview') ? 'preview' : 'dev'
const hostname = typeof values.host === 'string' ? values.host : '127.0.0.1'
const requestedPort = values.port ? Number(values.port) : mode === 'preview' ? 5184 : 5173
const strictPort = Boolean(values.strictPort)

const root = process.cwd()
const safeResolve = (baseDir: string, pathname: string): string | null => {
  const decoded = decodeURIComponent(pathname).replace(/^\/+/, '')
  const candidate = resolve(baseDir, decoded)
  const prefix = baseDir.endsWith(sep) ? baseDir : baseDir + sep
  if (candidate !== baseDir && !candidate.startsWith(prefix)) return null
  return candidate
}

const serveFile = async (baseDir: string, pathname: string, fallbackIndex = false): Promise<Response> => {
  const rel = pathname === '/' && fallbackIndex ? 'index.html' : pathname
  const target = safeResolve(baseDir, rel)
  if (!target) return new Response('Forbidden', { status: 403 })
  const file = Bun.file(target)
  if (await file.exists()) {
    return new Response(file)
  }
  return new Response('Not Found', { status: 404 })
}

function startWithPort(factory: (port: number) => Bun.Server<undefined>) {
  let port = requestedPort
  for (let attempt = 0; attempt < (strictPort ? 1 : 20); attempt++) {
    try {
      return factory(port)
    } catch (error) {
      if (strictPort) throw error
      const code = (error as { code?: string })?.code
      if (code === 'EADDRINUSE') {
        port++
        continue
      }
      throw error
    }
  }
  throw new Error(`No available port starting at ${requestedPort}`)
}

if (mode === 'dev') {
  const { default: indexHtml } = await import('../index.html')
  const publicAtlasDir = resolve(root, 'public', 'atlas')
  const server = startWithPort(port =>
    Bun.serve({
      hostname,
      port,
      routes: {
        '/': indexHtml,
      },
      development: { hmr: true, console: true },
      async fetch(req) {
        const { pathname } = new URL(req.url)
        // Strict allowlist: only expose public/atlas/* (never var/, .env, .git, .venv).
        if (pathname.startsWith('/atlas/')) {
          return serveFile(publicAtlasDir, pathname.slice('/atlas/'.length))
        }
        return new Response('Not Found', { status: 404 })
      },
    }),
  )
  console.log(`Bun dev server running at ${server.url}`)
} else {
  const distDir = resolve(root, 'dist')
  const rawBase = Bun.env.BASE_URL || Bun.env.VITE_BASE || '/'
  const basePrefix = rawBase === '/' ? '' : '/' + rawBase.replace(/^\/|\/$/g, '')
  const server = startWithPort(port =>
    Bun.serve({
      hostname,
      port,
      async fetch(req) {
        let { pathname } = new URL(req.url)
        if (basePrefix && (pathname === basePrefix || pathname.startsWith(basePrefix + '/'))) {
          pathname = pathname.slice(basePrefix.length) || '/'
        }
        return serveFile(distDir, pathname, true)
      },
    }),
  )
  console.log(`Bun preview server running at ${server.url}`)
}
