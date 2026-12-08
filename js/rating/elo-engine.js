/* BCHESS-IIFE-WRAPPED */
(function () {
// elo-engine.js — Motor ELO idéntico al Kotlin (RatingEngine.compute)
// Usa los mismos valores de ratings.json y rating_vectors.json.
// Implementa Glicko-2 lite con los mismos parámetros que Android.

const VERSION = 1;

// Cargar configuración desde ratings.json (mismo archivo que Android)
// En Electron, usaríamos require del archivo JSON.
// Para este módulo, esperamos que globalThis.ratingConfig exista o lo pasemos por parámetro.

/** Configuración cargada desde ratings.json (mismos valores que Android) */
let ratingConfig = {
    sigmaComun: 200,
    sigmaModo: 200,
    techoMaximo: 3500,
    calibrationDelta: 8,
    floorsPorModo: {
        clasico: 800,
        blitz: 400,
        rapido: 600,
        bullet: 200,
        correspondencia: 1000
    },
    kFactor: 40,
    ensembleMethod: '1_over_sigma_squared'
};

/** Cargar configuración externa (desde ratings.json o parámetros). */
function loadConfig(config) {
    if (config && typeof config === 'object') {
        ratingConfig = { ...ratingConfig, ...config };
    }
    // También podríamos cargar desde un archivo JSON si estamos en Electron:
    // const { readFileSync } = require('fs');
    // const cfg = JSON.parse(readFileSync('ratings.json', 'utf8'));
    // ratingConfig = cfg;
}

/** Q-Factor de Glicko (ln(10)/400) */
const Q = Math.log(10) / 400;
/** PI² */
const PI2 = Math.PI * Math.PI;
/** g(phi) = 1 / sqrt(1 + 3φ²π²/400) — ya simplificado */
const PI = Math.PI;

/** Rating a mu: mu = (rating - 1500) / 173.7178 */
function ratingToMu(rating) {
    return (rating - 1500) / 173.7178;
}
/** Mu a rating: rating = mu * 173.7178 + 1500 */
function muToRating(mu) {
    return 173.7178 * mu + 1500;
}
/** RD a phi: phi = rd / 173.7178 */
function rdToPhi(rd) {
    return rd / 173.7178;
}
/** Phi a RD: rd = phi * 173.7178 */
function phiToRd(phi) {
    return phi * 173.7178;
}

/** g(phi) = 1 / sqrt(1 + 3φ²π²/400) */
function g(phi) {
    return 1 / Math.sqrt(1 + 3 * phi * phi * PI2 / 400);
}

/** Expectativa de ganar: E = 1 / (1 + 10^(-g(φJ) * (μ - μJ) / 400)) */
function expectedScore(mu, muJ, phiJ) {
    const gPhiJ = g(phiJ);
    const exponent = -gPhiJ * (mu - muJ);
    return 1 / (1 + Math.pow(10, exponent / 400));
}

/** Actualiza rating después de una partida.
 *  @param {number} mu - rating actual (mu, no ELO directo)
 *  @param {number} phi - desviación phi actual
 *  @param {number} muOpp - mu del oponente
 *  @param {number} phiOpp - phi del oponente
 *  @param {number} score - 1 gana, 0.5 tablas, 0 pierde
 *  @returns {object} { muNew, phiNew, volNew, ratingNew }
 */
function updateGlicko2(mu, phi, muOpp, phiOpp, score) {
    const gPhiOpp = g(phiOpp);
    const e = expectedScore(mu, muOpp, phiOpp);
    
    // V = volatilidad actualizada (simplificada: usamos la fórmula v del plan)
    // v = 1 / (gΦJ² * e * (1-e))
    const v = 1 / (gPhiOpp * gPhiOpp * e * (1 - e));
    
    // delta = v * gΦJ * (score - e)
    const delta = v * gPhiOpp * (score - e);
    
    // Nueva volatilidad usando Newton-Raphson (aproximación simplificada)
    // ln(vol²) = a, actualizamos
    const lnVolOld = Math.log(phi * phi); // phi² es vol² aproximado
    const tau = 0.5; // constante de tiempo
    
    // Función f(x) para Newton-Raphson (simplificada)
    const phiSq = phi * phi;
    const a = lnVolOld;
    
    // Iteración simple (en lugar de 100 iteraciones, hacemos 5 para velocidad)
    let aa = a;
    let bb, fa, fb;
    
    if (delta * delta > phiSq + v) {
        bb = Math.log(delta * delta - phiSq - v);
        fa = fn(aa, delta, phiSq, v, e);
        fb = fn(bb, delta, phiSq, v, e);
    } else {
        bb = a - tau;
        fa = fn(aa, delta, phiSq, v, e);
        fb = fn(bb, delta, phiSq, v, e);
    }
    
    let i = 0;
    while (i < 5 && Math.abs(bb - aa) > 1e-6) {
        const c = aa + (aa - bb) * fa / (fb - fa);
        const fc = fn(c, delta, phiSq, v, e);
        if (fc * fb <= 0) {
            aa = bb;
            fa = fb;
        } else {
            fa = fa / 2;
        }
        bb = c;
        fb = fc;
        i++;
    }
    
    const vol = Math.exp(aa / 2);
    const phiStar = Math.sqrt(phiSq + vol * vol);
    const phiNew = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
    const muNew = mu + phiNew * phiNew * gPhiOpp * (score - e);
    
    const ratingNew = muToRating(muNew);
    const rdNew = phiToRd(phiNew);
    
    return {
        rating: Math.max(100, Math.min(ratingNew, ratingConfig.techoMaximo)),
        rd: rdNew,
        phi: phiNew,
        vol: vol
    };
}

/** Función auxiliar f(x) para Newton-Raphson */
function fn(x, delta, phiSq, v, e) {
    const eX = Math.exp(x);
    const denom = phiSq + v + eX;
    return eX * (delta * delta - phiSq - v - eX) / (2 * denom * denom) - (x - Math.log(phi * phi)) / (0.5 * 0.5);
}

/** Convierte resultado de partida a score. */
function scoreFromResult(localWon, rivalWon) {
    if (localWon && !rivalWon) return 1; // local ganó
    if (rivalWon && !localWon) return 0; // local perdió
    return 0.5; // tablas o desconocido
}

/** Combina ratings usando weighting 1/σ² (ensemble multi-método). */
function combineEstimates(estimates) {
    // estimates: array de { estimate: number, sigma: number, method: string }
    if (!estimates || estimates.length === 0) {
        return { combinedEstimate: ratingConfig.sigmaComun, combinedSigma: ratingConfig.sigmaComun };
    }
    
    const weights = estimates.map(e => 1 / (e.sigma * e.sigma));
    const sumW = weights.reduce((a, b) => a + b, 0);
    
    if (sumW === 0) {
        return { combinedEstimate: ratingConfig.sigmaComun, combinedSigma: ratingConfig.sigmaComun };
    }
    
    const weightedSum = estimates.reduce((sum, e, i) => sum + e.estimate * weights[i], 0);
    const combinedEstimate = weightedSum / sumW;
    const combinedSigma = Math.sqrt(1 / sumW);
    
    // Determinar status
    const sigma = combinedSigma;
    let status = 'uncalibrated';
    if (sigma < 100) status = 'elite';
    else if (sigma < 200) status = 'stable';
    else if (sigma < 400) status = 'official';
    else if (sigma < 600) status = 'provisional';
    
    return { combinedEstimate, combinedSigma, status, weights };
}

/** Calcula el nuevo rating después de calibración.
 *  @param {number} currentRating - rating actual (ELO)
 *  @param {number} currentSigma - sigma actual
 *  @param {number} newEstimate - nuevo estimate del método
 *  @param {number} newSigma - sigma del nuevo método
 *  @param {number} gamesInMode - partidas en el modo actual
 *  @param {number} currentCeiling - techo actual
 *  @returns {object} { rating, sigma, status, ceiling }
 */
function calibrateRating(currentRating, currentSigma, newEstimate, newSigma, gamesInMode, currentCeiling) {
    // Weighted combination with current rating as prior
    const priorWeight = 1 / (currentSigma * currentSigma);
    const newWeight = 1 / (newSigma * newSigma);
    const totalWeight = priorWeight + newWeight;
    
    const combinedSigma = Math.sqrt(1 / totalWeight);
    const combinedEstimate = (priorWeight * currentRating + newWeight * newEstimate) / totalWeight;
    
    // Aplicar techo dinámico solo durante calibración (primeras 5 partidas)
    let finalCeiling = currentCeiling;
    let finalStatus = 'provisional';
    
    if (gamesInMode < 5) {
        // Techo dinámico: ceiling -= delta * (E_oponente - S)
        // Simplificado: no bajar del estimate + 3σ
        const minCeiling = Math.max(ratingConfig.floorsPorModo.clasico || 800, combinedEstimate + 3 * combinedSigma);
        finalCeiling = Math.min(currentCeiling, minCeiling);
        
        // Status basado en sigma
        if (combinedSigma < 100) finalStatus = 'elite';
        else if (combinedSigma < 200) finalStatus = 'stable';
        else if (combinedSigma < 400) finalStatus = 'official';
        else finalStatus = 'provisional';
    } else {
        // Ya calibrado: usar thresholds normales
        if (combinedSigma < 100) finalStatus = 'elite';
        else if (combinedSigma < 200) finalStatus = 'stable';
        else if (combinedSigma < 400) finalStatus = 'official';
        else finalStatus = 'provisional';
    }
    
    // Ajustar rating al techo
    const finalRating = Math.min(Math.round(combinedEstimate), finalCeiling);
    
    return {
        rating: finalRating,
        sigma: Math.round(combinedSigma),
        status: finalStatus,
        ceiling: finalCeiling
    };
}

/** Convierte sigma a clase de nivel. */
function levelFromSigma(sigma) {
    if (sigma < 100) return 'Elite';
    if (sigma < 200) return 'Stable';
    if (sigma < 400) return 'Official';
    if (sigma < 600) return 'Provisional';
    return 'Uncalibrated';
}

// === Export público (Node + navegador: en la web se expone como window.BCHESS_ELO_ENGINE) ===
const BCHESS_ELO_API = {
    VERSION,
    loadConfig,
    ratingToMu,
    muToRating,
    rdToPhi,
    phiToRd,
    g,
    expectedScore,
    updateGlicko2,
    scoreFromResult,
    combineEstimates,
    calibrateRating,
    levelFromSigma,
    ratingConfig // exponer configuración para debugging
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = BCHESS_ELO_API;
} else if (typeof window !== 'undefined') {
    window.BCHESS_ELO_ENGINE = BCHESS_ELO_API;
}

// Ejemplo de uso (comentar):
// const { loadConfig, updateGlicko2, combineEstimates } = require('./elo-engine');
// loadConfig({ sigmaComun: 200, techoMaximo: 3500 });
// const result = updateGlicko2(1500/173.7178, 350/173.7178, 1600/173.7178, 300/173.7178, 1);
// console.log('Nuevo rating:', result.rating, 'σ:', result.rd);

})();
