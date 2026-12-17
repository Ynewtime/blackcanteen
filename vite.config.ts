import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import * as published from './src/data/index.ts'
import * as downstream from './src/data/downstream/index.ts'
import { serializeCatalog } from './scripts/serializeCatalog.ts'

export default defineConfig({
  plugins: [react(), {
    name: 'publish-inspection-samples',
    apply: 'build',
    enforce: 'pre',
    // Serialize the same tested catalog for the website and the offline file.
    // Supply records retain trade dates and references, without sampling outcomes.
    load(id) {
      const dir = this.environment.config.root + '/src/data/'
      const data = id === dir + 'index.ts' ? published : id === dir + 'downstream/index.ts' ? downstream : null
      if (!data) return
      return serializeCatalog(data)
    },
  }],
})
