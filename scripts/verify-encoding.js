/*
 * scripts/verify-encoding.js
 *
 * Verificador de encoding del repositorio B-Chess Desktop.
 *
 * Motivo: en este proyecto una conversion UTF-8 -> Windows-1252 -> UTF-8 mal
 * aplicada destruyo el texto (acentos, "…", "→", "·", emojis) de forma
 * IRREVERSIBLE. Los caracteres perdidos se convierten en U+FFFD o en "?"
 * literales, y ninguna conversion posterior los recupera.
 *
 * Este script DEBE ejecutarse ANTES de cada commit / build / release.
 * Sale con codigo 1 si encuentra cualquier archivo roto.
 *
 * Uso:
 *   node scripts/verify-encoding.js            # verifica el repo actual
 *   node scripts/verify-encoding.js <ruta> ... # verifica rutas concretas
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TARGETS = process.argv.slice(2).map((p) => path.resolve(p));
if (!TARGETS.length) TARGETS.push(ROOT);

const TEXT_EXT = /\.(html|js|css|json|md|txt|yml|yaml|xml|svg|mjs|cjs|sh|bat|ps1|ini|cfg|conf)$/i;
const SKIP_DIRS = new Set([
  'node_modules', 'INSTALADOR', 'dist', '.git',
  'RESTORE_POINT_2026-12-03_settings-redesign'
]);

const strict = new TextDecoder('utf-8', { fatal: true });

// Signo de interrogacion construido en runtime: evita que este archivo se
// auto-deteccione a si mismo como corrupto.
const QMARK = String.fromCharCode(63);

// Patrones de mojibake sobre TEXTO decodificado (no bytes):
// un "·" legitimo es C2 B7 en UTF-8 y NO debe marcarse.
const MOJIBAKE = [
  [/\u00C3[\u0080-\u00BF]/g, 'mojibake "Ã"'],
  [/\u00C2[\u0080-\u00BF]/g, 'mojibake "Â"'],
  [/\u00E2[\u0080-\u00BF]{2}/g, 'mojibake "â€" (CP1252)'],
  [/\u00C5[\u0080-\u00BF]/g, 'mojibake "Å"'],
  [/\u00E3[\u0080-\u00BF]/g, 'mojibake "ã"'],
];

// Documentacion que cita a proposito los patrones rotos (p. ej. AGENTS.md)
// puede declarar esta excepcion. Aun se le exige UTF-8 valido y 0 U+FFFD.
const ALLOW_MARKER = 'encoding-allow-mojibake-examples';

let scanned = 0;
const failures = [];

for (const target of TARGETS) {
  const stack = [target];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) stack.push(p);
        continue;
      }
      if (!TEXT_EXT.test(e.name)) continue;
      const buf = fs.readFileSync(p);
      if (!buf.length) continue;
      if (buf.subarray(0, 4096).includes(0)) continue; // binario

      scanned++;
      const problems = [];
      let text;
      try {
        text = strict.decode(buf);
      } catch (err) {
        problems.push('UTF-8 invalido (bytes Latin-1 crudos)');
        text = buf.toString('utf8');
      }
      // U+FFFD siempre es un error: el caracter esta perdido.
      const fffd = (text.match(/\uFFFD/g) || []).length;
      if (fffd) problems.push(`${fffd} x U+FFFD (caracter perdido)`);

      if (!text.slice(0, 4000).includes(ALLOW_MARKER)) {
        for (const [re, label] of MOJIBAKE) {
          const m = text.match(re);
          if (m) problems.push(`${m.length} x ${label}`);
        }
        // El patron se construye en runtime para que este propio archivo no
        // se auto-detecte como corrupto. Cada "?" debe ir escapado por separado.
        const tripleQ = new RegExp(('\\' + QMARK).repeat(3), 'g');
        const q3 = (text.match(tripleQ) || []).length;
        if (q3) problems.push(`${q3} x "${QMARK.repeat(3)}"`);
        // "?" entre letras = caracter perdido (no es un operador ternario)
        const qInWord = (text.match(/[A-Za-z\u00C0-\u024F]\?\?+[A-Za-z\u00C0-\u024F]/g) || []).length;
        if (qInWord) problems.push(`${qInWord} x "?" dentro de palabra`);
      }

      if (problems.length) {
        failures.push({ file: path.relative(ROOT, p).replace(/\\/g, '/'), problems });
      }
    }
  }
}

if (failures.length) {
  console.error('FALLO DE ENCODING: ' + failures.length + ' archivo(s) roto(s)\n');
  for (const f of failures) {
    console.error(`  ${f.file}`);
    for (const p of f.problems) console.error(`      - ${p}`);
  }
  console.error('\nNo publiques ni construyas hasta corregir esto.');
  process.exit(1);
}

console.log(`Encoding OK: ${scanned} archivo(s) de texto sin mojibake, sin U+FFFD y UTF-8 valido.`);
process.exit(0);
