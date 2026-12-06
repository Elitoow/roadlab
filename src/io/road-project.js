import { generateRoad } from '../core/road-geometry.js';

export function serializeRoadProject(input) {
  const project = normalizeProject({ schemaVersion: input?.schemaVersion ?? 1, units: input?.units ?? 'meters', ...input });
  generateRoad({ ...project.settings, controlPoints: project.controlPoints });
  return JSON.stringify(project, null, 2) + '\n';
}

export function importRoadProject(source) {
  let data;
  try { data = typeof source === 'string' ? JSON.parse(source) : source; }
  catch { throw new TypeError('Project JSON is not valid JSON.'); }
  const project = normalizeProject(data);
  const road = generateRoad({ ...project.settings, controlPoints: project.controlPoints });
  return { project, road };
}

function normalizeProject(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError('Project must be a JSON object.');
  if (data.schemaVersion !== 1) throw new TypeError('Unsupported RoadLab project schema version.');
  if (data.units !== 'meters') throw new TypeError('Project units must be meters.');
  if (typeof data.name !== 'string' || !data.name.trim() || data.name.length > 80) throw new TypeError('Project name must contain 1 to 80 characters.');
  if (!data.settings || typeof data.settings !== 'object' || Array.isArray(data.settings)) throw new TypeError('Project road settings are missing.');
  if (!Array.isArray(data.controlPoints)) throw new TypeError('Project control points are missing.');
  const settings = { lanes: data.settings.lanes, samplesPerSpan: data.settings.samplesPerSpan };
  if (data.settings.sampleSpacingMeters !== undefined && data.settings.sampleSpacingMeters !== null) settings.sampleSpacingMeters = data.settings.sampleSpacingMeters;
  if (data.settings.diagnosticLimits !== undefined) settings.diagnosticLimits = { ...data.settings.diagnosticLimits };
  return { schemaVersion: 1, name: data.name.trim(), units: 'meters', settings,
    controlPoints: data.controlPoints.map(point => ({ x: point?.x, z: point?.z, elevation: point?.elevation, width: point?.width, crossfallPercent: point?.crossfallPercent })) };
}
