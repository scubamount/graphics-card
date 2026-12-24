import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildCard } from '../src/card.js'
import { ASSUMED, PUBLIC, createSolver } from '../src/solver.js'

const { heat } = buildCard()
const settled = (load, fault = false) => { const s = createSolver(heat); s.set(load); s.run(900); s.fault = fault; return s.run(fault ? 1800 : 0) }

test('the card keeps its power limit and its temperature limit at every load', () => {
  for (let load = 0; load <= 1; load += 0.05) {
    const s = settled(load)
    assert.ok(s.board <= PUBLIC.limit[0] + 0.01, `${s.board} W at ${load}`)
    assert.ok(s.gpu < PUBLIC.hottest[0], `${s.gpu} °C at ${load}`)
  }
})

test('power, heat and fans rise with the load', () => {
  const rows = [0, 0.4, 0.6, 0.8, 1].map((load) => settled(load))
  for (const key of ['board', 'gpu', 'rpm']) for (let i = 1; i < rows.length; i++) assert.ok(rows[i][key] > rows[i - 1][key], `${key}: ${rows.map((r) => r[key].toFixed(1))}`)
  assert.equal(rows[0].rpm, 0, 'the fans stand still without load')
})

test('all heat that goes into the fins leaves with the air', () => {
  const s = settled(1)
  const into = s.board - s.fans - ASSUMED.rest[0] / 2
  assert.ok(Math.abs(s.out - into) < 0.5, `${into.toFixed(2)} W in, ${s.out.toFixed(2)} W out`)
})

test('without fans the card gets hot and lowers its clock until it holds the limit', () => {
  const good = settled(1), s = settled(1, true)
  assert.equal(s.rpm, 0)
  assert.equal(s.limit, 'heat')
  assert.ok(s.clock < good.clock / 2, `${s.clock} GHz`)
  assert.ok(Math.abs(s.gpu - PUBLIC.hottest[0]) < 3.5, `${s.gpu} °C`)
})

test('it recovers when the fans run again', () => {
  const s = settled(1, true)
  s.fault = false
  s.run(900)
  assert.equal(s.limit, 'power')
  assert.ok(s.gpu < 75)
})

test('the cores and the rated clock give the published 43.9 TFLOPS', () => {
  assert.equal(((2 * PUBLIC.cores[0] * PUBLIC.rated[0]) / 1000).toFixed(1), '43.9')
})
