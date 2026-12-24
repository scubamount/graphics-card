import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { DIMS, PIECES, SOURCES } from '../src/dims.js'
import { PARTS } from '../src/parts.js'
import { buildCard } from '../src/card.js'
import { ASSUMED, CURVES, PUBLIC } from '../src/solver.js'

const root = new URL('../', import.meta.url), read = (path) => readFileSync(new URL(path, root), 'utf8')
execFileSync(process.execPath, [fileURLToPath(new URL('build.mjs', root))])
const pages = { folder: read('dist/site/index.html'), 'one file': read('dist/graphics-card.html') }
const words = (html) => html.replace(/<(script|style)\b[^>]*>[^]*?<\/\1>/g, '').replace(/<[^>]+>/g, '')

test('the folder keeps scripts and styles in files, and every file is there', () => {
  const html = pages.folder
  assert.doesNotMatch(html, /<style|\sstyle=|\son[a-z]+=|<script>|javascript:/)
  const files = [...html.matchAll(/<(?:script|link|img)\b[^>]*?(?:src|href)="([^"]+)"/g)].map((m) => m[1])
  assert.ok(files.length >= 5)
  for (const file of files) assert.ok(existsSync(new URL(`dist/site/${file}`, root)), file)
  for (const [, file] of read('dist/site/style.css').matchAll(/url\("([^"]+)"\)/g)) assert.ok(existsSync(new URL(`dist/site/${file}`, root)), file)
})

test('the one file loads nothing', () => {
  const html = pages['one file']
  assert.doesNotMatch(html.replace(/<script>[^]*?<\/script>/, ''), /<(?:script|link|img|iframe)\b[^>]*?(?:src|href)="(?!data:)/)
  assert.doesNotMatch(html, /url\("(?!data:)/)
  assert.ok(statSync(new URL('dist/graphics-card.html', root)).size < 1.2e6)
})

test('both pages carry the licences in full', () => {
  for (const [name, html] of Object.entries(pages)) for (const text of ['kit/LICENSE', 'node_modules/three/LICENSE', 'assets/fonts/HostGrotesk-OFL.txt', 'assets/fonts/MartianMono-OFL.txt']) {
    const plain = html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    assert.ok(plain.includes(read(text).trim()), `${text} in the ${name}`)
  }
})

test('the card is named once in the text, and not in the title or the headline', () => {
  for (const html of Object.values(pages)) {
    assert.equal(words(html).match(/RTX/g).length, 1)
    assert.match(words(html), /not affiliated with NVIDIA/)
    assert.doesNotMatch(html.match(/<title>.*<\/title>/)[0] + html.match(/<h1.*<\/h1>/)[0], /RTX|NVIDIA/)
  }
})

test('every number in the tables has a source or is marked as assumed', () => {
  for (const [key, [value, source, label]] of Object.entries(DIMS)) {
    assert.ok(value > 0 && label, key)
    if (source) assert.match(SOURCES[source][1], /^https:/)
  }
  const rows = pages.folder.match(/<tr><td>.*<\/tr>/g)
  assert.equal(rows.length, Object.keys({ ...DIMS, ...PIECES }).length + Object.keys({ ...PUBLIC, ...ASSUMED, ...CURVES }).length)
  for (const row of rows) assert.match(row, /<td>assumed<\/td><\/tr>|<a href="https:[^"]+">[^<]+<\/a><\/td><\/tr>/)
})

test('every part of the model has its words, and they use measures of the table', () => {
  assert.deepEqual(buildCard().parts.map((p) => p.id).sort(), Object.keys(PARTS).sort())
  for (const part of Object.values(PARTS)) for (const key of [...part.dims, ...(part.sides ?? [])]) assert.ok(key === null || DIMS[key], key)
})
