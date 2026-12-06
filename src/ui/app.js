import { generateRoad, RoadGeometryError } from '../core/road-geometry.js';
import { addControlPoint, removeControlPoint, updateControlPoint, updateRoadSettings } from '../core/editor-state.js';
import { drawPlanView } from '../render/plan-view.js';
import { drawPerspective, attachOrbitControls, pickPerspectiveSegment } from '../render/perspective-view.js';
import { drawElevationProfile } from '../render/elevation-profile.js';

const $ = id => document.getElementById(id);
const defaultLimits = { minRadiusWidthRatio: 2, maxGradePercent: 12, minSegmentLengthMeters: 0.5 };
const state = { name: 'Straight · 40 m', settings: { lanes: 2, samplesPerSpan: 12, sampleSpacingMeters: 4, diagnosticLimits: { ...defaultLimits } }, controlPoints: [
  { x: 0, z: 0, elevation: 0, width: 8, crossfallPercent: 0 },
  { x: 0, z: 40, elevation: 0, width: 8, crossfallPercent: 0 }
]};
let selectedIndex = 0, selectedSegment = -1, currentRoad = null, planTransform = null, draggingPoint = false;
const orbit = { yaw: -0.7, pitch: 0.55, distanceScale: 2.5 };
const planCanvas = $('plan-canvas'), perspectiveCanvas = $('perspective-canvas'), profileCanvas = $('profile-canvas');

