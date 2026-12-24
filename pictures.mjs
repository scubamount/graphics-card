// Takes the pictures: docs/images for the README, assets/still.webp for browsers without WebGL, assets/share.jpg for links.
// Needs `npm run build` first, and once more after it, because the build packs the still picture into the page.
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const here = (path) => new URL(path, import.meta.url), address = here('dist/graphics-card.html').href
const browser = await chromium.launch({ args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu'] : [] })
const desk = await (await browser.newContext()).newPage() // makes the pictures smaller and writes the file types

async function take(file, { width, height, view = '', load = 0, css = '', out = 1 }) {
  // twice as large as needed, and with less motion, so that every view is finished at once and the fans stand still
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce', bypassCSP: true }), page = await context.newPage()
  await page.goto(address + view)
  if (css) await page.addStyleTag({ content: css })
  await page.evaluate((value) => { const slider = document.getElementById('load'); slider.value = value; slider.dispatchEvent(new Event('input')) }, load)
  await page.waitForTimeout(9000)
  const png = (await page.screenshot({ omitBackground: true })).toString('base64'), type = file.endsWith('jpg') ? 'image/jpeg' : 'image/webp'
  const data = await desk.evaluate(async ([png, w, h, type]) => {
    const image = new Image(); image.src = `data:image/png;base64,${png}`; await image.decode()
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'; g.drawImage(image, 0, 0, w, h)
    return c.toDataURL(type, 0.9).split(',')[1]
  }, [png, width * out, height * out, type])
  const bytes = Buffer.from(data, 'base64')
  writeFileSync(here(file), bytes)
  console.log(file.padEnd(26), `${width * out} x ${height * out}, ${Math.round(bytes.length / 1024)} KB`)
  await context.close()
}

const large = { width: 1600, height: 1000 }
await take('docs/images/closed.webp', { ...large })
await take('docs/images/apart.webp', { ...large, view: '#apart', load: 50 })
await take('docs/images/cut.webp', { ...large, view: '#cut', load: 100 })
await take('assets/share.jpg', { width: 1280, height: 640 })
await take('assets/still.webp', { width: 1200, height: 750, css: 'html,body{background:none!important} main>:not(#model,#stage),header{display:none!important} body{display:block!important} main{height:750px!important;grid-template:"stage" 1fr/1fr!important} #model{clip-path:none!important} #stage{margin:60px!important}' })
await browser.close()
