#!/usr/bin/env node
/**
 * Package the upgraded Unit 13 Plan A & Plan B configs together with reference images
 * into a ready-to-upload Admin ZIP package (manifest.json v1).
 *
 * Usage:
 *   node scripts/pack_tour_zip.mjs <images_dir> [output.zip]
 *
 * Example:
 *   node scripts/pack_tour_zip.mjs "$HOME/Downloads/Unit13_3D_Interactive_Tour" ./Unit13_package.zip
 */

import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildUnit13PlanATemplate, buildUnit13PlanBTemplate } from '../view/src/utils/unit13Template.ts'
import { collectImageAssetKeys } from '../view/src/utils/validateTourConfig.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const srcDir = process.argv[2]
const outZip = path.resolve(process.argv[3] || path.join(process.cwd(), 'Unit13_package.zip'))

if (!srcDir || !existsSync(srcDir)) {
  console.error('Usage: node scripts/pack_tour_zip.mjs <images_dir> [output.zip]')
  process.exit(1)
}

function indexImages(dir, map = new Map()) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || name === '__MACOSX') continue
    const full = path.join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) {
      indexImages(full, map)
    } else if (/\.(jpe?g|png|webp)$/i.test(name)) {
      if (!map.has(name)) map.set(name, full)
    }
  }
  return map
}

const availableImages = indexImages(srcDir)
const planA = buildUnit13PlanATemplate()
const planB = buildUnit13PlanBTemplate()

const neededImages = new Set([
  ...collectImageAssetKeys(planA),
  ...collectImageAssetKeys(planB),
])

const missing = []
for (const key of neededImages) {
  if (!availableImages.has(key)) missing.push(key)
}
if (missing.length > 0) {
  console.warn(`Warning: ${missing.length} referenced image(s) not found in ${srcDir}: ${missing.join(', ')}`)
  // Filter missing photos out so the packaged ZIP passes strict validation cleanly
  const present = new Set([...neededImages].filter((k) => availableImages.has(k)))
  for (const cfg of [planA, planB]) {
    cfg.roomPhotos = cfg.roomPhotos?.filter((p) => present.has(p.assetKey))
    cfg.gallerySections = cfg.gallerySections
      ?.map((s) => ({ ...s, items: s.items.filter((i) => present.has(i.assetKey)) }))
      .filter((s) => s.items.length > 0)
  }
}

const stage = mkdtempSync(path.join(tmpdir(), 'yashe-pack-'))
try {
  mkdirSync(path.join(stage, 'plans'), { recursive: true })
  mkdirSync(path.join(stage, 'images'), { recursive: true })

  writeFileSync(path.join(stage, 'plans', 'planA.json'), JSON.stringify(planA, null, 2))
  writeFileSync(path.join(stage, 'plans', 'planB.json'), JSON.stringify(planB, null, 2))

  let copied = 0
  for (const key of neededImages) {
    const src = availableImages.get(key)
    if (src) {
      cpSync(src, path.join(stage, 'images', key))
      copied++
    }
  }

  const coverA = planA.roomPhotos?.[0]?.assetKey
  const coverB = planB.roomPhotos?.[0]?.assetKey
  const manifest = {
    version: 1,
    projectName: 'Unit 13',
    plans: [
      {
        key: 'planA',
        file: 'plans/planA.json',
        title: 'Unit 13 · 方案 A（一房一厅）',
        subtitle: '现代胡桃木极简 · 客厅/餐厅/主卧完整互动',
        badge: '方案 A',
        sceneType: 'procedural',
        cover: coverA ? `images/${coverA}` : null,
      },
      {
        key: 'planB',
        file: 'plans/planB.json',
        title: 'Unit 13 · 方案 B（两房布局）',
        subtitle: '次卧单人床 + 长虹玻璃隔断',
        badge: '方案 B',
        sceneType: 'procedural',
        cover: coverB ? `images/${coverB}` : null,
      },
    ],
  }
  writeFileSync(path.join(stage, 'manifest.json'), JSON.stringify(manifest, null, 2))

  if (existsSync(outZip)) rmSync(outZip)
  execFileSync('zip', ['-rq', outZip, 'manifest.json', 'plans', 'images'], { cwd: stage })
  console.log(`Packed ${outZip} (2 plans, ${copied} images)`)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
