import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(process.env.ROADLAB_STATIC_ROOT || sourceRoot);
const captureDir = path.resolve(process.env.ROADLAB_CAPTURE_DIR || path.join(sourceRoot, 'captures'));
mkdirSync(captureDir, { recursive: true });
const mime = { '.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary' };
const server = createServer((req, res) => {
  let urlPath;
  try { urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { res.writeHead(400).end(); return; }
  const prefix = '/roadlab/';
  if (!urlPath.startsWith(prefix)) { res.writeHead(404).end('Not found'); return; }
  const relative = urlPath.slice(prefix.length) || 'index.html';
  const file = path.resolve(root, relative);
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  if (!existsSync(file)) { res.writeHead(404).end('Not found'); return; }
  res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control':'no-store' }); createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const address = server.address(); const baseURL = `http://127.0.0.1:${address.port}/roadlab/`;
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL } : process.env.CI ? {} : { channel: 'chrome' }) });
const temp = mkdtempSync(path.join(tmpdir(), 'roadlab-e2e-'));
const pageErrors = [], consoleErrors = [], nonlocalRequests = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage(); const telemetryRequests = []; page.on('pageerror', error => pageErrors.push(error.message)); page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('request', request => { const url = new URL(request.url()); if (!['127.0.0.1','localhost'].includes(url.hostname)) nonlocalRequests.push(request.url()); if (url.pathname.endsWith('/api/telemetry')) telemetryRequests.push(request.url()); });
  const response = await page.goto(baseURL, { waitUntil:'networkidle' }); assert.equal(response.status(), 200, 'Page must load from the Pages-style subpath');
  await page.waitForFunction(() => document.querySelector('#stat-mesh')?.textContent !== '—');
  assert.equal(await page.title(), 'RoadLab — road geometry workbench');
  assert.equal(await page.locator('footer a[href="./THIRD_PARTY_NOTICES.html"]').count(), 1, 'The app must link to its third-party notices');
  assert.equal(await page.locator('footer a[href="./LICENSE_STATUS.html"]').count(), 1, 'The app must link to its license status');
  for (const pathName of ['favicon.svg', 'LICENSE', 'THIRD_PARTY_NOTICES.html', 'THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_LICENSES/Apache-2.0.txt', 'LICENSE_STATUS.html', 'docs/GEOMETRY_CONTRACT.md', 'docs/LIMITATIONS.md']) {
    assert.equal((await page.request.get(`${baseURL}${pathName}`)).status(), 200, `${pathName} must be present in the static distribution`);
  }
  assert.match(await (await page.request.get(`${baseURL}LICENSE`)).text(), /^MIT License\s/);
  for (const privatePath of ['package.json', 'package-lock.json', 'README.md', 'README.pt-BR.md', 'tests/browser.e2e.mjs', '.github/workflows/pages.yml', 'docs/SECURITY_AND_DISTRIBUTION_REVIEW.md', '.roadlab-static-generated']) {
    assert.equal((await page.request.get(`${baseURL}${privatePath}`)).status(), 404, `${privatePath} must not be in the static distribution`);
  }
  assert.equal(await page.locator('#diagnostic-list .segment-row').count(), 10, 'Distance sampling should create selectable segments');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Desktop must not overflow horizontally');
  for (const preset of ['straight','curve','s-curves','hill','variable-width']) {
    await page.locator('#example-select').selectOption(preset);
    await page.waitForTimeout(80);
    assert.equal(await page.locator('#export-glb').isEnabled(), true, `${preset} preset should generate exportable geometry`);
  }

  await page.locator('#example-select').selectOption('variable-width'); await page.waitForTimeout(100);
  const before = await page.locator('#stat-length').textContent();
  const initialSampleCount = Number((await page.locator('#stat-resolution').textContent()).split(' / ')[0]);
  await page.getByLabel('Point 3 x').fill('8'); await page.waitForTimeout(100);
  const after = await page.locator('#stat-length').textContent(); assert.notEqual(after, before, 'Editing a point should change generated geometry length');
  await page.locator('#spacing').fill('2'); await page.waitForTimeout(100);
  assert.match(await page.locator('#stat-resolution').textContent(), /\//, 'Spacing parameter should update sample statistics');
  assert.ok(Number((await page.locator('#stat-resolution').textContent()).split(' / ')[0]) > initialSampleCount, 'Smaller target spacing should generate more samples');
  await page.locator('.diagnostic-settings summary').click();
  const planBox = await page.locator('#plan-canvas').boundingBox();
  await page.locator('#plan-canvas').click({ position: { x: planBox.width / 2, y: planBox.height / 2 } });
  const planReadout = await page.locator('#segment-readout').textContent();
  assert.match(planReadout, /^Segment \d+:/, 'Selecting a plan-view segment should update the shared readout');
  const planSelected = Number(planReadout.match(/^Segment (\d+):/)[1]);
  assert.equal(await page.locator('.segment-row.selected').getAttribute('aria-label'), `Select segment ${planSelected}`, 'Plan selection should synchronize with the diagnostics list');
  await page.locator('#limit-grade').fill('2'); await page.waitForTimeout(100);
  assert.equal(await page.locator('#limit-grade').inputValue(), '2', 'Advisory thresholds should be editable');
  await page.locator('#select-segment').click();
  await page.locator('#segment-index').fill('3'); await page.locator('#select-segment').click();
  assert.match(await page.locator('#segment-readout').textContent(), /^Segment 3:/);
  assert.equal(await page.locator('.segment-row.selected').getAttribute('aria-label'), 'Select segment 3');
  await page.locator('#wireframe').check(); await page.locator('#reset-camera').click();
  assert.equal(await page.locator('#export-glb').isEnabled(), true);

  const jsonPromise = page.waitForEvent('download'); await page.locator('#save-json').click(); const jsonDownload = await jsonPromise;
  const jsonPath = path.join(temp, jsonDownload.suggestedFilename()); await jsonDownload.saveAs(jsonPath);
  const saved = JSON.parse(await readFile(jsonPath, 'utf8')); assert.equal(saved.units, 'meters'); assert.equal(saved.settings.sampleSpacingMeters, 2); assert.equal(saved.controlPoints[2].x, 8);
  await page.getByLabel('Point 3 x').fill('-8'); await page.locator('#file-input').setInputFiles(jsonPath); await page.waitForTimeout(150);
  assert.equal(await page.getByLabel('Point 3 x').inputValue(), '8', 'JSON import should restore editor state');
  assert.equal(await page.locator('#stat-length').textContent(), after, 'JSON round-trip should reproduce generated length');

  const glbPromise = page.waitForEvent('download'); await page.locator('#export-glb').click(); const glbDownload = await glbPromise;
  const glbPath = path.join(temp, glbDownload.suggestedFilename()); await glbDownload.saveAs(glbPath);
  const bytes = await readFile(glbPath); assert.equal(bytes.toString('ascii',0,4), 'glTF');
  const check = spawnSync('python', [path.join(sourceRoot,'tests','glb_reader.py'), glbPath], { encoding:'utf8' }); assert.equal(check.status, 0, `Downloaded GLB must pass independent reader: ${check.stderr || check.stdout}`);

  await page.getByLabel('Point 3 width').fill('99'); await page.waitForTimeout(100);
  assert.match(await page.locator('#validation').textContent(), /between 2 and 40 meters/i);
  assert.equal(await page.locator('#export-glb').isEnabled(), false, 'Invalid geometry must not be exportable');
  await page.getByLabel('Point 3 width').fill('10'); await page.waitForTimeout(100); assert.equal(await page.locator('#export-glb').isEnabled(), true);

  await page.locator('#example-select').selectOption('s-curves'); await page.waitForTimeout(100); await page.locator('#wireframe').uncheck(); await page.locator('#segment-index').fill('10'); await page.locator('#select-segment').click();
  await page.screenshot({ path:path.join(captureDir,'roadlab-desktop.png'), fullPage:true });
  const geometryCanvas = await page.locator('#plan-canvas').evaluate(canvas => ({width:canvas.width,height:canvas.height,cssWidth:canvas.clientWidth})); assert.ok(geometryCanvas.width >= geometryCanvas.cssWidth, 'Canvas backing buffer should match CSS viewport and device pixel ratio');

  await page.setViewportSize({ width:390,height:844 }); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Mobile must not overflow horizontally');
  await page.screenshot({ path:path.join(captureDir,'roadlab-mobile.png'), fullPage:true });
  assert.deepEqual(pageErrors, [], 'No uncaught JavaScript errors'); assert.deepEqual(consoleErrors, [], 'No browser console errors'); assert.deepEqual(nonlocalRequests, [], 'The demo must not make external network requests'); assert.deepEqual(telemetryRequests, [], 'Static DEMO must not request a telemetry backend');
  console.log(JSON.stringify({ result:'PASS', browser:'Chromium', browserVersion:browser.version(), url:baseURL, staticRoot:root, desktop:{width:1440,height:1000,horizontalOverflow:false}, mobile:{width:390,height:844,horizontalOverflow:false}, pointEdit:true, distanceSampling:true, segmentSelectionSynchronized:true, wireframe:true, jsonRoundTrip:true, downloadedGlbReader:'PASS', invalidInputBlocksExport:true, pageErrors, consoleErrors, nonlocalRequests, telemetryRequests, screenshots:[path.join(captureDir,'roadlab-desktop.png'),path.join(captureDir,'roadlab-mobile.png')] }, null, 2));
  await context.close();
} finally { await browser.close(); await new Promise(resolve => server.close(resolve)); rmSync(temp, { recursive:true, force:true }); }







