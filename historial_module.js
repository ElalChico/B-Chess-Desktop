// MÓDULO DE HISTORIAL FÍSICO USANDO %APPDATA%
// Formato: JSONL (apend-only) para máxima velocidad de escritura
// Estructura: Carpetas por fecha con vista en árbol
// Compatible con Electron y Node.js standalone
// MODO DE USO: Llamar a historial.inicializarHistorial() al iniciar la app

const fs = require('fs');
const path = require('path');

// Configuración
const configPath = './historial_config.json';
let config = null;

// Ruta base de historial (resuelta al inicio)
let historialRoot = '';
let appDataPath = '';

/**
 * Obtiene la ruta de %APPDATA% funcionando tanto en Electron como en Node.js
 */
function getAppDataPath() {
  try {
    // Intentar Electron
    const { remote } = require('electron');
    return remote.app.getPath('appData');
  } catch (e) {
    // Fallback: variable de entorno de Node
    return process.env.APPDATA || '';
  }
}

/**
 * Inicializa el historial - crea la carpeta en %appdata% si no existe
 * Debe llamarse UNA SOLA VEZ al iniciar la aplicación
 * @returns {boolean} true si exitoso
 */
function inicializarHistorial() {
  // Leer configuración
  if (!fs.existsSync(configPath)) {
    console.error(`No encontrado: ${configPath}`);
    return false;
  }
  
  config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
  
  // Obtener ruta real de %APPDATA%
  appDataPath = getAppDataPath();
  if (!appDataPath) {
    console.error('No se pudo determinar %APPDATA%');
    return false;
  }
  
  // Construir ruta completa
  historialRoot = config.historialRoot.replace('%APPDATA%', appDataPath);
  
  // Crear directorio raíz si no existe (recursive: true creates parent dirs too)
  if (!fs.existsSync(historialRoot)) {
    fs.mkdirSync(historialRoot, { recursive: true });
    console.log(`📁 Carpeta de historial creada: ${historialRoot}`);
  }
  
  return true;
}

/**
 * Verifica si el historial está inicializado, si no lo llama
 * @returns {boolean} true si está listo
 */
function asegurarInicializado() {
  if (historialRoot && fs.existsSync(historialRoot)) {
    return true;
  }
  return inicializarHistorial();
}

/**
 * Guarda un mensaje en el historial usando formato JSONL (apend-only)
 * Máximo rendimiento: nunca sobrescribe, solo agrega al final
 * @param {string} rol - 'usuario' o 'asistente'
 * @param {string} texto - El mensaje a guardar
 * @param {string} [proyecto] - Nombre opcional del proyecto
 * @returns {string} Ruta del archivo donde se guardó
 */
function guardarMensaje(rol, texto, proyecto = null) {
  // Asegurar que está inicializado
  if (!asegurarInicializado()) return null;
  
  // Determinar subcarpeta por fecha (YYYY-MM-DD)
  const ahora = new Date();
  const fechaStr = ahora.toISOString().split('T')[0]; // Formato YYYY-MM-DD
  const fechaFolder = path.join(historialRoot, fechaStr);
  
  // Crear subcarpeta de fecha si no existe
  if (!fs.existsSync(fechaFolder)) {
    fs.mkdirSync(fechaFolder, { recursive: true });
  }
  
  // Nombre de archivo con hora HHMMSS para ordenamiento cronológico
  // Extrahh, mm, ss delavoid colon issues in filenames
  const hh = String(ahora.getHours()).padStart(2, '0');
  const mm = String(ahora.getMinutes()).padStart(2, '0');
  const ss = String(ahora.getSeconds()).padStart(2, '0');
  const horaStr = hh + mm + ss; // Formato HHMMSS sin colons
  const filename = `sesion_${horaStr}.jsonl`;
  const filepath = path.join(fechaFolder, filename);
  
  // Crear entrada JSONL (un JSON por línea)
  const entry = {
    rol,
    texto: texto.trim(),
    timestamp: ahora.toISOString(),
    fecha: fechaStr,
    hora: ahora.toLocaleTimeString(),
    proyecto: proyecto || null
  };
  
  // Append-only: appendFileSync es muy rápido (sistema de archivos optimizado)
  // Nunca sobrescribe contenido existente, solo agrega al final
  fs.appendFileSync(filepath, JSON.stringify(entry) + '\n', 'utf-8');
  
  return filepath;
}

/**
 * Carga el índice para vista en árbol (solo metadatos, NO contenido completo)
 * Ligero y rápido: solo lee nombres de archivo y conteo de líneas
 * @returns {Object} Estructura { 'YYYY-MM-DD': [{nombre, lineas, ...}, ...], ... }
 */
