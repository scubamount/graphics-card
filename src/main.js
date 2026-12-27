// The page: buttons, numbers, the sheet of a part and the lines with the measures.
import { Vector3 } from 'three'
import { buildCard } from './card.js'
import { D, DIMS, SOURCES } from './dims.js'
import { PARTS } from './parts.js'
import { createScene } from './scene.js'
import { createSolver } from './solver.js'

const $ = (id) => document.getElementById(id), main = document.querySelector('main'), canvas = $('model')
const calm = matchMedia('(prefers-reduced-motion: reduce)'), ids = Object.keys(PARTS)
const number = (v, digits = 0) => v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const FASTER = 10 // time runs ten times faster, so that heat moves while you look

$('open-notes').addEventListener('click', () => $('notes').showModal())
$('notes').addEventListener('click', (e) => { if (e.target === $('notes')) $('notes').close() })

function start() {
  const card = buildCard(), sim = createSolver(card.heat)
  const scene = createScene(canvas, card, { stage: $('stage'), still: () => calm.matches })
  const select = $('parts'), ruler = $('part-ruler')
  ruler.max = ids.length
  ruler.style.setProperty('--intervals', ids.length - 1)
  for (const id of ids) select.add(new Option(PARTS[id].name, id))

  // ---------------------------------------------------------------- views and parts
  let view = 'closed', open = null
  function show(name, id = null, jump) {
    view = id ? view : name; open = id
    main.dataset.view = id ? 'part' : name
    main.classList.toggle('open', !!id)
    for (const b of document.querySelectorAll('[data-view][aria-pressed]')) b.setAttribute('aria-pressed', !id && b.dataset.view === name)
    select.value = id ?? ''
    $('title').hidden = !!id; $('part-title').hidden = $('sheet').hidden = !id
    if (id) fillSheet(id)
    // Safari refuses more than 100 new addresses in ten seconds. The page goes on without one.
    try { history.replaceState(null, '', id || name !== 'closed' ? `#${id ?? name}` : location.pathname + location.search) } catch { /* the next step sets it again */ }
    // last, because the camera looks how much room the words leave
    scene.setView(name, id, jump)
    canvas.setAttribute('aria-busy', scene.busy)
  }
  const back = () => { const inside = $('sheet').contains(document.activeElement); show(view); if (inside) canvas.focus({ preventScroll: true }) }
  const step = (by) => show(view, ids[(ids.indexOf(open) + by + ids.length) % ids.length])
  function fillSheet(id) {
    const part = PARTS[id], { unit } = scene.find(id), size = unit.getSize(new Vector3())
    $('part-name').textContent = part.name
    $('part-size').textContent = [size.x, size.y, size.z].map((v) => v.toFixed(2)).join(' × ')
    const known = ['length', 'height', 'depth'].filter((_, i) => part.sides?.[i])
    $('part-note').textContent = `Length × height × depth${part.many ? ' of one piece' : ''} in mm. ${known.length === 3 ? 'All public.' : known.length ? `Public: ${known.join(' and ')}. The rest is assumed.` : 'All assumed.'}`
    const position = ids.indexOf(id) + 1
    $('part-count').textContent = `${position} / ${ids.length}`
    ruler.value = position
    ruler.setAttribute('aria-valuetext', `${part.name}, ${position} of ${ids.length}`)
    $('part-text').textContent = part.text
    $('part-dims').replaceChildren(...part.dims.map((key) => {
      const [value, source, label] = DIMS[key], row = document.createElement('div'), cells = ['dt', 'dd', 'dd'].map((tag) => row.appendChild(document.createElement(tag)))
      cells[0].textContent = label.replace(/:.*/, ''); cells[1].textContent = value.toFixed(2)
      if (source) cells[2].append(Object.assign(document.createElement('a'), { href: SOURCES[source][1], textContent: SOURCES[source][0].split(',')[0] })); else cells[2].textContent = 'assumed'
      return row
    }))
    $('sheet').scrollTop = 0
    numbers(); fitTitle()
  }
  /** The name of a part and its size fill the width, but never grow taller than the headline. The model stays out of their way. */
  function fitTitle() {
    if (!open) return
    for (const line of [$('part-name'), $('part-size')]) {
      line.style.fontSize = ''
      const most = parseFloat(getComputedStyle(line).fontSize), range = document.createRange()
      range.selectNodeContents(line)
      line.style.fontSize = `${Math.min(most, (most * $('part-title').clientWidth) / range.getBoundingClientRect().width)}px`
    }
    const all = main.getBoundingClientRect(), words = $('part-title').getBoundingClientRect(), above = words.top - all.top < all.height / 3
    main.style.setProperty('--above', `${above ? words.bottom - all.top : 0}px`)
    main.style.setProperty('--below', `${above ? 0 : all.bottom - words.top}px`)
  }
  for (const b of document.querySelectorAll('[data-view][aria-pressed]')) b.addEventListener('click', () => show(b.dataset.view === view && !open ? 'closed' : b.dataset.view))
  select.addEventListener('change', () => (select.value ? show(view, select.value) : back()))
  ruler.addEventListener('input', () => show(view, ids[ruler.valueAsNumber - 1]))
  $('back').addEventListener('click', () => step(-1)); $('next').addEventListener('click', () => step(1)); $('close').addEventListener('click', back)

  // ---------------------------------------------------------------- mouse, finger, keyboard
  let down = null
  const spot = (e) => { const box = canvas.getBoundingClientRect(); return [e.clientX - box.left, e.clientY - box.top] }
  canvas.addEventListener('pointerdown', (e) => { down = e.isPrimary ? spot(e) : null; tip() })
  canvas.addEventListener('pointerup', (e) => {
    const [x, y] = spot(e)
    if (down && Math.hypot(x - down[0], y - down[1]) < 6 && e.button === 0) { const id = scene.partAt(x, y); if (id && id !== open) show(view, id); else if (open) back() }
    down = null
  })
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) tip(...spot(e)) })
  canvas.addEventListener('pointerleave', () => tip())
  function tip(x, y) {
    const id = x === undefined || scene.busy ? null : scene.partAt(x, y)
    scene.hover(id)
    canvas.classList.toggle('on-part', !!id)
    $('tip').hidden = !id || id === open
    if (id) { $('tip').textContent = PARTS[id].name; $('tip').style.translate = `${Math.min(x + 16, canvas.clientWidth - $('tip').offsetWidth - 8)}px ${y + 18}px` }
  }
  canvas.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key], zoom = { '+': 0.88, '=': 0.88, '-': 1.14 }[e.key]
    if (turn) scene.turnBy(...turn); else if (zoom) scene.zoomBy(zoom); else return
    e.preventDefault()
  })
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open && !$('notes').open) back() })

  // ---------------------------------------------------------------- numbers
  const load = $('load'), words = { idle: 'No load.', clock: 'Full clock.', power: 'Held by the power limit.', heat: 'Slowed down by heat.' }
  load.addEventListener('input', () => { sim.set(load.value / 100); $('load-now').textContent = `${load.value} %`; load.style.setProperty('--at', `${load.value}%`); wake() })
  $('fault').addEventListener('click', () => { sim.fault = !sim.fault; $('fault').setAttribute('aria-pressed', sim.fault); wake() })
  function numbers() {
    $('power').textContent = number(sim.board); $('heat').textContent = number(sim.gpu); $('fans').textContent = number(sim.rpm); $('clock').textContent = number(sim.clock * 1000)
    $('heat').closest('div').classList.toggle('hot', sim.limit === 'heat')
    $('state').textContent = words[sim.limit]
    const live = open && PARTS[open].live(sim)
    $('part-live').textContent = live ? `${live}, calculated` : ''
  }
  let timer = 0
  function wake() { timer ||= setInterval(tick, 100) }
  function tick() {
    const before = [sim.board, sim.gpu, sim.rpm]
    sim.run(FASTER / 10)
    numbers(); scene.setSim(sim)
    // when nothing changes any more, the clock stops
    if ([sim.board, sim.gpu, sim.rpm].every((v, i) => Math.abs(v - before[i]) < 2e-3)) { clearInterval(timer); timer = 0 }
  }

  // ---------------------------------------------------------------- lines with the measures
  /** a line from a to b, moved away from the solid by `off`. An upright card carries its height and its depth on top. */
  function linesOfCard() {
    const y = D.cardHeight, front = D.cardThick - D.boardThick - 3 - D.backplateThick, back = front - D.cardThick, x0 = -D.bracketThick, x1 = D.cardLength + x0
    return [[[x0, y, front], [x1, y, front], [0, 13, 0]], [[x1, 0, back], [x1, y, back], [13, 0, 0]], [[x1, y, back], [x1, y, front], scene.upright ? [13, 0, 0] : [0, 13, 0]]]
  }
  function linesOfPart(id) {
    const { min: a, max: b } = scene.find(id).unit, s = Math.min(13, Math.max(4, b.y - a.y)), side = scene.seenFrom(id)
    const [x, out] = side === 'end' || (side === 'back' && !scene.upright) ? [a.x, -s] : [b.x, s] // the end that is nearer to the eye, or the upper one
    return [[[a.x, b.y, b.z], [b.x, b.y, b.z], [0, s, 0]], [[x, a.y, a.z], [x, b.y, a.z], [out, 0, 0]], [[x, b.y, a.z], [x, b.y, b.z], scene.upright ? [out, 0, 0] : [0, s, 0]]]
  }
  const lines = $('lines')
  let previousLines = ''
  function drawLines() {
    let out = ''
    const labels = [] // a number that would lie on another one moves aside
    const part = open && !scene.busy && scene.part === open && scene.now.out === 1 ? scene.find(open) : null
    const set = part ? linesOfPart(open) : !open && view === 'closed' && !scene.busy ? linesOfCard() : []
    const moved = part ? part.object.position.clone().sub(part.home) : new Vector3()
    for (const [a, b, off] of set) {
      const [A, B] = [a, b].map((p) => new Vector3(...p).add(moved)), O = new Vector3(...off), on = (v, k) => scene.project(v.clone().addScaledVector(O, k))
      const middle = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], [a0, b0] = [on(A, 0), on(B, 0)], [cx, cy] = middle(a0, b0), [fx, fy] = middle(on(A, 1), on(B, 1))
      const k = Math.min(1, 26 / (Math.hypot(fx - cx, fy - cy) || 1)) // in a large window the line stands no more than 26 px away
      const [a1, b1, a2, b2] = [on(A, k), on(B, k), on(A, 1.25 * k), on(B, 1.25 * k)], [mx, my] = middle(a1, b1), away = Math.hypot(mx - cx, my - cy) || 1
      if (Math.hypot(b1[0] - a1[0], b1[1] - a1[1]) < 12) continue
      const ux = (mx - cx) / away, uy = (my - cy) / away, text = A.distanceTo(B).toFixed(2), half = text.length * 4.4, wide = Math.abs(b1[0] - a1[0]), tall = Math.abs(b1[1] - a1[1])
      const rise = tall < wide ? (Math.min(32, wide / 2) * tall) / wide + away / 4 : 0 // how far a flat line and its ends rise beside its number
      const far = Math.abs(ux) * (half + 8) + Math.abs(uy) * (14 + rise)
      const p = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`, y = my + uy * far
      let x = mx + ux * far
      for (const [lx, ly] of labels) if (Math.abs(lx - x) < 66 && Math.abs(ly - y) < 16) x = lx + (x < lx ? -66 : 66)
      x = Math.max(half + 3, Math.min(canvas.clientWidth - half - 3, x))
      labels.push([x, y])
      out += `<path pathLength="1" d="M${p(a0)}L${p(a2)}M${p(b0)}L${p(b2)}M${p(a1)}L${p(b1)}"/><text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}">${text}</text>`
    }
    if (previousLines === out) return
    const reveal = out && !previousLines && !calm.matches
    previousLines = out
    lines.innerHTML = out
    if (reveal) lines.animate({ strokeDashoffset: [1, 0], strokeDasharray: ['1', '1'] }, { duration: 320, easing: 'ease-out' })
  }
  scene.onDraw = () => { drawLines(); canvas.setAttribute('aria-busy', scene.busy) }

  // ---------------------------------------------------------------- first picture
  const fromAddress = (jump) => { const name = location.hash.slice(1); Object.hasOwn(PARTS, name) ? show('closed', name, jump) : show(['apart', 'cut', 'through'].includes(name) ? name : 'closed', null, jump) }
  addEventListener('hashchange', () => fromAddress(false))
  const settle = () => { fitTitle(); scene.resize() }
  new ResizeObserver(settle).observe(main)
  document.fonts.ready.then(settle)
  numbers(); scene.setSim(sim)
  scene.resize()
  if (!calm.matches && !location.hash) { scene.setView('apart', null, true); show('closed') } else fromAddress(true)
}

try { start() } catch (error) { document.documentElement.classList.add('flat'); console.error(error) }
