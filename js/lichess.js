/*
 * B-Chess — Lichess API integration
 *
 * Usa la API pública de Lichess (https://lichess.org/api) para análisis,
 * apertura y puzzles. NO sustituye al motor local (Stockfish lite) para
 * jugar partidas completas: Lichess no permite uso intensivo como motor
 * en tiempo real (rate limits y términos de servicio).
 *
 * Endpoints utilizados (documentados en https://lichess.org/api):
 *   POST https://lichess.org/api/engine-eval   → evaluación de una posición
 *   GET  https://lichess.org/api/puzzle/daily   → puzzle del día (requiere auth para contenido completo)
 *   GET  https://lichess.org/api/opening        → búsqueda de apertura por FEN/PGN
 *
 * Todas las llamadas son best-effort: si fallan (sin red, rate-limit o CORS),
 * devuelven null y la app sigue funcionando con Stockfish local.
 */
window.BCHESS_LICHESS = (function () {
  'use strict';

  var EVAL_URL = 'https://lichess.org/api/engine-eval';
  var OPENING_URL = 'https://lichess.org/api/opening';
  var PUZZLE_URL = 'https://lichess.org/api/puzzle/daily';

  function postForm(url, data, timeoutMs) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, timeoutMs || 10000);
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: Object.keys(data).map(function (k) {
        return encodeURIComponent(k) + '=' + encodeURIComponent(data[k]);
      }).join('&'),
      signal: ctrl.signal
    }).then(function (res) {
      clearTimeout(t);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).catch(function () { return null; });
  }

  function getJson(url, timeoutMs) {
    var ctrl = new AbortController();
    var t = setTimeout(function () { ctrl.abort(); }, timeoutMs || 8000);
    return fetch(url, { signal: ctrl.signal })
      .then(function (res) {
        clearTimeout(t);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .catch(function () { return null; });
  }

  // Evaluación de una posición (usada como segunda opinión en análisis).
  // Devuelve { cp: number, mate: number|null, bestLine: string } o null.
  function evalFen(fen, multiPv) {
    return postForm(EVAL_URL, { fen: fen, multiPv: multiPv || 1 }, 12000).then(function (data) {
      if (!data) return null;
      var pvs = Array.isArray(data.pvs) ? data.pvs : [];
      if (!pvs.length) return null;
      var top = pvs[0];
      return {
        cp: typeof top.cp === 'number' ? top.cp : null,
        mate: typeof top.mate === 'number' ? top.mate : null,
        bestLine: top.moves || '',
        depth: pvs.length > 0 ? 1 : 0
      };
    });
  }

  // Datos de la apertura a partir de una FEN/PGN (nombre, ECO, etc.)
  function opening(fen) {
    if (!fen) return Promise.resolve(null);
    return getJson(OPENING_URL + '?fen=' + encodeURIComponent(fen));
  }

  // Puzzle del día (requiere token personal para contenido completo; sin auth devuelve lo público)
  function dailyPuzzle() {
    return getJson(PUZZLE_URL);
  }

  return {
    evalFen: evalFen,
    opening: opening,
    dailyPuzzle: dailyPuzzle
  };
})();
