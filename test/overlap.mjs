// Finds solids that run into each other. Surfaces may touch. Works on the triangles, without a browser.
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'

const trees = new Map(), corners = new Map()
const tree = (g) => trees.get(g) ?? trees.set(g, new MeshBVH(g)).get(g)
function cornersOf(g) {
  if (corners.has(g)) return corners.get(g)
  const p = g.attributes.position, seen = new Map()
  for (let i = 0; i < p.count; i++) seen.set([p.getX(i), p.getY(i), p.getZ(i)].map((x) => x.toFixed(3)).join(), new THREE.Vector3().fromBufferAttribute(p, i))
  return corners.set(g, [...seen.values()]).get(g)
}
// a crooked direction, so that the ray does not run along an edge
const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(Math.SQRT2, Math.E / 2, 1.2357).normalize())

/** how far the corners of b lie inside a, in millimetres. Looks at no more than `most` corners. */
function depth(a, b, most) {
  const toA = a.matrixWorld.clone().invert().multiply(b.matrixWorld), box = a.geometry.boundingBox
  const near = cornersOf(b.geometry).map((v) => v.clone().applyMatrix4(toA)).filter((v) => box.containsPoint(v))
  let deep = 0
  for (let i = 0; i < near.length; i += Math.max(1, Math.floor(near.length / most))) {
    ray.origin.copy(near[i])
    if (tree(a.geometry).raycast(ray, THREE.DoubleSide).length % 2) deep = Math.max(deep, tree(a.geometry).closestPointToPoint(near[i]).distance)
  }
  return deep
}

const planes = [new THREE.Plane(), new THREE.Plane()], line = new THREE.Line3()
const onBothSides = (t, plane) => { const [x, y, z] = [t.a, t.b, t.c].map((v) => plane.distanceToPoint(v)); return Math.min(Math.max(x, y, z), -Math.min(x, y, z)) > 0.01 }
/** Do faces of a and b cross? Where one plate runs through another one, no corner lies inside. A graze shorter than 0.5 mm does not count. */
const cross = (a, b) => tree(a.geometry).bvhcast(tree(b.geometry), a.matrixWorld.clone().invert().multiply(b.matrixWorld), {
  intersectsTriangles: (s, t) => onBothSides(t, s.getPlane(planes[0])) && onBothSides(s, t.getPlane(planes[1])) && s.intersectsTriangle(t, line) && line.distance() > 0.5,
})

/** the pairs of meshes that overlap by more than 0.01 mm, or whose faces cross. `skip(a, b)` leaves a pair out. */
export function overlaps(meshes, skip, most = Infinity) {
  const boxes = meshes.map((m) => {
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    m.updateWorldMatrix(true, false)
    return m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld).expandByScalar(-0.01)
  })
  const found = []
  meshes.forEach((a, i) => meshes.forEach((b, j) => {
    if (j <= i || !boxes[i].intersectsBox(boxes[j]) || skip(a, b)) return
    const deep = Math.max(depth(a, b, most), depth(b, a, most))
    if (deep > 0.01 || cross(a, b)) found.push(`${a.userData.part} (${a.name}) and ${b.userData.part} (${b.name}): ${deep > 0.01 ? `${deep.toFixed(2)} mm` : 'they cross'}`)
  }))
  return found
}
