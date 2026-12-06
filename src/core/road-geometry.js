import { validateRoadGeometry } from './road-validation.js';

export class RoadGeometryError extends Error {
  constructor(code, message) { super(message); this.name = 'RoadGeometryError'; this.code = code; }
}

const LIMITS = Object.freeze({
  minControlPoints: 2, maxControlPoints: 64, minCoordinateMeters: -1_000_000, maxCoordinateMeters: 1_000_000,
  minElevationMeters: -10_000, maxElevationMeters: 10_000, minWidthMeters: 2, maxWidthMeters: 40,
  minCrossfallPercent: -15, maxCrossfallPercent: 15, minLanes: 1, maxLanes: 6,
  minSamplesPerSpan: 4, maxSamplesPerSpan: 48, minSampleSpacingMeters: 0.5, maxSampleSpacingMeters: 100,
  maxGeneratedSamples: 20_000, maxDenseSamples: 120_000
});
const DEFAULT_DIAGNOSTIC_LIMITS = Object.freeze({ minRadiusWidthRatio: 2, maxGradePercent: 12, minSegmentLengthMeters: 0.5 });

function finite(value, code, label) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new RoadGeometryError(code, `${label} must be a finite number.`);
}
function validateInput(input) {
  if (!input || !Array.isArray(input.controlPoints)) throw new RoadGeometryError('missing-control-points', 'Add at least two road control points.');
  if (input.controlPoints.length < LIMITS.minControlPoints || input.controlPoints.length > LIMITS.maxControlPoints) throw new RoadGeometryError('control-point-count-out-of-range', 'Use between 2 and 64 control points.');
  const lanes = input.lanes ?? 2, samplesPerSpan = input.samplesPerSpan ?? 16;
  if (!Number.isInteger(lanes) || lanes < LIMITS.minLanes || lanes > LIMITS.maxLanes) throw new RoadGeometryError('lanes-out-of-range', 'Lane count must be an integer from 1 to 6.');
  if (!Number.isInteger(samplesPerSpan) || samplesPerSpan < LIMITS.minSamplesPerSpan || samplesPerSpan > LIMITS.maxSamplesPerSpan) throw new RoadGeometryError('samples-out-of-range', 'Samples per span must be an integer from 4 to 48.');
  const sampleSpacingMeters = input.sampleSpacingMeters;
  if (sampleSpacingMeters !== undefined && (!Number.isFinite(sampleSpacingMeters) || sampleSpacingMeters < LIMITS.minSampleSpacingMeters || sampleSpacingMeters > LIMITS.maxSampleSpacingMeters)) throw new RoadGeometryError('spacing-out-of-range', 'Target sample spacing must be from 0.5 to 100 meters.');
  const limits = { ...DEFAULT_DIAGNOSTIC_LIMITS, ...(input.diagnosticLimits ?? {}) };
  for (const [key, value] of Object.entries(limits)) finite(value, 'invalid-diagnostic-limit', `Diagnostic limit ${key}`);
  if (limits.minRadiusWidthRatio < 0 || limits.minRadiusWidthRatio > 100 || limits.maxGradePercent < 0.1 || limits.maxGradePercent > 1000 || limits.minSegmentLengthMeters < 0 || limits.minSegmentLengthMeters > 100) throw new RoadGeometryError('diagnostic-limit-out-of-range', 'Diagnostic limits are outside their supported ranges.');
  const controlPoints = input.controlPoints.map((point, index) => {
    if (!point || typeof point !== 'object') throw new RoadGeometryError('invalid-control-point', `Control point ${index + 1} is invalid.`);
    const p = { x: point.x, z: point.z, elevation: point.elevation ?? 0, width: point.width ?? 8, crossfallPercent: point.crossfallPercent ?? 0 };
    for (const [key, value] of Object.entries(p)) finite(value, 'non-finite-point', `Control point ${key}`);
    if (p.x < LIMITS.minCoordinateMeters || p.x > LIMITS.maxCoordinateMeters || p.z < LIMITS.minCoordinateMeters || p.z > LIMITS.maxCoordinateMeters) throw new RoadGeometryError('coordinate-out-of-range', 'Plan coordinates must be within ±1,000,000 meters.');
    if (p.elevation < LIMITS.minElevationMeters || p.elevation > LIMITS.maxElevationMeters) throw new RoadGeometryError('elevation-out-of-range', 'Elevation must be within ±10,000 meters.');
    if (p.width < LIMITS.minWidthMeters || p.width > LIMITS.maxWidthMeters) throw new RoadGeometryError('width-out-of-range', 'Road width must be between 2 and 40 meters.');
    if (p.crossfallPercent < LIMITS.minCrossfallPercent || p.crossfallPercent > LIMITS.maxCrossfallPercent) throw new RoadGeometryError('crossfall-out-of-range', 'Crossfall must be between -15% and 15%.');
    return p;
  });
  for (let i = 1; i < controlPoints.length; i++) {
    const a = controlPoints[i - 1], b = controlPoints[i];
    if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-5) throw new RoadGeometryError('coincident-points', 'Adjacent control points need distinct plan positions.');
  }
  if (sampleSpacingMeters !== undefined) {
    const chordLength = controlPoints.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - controlPoints[i].x, p.z - controlPoints[i].z), 0);
    if (Math.ceil(chordLength / sampleSpacingMeters) + 1 > LIMITS.maxGeneratedSamples) throw new RoadGeometryError('sample-budget-exceeded', 'Target spacing would generate more than 20,000 road samples. Increase spacing or shorten the road.');
  }
  return { controlPoints, lanes, samplesPerSpan, sampleSpacingMeters, diagnosticLimits: limits };
}
function hermite(a, b, c, d, t, m1, m2) {
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2;
}
function spanPoint(points, index, t) {
  const p1 = points[index], p2 = points[index + 1];
  const p0 = index === 0 ? { x: 2 * p1.x - p2.x, z: 2 * p1.z - p2.z, elevation: 2 * p1.elevation - p2.elevation } : points[index - 1];
  const p3 = index + 2 >= points.length ? { x: 2 * p2.x - p1.x, z: 2 * p2.z - p1.z, elevation: 2 * p2.elevation - p1.elevation } : points[index + 2];
  const start = index === 0, end = index + 2 >= points.length, out = {};
  for (const key of ['x', 'z', 'elevation']) {
    const m1 = start ? p2[key] - p1[key] : .5 * (p2[key] - p0[key]);
    const m2 = end ? p2[key] - p1[key] : .5 * (p3[key] - p1[key]);
    out[key] = hermite(p0[key], p1[key], p2[key], p3[key], t, m1, m2);
  }
  out.width = p1.width + (p2.width - p1.width) * t;
  out.crossfallPercent = p1.crossfallPercent + (p2.crossfallPercent - p1.crossfallPercent) * t;
  return out;
}
function radius(a, b, c) {
  const ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z), ca = Math.hypot(a.x - c.x, a.z - c.z);
  const twiceArea = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
  return ab < 1e-8 || bc < 1e-8 || ca < 1e-8 || twiceArea < 1e-8 ? Infinity : ab * bc * ca / (2 * twiceArea);
}
function interpolate(a, b, t) {
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, elevation: a.elevation + (b.elevation - a.elevation) * t, width: a.width + (b.width - a.width) * t, crossfallPercent: a.crossfallPercent + (b.crossfallPercent - a.crossfallPercent) * t };
}
function sampleByDistance(points, samplesPerSpan, spacing) {
  const dense = [];
  for (let span = 0; span < points.length - 1; span++) {
    const chord = Math.hypot(points[span + 1].x - points[span].x, points[span + 1].z - points[span].z);
    const subdivisions = Math.max(32, samplesPerSpan * 4, Math.ceil(chord / spacing * 4));
    if (subdivisions > 8192 || dense.length + subdivisions > LIMITS.maxDenseSamples) throw new RoadGeometryError('dense-sample-budget-exceeded', 'Curvature requires more than the safe dense-sampling budget. Increase target spacing or reduce control-point count.');
    for (let i = 0; i < subdivisions; i++) dense.push(spanPoint(points, span, i / subdivisions));
  }
  dense.push({ ...points.at(-1) });
  const cumulative = new Float64Array(dense.length); let total = 0;
  for (let i = 1; i < dense.length; i++) { total += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].z - dense[i - 1].z); cumulative[i] = total; }
  if (Math.ceil(total / spacing) + 1 > LIMITS.maxGeneratedSamples) throw new RoadGeometryError('sample-budget-exceeded', 'Target spacing would generate more than 20,000 road samples. Increase spacing or shorten the road.');
  const sampled = [dense[0]]; let edge = 0;
  for (let target = spacing; target < total - 1e-7; target += spacing) {
    while (edge < cumulative.length - 2 && cumulative[edge + 1] < target) edge++;
    const length = cumulative[edge + 1] - cumulative[edge];
    if (length <= 1e-12) continue;
    sampled.push(interpolate(dense[edge], dense[edge + 1], (target - cumulative[edge]) / length));
  }
  sampled.push(dense.at(-1));
  return sampled;
}
function addNormal(normals, positions, ia, ib, ic) {
  const a = ia * 3, b = ib * 3, c = ic * 3;
  const abx = positions[b] - positions[a], aby = positions[b + 1] - positions[a + 1], abz = positions[b + 2] - positions[a + 2];
  const acx = positions[c] - positions[a], acy = positions[c + 1] - positions[a + 1], acz = positions[c + 2] - positions[a + 2];
  const n = [aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx];
  for (const index of [ia, ib, ic]) { normals[index * 3] += n[0]; normals[index * 3 + 1] += n[1]; normals[index * 3 + 2] += n[2]; }
}
function normalizeNormals(normals) {
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (length > 1e-12) { normals[i] /= length; normals[i + 1] /= length; normals[i + 2] /= length; }
    else { normals[i] = 0; normals[i + 1] = 1; normals[i + 2] = 0; }
  }
}

