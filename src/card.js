// The card as closed solids, built from the measures in dims.js. All lengths are millimetres.
// x runs from the inner face of the bracket to the far end, y up from the edge contacts, z from the board to the fans.
import * as THREE from 'three'
import { blade, clamp, disc, ease, lathe, material, merge, ring, rounded, tube, volume } from '../kit/kit.js'
import { COUNT, D } from './dims.js'

// Parts that touch share a face. A small depth step for each layer, from the board outward, decides which one is drawn.
const layer = (n, options) => material({ ...options, polygonOffset: n > 0, polygonOffsetUnits: -4 * n })
const paint = { roughness: 0.42, metalness: 0.1, clearcoat: 0.3, clearcoatRoughness: 0.4 }
const M = {
  board: layer(0, { color: [0.05, 0.062, 0.072], roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3 }),
  carrier: layer(1, { color: [0.12, 0.14, 0.15], roughness: 0.5 }),
  epoxy: layer(1, { color: [0.012, 0.013, 0.015], roughness: 0.42 }),
  ferrite: layer(1, { color: [0.2, 0.21, 0.22], roughness: 0.6, metalness: 0.4 }),
  can: layer(1, { color: [0.8, 0.8, 0.81], roughness: 0.3, metalness: 1 }),
  nylon: layer(1, { color: [0.03, 0.032, 0.035], roughness: 0.45 }),
  steel: layer(1, { color: [0.7, 0.71, 0.72], roughness: 0.28, metalness: 1 }),
  gold: layer(1, { color: [1, 0.74, 0.32], roughness: 0.22, metalness: 1 }),
  silicon: layer(2, { color: [0.3, 0.32, 0.36], roughness: 0.12, metalness: 1 }),
  ceramic: layer(2, { color: [0.5, 0.42, 0.32], roughness: 0.5 }),
  pad: layer(2, { color: [0.42, 0.46, 0.5], roughness: 0.85 }),
  cast: layer(4, { color: [0.5, 0.52, 0.54], roughness: 0.46, metalness: 0.9 }),
  nickel: layer(4, { color: [0.74, 0.73, 0.71], roughness: 0.22, metalness: 1 }),
  copper: layer(5, { color: [0.95, 0.5, 0.34], roughness: 0.26, metalness: 1 }),
  fin: layer(5, { color: [0.52, 0.54, 0.56], roughness: 0.4, metalness: 1 }),
  screw: layer(5, { color: [0.12, 0.125, 0.13], roughness: 0.35, metalness: 1 }),
  fan: layer(6, { color: [0.016, 0.018, 0.021], roughness: 0.34 }),
  blade: layer(7, { color: [0.016, 0.018, 0.021], roughness: 0.34 }),
  hub: layer(7, { color: [0.62, 0.64, 0.66], ...paint }),
  shroud: layer(8, { color: [0.62, 0.64, 0.66], ...paint }),
  back: layer(0, { color: [0.5, 0.52, 0.54], ...paint }),
}

// ---------------------------------------------------------------- outlines

const rect = (path, x0, y0, x1, y1, r) => {
  path.moveTo(x0 + r, y0); path.lineTo(x1 - r, y0); path.quadraticCurveTo(x1, y0, x1, y0 + r); path.lineTo(x1, y1 - r)
  path.quadraticCurveTo(x1, y1, x1 - r, y1); path.lineTo(x0 + r, y1); path.quadraticCurveTo(x0, y1, x0, y1 - r)
  path.lineTo(x0, y0 + r); path.quadraticCurveTo(x0, y0, x0 + r, y0)
  return path
}
const outline = (...a) => rect(new THREE.Shape(), ...a)
const opening = (...a) => rect(new THREE.Path(), ...a)
const line = (path, points) => { points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath(); return path }
const round = (x, y, r) => new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true)
/** a plate of exact size and thickness t with chamfer b. A plain bevel would make the plate larger. */
const plate = (shape, t, b = 0, curveSegments = 24) =>
  new THREE.ExtrudeGeometry(shape, { depth: t - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments }).translate(0, 0, b - t / 2)
