import test from 'node:test'
import assert from 'node:assert/strict'
import { buildUnit13PlanATemplate, buildUnit13PlanBTemplate } from '../src/utils/unit13Template.ts'
import { validateTourConfig } from '../src/utils/validateTourConfig.ts'

for (const [name, build, destination] of [
  ['A', buildUnit13PlanATemplate, 'living_sofa'],
  ['B', buildUnit13PlanBTemplate, 'guest_bed'],
]) {
  test('Unit 13 ' + name + ' links the room, geometry, hotspot and tour', () => {
    const scene = JSON.parse(JSON.stringify(build()))
    assert.deepEqual(validateTourConfig(scene), [])
    assert.ok(scene.povs.living.some(p => p.id === destination))
    assert.ok(scene.geometry.furnishings.some(p => p.povId === destination))
    assert.ok(scene.hotspots.some(h => h.povId === destination))
    assert.ok(scene.guidedTourSeq.includes(destination))
    if (name === 'B') assert.doesNotMatch(JSON.stringify(scene), /living_sofa|沙发/)
    for (const p of Object.values(scene.povs).flat()) assert.notDeepEqual(p.pos, p.target)
  })
}

test('editor flags detached interactive objects and invalid comparison IDs', () => {
  const scene = buildUnit13PlanATemplate()
  scene.geometry.shared[0].povId = 'removed'
  scene.comparisonTourId = -1
  const errors = validateTourConfig(scene)
  assert.ok(errors.some(e => e.includes('geometry.shared[0].povId')))
  assert.ok(errors.some(e => e.includes('对比方案')))
})

test('both plans load real glTF meshes with valid bounds, normals and triangle indices', async () => {
  const { readFile } = await import('node:fs/promises')
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const names = new Set([buildUnit13PlanATemplate(), buildUnit13PlanBTemplate()]
    .flatMap(s => s.geometry.furnishings.map(item => item.model)))
  assert.deepEqual(names, new Set(['sofa','chair','double','single']))
  for (const name of names) {
    const file = await readFile(new URL('../src/assets/furniture/' + name + '.glb', import.meta.url))
    const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
    let triangles = 0
    gltf.scene.traverse(obj => {
      if (!obj.isMesh) return
      const { attributes, index, boundingBox } = obj.geometry
      assert.ok(!boundingBox.isEmpty())
      assert.equal(attributes.position.count, attributes.normal.count)
      assert.ok(attributes.normal.array.every(Number.isFinite))
      assert.ok(index.array.every(i => i < attributes.position.count))
      triangles += index.count / 3
    })
    assert.ok(triangles > 500, name)
  }
})

test('invalid furniture references are rejected before preview', () => {
  const scene = buildUnit13PlanBTemplate()
  scene.geometry.furnishings.push({model: 'unknown', position: [0], povId: 'living_sofa'})
  assert.equal(validateTourConfig(scene).filter(e => e.includes('furnishings')).length, 3)
})

test('Plan A sofa fits exactly between the door casing and the window surround', async () => {
  const { readFile } = await import('node:fs/promises')
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const { Box3 } = await import('three')
  const { geometry, hotspots, povs } = buildUnit13PlanATemplate()
  const sofa = geometry.furnishings.find(f => f.model === 'sofa')
  const trim = geometry.shared.filter(p => p.type === 'box' && p.mat === 'walnut' && p.bounds[0] === 2086)
  const start = Math.max(...trim.filter(p => !p.cutaway).map(p => p.bounds[3]))
  const end = trim.find(p => p.cutaway === 'south').bounds[1]
  const bytes = await readFile(new URL('../src/assets/furniture/sofa.glb', import.meta.url))
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')
  scene.position.fromArray(sofa.position).multiplyScalar(.001)
  const bounds = new Box3().setFromObject(scene)
  assert.ok(Math.abs(bounds.min.z * 1000 - start) < 0.1)
  assert.ok(Math.abs(bounds.max.z * 1000 - end) < 0.1)
  for (const point of [...hotspots.filter(h => h.povId === sofa.povId), ...povs.living.filter(p => p.id === sofa.povId)]) {
    assert.equal(point.pos[2], (start + end) / 2000)
  }
})

