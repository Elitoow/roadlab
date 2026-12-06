import json
import math
import struct
import sys

path = sys.argv[1]
data = open(path, 'rb').read()
if len(data) < 28:
    raise SystemExit('GLB is shorter than its header and chunks')
magic, version, total = struct.unpack_from('<III', data, 0)
if (magic, version, total) != (0x46546C67, 2, len(data)):
    raise SystemExit('invalid GLB magic, version, or total length')
pos = 12
chunks = []
while pos < len(data):
    if pos + 8 > len(data): raise SystemExit('truncated chunk header')
    length, kind = struct.unpack_from('<II', data, pos); pos += 8
    if length % 4 or pos + length > len(data): raise SystemExit('invalid chunk size')
    chunks.append((kind, data[pos:pos + length])); pos += length
if len(chunks) != 2 or chunks[0][0] != 0x4E4F534A or chunks[1][0] != 0x004E4942:
    raise SystemExit('expected JSON and BIN chunks')
doc = json.loads(chunks[0][1].decode('utf-8').rstrip(' ')); binary = chunks[1][1]
if doc.get('asset', {}).get('version') != '2.0' or doc.get('buffers', [{}])[0].get('byteLength') != len(binary):
    raise SystemExit('invalid glTF 2.0 JSON or buffer length')
extras = doc['asset'].get('extras', {})
if extras.get('units') != 'meters' or extras.get('originMeters') != [0, 0, 0]:
    raise SystemExit('missing RoadLab meter/origin metadata')
if doc.get('materials', [{}])[0].get('pbrMetallicRoughness', {}).get('roughnessFactor') is None:
    raise SystemExit('missing PBR material properties')
accessors, views = doc['accessors'], doc['bufferViews']
expected = [('VEC3', 5126), ('VEC3', 5126), ('VEC2', 5126), ('SCALAR', 5125)]
arrays = []
for index, (kind, component) in enumerate(expected):
    acc = accessors[index]
    if (acc.get('type'), acc.get('componentType')) != (kind, component): raise SystemExit('unexpected accessor layout')
    view = views[acc['bufferView']]; start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    width = {'VEC3': 12, 'VEC2': 8, 'SCALAR': 4}[kind]; count = acc['count']
    if view['byteLength'] < width * count or start + width * count > len(binary): raise SystemExit('accessor exceeds its buffer view')
    fmt = '<' + {'VEC3': 'fff', 'VEC2': 'ff', 'SCALAR': 'I'}[kind] * count
    arrays.append(struct.unpack_from(fmt, binary, start))
positions, normals, uvs, indices = arrays
if len(positions)//3 != len(normals)//3 or len(positions)//3 != len(uvs)//2: raise SystemExit('attribute counts differ')
vertex_count = len(positions)//3
if any(i >= vertex_count for i in indices) or len(indices)%3: raise SystemExit('invalid triangle indices')
if any(not math.isfinite(v) for v in positions+normals+uvs): raise SystemExit('non-finite geometry buffer')
if any(abs(math.sqrt(sum(normals[i+j]**2 for j in range(3)))-1)>1e-3 for i in range(0,len(normals),3)): raise SystemExit('non-unit vertex normal')
if any(abs(uvs[i])>1e-6 or abs(uvs[i+2]-1)>1e-6 for i in range(0,len(uvs),4)): raise SystemExit('invalid cross-road UV coordinates')
for i in range(0,len(indices),3):
    a,b,c=(indices[i+j]*3 for j in range(3))
    ab=[positions[b+j]-positions[a+j] for j in range(3)]; ac=[positions[c+j]-positions[a+j] for j in range(3)]
    normal=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]]
    if math.sqrt(sum(v*v for v in normal))<=1e-8: raise SystemExit('degenerate triangle')
    if normal[1]<=1e-8: raise SystemExit('inverted triangle')
lo=[min(positions[i::3]) for i in range(3)]; hi=[max(positions[i::3]) for i in range(3)]
for actual, declared in zip(lo,accessors[0]['min']):
    if abs(actual-declared)>1e-5: raise SystemExit('position minimum mismatch')
for actual, declared in zip(hi,accessors[0]['max']):
    if abs(actual-declared)>1e-5: raise SystemExit('position maximum mismatch')
print(json.dumps({'vertexCount':vertex_count,'triangleCount':len(indices)//3,'indexCount':len(indices),'uvCount':len(uvs)//2,'positionBounds':{'min':lo,'max':hi},'units':extras['units'],'materials':len(doc.get('materials',[]))}))