function fmt(value, digits = 1) { return Number.isFinite(value) ? value.toFixed(digits) : '—'; }
function safeName(value) { return (value || 'roadlab-project').trim().replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '') || 'roadlab-project'; }
function setMessage(kind, title, details = []) {
  const box = $('validation'); box.className = `validation ${kind}`; box.replaceChildren();
  const strong = document.createElement('strong'); strong.textContent = title; box.append(strong);
  if (details.length) { const list = document.createElement('ul'); for (const detail of details) { const li = document.createElement('li'); li.textContent = detail; list.append(li); } box.append(list); }
}
function clearStats() { for (const id of ['stat-length','stat-radius','stat-grade','stat-mesh','stat-width','stat-crossfall','stat-resolution','stat-spatial-length']) $(id).textContent = '—'; }
function resetCamera() { orbit.yaw = -0.7; orbit.pitch = 0.55; orbit.distanceScale = 2.5; }
function renderRows() {
  const body = $('point-rows'); body.replaceChildren();
  state.controlPoints.forEach((point, index) => {
    const row = document.createElement('tr'); row.dataset.index = String(index); if (index === selectedIndex) row.classList.add('selected');
    const chooseCell = document.createElement('td'), choose = document.createElement('button'); choose.type = 'button'; choose.className = 'point-select'; choose.textContent = `P${String(index + 1).padStart(2, '0')}`; choose.setAttribute('aria-label', `Select point ${index + 1}`);
    choose.addEventListener('click', () => { selectedIndex = index; renderRows(); renderGeometry(); }); chooseCell.append(choose); row.append(chooseCell);
    for (const field of ['x','z','elevation','width','crossfallPercent']) {
      const cell = document.createElement('td'), input = document.createElement('input'); input.type = 'number'; input.step = 'any'; input.dataset.field = field; input.setAttribute('aria-label', `Point ${index + 1} ${field}`); input.value = Number.isFinite(point[field]) ? String(point[field]) : '';
      input.addEventListener('input', () => { const value = input.value === '' ? NaN : Number(input.value); state.controlPoints = updateControlPoint(state, index, { [field]: value }).controlPoints; selectedIndex = index; row.classList.add('selected'); renderGeometry(); }); cell.append(input); row.append(cell);
    }
    body.append(row);
  });
  $('point-count').textContent = `${state.controlPoints.length} PTS`;
}
function drawEmpty(canvas, message) {
  const dpr = window.devicePixelRatio || 1, w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#10161d'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#ffb2a9'; ctx.font = '12px system-ui'; ctx.fillText(message, 16, 30);
}
function syncControls() {
  $('project-name').value = state.name;
  $('lanes').value = Number.isFinite(state.settings.lanes) ? state.settings.lanes : '';
  $('samples').value = Number.isFinite(state.settings.samplesPerSpan) ? state.settings.samplesPerSpan : '';
  $('spacing').value = Number.isFinite(state.settings.sampleSpacingMeters) ? state.settings.sampleSpacingMeters : '';
  const limits = { ...defaultLimits, ...(state.settings.diagnosticLimits || {}) };
  $('limit-radius').value = String(limits.minRadiusWidthRatio); $('limit-grade').value = String(limits.maxGradePercent); $('limit-segment').value = String(limits.minSegmentLengthMeters);
}
function renderDiagnostics(road) {
  const list = $('diagnostic-list'); list.replaceChildren();
  const issues = road.validation.issues;
  $('diagnostic-count').textContent = `${issues.length} ${issues.length === 1 ? 'ISSUE' : 'ISSUES'}`;
  if (issues.length) for (const issue of issues) {
    const item = document.createElement('button'); item.type = 'button'; item.className = `diagnostic-item ${issue.severity}`; item.textContent = `${issue.severity.toUpperCase()} · ${issue.message}`;
    item.addEventListener('click', () => { const index = issue.segments?.[0]; if (Number.isInteger(index)) selectSegment(index); }); list.append(item);
  }
  for (const segment of road.validation.segments) {
    const item = document.createElement('button'); item.type = 'button'; item.className = `diagnostic-item segment-row ${segment.severity}${segment.index === selectedSegment ? ' selected' : ''}`;
    const radius = Number.isFinite(segment.curvatureRadiusMeters) ? `${fmt(segment.curvatureRadiusMeters, 1)} m` : 'straight';
    item.textContent = `S${String(segment.index + 1).padStart(2, '0')} · ${fmt(segment.lengthMeters, 1)} m · w ${fmt(segment.averageWidthMeters, 1)} m · R ${radius} · grade ${fmt(segment.gradePercent, 1)}%`;
    item.setAttribute('aria-label', `Select segment ${segment.index + 1}`); item.addEventListener('click', () => selectSegment(segment.index)); list.append(item);
  }
}
function selectSegment(index) {
  if (!currentRoad || index < 0 || index >= currentRoad.centerline.length - 1) return;
  selectedSegment = index; $('segment-index').value = String(index + 1); const segment = currentRoad.validation.segments[index];
  $('segment-readout').textContent = `Segment ${index + 1}: station ${fmt(segment.startStationMeters, 2)}–${fmt(segment.endStationMeters, 2)} m · ${fmt(segment.lengthMeters, 2)} m · width ${fmt(segment.averageWidthMeters, 2)} m · radius ${fmt(segment.curvatureRadiusMeters, 2)} m · grade ${fmt(segment.gradePercent, 2)}% · crossfall ${fmt(segment.crossfallPercent, 2)}%.`;
  redrawViews(); renderDiagnostics(currentRoad);
}
function redrawViews() {
  if (!currentRoad) return;
  planTransform = drawPlanView(planCanvas, currentRoad, state, selectedIndex, selectedSegment, { wireframe: $('wireframe').checked });
  drawPerspective(perspectiveCanvas, currentRoad, orbit, selectedSegment, $('wireframe').checked);
  drawElevationProfile(profileCanvas, currentRoad, selectedSegment);
}
function renderGeometry() {
  syncControls();
  try {
    currentRoad = generateRoad({ controlPoints: state.controlPoints, ...state.settings });
    redrawViews();
    const stats = currentRoad.stats;
    $('stat-length').textContent = `${fmt(stats.horizontalLengthMeters)} m`;
    $('stat-radius').textContent = Number.isFinite(stats.minRadiusMeters) ? `${fmt(stats.minRadiusMeters)} m` : 'Straight';
    $('stat-grade').textContent = `${fmt(stats.maxGradePercent, 2)}%`;
    $('stat-mesh').textContent = `${stats.vertexCount} / ${stats.triangleCount}`;
    $('stat-width').textContent = `${fmt(stats.minWidthMeters)}–${fmt(stats.maxWidthMeters)} m`;
    $('stat-crossfall').textContent = `${fmt(Math.max(...currentRoad.centerline.map(s => Math.abs(s.crossfallPercent))), 2)}%`;
    $('stat-resolution').textContent = `${stats.sampleCount} / ${fmt(stats.maximumSampleGapMeters, 2)} m`;
    $('stat-spatial-length').textContent = `${fmt(stats.threeDimensionalLengthMeters)} m`;
    const errors = currentRoad.validation.errors, warnings = currentRoad.validation.warnings;
    if (errors.length) setMessage('error', `${errors.length} objective geometry error${errors.length === 1 ? '' : 's'}`, errors.slice(0, 4).map(issue => issue.message));
    else if (warnings.length) setMessage('warn', `${warnings.length} configurable advisory group${warnings.length === 1 ? '' : 's'}`, warnings.slice(0, 5).map(issue => issue.message));
    else setMessage('good', 'Geometry checks passed', ['Mesh continuity, width, faces, normals, UVs, and indices passed software checks.']);
    $('export-glb').disabled = !currentRoad.validation.isValid;
    if (selectedSegment >= currentRoad.validation.segments.length) selectedSegment = -1;
    if (selectedSegment >= 0) selectSegment(selectedSegment); else { $('segment-readout').textContent = 'Select a segment in either synchronized view or use Go.'; renderDiagnostics(currentRoad); }
  } catch (error) {
    currentRoad = null; planTransform = null; selectedSegment = -1;
    drawEmpty(planCanvas, 'Correct the road inputs to generate a mesh.'); drawEmpty(perspectiveCanvas, '3D view unavailable while inputs are invalid.'); drawEmpty(profileCanvas, 'Profile unavailable while inputs are invalid.');
    setMessage('error', error instanceof RoadGeometryError ? error.message : 'Road geometry could not be generated.'); clearStats(); $('diagnostic-list').replaceChildren(); $('diagnostic-count').textContent = '0 ISSUES'; $('segment-readout').textContent = 'Segment details unavailable until geometry is valid.'; $('export-glb').disabled = true;
  }
}
async function loadExample(name) {
  try { const response = await fetch(`./examples/${encodeURIComponent(name)}.json`); if (!response.ok) throw new Error('Could not load the synthetic example.'); const project = await response.json(); state.name = project.name; state.settings = { sampleSpacingMeters: 4, ...project.settings, diagnosticLimits: { ...defaultLimits, ...(project.settings.diagnosticLimits || {}) } }; state.controlPoints = project.controlPoints.map(p => ({ ...p })); selectedIndex = 0; selectedSegment = -1; resetCamera(); renderRows(); renderGeometry(); }
  catch (error) { setMessage('error', error.message); }
}
function pointAtPointer(event) {
  if (!planTransform) return -1;
  const rect = planCanvas.getBoundingClientRect(), x = event.clientX - rect.left, y = event.clientY - rect.top; let nearest = -1, best = 16 * 16;
  state.controlPoints.forEach((p, i) => { const s = planTransform.worldToScreen(p.x, p.z), distance = (s.x - x) ** 2 + (s.y - y) ** 2; if (distance < best) { best = distance; nearest = i; } }); return nearest;
}
planCanvas.addEventListener('pointerdown', event => {
  const pointIndex = pointAtPointer(event);
  if (pointIndex >= 0) { selectedIndex = pointIndex; draggingPoint = true; planCanvas.setPointerCapture(event.pointerId); renderRows(); renderGeometry(); return; }
  if (planTransform) { const rect = planCanvas.getBoundingClientRect(), segment = planTransform.nearestSegment(event.clientX - rect.left, event.clientY - rect.top); if (segment >= 0) selectSegment(segment); }
});
planCanvas.addEventListener('pointermove', event => { if (!draggingPoint || !planTransform) return; const rect = planCanvas.getBoundingClientRect(), position = planTransform.screenToWorld(event.clientX - rect.left, event.clientY - rect.top); state.controlPoints = updateControlPoint(state, selectedIndex, { x: position.x, z: position.z }).controlPoints; renderGeometry(); });
planCanvas.addEventListener('pointerup', () => { if (draggingPoint) { draggingPoint = false; renderRows(); } }); planCanvas.addEventListener('pointercancel', () => { draggingPoint = false; renderRows(); });
attachOrbitControls(perspectiveCanvas, orbit, redrawViews, (x, y) => { if (currentRoad) { const index = pickPerspectiveSegment(perspectiveCanvas, currentRoad, orbit, x, y); if (index >= 0) selectSegment(index); } });
$('example-select').addEventListener('change', event => loadExample(event.target.value));
$('project-name').addEventListener('input', event => { state.name = event.target.value; });
$('lanes').addEventListener('input', event => { state.settings = updateRoadSettings(state, { lanes: event.target.value === '' ? NaN : Number(event.target.value) }).settings; renderGeometry(); });
$('samples').addEventListener('input', event => { state.settings = updateRoadSettings(state, { samplesPerSpan: event.target.value === '' ? NaN : Number(event.target.value) }).settings; renderGeometry(); });
$('spacing').addEventListener('input', event => { state.settings = updateRoadSettings(state, { sampleSpacingMeters: event.target.value === '' ? NaN : Number(event.target.value) }).settings; renderGeometry(); });
function setLimit(key, input) { const diagnosticLimits = { ...defaultLimits, ...(state.settings.diagnosticLimits || {}), [key]: input.value === '' ? NaN : Number(input.value) }; state.settings = updateRoadSettings(state, { diagnosticLimits }).settings; renderGeometry(); }
$('limit-radius').addEventListener('input', event => setLimit('minRadiusWidthRatio', event.target)); $('limit-grade').addEventListener('input', event => setLimit('maxGradePercent', event.target)); $('limit-segment').addEventListener('input', event => setLimit('minSegmentLengthMeters', event.target));
$('wireframe').addEventListener('change', redrawViews); $('reset-camera').addEventListener('click', () => { resetCamera(); redrawViews(); });
$('select-segment').addEventListener('click', () => selectSegment(Number($('segment-index').value) - 1)); $('segment-index').addEventListener('keydown', event => { if (event.key === 'Enter') selectSegment(Number(event.currentTarget.value) - 1); });
$('add-point').addEventListener('click', () => { try { const next = addControlPoint(state); state.controlPoints = next.controlPoints; selectedIndex = state.controlPoints.length - 1; renderRows(); renderGeometry(); } catch (error) { setMessage('error', error.message); } });
$('remove-point').addEventListener('click', () => { try { const next = removeControlPoint(state, selectedIndex); state.controlPoints = next.controlPoints; selectedIndex = Math.min(selectedIndex, state.controlPoints.length - 1); renderRows(); renderGeometry(); } catch (error) { setMessage('error', error.message); } });
function download(data, name, mime) { const blob = data instanceof Blob ? data : new Blob([data], { type: mime }); const url = URL.createObjectURL(blob), anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
$('save-json').addEventListener('click', async () => { try { const { serializeRoadProject } = await import('../io/road-project.js'); const project = { schemaVersion: 1, units: 'meters', name: state.name, settings: { ...state.settings }, controlPoints: state.controlPoints }; download(serializeRoadProject(project), `${safeName(state.name)}.roadlab.json`, 'application/json'); } catch (error) { setMessage('error', error.message); } });
$('open-json').addEventListener('click', () => $('file-input').click());
$('file-input').addEventListener('change', async event => { const file = event.target.files?.[0]; if (!file) return; try { const { importRoadProject } = await import('../io/road-project.js'); const loaded = importRoadProject(await file.text()); state.name = loaded.project.name; state.settings = loaded.project.settings; state.controlPoints = loaded.project.controlPoints; selectedIndex = 0; selectedSegment = -1; resetCamera(); renderRows(); renderGeometry(); } catch (error) { setMessage('error', error.message); } event.target.value = ''; });
$('export-glb').addEventListener('click', async () => { if (!currentRoad || !currentRoad.validation.isValid) return; try { const { exportGlb } = await import('../io/glb-export.js'); download(exportGlb(currentRoad), `${safeName(state.name)}.glb`, 'model/gltf-binary'); } catch (error) { setMessage('error', error.message); } });
window.addEventListener('resize', redrawViews);
renderRows(); renderGeometry();


