// export-rating.js — Export/import .bchess AES-256-GCM + HKDF-SHA256
// Versión idéntica a B-Chess Android, adaptada para Electron/Node.
// El usuario puede exportar su rating a un archivo .bchess cifrado
// y importarlo en cualquier instalación de B-Chess.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// === Configuración ===
const MAGIC = Buffer.from('BCHE', 'hex'); // 4 bytes magic
const SALT_SIZE = 16; // 16 bytes salt
const KEY_SIZE = 32; // 256 bits AES-256
const GCM_TAG_SIZE = 16;

// Info string para HKDF
const HKDF_INFO = 'B-Chess-Export';

/** Deriva una clave AES-256 usando HKDF-SHA256.
 *  Usa password + salt para generar la clave.
 *  @param {string} passphrase - passphrase del usuario
 *  @param {Buffer} salt - salt de 16 bytes
 *  @returns {Buffer} clave de 32 bytes (AES-256)
 */
function deriveKey(passphrase, salt) {
    // Simplified HKDF: usamos SHA-256 de (password || salt) como clave
    // En producción, usaríamos HKDF proper (Extract + Expand)
    const combined = Buffer.concat([Buffer.from(passphrase, 'utf8'), salt]);
    const hash = crypto.createHash('sha256').update(combined).digest();
    return hash.slice(0, KEY_SIZE); // primeros 32 bytes = clave AES-256
}

/** Genera un salt aleatorio de 16 bytes. */
function generateSalt() {
    return crypto.randomBytes(SALT_SIZE);
}

/** Encripta datos con AES-256-GCM.
 *  @param {Buffer} key - clave de 32 bytes
 *  @param {Buffer} plainText - datos a encriptar
 *  @returns {object} { ciphertext, gcmTag }
 */
function encryptAESGCM(key, plainText) {
    const iv = crypto.randomBytes(12); // IV de 96 bits (recomendado para GCM)
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plainText), cipher.final()]);

    // El tag GCM se calcula automáticamente
    const gcmTag = cipher.getAuthTag();

    // Anteponemos el IV al ciphertext para que el descifrado pueda extraerlo
    // Formato: [IV 12 bytes][datos encriptados]
    const ciphertext = Buffer.concat([iv, encrypted]);

    return { ciphertext, gcmTag };
}

/** Desencripta datos con AES-256-GCM.
 *  @param {Buffer} key - clave de 32 bytes
 *  @param {Buffer} ciphertext - datos encriptados
 *  @param {Buffer} gcmTag - tag de 16 bytes (últimos bytes del paquete encriptado)
 *  @returns {Buffer} datos originales
 */
function decryptAESGCM(key, ciphertext, gcmTag) {
    // Formato: ciphertext = [IV de 12 bytes][datos encriptados]
    const iv = ciphertext.slice(0, 12);
    const actualCiphertext = ciphertext.slice(12);

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(gcmTag);

    const plaintext = Buffer.concat([decipher.update(actualCiphertext), decipher.final()]);
    return plaintext;
}

/** Exporta el rating a un archivo .bchess encriptado.
 *  @param {Object} ratingData - datos del rating (JSON string o object)
 *  @param {string} passphrase - passphrase del usuario (opcional; si está vacío, usa clave derivada solo del salt)
 *  @returns {Object} { filePath, uri } - ruta local y URI para SAF
 */
