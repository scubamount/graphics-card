// The three.js scene: light, camera, and the four ways to look at the card. It draws only when something moves.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Streaks, clamp, ease, lerp, random, setPlanes, setSectionColors } from '../kit/kit.js'
import { arrange } from './card.js'

const FLAME = new THREE.Color(0xff7839), COOL = new THREE.Color(0xcad0d3)
/** where the camera stands: [turn, height] in degrees. Upright is for a narrow screen, where the card stands on its bracket. */
const VIEWS = {
  closed: { wide: [30, 14], upright: [32, 8] },
  apart: { wide: [48, 17], upright: [50, 8] },
  cut: { wide: [22, 40], upright: [-42, 14] },
  through: { wide: [28, 16], upright: [32, 8] },
  front: { wide: [34, 18], upright: [38, 8] },
  back: { wide: [214, 16], upright: [214, 8] },
  end: { wide: [-46, 14], upright: [34, -30] }, // the bracket end
}
const TIME = { apart: 900, out: 420, cut: 800, through: 800, camera: 900 }
const deg = THREE.MathUtils.degToRad

function studio(renderer) {
  const room = new THREE.Scene()
  const panel = (w, h, x, y, z, light) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(light, light, light), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m) }
  room.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.035, 0.038, 0.042), side: THREE.BackSide })))
  panel(16, 9, 0, 14, 3, 3) // above
  panel(5, 16, -13, 4, 8, 6) // front left
  panel(3, 16, 14, 4, -4, 9) // edge light, right
  panel(3, 16, -10, 4, -11, 6) // edge light, left
  panel(30, 26, 0, -3, 18, 0.9) // wide and soft, in front
  const maker = new THREE.PMREMGenerator(renderer), map = maker.fromScene(room, 0.03).texture
  maker.dispose()
  return map
}

