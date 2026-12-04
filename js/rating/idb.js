/* BCHESS-IIFE-WRAPPED */
(function () {
// idb.js — Wrapper IndexedDB nativo sin dependencias externas
// Patrón: "indexeddb-promised" estilo pero sin añadir bundle.
// Usa window.indexedDB API directa ( Electron con contextIsolation: true ).

/** Nombres de bases de datos */
const DB_NAME = 'bchess-rating';
const DB_VERSION = 1;

/** Mapeo de object stores y sus clave primarias */
const STORES = {
    profiles: 'id',
    modalities: 'modeName',
    matches: 'id',
    ratingHistory: 'id'
};

/** Abre (o crea) la Base de Datos IndexedDB y devuelve la db ready.
 *  @param {function} onUpgradeNeeded - función que recibe (evento oldVersion, newVersion)
 *  @returns {Promise<object>} - db object con métodos: transaction, executeSql (no es SQL, es IDB)
 */
function openDB(onUpgradeNeeded) {
    return new Promise((resolve, reject) => {
        // Electron/Node no tiene indexedDB nativo en el mismo sentido que navegador.
        // Pero en Electron main podemos usar `indexed-cache` o `electron-store`.
        // Para este wrapper, asumimos que estamos en un entorno de renderer con indexedDB,
        // o usaremos un polyfill simple con LevelDB/MemDB si no está disponible.

        // Check if indexedDB is available
        if (typeof window === 'undefined' || !window.indexedDB) {
            // En Electron/Node: usaríamos electron-store o un wrapper simple.
            // Para este módulo, lanzaremos un error indicando que hay que proveer DB.
            reject(new Error('IndexedDB no disponible en este entorno'));
            return;
        }

        const request = window.indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (onUpgradeNeeded) {
                onUpgradeNeeded(event, event.oldVersion, event.newVersion);
            }
            // Crear object stores si no existen
            Object.entries(STORES).forEach(([storeName, keyPath]) => {
                if (!db.objectStoreNames.contains(storeName)) {
                    db.createObjectStore(storeName, { keyPath });
                }
            });
        };

        request.onsuccess = (event) => {
            resolve(event.target.result);
        };

        request.onerror = (event) => {
            reject('Error opening DB: ' + event.target.error);
        };
    });
}

/** Inserta uno o varios registros en un object store.
 *  @param {object} db - db object de openDB
 *  @param {string} storeName - nombre del store (profiles, modalities, matches, ratingHistory)
 *  @param {object|Array} record - un objeto o array de objetos a insertar
 *  @param {'replace'|'add'} action - 'replace' sobrescribe si existe, 'add' falla si existe
 */
function putRecord(db, storeName, record, action = 'replace') {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const isArray = Array.isArray(record);
        const records = isArray ? record : [record];

        records.forEach((rec, idx) => {
            const request = isActionReplace ? store.put(rec) : store.add(rec);
            request.onsuccess = () => {
                if (idx === records.length - 1) resolve(request.result);
            };
            request.onerror = (e) => reject(e);
        });

        tx.oncomplete = () => resolve(true);
        tx.onerror = (e) => reject(e);
    });
}

/** Obtiene todos los registros de un object store.
 *  @param {object} db - db object
 *  @param {string} storeName - nombre del store
 *  @returns {Promise<Array>} - array de registros
 */
function getAllRecords(db, storeName) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = (e) => reject(e);
        tx.onerror = (e) => reject(e);
    });
}

/** Obtiene un solo registro por clave.
 *  @param {object} db - db object
 *  @param {string} storeName - nombre del store
 *  @param {*} key - clave primaria
 *  @returns {Promise<object|null>}
 */
function getRecord(db, storeName, key) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const request = store.get(key);
        request.onsuccess = () => {
            const result = request.result;
            resolve(result === undefined ? null : result);
        };
        request.onerror = (e) => reject(e);
        tx.onerror = (e) => reject(e);
    });
}

/** Elimina un registro.
 *  @param {object} db - db object
 *  @param {string} storeName - nombre del store
 *  @param {*} key - clave primaria a eliminar
 */
function deleteRecord(db, storeName, key) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const request = store.delete(key);
        request.onsuccess = () => resolve(true);
        request.onerror = (e) => reject(e);
        tx.onerror = (e) => reject(e);
    });
}

