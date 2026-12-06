import { readFile, writeFile } from 'node:fs/promises';
import { generateRoad } from '../src/core/road-geometry.js';
import { serializeRoadProject } from '../src/io/road-project.js';
import { exportGlb } from '../src/io/glb-export.js';

const presets = ['straight', 'curve', 's-curves', 'hill', 'variable-width'];
for (const preset of presets) {
  const source = JSON.parse(await readFile(new URL(`../examples/${preset}.json`, import.meta.url), 'utf8'));
  const project = { schemaVersion: 1, units: 'meters', ...source, settings: { sampleSpacingMeters: 4, ...source.settings } };
  const road = generateRoad({ ...project.settings, controlPoints: project.controlPoints });
  await writeFile(new URL(`../exports/${preset}.roadlab.json`, import.meta.url), serializeRoadProject(project));
  await writeFile(new URL(`../exports/${preset}.glb`, import.meta.url), exportGlb(road, project.name));
  console.log(JSON.stringify({ preset, project: project.name, vertices: road.stats.vertexCount, triangles: road.stats.triangleCount, sampleSpacingMeters: road.sampleSpacingMeters, maximumSampleGapMeters: road.stats.maximumSampleGapMeters }));
}