const plateYZ = (shape, t, b, segments) => plate(shape, t, b, segments).rotateY(-Math.PI / 2) // shape in (z, y)
const box = (w, h, d, x, y, z, r = 0) => (r ? rounded(w, h, d, r) : new THREE.BoxGeometry(w, h, d)).translate(x, y, z)
const alongZ = (g) => g.rotateX(Math.PI / 2)
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i))

// ---------------------------------------------------------------- places

const DIE = [105, 64]
const FAN_X = [56, 56 + D.fanPitch, 56 + 2 * D.fanPitch], FAN_Y = 69
const PAD_TOP = 2.8 // underside of the baseplate
const CHAMBER_Z = D.carrierThick + D.dieThick + 0.1, CHAMBER_TOP = CHAMBER_Z + D.chamberThick
const SHROUD_Z = D.cardThick - D.shroudThick - D.boardThick - 3 - D.backplateThick
const BACK_Z = -D.boardThick - 3 // the backplate stands 3 mm behind the board
const FAR_X = D.cardLength - D.bracketThick
const FIN = { x: 13.2, y0: 13, y1: 122, top: 29.3, over: 7.5, through: BACK_Z, throughX: 237, socket: [201, 229, 99] }
const SOCKET = { x: 215, y0: 102.5, y1: 115.5, t: 10.5 }
const PORTS = [[25, 15.2], [46, 16.5], [67, 16.5], [88, 16.5]] // centre and width: HDMI, then three DisplayPort
const PORT = { height: 6.2, depth: 13 }

// ---------------------------------------------------------------- heat pipes and fins

/** a path of straight runs whose corners are rounded with radius r */
function bent(points, r) {
  const p = points.map((q) => new THREE.Vector3(...q)), path = new THREE.CurvePath()
  let from = p[0]
  for (let i = 1; i < p.length - 1; i++) {
    const d1 = p[i].clone().sub(p[i - 1]), d2 = p[i + 1].clone().sub(p[i])
    const cut = Math.min(r * Math.tan(d1.angleTo(d2) / 2), d1.length() * 0.45, d2.length() * 0.45)
    const a = p[i].clone().addScaledVector(d1.normalize(), -cut), b = p[i].clone().addScaledVector(d2.normalize(), cut)
    path.add(new THREE.LineCurve3(from, a)); path.add(new THREE.QuadraticBezierCurve3(a, p[i], b)); from = b
  }
  path.add(new THREE.LineCurve3(from, p.at(-1)))
  return path
}
function pipeSolid(path) {
  const r = D.pipe / 2, ends = [[0, -1], [1, 1]].map(([t, sign]) => new THREE.CircleGeometry(r, 16)
    .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), path.getTangentAt(t).multiplyScalar(sign)))
    .translate(...path.getPointAt(t)))
  return merge([new THREE.TubeGeometry(path, 240, r, 16), ...ends])
}
/** the hole that a pipe needs in the fin at x: the outline of the pipe inside the thickness of the fin, 0.15 mm larger */
function pipeHole(samples, x) {
  const points = [], r = D.pipe / 2, up = new THREE.Vector3(0, 1, 0), q = new THREE.Vector3()
  for (const { p, t } of samples) {
    if (Math.abs(p.x - x) > r + D.finThick / 2) continue
    const n = up.clone().cross(t).normalize(), b = t.clone().cross(n)
    for (let j = 0; j < 32; j++) {
      const a = (j / 32) * Math.PI * 2
      q.copy(p).addScaledVector(n, r * Math.cos(a)).addScaledVector(b, r * Math.sin(a))
      if (Math.abs(q.x - x) <= D.finThick / 2) points.push([q.z, q.y])
    }
  }
  if (points.length < 3) return null
  // convex hull, counter clockwise
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (list) => list.reduce((h, p) => {
    while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) <= (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0])) h.pop()
    return h.push(p), h
  }, []).slice(0, -1)
  const hull = [...half(points), ...half(points.reverse())], n = hull.length
  const wide = hull.map(([z, y], i) => {
    const a = hull[(i - 1 + n) % n], c = hull[(i + 1) % n], l = Math.hypot(c[0] - a[0], c[1] - a[1])
    return [z + (0.15 * (c[1] - a[1])) / l, y - (0.15 * (c[0] - a[0])) / l]
  })
  const zs = wide.map((p) => p[0]), ys = wide.map((p) => p[1])
  return { wide, z0: Math.min(...zs), z1: Math.max(...zs), y0: Math.min(...ys), y1: Math.max(...ys), area: Math.abs(THREE.ShapeUtils.area(wide.map(([a, b]) => new THREE.Vector2(a, b)))) }
}
function cooler() {
  const r = D.pipe / 2, low = CHAMBER_TOP + r, high = 21.5
  const paths = range(COUNT.pipes, (i) => { const a = 24 + i * 16.5, b = 45.5 + i * 7.5; return bent([[16, a, high], [45, a, high], [75, b, low], [135, b, low], [165, a, high], [296, a, high]], 10) })
  const samples = paths.map((path) => range(1001, (k) => ({ p: path.getPointAt(k / 1000), t: path.getTangentAt(k / 1000) })))
  const fins = [], frames = []
  let area = 0
  for (let i = 0; i < COUNT.fins; i++) {
    const x = FIN.x + i * D.finPitch, top = x > FIN.socket[0] && x < FIN.socket[1] ? FIN.socket[2] : FIN.y1
    let from = x > FIN.throughX ? FIN.through : FIN.over
    let holes = samples.map((s) => pipeHole(s, x)).filter((h) => h && h.y0 < top && h.y1 > FIN.y0)
    // where a hole would break the edge of the fin or the next hole, the fin stands on that pipe
    for (let again = true; again;) {
      const bad = holes.find((h) => h.z0 < from + 0.4 || h.y0 < FIN.y0 + 0.4 || h.y1 > top - 0.4 ||
        holes.some((o) => o !== h && o.z0 < h.z1 + 0.4 && o.z1 > h.z0 - 0.4 && o.y0 < h.y1 + 0.4 && o.y1 > h.y0 - 0.4))
      if ((again = !!bad)) { from = Math.max(from, bad.z1); holes = holes.filter((h) => h !== bad) }
    }
    const shape = line(new THREE.Shape(), [[from, FIN.y0], [FIN.top, FIN.y0], [FIN.top, top], [from, top]])
    shape.holes = holes.map((h) => line(new THREE.Path(), h.wide))
    fins.push(plateYZ(shape, D.finThick).translate(x, 0, 0))
    if (i % 4 === 0 || i === COUNT.fins - 1) frames.push(box(D.finThick, top - FIN.y0, FIN.top - from, x, (top + FIN.y0) / 2, (FIN.top + from) / 2))
    area += 2 * ((FIN.top - from) * (top - FIN.y0) - holes.reduce((sum, h) => sum + h.area, 0))
  }
  return { fins: merge(fins), frames: merge(frames), pipes: merge(paths.map(pipeSolid)), area }
}

