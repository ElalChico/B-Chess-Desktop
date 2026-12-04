/* BCHESS-IIFE-WRAPPED */
(function () {
// rating-store.js — CRUD sobre IndexedDB bchess-rating
// Compatible con Node (require) y con el navegador (window), sin romper la consola.

// En Node se usa require(); en la web los módulos se cargan como <script> y se
// expone cada pieza en window (BCHESS_IDB / BCHESS_ELO_ENGINE).
const isNodeEnv = (typeof module !== 'undefined' && module.exports);
const idb = isNodeEnv ? require('./idb') : (typeof window !== 'undefined' ? window.BCHESS_IDB : null);
const eloEngine = isNodeEnv ? require('./elo-engine') : (typeof window !== 'undefined' ? window.BCHESS_ELO_ENGINE : null);
const STORES = idb && idb.STORES ? idb.STORES : { profiles: 'id', modalities: 'modeName', matches: 'id', ratingHistory: 'id' };

/** Inicializa la DB y retorna el objeto db listo para usar. */
async function initRatingDB() {
    const onUpgrade = (event, oldVersion, newVersion) => {
        // Los stores se crean en idb.js openDB onUpgradeNeeded
        // Aquí podríamos setup inicial de datos si es necesario
    };
    return await idb.initRatingDB(onUpgrade);
}

/** Guarda un perfil en la DB. */
async function saveProfile(db, profile) {
    await idb.putRecord(db, STORES.profiles, profile, 'replace');
}

/** Obtiene el perfil actual. */
async function getProfile(db) {
    return await idb.getRecord(db, STORES.profiles, null); // get first/only
}

/** Actualiza campos del perfil. */
async function updateProfile(db, id, updates) {
    // idb.putRecord con campos parciales requiere reconstruir el objeto
    // Simplificado: obtener perfil, fusionar, guardar
    const current = await getProfile(db);
    if (!current) return false;
    const merged = { ...current, ...updates, updatedAt: Date.now() };
    await idb.putRecord(db, STORES.profiles, merged, 'replace');
    return true;
}

/** Guarda una partida. */
async function saveMatch(db, match) {
    await idb.putRecord(db, STORES.matches, match, 'replace');
}

/** Obtiene todas las partidas. */
async function getAllMatches(db) {
    return await idb.getAllRecords(db, STORES.matches);
}

/** Obtiene últimas N partidas. */
async function getLastMatches(db, limit = 100) {
    const all = await getAllRecords(db, STORES.matches);
    return all.sort((a, b) => (b.dateMs || 0) - (a.dateMs || 0)).slice(0, limit);
}

/** Guarda entrada de historial de rating. */
async function saveRatingHistory(db, historyEntry) {
    await idb.putRecord(db, STORES.ratingHistory, historyEntry, 'replace');
}

/** Obtiene historial de rating. */
async function getRatingHistory(db, mode) {
    if (mode) {
        // Filtrar por modo - implementación simplificada: obtener todos y filtrar en JS
        const all = await getRatingHistory(db); // need a getAll for ratingHistory
        return all.filter(r => r.mode === mode);
    }
    return await idb.getAllRecords(db, STORES.ratingHistory);
}

/** Limpia historial viejo (máx. 500 entradas). */
async function cleanOldHistory(db, keep = 500) {
    await idb.cleanOldRecords(db, STORES.ratingHistory, keep, 'ratingDate');
}

/** Recalcula rating después de una partida.
 *  @param {Object} db - db object
 *  @param {Object} record - datos de la partida guardada
 *  @param {Object} prevProfile - perfil antes de la partida
 *  @returns {Object} - { newProfile, historyEntry, combined }
 */
async function recalculateAfterMatch(db, record, prevProfile) {
    // 1. Determinar oponente rating
    let opponentRating = 1500;
    let opponentSigma = 200;
    let isBot = record.isBot;
    
    if (isBot && record.engineStrengthPercent !== undefined) {
        // Usar función del motor Android equivalente
        // aquí llamaríamos al engine correspondiente
        opponentRating = eloEngine.aiRatingForStrength(record.engineStrengthPercent);
    }
    
    // 2. Calcular nuevo rating via Glicko-2
    // Simplificado: usamos updateGlicko2 con mu/phi convertidos
    const currentMu = (prevProfile.currentElo - 1500) / 173.7178;
    const currentPhi = prevProfile.currentSigma / 173.7178; // approximación
    
    const score = record.result === '1-0' ? 1 : record.result === '0-1' ? 0 : 0.5;
    
    const glickoResult = eloEngine.updateGlicko2(
        currentMu, currentPhi,
        opponentRating / 173.7178, 200 / 173.7178, // oponent mu/phi
        score
    );
    
    // 3. Nuevo perfil
    const newElo = glickoResult.rating; // ya truncado al techo por engine
    const newSigma = glickoResult.rd; // usar rd como sigma aproximado
    
    // Determinar status
    const status = eloEngine.levelFromSigma(newSigma);
    
    const newProfile = {
        ...prevProfile,
        currentElo: newElo,
        currentSigma: newSigma,
        status: status,
        calibrationGames: (prevProfile.calibrationGames || 0) + 1,
        updatedAt: Date.now()
    };
    
    // 4. Guardar perfil nuevo
    await saveProfile(db, newProfile);
    
    // 5. Guardar en historial
    const historyEntry = {
        id: 'hist_' + Date.now(),
        profileId: prevProfile.id || 'current',
        ratingDate: Date.now(),
        eloBefore: prevProfile.currentElo,
        sigmaBefore: prevProfile.currentSigma,
        eloAfter: newElo,
        sigmaAfter: newSigma,
        mode: record.mode || 'clasico',
        location: isBot ? 'bot' : 'online',
        gameResult: record.result,
        isBot: isBot
    };
    await saveRatingHistory(db, historyEntry);
    
    // 6. Retornar resultado
    return {
        newProfile,
        historyEntry,
        combined: {
            rating: newElo,
            sigma: newSigma,
            status: status
        }
    };
}

/** Exporta toda la DB a JSON (backup). */
async function exportDB(db) {
    return await idb.exportDB(db);
}

/** Importa datos a la DB. */
async function importDB(db, data, mode = 'replace') {
    await idb.importDB(db, data, mode);
}

// === API pública ===
const BCHESS_RATING_STORE_API = {
    initRatingDB,
    saveProfile,
    getProfile,
    updateProfile,
    saveMatch,
    getAllMatches,
    getLastMatches,
    saveRatingHistory,
    getRatingHistory,
    cleanOldHistory,
    recalculateAfterMatch,
    exportDB,
    importDB
};

if (isNodeEnv) {
    module.exports = BCHESS_RATING_STORE_API;
} else if (typeof window !== 'undefined') {
    window.BCHESS_RATING_STORE = BCHESS_RATING_STORE_API;
}

})();
