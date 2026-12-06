import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const staticRoot = path.join(root, 'site');
const captureDir = path.join(root, '.candidate-tmp', 'site-captures');
mkdirSync(captureDir, { recursive: true });
const result = spawnSync(process.execPath, [path.join(root, 'tests', 'browser.e2e.mjs')], {
  cwd: root,
  env: { ...process.env, ROADLAB_STATIC_ROOT: staticRoot, ROADLAB_CAPTURE_DIR: captureDir },
  stdio: 'inherit'
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