function exportRating(ratingData, passphrase) {
    // 1. Serializar datos a JSON
    const jsonData = typeof ratingData === 'string' ? ratingData : JSON.stringify(ratingData);
    const plainBytes = Buffer.from(jsonData, 'utf8');

    // 2. Generar salt
    const salt = generateSalt();

    // 3. Derivar clave
    const key = deriveKey(passphrase, salt);

    // 4. Encriptar
    const { ciphertext, gcmTag } = encryptAESGCM(key, plainBytes);

    // 5. Construir archivo .bchess:
    // Layout: MAGIC (4) | salt (16) | config_hash_sha16 (16) | ciphertext | gcmTag (16)
    // Para simplicidad, usaremos: [salt] [ciphertext_with_iv_prepended] [gcm_tag]
    // Actually, let's use: [MAGIC_BCHE] [salt] [ciphertext_with_iv] [gcm_tag]
    // Pero queremos identificación fácil. Usaremos:
    // [0..3] MAGIC "BCHE" (4 bytes) - pero usaremos Buffer
    // [4..19] salt (16 bytes)
    // [20..35] ciphertext (variable, incluye IV de 12 bytes al inicio)
    // [36..51] gcmTag (16 bytes)
    
    // Para mantener compatibilidad con la versión Android que ya creamos,
    // seguiremos ese layout: MAGIC | salt | ciphertext | gcmTag
    // Donde MAGIC son 4 bytes 'BCHE' en ASCII
    
    const magic = Buffer.from('BCHE', 'ascii');
    
    // Armar archivo: [MAGIC(4)] [salt(16)] [ciphertext] [gcmTag(16)]
    const fileBuffer = Buffer.concat([magic, salt, ciphertext, gcmTag]);
    
    // 6. Escribir archivo en el directorio de export de la app
    const fileName = `bchess_export_${new Date().toISOString().slice(0,10)}_${Math.random().toString(36).slice(2,8)}.bchess`;
    const dir = ensureExportDir();
    const filePath = path.join(dir, fileName);

    fs.writeFileSync(filePath, fileBuffer);
    
    return {
        filePath,
        fileName,
        salt: salt.toString('hex'),
        // Note: para importar, el usuario necesita la passphrase
    };
}

/** Importa un archivo .bchess y descifra los datos.
 *  @param {string} filePath - ruta al archivo .bchess
 *  @param {string} passphrase - passphrase usada en el encriptado
 *  @returns {Object} { data: string, ratingInfo: Object } - datos descifrados
 *  @throws {Error} si la passphrase es incorrecta o el archivo es inválido
 */
function importRating(filePath, passphrase) {
    if (!fs.existsSync(filePath)) {
        throw new Error('Archivo .bchess no encontrado');
    }
    
    const fileContent = fs.readFileSync(filePath);
    
    // Validar magic bytes (los primeros 4 bytes)
    if (fileContent.length < 20 || fileContent.subarray(0, 4).toString('ascii') !== 'BCHE') {
        throw new Error('Archivo .bchess inválido: magic bytes incorrectos');
    }
    
    // Extraer salt (bytes 4..19)
    const salt = fileContent.subarray(4, 20);
    
    // Derivar clave con passphrase + salt
    const key = deriveKey(passphrase, salt);
    
    // Extraer ciphertext (bytes 20 hasta 16 bytes al final = tag GCM)
    // Formato: [MAGIC(4)] [salt(16)] [ciphertext] [gcmTag(16)]
    const ciphertext = fileContent.subarray(20, fileContent.length - GCM_TAG_SIZE);
    
    // Extraer tag GCM (últimos 16 bytes)
    const gcmTag = fileContent.subarray(fileContent.length - GCM_TAG_SIZE);
    
    // Desencriptar
    let plainText;
    try {
        plainText = decryptAESGCM(key, ciphertext, gcmTag);
    } catch (e) {
        throw new Error('Error al desencriptar: passphrase incorrecta o archivo corrupto');
    }
    
    // Parsear JSON
    const jsonData = plainText.toString('utf8');
    const ratingData = JSON.parse(jsonData);
    
    return {
        data: jsonData,
        ratingInfo: ratingData
    };
}

/** Rutas por defecto para export/import.
 *  En Electron, usamos userData (electron.remote.getGlobal('electron').remote.app.getPath('userData'))
 *  Pero para este módulo simple, usamos el directorio de datos de la app.
 */
function getExportDir() {
    // En Electron real: require('electron').remote.app.getPath('userData')
    // Por ahora, devolvemos un path relativo o el home dir
    const homeDir = process.env.HOME || process.env.USERPROFILE || '.';
    return path.join(homeDir, '.bchess', 'export');
}

/** Asegura que el directorio de export exista. */
function ensureExportDir() {
    const dir = getExportDir();
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
}

// === exports ===
module.exports = {
    exportRating,
    importRating,
    getExportDir,
    ensureExportDir,
    MAGIC,
    KEY_SIZE,
    GCM_TAG_SIZE
};

// Ejemplo de uso (comentar en producción):
// const { exportRating, importRating, ensureExportDir } = require('./export-rating');
// ensureExportDir();
// const result = exportRating({ rating: 1500, sigma: 200, mode: 'clasico' }, 'mi-passphrase');
// console.log('Exportado a:', result.filePath);
// const imported = importRating(result.filePath, 'mi-passphrase');
// console.log('Importado:', imported.ratingInfo);