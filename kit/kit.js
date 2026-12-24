// Parts of lab-kit.js from Machine Skill, https://github.com/AirsupHQ/machine-skill
// Copyright (c) 2026 Air Supply Technologies Inc. (Airsup). MIT License: see LICENSE in this folder.
// Cut down for this page and changed: solids, materials whose section faces are drawn where a plane cuts them, and air streaks.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// ---------------------------------------------------------------- numbers

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
/** first order lag toward a target, time constant tau in seconds */
export const approach = (v, target, tau, dt) => target + (v - target) * Math.exp(-dt / tau)
/** straight lines between the points of a table, xs ascending */
export function table(xs, ys, x) {
  if (x <= xs[0]) return ys[0]
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return lerp(ys[i - 1], ys[i], (x - xs[i - 1]) / (xs[i] - xs[i - 1]))
  return ys.at(-1)
}
/** the same row of random numbers every time */
export function random(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647 }

// ---------------------------------------------------------------- closed solids

export const merge = (list) => {
  const out = mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n }))
  out.computeBoundingBox()
  return out
}
/** copies of a solid around the z axis */
export const ring = (geo, n) => merge(Array.from({ length: n }, (_, i) => geo.clone().rotateZ((i / n) * Math.PI * 2)))
export const rounded = (w, h, d, r, segments = 1) => new RoundedBoxGeometry(w, h, d, segments, Math.min(r, Math.min(w, h, d) * 0.49))

/** solid of revolution around y from a closed profile of [radius, y]. Corners sharper than 32 degrees stay sharp. */
export function lathe(profile, segments = 96) {
  let p = profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y))
  let area = 0
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; area += a.x * b.y - b.x * a.y })
  if (area < 0) p.reverse()
  const n = p.length, limit = Math.cos(THREE.MathUtils.degToRad(32))
  const sharp = (i) => {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n]
    return b.clone().sub(a).normalize().dot(c.clone().sub(b).normalize()) < limit
  }
  // start at a sharp corner, and give every other sharp corner two points so that each side has its own normal
  const first = Math.max(0, p.findIndex((_, i) => sharp(i)))
  const out = [p[first].clone()]
  for (let k = 1; k < n; k++) { const i = (first + k) % n; out.push(p[i].clone()); if (sharp(i)) out.push(p[i].clone()) }
  out.push(p[first].clone())
  return new THREE.LatheGeometry(out, segments)
}
export const tube = (outer, inner, h, segments) => lathe([[inner, -h / 2], [outer, -h / 2], [outer, h / 2], [inner, h / 2]], segments)
export const disc = (r, h, chamfer, segments = 48) => lathe([[0, -h / 2], [r - chamfer, -h / 2], [r, -h / 2 + chamfer], [r, h / 2 - chamfer], [r - chamfer, h / 2], [0, h / 2]], segments)

/** one fan blade: a cambered, twisted section from radius r0 to r1 along y, wrapped on its own cylinder so that the tip is round */
export function blade({ r0, r1, chord, thick, camber, twist, pitch, lean, spans = 10, points = 12 }) {
  const pos = [], idx = [], row = points * 2
  for (let s = 0; s <= spans; s++) {
    const u = s / spans, r = lerp(r0, r1, u), c = lerp(...chord, u), t = lerp(...thick, u), m = lerp(...camber, u), a = pitch - twist * (u - 0.5)
    for (let k = 0; k < row; k++) {
      const top = k < points, x = (top ? k : row - 1 - k) / (points - 1)
      const half = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
      const along = (x - 0.35) * c, across = (4 * m * x * (1 - x) + (top ? half : -half)) * c
      const side = (along * Math.sin(a) + across * Math.cos(a) + lean * u * u) / r
      pos.push(r * Math.sin(side), r * Math.cos(side), along * Math.cos(a) - across * Math.sin(a))
    }
  }
  for (let s = 0; s < spans; s++) for (let k = 0; k < row; k++) {
    const a = s * row + k, b = s * row + ((k + 1) % row)
    idx.push(a, a + row, b, b, a + row, b + row)
  }
  for (const [s, flip] of [[0, false], [spans, true]]) {
    const base = s * row, middle = pos.length / 3
    const at = [0, 1, 2].map((axis) => { let sum = 0; for (let k = 0; k < row; k++) sum += pos[(base + k) * 3 + axis]; return sum / row })
    pos.push(...at)
    for (let k = 0; k < row; k++) { const a = base + k, b = base + ((k + 1) % row); idx.push(middle, ...(flip ? [b, a] : [a, b])) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
  return g
}

/** volume of a closed solid */
export function volume(geo) {
  const p = geo.attributes.position, at = (i) => new THREE.Vector3().fromBufferAttribute(p, geo.index ? geo.index.getX(i) : i)
  let v = 0
  for (let i = 0; i < (geo.index ? geo.index.count : p.count); i += 3) v += at(i).dot(at(i + 1).cross(at(i + 2))) / 6
  return Math.abs(v)
}

// ---------------------------------------------------------------- materials that show a section face

const FAR = 1e5
/** the two cutting planes in world space. What lies behind both of them is removed. */
export const planes = [0, 1].map(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), FAR))
const section = { uCutA: { value: new THREE.Vector4(0, 0, -1, FAR) }, uCutB: { value: new THREE.Vector4(0, 0, -1, FAR) }, uCapA: { value: new THREE.Vector3() }, uCapB: { value: new THREE.Vector3() } }
/** flat colours of the two section faces, as they appear on the screen */
export const setSectionColors = (...colors) => [section.uCapA, section.uCapB].forEach((u, i) => u.value.set(...[16, 8, 0].map((bits) => ((colors[i] >> bits) & 255) / 255)))
export function setPlanes(a, b) {
  for (const [plane, uniform, from] of [[planes[0], section.uCutA, a], [planes[1], section.uCutB, b]]) {
    if (from) plane.copy(from); else plane.set(new THREE.Vector3(0, 0, -1), FAR)
    uniform.value.set(...plane.normal, plane.constant)
  }
}