test('shower reflection covers both sections between the top and bottom rails', () => {
  for (const build of [buildUnit13PlanATemplate, buildUnit13PlanBTemplate]) {
    const boxes = build().geometry.shared.filter(p => p.type === 'box')
    const panes = boxes.filter(p => p.mat === 'showerGlass')
    assert.equal(panes.length, 1)
    const [, start, , end, bottom, top] = panes[0].bounds
    const frame = boxes.filter(p => p.mat === 'charcoal' && p.bounds[0] < 780 && p.bounds[2] > 780)
    const rails = frame.filter(p => p.bounds[1] === 1735 && p.bounds[3] === 3025)
    assert.equal(bottom, Math.min(...rails.map(p => p.bounds[5])))
    assert.equal(top, Math.max(...rails.map(p => p.bounds[4])))
    assert.equal(start, 1742)
    assert.equal(end, 3025)
    assert.ok(frame.some(p => p.bounds[1] > start && p.bounds[3] < end && p.bounds[5] === top))
  }
})

import { cameraPhotoContext, resolveRoomPhoto } from '../src/components/tour/photoResolver.ts'

for (const build of [buildUnit13PlanATemplate, buildUnit13PlanBTemplate]) {
  test(build.name + ' follows free walking, turning and doorway boundaries', () => {
    const config = build()
    let previous
    const look = (x, z, dx, dz) => {
      previous = cameraPhotoContext(config, {
        room: 'bath', povId: 'bath_vanity', isBird: false,
        position: {x, z}, direction: {x:dx, z:dz},
      }, previous)
      return resolveRoomPhoto(config, previous)?.assetKey
    }
    assert.match(look(1.48, 1.89, 0, 1), /06_bath_vanity/)
    assert.match(look(1.48, 1.89, -.66, .75), /05_bath/)
    assert.match(look(1.48, 1.89, 0, 1), /06_bath_vanity/)
    assert.match(look(1.48, 1.7, 0, 1), /bath/)
    assert.match(look(1.48, 1.19, -1, 0), /04b_foyer/)
    assert.match(look(.32, 1.19, -1, 0), /04_kitchen/)
    assert.match(look(1.5, 4.0, 0, 1), /07_bedroom/)
    assert.match(look(.76, 4.51, -1, 0), /08_bedroom/)
  })
}

test('orbiting to the other side selects the reverse overview', () => {
  const config = buildUnit13PlanATemplate()
  const ctx = cameraPhotoContext(config, {room:'birdseye', povId:'bird_se', isBird:true,
    position:{x:-3,z:-4}, direction:{x:.65,z:1}})
  assert.match(resolveRoomPhoto(config,ctx).assetKey, /view2/)
})

import { prepareMemberTour, comparisonFor } from '../src/utils/memberTour.ts'

const memberPlan = { id: 1, userId: 13, status: 1, sceneType: 'procedural', assets: [],
  sceneConfig: { comparisonTourId: 2, geometry: { shared: Array(196).fill({ mat: 'custom' }) } } }

test('a customized layout with the old object count stays intact', async () => {
  const result = await prepareMemberTour(memberPlan)
  assert.equal(result.tour, memberPlan)
  assert.equal(result.plan, undefined)
})

test('explicit comparison requires the requested published plan and same member', async () => {
  const other = { ...memberPlan, id: 2 }
  const compare = candidate => comparisonFor(memberPlan, undefined, assert.fail, async id => {
    assert.equal(id, 2)
    return candidate
  })
  assert.equal(await compare(other), other)
  for (const invalid of [undefined, memberPlan, { ...other, status: 0 }, { ...other, userId: 14 }]) {
    assert.equal(await compare(invalid), undefined)
  }
})

test('automatic pairing skips ambiguous or customized candidates', async () => {
  const primary = { ...memberPlan, sceneConfig: {} }
  const other = { ...memberPlan, id: 2 }
  assert.equal(await comparisonFor(primary, 'A', async () => [other, { ...other, id: 3 }], assert.fail), undefined)
  assert.equal(await comparisonFor(primary, 'A', async () => [other], async () => other), undefined)
  assert.equal(await comparisonFor(primary, undefined, assert.fail, assert.fail), undefined)
})

