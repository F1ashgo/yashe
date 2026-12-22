// Front end for the isolated revision test API. Never proxy to production.
import { build, preview } from 'vite'
process.env.VITE_API_BASE_URL = '/api'
const options = { build: { outDir: 'node_modules/.tmp/version-review' }, logLevel: 'error' }
await build(options)
await preview({ ...options, preview: {
  proxy: { '/api': 'http://127.0.0.1:18113' },
  host: '127.0.0.1', port: 4183, strictPort: true,
} })
