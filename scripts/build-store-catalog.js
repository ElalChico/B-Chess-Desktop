/*
 * Genera js/skills-library.js (catálogo de la Tienda) desde las carpetas
 * fuente: skins/<id>/skin.json y extensions/<id>/extension.json.
 *
 * Cada skin/extensión nueva va en SU carpeta aparte con su manifiesto
 * (el mismo .bmod.json instalable a mano desde Ajustes > Módulos).
 * Tras crear/editar una carpeta, ejecutar:
 *   node scripts/build-store-catalog.js
 * y commitear tanto la carpeta como el catálogo generado.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SOURCES = [
  { dir: path.join(ROOT, 'skins'), file: 'skin.json' },
  { dir: path.join(ROOT, 'extensions'), file: 'extension.json' }
];
const OUT = path.join(ROOT, 'js', 'skills-library.js');

// Skins retirados del catálogo oficial. Se publican en el catálogo remoto
// ("removed") para que la app los ignore aunque venga un catálogo cacheado
// en localStorage con ellos dentro, y se purgan si estaban instalados.
const RETIRED = [
  'alto-contraste',      // bordes/contraste: efecto casi invisible, no aportaba nada
  'letra-grande',        // +6% de fuente: indistinguible, no servía para nada
  'tablero-tranquilo'    // filtro saturate(0.88) sobre el tablero: apenas se notaba
];

function readCatalogDir(baseDir, fileName, errors) {
  const items = [];
  if (!fs.existsSync(baseDir)) return items;
  const entries = fs.readdirSync(baseDir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const manifestPath = path.join(baseDir, entry.name, fileName);
    if (!fs.existsSync(manifestPath)) {
      errors.push(entry.name + ': falta ' + fileName + ' en su carpeta');
      continue;
    }
    let data;
    try {
      data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (e) {
      errors.push(entry.name + ': JSON inválido (' + e.message + ')');
      continue;
    }
    if (data.format !== 1) errors.push(entry.name + ': format debe ser 1');
    if (data.id !== entry.name) errors.push(entry.name + ': el id («' + data.id + '») debe coincidir con el nombre de la carpeta');
    if (!/^[a-z0-9][a-z0-9-]{2,40}$/.test(String(data.id || ''))) errors.push(entry.name + ': id inválido');
    if (!data.name) errors.push(entry.name + ': falta name');
    if (!data.version) errors.push(entry.name + ': falta version');
    if (typeof data.css !== 'string' && typeof data.js !== 'string') {
      errors.push(entry.name + ': falta css o js');
    }
    // Cada skin/extensión debe traer captura de cómo queda aplicado
    // (campo "preview" -> foto real en el repo, ruta relativa a la raíz).
    if (!data.preview) {
      errors.push(entry.name + ': falta "preview" (captura de cómo queda aplicado el skin)');
    } else if (!fs.existsSync(path.join(ROOT, data.preview))) {
      errors.push(entry.name + ': el archivo de preview no existe: ' + data.preview);
    }
    items.push(data);
  }
  return items;
}

function main() {
  const errors = [];
  const items = [];
  for (const src of SOURCES) {
    for (const item of readCatalogDir(src.dir, src.file, errors)) items.push(item);
  }
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.id)) errors.push('id duplicado: ' + item.id);
    seen.add(item.id);
  }
  if (errors.length) {
    console.error('Catálogo Tienda: errores en las carpetas fuente:');
    errors.forEach((e) => console.error('  - ' + e));
    process.exit(1);
  }
  const header = [
    '/*',
    ' * Catálogo de la Tienda B-Chess — GENERADO, no editar a mano.',
    ' * Fuente: skins/<id>/skin.json y extensions/<id>/extension.json',
    ' * Regenerar con: node scripts/build-store-catalog.js',
    ' */'
  ].join('\n');
  const body = header + '\nwindow.BCHESS_SKILLS_LIBRARY = ' + JSON.stringify(items, null, 2) + ';\n';
  fs.writeFileSync(OUT, body, 'utf8');
  console.log('Catálogo Tienda regenerado: ' + items.length + ' ítem(s) -> js/skills-library.js');
  // Catálogo publicable (GitHub Pages): la app lo consulta al abrir la Tienda
  // y así un skin nuevo se despliega SIN publicar una app nueva (solo sube
  // el skin cambiado). Si un skin exige funciones nuevas de la app, su
  // minApp lo dirá y entonces sí hará falta release de la app.
  const remote = {
    app: 'B-Chess Desktop',
    format: 1,
    generatedAt: new Date().toISOString(),
    catalogVersion: items.map((i) => i.id + '@' + i.version).join(','),
    removed: RETIRED,
    items
  };
  fs.writeFileSync(path.join(ROOT, 'skins-catalog.json'), JSON.stringify(remote, null, 2) + '\n', 'utf8');
  console.log('Catálogo remoto regenerado -> skins-catalog.json');
  items.forEach((i) => console.log('  - ' + i.id + ' (' + (i.type || 'feature') + ')'));
  if (RETIRED.length) console.log('  (retirados: ' + RETIRED.join(', ') + ')');
}

main();
