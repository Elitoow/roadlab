import test from 'node:test';
import assert from 'node:assert/strict';
import { addControlPoint, removeControlPoint, updateControlPoint, updateRoadSettings } from '../src/core/editor-state.js';

const project = { name: 'Synthetic road', settings: { lanes: 2, samplesPerSpan: 16 }, controlPoints: [
  { x: 0, z: 0, elevation: 0, width: 8, crossfallPercent: 0 },
  { x: 0, z: 20, elevation: 1, width: 10, crossfallPercent: 2 }
] };

test('point edits are immutable and change only requested values', () => {
  const next = updateControlPoint(project, 1, { x: 3, width: 12 });
  assert.deepEqual(next.controlPoints[1], { x: 3, z: 20, elevation: 1, width: 12, crossfallPercent: 2 });
  assert.equal(project.controlPoints[1].x, 0);
  assert.equal(next.settings.lanes, 2);
});

test('adding a control point extends the last tangent and copies road properties', () => {
  const next = addControlPoint(project);
  assert.equal(next.controlPoints.length, 3);
  assert.deepEqual(next.controlPoints[2], { x: 0, z: 40, elevation: 1, width: 10, crossfallPercent: 2 });
  assert.equal(project.controlPoints.length, 2);
});

test('point removal preserves the two-point minimum', () => {
  const next = removeControlPoint({ ...project, controlPoints: [...project.controlPoints, { ...project.controlPoints[1], z: 40 }] }, 1);
  assert.equal(next.controlPoints.length, 2);
  assert.throws(() => removeControlPoint(project, 0), e => e.code === 'minimum-control-points');
});

test('road settings update without changing control points', () => {
  const next = updateRoadSettings(project, { lanes: 4, samplesPerSpan: 24 });
  assert.deepEqual(next.settings, { lanes: 4, samplesPerSpan: 24 });
  assert.deepEqual(next.controlPoints, project.controlPoints);
});
