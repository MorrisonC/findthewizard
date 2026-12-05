#!/usr/bin/env node
/**
 * Cross-platform Blender launcher.
 *
 * The Blender CLI is not on PATH on this machine (it lives under
 * `C:\Program Files\Blender Foundation\Blender <version>\blender.exe`), so
 * every headless asset job failed with "blender is not recognized". This
 * wrapper resolves the executable from PATH, BLENDER_PATH, or the standard
 * install roots and forwards the remaining arguments unchanged.
 *
 *   node tools/asset_pipeline/blender.mjs --version
 *   node tools/asset_pipeline/blender.mjs -b --factory-startup -P script.py -- out.glb
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CANDIDATE_ROOTS = [
  process.env.BLENDER_PATH,
  'C:/Program Files/Blender Foundation',
  'C:/Program Files (x86)/Blender Foundation',
  path.join(process.env.LOCALAPPDATA ?? '', 'Programs/Blender Foundation'),
];

function findInRoot(root) {
  if (!root || !fs.existsSync(root)) return null;
  if (root.toLowerCase().endsWith('blender.exe') && fs.existsSync(root)) return root;
  if (fs.existsSync(path.join(root, 'blender.exe'))) return path.join(root, 'blender.exe');
  // Versioned folders: prefer the newest (highest) version directory.
  const versions = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  for (const version of versions) {
    const exe = path.join(root, version, 'blender.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}

function resolveBlender() {
  if (process.env.BLENDER_PATH && fs.existsSync(process.env.BLENDER_PATH)) return process.env.BLENDER_PATH;
  for (const root of CANDIDATE_ROOTS) {
    const found = findInRoot(root);
    if (found) return found;
  }
  const which = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', ['blender'], { encoding: 'utf8' });
  const line = (which.stdout ?? '').split(/\r?\n/).find((entry) => entry.trim().toLowerCase().endsWith('blender.exe') || entry.trim().endsWith('/blender'));
  return line ? line.trim() : null;
}

const blender = resolveBlender();
if (!blender) {
  console.error('[blender] not found. Set BLENDER_PATH or install Blender.');
  process.exit(1);
}
console.log(`[blender] using ${blender}`);
const result = spawnSync(blender, process.argv.slice(2), { stdio: 'inherit' });
process.exit(result.status ?? 1);
