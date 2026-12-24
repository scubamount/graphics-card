// Opens both builds in a browser and uses them the way a visitor does. Needs `npm run build` first.
//   node test/browser.mjs [chromium] [firefox] [webkit]
// SOFTWARE=1 draws without a graphics card, only in Chromium. That is slow, so every page asks for less motion, and each build is opened once.
// SHOTS=folder keeps a picture of every step.
import assert from 'node:assert/strict'
import { createReadStream, mkdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as playwright from 'playwright'

const dist = fileURLToPath(new URL('../dist/', import.meta.url)), names = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium']
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' }
// a server as strict as a server can be
const POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const server = createServer((request, response) => {
  const path = join(dist, 'site', new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html'))
  try { statSync(path); response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'content-security-policy': POLICY, 'x-content-type-options': 'nosniff' }); createReadStream(path).pipe(response) } catch { response.writeHead(404).end() }
})
await new Promise((ready) => server.listen(0, '127.0.0.1', ready))
const PAGES = { folder: `http://127.0.0.1:${server.address().port}/`, 'one file': pathToFileURL(join(dist, 'graphics-card.html')).href }

const number = (page, id) => page.locator(`#${id}`).textContent().then((t) => Number(t.replace(/,/g, '')))
const until = async (what, check, ms = 90000) => { for (const end = Date.now() + ms; !(await check()); await new Promise((r) => setTimeout(r, 150))) if (Date.now() > end) throw new Error(`waited too long: ${what}`) }
const quiet = (page, what) => until(what, async () => (await page.locator('#model').getAttribute('aria-busy')) === 'false')
/** how much of the picture is not the ground, how much is orange, and how well the model fills its place */
const look = (page) => page.evaluate(() => new Promise((done) => {
  const model = document.getElementById('model'), box = model.getBoundingClientRect(), c = document.createElement('canvas'), g = c.getContext('2d')
  const w = c.width = Math.round(box.width / 2), h = c.height = Math.round(box.height / 2)
  // a turn to the right and back makes the page draw. The picture can be read in the same frame.
  for (const key of ['ArrowRight', 'ArrowLeft']) model.dispatchEvent(new KeyboardEvent('keydown', { key }))
  requestAnimationFrame(() => {
    g.drawImage(model, 0, 0, w, h)
    const d = g.getImageData(0, 0, w, h).data
    let seen = 0, orange = 0
    const xs = [], ys = [], stage = document.getElementById('stage').getBoundingClientRect()
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 40) { seen++; xs.push((i / 4) % w); ys.push(Math.floor(i / 4 / w)) } if (d[i + 3] > 40 && d[i] > 150 && d[i] > d[i + 1] * 1.5 && d[i + 1] > d[i + 2] * 1.3) orange++ }
    const span = (v) => v.reduce((a, b) => Math.max(a, b), 0) - v.reduce((a, b) => Math.min(a, b), Infinity) + 1
    done({ seen: seen / (w * h), orange: orange / (w * h), fill: Math.max(((span(xs) / w) * box.width) / stage.width, ((span(ys) / h) * box.height) / stage.height) })
  })
}))

