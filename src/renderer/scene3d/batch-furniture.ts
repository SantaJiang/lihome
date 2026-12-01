import { BufferAttribute, BufferGeometry, Group, Material, Matrix3, Mesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Combine opaque procedural meshes without changing the furniture picking root. */
export function batchFurniture(group: Group){
  const batches = new Map<string, Mesh<BufferGeometry, Material>[]>()
  for (const child of group.children){
    if (child.type !== 'Mesh' || !(child instanceof Mesh) || Array.isArray(child.material) ||
        !child.visible || child.material.transparent || child.children.length || Object.keys(child.userData).length) continue
    const geometry = child.geometry as BufferGeometry
    const { position, normal, uv } = geometry.attributes
    // The procedural builders use this layout. Leave imported or custom
    // attribute layouts, reflected faces and partial draw ranges alone.
    if (![position,normal,uv].every(attr => attr instanceof BufferAttribute && attr.array instanceof Float32Array && !attr.normalized) ||
        Object.keys(geometry.attributes).length !== 3 || Object.keys(geometry.morphAttributes).length ||
        position.itemSize !== 3 || normal.itemSize !== 3 || uv.itemSize !== 2 ||
        geometry.drawRange.start !== 0 || geometry.drawRange.count !== Infinity ||
        child.scale.x * child.scale.y * child.scale.z <= 0) continue
    const key = `${child.material.id}|${child.castShadow}|${child.receiveShadow}|${child.renderOrder}|${geometry.index !== null}`
    const batch = batches.get(key)
    if (batch) batch.push(child)
    else batches.set(key, [child])
  }

  const normalMatrix = new Matrix3()
  for (const meshes of batches.values()){
    if (meshes.length < 2) continue
    const geometry = mergeGeometries(meshes.map(mesh => mesh.geometry))
    if (!geometry) continue
    const positions = geometry.attributes.position.array as Float32Array
    const normals = geometry.attributes.normal.array as Float32Array
    let start = 0
    for (const mesh of meshes){
      const end = start + mesh.geometry.attributes.position.count * 3
      mesh.updateMatrix()
      new BufferAttribute(positions.subarray(start,end),3).applyMatrix4(mesh.matrix)
      new BufferAttribute(normals.subarray(start,end),3).applyNormalMatrix(normalMatrix.getNormalMatrix(mesh.matrix))
      start = end
    }
    const [sample] = meshes
    const combined = new Mesh(geometry, sample.material)
    combined.castShadow = sample.castShadow
    combined.receiveShadow = sample.receiveShadow
    combined.renderOrder = sample.renderOrder
    group.remove(...meshes)
    for (const mesh of meshes) mesh.geometry.dispose()
    group.add(combined)
  }
}
