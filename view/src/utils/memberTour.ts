import type { TourDetail, TourSummary, TourSceneConfig } from '../types/tour'
import { buildUnit13PlanATemplate, buildUnit13PlanBTemplate } from './unit13Template.ts'

// Exact stock configurations from 559e5d9 and d713010. Never identify a
// client's design by title, room count or a partial match.
const originals = new Map<string, 'A' | 'B'>([
  ['ca36dc6a13b3cb7358d6d7e9bf74bf443b47d907024e3d3e00c4ff65b9e1a381', 'A'],
  ['63dee4b9932d2eff14b843331d2215ff1a31c3959053de805ffb2d8efe2fbb64', 'B'],
  ['9614da3facb0a6b2dfa6876ada9ea9539e81bbfae99a0959be32fc032ffa2354', 'A'],
  ['e99b8ef0704735277f141e59d6b13b39495f8593c9c728eb2a6f01b4bdbebc0c', 'B'],
])

export async function prepareMemberTour(tour: TourDetail) {
  if (tour.sceneType !== 'procedural' || !globalThis.crypto?.subtle) return { tour }
  const { comparisonTourId, comparisonTourIds, ...config } = tour.sceneConfig
  if (![196, 197].includes(config.geometry?.shared?.length ?? 0)) return { tour }
  const json = JSON.stringify(config, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value)
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json))
  const plan = originals.get(Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join(''))
  if (!plan) return { tour }

  // Freeze the stock fallback used before the CAD edits for archived legacy designs.
  // New designs already contain their complete scene and skip this branch.
  const sceneConfig = tour.revision
    ? structuredClone((await import('./unit13Legacy.json', { with: { type: 'json' } })).default[plan]) as unknown as TourSceneConfig
    : plan === 'A' ? buildUnit13PlanATemplate() : buildUnit13PlanBTemplate()
  if (comparisonTourId) sceneConfig.comparisonTourId = comparisonTourId
  if (comparisonTourIds?.length) sceneConfig.comparisonTourIds = comparisonTourIds
  // Old plans may only have a subset of the new reference images.
  const available = new Set(tour.assets.filter(a => a.assetType === 'image').map(a => a.assetKey))
  sceneConfig.roomPhotos = sceneConfig.roomPhotos?.filter(p => available.has(p.assetKey))
  sceneConfig.gallerySections = sceneConfig.gallerySections?.map(s => ({
    ...s, items: s.items.filter(i => available.has(i.assetKey)),
  })).filter(s => s.items.length)
  return { tour: { ...tour, sceneConfig }, plan }
}

export async function comparisonsFor(
  primary: TourDetail,
  plan: 'A' | 'B' | undefined,
  list: () => Promise<TourSummary[]>,
  read: (id: number) => Promise<TourDetail | undefined>,
  options: { allowDraft?: boolean } = {},
): Promise<TourDetail[]> {
  const explicitIds: number[] = []
  const seen = new Set<number>([primary.id])
  const pushId = (id: unknown) => {
    if (typeof id === 'number' && Number.isSafeInteger(id) && id > 0 && !seen.has(id)) {
      seen.add(id)
      explicitIds.push(id)
    }
  }
  if (Array.isArray(primary.sceneConfig.comparisonTourIds)) {
    for (const id of primary.sceneConfig.comparisonTourIds) pushId(id)
  }
  pushId(primary.sceneConfig.comparisonTourId)

  const hasExplicit = explicitIds.length > 0
  if (!hasExplicit && plan) {
    // For an existing stock pair only, avoid guessing among multiple projects.
    const candidates = (await list()).filter(t => t.userId === primary.userId && t.id !== primary.id &&
      (options.allowDraft || t.status === 1) && t.sceneType === 'procedural')
    if (candidates.length === 1) pushId(candidates[0].id)
  }

  const resolved: TourDetail[] = []
  for (const id of explicitIds) {
    const other = await read(id)
    if (!other || other.id !== id || other.userId !== primary.userId) continue
    if (!options.allowDraft && other.status !== 1) continue
    const candidate = await prepareMemberTour(other)
    if (!hasExplicit && (!candidate.plan || candidate.plan === plan)) continue
    resolved.push(candidate.tour)
  }
  return resolved
}

export async function comparisonFor(primary: TourDetail, plan: 'A' | 'B' | undefined,
  list: () => Promise<TourSummary[]>, read: (id: number) => Promise<TourDetail | undefined>) {
  const siblings = await comparisonsFor(primary, plan, list, read)
  return siblings[0]
}
