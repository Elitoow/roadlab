import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRoad, RoadGeometryError } from '../src/core/road-geometry.js';

const point = (x, z, elevation = 0, width = 8, crossfallPercent = 0) => ({ x, z, elevation, width, crossfallPercent });

function faceNormal(positions, ia, ib, ic) {
  const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
  const abx = positions[ib * 3] - ax, aby = positions[ib * 3 + 1] - ay, abz = positions[ib * 3 + 2] - az;
  const acx = positions[ic * 3] - ax, acy = positions[ic * 3 + 1] - ay, acz = positions[ic * 3 + 2] - az;
  return [aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx];
}

test('straight segment preserves endpoints, length, width, lanes, and meter-based UV distance', () => {
  const road = generateRoad({ controlPoints: [point(0, 0), point(0, 20)], lanes: 2, samplesPerSpan: 8 });
  assert.deepEqual(road.centerline[0].position, { x: 0, y: 0, z: 0 });
  assert.deepEqual(road.centerline.at(-1).position, { x: 0, y: 0, z: 20 });
  assert.ok(Math.abs(road.stats.horizontalLengthMeters - 20) < 1e-6);
  assert.equal(road.positions.length / 6, 9);
  assert.equal(road.laneGuides.length, 3);
  for (let i = 0; i < road.centerline.length; i++) {
    const left = i * 2, right = left + 1;
    const dx = road.positions[right * 3] - road.positions[left * 3];
    const dz = road.positions[right * 3 + 2] - road.positions[left * 3 + 2];
    assert.ok(Math.abs(Math.hypot(dx, dz) - 8) < 1e-5);
    assert.ok(Math.abs(road.uvs[right * 2 + 1] - road.centerline[i].stationMeters) < 1e-5);
  }
});

test('variable point widths and crossfall remain present in the generated surface', () => {
  const road = generateRoad({ controlPoints: [point(0, 0, 0, 8, 2), point(0, 20, 2, 12, 4)], lanes: 3, samplesPerSpan: 8 });
  const first = road.positions;
  const leftY = first[1], rightY = first[4];
  assert.ok(rightY > leftY, 'positive crossfall raises the right edge');
  assert.ok(Math.abs(road.centerline.at(-1).widthMeters - 12) < 1e-6);
  assert.ok(Math.abs(road.stats.maxGradePercent - 10) < 0.1);
  assert.ok(Math.abs(road.stats.nominalLaneWidthMeters - (10 / 3)) < 1e-6);
});

test('mesh indices are in bounds, faces point upward, normals are unit length, and triangles are non-degenerate', () => {
  const road = generateRoad({ controlPoints: [point(0, 0), point(8, 12), point(0, 24)], lanes: 2, samplesPerSpan: 12 });
  const vertexCount = road.positions.length / 3;
  assert.equal(road.indices.length % 3, 0);
  for (const index of road.indices) assert.ok(index >= 0 && index < vertexCount);
  for (let i = 0; i < road.indices.length; i += 3) {
    const n = faceNormal(road.positions, road.indices[i], road.indices[i + 1], road.indices[i + 2]);
    assert.ok(Math.hypot(...n) > 1e-8, `triangle ${i / 3} is non-degenerate`);
    assert.ok(n[1] > 0, `triangle ${i / 3} faces upward`);
  }
  for (let i = 0; i < road.normals.length; i += 3) {
    const length = Math.hypot(road.normals[i], road.normals[i + 1], road.normals[i + 2]);
    assert.ok(Math.abs(length - 1) < 1e-4);
  }
});

test('the same input generates byte-identical geometry', () => {
  const input = { controlPoints: [point(0, 0), point(10, 15, 1), point(-4, 32, 3, 9)], lanes: 2, samplesPerSpan: 10 };
  const a = generateRoad(input), b = generateRoad(input);
  assert.deepEqual(a.positions, b.positions);
  assert.deepEqual(a.normals, b.normals);
  assert.deepEqual(a.uvs, b.uvs);
  assert.deepEqual(a.indices, b.indices);
});

test('tight curvature and non-adjacent self-crossing are reported as geometry warnings', () => {
  const tight = generateRoad({ controlPoints: [point(0, 0, 0, 12), point(2, 2, 0, 12), point(0, 4, 0, 12)], lanes: 2, samplesPerSpan: 12 });
  assert.ok(tight.validation.warnings.some(w => w.code === 'tight-curvature' || w.code === 'fold-risk'));
  const crossing = generateRoad({ controlPoints: [point(-12, -12), point(12, 12), point(-12, 12), point(12, -12)], lanes: 2, samplesPerSpan: 12 });
  assert.ok(crossing.validation.warnings.some(w => w.code === 'centerline-self-intersection' || w.code === 'road-edge-overlap'));
});

test('invalid numbers, limits, and coincident plan points are rejected explicitly', () => {
  assert.throws(() => generateRoad({ controlPoints: [point(0, 0), point(Number.NaN, 5)] }), e => e instanceof RoadGeometryError && e.code === 'non-finite-point');
  assert.throws(() => generateRoad({ controlPoints: [point(0, 0), point(0, 0)] }), e => e instanceof RoadGeometryError && e.code === 'coincident-points');
  assert.throws(() => generateRoad({ controlPoints: [point(0, 0), point(0, 5, 0, 50)] }), e => e instanceof RoadGeometryError && e.code === 'width-out-of-range');
  assert.throws(() => generateRoad({ controlPoints: [point(0, 0), point(0, 5)], lanes: 7 }), e => e instanceof RoadGeometryError && e.code === 'lanes-out-of-range');
});

