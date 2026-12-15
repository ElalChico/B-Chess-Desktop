/*
 * scripts/publish-release.js
 *
 * Publica la release de la version actual en GitHub con la politica de
 * UNA SOLA RELEASE:
 *   - tag `v<version>-stable`, titulo "B-Chess Desktop v<version> (stable)".
 *   - assets: instalador versionado, alias Setup.exe, blockmap, latest.yml,
 *     APK tablet y update.json.
 * Nunca se acumulan releases de prueba: solo sobrevive la release de la
 * version actual; todo lo demás se borra siempre.
 *
 * Pasos:
 *   1. Verifica el encoding de todo el repo (npm run verify:encoding).
 *   2. Comprueba que la version es coherente en los 4 sitios donde vive.
 *   3. Crea la release si no existe, o actualiza sus notas y assets.
 *   4. Marca la release como latest.
 *   5. BORRA todas las releases y tags que no sean la de la version actual.
 *   6. Verifica el resultado contra la API de GitHub.
 *
 * Uso:
 *   node scripts/publish-release.js [--notas <fichero.md>] [--dry-run]
 */
'use strict';
const { execFileSync, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REPO = 'ElalChico/B-Chess-Desktop';
const GIT = process.env.GIT_PATH || 'C:\\Program Files\\Git\\cmd\\git.exe';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
let NOTES_FILE = null;
const ni = args.indexOf('--notas');
if (ni >= 0 && args[ni + 1]) NOTES_FILE = path.resolve(args[ni + 1]);

function sh(cmd, cmdArgs, opts = {}) {
  return execFileSync(cmd, cmdArgs, { encoding: 'utf8', cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}
function git(...a) {
  return sh(GIT, ['-C', ROOT, ...a]);
}
function gh(...a) {
  return sh('gh', a);
}
function log(...m) { console.log('  ' + m.join(' ')); }
function fail(msg) {
  console.error('\nERROR: ' + msg);
  process.exit(1);
}

// El repo local puede no ser un repositorio git (la carpeta de trabajo suele
// no serlo). Por eso los tags se consultan y borran via la API de GitHub,
// que no necesita un clon.
function isGitRepo() {
  try { git('rev-parse', '--git-dir'); return true; } catch (e) { return false; }
}
function remoteTags() {
  const out = gh('api', 'repos/' + REPO + '/tags?per_page=100');
  return JSON.parse(out).map((t) => t.name);
}
function deleteTag(name) {
  gh('api', '-X', 'DELETE', 'repos/' + REPO + '/git/refs/tags/' + name);
}

// ---------------------------------------------------------------- 1. encoding
console.log('== 1. Verificacion de encoding ==');
try {
  sh(process.execPath, [path.join(ROOT, 'scripts', 'verify-encoding.js')]);
  log('encoding OK');
} catch (e) {
  fail('el encoding no esta limpio. No se publica.\n' + (e.stdout || '') + (e.stderr || ''));
}

// ------------------------------------------------------- 2. version coherente
console.log('\n== 2. Coherencia de la version ==');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = pkg.version;
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const upd = (read('js/update.js').match(/CURRENT_VERSION\s*=\s*'([^']+)'/) || [])[1];
const sw = (read('service-worker.js').match(/const VERSION\s*=\s*'([^']+)'/) || [])[1];
const lock = JSON.parse(read('package-lock.json')).version;
log('package.json      = ' + version);
log('package-lock.json = ' + lock);
log('js/update.js      = ' + upd);
log('service-worker.js = ' + sw);
if (lock !== version) fail('package-lock.json (' + lock + ') != package.json (' + version + ')');
if (upd !== version) fail('js/update.js (' + upd + ') != package.json (' + version + ')');
if (!sw || sw.indexOf(version) === -1) fail('service-worker.js (' + sw + ') no menciona ' + version);
log('version coherente en los 4 sitios');

// --------------------------------------------------------------- 3. artefactos
console.log('\n== 3. Artefactos en INSTALADOR/ ==');
const installer = 'B-Chess-Desktop-' + version + '-Setup.exe';
const required = [
  ['INSTALADOR/' + installer, true],
  ['INSTALADOR/B-Chess-Desktop-Setup.exe', true],   // alias de nombre fijo
  ['INSTALADOR/' + installer + '.blockmap', true],
  ['INSTALADOR/latest.yml', true],
];
for (const [rel] of required) {
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) fail('falta ' + rel + ' — ejecuta "npm run build" antes de publicar');
  const mb = fs.statSync(p).size / 1048576;
  log(rel + ' (' + mb.toFixed(2) + ' MB)');
}
// el alias debe ser identico al instalador versionado
const a1 = fs.readFileSync(path.join(ROOT, 'INSTALADOR', installer));
const a2 = fs.readFileSync(path.join(ROOT, 'INSTALADOR', 'B-Chess-Desktop-Setup.exe'));
if (!a1.equals(a2)) fail('el alias B-Chess-Desktop-Setup.exe no es identico a ' + installer);
log('alias identico al instalador (byte a byte)');
// latest.yml debe apuntar a la version actual
const yml = read('INSTALADOR/latest.yml');
if (!yml.includes('version: ' + version)) fail('latest.yml no declara version: ' + version);
if (!yml.includes(installer)) fail('latest.yml no apunta a ' + installer);
log('latest.yml correcto');

// ------------------------------------------------------------ 4/5. publicar
const tag = 'v' + version + '-stable';
const releaseTitle = 'B-Chess Desktop v' + version + ' (stable)';
const releaseAssets = required.map(([rel]) => path.join(ROOT, rel));

if (DRY_RUN) {
  console.log('\n== DRY-RUN: no se sube nada ==');
} else {
  console.log('\n== 4. Publicacion de la release ' + tag + ' ==');
  let exists = true;
  try { gh('release', 'view', tag, '--repo', REPO); } catch (e) { exists = false; }

  if (!exists) {
    const noteArgs = NOTES_FILE ? ['--notes-file', NOTES_FILE] : ['--notes', releaseTitle];
    gh('release', 'create', tag, '--repo', REPO, '--target', 'main', '--title', releaseTitle, ...noteArgs, ...releaseAssets);
    log('release creada con sus assets');
  } else {
    gh('release', 'upload', tag, '--repo', REPO, '--clobber', ...releaseAssets);
    log('assets actualizados (--clobber)');
    if (NOTES_FILE) {
      gh('release', 'edit', tag, '--repo', REPO, '--notes-file', NOTES_FILE);
      log('notas actualizadas');
    }
  }

  // Marcar esta release como la mas reciente (no stable)
  {
    const rel = JSON.parse(gh('api', 'repos/' + REPO + '/releases/tags/' + tag));
    // gh api --input lee de un FICHERO (o '-'); JSON inline no vale en Windows.
    const tmp = require('os').tmpdir() + '/bchess-release-patch-' + process.pid + '.json';
    fs.writeFileSync(tmp, '{"prerelease": false, "make_latest": "true"}', 'utf8');
    try {
      gh('api', '-X', 'PATCH', 'repos/' + REPO + '/releases/' + rel.id, '--input', tmp);
    } finally {
      try { fs.unlinkSync(tmp); } catch (e) {}
    }
  }
  log('release marcada como latest');

  console.log('\n== 5. Borrado de releases y tags anteriores ==');
  // Solo sobrevive la release de la version actual (tag <version>-stable).
  const rels = JSON.parse(gh('api', 'repos/' + REPO + '/releases?per_page=100'));
  for (const r of rels) {
    if (r.tag_name === tag) continue;
    gh('api', '-X', 'DELETE', 'repos/' + REPO + '/releases/' + r.id);
    log('release borrada: ' + r.tag_name);
  }
  const oldTags = remoteTags().filter((t) => t !== tag);
  for (const t of oldTags) {
    try { deleteTag(t); } catch (e) { /* ya borrado */ }
  }
  log('tags borrados: ' + oldTags.length + ' (se conserva solo ' + tag + ')');
}

// -------------------------------------------------------------- 6. verificacion
console.log('\n== 6. Verificacion final ==');
const rels = JSON.parse(gh('api', 'repos/' + REPO + '/releases?per_page=100'));
const currentCount = rels.filter((r) => r.tag_name === tag).length;
log('releases en GitHub: ' + rels.length + ' -> ' + rels.map((r) => r.tag_name).join(', '));
if (currentCount !== 1) {
  fail('debe haber exactamente una release de version (' + tag + '); hay ' + currentCount);
}
const leftover = rels.filter((r) => r.tag_name !== tag);
if (leftover.length !== 0) {
  fail('sobran releases: ' + leftover.map((r) => r.tag_name).join(', '));
}
const tagList = remoteTags();
log('tags en GitHub: ' + tagList.length + ' -> ' + tagList.join(', '));
if (!tagList.includes(tag)) fail('falta el tag ' + tag);
const unexpectedTags = tagList.filter((t) => t !== tag);
if (unexpectedTags.length !== 0) {
  fail('tags anteriores sin borrar: ' + unexpectedTags.join(', '));
}

const latest = JSON.parse(gh('api', 'repos/' + REPO + '/releases/latest'));
log('releases/latest -> ' + latest.tag_name);
if (latest.tag_name !== tag) fail('releases/latest no apunta a ' + tag);
log('assets: ' + latest.assets.map((a) => a.name).join(', '));
for (const need of ['B-Chess-Desktop-' + version + '-Setup.exe', 'B-Chess-Desktop-Setup.exe',
  'B-Chess-Desktop-' + version + '-Setup.exe.blockmap', 'latest.yml']) {
  if (!latest.assets.some((a) => a.name === need)) fail('falta el asset ' + need + ' en la release');
}

console.log('\nPUBLICACION COMPLETA: ' + tag + ' es la unica version publicada.');