function cargarIndiceArbol() {
  if (!asegurarInicializado()) return {};
  
  // Leer subcarpetas (fechas) - orden inverso para que las más recientes primero
  const fechas = fs.readdirSync(historialRoot)
    .filter(f => {
      try { return fs.lstatSync(path.join(historialRoot, f)).isDirectory(); } catch { return false; }
    })
    .sort()
    .reverse();
  
  const indice = {};
  
  for (const fecha of fechas) {
    const fechaPath = path.join(historialRoot, fecha);
    
    try {
      const archivos = fs.readdirSync(fechaPath)
        .filter(f => f.endsWith('.jsonl'))
        .sort()
        .reverse();
      
      // Solo metadatos: nombre y conteo de líneas (no leer todo el contenido)
      const metadatos = [];
      for (const archivo of archivos.slice(0, 30)) { // Máx 30 por fecha para rendimiento
        try {
          const stats = fs.statSync(path.join(fechaPath, archivo));
          // Contar líneas sin leer todo el contenido si no es necesario
          // Solo leer las primeras líneas para preview
          const contenido = fs.readFileSync(path.join(fechaPath, archivo), 'utf-8');
          const lineas = contenido.split('\n').filter(l => l.trim()).length;
          
          metadatos.push({
            nombre: archivo,
            lineas,
            tamano: stats.size,
            fechaModificacion: stats.mtime
          });
        } catch (e) {
          // Skip files que fallen
        }
      }
      
      indice[fecha] = metadatos;
    } catch (e) {
      indice[fecha] = [];
    }
  }
  
  return indice;
}

/**
 * Carga el contenido completo de una sesión específica
 * @param {string} fecha - Formato YYYY-MM-DD
 * @param {string} filename - Nombre de archivo (ej: "sesion_143000.jsonl")
 * @returns {Array} - Array de objetos {rol, texto, timestamp, ...}
 */
function cargarContenidoSesion(fecha, filename) {
  if (!asegurarInicializado()) return [];
  
  const filepath = path.join(historialRoot, fecha, filename);
  
  if (!fs.existsSync(filepath)) return [];
  
  const contenido = fs.readFileSync(filepath, 'utf-8');
  const lineas = contenido.split('\n').filter(l => l.trim());
  
  return lineas.map(l => {
    try {
      return JSON.parse(l);
    } catch (e) {
      return { raw: l, error: 'Invalid JSON' };
    }
  });
}

/**
 * Obtiene estadísticas rápidas del historial
 * @returns {Object} { totalSesiones, totalMensajes, fechas: [...] }
 */
function obtenerEstadisticas() {
  if (!asegurarInicializado()) {
    return { totalSesiones: 0, totalMensajes: 0, fechas: [] };
  }
  
  if (!fs.existsSync(historialRoot)) {
    return { totalSesiones: 0, totalMensajes: 0, fechas: [] };
  }
  
  let totalSesiones = 0;
  let totalMensajes = 0;
  const fechas = [];
  
  // Leer directorios de fechas
  const fechaDirs = fs.readdirSync(historialRoot)
    .filter(f => {
      try { return fs.lstatSync(path.join(historialRoot, f)).isDirectory(); } catch { return false; }
    });
  
  for (const fechaDir of fechaDirs) {
    const fecha = fechaDir;
    fechas.push(fecha);
    
    const archivoPath = path.join(historialRoot, fecha);
    try {
      const archivos = fs.readdirSync(archivoPath).filter(f => f.endsWith('.jsonl'));
      
      for (const archivo of archivos) {
        try {
          const contenido = fs.readFileSync(path.join(archivoPath, archivo), 'utf-8');
          const count = contenido.split('\n').filter(l => l.trim()).length;
          totalSesiones++;
          totalMensajes += count;
        } catch (e) {
          // Skip
        }
      }
    } catch (e) {
      // Skip
    }
  }
  
  // Ordenar fechas de más reciente a más antiguo
  fechas.sort((a, b) => b.localeCompare(a));
  
  return { totalSesiones, totalMensajes, fechas };
}

/**
 * Elimina historial antiguo (opcional)
 * @param {number} diasMantener - Eliminar sesiones más antiguas que este número de días
 */
function limpiarHistorialAntiguo(diasMantener = 30) {
  if (!asegurarInicializado()) return;
  
  if (!fs.existsSync(historialRoot)) return;
  
  const corte = Date.now() - (diasMantener * 24 * 60 * 60 * 1000);
  
  const fechaDirs = fs.readdirSync(historialRoot)
    .filter(f => {
      try { return fs.lstatSync(path.join(historialRoot, f)).isDirectory(); } catch { return false; }
    });
  
  for (const fechaDir of fechaDirs) {
    const fechaPath = path.join(historialRoot, fechaDir);
    try {
      const archivos = fs.readdirSync(fechaPath).filter(f => f.endsWith('.jsonl'));
      
      for (const archivo of archivos) {
        try {
          const stats = fs.statSync(path.join(fechaPath, archivo));
          if (stats.mtime < corte) {
            fs.unlinkSync(path.join(fechaPath, archivo));
            console.log(`🗑️ Eliminado antiguo: ${fechaDir}/${archivo}`);
          }
        } catch (e) {
          // Skip
        }
      }
    } catch (e) {
      // Skip
    }
  }
}

// Alias para compatibilidad
const mod = {
  inicializarHistorial,
  guardarMensaje,
  cargarIndiceArbol,
  cargarContenidoSesion,
  obtenerEstadisticas,
  limpiarHistorialAntiguo,
  getAppDataPath: getAppDataPath,
  asegurarInicializado
};

module.exports = mod;

// También exportar individual para conveniencia
module.exports.inicializarHistorial = inicializarHistorial;
module.exports.guardarMensaje = guardarMensaje;
module.exports.cargarIndiceArbol = cargarIndiceArbol;
module.exports.cargarContenidoSesion = cargarContenidoSesion;
module.exports.obtenerEstadisticas = obtenerEstadisticas;
module.exports.limpiarHistorialAntiguo = limpiarHistorialAntiguo;
module.exports.getAppDataPath = getAppDataPath;