async function visit(browser, name, where, url) {
  const phone = where.includes('phone'), firefox = name === 'firefox'
  const motion = { reducedMotion: process.env.SOFTWARE ? 'reduce' : 'no-preference' }
  const context = await browser.newContext(phone ? { ...motion, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, ...(firefox ? {} : { isMobile: true }) } : { ...motion, viewport: { width: 1440, height: 900 } })
  const page = await context.newPage(), trouble = [], asked = []
  page.setDefaultTimeout(120000)
  page.on('pageerror', (e) => trouble.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' || /Content Security|Refused/.test(m.text())) trouble.push(m.text()) })
  page.on('request', (r) => { if (!r.url().startsWith(new URL(url).origin === 'null' ? 'file:' : new URL(url).origin) && !/^(data|blob):/.test(r.url())) asked.push(r.url()) })
  // to take a picture, Playwright adds a style of its own. The policy refuses it, and that is no fault of the page.
  const shot = async (step) => {
    if (!process.env.SHOTS) return
    const so = trouble.length
    mkdirSync(process.env.SHOTS, { recursive: true })
    await page.screenshot({ path: join(process.env.SHOTS, `${name}-${where.replace(/\W+/g, '-')}-${step}.png`) })
    trouble.length = so
  }
  const press = (locator) => (phone ? locator.tap() : locator.click())
  const view = async (v) => { await press(page.locator(`.views [data-view=${v}]`)); await quiet(page, `the view ${v}`); const { fill } = await look(page); assert.ok(fill > 0.85 && fill < 1.12, `the model fills ${fill.toFixed(2)} of its place in the view ${v}`) }

  await page.goto(url)
  await until('the first picture', async () => (await page.locator('#model').getAttribute('aria-busy')) !== null)
  await quiet(page, 'the card to close')
  assert.ok((await look(page)).seen > 0.05, 'the card is in the picture')
  assert.equal(await page.title(), 'A graphics card in millimetres')
  assert.deepEqual(await page.locator('#lines text').allTextContents().then((t) => t.sort()), ['126.00', '304.00', '50.00'], 'the size of the card, measured on the model')
  assert.equal(await page.evaluate(() => document.fonts.check('750 40px "Host Grotesk"') && document.fonts.check('500 13px "Martian Mono"')), true, 'both fonts are there')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'nothing is wider than the screen')
  const closed = await look(page)
  await shot('closed')

  // the arrow keys and a drag turn the model
  const lines = () => page.locator('#lines').innerHTML(), turned = async (what, act) => { const old = await lines(); await act(); await until(what, async () => (await lines()) !== old, 20000) }
  await page.locator('#model').focus()
  await turned('the arrow key', () => page.keyboard.press('ArrowRight'))
  if (!phone) await turned('the drag', async () => { await page.mouse.move(800, 300); await page.mouse.down(); await page.mouse.move(900, 330, { steps: 6 }); await page.mouse.up() })

  // cut open: the section faces are orange
  await view('cut')
  const cut = await look(page)
  assert.ok(cut.orange > 0.004 && cut.orange > closed.orange * 3, `orange ${cut.orange} after the cut, ${closed.orange} before`)
  await shot('cut')

  // load: power, heat and fans rise, and the card holds its power limit
  const before = await number(page, 'power')
  assert.equal(await number(page, 'fans'), 0)
  await page.locator('#load').focus()
  await page.keyboard.press('End')
  await until('power, heat and fans', async () => (await number(page, 'power')) === 300 && (await number(page, 'heat')) > 55 && (await number(page, 'fans')) > 900)
  assert.ok(before < 30)

  // look through: the way of the heat glows
  await view('through')
  await shot('through')
  assert.ok((await look(page)).orange > 0.01, 'the heat pipes are orange under load')

  // take apart, then pull out a part with a press on the model
  await view('apart')
  await shot('apart')
  const box = await page.locator('#model').boundingBox()
  let hit = null
  for (const [x, y] of [[0.5, 0.5], [0.4, 0.45], [0.6, 0.45], [0.35, 0.4], [0.2, 0.4], [0.7, 0.4]]) {
    if (phone) await page.touchscreen.tap(box.x + box.width * x, box.y + box.height * y); else await page.mouse.click(box.x + box.width * x, box.y + box.height * y)
    if (await page.locator('#sheet').isVisible()) { hit = await page.locator('#part-name').textContent(); break }
  }
  assert.ok(hit, 'a press on the model pulls out a part')

  // every part in turn, with the keyboard, five times: Safari takes no more than 100 new addresses in ten seconds
  const seen = new Set()
  for (let i = 0; i < 115; i++) {
    seen.add(await page.locator('#part-name').textContent())
    assert.match(await page.locator('#part-size').textContent(), /^\d+\.\d\d × \d+\.\d\d × \d+\.\d\d$/)
    await page.locator('#next').focus(); await page.keyboard.press('Enter')
  }
  assert.equal(seen.size, 23)
  await quiet(page, 'the last part')
  const size = await page.locator('#part-size').textContent(), drawn = await page.locator('#lines text').allTextContents()
  assert.ok(drawn.length && drawn.every((n) => size.includes(n)), `the lines on the model say ${drawn}, the words say ${size}`)
  await shot('part')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#sheet').isVisible(), false)

  // stop the fans: the card gets hot and slows down
  await press(page.locator('#fault'))
  await until('the heat limit', async () => (await number(page, 'heat')) >= 87 && (await number(page, 'fans')) === 0 && (await number(page, 'power')) < 280)
  await shot('hot')
  await press(page.locator('#fault'))
  await until('cooling down', async () => (await number(page, 'heat')) < 75)

  // the measures, with the card named once and its sources
  await press(page.locator('#open-notes'))
  assert.equal(await page.locator('#notes').isVisible(), true)
  await shot('measures')
  const words = await page.locator('body').evaluate((b) => b.textContent)
  assert.equal(words.match(/RTX 5070 Ti/g).length, 1); assert.match(words, /not affiliated with NVIDIA/); assert.match(words, /Air Supply Technologies Inc\. \(Airsup\)/)
  await page.keyboard.press('Escape')

  // after a reload and after the way back the slider and its number agree
  for (const [way, go] of [['a reload', () => page.reload()], ['the way back', async () => { await page.goto('about:blank'); await page.goBack() }]]) {
    await page.locator('#load').focus(); await page.keyboard.press('End'); await go()
    assert.equal(`${await page.locator('#load').inputValue()} %`, await page.locator('#load-now').textContent(), `the slider and its number after ${way}`)
  }
  // an address that names no part opens the closed card
  await page.goto('about:blank'); await page.goto(`${url}#constructor`)
  await quiet(page, 'the card with an unknown address')
  assert.equal(await page.locator('#title').isVisible(), true)

  assert.deepEqual(trouble, [], 'no errors'); assert.deepEqual(asked, [], 'no request to another place')
  await context.close()

  // with load the fans turn. When less motion is asked, the picture stands still.
  for (const motion of process.env.SOFTWARE ? ['reduce'] : ['reduce', 'no-preference']) {
    const calm = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: motion }), still = await calm.newPage()
    await still.goto(url)
    await still.evaluate(() => { const i = document.getElementById('load'); i.value = 100; i.dispatchEvent(new Event('input')) })
    await until('the fans to run', async () => (await number(still, 'fans')) > 900)
    await still.waitForTimeout(2000)
    const clip = { x: 340, y: 80, width: 900, height: 430 }, two = []
    for (let i = 0; i < 2; i++) { two.push((await still.screenshot({ clip })).toString('base64')); await still.waitForTimeout(700) }
    // a browser may draw the edge of a line a little differently each time, so a few pixels do not count
    const moved = await (await calm.newPage()).evaluate(async (two) => {
      const [a, b] = await Promise.all(two.map(async (data) => {
        const image = new Image(), c = document.createElement('canvas'), g = c.getContext('2d')
        image.src = `data:image/png;base64,${data}`; await image.decode()
        c.width = image.width; c.height = image.height; g.drawImage(image, 0, 0)
        return g.getImageData(0, 0, c.width, c.height).data
      }))
      let n = 0
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 8) n++
      return n
    }, two)
    assert.ok(motion === 'reduce' ? moved < 100 : moved > 2000, `${moved} pixels changed with the setting ${motion}`)
    await calm.close()
  }

  // without WebGL and without scripts there is a picture, and the measures stay readable
  if (!phone) for (const [lack, options] of [['WebGL', {}], ['scripts', { javaScriptEnabled: false }]]) {
    const poor = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...options }), plain = await poor.newPage()
    if (lack === 'WebGL') await plain.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
    await plain.goto(url); await plain.waitForTimeout(600)
    assert.equal(await plain.locator('.still img').isVisible(), true, `a picture without ${lack}`)
    if (lack === 'scripts') assert.equal(await plain.getByText('Do not build to these numbers').isVisible(), true)
    if (process.env.SHOTS) await plain.screenshot({ path: join(process.env.SHOTS, `${name}-${where.replace(/\W+/g, '-')}-no-${lack}.png`) })
    await poor.close()
  }
  console.log(`ok  ${name}, ${where}`)
}