export function generateRoad(input) {
  const { controlPoints, lanes, samplesPerSpan, sampleSpacingMeters, diagnosticLimits } = validateInput(input);
  const raw = sampleSpacingMeters === undefined
    ? controlPoints.slice(0, -1).flatMap((_, span) => Array.from({ length: samplesPerSpan }, (_, i) => spanPoint(controlPoints, span, i / samplesPerSpan))).concat([{ ...controlPoints.at(-1) }])
    : sampleByDistance(controlPoints, samplesPerSpan, sampleSpacingMeters);
  const centerline = []; let stationMeters = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[Math.max(0, i - 1)], b = raw[Math.min(raw.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, tangentLength = Math.hypot(dx, dz);
    if (tangentLength < 1e-8) throw new RoadGeometryError('degenerate-tangent', 'The interpolated path contains a zero-length tangent.');
    if (i) stationMeters += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
    const tangent = { x: dx / tangentLength, z: dz / tangentLength }, transverse = { x: tangent.z, z: -tangent.x };
    const halfWidth = raw[i].width / 2, bank = raw[i].crossfallPercent / 100, position = { x: raw[i].x, y: raw[i].elevation, z: raw[i].z };
    centerline.push({ position, tangent, stationMeters, widthMeters: raw[i].width, crossfallPercent: raw[i].crossfallPercent, longitudinalGradePercent: 0,
      left: { x: position.x - transverse.x * halfWidth, y: position.y - halfWidth * bank, z: position.z - transverse.z * halfWidth },
      right: { x: position.x + transverse.x * halfWidth, y: position.y + halfWidth * bank, z: position.z + transverse.z * halfWidth }, curvatureRadiusMeters: Infinity });
  }
  for (let i = 1; i < centerline.length - 1; i++) centerline[i].curvatureRadiusMeters = radius(raw[i - 1], raw[i], raw[i + 1]);
  const positions = new Float32Array(centerline.length * 6), normals = new Float32Array(positions.length), uvs = new Float32Array(centerline.length * 4), indices = new Uint32Array((centerline.length - 1) * 6);
  for (let i = 0; i < centerline.length; i++) { const s = centerline[i], left = i * 6, right = left + 3; positions.set([s.left.x, s.left.y, s.left.z], left); positions.set([s.right.x, s.right.y, s.right.z], right); uvs.set([0, s.stationMeters, 1, s.stationMeters], i * 4); }
  let cursor = 0;
  for (let i = 0; i < centerline.length - 1; i++) { const left = i * 2, right = left + 1, nextLeft = left + 2, nextRight = left + 3; indices.set([left, nextLeft, right, right, nextLeft, nextRight], cursor); cursor += 6; addNormal(normals, positions, left, nextLeft, right); addNormal(normals, positions, right, nextLeft, nextRight); }
  normalizeNormals(normals);
  const laneGuides = Array.from({ length: lanes + 1 }, (_, line) => { const fraction = line / lanes; return { fraction, points: centerline.map(s => { const offset = -s.widthMeters / 2 + s.widthMeters * fraction, right = { x: s.tangent.z, z: -s.tangent.x }; return { x: s.position.x + right.x * offset, y: s.position.y + offset * s.crossfallPercent / 100 + .015, z: s.position.z + right.z * offset }; }) }; });
  let threeDimensionalLengthMeters = 0, maxGradePercent = 0, maximumSampleGapMeters = 0;
  const segmentGrades = [];
  for (let i = 1; i < centerline.length; i++) {
    const a = centerline[i - 1].position, b = centerline[i].position, horizontal = Math.hypot(b.x - a.x, b.z - a.z), vertical = b.y - a.y;
    const grade = horizontal > 1e-9 ? vertical / horizontal * 100 : Infinity, planDistance = centerline[i].stationMeters - centerline[i - 1].stationMeters;
    centerline[i].longitudinalGradePercent = grade; segmentGrades.push(grade); maxGradePercent = Math.max(maxGradePercent, Math.abs(grade));
    threeDimensionalLengthMeters += Math.hypot(horizontal, vertical); maximumSampleGapMeters = Math.max(maximumSampleGapMeters, planDistance);
  }
  centerline[0].longitudinalGradePercent = segmentGrades[0] ?? 0;
  const finiteRadii = centerline.map(s => s.curvatureRadiusMeters).filter(Number.isFinite), widths = centerline.map(s => s.widthMeters);
  const averageWidthMeters = widths.reduce((sum, width) => sum + width, 0) / widths.length;
  const road = {
    schemaVersion: 1, units: 'meters', lanes, samplesPerSpan, sampleSpacingMeters: sampleSpacingMeters ?? null, diagnosticLimits, controlPoints, centerline, positions, normals, uvs, indices, laneGuides,
    stats: { horizontalLengthMeters: stationMeters, threeDimensionalLengthMeters, maxGradePercent, minRadiusMeters: finiteRadii.length ? Math.min(...finiteRadii) : Infinity,
      averageWidthMeters, minWidthMeters: Math.min(...widths), maxWidthMeters: Math.max(...widths), nominalLaneWidthMeters: averageWidthMeters / lanes,
      maximumSampleGapMeters, sampleCount: centerline.length, vertexCount: positions.length / 3, triangleCount: indices.length / 3 },
    validation: null, diagnostics: null
  };
  road.validation = validateRoadGeometry(road, diagnosticLimits);
  road.diagnostics = { segments: road.validation.segments, limits: diagnosticLimits, issues: road.validation.issues };
  return road;
}
export { LIMITS, DEFAULT_DIAGNOSTIC_LIMITS };
