function clone(project) {
  return {
    ...project,
    settings: { ...project.settings },
    controlPoints: project.controlPoints.map(point => ({ ...point }))
  };
}

export function updateControlPoint(project, index, changes) {
  if (!Number.isInteger(index) || index < 0 || index >= project.controlPoints.length) {
    throw Object.assign(new RangeError('Control point index is out of range.'), { code: 'control-point-index' });
  }
  const next = clone(project);
  next.controlPoints[index] = { ...next.controlPoints[index], ...changes };
  return next;
}

export function addControlPoint(project, spacingMeters = 20) {
  if (project.controlPoints.length >= 64) {
    throw Object.assign(new RangeError('A road can contain at most 64 control points.'), { code: 'maximum-control-points' });
  }
  const next = clone(project);
  const last = next.controlPoints[next.controlPoints.length - 1];
  const previous = next.controlPoints[next.controlPoints.length - 2];
  let dx = last.x - previous.x, dz = last.z - previous.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-8) { dx = 0; dz = 1; }
  else { dx /= length; dz /= length; }
  next.controlPoints.push({
    x: last.x + dx * spacingMeters,
    z: last.z + dz * spacingMeters,
    elevation: last.elevation,
    width: last.width,
    crossfallPercent: last.crossfallPercent
  });
  return next;
}

export function removeControlPoint(project, index) {
  if (!Number.isInteger(index) || index < 0 || index >= project.controlPoints.length) {
    throw Object.assign(new RangeError('Control point index is out of range.'), { code: 'control-point-index' });
  }
  if (project.controlPoints.length <= 2) {
    throw Object.assign(new RangeError('A road needs at least two control points.'), { code: 'minimum-control-points' });
  }
  const next = clone(project);
  next.controlPoints.splice(index, 1);
  return next;
}

export function updateRoadSettings(project, settings) {
  const next = clone(project);
  next.settings = { ...next.settings, ...settings };
  return next;
}