/** Limpia entradas viejas (máximo N registros).
 *  @param {object} db - db object
 *  @param {string} storeName - nombre del store
 *  @param {number} keep - cuántos registros mantener (los más recientes por fecha)
 *  @param {string} dateField - nombre del campo de fecha (ej. 'dateMs', 'ratingDate')
 */
function cleanOldRecords(db, storeName, keep, dateField) {
    return new Promise((resolve, reject) => {
        getAllRecords(db, storeName).then(records => {
            // Ordenar por fecha descendente y mantener los 'keep' más recientes
            const sorted = records.sort((a, b) => (b[dateField] || 0) - (a[dateField] || 0));
            const toDelete = sorted.slice(keep);
            
            const deletePromises = toDelete.map(rec => deleteRecord(db, storeName, rec.id));
            
            Promise.all(deletePromises).then(() => resolve(true));
        }).catch(reject);
    });
}

/** Exporta todo el contenido de la DB a un objeto JSON.
 *  Útil para backups o depuración.
 *  @param {object} db - db object
 *  @returns {Promise<Object>} - objeto con arrays de cada store
 */
function exportDB(db) {
    return new Promise((resolve, reject) => {
        const promises = Object.entries(STORES).map(([storeName]) =>
            getAllRecords(db, storeName)
        );
        
        Promise.all(promises).then(results => {
            const exportObj = {};
            STORES.forEach((storeName, idx) => {
                exportObj[storeName] = results[idx];
            });
            resolve(exportObj);
        }).catch(reject);
    });
}

/** Importa datos en la DB, reemplazando contenido existente.
 *  @param {object} db - db object
 *  @param {Object} data - objeto con arrays de datos por store
 *  @param {'replace'|'append'} mode - 'replace' borra todo primero, 'append' agrega
 */
function importDB(db, data, mode = 'replace') {
    return new Promise((resolve, reject) => {
        if (mode === 'replace') {
            // Borrar todos los stores primero
            Object.keys(STORES).forEach(storeName => {
                deleteAllRecords(db, storeName).then(() => {
                    // Después de borrar, importar
                    importRecords(db, data, mode);
                }).catch(reject);
            });
        } else {
            importRecords(db, data, mode).then(resolve).catch(reject);
        }
    });
}

/** Helper: borrar todos los registros de un store. */
function deleteAllRecords(db, storeName) {
    return getAllRecords(db, storeName).then(records => {
        const deletePromises = records.map(rec => deleteRecord(db, storeName, rec.id));
        return Promise.all(deletePromises);
    });
}

/** Helper: importar registros a un store. */
function importRecords(db, data, mode) {
    return new Promise((resolve, reject) => {
        const storeName = Object.keys(STORES).find(k => data.hasOwnProperty(k));
        if (!storeName) return reject(new Error('Store no encontrado en datos importados'));

        const records = data[storeName];
        if (!Array.isArray(records)) return reject(new Error('Los datos deben ser un array'));

        if (mode === 'replace') {
            // Borrar existentes primero
            deleteAllRecords(db, storeName).then(() => {
                // Insertar nuevos
                const promises = records.map(rec => putRecord(db, storeName, rec));
                Promise.all(promises).then(resolve).catch(reject);
            }).catch(reject);
        } else {
            // Append: solo insertar (pueden existir IDs duplicados)
            const promises = records.map(rec => putRecord(db, storeName, rec, 'add').catch(
                // Si 'add' falla por duplicado, intentamos 'replace'
                () => putRecord(db, storeName, rec, 'replace')
            ));
            Promise.all(promises).then(resolve).catch(reject);
        }
    });
}

// Exports públicos (Node + navegador: en la web se expone como window.BCHESS_IDB)
const BCHESS_IDB_API = {
    openDB,
    putRecord,
    getAllRecords,
    getRecord,
    deleteRecord,
    cleanOldRecords,
    exportDB,
    importDB,
    deleteAllRecords,
    STORES,
    DB_NAME,
    DB_VERSION
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = BCHESS_IDB_API;
} else if (typeof window !== 'undefined') {
    window.BCHESS_IDB = BCHESS_IDB_API;
}

/** Inicialización rápida: abre la DB y ejecuta onUpgrade.
 *  Uso: const db = await initRatingDB(() => { ... });
 */
async function initRatingDB(onUpgradeNeeded) {
    const db = await openDB(onUpgradeNeeded);
    return db;
}

})();
