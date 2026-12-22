// Run from view/ with Node 24 and the path to the private Unit 13 sample folder.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { build, preview } from 'vite'
import { collectImageAssetKeys } from '../src/utils/validateTourConfig.ts'
import { prepareMemberTour } from '../src/utils/memberTour.ts'

const folder = process.argv[2]
if (!folder) throw Error('Pass the Unit 13 sample directory as the first argument')
const files = new Set(readdirSync(folder, { withFileTypes: true })
  .filter(f => f.isFile() && /^[\w.-]+\.jpg$/.test(f.name)).map(f => f.name))
const member = { id: 13, name: '本地预览', email: 'review@example.test', role: 'member', phone: '' }
const token = randomUUID()
const tours = ['A', 'B'].map((plan, i) => {
  const sceneConfig = JSON.parse(readFileSync(join(folder, 'unit13_plan' + plan + '.json'), 'utf8'))
  const coverAssetKey = 'unit13_3d_photoreal_' + (i ? 'planB_' : '') + 'view1.jpg'
  const keys = new Set([...collectImageAssetKeys(sceneConfig), coverAssetKey])
  const assets = [...keys].filter(k => files.has(k)).map(assetKey => ({ assetKey, assetType: 'image' }))
  return { id: i + 1, userId: member.id, title: 'Unit 13 · 方案 ' + plan, badge: '本地预览',
    status: 1, sceneType: 'procedural', updatedAt: new Date().toISOString(), coverAssetKey, sceneConfig, assets }
})
for (const tour of tours) {
  const result = await prepareMemberTour(tour)
  console.log(tour.title, result.plan ?? 'custom', result.tour.sceneConfig.roomPhotos?.length, 'views')
}

async function api(req, res) {
  const path = req.url.split('?')[0]
  res.setHeader('Cache-Control', 'no-store')
  function reply(code, data = {}) {
    res.writeHead(code, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ code, data }))
  }
  if (req.method === 'POST' && path === '/auth/login') {
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 4096) return reply(413)
    }
    const input = JSON.parse(body)
    if (input.email === member.email && input.password === 'unit13-preview') return reply(200, { token })
    return reply(401)
  }
  if (req.headers.authorization !== 'Bearer ' + token) return reply(401)
  if (req.method !== 'GET') return reply(405)
  if (path === '/auth/me') return reply(200, member)
  if (path === '/tours/my') return reply(200, { list: tours.map(({ sceneConfig, assets, ...summary }) => summary) })
  for (const tour of tours) {
    if (path === '/tours/' + tour.id) return reply(200, { tour })
    if (path === '/tours/' + tour.id + '/annotations') return reply(200, { list: [] })
    const asset = tour.assets.find(a => path === '/tours/' + tour.id + '/assets/' + a.assetKey)
    if (asset) {
      res.setHeader('Content-Type', 'image/jpeg')
      return res.end(readFileSync(join(folder, asset.assetKey)))
    }
  }
  if (['/reviews/my', '/notifications/latest', '/promos/my'].includes(path)) return reply(200, { list: [] })
  return reply(404)
}

process.env.VITE_API_BASE_URL = '/api'
const options = { build: { outDir: 'node_modules/.tmp/member-review' }, logLevel: 'error' }
await build(options)
const server = await preview({ ...options, preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  plugins: [{ name: 'local-member-review', configurePreviewServer(server) {
    server.middlewares.use('/api', (req, res) => api(req, res).catch(() => {
      res.statusCode = 400
      res.end()
    }))
  } }] })
server.printUrls()
