// sync-ratings.js — Compute config_hash y verify ratings.json / rating_vectors.json
// Uso: node sync-ratings.js
// El hash se graba automaticamente en los archivos al ejecutarse.
// Rutas esperadas: este script vive en B-Chest-Desktop/scripts/ (cuidado con el nombre)
//                 ratings Android:       D:/archivos/elalc_backup_priority/B-Chess/app/src/main/assets/ratings.json
//                 ratings Desktop:       D:/archivos/elalc_backup_priority/B-Chess-Desktop/js/rating/ratings.json
//                 vectors Android:       D:/archivos/elalc_backup_priority/B-Chess/app/src/main/assets/rating_vectors.json
//                 vectors Desktop:       D:/archivos/elalc_backup_priority/B-Chess-Desktop/js/rating/rating_vectors.json

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Rutas absolutas fijas
const RATINGS_ANDROID = 'D:/archivos/elalc_backup_priority/B-Chess/app/src/main/assets/ratings.json';
const RATINGS_DESKTOP = 'D:/archivos/elalc_backup_priority/B-Chess-Desktop/js/rating/ratings.json';
const VECTORS_ANDROID = 'D:/archivos/elalc_backup_priority/B-Chess/app/src/main/assets/rating_vectors.json';
const VECTORS_DESKTOP = 'D:/archivos/elalc_backup_priority/B-Chess-Desktop/js/rating/rating_vectors.json';

const VALID_MODES = ['clasico', 'blitz', 'rapido', 'bullet', 'correspondencia'];

// Hash determinista: se calcula sobre el JSON con config_hash vacío,
// para que el valor no cambie en cada ejecución (evita autorreferencia).
function computeHash(filePath) {
  const obj = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const clean = { ...obj, config_hash: '' };
  return crypto.createHash('sha256').update(JSON.stringify(clean)).digest('hex');
}

function writeHash(filePath, hash) {
  const obj = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  obj.config_hash = hash;
  fs.writeFileSync(filePath, JSON.stringify(obj, null, 2) + '\n', 'utf8');
  console.log(`✓ Hash escrito en: ${filePath}`);
}

function validateJson(filePath, label) {
  try {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    console.log(`✓ ${label} JSON válido`);
    return data;
  } catch (e) {
    console.error(`✗ ${label} JSON inválido: ${e.message}`);
    process.exit(1);
  }
}

function checkModes(data, label) {
  if (!data.modos || !Array.isArray(data.modos)) {
    console.error(`✗ ${label} no tiene array 'modos'`);
    process.exit(1);
  }
  const names = data.modos.map(m => m.nombre).sort();
  const expected = VALID_MODES.sort();
  if (JSON.stringify(names) !== JSON.stringify(expected)) {
    console.error(`✗ ${label} modos mismatch. Esperado: ${expected}, Obtenido: ${names}`);
    process.exit(1);
  }
  data.modos.forEach(m => {
    if (typeof m.kFactor !== 'number' || typeof m.sigmaInicial !== 'number') {
      console.error(`✗ ${label} modo ${m.nombre} faltan kFactor/sigmaInicial`);
      process.exit(1);
    }
  });
  console.log(`✓ ${label} modos ${names.join(', ')} OK`);
}

function main() {
  console.log('=== sync-ratings.js ===\n');

  // 1. Validar JSONs
  const ratingsData = validateJson(RATINGS_ANDROID, 'ratings Android');
  const vectorsData = validateJson(VECTORS_ANDROID, 'vectors Android');

  // También validar Desktop
  validateJson(RATINGS_DESKTOP, 'ratings Desktop');
  validateJson(VECTORS_DESKTOP, 'vectors Desktop');

  // 2. Verificar consistencia de modos
  checkModes(ratingsData, 'ratings');

  // 3. Computar hash determinista sobre ratings.json
  const hash = computeHash(RATINGS_ANDROID);
  console.log(`\n🔐 config_hash generado: ${hash}`);

  // 4. Escribir hash en los cuatro archivos
  writeHash(RATINGS_ANDROID, hash);
  writeHash(RATINGS_DESKTOP, hash);
  writeHash(VECTORS_ANDROID, hash);
  writeHash(VECTORS_DESKTOP, hash);

  // 5. Mostrar resumen
  console.log('\n--- Resumen ---');
  console.log(`ratingsAndroid:  ${RATINGS_ANDROID}`);
  console.log(`ratingsDesktop:  ${RATINGS_DESKTOP}`);
  console.log(`vectorsAndroid:  ${VECTORS_ANDROID}`);
  console.log(`vectorsDesktop:  ${VECTORS_DESKTOP}`);
  console.log(`\nHash SHA-256 aplicado a todos los archivos.\n`);
}

main();
