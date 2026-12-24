import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { arrange, buildCard } from '../src/card.js'
import { COUNT, D } from '../src/dims.js'
import { overlaps } from './overlap.mjs'

const { parts } = buildCard()
const part = (id) => parts.find((p) => p.id === id)
const size = (box) => box.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(2))
const meshes = []
for (const p of parts) p.object.traverse((m) => { if (m.isMesh) { m.userData.part = p.id; meshes.push(m) } })
const samePart = (a, b) => a.userData.part === b.userData.part
// the blades, the hub and the ring of a fan are one moulded piece
const oneRotor = (a, b) => samePart(a, b) && a.parent === b.parent && a.parent !== part(a.userData.part).object

test('the model has the measures of the table', () => {
  const [shroud, back, bracket] = ['shroud', 'backplate', 'bracket'].map((id) => part(id).unit)
  assert.equal(+(shroud.max.x + D.bracketThick).toFixed(2), D.cardLength)
  assert.equal(+(shroud.max.z - back.min.z).toFixed(2), D.cardThick)
  assert.equal(+(part('shroud').unit.max.y).toFixed(2), D.cardHeight)
  assert.deepEqual(size(part('board').unit), [D.boardLength, D.boardHeight, D.boardThick])
  assert.deepEqual(size(part('memory').unit), [D.memoryWidth, D.memoryLength, D.memoryThick])
  assert.deepEqual(size(bracket).slice(1), [D.bracketLength, D.bracketWidth])
  assert.deepEqual(size(part('gpu').unit), [D.carrier, D.carrier, +(D.carrierThick + D.dieThick).toFixed(2)])
})

test('the edge has 82 contacts on each side, and all lie on the tab', () => {
  const contacts = part('contacts').object.children[0].geometry
  const pieces = contacts.attributes.position.count / 36
  assert.equal(pieces, 2 * COUNT.contacts)
  contacts.computeBoundingBox()
  assert.equal(+(contacts.boundingBox.max.x - contacts.boundingBox.min.x).toFixed(2), +(D.edgeLength - 2 * 0.65 + D.contactWidth).toFixed(2))
})

test('no two solids overlap in the closed card', () => {
  arrange(parts, 0)
  assert.deepEqual(overlaps(meshes, oneRotor), [])
})

test('the check sees a heatsink that sits 1 mm too deep', () => {
  arrange(parts, 0)
  part('heatsink').object.position.z -= 1
  assert.ok(overlaps(meshes, samePart).some((line) => line.includes('gpu')))
})

test('the check sees a board that runs through the fins', () => {
  arrange(parts, 0)
  const board = part('board').object
  board.scale.x = 1.1 // no corner of it lies in a fin, and no corner of a fin in the board
  const found = overlaps(meshes, samePart)
  board.scale.x = 1
  assert.ok(found.some((line) => line.includes('(fin)') && line.includes('board')), found.join())
})

test('no two parts overlap while the card comes apart', () => {
  for (let i = 1; i <= 20; i++) { arrange(parts, i / 20); assert.deepEqual(overlaps(meshes, samePart, 1500), [], `at ${i * 5} %`) }
})

test('no part hits another one while it is pulled out', () => {
  for (const { id } of parts) for (const out of [0.25, 0.5, 0.75, 1]) {
    arrange(parts, 1, id, out)
    const moves = (m) => m.userData.part === id || (id === 'board' && part(m.userData.part).depth === part('gpu').depth)
    assert.deepEqual(overlaps(meshes, (a, b) => moves(a) === moves(b), 1500), [], `${id} at ${out * 100} %`)
  }
})