// ---------------------------------------------------------------- the parts

const SOLDERED = 5 // the depth of all that sits on the board
const BEFORE_KEY = 11 // contacts between the bracket and the key notch

/**
 * Builds the card. Each part has its solids, the way it takes when the card comes apart (`apart`), and the way it is pulled out from there (`pull`).
 * `side` is 1 in front of the board, -1 behind it and 0 for the board and the bracket. `depth` counts the layers from the outside.
 * `unit` is the box that is measured: the whole part, or one piece where a part has many.
 */
export function buildCard() {
  const parts = []
  const add = (id, side, depth, apart, pull, solids, unit) => {
    const object = new THREE.Group()
    object.name = id
    for (const [geometry, look] of solids) object.add(Object.assign(new THREE.Mesh(geometry, M[look]), { castShadow: true, receiveShadow: true, name: look }))
    parts.push({ id, side, depth, apart: new THREE.Vector3(...apart), pull: new THREE.Vector3(...pull), object, unit: unit ?? new THREE.Box3().setFromObject(object) })
    return object
  }
  const unitOf = (g) => { g.computeBoundingBox(); return g.boundingBox.clone() }
  /** many equal pieces in one part. The first one is measured. */
  const row = (list, look) => [[merge(list), look]]

  // shroud: the front with three openings, two ends, and lips that close the gap to the fins
  const face = outline(3, 12, FAR_X, D.cardHeight, 7)
  face.holes = FAN_X.map((x) => round(x, FAN_Y, D.fanHole / 2))
  const lipX = [5.6, FAR_X - 2.2], lipZ = [29.5, SHROUD_Z]
  add('shroud', 1, 0, [0, 0, 185], [0, 0, 40], [[merge([
    plate(face, D.shroudThick, 0.7, 48).translate(0, 0, SHROUD_Z + D.shroudThick / 2),
    plateYZ(outline(BACK_Z, 12, SHROUD_Z, D.cardHeight, 3), 2.2, 0.3).translate(FAR_X - 1.1, 0, 0),
    plateYZ(outline(FIN.over, 12, SHROUD_Z, D.cardHeight, 3), 2.2, 0.3).translate(4.5, 0, 0),
    ...[12.7, D.cardHeight - 0.7].map((y) => box(lipX[1] - lipX[0], 1.4, lipZ[1] - lipZ[0], (lipX[0] + lipX[1]) / 2, y, (lipZ[0] + lipZ[1]) / 2, 0.4)),
  ]), 'shroud']])

  // fans: the middle one turns the other way
  const hubR = 17.8
  const wing = (s) => ring(blade({ r0: hubR + 0.05, r1: D.fanTip / 2 - 0.05, chord: [17, 26], thick: [0.12, 0.07], camber: [0.08 * s, 0.05 * s], twist: -0.3 * s, pitch: 1.15 * s, lean: 6 * s }), COUNT.blades).translate(0, 0, 36.6)
  const wings = [wing(1), wing(-1)]
  const rotor = merge([
    alongZ(lathe([[0, 31.3], [hubR, 31.3], [hubR, 40.5], [16.8, 42.3], [15.5, 42.5], [0, 42.5]], 64)),
    alongZ(tube(D.fanTip / 2 + 1, D.fanTip / 2, 3.6)).translate(0, 0, 38.6),
  ])
  const cap = alongZ(tube(13.5, 12.4, 0.3, 64)).translate(0, 0, 42.67)
  const frame = merge([
    alongZ(tube(D.fanHole / 2 + 1.5, D.fanHole / 2, SHROUD_Z - 29.5)).translate(0, 0, (29.5 + SHROUD_Z) / 2),
    alongZ(disc(12, 1.5, 0.3)).translate(0, 0, 30.25),
    ...[90, 210, 330].map((a) => box(35.2, 3, 1.5, 28.8, 0, 30.25, 0.5).rotateZ(THREE.MathUtils.degToRad(a))),
  ])
  const rotors = FAN_X.map((x, i) => {
    const fan = add(`fan-${i + 1}`, 1, 1, [0, 0, 120], [0, 0, 30], [[frame, 'fan']], unitOf(frame.clone().translate(x, FAN_Y, 0)))
    const spin = new THREE.Group()
    for (const [g, look] of [[wings[i % 2], 'blade'], [rotor, 'fan'], [cap, 'hub']]) spin.add(Object.assign(new THREE.Mesh(g, M[look]), { castShadow: true, receiveShadow: true, name: look }))
    fan.add(spin); fan.position.set(x, FAN_Y, 0)
    return spin
  })

  const { fins, frames, pipes, area } = cooler()
  const chamber = merge([box(D.chamber, D.chamber, D.chamberThick, ...DIE, (CHAMBER_Z + CHAMBER_TOP) / 2, 1.2)])
  const sink = add('heatsink', 1, 2, [0, 0, 70], [0, 0, 40], [[fins, 'fin'], [pipes, 'copper'], [chamber, 'nickel']])
  sink.children[0].userData.frames = frames

  // baseplate with windows for the vapour chamber, the chokes and the memory power
  const base = outline(15, 12, 200, 108, 4), half = D.chamber / 2 + 1
  base.holes = [opening(22, 30, 42, 53, 1.5), opening(DIE[0] - half, DIE[1] - half, DIE[0] + half, DIE[1] + half, 3), opening(163.5, 13.5, 188.5, 101.5, 2)]
  const baseplate = plate(base, D.baseThick, 0.3).translate(0, 0, PAD_TOP + D.baseThick / 2)
  const screw = alongZ(lathe([[0, 0], [2.2, 0], [2.2, 1.1], [1.6, 1.6], [0, 1.6]], 20))
  add('baseplate', 1, 3, [0, 0, 36], [0, 0, 30], [[merge([baseplate]), 'cast'],
    [merge([[30, 20], [30, 100], [195, 20], [195, 100], [70, 16], [140, 16]].map(([x, y]) => screw.clone().translate(x, y, PAD_TOP + D.baseThick))), 'screw']], unitOf(baseplate))

  const chips = [[65, 34], [65, 64], [65, 94], [145, 34], [145, 64], [145, 94], [93, 98.5], [117, 98.5]]
  const onChip = ([x, y], i, from, to) => box(i < 6 ? D.memoryWidth : D.memoryLength, i < 6 ? D.memoryLength : D.memoryWidth, to - from, x, y, (from + to) / 2, 0.2)
  const pads = [...chips.map((c, i) => onChip(c, i, D.memoryThick, PAD_TOP)), box(5.5, 90, PAD_TOP - D.stageThick, 158, 57.5, (D.stageThick + PAD_TOP) / 2, 0.2)]
  add('pads', 1, 4, [0, 0, 14], [0, 0, 16], row(pads, 'pad'), unitOf(pads[0]))

  // everything that is soldered to the front of the board
  const front = (id, solids, unit) => add(id, 1, SOLDERED, [0, 0, 0], [0, 0, 24], solids, unit)
  const carrier = box(D.carrier, D.carrier, D.carrierThick, ...DIE, D.carrierThick / 2, 0.5)
  front('gpu', [
    [merge([carrier]), 'carrier'],
    [merge([box(D.dieWidth, D.dieHeight, D.dieThick, ...DIE, D.carrierThick + D.dieThick / 2, 0.15)]), 'silicon'],
    [merge(range(28, (i) => {
      const s = (i % 7) / 6 - 0.5, [x, y, w, h] = [[s * 26, -14.5, 1, 0.5], [s * 26, 14.5, 1, 0.5], [-14.5, s * 26, 0.5, 1], [14.5, s * 26, 0.5, 1]][Math.floor(i / 7)]
      return box(w, h, 0.5, DIE[0] + x, DIE[1] + y, D.carrierThick + 0.25)
    })), 'ceramic'],
  ], unitOf(carrier).expandByPoint(new THREE.Vector3(...DIE, D.carrierThick + D.dieThick)))
  const memory = chips.map((c, i) => onChip(c, i, 0, D.memoryThick))
  front('memory', row(memory, 'epoxy'), unitOf(memory[0]))
  const rows = range(COUNT.stages / 2, (i) => 20 + i * 12.5)
  const stage = (x, y, z) => box(D.stageWidth, D.stageHeight, D.stageThick, x, y, z, 0.15)
  const stages = rows.map((y) => stage(158, y, D.stageThick / 2))
  front('stages', row(stages, 'epoxy'), unitOf(stages[0]))
  const chokes = rows.flatMap((y) => [170.5, 181.5].map((x) => box(D.choke, D.choke, D.chokeThick, x, y, D.chokeThick / 2, 0.9)))
  front('chokes', row(chokes, 'ferrite'), unitOf(chokes[0]))
  const coils = [36, 47].map((y) => box(8, 8, 5, 36, y, 2.5, 0.7))
  front('memory-power', [[merge(coils), 'ferrite'], [merge([36, 47].map((y) => box(4, 5, D.stageThick, 27, y, D.stageThick / 2, 0.15))), 'epoxy']], unitOf(coils[0]))
  const cans = range(COUNT.capacitors, (i) => alongZ(disc(D.capDiameter / 2, D.capLength, 0.6, 24)).translate(208.5 + (i % 2) * 7.8, 22 + Math.floor(i / 2) * 9.8, D.capLength / 2))
  front('capacitors', row(cans, 'can'), unitOf(cans[0]))
  const control = [box(5, 5, 0.9, 194, 104, 0.45, 0.2), box(4.9, 6, 1.5, 46, 104, 0.75, 0.3)]
  front('control', row(control, 'epoxy'), unitOf(control[0]))

  // power socket: twelve openings for power and four small ones, on the upper edge
  const socket = outline(-SOCKET.t / 2, -10.15, SOCKET.t / 2, 10.15, 0.8)
  socket.holes = [
    ...range(12, (i) => { const x = ((i % 6) - 2.5) * D.socketPitch, z = (Math.floor(i / 6) - 0.5) * D.socketPitch - 0.8; return opening(z - 1.1, x - 1.1, z + 1.1, x + 1.1, 0.3) }),
    ...range(4, (i) => { const x = (i - 1.5) * 2; return opening(3.2, x - 0.5, 4.2, x + 0.5, 0.15) }),
  ]
  const depth = SOCKET.y1 - SOCKET.y0
  const housing = merge([
    plateYZ(socket, depth - 3, 0, 6).rotateZ(Math.PI / 2).translate(SOCKET.x, SOCKET.y1 - (depth - 3) / 2, SOCKET.t / 2),
    box(20.3, 3, SOCKET.t, SOCKET.x, SOCKET.y0 + 1.5, SOCKET.t / 2),
  ])
  front('socket', [[housing, 'nylon']])

  // display outputs: steel shells with a tongue, against the bracket
  const shells = PORTS.map(([y, w]) => {
    const s = outline(-PORT.height / 2, -w / 2, PORT.height / 2, w / 2, 0.8)
    s.holes = [opening(-PORT.height / 2 + 0.7, -w / 2 + 0.7, PORT.height / 2 - 0.7, w / 2 - 0.7, 0.5)]
    return plateYZ(s, PORT.depth, 0.2, 6).translate(PORT.depth / 2, y, PORT.height / 2)
  })
  front('outputs', [[merge(shells), 'steel'], [merge(PORTS.flatMap(([y, w]) => [box(10.6, w - 4, 1.3, 6.5, y, 2.6, 0.3), box(1.2, w - 2, PORT.height - 2, PORT.depth - 0.7, y, PORT.height / 2)])), 'nylon']], unitOf(shells[1]))

  // the board with its edge, cut for the key
  const [e0, keyX] = [D.keyAt - D.keyGap / 2 - (BEFORE_KEY - 1) * D.contactPitch - 0.65, D.keyAt - D.keyWidth / 2], e1 = e0 + D.edgeLength
  const board = plate(line(new THREE.Shape(), [
    [0, D.edgeDepth], [e0, D.edgeDepth], [e0, 0.6], [e0 + 0.6, 0], [keyX, 0], [keyX, D.keyDepth], [keyX + D.keyWidth, D.keyDepth], [keyX + D.keyWidth, 0],
    [e1 - 0.6, 0], [e1, 0.6], [e1, D.edgeDepth], [D.boardLength, D.edgeDepth], [D.boardLength, D.boardHeight], [0, D.boardHeight],
  ]), D.boardThick, 0.12).translate(0, 0, -D.boardThick / 2)
  add('board', 0, 0, [0, 0, 0], [0, -140, 0], [[merge([board]), 'board']])
  const contactX = [...range(BEFORE_KEY, (i) => D.keyAt - D.keyGap / 2 - i * D.contactPitch), ...range(COUNT.contacts - BEFORE_KEY, (i) => D.keyAt + D.keyGap / 2 + i * D.contactPitch)]
  const foil = 0.035, contacts = contactX.flatMap((x) => [foil / 2, -D.boardThick - foil / 2].map((z) => box(D.contactWidth, D.contactLength, foil, x, 1 + D.contactLength / 2, z)))
  add('contacts', 0, SOLDERED, [0, 0, 0], [0, -16, 0], row(contacts, 'gold'), unitOf(contacts[0]))

  // the back of the board
  const rear = rows.map((y) => stage(176, y, -D.boardThick - D.stageThick / 2))
  add('stages-back', -1, SOLDERED, [0, 0, 0], [0, 0, -14], row(rear, 'epoxy'), unitOf(rear[0]))
  const small = range(64, (i) => box(1, 0.5, 0.5, DIE[0] - 8.4 + (i % 8) * 2.4, DIE[1] - 8.4 + Math.floor(i / 8) * 2.4, -D.boardThick - 0.25))
  add('capacitors-back', -1, SOLDERED, [0, 0, 0], [0, 0, -14], row(small, 'ceramic'), unitOf(small[0]))
  add('pad-back', -1, 1, [0, 0, -24], [0, 0, -16], [[merge([box(46, 46, D.padThick, ...DIE, -D.boardThick - 0.5 - D.padThick / 2, 0.4)]), 'pad']])

  const back = outline(1, 9.5, FAR_X, 124, 6)
  back.holes = range(7, (i) => opening(246.5 + i * 6.7, 20, 250.5 + i * 6.7, 112, 2))
  const backplate = plate(back, D.backplateThick, 0.3).translate(0, 0, BACK_Z - D.backplateThick / 2)
  const flat = lathe([[0, 0], [2.6, 0], [2.6, 1.1], [2.1, 1.5], [1.1, 1.5], [1.1, 0.9], [0, 0.9]], 24).rotateX(-Math.PI / 2)
  add('backplate', -1, 0, [0, 0, -62], [0, 0, -36], [[merge([backplate]), 'back'],
    [merge([[81, 40], [129, 40], [81, 88], [129, 88], [20, 16], [20, 117], [225, 16], [225, 117], [295, 16], [295, 117]].map(([x, y]) => flat.clone().translate(x, y, BACK_Z - D.backplateThick))), 'screw']], unitOf(backplate))

  // bracket for two slots: openings for the outputs, air holes, a tongue below and a tab with a screw hole above
  const z0 = BACK_Z - D.backplateThick - 0.43, z1 = z0 + D.bracketWidth, top = 116.6, foot = top - D.bracketLength
  const sheet = line(new THREE.Shape(), [[z0, 4], [-4, 4], [-2, foot], [4, foot], [6, 4], [z1, 4], [z1, top], [z0, top]])
  sheet.holes = PORTS.map(([y, w]) => opening(-0.3, y - w / 2 - 0.3, PORT.height + 0.3, y + w / 2 + 0.3, 1))
  for (let r = 0; r < 19; r++) for (let c = 0; c < 4; c++) {
    const z = 12 + c * 5.6 + (r % 2) * 2.8, y = 9 + r * 5.4
    if (z < z1 - 3.4 && y < 110) sheet.holes.push(line(new THREE.Path(), range(6, (k) => { const a = ((k + 0.5) / 3) * Math.PI; return [z + 2.3 * Math.cos(a), y + 2.3 * Math.sin(a)] })))
  }
  const tab = outline(-D.bracketThick - 9.6, z0, -D.bracketThick, z1, 0.8)
  tab.holes = [round(-D.bracketThick - 4.8, 13, 1.9)]
  add('bracket', 0, 0, [-60, 0, 0], [-30, 0, 0], [[merge([
    plateYZ(sheet, D.bracketThick, 0.1).translate(-D.bracketThick / 2, 0, 0),
    plate(tab, D.bracketThick, 0.1).rotateX(Math.PI / 2).translate(0, top - D.bracketThick / 2, 0),
  ]), 'steel']])

  // what the heat calculation needs from the model
  const mm = 1e-3, channel = (D.finPitch - D.finThick) * mm
  const heat = {
    finArea: area * mm ** 2,
    channel,
    channelDepth: (FIN.top - FIN.over) * mm,
    channelArea: D.fanPitch * mm * (FIN.y1 - FIN.y0) * mm * (channel / (D.finPitch * mm)), // open area below one fan
    // joule per kelvin: aluminium 2,700 kg/m3 x 900, copper 8,960 x 385, silicon 2,330 x 705. Pipes and chamber are hollow: 55 % and 60 % solid, assumed.
    finCapacity: ((volume(fins) + volume(baseplate)) * 2.43 + volume(pipes) * 3.45 * 0.55) * mm,
    chamberCapacity: (volume(chamber) * 3.45 * 0.6 + D.dieWidth * D.dieHeight * D.dieThick * 1.643) * mm,
  }
  return { parts, rotors, heat, fans: FAN_X.map((x) => [x, FAN_Y]), cut: { y: DIE[1] + 4, z: 2.5 } }
}

/**
 * Puts every part in its place. `apart` runs from 0, closed, to 1. The outer layers leave first. `spread` stretches the distances.
 * `pulled` is the id of one part that leaves the stack by `out`, 0 to 1. What is soldered to the board goes with the board.
 */
export function arrange(parts, apart, pulled = null, out = 0, spread = 1) {
  for (const p of parts) {
    const home = (p.home ??= p.object.position.clone())
    p.object.position.copy(home).addScaledVector(p.apart, spread * ease(clamp(apart * 1.35 - p.depth * 0.06)))
    const leads = p.depth === SOLDERED && pulled === 'board' ? parts.find((q) => q.id === 'board') : p.id === pulled ? p : null
    if (leads) p.object.position.addScaledVector(leads.pull, ease(clamp(out)))
  }
}
