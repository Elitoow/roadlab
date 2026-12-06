export function exportGlb(road, name = 'RoadLab generated road') {
  if (!road || !(road.positions instanceof Float32Array) || !(road.normals instanceof Float32Array) || !(road.uvs instanceof Float32Array) || !(road.indices instanceof Uint32Array)) throw new TypeError('GLB export requires a generated RoadLab mesh.');
  if (!road.validation?.isValid) throw new TypeError('Invalid road geometry cannot be exported.');
  const chunks = [bytesOf(road.positions), bytesOf(road.normals), bytesOf(road.uvs), bytesOf(road.indices)];
  const binaryParts = [], views = []; let offset = 0;
  for (let i = 0; i < chunks.length; i++) {
    offset = align4(offset); const current = chunks[i];
    views.push({ buffer: 0, byteOffset: offset, byteLength: current.byteLength, target: i === 3 ? 34963 : 34962 });
    binaryParts.push({ offset, bytes: current }); offset += current.byteLength;
  }
  const binaryLength = align4(offset), binary = new Uint8Array(binaryLength);
  for (const part of binaryParts) binary.set(part.bytes, part.offset);
  const bounds = bounds3(road.positions), vertexCount = road.positions.length / 3;
  let minIndex = Infinity, maxIndex = -Infinity;
  for (const value of road.indices) { minIndex = Math.min(minIndex, value); maxIndex = Math.max(maxIndex, value); }
  const document = {
    asset: { version: '2.0', generator: 'RoadLab 03-E.02 experimental candidate', extras: { units: 'meters', axes: 'right-handed; X lateral/right, Y up/elevation, Z forward', originMeters: [0, 0, 0] } },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0, mode: 4 }] }],
    materials: [{ name: 'Road surface · neutral', pbrMetallicRoughness: { baseColorFactor: [0.28, 0.31, 0.34, 1], metallicFactor: 0, roughnessFactor: 0.92 } }],
    buffers: [{ byteLength: binaryLength }], bufferViews: views,
    accessors: [
      { bufferView: 0, componentType: 5126, count: vertexCount, type: 'VEC3', min: bounds.min, max: bounds.max },
      { bufferView: 1, componentType: 5126, count: vertexCount, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: vertexCount, type: 'VEC2' },
      { bufferView: 3, componentType: 5125, count: road.indices.length, type: 'SCALAR', min: [minIndex], max: [maxIndex] }
    ]
  };
  const json = new TextEncoder().encode(JSON.stringify(document)), jsonLength = align4(json.length), totalLength = 12 + 8 + jsonLength + 8 + binaryLength;
  const output = new Uint8Array(totalLength), view = new DataView(output.buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, totalLength, true);
  view.setUint32(12, jsonLength, true); view.setUint32(16, 0x4e4f534a, true); output.fill(0x20, 20, 20 + jsonLength); output.set(json, 20);
  const binHeader = 20 + jsonLength; view.setUint32(binHeader, binaryLength, true); view.setUint32(binHeader + 4, 0x004e4942, true); output.set(binary, binHeader + 8);
  return output;
}
function bytesOf(array) { return new Uint8Array(array.buffer, array.byteOffset, array.byteLength); }
function align4(value) { return (value + 3) & ~3; }
function bounds3(array) {
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<array.length;i+=3)for(let axis=0;axis<3;axis++){min[axis]=Math.min(min[axis],array[i+axis]);max[axis]=Math.max(max[axis],array[i+axis]);}
  return {min,max};
}