export function createScene(canvas, card, { stage, still }) {
  const { parts, rotors, fans, cut } = card, find = (id) => parts.find((p) => p.id === id)
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.localClippingEnabled = true
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  setSectionColors(0xc75a28, 0xff7839)

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60)
  scene.environment = studio(renderer)
  scene.environmentIntensity = 0.75
  const key = new THREE.DirectionalLight(0xffffff, 2.6), rim = new THREE.DirectionalLight(0xffffff, 1.6)
  rim.position.set(5, 3, -4)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 3; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.006
  Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 16 })
  scene.add(key, rim)

  // one unit is 100 mm, and the middle of the card is the middle of the scene
  const turn = new THREE.Group(), model = new THREE.Group()
  model.scale.setScalar(0.01); model.position.set(-1.52, -0.63, -0.19)
  turn.add(model); scene.add(turn)
  for (const p of parts) model.add(p.object)
  const meshes = []
  for (const p of parts) p.object.traverse((m) => { if (m.isMesh) { m.userData.part = p.id; meshes.push(m) } })

  // see-through: thin lines for all parts, and the way of the heat as solid bodies
  const lineLook = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false })
  const markLook = new THREE.LineBasicMaterial({ color: FLAME })
  const lines = new Map()
  const linesOf = (m) => lines.get(m) ?? lines.set(m, (() => {
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.userData.frames ?? m.geometry, 30), lineLook)
    l.visible = false; m.add(l); return l
  })()).get(m)
  const heatLook = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 })
  const glow = meshes.filter((m) => ['copper', 'nickel', 'silicon'].includes(m.name)).map((m) => {
    const g = new THREE.Mesh(m.geometry, heatLook); g.visible = false; g.castShadow = false; m.parent.add(g); return g
  })

  // air: in through the fans, then up, down or straight out through the backplate behind the last fan
  const r = random(7), paths = fans.flatMap(([cx, cy], k) => Array.from({ length: 30 }, () => {
    const a = r() * Math.PI * 2, d = 20 + 23 * r(), s = k === 1 ? -0.5 : 0.5
    const at = (f, b, z) => [cx + f * Math.cos(b), cy + f * Math.sin(b), z]
    const [x, y] = at(d, a + s * 1.4, 0)
    const out = k === 2 && x > 240 ? [[x, y, 4], [x, y + 4, -10], [x, y + 12, -30], [x, y + 25, -55]] : y > cy ? [[x, 115, 16], [x, 130, 15], [x, 148, 13], [x, 168, 11]] : [[x, 20, 16], [x, 8, 15], [x, -10, 13], [x, -30, 11]]
    return [at(d * 1.3, a, 90), at(d * 1.1, a, 66), at(d, a, 46), at(d, a + s, 30), at(d, a + s * 1.4, 18), ...out]
  }))
  const air = new Streaks(paths, 460, { length: 0.09 })
  air.visible = false; model.add(air)
  const heatColor = (t) => COOL.clone().lerp(FLAME, clamp((t - 38) / 24)) // grey without load, orange from 62 °C

  // ---------------------------------------------------------------- state
  const now = { apart: 0, out: 0, cut: 0, through: 0, camera: 1 }, goal = { ...now }
  let view = 'closed', part = null, hovered = null, upright = false, touched = false, from = null, to = null, sim = null, size = [1, 1], frame = 0, last = 0, shadows = true
  const orbit = new OrbitControls(camera, canvas)
  Object.assign(orbit, { dampingFactor: 0.09, minDistance: 1.2, maxDistance: 40, zoomToCursor: true })
  const grab = () => { touched = true; from = null; now.camera = goal.camera = 1 } // the visitor takes the camera
  orbit.addEventListener('start', grab)
  orbit.addEventListener('change', () => ask())

  const spread = () => (upright ? 0.8 : 1.15)
  const place = (apart = now.apart, id = part, out = now.out) => arrange(parts, apart, id, out, spread())

  /** the corners that have to stay on the screen */
  function corners() {
    const box = new THREE.Box3(), list = [], one = (object) => { box.setFromObject(object); for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) list.push(new THREE.Vector3(x, y, z)) }
    place(view === 'apart' ? 1 : 0, part, 1)
    scene.updateMatrixWorld(true)
    if (part) {
      one(find(part).object)
      // a small part keeps some of its surroundings
      const c = list.reduce((sum, v) => sum.add(v), new THREE.Vector3()).divideScalar(8), least = 0.55
      for (const v of list) for (const axis of ['x', 'y', 'z']) if (Math.abs(v[axis] - c[axis]) < least) v[axis] = c[axis] + (v[axis] < c[axis] ? -least : least)
    } else for (const p of parts) one(p.object)
    place()
    return list
  }
  /** the nearest place from which all corners fit into the stage */
  function fit([az, el]) {
    const { left, top, width, height } = stage.getBoundingClientRect(), [w, h] = size, box = canvas.getBoundingClientRect()
    // where the words leave no room, the model lies over them
    const f = Math.tan(deg(camera.fov / 2)), tx = (Math.max(90, width) / h) * f, ty = (Math.max(60, height) / h) * f
    const back = new THREE.Vector3(Math.sin(deg(az)) * Math.cos(deg(el)), Math.sin(deg(el)), Math.cos(deg(az)) * Math.cos(deg(el)))
    const right = new THREE.Vector3(0, 1, 0).cross(back).normalize(), up = back.clone().cross(right), list = corners(), target = new THREE.Vector3()
    let distance = 0
    for (let i = 0; i < 8; i++) {
      const seen = list.map((v) => { const q = v.clone().sub(target); return [q.dot(right), q.dot(up), q.dot(back)] })
      distance = Math.max(...seen.map(([x, y, z]) => z + Math.max(Math.abs(x) / tx, Math.abs(y) / ty)))
      const xs = seen.map(([x, , z]) => x / (distance - z)), ys = seen.map(([, y, z]) => y / (distance - z))
      target.addScaledVector(right, ((Math.max(...xs) + Math.min(...xs)) / 2) * distance).addScaledVector(up, ((Math.max(...ys) + Math.min(...ys)) / 2) * distance)
    }
    return { az, el, distance, target, shift: [w / 2 + box.left - left - width / 2, h / 2 + box.top - top - height / 2] }
  }
  const seenFrom = (id) => (['bracket', 'outputs'].includes(id) ? 'end' : find(id).side < 0 ? 'back' : 'front')
  const angles = () => VIEWS[part ? seenFrom(part) : view][upright ? 'upright' : 'wide']
  function current() {
    const d = camera.position.clone().sub(orbit.target), v = camera.view
    return { az: THREE.MathUtils.radToDeg(Math.atan2(d.x, d.z)), el: THREE.MathUtils.radToDeg(Math.asin(clamp(d.y / d.length(), -1, 1))), distance: d.length(), target: orbit.target.clone(), shift: v ? [v.offsetX, v.offsetY] : [0, 0] }
  }
  function look({ az, el, distance, target, shift }) {
    camera.setViewOffset(...size, ...shift, ...size)
    orbit.target.copy(target)
    camera.position.set(Math.sin(deg(az)) * Math.cos(deg(el)), Math.sin(deg(el)), Math.cos(deg(az)) * Math.cos(deg(el))).multiplyScalar(distance).add(target)
    camera.lookAt(target)
  }
  function aim(jump) {
    touched = false
    to = fit(angles())
    if (jump || still()) { now.camera = goal.camera = 1; look(to); orbit.update() } else {
      from = current()
      from.az += Math.round((to.az - from.az) / 360) * 360
      now.camera = 0; goal.camera = 1
    }
    ask()
  }

  // ---------------------------------------------------------------- drawing
  function sections() {
    const world = (normal, point) => new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(model.matrixWorld)
    const v = (x, y, z) => new THREE.Vector3(x, y, z)
    if (now.through > 0 && now.through < 1) { const p = world(v(1, 0, 0), v(lerp(-15, 306, ease(now.through)), 0, 0)); setPlanes(p, p) } // sweeps along the card
    else if (now.cut > 0) { const k = 1 - ease(now.cut); setPlanes(world(v(0, 0, -1), v(0, 0, cut.z + 60 * k)), world(v(0, -1, 0), v(0, cut.y + 70 * k, 0))) } else setPlanes()
  }
  function show() {
    const through = now.through > 0, chosen = part && now.apart === 1 ? find(part) : null, chips = find('gpu').depth
    const onBoard = (p) => p.id === 'board' || p.depth === chips
    for (const m of meshes) {
      const p = find(m.userData.part)
      // around a chip only the board stays. Around any other part the layers in front of it step aside, and the rest turns into lines.
      m.visible = !chosen || p === chosen || (onBoard(chosen) ? onBoard(p) : p.side !== chosen.side || p.depth > chosen.depth)
      const solid = now.through < 1 && (!chosen || p === chosen || onBoard(chosen)), marked = !through && (hovered === p.id || (p === chosen && p.depth === chips))
      m.layers.set(solid ? 0 : 1) // the camera draws layer 0. The lines are children and have their own layer.
      if (!solid || through || marked || lines.has(m)) { const l = linesOf(m); l.visible = !solid || through || marked; l.material = marked ? markLook : lineLook }
    }
    for (const g of glow) g.visible = through
    air.visible = now.through === 1 && sim?.flow > 0
    lineLook.opacity = through ? 0.34 : 0.22
    if (sim) heatLook.color.copy(heatColor(sim.gpu))
  }
  function draw(time) {
    frame = 0
    const dt = last ? Math.min(0.2, (time - last) / 1000) : 0.016, quiet = still()
    orbit.enableDamping = !quiet
    let moving = false
    for (const k in now) if (now[k] !== goal[k]) {
      const step = quiet ? 1 : (dt * 1000) / TIME[k]
      // the stack opens before a part leaves it, and the part is back before the stack closes
      if ((k === 'out' && goal.out === 1 && now.apart < 1) || (k === 'apart' && goal.apart === 0 && now.out > 0)) { moving = true; continue }
      now[k] = goal[k] > now[k] ? Math.min(goal[k], now[k] + step) : Math.max(goal[k], now[k] - step)
      if (k !== 'camera') shadows = true
      moving = true
    }
    if (goal.out === 0 && now.out === 0 && next !== undefined) { part = next; next = undefined; if (part) goal.out = 1; aim(); moving = true }
    if (from && now.camera < 1) {
      const t = ease(now.camera)
      look({ az: lerp(from.az, to.az, t), el: lerp(from.el, to.el, t), distance: lerp(from.distance, to.distance, t), target: from.target.clone().lerp(to.target, t), shift: from.shift.map((v, i) => lerp(v, to.shift[i], t)) })
    } else if (from) { look(to); from = null } else if (!quiet && orbit.update(dt)) moving = true // lets a turn run out
    const turning = sim && sim.rpm > 0 && !quiet
    if (turning) {
      // drawn 20 times slower than they run. The middle one turns the other way.
      rotors.forEach((f, i) => { f.rotation.z += (i === 1 ? 1 : -1) * (sim.rpm / 60) * Math.PI * 2 * dt / 20 })
      if (now.through < 1) shadows = true
      moving = true
    }
    if (now.through === 1 && sim?.flow > 0) {
      const warm = COOL.clone().lerp(FLAME, clamp((sim.exhaust - 25) / 14))
      air.update(quiet ? 0 : dt, 0.06 + sim.flow * 6, (u) => COOL.clone().lerp(warm, clamp((u - 0.35) * 5)))
    }
    place()
    scene.updateMatrixWorld()
    sections(); show()
    if (shadows) { renderer.shadowMap.needsUpdate = true; shadows = false }
    renderer.render(scene, camera)
    onDraw?.()
    last = moving ? time : 0
    if (moving) ask()
  }
  let next, onDraw
  const ask = () => { frame ||= requestAnimationFrame(draw) }

  function resize() {
    size = [canvas.clientWidth, canvas.clientHeight]
    renderer.setPixelRatio(clamp(devicePixelRatio, 1.5, 2))
    renderer.setSize(...size, false)
    camera.aspect = size[0] / size[1]
    const was = upright
    upright = matchMedia('(max-aspect-ratio: 4/5)').matches
    // an upright card takes the light of the room with it, so that its fins look the same
    turn.rotation.z = scene.environmentRotation.z = upright ? Math.PI / 2 : 0
    if (upright) key.position.set(-6, 2.4, 5.2); else key.position.set(-3.4, 6, 5.2)
    scene.updateMatrixWorld(true)
    shadows = true
    // a visitor who has moved the camera keeps it, until the card stands up or lies down
    if (touched && upright === was) { look({ ...current(), shift: fit(angles()).shift }); ask() } else aim(true)
  }
  canvas.addEventListener('webglcontextrestored', () => { scene.environment = studio(renderer); shadows = true; ask() })

  const ray = new THREE.Raycaster()
  ray.layers.enableAll()
  const spot = new THREE.Vector2(), local = new THREE.Vector3()
  return {
    set onDraw(f) { onDraw = f },
    find, seenFrom, resize, now,
    get busy() { return Object.keys(now).some((k) => now[k] !== goal[k]) || next !== undefined },
    get upright() { return upright },
    get part() { return next === undefined ? part : next },
    setSim(s) { sim = s; if (now.through > 0 || (s.rpm > 0 && !still())) ask() },
    /** closed, apart, cut or through, and one part that is pulled out of the open stack */
    setView(name, id = null, jump = false) {
      view = id ? 'apart' : name
      goal.apart = view === 'apart' ? 1 : 0; goal.cut = view === 'cut' ? 1 : 0; goal.through = view === 'through' ? 1 : 0
      if (part && part !== id) { goal.out = 0; next = id } else { next = undefined; part = id; goal.out = id ? 1 : 0; aim(jump) }
      if (jump) { Object.assign(now, goal); if (next !== undefined) { part = next; next = undefined; goal.out = now.out = part ? 1 : 0; aim(true) } }
      shadows = true
      ask()
    },
    hover(id) { if (id !== hovered) { hovered = id; ask() } },
    turnBy(x, y) { const c = current(); grab(); look({ ...c, az: c.az + x, el: clamp(c.el + y, -85, 85) }); ask() },
    zoomBy(k) { const c = current(); grab(); look({ ...c, distance: clamp(c.distance * k, orbit.minDistance, orbit.maxDistance) }); ask() },
    /** the part under a point of the screen */
    partAt(x, y) {
      ray.setFromCamera(spot.set((x / size[0]) * 2 - 1, 1 - (y / size[1]) * 2), camera)
      for (const { object, point } of ray.intersectObjects(meshes.filter((m) => m.visible), false)) {
        const p = model.worldToLocal(local.copy(point))
        if (now.cut > 0.5 && p.z > cut.z && p.y > cut.y) continue
        return object.userData.part
      }
      return null
    },
    /** a point of the model, in millimetres, as a point of the screen */
    project(v) { const p = v.applyMatrix4(model.matrixWorld).project(camera); return [((p.x + 1) * size[0]) / 2, ((1 - p.y) * size[1]) / 2] },
  }
}
