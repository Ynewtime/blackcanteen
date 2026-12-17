import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import * as published from './src/data/index.ts'

export default defineConfig({
  plugins: [react(), {
    name: 'publish-inspection-samples',
    apply: 'build',
    enforce: 'pre',
    // Serialize the same tested catalog for the website and the offline file.
    // Passing samples and unrelated reports stay out of both releases.
    load(id) {
      if (id !== this.environment.config.root + '/src/data/index.ts') return
      return Object.entries(published)
        .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`).join('\n')
    },
  }],
})
