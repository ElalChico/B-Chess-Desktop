/*
 * B-Chess - Vista de espectador web.
 *
 * Dos modos:
 *   1) Relay B3 (WebSocket):  ?relay=ws://host:5892&stream=CODIGO&name=...
 *   2) ScreenCutRelay:         ?firebase=partida_principal
 *      (lectura de games/{id} en chesstransmitter-default-rtdb, la misma ruta
 *       que usa ScreenCutRelay)
 *
 * Es de SOLO LECTURA: nunca envia jugadas ni modifica la partida del emisor.
 */
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var DEFAULT_RELAY = 'ws://127.0.0.1:5892';
  var FIREBASE_DB = 'https://chesstransmitter-default-rtdb.firebaseio.com';

  var el = {
    badge: document.getElementById('badge'),
    subtitle: document.getElementById('subtitle'),
    relay: document.getElementById('in-relay'),
    stream: document.getElementById('in-stream'),
    name: document.getElementById('in-name'),
    password: document.getElementById('in-password'),
    connect: document.getElementById('btn-connect'),
    disconnect: document.getElementById('btn-disconnect'),
    error: document.getElementById('error-box'),
    board: document.getElementById('board'),
    overlay: document.getElementById('board-overlay'),
    overlayText: document.getElementById('overlay-text'),
    topName: document.getElementById('top-name'),
    bottomName: document.getElementById('bottom-name'),
    topClock: document.getElementById('top-clock'),
    bottomClock: document.getElementById('bottom-clock'),
    moves: document.getElementById('moves'),
    metaState: document.getElementById('meta-state'),
    metaSpectators: document.getElementById('meta-spectators'),
    metaMode: document.getElementById('meta-mode')
  };

  var PIECES = {
    K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙',
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
  };

  // Nuestras piezas (las mismas de la app): el tablero del espectador debe ser
  // el tablero de B-Chess, no símbolos unicode. ?pieces=set2 permite cambiarlo.
  var PIECE_SET = (function () {
    try {
      var p = new URLSearchParams(location.search).get('pieces') || 'set1';
      return /^set[123]$/.test(p) ? p : 'set1';
    } catch (e) { return 'set1'; }
  })();
  function pieceImgSrc(ch) {
    var color = ch === ch.toUpperCase() ? 'w' : 'b';
    return '/assets/pieces/nuestras/' + PIECE_SET + '/' + color + ch.toLowerCase() + '.png';
  }

  var state = {
    socket: null,
    mode: 'idle',
    fen: '',
    moves: [],
    whiteName: '',
    blackName: '',
    whiteMs: 0,
    blackMs: 0,
    sideToMove: 'w',
    lastMove: null,
    spectators: 0,
    ended: false,
    firebaseTimer: null,
    lastFirebaseKey: '',
    pgn: '',
    endReason: '',
    analysisWorker: null
  };

  // Autoguardado del PGN de la transmision (?autosave=1 lo activa desde la app)
  var AUTOSAVE = (function () {
    try { return params.get('autosave') === '1'; } catch (e) { return false; }
  })();

  function escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------

  function setBadge(kind, text) {
    el.badge.className = 'badge badge-' + kind;
    el.badge.textContent = text;
  }

  function showError(text) {
    if (!text) {
      el.error.classList.add('hidden');
      el.error.textContent = '';
      return;
    }
    el.error.textContent = text;
    el.error.classList.remove('hidden');
  }

  function formatClock(ms) {
    if (ms === null || ms === undefined || ms === 0) return '--:--';
    var total = Math.max(0, Math.floor(ms / 1000));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function formatClockText(text) {
    if (text === null || text === undefined || text === '') return '--:--';
    var value = String(text);
    if (/^\d+$/.test(value)) {
      var secs = parseInt(value, 10);
      var m = Math.floor(secs / 60);
      var s = secs % 60;
      return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }
    return value;
  }

  function pieceAt(rank, file) {
    var f = 0;
    for (var i = 0; i < rank.length; i++) {
      var ch = rank.charAt(i);
      if (/[1-8]/.test(ch)) {
        f += parseInt(ch, 10);
        continue;
      }
      if (f === file) return ch;
      f += 1;
    }
    return null;
  }

  function renderBoard() {
    var fen = state.fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    var placement = fen.split(' ')[0];
    var ranks = placement.split('/');
    el.board.innerHTML = '';
    for (var r = 0; r < 8; r++) {
      var rank = ranks[r] || '8';
      for (var f = 0; f < 8; f++) {
        var sq = document.createElement('div');
        var isLight = (r + f) % 2 === 0;
        sq.className = 'square ' + (isLight ? 'light' : 'dark');
        if (state.lastMove) {
          var name = 'abcdefgh'.charAt(f) + (8 - r);
          if (name === state.lastMove.from || name === state.lastMove.to) sq.classList.add('last');
        }
        if (r === 0) {
          var rankTag = document.createElement('span');
          rankTag.className = 'coord coord-rank';
          rankTag.textContent = String(8 - r);
          sq.appendChild(rankTag);
        }
        if (f === 7) {
          var fileTag = document.createElement('span');
          fileTag.className = 'coord coord-file';
          fileTag.textContent = 'abcdefgh'.charAt(f);
          sq.appendChild(fileTag);
        }
        var piece = pieceAt(rank, f);
        if (piece) {
          var span = document.createElement('span');
          span.className = 'piece ' + (piece === piece.toUpperCase() ? 'piece-white' : 'piece-black');
          var img = document.createElement('img');
          img.className = 'piece-img';
          img.alt = piece;
          img.src = pieceImgSrc(piece);
          img.onerror = function () {
            // Sin imagen: cae al símbolo unicode para no dejar la casilla vacía
            this.parentNode.textContent = PIECES[piece] || '';
          };
          span.appendChild(img);
          sq.appendChild(span);
        }
        el.board.appendChild(sq);
      }
    }
  }

  function renderMoves() {
    el.moves.innerHTML = '';
    for (var i = 0; i < state.moves.length; i++) {
      var wrap = document.createElement('span');
      wrap.className = 'move';
      if (i % 2 === 0) {
        var num = document.createElement('span');
        num.className = 'num';
        num.textContent = (i / 2 + 1) + '.';
        wrap.appendChild(num);
      }
      wrap.appendChild(document.createTextNode(state.moves[i]));
      el.moves.appendChild(wrap);
    }
    el.moves.scrollTop = el.moves.scrollHeight;
  }

  function renderClocks() {
    el.topName.textContent = state.whiteName || 'Blancas';
    el.bottomName.textContent = state.blackName || 'Negras';
    el.topClock.textContent = formatClock(state.whiteMs);
    el.bottomClock.textContent = formatClock(state.blackMs);
    el.topClock.classList.toggle('active', state.sideToMove === 'w' && !state.ended);
    el.bottomClock.classList.toggle('active', state.sideToMove === 'b' && !state.ended);
    el.topClock.classList.toggle('low', state.whiteMs > 0 && state.whiteMs < 30000);
    el.bottomClock.classList.toggle('low', state.blackMs > 0 && state.blackMs < 30000);
  }

  function renderStatus(text) {
    el.metaState.textContent = text;
    el.metaSpectators.textContent = String(state.spectators);
  }

  function render() {
    renderBoard();
    renderMoves();
    renderClocks();
    if (state.ended) {
      el.overlay.classList.remove('hidden');
    } else {
      el.overlay.classList.add('hidden');
    }
  }

  function indexToSquare(index) {
    var idx = Number(index);
    if (!isFinite(idx) || idx < 0 || idx > 63) return '';
    return 'abcdefgh'.charAt(idx % 8) + String(Math.floor(idx / 8) + 1);
  }

  // ------------------------------------------------------------------
  // Modo 1: relay B3 (WebSocket)
  // ------------------------------------------------------------------

  function connectRelay() {
    disconnectAll();
    showError('');
    var relay = el.relay.value.trim() || DEFAULT_RELAY;
    var stream = el.stream.value.trim();
    var name = el.name.value.trim() || 'Espectador';
    var password = el.password.value || '';

    if (!stream) {
      showError('Indica el codigo de transmision.');
      return;
    }
    var base = relay.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://').replace(/\/+$/, '');
    var url = base + '/broadcast/' + encodeURIComponent(stream) + '?role=spectator';

    state.mode = 'relay';
    el.metaMode.textContent = 'Relay B3';
    setBadge('idle', 'Conectando…');
    el.connect.classList.add('hidden');
    el.disconnect.classList.remove('hidden');

    var socket;
    try {
      socket = new WebSocket(url);
    } catch (e) {
      showError('No se pudo abrir el WebSocket: ' + e.message);
      setBadge('error', 'Error');
      return;
    }
    state.socket = socket;

    socket.onopen = function () {
      socket.send(JSON.stringify({
        type: 'join',
        streamId: stream,
        spectatorName: name,
        password: password || null,
        ts: Date.now()
      }));
    };

    socket.onmessage = function (event) {
      var msg;
      try {
        msg = JSON.parse(event.data);
      } catch (e) {
        return;
      }
      handleB3Message(msg);
    };

    socket.onerror = function () {
      showError('Error de conexion con el relay.');
      setBadge('error', 'Error');
    };

    socket.onclose = function () {
      if (state.mode === 'relay') {
        setBadge('idle', 'Desconectado');
        el.connect.classList.remove('hidden');
        el.disconnect.classList.add('hidden');
        renderStatus('Desconectado');
      }
    };
  }

  function handleB3Message(msg) {
    if (!msg || !msg.type) return;
    switch (msg.type) {
      case 'joinAck':
        if (!msg.accepted) {
          showError(msg.reason || 'No se ha podido entrar en la transmision.');
          setBadge('error', 'Rechazado');
        } else {
          showError('');
          setBadge('live', 'EN VIVO');
          renderStatus('Conectado');
          if (msg.snapshot) applySnapshot(msg.snapshot);
        }
        break;
      case 'start':
        setBadge('live', 'EN VIVO');
        state.whiteName = msg.whiteName || state.whiteName;
        state.blackName = msg.blackName || state.blackName;
        state.fen = msg.initialFen || state.fen;
        state.sideToMove = 'w';
        render();
        break;
      case 'snapshot':
        applySnapshot(msg);
        break;
      case 'move':
        if (msg.san) state.moves.push(msg.san);
        if (msg.fen) {
          state.fen = msg.fen;
        } else {
          replaySanMoves(state.moves);
        }
        state.sideToMove = (Number(msg.ply) % 2 === 0) ? 'b' : 'w';
        if (Number(msg.from) >= 0 && Number(msg.to) >= 0) {
          state.lastMove = { from: indexToSquare(msg.from), to: indexToSquare(msg.to) };
        }
        setBadge('live', 'EN VIVO');
        render();
        break;
      case 'clock':
        state.whiteMs = Number(msg.whiteMs) || 0;
        state.blackMs = Number(msg.blackMs) || 0;
        state.sideToMove = msg.sideToMove === 'black' ? 'b' : 'w';
        renderClocks();
        break;
      case 'status':
        state.spectators = Number(msg.spectatorCount) || 0;
        if (msg.active === false) {
          state.ended = true;
          setBadge('done', 'Finalizada');
        }
        renderStatus(msg.active === false ? 'Finalizada' : 'Conectado');
        render();
        break;
      case 'end':
        state.fen = msg.finalFen || state.fen;
        state.ended = true;
        state.endReason = msg.reason || msg.result || '';
        state.pgn = msg.pgn || state.pgn || buildPgnFromState();
        setBadge('done', 'Finalizada');
        renderStatus('Finalizada · ' + state.endReason);
        render();
        showEndOverlay();
        if (AUTOSAVE && state.pgn) savePgnLocally(state.pgn);
        break;
      case 'error':
        showError(msg.text || msg.code || 'Error del relay');
        setBadge('error', 'Error');
        break;
      case 'ping':
        socketSend({ type: 'pong', streamId: el.stream.value.trim(), ts: Date.now() });
        break;
      default:
        break;
    }
  }

  function applySnapshot(snapshot) {
    if (!snapshot) return;
    if (snapshot.moves) state.moves = snapshot.moves.slice();
    // Si el emisor solo manda jugadas en SAN (por ejemplo ScreenCutRelay), el
    // tablero se reconstruye reproduciéndolas; si no, se usa el FEN recibido.
    var replayed = state.moves.length > 0 ? replaySanMoves(state.moves) : false;
    if (!replayed && snapshot.fen) state.fen = snapshot.fen;
    state.whiteName = snapshot.whiteName || state.whiteName;
    state.blackName = snapshot.blackName || state.blackName;
    state.whiteMs = Number(snapshot.whiteMs) || 0;
    state.blackMs = Number(snapshot.blackMs) || 0;
    state.sideToMove = snapshot.sideToMove === 'black' ? 'b' : 'w';
    render();
  }

  /**
   * Reproduce una lista de jugadas SAN sobre la posicion inicial y actualiza
   * el FEN. Devuelve false si alguna jugada no se puede aplicar.
   */
  function replaySanMoves(sanMoves) {
    if (!sanMoves || !sanMoves.length || !window.Chess) return false;
    try {
      var game = new Chess();
      for (var i = 0; i < sanMoves.length; i++) {
        var move = game.move(sanMoves[i]);
        if (!move) return false;
      }
      state.fen = game.fen();
      return true;
    } catch (e) {
      return false;
    }
  }

  /** Interpreta un PGN (con o sin cabeceras) y lo deja en el estado. */
  function applyPgnToState(pgn) {
    if (!pgn || !window.Chess) return false;
    try {
      var game = new Chess();
      var tokens = pgn.replace(/\{[^}]*\}/g, '').replace(/\[.*?\]/g, '').split(/\s+/);
      var sanMoves = [];
      for (var i = 0; i < tokens.length; i++) {
        var token = tokens[i];
        if (!token || /^\d+\.+$/.test(token) || token === '*' || /^(1-0|0-1|1\/2-1\/2)$/.test(token)) continue;
        var move = game.move(token);
        if (!move) break;
        sanMoves.push(move.san);
      }
      state.fen = game.fen();
      state.moves = sanMoves;
      return true;
    } catch (e) {
      return false;
    }
  }

  function socketSend(obj) {
    if (state.socket && state.socket.readyState === 1) {
      state.socket.send(JSON.stringify(obj));
    }
  }

  // ------------------------------------------------------------------
  // Modo 2: ScreenCutRelay (lectura de Firebase)
  // ------------------------------------------------------------------

  function connectFirebase(gameId) {
    disconnectAll();
    showError('');
    state.mode = 'firebase';
    el.metaMode.textContent = 'ScreenCutRelay · Firebase';
    setBadge('idle', 'Conectando…');
    el.connect.classList.add('hidden');
    el.disconnect.classList.remove('hidden');

    function poll() {
      var url = FIREBASE_DB + '/games/' + encodeURIComponent(gameId) + '.json';
      fetch(url, { cache: 'no-store' })
        .then(function (res) { return res.json(); })
        .then(function (data) {
          if (!data) {
            setBadge('idle', 'Sin datos');
            renderStatus('Sin datos en Firebase');
            return;
          }
          applyFirebaseGame(data);
        })
        .catch(function (err) {
          showError('No se pudo leer Firebase: ' + err.message);
          setBadge('error', 'Error');
        });
    }

    poll();
    state.firebaseTimer = setInterval(poll, 2000);
  }

  function applyFirebaseGame(data) {
    var key = JSON.stringify(data);
    if (key === state.lastFirebaseKey) return;
    state.lastFirebaseKey = key;

    state.whiteName = data.white || state.whiteName;
    state.blackName = data.black || state.blackName;
    state.whiteMs = parseClockField(data.clock_white, data.clock_white_ms);
    state.blackMs = parseClockField(data.clock_black, data.clock_black_ms);
    var active = data.active_clock || data.side_to_move;
    state.sideToMove = active === 'b' || active === 'black' ? 'b' : 'w';
    state.ended = data.status === 'finished' || data.status === 'ended' || !!data.result;

    var pgn = data.pgn || '';
    if (pgn) applyPgnToState(pgn);

    setBadge(state.ended ? 'done' : 'live', state.ended ? 'Finalizada' : 'EN VIVO');
    renderStatus(state.ended ? 'Finalizada' : 'Conectado');
    render();
  }

  // ------------------------------------------------------------------
  // Modo 3: ScreenCutRelay directo (API HTTP local / LAN)
  // ------------------------------------------------------------------

  function connectScreenCutRelay(host) {
    disconnectAll();
    showError('');
    state.mode = 'screencut';
    el.metaMode.textContent = 'ScreenCutRelay';
    setBadge('idle', 'Conectando…');
    el.connect.classList.add('hidden');
    el.disconnect.classList.remove('hidden');

    var base = /^https?:\/\//i.test(host) ? host : 'http://' + host;
    if (base.charAt(base.length - 1) !== '/') base += '/';

    function poll() {
      fetch(base + 'get_data', { cache: 'no-store' })
        .then(function (res) { return res.json(); })
        .then(function (data) {
          applyScreenCutRelayData(data);
        })
        .catch(function (err) {
          showError('No se pudo leer ScreenCutRelay: ' + err.message);
          setBadge('error', 'Error');
        });
    }

    poll();
    state.firebaseTimer = setInterval(poll, 1500);
  }

  function applyScreenCutRelayData(data) {
    if (!data) return;
    state.whiteName = data.white || data.top_name || state.whiteName;
    state.blackName = data.black || data.bottom_name || state.blackName;
    state.whiteMs = parseClockField(data.clock_white, data.clock_white_ms);
    state.blackMs = parseClockField(data.clock_bottom, data.clock_black_ms);
    var active = data.active_clock || data.clock_active;
    state.sideToMove = (active === 'bottom' || active === 'black' || active === 'b') ? 'b' : 'w';
    applyPgnToState(data.pgn || '');
    setBadge('live', 'EN VIVO');
    renderStatus('Conectado a ScreenCutRelay');
    render();
  }

  function parseClockField(a, b) {
    if (typeof b === 'number' && b > 0) return b;
    if (typeof a === 'number' && a > 0) return a * 1000;
    if (typeof a === 'string') {
      var parts = a.split(':');
      if (parts.length === 2) {
        return (parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10)) * 1000;
      }
      if (/^\d+$/.test(a)) return parseInt(a, 10) * 1000;
    }
    return 0;
  }

  // ------------------------------------------------------------------

  function disconnectAll() {
    if (state.firebaseTimer) {
      clearInterval(state.firebaseTimer);
      state.firebaseTimer = null;
    }
    if (state.socket) {
      try {
        if (state.socket.readyState === 1) {
          state.socket.send(JSON.stringify({
            type: 'leave',
            streamId: el.stream.value.trim(),
            spectatorName: el.name.value.trim() || 'Espectador',
            ts: Date.now()
          }));
        }
        state.socket.close();
      } catch (e) {
        /* ignore */
      }
      state.socket = null;
    }
    state.mode = 'idle';
    state.lastFirebaseKey = '';
  }

  // PGN de la transmisión: descarga, guardado local opcional y análisis con SF.
  function buildPgnFromState() {
    if (!window.Chess) return '';
    try {
      var g = new Chess();
      for (var i = 0; i < state.moves.length; i++) if (!g.move(state.moves[i])) return '';
      g.header('Event', 'B-Chess transmision');
      if (state.whiteName) g.header('White', state.whiteName);
      if (state.blackName) g.header('Black', state.blackName);
      return g.pgn();
    } catch (e) { return ''; }
  }

  function savePgnLocally(pgn) {
    try {
      var KEY = 'bchess-broadcast-pgns';
      var list = JSON.parse(localStorage.getItem(KEY) || '[]');
      list.unshift({ date: new Date().toISOString(), stream: el.stream ? el.stream.value.trim() : '', pgn: pgn });
      localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
    } catch (e) { /* sin almacenamiento: no es crítico */ }
  }

  function showEndOverlay() {
    var ov = document.getElementById('board-overlay');
    if (!ov) return;
    ov.classList.remove('hidden');
    var txt = document.getElementById('overlay-text');
    if (txt) txt.textContent = state.endReason || 'Partida terminada';
    var pl = document.getElementById('overlay-players');
    if (pl) {
      pl.innerHTML =
        '<span class="op white">⚪ ' + escapeHtml(state.whiteName || 'Blancas') + '</span>' +
        '<span class="op vs">vs</span>' +
        '<span class="op black">⚫ ' + escapeHtml(state.blackName || 'Negras') + '</span>';
    }
    var box = document.getElementById('overlay-analysis');
    if (box) box.textContent = '';
  }

  function downloadPgn() {
    var pgn = state.pgn || buildPgnFromState();
    if (!pgn) { if (window.alert) window.alert('Aún no hay PGN de esta transmisión'); return; }
    try {
      var blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'bchess-transmision-' + new Date().toISOString().slice(0, 10) + '.pgn';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
    } catch (e) {}
  }

  function analyzeWithStockfish() {
    var box = document.getElementById('overlay-analysis');
    if (!box) return;
    if (state.analysisWorker) { box.textContent = 'Análisis en curso…'; return; }
    try {
      box.textContent = 'Iniciando Stockfish…';
      var w = new Worker('/js/vendor/stockfish-19-lite-single.js');
      state.analysisWorker = w;
      w.onmessage = function (e) {
        var line = String((e && e.data) || '');
        var mate = line.match(/score mate (-?\d+)/);
        var cp = line.match(/score cp (-?\d+)/);
        var bm = line.match(/^bestmove\s+(\S+)/);
        if (mate) box.textContent = 'Mate en ' + mate[1] + ' — analizando…';
        else if (cp) box.textContent = 'Evaluación: ' + (cp[1] / 100).toFixed(2) + ' — analizando…';
        if (bm) {
          box.textContent += ' · Mejor jugada: ' + bm[1];
          try { w.terminate(); } catch (err) {}
          state.analysisWorker = null;
        }
      };
      w.onerror = function () {
        box.textContent = 'Stockfish no disponible en este equipo.';
        try { w.terminate(); } catch (err) {}
        state.analysisWorker = null;
      };
      w.postMessage('uci');
      w.postMessage('setoption name Threads value 1');
      w.postMessage(state.fen ? ('position fen ' + state.fen) : 'position startpos');
      w.postMessage('go depth 14');
    } catch (e) { box.textContent = 'No se pudo iniciar el análisis en este navegador.'; }
  }

  var btnDownloadPgn = document.getElementById('btn-download-pgn');
  if (btnDownloadPgn) btnDownloadPgn.addEventListener('click', downloadPgn);
  var btnAnalyze = document.getElementById('btn-analyze');
  if (btnAnalyze) btnAnalyze.addEventListener('click', analyzeWithStockfish);

  el.connect.addEventListener('click', function () {
    var firebaseId = params.get('firebase');
    var screencutHost = params.get('screencut');
    if (screencutHost) {
      connectScreenCutRelay(screencutHost);
    } else if (firebaseId) {
      connectFirebase(firebaseId);
    } else {
      connectRelay();
    }
  });

  el.disconnect.addEventListener('click', function () {
    disconnectAll();
    el.connect.classList.remove('hidden');
    el.disconnect.classList.add('hidden');
    setBadge('idle', 'Desconectado');
    renderStatus('—');
  });

  // Arranque automatico con parametros en la URL.
  (function init() {
    var relay = params.get('relay');
    var stream = params.get('stream');
    var name = params.get('name');
    var firebaseId = params.get('firebase');
    var screencutHost = params.get('screencut');
    if (relay) el.relay.value = relay;
    else el.relay.value = DEFAULT_RELAY;
    if (stream) el.stream.value = stream;
    if (name) el.name.value = name;
    el.password.value = params.get('password') || '';
    if (screencutHost) {
      el.subtitle.textContent = 'Transmision ScreenCutRelay · ' + screencutHost;
    } else if (firebaseId) {
      el.subtitle.textContent = 'Transmision ScreenCutRelay · ' + firebaseId;
    }
    render();
    if (stream || firebaseId || screencutHost) el.connect.click();
  })();
})();