test('multi-plan comparisonTourIds resolves 3+ sibling plans and validates custom GLB furnishings', async () => {
  const { comparisonsFor } = await import('../src/utils/memberTour.ts')
  const planA = buildUnit13PlanATemplate()
  planA.comparisonTourIds = [2, 3]
  planA.geometry.furnishings.push({ model: 'custom-sofa.glb', position: [1000, 0, 1000] })
  assert.deepEqual(validateTourConfig(planA, { modelAssetKeys: new Set(['custom-sofa.glb']) }), [])
  assert.ok(validateTourConfig(planA, { modelAssetKeys: new Set() }).some(e => e.includes('custom-sofa.glb')))

  const makeTour = (id, badge) => ({
    id, userId: 7, status: 1, sceneType: 'procedural', title: `Plan ${badge}`, badge, assets: [],
    sceneConfig: id === 1 ? planA : buildUnit13PlanBTemplate(),
  })
  const byId = new Map([[2, makeTour(2, 'B')], [3, makeTour(3, 'C')]])
  const siblings = await comparisonsFor(makeTour(1, 'A'), undefined, async () => [], async id => byId.get(id))
  assert.deepEqual(siblings.map(t => t.id), [2, 3])
})

test('Plan A keeps Unit 13 wall spans and CAD window openings in millimetres', () => {
  const { geometry } = buildUnit13PlanATemplate()
  assert.equal(geometry.units, 'mm')
  const windows = geometry.shared.filter(p => p.type === 'window')
  assert.deepEqual(windows.map(w => w.bounds), [
    [-1341,1650,-590,1830], [-250,2802,0,3205], [-250,4037,0,4740],
    [204,6315,2000,6465], [2638,5415,4787,5565],
  ])
  for (const { bounds: [x1,d1,x2,d2], orient } of windows) {
    const ends = geometry.shared.filter(p => p.type === 'box' && p.mat === 'wallCream')
    if (orient === 'H') {
      assert.ok(ends.some(({ bounds: b }) => b[2] === x1 && b[1] === d1))
      assert.ok(ends.some(({ bounds: b }) => b[0] === x2 && b[1] <= d1 && b[3] >= d2))
    } else {
      assert.ok(ends.some(({ bounds: b }) => b[3] === d1 && b[0] === x1))
      assert.ok(ends.some(({ bounds: b }) => b[1] === d2 && b[0] === x1))
    }
  }
})

test('Plan A door openings, swing direction and cabinet clearances', () => {
  const { geometry, walkableZones } = buildUnit13PlanATemplate()
  const boxes = geometry.shared.filter(p => p.type === 'box')
  const openings = boxes.filter(p => p.mat === 'wallCream' && p.bounds[4] === 2100)
  assert.deepEqual(openings.slice(0,2).map(p => p.bounds.slice(0,4)), [
    [1575,-250,2545,0], [1126,1650,2000,1735],
  ])
  const [entry,bath] = geometry.shared.filter(p => p.type === 'door')
  assert.deepEqual([entry.openAngle,bath.openAngle], [-90,270])
  const cabinet = boxes.find(p => p.mat === 'cabCream' && p.bounds[4] === 150 && p.bounds[1] === 0)
  assert.equal(cabinet.bounds[0] - openings[0].bounds[2],75)
  assert.equal(cabinet.bounds[2] - cabinet.bounds[0],1100)
  const vanity = boxes.filter(p => p.povId === 'bath_vanity')
  const front = Math.min(...vanity.map(p => p.bounds[1]))
  assert.ok(bath.hd + Math.hypot(bath.width, bath.thick / 2) < front)
  const passage = walkableZones.find(p => p.zMin < 1.65 && p.zMax > 1.735 && p.xMax < 2)
  assert.ok(passage.xMin * 1000 > 1126 && passage.xMax * 1000 < bath.hx - 35)
})
