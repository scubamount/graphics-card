// Builds the page twice: dist/site, a folder for a web server, and dist/graphics-card.html, one file that works offline.
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { DIMS, PIECES, SOURCES } from './src/dims.js'
import { ASSUMED, CURVES, PUBLIC } from './src/solver.js'

const here = (path) => new URL(path, import.meta.url), text = (path) => readFileSync(here(path), 'utf8'), base64 = (path) => readFileSync(here(path)).toString('base64')
const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const REPOSITORY = 'https://github.com/scubamount/graphics-card'
const FONTS = ['host-grotesk.woff2', 'martian-mono.woff2']

// the tables of the page, from the same values that build the model
const source = (key) => (key ? `<a href="${SOURCES[key][1]}">${escape(SOURCES[key][0])}</a>` : 'assumed')
const row = (...cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`
const measures = Object.values(DIMS).map(([value, key, label]) => row(escape(label), value.toFixed(2), source(key))).join('\n')
const pieces = Object.values(PIECES).map(([value, key, label]) => row(escape(label), value, source(key))).join('\n')
const values = [...Object.values(PUBLIC).map(([value, unit, key, label]) => row(escape(label), `${value.toLocaleString('en-US', { maximumFractionDigits: 3 })} ${unit}`, source(key))),
...Object.values(ASSUMED).map(([value, unit, label]) => row(escape(label), `${value.toLocaleString('en-US', { maximumFractionDigits: 3 })} ${unit}`, 'assumed')),
...[['volt', 'Voltage for each clock', 'V', 'GHz'], ['fan', 'Fan speed for each temperature', 'rpm', '°C']].map(([key, label, unit, at]) => row(label, CURVES[key][0].map((x, i) => `${CURVES[key][1][i]} ${unit} at ${x} ${at}`).join('<br>'), 'assumed'))].join('\n')
const licences = [text('NOTICE'), text('assets/fonts/HostGrotesk-OFL.txt'), text('assets/fonts/MartianMono-OFL.txt')].map((s) => s.trim()).join(`\n\n${'-'.repeat(60)}\n\n`)

const page = (parts) => Object.entries({ mark: text('assets/mark-header.svg').replace('role="img"', 'aria-hidden="true"'), repository: REPOSITORY, measures, pieces, values, licences: escape(licences), download: '', ...parts })
  .reduce((html, [key, value]) => html.replaceAll(`{{${key}}}`, () => value), text('src/index.html'))

const { outputFiles } = await build({ entryPoints: [fileURLToPath(here('src/main.js'))], bundle: true, minify: true, format: 'iife', target: 'es2022', legalComments: 'none', charset: 'utf8', write: false })
const script = `/* Graphics Card, Apache-2.0. With parts of Machine Skill (MIT, Airsup) and three.js (MIT). Full texts: LICENSES.txt or the notes of the page. */\n${outputFiles[0].text}`.replace(/<\/script/gi, '<\\/script')
const style = text('src/style.css'), icon = text('assets/icon.svg')

rmSync(here('dist'), { recursive: true, force: true })
mkdirSync(here('dist/site/fonts'), { recursive: true })

// 1. the folder: scripts, styles, fonts and pictures are files of its own, and the policy allows nothing else
const policy = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'"
const site = process.env.SITE_URL?.replace(/\/*$/, '/')
const preview = site ? `\n<link rel="canonical" href="${site}">\n<meta property="og:type" content="website">\n<meta property="og:title" content="A graphics card in millimetres">\n<meta property="og:url" content="${site}">\n<meta property="og:image" content="${site}share.png">\n<meta property="og:image:width" content="1280">\n<meta property="og:image:height" content="640">\n<meta property="og:image:alt" content="Graphics Card: Take a GPU apart. The fans, heat sink and circuit board are separated.">\n<meta name="twitter:image" content="${site}share.png">\n<meta name="twitter:image:alt" content="Graphics Card: Take a GPU apart. The fans, heat sink and circuit board are separated.">\n<meta name="twitter:card" content="summary_large_image">` : ''
writeFileSync(here('dist/site/index.html'), page({
  head: `<meta http-equiv="Content-Security-Policy" content="${policy}">\n<link rel="icon" href="icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="touch.png">\n<link rel="preload" href="fonts/host-grotesk.woff2" as="font" type="font/woff2" crossorigin>\n<link rel="stylesheet" href="style.css">${preview}`,
  still: 'still.webp', script: '<script src="app.js"></script>', download: ' <a href="graphics-card.html" download>Take the page with you</a>: one file that works offline.',
}))
writeFileSync(here('dist/site/app.js'), script)
writeFileSync(here('dist/site/style.css'), style)
writeFileSync(here('dist/site/icon.svg'), icon)
writeFileSync(here('dist/site/LICENSES.txt'), `${licences}\n`)
for (const picture of ['still.webp', 'share.png', 'touch.png']) cpSync(here(`assets/${picture}`), here(`dist/site/${picture}`))
for (const font of FONTS) cpSync(here(`assets/fonts/${font}`), here(`dist/site/fonts/${font}`))

// 2. the one file: everything inside, and a policy that allows only this script and this style
const inline = FONTS.reduce((css, font) => css.replace(`"fonts/${font}"`, () => `"data:font/woff2;base64,${base64(`assets/fonts/${font}`)}"`), style)
const hash = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`
writeFileSync(here('dist/graphics-card.html'), page({
  head: `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hash(script)}; style-src ${hash(inline)}; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">\n<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(icon).toString('base64')}">\n<style>${inline}</style>`,
  still: `data:image/webp;base64,${base64('assets/still.webp')}`, script: `<script>${script}</script>`,
}))
cpSync(here('dist/graphics-card.html'), here('dist/site/graphics-card.html'))
for (const file of ['dist/site/index.html', 'dist/site/app.js', 'dist/graphics-card.html']) console.log(file.padEnd(26), `${Math.round(readFileSync(here(file)).length / 1024)} KB`)