/**
 * A physical material for closed solids. A back face of a closed solid is only seen through an opening that a plane made,
 * so it is drawn as the face of the section: one flat colour for the plane through which the view leaves the opening.
 */
export function material({ color, ...rest }) {
  const m = new THREE.MeshPhysicalMaterial({ ...rest, side: THREE.DoubleSide, shadowSide: THREE.FrontSide, clippingPlanes: planes, clipIntersection: true, clipShadows: true })
  m.color.setRGB(...color)
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, section)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorld; uniform vec4 uCutA; uniform vec4 uCutB; uniform vec3 uCapA; uniform vec3 uCapB;
        float leaves(vec4 P, vec3 eye, vec3 ray) { float n = dot(P.xyz, ray); return n > 1e-8 ? -(dot(P.xyz, eye) + P.w) / n : 1e9; }`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (!gl_FrontFacing && uCutA.w < ${FAR / 10}.0) {
          vec3 ray = normalize(vWorld - cameraPosition);
          gl_FragColor = vec4(leaves(uCutB, cameraPosition, ray) < leaves(uCutA, cameraPosition, ray) ? uCapB : uCapA, 1.0);
        }`)
  }
  m.customProgramCacheKey = () => 'section'
  return m
}

// ---------------------------------------------------------------- air streaks

/** Short streaks that move along paths, bright at the head. `color(u)` gives [r, g, b] for the place u on the path, 0 to 1. */
export class Streaks extends THREE.LineSegments {
  constructor(paths, count, { length = 0.05, segments = 6, seed = 5 } = {}) {
    const vertices = count * segments * 2, g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertices * 4), 4))
    super(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
    this.frustumCulled = false
    const r = random(seed)
    this.length = length; this.segments = segments
    this.rows = paths.map((p) => new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))).getSpacedPoints(96))
    this.items = Array.from({ length: count }, () => ({ row: this.rows[Math.floor(r() * paths.length)], u: r(), speed: 0.85 + r() * 0.3 }))
  }
  update(dt, speed, color) {
    const P = this.geometry.attributes.position, C = this.geometry.attributes.color, v = new THREE.Vector3()
    let i = 0
    for (const s of this.items) {
      s.u = (s.u + dt * speed * s.speed) % 1
      const c = color(s.u), life = clamp(s.u / 0.08) * clamp((1 - s.u) / 0.1)
      for (let k = 0; k < this.segments; k++) for (const j of [k, k + 1]) {
        const f = clamp(s.u - (this.length * j) / this.segments) * 95, n = Math.floor(f)
        v.lerpVectors(s.row[n], s.row[n + 1], f - n)
        P.setXYZ(i, v.x, v.y, v.z); C.setXYZW(i, ...c, (1 - j / this.segments) * life); i++
      }
    }
    P.needsUpdate = C.needsUpdate = true
  }
}
