import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { generateRoad } from '../src/core/road-geometry.js';

for (const name of ['straight','curve','s-curves','hill','variable-width']) {
  test(`synthetic ${name} preset produces valid 4 m sampled geometry`, async () => {
    const project = JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));
    assert.equal(project.settings.sampleSpacingMeters, 4);
    const road = generateRoad({ ...project.settings, controlPoints: project.controlPoints });
    assert.equal(road.units, 'meters');
    assert.equal(road.validation.isValid, true, road.validation.errors.map(issue => issue.message).join('; '));
    assert.equal(road.centerline.length, road.stats.sampleCount);
    assert.ok(road.stats.maximumSampleGapMeters <= 4.0001);
    assert.ok(road.positions.every(Number.isFinite));
  });
}