/** what lies on something else or is cut off: numbers, measures, words and buttons */
const clashes = (page) => page.evaluate(() => {
  // the widest numbers that the calculation can give
  for (const [id, text] of Object.entries({ power: '300', heat: '88', fans: '3,000', clock: '2,850', state: 'Held by the power limit.' })) document.getElementById(id).textContent = text
  const all = [...document.querySelectorAll('.numbers dd,#lines text,.title>*,.views button,.pick,#sheet,#fault,.fault p')].filter((e) => e.checkVisibility()).map((e) => {
    const text = !e.matches('button,.pick,#sheet'), range = document.createRange()
    range.selectNodeContents(e)
    const { left, top, right, bottom, height } = (text && !e.closest('svg') ? range : e).getBoundingClientRect(), air = text ? height * 0.22 : 0 // a line of text is higher than its letters
    return { name: e.id || e.getAttribute('class') || e.textContent, left, right, top: top + air, bottom: bottom - air }
  })
  const head = document.querySelector('header').getBoundingClientRect().bottom, cut = all.filter((a) => a.left < -0.5 || a.right > innerWidth + 0.5 || a.top < head - 0.5 || a.bottom > document.documentElement.scrollHeight + 0.5).map((a) => `${a.name} is cut off`)
  return [...cut, ...all.flatMap((a, i) => all.slice(i + 1).filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map((b) => `${a.name} lies on ${b.name}`))]
})
// half a screen, tablets, phones upright and on their side, and small windows
const WINDOWS = [[1440, 900], [1280, 720], [1024, 768], [1024, 1366], [960, 640], [861, 600], [932, 430], [844, 390], [700, 540], [667, 375], [568, 320], [390, 844], [360, 640], [320, 568], [390, 420]]
/** In each of them nothing lies on something else or is cut off, and the card stays in the picture: closed, taken apart and with a part pulled out. */
async function windows(browser, name, url) {
  const context = await browser.newContext({ reducedMotion: 'reduce' }), page = await context.newPage(), trouble = []
  page.on('pageerror', (e) => trouble.push(e.message))
  // the page answers a new size within a few frames, however long a frame takes
  const size = async (width, height, where) => { await page.setViewportSize({ width, height }); await page.evaluate(async () => { for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame) }); await quiet(page, where) }
  await page.goto(url)
  for (const [width, height] of WINDOWS) for (const open of ['', 'apart', 'heatsink', 'backplate', 'bracket'].slice(0, process.env.SOFTWARE ? 3 : 5)) {
    const where = `${width} x ${height}, ${open || 'closed'}`, whole = ['', 'apart'].includes(open)
    await size(width, height, where); await page.evaluate((address) => { location.hash = address }, open); await quiet(page, where)
    assert.deepEqual(await clashes(page), [], where)
    if (!whole) assert.ok(await page.locator('#part-size').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)) > 14, `${where}: the size can be read`)
    const { seen, fill } = await look(page)
    assert.ok(seen > 0.01 && (!whole || (fill > 0.85 && fill < 1.12)), `${where}: the model covers ${(seen * 100).toFixed(1)} % of its picture and fills ${fill.toFixed(2)} of its place`)
    assert.deepEqual(trouble, [], where)
  }
  // a visitor moves the model on a phone that lies on its side, and then turns the phone
  await page.evaluate(() => { location.hash = '' }); await size(844, 390, 'the phone on its side')
  await page.locator('#model').press('ArrowRight'); await size(390, 844, 'the phone upright')
  assert.deepEqual(await clashes(page), [], 'the phone upright, after the model was moved')
  // where the words leave no room at all, the model lies over them
  await page.evaluate(() => { Object.assign(document.getElementById('stage').style, { width: 0, height: 0 }); location.hash = 'apart' }); await quiet(page, 'the model without room')
  assert.ok((await look(page)).seen > 0.001, 'the model without room'); assert.deepEqual(trouble, [])
  await context.close()
  console.log(`ok  ${name}, ${WINDOWS.length} sizes of the window`)
}

let failed = 0
for (const name of names) {
  const args = name !== 'chromium' ? [] : process.env.SOFTWARE ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : []
  const browser = await playwright[name].launch({ args })
  const attempt = async (what, run) => { try { await run(what) } catch (error) { failed++; console.log(`FAILED  ${name}, ${what}: ${error.message}`) } finally { for (const context of browser.contexts()) await context.close().catch(() => {}) } }
  for (const [where, url] of Object.entries(PAGES)) for (const size of !process.env.SOFTWARE ? ['desktop', 'phone'] : where === 'folder' ? ['desktop'] : ['phone']) await attempt(`${where}, ${size}`, (what) => visit(browser, name, what, url))
  await attempt('sizes of the window', () => windows(browser, name, PAGES.folder))
  await browser.close()
}
server.close()
process.exitCode = failed ? 1 : 0
