/*
 * B-Chess Desktop · Motor (Stockfish local + Lichess Cloud) con escalonado Elo
 * Worker singleton con cola de peticiones por ID: las respuestas obsoletas se
 * descartan, el worker se reinicia tras error/timeout y siempre se responde.
 *
 * ADVERTENCIA HONESTA: stockfish-19-lite-single (incluido) es la versión lite.
 * Su fuerza efectiva en nivel alto topa ≈1800-2100 Elo en hardware doméstico.
 * Lichess Cloud (sin cuenta, gratis) evalúa con Stockfish de servidor ≈3000+.
 *
 * ENDPOINTS CORRECTOS (verificados):
 *   GET https://lichess.org/api/cloud-eval?fen=...        → pvs[0].moves
 *   GET https://explorer.lichess.ovh/masters?fen=...      → aperturas de BBDD real
 *   GET https://tablebase.lichess.ovh/standard?fen=...    → tablebase (≤7 piezas)
 *
 * BASE + COMPLEMENTOS (sin "Lite": la base es la app completa):
 *   ENGINE_MODE = 'full'  → base + complementos Lichess Cloud/Tablebase/Opening
 *   ENGINE_MODE = 'lite'  → solo base (alias externo 'base'): Stockfish local, sin complementos
 */

window.BCHESS_ENGINE = (function () {
  // `elo` = etiqueta comercial del nivel (se usa para progresión/torneos).
  // `ratingElo` = ancla REAL para calcular el ELO del jugador. Es más baja que la
  // etiqueta porque los niveles sin blunders juegan por encima de su número: con
  // la etiqueta inflada, perder 12 de 15 partidas te subía el ELO (visto en vivo).
  var LADDER = [
    { elo: 400,  ratingElo: 500,  label: 'Iniciación ≈400',    blunder: 0.85, eloOpt: null,  skill: 0,  depth: 3,  limit: false },
    { elo: 800,  ratingElo: 750,  label: 'Principiante ≈800',  blunder: 0.62, eloOpt: null,  skill: 2,  depth: 4,  limit: false },
    { elo: 1200, ratingElo: 1000, label: 'Aprendiz ≈1200',     blunder: 0.38, eloOpt: null,  skill: 4,  depth: 6,  limit: false },
    { elo: 1350, ratingElo: 1150, label: 'Casual ≈1350',       blunder: 0.15, eloOpt: 1250,  skill: 1,  depth: 8,  limit: true },
    { elo: 1600, ratingElo: 1300, label: 'Normal ≈1600',       blunder: 0.05, eloOpt: 1550,  skill: 3,  depth: 10, limit: true },
    { elo: 1800, ratingElo: 1450, label: 'Intermedio ≈1800',   blunder: 0,    eloOpt: 1800,  skill: 6,  depth: 12, limit: true },
    { elo: 2050, ratingElo: 1600, label: 'Avanzado ≈2050',     blunder: 0,    eloOpt: 2000,  skill: 9,  depth: 14, limit: true },
    { elo: 2300, ratingElo: 1750, label: 'Competitivo ≈2300',  blunder: 0,    eloOpt: 2200,  skill: 13, depth: 16, limit: true },
    // Niveles 8-10: SIN UCI_LimitStrength → Stockfish juega a su fuerza real máxima
    // (el lite topa ≈2100-2600 según hardware; para 3000+ usa Lichess Cloud).
    { elo: 2600, ratingElo: 1950, label: 'Maestro ≈2600', blunder: 0,  eloOpt: null,  skill: 20, depth: 20, limit: false },
    { elo: 2900, ratingElo: 2150, label: 'Gran Maestro ≈2900',   blunder: 0,  eloOpt: null,  skill: 20, depth: 22, limit: false },
    { elo: 3190, ratingElo: 2350, label: 'Ultra ≈3190',   blunder: 0,  eloOpt: null,  skill: 20, depth: 24, limit: false }
  ];

  var DEBUG = (function () {
    try { return /(?:\?|&)debug=1(?:&|$)/.test(window.location.search) || window.BCHESS_DEBUG === true; } catch (e) { return false; }
  })();

  // Equipos modestos (Atom, 2 núcleos): menos hash y profundidad máxima acotada
  var LOW_POWER = (function () {
    try { return (navigator.hardwareConcurrency || 4) <= 2; } catch (e) { return false; }
  })();
  var HASH_MB = LOW_POWER ? 24 : 512;  // 512MB en desktop, 24MB en low-power
  var MAX_DEPTH = LOW_POWER ? 14 : 30;  // Profundidad máxima más alta en desktop
  var THREADS = Math.max(1, Math.min(navigator.hardwareConcurrency || 4, LOW_POWER ? 1 : 4));
  function log() { if (DEBUG) { try { console.log('[engine]', ...arguments); } catch (e) {} } }

  // ---------- Base + Complementos (alias legacy: 'lite' = solo base) ----------
  var ENGINE_MODE_STORAGE_KEY = 'bchess-engine-mode';
  function normalizeEngineMode(mode) {
    return (mode === 'lite' || mode === 'base') ? 'lite' : (mode === 'full' ? 'full' : '');
  }
  function readStoredEngineMode() {
    try {
      var saved = normalizeEngineMode(localStorage.getItem(ENGINE_MODE_STORAGE_KEY));
      if (saved) return saved;
    } catch (e) {}
    return 'full';
  }
  var ENGINE_MODE = readStoredEngineMode(); // 'full' = con complementos | 'lite' = solo base
  function setEngineMode(mode) {
    var normalized = normalizeEngineMode(mode);
    if (!normalized) { log('Modo de motor inválido: ' + mode); return false; }
    ENGINE_MODE = normalized;
    try { localStorage.setItem(ENGINE_MODE_STORAGE_KEY, normalized); } catch (e) {}
    log('Complementos ' + (normalized === 'full' ? 'activados' : 'desactivados (solo base)') + ': ' + normalized);
    return true;
  }
  function getEngineMode() { return ENGINE_MODE; }
  // Complementos individuales dentro de Full (elegibles por el usuario):
  // { cloud, tablebase, openings } — por defecto todos activos en Full.
  var ENGINE_ADDONS_STORAGE_KEY = 'bchess-engine-addons';
  function readEngineAddons() {
    try {
      var o = JSON.parse(localStorage.getItem(ENGINE_ADDONS_STORAGE_KEY) || '{}');
      return {
        cloud: o.cloud !== false,
        tablebase: o.tablebase !== false,
        openings: o.openings !== false
      };
    } catch (e) { return { cloud: true, tablebase: true, openings: true }; }
  }
  var ENGINE_ADDONS = readEngineAddons();
  function addonEnabled(key) { return ENGINE_MODE !== 'lite' && ENGINE_ADDONS[key] !== false; }
  function setEngineAddon(key, on) {
    if (['cloud', 'tablebase', 'openings'].indexOf(key) === -1) return false;
    ENGINE_ADDONS[key] = !!on;
    try { localStorage.setItem(ENGINE_ADDONS_STORAGE_KEY, JSON.stringify(ENGINE_ADDONS)); } catch (e) {}
    return true;
  }
  function getEngineAddons() { return Object.assign({}, ENGINE_ADDONS); }
  // -------------------------------------------

  // ---------------- worker singleton con peticiones numeradas ----------------
  var worker = null;
  var workerReady = false;
  var workerBooting = false;
  var bootResolvers = [];
  var bootTimer = null;
  var requestSeq = 0;
  var currentReq = null; // {id, resolve, timer}

  function randomLegalMove(fen) {
    try {
      if (typeof window.Chess !== 'function') return null;
      var game = new window.Chess(fen);
      var moves = game.moves({ verbose: true });
      if (!moves.length) return null;
      var mv = moves[Math.floor(Math.random() * moves.length)];
      return mv.from + mv.to + (mv.promotion || '');
    } catch (e) { return null; }
  }

  function difficultyClamped(opts) {
    return Math.max(1, Math.min(10, parseInt(opts && opts.difficulty, 10) || 5));
  }

  function thinkTimeMs(difficulty, opts) {
    var base = 500 + difficulty * 200;
    if (opts && opts.timeOn && isFinite(opts.turnMs)) {
      var rem = Math.max(0, opts.turnMs);
      if (rem < 3000) return Math.max(150, Math.floor(rem * 0.08));
      return Math.max(250, Math.min(base, Math.floor(rem / 20)));
    }
    if (difficulty >= 8) {
      var t = Math.round(base * Math.pow(2.2, difficulty - 7));
      return LOW_POWER ? Math.min(t, 8000) : t;
    }
    return base;
  }

  function finishCurrent(move, reason) {
    if (!currentReq) return;
    var req = currentReq;
    currentReq = null;
    clearTimeout(req.timer);
    log('finish req', req.id, move, reason || '');
    try { req.resolve(move || null); } catch (e) {}
  }

  function killWorker() {
    if (bootTimer) { clearTimeout(bootTimer); bootTimer = null; }
    finishCurrent(null, 'kill');
    if (worker) { try { worker.terminate(); } catch (e) {} }
    worker = null;
    workerReady = false;
    workerBooting = false;
  }

  function handleLine(line) {
    if (line === 'uciok') {
      try { worker.postMessage('isready'); } catch (e) { killWorker(); bootResolvers.forEach(function (r) { r(false); }); bootResolvers = []; }
      return;
    }
    if (line === 'readyok') {
      if (bootTimer) { clearTimeout(bootTimer); bootTimer = null; }
      workerReady = true;
      workerBooting = false;
      var rs = bootResolvers.slice(); bootResolvers = [];
      rs.forEach(function (r) { r(true); });
      return;
    }
    if (line.indexOf('bestmove') === 0) {
      var move = (line.split(/\s+/)[1] || '');
      if (move === '(none)' || move === 'none') move = '';
      finishCurrent(move || null, 'bestmove');
    }
  }

  // FIX WASM MIME: algunos servidores estáticos sirven .wasm como application/octet-stream
  // y WebAssembly.compile falla ("Expected 'application/wasm'") → la IA nunca arranca y
  // su reloj corre hasta agotarse. Solución: descargar el binario, envolverlo en un Blob
  // con el MIME correcto y pasar al worker la URL del blob (cacheada para reusos).
  var cachedWasmBlobUrl = null;
  function ensureWasmBlobUrl() {
    if (cachedWasmBlobUrl) return Promise.resolve(cachedWasmBlobUrl);
    var wasmUrl = new URL('js/vendor/stockfish-19-lite-single.wasm', document.baseURI).href;
    return fetch(wasmUrl).then(function (r) {
      if (!r.ok) throw new Error('wasm HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(function (buf) {
      cachedWasmBlobUrl = URL.createObjectURL(new Blob([buf], { type: 'application/wasm' }));
      log('wasm cargado como blob (MIME correcto), bytes=' + buf.byteLength);
      return cachedWasmBlobUrl;
    }).catch(function (e) {
      log('no se pudo preparar blob wasm, se usará la URL original', e);
      return null; // sin blob: comportamiento anterior (URL directa)
    });
  }

  function bootWorker() {
    if (workerReady) return Promise.resolve(true);
    if (workerBooting) return new Promise(function (res) { bootResolvers.push(res); });
    workerBooting = true;
    var isElectron = !!(window.BCHESS_DESKTOP && window.BCHESS_DESKTOP.isElectron);
    // En navegador web: preparar blob del wasm; en Electron: ruta local nativa.
    return (isElectron ? Promise.resolve(null) : ensureWasmBlobUrl()).then(function (blobUrl) {
    return new Promise(function (resolve) {
      bootResolvers.push(resolve);
      try {
        var wasmUrl = new URL('js/vendor/stockfish-19-lite-single.wasm', document.baseURI).href;
        var stockfishUrl = 'js/vendor/stockfish-19-lite-single.js#' + (blobUrl || wasmUrl);
        if (isElectron && window.BCHESS_DESKTOP && typeof window.BCHESS_DESKTOP.getVendorPath === 'function') {
          var vendorPath = window.BCHESS_DESKTOP.getVendorPath();
          if (vendorPath) stockfishUrl = vendorPath;
        }
        worker = new Worker(stockfishUrl);
        worker.onmessage = function (e) {
          try { handleLine(String((e && e.data) || '')); } catch (err) { log('onmessage error', err); finishCurrent(null, 'error'); }
        };
        worker.onerror = function (err) {
          log('worker error', err);
          finishCurrent(null, 'onerror');
          killWorker();
          var rs = bootResolvers.slice(); bootResolvers = [];
          rs.forEach(function (r) { r(false); });
        };
        worker.postMessage('uci');
        bootTimer = setTimeout(function () {
          log('boot timeout → fallback');
          killWorker();
          var rs = bootResolvers.slice(); bootResolvers = [];
          rs.forEach(function (r) { r(false); });
        }, LOW_POWER ? 12000 : 8000);
      } catch (e) {
        log('no se pudo crear worker', e);
        workerBooting = false;
        var rs2 = bootResolvers.slice(); bootResolvers = [];
        rs2.forEach(function (r) { r(false); });
      }
    });
    }); // cierra .then(blobUrl)
  }

  function localBestMove(fen, opts) {
    var difficulty = difficultyClamped(opts);
    var level = LADDER[difficulty - 1];

    if (level.blunder > 0 && Math.random() < level.blunder) {
      var r = randomLegalMove(fen);
      if (r) { log('random move', r); return Promise.resolve(r); }
    }

    var thinkMs = thinkTimeMs(difficulty, opts);
    log('localBestMove', { difficulty: difficulty, elo: level.elo, thinkMs: thinkMs });

    return bootWorker().then(function (ok) {
      if (!ok || !workerReady) return null;
      var id = ++requestSeq;
      return new Promise(function (resolve) {
        finishCurrent(null, 'superseded');
        currentReq = {
          id: id,
          resolve: resolve,
          timer: setTimeout(function () {
            log('engine timeout req', id);
            finishCurrent(null, 'timeout');
            try { if (worker) worker.postMessage('stop'); } catch (e) {}
            killWorker();
          }, Math.max(6000, thinkMs + 8000))
        };
        try {
          // Configuración UCI óptima por nivel
          worker.postMessage('setoption name Threads value ' + THREADS);
          worker.postMessage('setoption name Hash value ' + HASH_MB);
          worker.postMessage('setoption name MultiPV value 3');
          worker.postMessage('setoption name Contempt value 20');
          
          var limitStrength = level.limit ? 'true' : 'false';
          worker.postMessage('setoption name UCI_LimitStrength value ' + limitStrength);
          
          if (level.limit && level.eloOpt) {
            worker.postMessage('setoption name UCI_Elo value ' + level.eloOpt);
          }
          
          // Skill Level: para niveles sin límite (8-10), usar 20 (máximo)
          // Para niveles con límite, usar el skill definido en la escalera
          var skillLevel = level.limit ? level.skill : 20;
          worker.postMessage('setoption name Skill Level value ' + skillLevel);
          
          // Configuración de tiempo y profundidad
          worker.postMessage('setoption name Minimum Thinking Time value 20');
          worker.postMessage('setoption name Slow Mover value 100');
          
          worker.postMessage('position fen ' + fen);
          
          // Gestión de tiempo inteligente
          var goCmd = 'go ';
          if (opts && opts.timeOn && isFinite(opts.turnMs) && opts.turnMs < 3000) {
            // Poco tiempo: usar movetime estricto
            worker.postMessage('go movetime ' + thinkMs);
          } else if (difficulty >= 8 && !level.limit) {
            // Niveles altos sin límite: usar tiempo + profundidad máxima
            worker.postMessage('go movetime ' + thinkMs + ' depth ' + MAX_DEPTH);
          } else if (difficulty >= 8) {
            // Niveles altos con límite: tiempo + profundidad limitada
            worker.postMessage('go movetime ' + thinkMs + ' depth ' + Math.min(level.depth, MAX_DEPTH));
          } else {
            // Niveles bajos/medios: profundidad limitada + tiempo
            worker.postMessage('go depth ' + Math.min(level.depth, MAX_DEPTH) + ' movetime ' + thinkMs);
          }
        } catch (e) {
          log('localBestMove error', e);
          finishCurrent(null, 'post error');
          killWorker();
        }
      });
    });
  }

  // ---------------- Lichess Cloud (sin cuenta) ----------------
  var LICHESS = 'https://lichess.org/api';
  var EXPLORER = 'https://explorer.lichess.ovh';
  var TABLEBASE = 'https://tablebase.lichess.ovh/standard';

  // Helper: devuelve null si el modo es 'lite' o si ese complemento
  // concreto está desmarcado por el usuario dentro de Full.
  function lichessOnly(fn, addonKey) {
    return function (fen, opts, timeoutMs) {
      if (getEngineMode() === 'lite' || (addonKey && !addonEnabled(addonKey))) {
        log('Función Lichess bloqueada (modo lite o complemento desactivado)');
        return Promise.resolve(null);
      }
      return fn(fen, opts, timeoutMs);
    };
  }

  function fetchJson(url, opts, timeoutMs) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, timeoutMs || 8000);
    var init = Object.assign({}, opts || {});
    if (ctrl) init.signal = ctrl.signal;
    return fetch(url, init).then(function (res) {
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).catch(function (e) {
      clearTimeout(timer);
      log('fetchJson error', url, String(e));
      return null;
    });
  }

  // Posiciones sin cobertura cloud (404 típico): no machacar la API en cada jugada
  // (ni esperar 2.5s otra vez). Caché sólo en sesión.
  var cloudMissCache = {};

  // Cloud eval protegido por modo. timeoutMs más largo para evitar fallos de red:
  // un 404 o un timeout no debe comerse el reloj del jugador; análisis fuera de
  // partida puede pasar su propio timeout mayor.
  var cloudEval = lichessOnly(function (fen, depth, timeoutMs) {
    if (cloudMissCache[fen]) return Promise.resolve(null);
    var url = LICHESS + '/cloud-eval?' + new URLSearchParams({ fen: fen, multiPv: '3' });
    return fetchJson(url, null, timeoutMs || 5000).then(function (data) {
      if (!data) cloudMissCache[fen] = 1;
      if (!data || !data.pvs || !data.pvs.length) return null;
      var pv = data.pvs[0];
      var moves = (pv.moves || '').split(/\s+/).filter(Boolean);
      return {
        bestmove: moves[0] || null,
        pv: pv.moves || '',
        cp: pv.cp,
        mate: pv.mate,
        depth: data.depth,
        knodes: data.knodes
      };
    });
  }, 'cloud');

  var cloudBestMove = lichessOnly(function (fen, timeoutMs) {
    return cloudEval(fen, null, timeoutMs || 5000).then(function (d) { return d && d.bestmove ? d.bestmove : null; });
  });

  // Aperturas: SOLO bases de datos reales (nada de nombres inventados)
  var lichessOpening = lichessOnly(function (fen) {
    var url = EXPLORER + '/masters?' + new URLSearchParams({ fen: fen, topGames: '3' });
    return fetchJson(url, null, 8000).then(function (data) {
      if (!data) return null;
      return {
        opening: data.opening || null,
        moves: (data.moves || []).slice(0, 8).map(function (m) {
          return { uci: m.uci, san: m.san, white: m.white, draws: m.draws, black: m.black, opening: m.opening || null };
        }),
        topGames: (data.topGames || []).slice(0, 3),
        total: (data.white || 0) + (data.draws || 0) + (data.black || 0)
      };
    });
  }, 'openings');

  function pieceCount(fen) {
    var p = String(fen).split(' ')[0] || '';
    var n = 0;
    for (var i = 0; i < p.length; i++) if (/[prnbqkPRNBQK]/.test(p.charAt(i))) n++;
    return n;
  }

  // Tablebase protegida por modo
  var lichessTablebase = lichessOnly(function (fen) {
    // La tablebase solo aplica a finales de hasta 7 piezas: no molestar a la API
    if (pieceCount(fen) > 7) return Promise.resolve(null);
    var url = TABLEBASE + '?' + new URLSearchParams({ fen: fen });
    return fetchJson(url, null, 8000);
  }, 'tablebase');

  function analyzePosition(fen, opts) {
    opts = opts || {};
    var out = { fen: fen, local: null, lichess: null, opening: null, tablebase: null, bestmove: null, source: null };
    var source = opts.engineSource || 'auto';

    if (source === 'cloud') {
      return cloudEval(fen).then(function (d) {
        out.lichess = d;
        out.bestmove = d && d.bestmove;
        out.source = out.bestmove ? 'cloud' : null;
        if (!out.bestmove) return localBestMove(fen, opts).then(function (m) { out.local = m; out.bestmove = m; out.source = 'local-fallback'; return out; });
        return out;
      });
    }

    // En equipos débiles (Atom): la búsqueda local va acotada (dificultad <= 5)
    // para no sobrecargar la CPU. Las APIs externas solo se piden si el usuario
    // pidió explicitamente auto/cloud; local NO consume Stockfish local + Lichess.
    var localOpts = LOW_POWER
      ? Object.assign({}, opts, { difficulty: Math.min(difficultyClamped(opts), 5) })
      : opts;
    if (source === 'local') {
      return localBestMove(fen, localOpts).then(function (m) {
        out.local = m; out.bestmove = m; out.source = 'local';
        return out;
      });
    }

    // auto: primero la nube (sin ejecutar el motor local); si no responde
    // (sin conexión, timeout o sin datos), recién entonces entra el local.
    // Mientras la nube responde, Stockfish local permanece APAGADO.
    var apiP = Promise.allSettled([cloudEval(fen), lichessOpening(fen), lichessTablebase(fen)]);
    return apiP.then(function (a) {
      if (a[0].status === 'fulfilled') out.lichess = a[0].value;
      if (a[1].status === 'fulfilled') out.opening = a[1].value;
      if (a[2].status === 'fulfilled') out.tablebase = a[2].value;
      if (out.lichess && out.lichess.bestmove) {
        out.bestmove = out.lichess.bestmove; out.source = 'cloud';
        return out;
      }
      return localBestMove(fen, localOpts).then(function (m) {
        out.local = m; out.bestmove = m; out.source = 'local-fallback';
        return out;
      });
    });
  }

  // Punto de entrada usado por la partida
  function findBestMove(fen, opts) {
    opts = opts || {};
    var source = opts.engineSource || 'auto';
    // En los niveles más altos, si hay red se intenta primero la nube (≈3000+);
    // si no responde o no conoce la posición, cae al motor local sin interrumpir.
    if (source === 'local' && difficultyClamped(opts) >= 9) {
      return cloudBestMove(fen, 5000).then(function (m) {
        if (m) { log('cloud move (nivel alto)', m); return m; }
        return localBestMove(fen, opts);
      }).catch(function () { return localBestMove(fen, opts); });
    }
    if (source === 'cloud') {
      return cloudBestMove(fen, 5000).then(function (m) {
        if (m) { log('cloud move', m); return m; }
        log('cloud sin datos → fallback local');
        return localBestMove(fen, opts);
      });
    }
    if (source === 'auto') {
      return analyzePosition(fen, opts).then(function (a) { return a.bestmove || randomLegalMove(fen); });
    }
    return localBestMove(fen, opts);
  }

  function stop() {
    finishCurrent(null, 'stop');
    try { if (worker) worker.postMessage('stop'); } catch (e) {}
  }

  function quit() {
    killWorker();
    bootResolvers.forEach(function (r) { r(false); });
    bootResolvers = [];
  }

  function ladder() { return LADDER.slice(); }

  // Exposición pública ampliada
  return {
    findBestMove: findBestMove,
    stop: stop,
    quit: quit,
    ladder: ladder,
    // Funciones Lichess (bloqueadas en modo lite)
    lichessEval: cloudEval,
    lichessOpening: lichessOpening,
    lichessTablebase: lichessTablebase,
    analyzePosition: analyzePosition,
    // Control de modo
    setEngineMode: setEngineMode,
    getEngineMode: getEngineMode,
    setEngineAddon: setEngineAddon,
    getEngineAddons: getEngineAddons,
    addonEnabled: addonEnabled
  };
})();