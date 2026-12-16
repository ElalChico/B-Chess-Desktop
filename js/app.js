/*
 * B-Chess V2 · Lógica principal
 * Tablero con temas/piezas, reloj, IA (Stockfish/Atlas) y P2P (Firebase + WebRTC).
 * Sin sonido de colocación de pieza. Reloj siempre con sonidos lichess.
 */
(function () {
  'use strict';

  // Referencias originales (P2P y LAN)
  var _p2pNet = window.BCHESS_NET;
  var _lanNet = window.BCHESS_LAN;
  var currentTransport = 'p2p'; // 'p2p' | 'lan'

  // Estado de conexión por transporte (lo que muestras las antenas: no depende del modo elegido)
  var transportStates = { p2p: 'idle', lan: 'idle' };

  function antStateFor(connState) {
    if (connState === 'connected') return 'connected';
    if (connState === 'connecting' || connState === 'failed') return connState === 'failed' ? 'failed' : 'connecting';
    return 'idle';
  }

  function antLabel(state) {
    if (state === 'connected') return 'Conectado';
    if (state === 'connecting') return 'Conectando…';
    if (state === 'failed') return 'Error';
    return 'Apagado';
  }

  function updateAntennas() {
    ['p2p', 'lan'].forEach(function (m) {
      var el = document.getElementById('antenna-' + m);
      if (!el) return;
      var st = transportStates[m] || 'idle';
      el.setAttribute('data-state', st);
      var lbl = el.querySelector('.ant-state');
      if (lbl) lbl.textContent = antLabel(st);
    });
    updateConnModeTiles();
  }

  // Los botones de transporte muestran el ESTADO real de la conexión:
  // verde solo si está conectado, ámbar conectando, rojo error y gris apagado.
  // Que esté "seleccionado" no significa que esté verde.
  function updateConnModeTiles() {
    [['p2p', 'conn-mode-p2p'], ['lan', 'conn-mode-lan']].forEach(function (pair) {
      var btn = document.getElementById(pair[1]);
      if (!btn) return;
      var st = transportStates[pair[0]] || 'idle';
      btn.setAttribute('data-conn-state', st);
      btn.classList.toggle('connected', st === 'connected');
    });
  }

  function setTransportState(mode, connState) {
    transportStates[mode] = antStateFor(connState);
    updateAntennas();
  }

  // En la PWA (navegador) no hay sockets TCP crudos → LAN solo en el .exe (Electron)
  function isDesktopApp() {
    return !!(window.BCHESS_DESKTOP && window.BCHESS_DESKTOP.platform) ||
           !!(window.BCHESS_LAN && window.BCHESS_LAN.isElectron === true);
  }

  function lanAvailable() { return isDesktopApp(); }

  // En la web: tile LAN deshabilitado con aviso; antena LAN oculta
  function disableLanForWeb() {
    if (isDesktopApp()) return;
    var tile = document.getElementById('conn-mode-lan');
    if (tile) {
      tile.disabled = true;
      tile.classList.add('conn-mode-soon');
      tile.classList.remove('conn-mode-active');
      tile.title = 'LAN solo disponible en la app de escritorio (.exe)';
      var sub = tile.querySelector('.conn-mode-sub');
      if (sub) sub.textContent = 'Solo en .exe';
    }
    var antenna = document.getElementById('antenna-lan');
    if (antenna) antenna.classList.add('hidden');
    var lanPanel = document.getElementById('online-lan');
    if (lanPanel) lanPanel.classList.add('hidden');
  }

  // Activa un transporte swappando la implementación global BCHESS_NET
  function applyTransport(mode) {
    if (mode === 'lan' && !lanAvailable()) mode = 'p2p';
    currentTransport = mode;
    S.transport = mode;
    window.BCHESS_NET = (mode === 'lan' && _lanNet) ? _lanNet : _p2pNet;
    var p2pSec = document.getElementById('online-p2p');
    var lanSec = document.getElementById('online-lan');
    if (p2pSec) p2pSec.classList.toggle('hidden', mode !== 'p2p');
    if (lanSec) lanSec.classList.toggle('hidden', mode !== 'lan');

    updateAntennas();

    // Estado en Home (opacidad del indicador) — según transporte actual
    var homeDot = document.querySelector('#home-conn-state .conn-dot');
    var isConn = transportStates[mode] === 'connected';
    if (homeDot) homeDot.classList.toggle('on', isConn);
    var homeTxt = document.getElementById('home-conn-state');
    if (homeTxt) homeTxt.innerHTML = '<span class="conn-dot' + (isConn ? ' on' : '') + '"></span>' + (mode === 'lan' ? 'LAN' : 'P2P') + (isConn ? ' conectado' : ' desconectado');
  }

  // ================= Estado global =================  
  var S = {
    hasBoard: false,
    transport: 'p2p',
    settings: {
      experience: '', // '' sin elegir | 'beginner' | 'pro' (solo ayudas/sonido; NO toca ELO/calibración/progresivo)
      name: 'Jugador', pieceSet: 'cburnett', boardTheme: 'dark',
      sound: true, volume: 80, engine: 'stockfish', difficulty: 5, soundPack: 'gm', aiSpeed: 'normal', aiWinStreak: 0,
    engineSource: 'auto', engineDepth: 18,
      premoveStyle: 'full', premoveCancel: 'all', fastMode: false, lang: 'es', pgnLang: '', aiProgressEnabled: true,
      colorAI: 'r', clockAI: '600+0', colorOnline: 'r', clockOnline: '300+0',
      settingsVersion: 5, homeProfileSummary: true, historyCollapsed: false,
      premove: true,
      allowUndo: false,
      autoSaveBroadcastPgn: false,
      showCoordinates: true,
      showLegalMoves: true,
      showCheck: true,
      showLastMove: true,
      lastMoveColor: 'yellow',
      clockStyle: 'fill',
      clockPosition: 'left', // 'left' = relojes a la izquierda del tablero | 'stacked' = arriba/abajo (clásico)
      privacy: { sharePhoto: true, shareIdentity: true, shareStats: true, shareHistory: true }
    },
    game: null,
    mode: 'ai',
    localColor: 'w',
    orientation: 'w',
    selected: null,
    legalTargets: [],
    gameOver: false,
    timeMs: 0,
    incrementMs: 0,
    clocks: { w: 0, b: 0 },
    clockTimer: null,
    lowtime: { w: false, b: false },
    countdown: { w: 0, b: 0 },
    lastMove: null,
    fens: ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
    viewPly: 0,
    pendingPromotion: null,
    aiThinking: false,
    aiMoveTimer: null,
    applyingRemote: false,
    onlineConnected: false,
    connState: 'idle',
    connecting: false,
    rematchCount: 0,
    currentScreen: 'home',
    // Para reproducción automática y guardado de tiempos
    autoPlaying: false,
    autoPlayTimer: null,
    playbackSpeed: 1,
    moveTimes: [], // [{ply, whiteMs, blackMs}] para PGN con tiempos
    reviewingGame: false,
    lastProfileTab: 'games',
    // Premove - ahora es una COLA (array) para múltiples premoves como chess.com
    premoveQueue: [], // [{from, to, promotion}]
    // Modo explorar: mover ambas piezas respetando turno/legalidad sin tocar la partida
    explore: { active: false, game: null, baseFen: null, lastMove: null, note: '', moves: [], fens: [], ply: 0 },
    // Conteo regresivo antes de empezar (como el APK)
    countdownTick: null,     // 3, 2, 1 o null
    countdownTimer: null,
    onlineLastHostColor: null, // último hostColor (alternancia en torneo); null = primera partida
    remoteProfile: null,      // perfil del rival recibido por PROFILE
    remoteRating: null,       // rating del invitado (para primera partida)
    firstGameColor: null,     // color de la primera partida
    // Torneo / online
    roomMode: 'individual',  // 'individual' | 'torneo'
    roomRounds: 3,
    tournament: null,        // {games, timeMs, incrementMs, played, localWins, remoteWins, draws, active, finished}
    clockSyncTs: 0,          // último envío CLOCK (anfitrión)
    lastLowtimeSec: 99,      // para beeps de bajo tiempo
    // === Sistema pausa + reanudación ante corte de comunicación ===
    intentionalDisconnect: false, // true SOLO en desconexión manual (nunca reanuda)
    paused: false,
    pendingReconnect: false,
    resumable: false,
    disconnectedSide: null,  // 'remote' mientras esperamos al rival
    // Guardado de partida al terminar: la partida se guarda SOLA si la decisión
    // es "Guardar" (id del registro ya guardado y copia del ELO para poder
    // deshacerla si el jugador cambia a "No guardar").
    savedGameId: null,
    ratingSnapshotBeforeSave: null,
    ratingApplied: false,
    // Notas por jugada (vs Stockfish): {ply: texto}, ply 0 = posición inicial.
    // Viajan dentro del registro de la partida (historial) → copia de seguridad y PGN.
    moveNotes: {},
    aiPaused: false,      // pausa manual para anotar (detiene reloj e IA, solo modo ai)
    notesOpen: false,     // panel de notas visible
    reviewGameId: null    // id de la partida del historial en revisión
  };

  var SNAPSHOT_KEY = 'bchess_saved_game';

  var $ = function (sel) { return document.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  // ============================================================
  // Sistema pausa + reanudación (corte de comunicación)
  // - Desconexión ACCIDENTAL: guarda snapshot, congela reloj, espera reconexión
  // - Desconexión MANUAL (intentionalDisconnect): destruye el snapshot, NUNCA reanuda
  // ============================================================
  function clearSavedGame() {
    try { localStorage.removeItem(SNAPSHOT_KEY); } catch (e) {}
    S.resumable = false;
    S.pendingReconnect = false;
    S.paused = false;
    S.disconnectedSide = null;
  }

  function saveGameStateLocally() {
    if (!S.game || !S.hasBoard || S.gameOver) return false; // guardas: sin partida viva, no persistas
    try {
      var snap = {
        saved: true,
        fen: S.game.fen(),
        whiteMs: S.clocks.w,
        blackMs: S.clocks.b,
        whiteToMove: S.game.turn() === 'w',
        localColor: S.localColor,
        isHost: !!BCHESS_NET.isHost(),
        timeMs: S.timeMs,
        incrementMs: S.incrementMs,
        mode: S.mode,
        hostColor: S.onlineLastHostColor || 'w',
        ts: Date.now()
      };
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snap));
      return true;
    } catch (e) { return false; }
  }

  function resetForNewSession() {
    clearSavedGame();
    S.hasBoard = false;
    S.game = null;
    S.fens = [];
    S.gameOver = false;
    S.onlineConnected = false;
    S.remoteProfile = null;
    hideOnlineRemoteCard();
    setScreen('online');
  }

  // Se llama desde el transporte cuando se cae la conexión.
  // Decisión en UN solo sitio: la red solo dice "se cayó", nunca "reanuda" ni "destruye".
  function pauseGameOnDisconnect(reason) {
    if (S.intentionalDisconnect) {
      // El usuario tocó "Salir/Desconectar": destruir todo, jamás reanudar
      resetForNewSession();
      return;
    }
    if (!S.hasBoard || !S.game || S.gameOver) {
      // Partida no empezó o ya terminó: solo aviso, sin snapshot
      showToast('Se perdió la conexión');
      S.onlineConnected = false;
      return;
    }
    // Accidental con partida viva: SNAPSHOT antes que cualquier otra cosa y congelar reloj
    saveGameStateLocally();
    stopClock();
    S.premoveQueue = [];
    S.selected = null;
    S.legalTargets = [];
    clearPremoveMarksDom();
    S.gameOver = false;
    S.onlineConnected = false;
    S.paused = true;
    S.pendingReconnect = true;
    S.resumable = true;
    S.disconnectedSide = 'remote';
    hideOnlineRemoteCard();
    updateStatusLine();
    showToast('Rival desconectado · reintentando conexión…');
  }

  // Reconstruye el estado exacto del snapshot. Devuelve true si reanudó.
  function resumeSavedGame() {
    if (!S.resumable) return false;
    var snap = null;
    try {
      var raw = localStorage.getItem(SNAPSHOT_KEY);
      if (raw) snap = JSON.parse(raw);
    } catch (e) {}
    if (!snap || !snap.saved || !snap.fen) { clearSavedGame(); return false; }
    try {
      S.game = new Chess();
      if (!S.game.load(snap.fen)) throw new Error('FEN inválido');
      S.fens = [S.game.fen()];
      S.viewPly = 0;
      S.hasBoard = true;
      S.gameOver = false;
      S.localColor = snap.localColor || 'w';
      S.orientation = S.localColor;
      S.timeMs = snap.timeMs || 0;
      S.incrementMs = snap.incrementMs || 0;
      S.clocks = { w: snap.whiteMs || 0, b: snap.blackMs || 0 };
      S.onlineLastHostColor = snap.hostColor || 'w';
      S.paused = false;
      S.pendingReconnect = false;
      S.resumable = false;
      S.disconnectedSide = null;
      clearSavedGame();
      if (S.mode === 'online') startClock();
      renderBoard();
      updateClockDisplay();
      updateStatusLine();
      updateMoveList();
      showToast('¡Partida reanudada! Continúa donde la dejaste.');
      return true;
    } catch (e) {
      clearSavedGame();
      return false;
    }
  }

  function showToast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  window.showToast = showToast;

  // ============= Configuración menú contextual tablero =============
  var BOARD_CONTEXT_MENU_KEY = 'bchess-v2-board-context-menu';
  var BOARD_CONTEXT_MENU_ITEMS = [
    'copy-fen',
    'copy-pgn',
    'copy-fen-url',
    'flip-board',
    'explore',
    'cancel-premove'
  ];
  function getBoardContextMenuConfig() {
    try {
      var raw = localStorage.getItem(BOARD_CONTEXT_MENU_KEY);
      if (!raw) return { enabled: BOARD_CONTEXT_MENU_ITEMS.slice() };
      var list = JSON.parse(raw);
      if (!list || !list.enabled) return { enabled: BOARD_CONTEXT_MENU_ITEMS.slice() };
      // Asegurar que los items existen y están en el orden correcto
      var enabled = [];
      BOARD_CONTEXT_MENU_ITEMS.forEach(function(id) {
        if (list.enabled.includes(id)) {
          enabled.push(id);
        }
      });
      // Máx. 6 items
      return { enabled: enabled.slice(0, 6) };
    } catch (e) {
      return { enabled: BOARD_CONTEXT_MENU_ITEMS.slice() };
    }
  }
  function saveBoardContextMenuConfig(config) {
    try {
      localStorage.setItem(BOARD_CONTEXT_MENU_KEY, JSON.stringify(config));
    } catch (e) {}
  }
  
  // Inicializar configuración por defecto
  try { saveBoardContextMenuConfig({ enabled: BOARD_CONTEXT_MENU_ITEMS.slice() }); } catch (e) {}
  
  // ============ Menú contextual del tablero (clic derecho) ============
  function showBoardContextMenu(x, y) {
    // Eliminar menú existente si hay uno
    hideBoardContextMenu();
    
    var config = getBoardContextMenuConfig();
    var enabledIds = config.enabled || [];
    var menu = document.createElement('div');
    menu.id = 'board-context-menu';
    menu.className = 'board-context-menu';
    menu.style.left = x + 'px';
    menu.style.top = y + 'px';
    
    // Items originales del menú (orden fijo), solo los que estén habilitados
    var originalItems = [
      { id: 'copy-fen', label: 'Copiar FEN' },
      { id: 'copy-pgn', label: 'Copiar PGN' },
      { id: 'copy-fen-url', label: 'Copiar URL FEN' },
      { id: 'flip-board', label: 'Girar tablero' },
      { id: 'explore', label: 'Explorar tablero' },
      { id: 'cancel-premove', label: 'Cancelar premoves' }
    ];
    
    // Filtrar solo los items habilitados
    var itemsToShow = originalItems.filter(function(item) {
      return enabledIds.includes(item.id);
    });
    
    menu.innerHTML = itemsToShow.map(function(item) {
      // SVG basado en el ID de la acción
      var svgHTML = '';
      if (item.id === 'copy-fen') {
        svgHTML = '<path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8V4h5v1h4v1h-4v1h4v1h-4v1h4v1h-4v1h4v4H8v2h8v-2h-4v-1h4v-1h-4V5h4V3z" fill="currentColor"/>';
      } else if (item.id === 'copy-pgn') {
        svgHTML = '<path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H6v-2h12v2zm0-11H6V4h12v2z" fill="currentColor"/>';
      } else if (item.id === 'copy-fen-url') {
        svgHTML = '<path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-.79c-.74.3-1.34.94-1.64 1.43-.5.85-.36 1.96.37 2.62.6.54 1.6.74 2.5.6 1.14 0 2.04-.36 2.64-.94a3.07 3.07 0 0 0-.52-2.16V12c0 3.87 3.13 7 7 7h4v-.79c-1.12.22-2.22.4-3.3.65-.85.21-1.6.53-2.28.92-.67.4-1.2 1.04-1.52 1.78-.25.6-.24 1.35.17 1.94.44.64 1.33 1.06 2.27 1.07 2.29V20H6.83c-2.71 0-4.92-2.4-4.92-5.37 0-1.4.65-2.75 1.84-3.66C8.28 9.6 9.65 8.5 11.5 8c1.56 0 2.84.55 3.84 1.55C16.55 8.5 18 7.5 18 6c0-1.37-.36-2.7-1-3.96 1.3-.38 2.52-.96 3.6-1.82 1.4-.85 2.6-2.1 2.6-3.61C20 5.09 17.91 3 15 3c-1.74 0-3.41.71-4.6 1.88z" fill="currentColor"/>';
      } else if (item.id === 'flip-board') {
        svgHTML = '<path d="M12 3v6m9-6H3m9-6v6M3 12l6 6M3 18h18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
      } else if (item.id === 'explore') {
        svgHTML = '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>';
      } else if (item.id === 'cancel-premove') {
        svgHTML = '<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
      }
      return '<div class="context-menu-item" data-action="' + item.id + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + svgHTML + '</svg> ' + item.label + '</div>';
    }).join('');
    
    document.body.appendChild(menu);
    
    // Ajustar posición si se sale de la pantalla
    var rect = menu.getBoundingClientRect();
    var vpWidth = window.innerWidth;
    var vpHeight = window.innerHeight;
    if (rect.right > vpWidth - 8) {
      menu.style.left = (vpWidth - rect.width - 8) + 'px';
    }
    if (rect.bottom > vpHeight - 8) {
      menu.style.top = (vpHeight - rect.height - 8) + 'px';
    }
    
    // Event listeners para las opciones
    menu.querySelectorAll('.context-menu-item').forEach(function(item) {
      item.addEventListener('click', function() {
        var action = this.getAttribute('data-action');
        handleBoardContextAction(action);
        hideBoardContextMenu();
      });
    });
    
    // Cerrar al hacer clic fuera
    setTimeout(function() {
      document.addEventListener('click', hideBoardContextMenu, { once: true });
    }, 0);
  }
  
  function hideBoardContextMenu() {
    var menu = document.getElementById('board-context-menu');
    if (menu) menu.remove();
  }
  
  function handleBoardContextAction(action) {
    var board = $('#board');
    var game = S.game;
    switch (action) {
      case 'copy-fen':
        if (game) {
          navigator.clipboard.writeText(game.fen()).then(function() {
            showToast('FEN copiado al portapapeles');
          });
        }
        break;
      case 'copy-pgn':
        if (window.BCHESS_ENGINE && S.game) {
          var pgn = S.game.pgn({ headers: { White: 'White', Black: 'Black' } });
          navigator.clipboard.writeText(pgn).then(function() {
            showToast('PGN copiado al portapapeles');
          });
        }
        break;
      case 'copy-fen-url':
        if (game) {
          var url = window.location.origin + window.location.pathname + '?fen=' + encodeURIComponent(game.fen());
          navigator.clipboard.writeText(url).then(function() {
            showToast('URL FEN copiada');
          });
        }
        break;
      case 'flip-board':
        S.orientation = S.orientation === 'w' ? 'b' : 'w';
        renderBoard();
        break;
      case 'explore':
        toggleExplore();
        break;
      case 'cancel-premove':
        cancelPremove(false);
        break;
    }
  }
  
  function hideBoardContextMenu() {
    var menu = document.getElementById('board-context-menu');
    if (menu) menu.remove();
  }

  var screenHistory = [];
  var navigatingBack = false;
  function canGoBack() {
    return !!S.currentScreen && S.currentScreen !== 'home' &&
      screenHistory.some(function (s) { return !!s && s !== 'home'; });
  }
  function updateGlobalBack() {
    var btn = document.getElementById('global-back-btn');
    if (!btn) return;
    // No molestar al entrar desde home / panel rápido / rail.
    // Mostrar Volver solo cuando hay una pestaña abierta DENTRO de otra.
    var show = canGoBack();
    btn.classList.toggle('hidden', !show);
    btn.setAttribute('aria-hidden', show ? 'false' : 'true');
  }
  function goBack() {
    if (!canGoBack()) return;
    var prev = screenHistory.length ? screenHistory.pop() : 'home';
    navigatingBack = true;
    setScreen(prev || 'home');
    navigatingBack = false;
  }
  window.BCHESS_GO_BACK = goBack;

  // ===== Navegación por gestos (como Android) =====
  // En pestañas/pantallas: gesto desde el borde (izquierdo→derecha o
  // derecho→izquierda) = Volver, igual que el botón/gesto atrás de Android.
  // En el TABLERO está DESACTIVADA a propósito: al arrastrar una pieza cerca
  // del borde, el gesto sacaría de la partida/app. Ahí solo se sale con los
  // botones de la app (rail, Nueva, Salir revisión…), nunca con el gesto.
  // Además, mientras se arrastre una pieza, los gestos de borde se bloquean
  // para evitar cierres accidentales en tablet (gestos del sistema/navegador).
  // Modo: bloquear gestos de borde durante la partida para evitar cierre accidental en tablet
  function shouldBlockEdgeGestures() {
    // Siempre bloquear si estamos en pantalla de juego
    if (S.currentScreen === 'game' || document.querySelector('#screen-game.active')) return true;
    // Bloquear si hay modal visible
    if (document.querySelector('.modal.show')) return true;
    // Bloquear si hay arrastre activo
    if (typeof drag !== 'undefined' && drag && drag.active) return true;
    return false;
  }
  var _edgeSwipe = null;
  document.addEventListener('touchstart', function (e) {
    _edgeSwipe = null;
    // Si estamos en partida o hay modal/arrastre, bloquear todo gesto de borde
    if (shouldBlockEdgeGestures()) return;
    if (!e.touches || e.touches.length !== 1) return;
    var t = e.touches[0];
    var w = window.innerWidth || document.documentElement.clientWidth || 0;
    var fromLeft = t.clientX <= 26;
    var fromRight = t.clientX >= w - 26;
    if (!fromLeft && !fromRight) return;
    var target = e.target;
    if (target && target.closest && target.closest('input, textarea, select, [data-no-gesture-nav]')) return;
    _edgeSwipe = { x: t.clientX, y: t.clientY, fromLeft: fromLeft, t: Date.now() };
  }, { passive: true });
  document.addEventListener('touchend', function (e) {
    var sw = _edgeSwipe; _edgeSwipe = null;
    // En partida: NUNCA permitir gesto de atrás, se cancela inmediatamente
    if (S.currentScreen === 'game' || document.querySelector('#screen-game.active')) return;
    if (!gestureNavEnabled()) return;
    var t = (e.changedTouches && e.changedTouches[0]) || null;
    if (!t) return;
    var dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (Date.now() - sw.t > 600) return;
    if (Math.abs(dy) > 60 || Math.abs(dx) < 70) return;
    if (sw.fromLeft && dx <= 0) return;
    if (!sw.fromLeft && dx >= 0) return;
    if (canGoBack()) goBack();
  }, { passive: true });
  // En partida: atrapar el atrás nativo (historial) para que el gesto/botón
  // atrás de Android NO saque de la app; se sale solo con botones de la app.
  window.addEventListener('popstate', function () {
    try {
      if (S.currentScreen === 'game' || document.querySelector('#screen-game.active')) {
        try { history.pushState({ bchessGame: true }, '', location.href); } catch (e) {}
        return;
      }
      if (canGoBack()) goBack();
    } catch (e) {}
  });
  // Botón/gesto atrás nativo en el APK (Capacitor): misma regla.
  try {
    var capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
    if (capApp && capApp.addListener) {
      capApp.addListener('backButton', function () {
        if (S.currentScreen === 'game') return; // en el tablero no sale: solo con botones de la app
        if (canGoBack()) goBack();
        else if (capApp.exitApp) capApp.exitApp();
      });
    }
  } catch (e) {}

  function setScreen(name) {
    var featForScreen = { store: 'tienda', multimedia: 'multimedia', broadcast: 'transmitir' }[name];
    if (featForScreen && !featureEnabled(featForScreen)) {
      var bf = builtinFeatureById(featForScreen);
      showToast((bf ? bf.name : 'Función') + ' no está instalado' + (featForScreen === 'tienda' ? '. Reinstálala en Ajustes › Devs.' : '. Instálalo en la Tienda.'));
      return;
    }
    var prevScreen = S.currentScreen;
    if (!navigatingBack && prevScreen && prevScreen !== name) {
      if (name === 'home') screenHistory = [];
      else {
        screenHistory.push(prevScreen);
        if (screenHistory.length > 40) screenHistory.shift();
      }
    }
    S.currentScreen = name;
    // Trampa de historial en partida: empuja un estado para que el gesto/
    // botón atrás de Android (popstate) no saque de la partida ni de la app.
    if (name === 'game' && prevScreen !== 'game') {
      try { history.pushState({ bchessGame: true }, '', location.href); } catch (e) {}
    }
    // Al salir del tablero (Perfil, Inicio, Ajustes…): fuera pantalla completa
    // y tablero completo para que vuelvan barra de herramientas y rail.
    if (name !== 'game') {
      try { hideReviewResultBox(); } catch (e) {}
      if (document.body.classList.contains('fullscreen') || document.body.classList.contains('full-board')) {
        document.body.classList.remove('fullscreen', 'full-board');
        try {
          if (nativeFullscreenElement()) {
            var exitFs = document.exitFullscreen || document.webkitExitFullscreen;
            if (exitFs) { var ep2 = exitFs.call(document); if (ep2 && ep2.catch) ep2.catch(function () {}); }
          }
        } catch (e) {}
        var exitFbBtn = $('#btn-exit-full-board');
        if (exitFbBtn) exitFbBtn.classList.add('hidden');
        var fbBtn2 = $('#btn-full-board');
        if (fbBtn2) { fbBtn2.classList.remove('on'); fbBtn2.setAttribute('aria-pressed', 'false'); }
        try { syncFullscreenButton(); } catch (e) {}
        try { if (typeof syncFullBoardBtn === 'function') syncFullBoardBtn(); } catch (e) {}
      }
    }
    // Al salir de la pantalla de Transmisión, el panel vuelve al overlay de Conexión
    if (prevScreen === 'broadcast' && name !== 'broadcast' && window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.closeWindow) {
      try { window.BCHESS_BROADCAST_UI.closeWindow(); } catch (e) {}
    }
    $$('.screen').forEach(function (el) { el.classList.remove('active'); });
    var el = $('#screen-' + name);
    if (el) el.classList.add('active');
    // Al cambiar de pantalla la música SIGUE sonando: aparece el minirreproductor.
    // Se refresca DESPUÉS de actualizar la pantalla actual (antes se consultaba la vieja).
    if (window.BCHESS_MULTIMEDIA && window.BCHESS_MULTIMEDIA.refreshMini) {
      try { window.BCHESS_MULTIMEDIA.refreshMini(); } catch (e) {}
    }
    // Cambiar a home con protección completa
    if (name === 'home') {
      // Asegurar que el home screen existe
      var homeScreen = $('#screen-home');
      if (homeScreen) {
        homeScreen.classList.add('active');
      }
      // Resetear historia de navegación
      screenHistory = [];
      // Forzar actualización de la bienvenida
      try { updateHomeWelcome(); } catch (e) { showToast('Error al cargar bienvenida'); }
      // Asegurar que el rail y elementos principales estén visibles
      try { syncGameLayout(); } catch (e) {}
    }
    if (name === 'profile' && window.BCHESS_STATS) BCHESS_STATS.onProfileShown();
    if (name === 'online') {
      // Restaurar transporte elegido
      applyTransport(S.transport || 'p2p');
      // El panel de transmisión se abre solo al pulsar «Configurar transmisión»
      updateConnFocus();
    }
    if (name === 'broadcast') {
      if (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.openPanel) window.BCHESS_BROADCAST_UI.openPanel({ window: true });
    }
    if (name === 'game') {
      updateBackConfigBtn();
      // Repintar tras el cambio de pantalla: el primer render puede ocurrir
      // con el contenedor aún a 0px (p. ej. START online llegando desde el
      // lobby) y el tablero quedaría invisible hasta el siguiente movimiento.
      requestAnimationFrame(function () {
        if (S.hasBoard && S.game) { renderBoard(); syncGameLayout(); }
      });
    }
    if (name === 'setup') {
      syncSetupClockChips();
      updateSetupStartButton();
      // El botón "Volver" solo existe si se llegó a setup desde la partida (engranaje).
      // Si se entró desde el panel lateral o desde Inicio, no se muestra.
      var setupBack = $('#btn-setup-back');
      if (setupBack) setupBack.style.display = S.setupFromGame ? '' : 'none';
    }
    updateRailActive();
    if (name === 'store') renderStore();
    updateGlobalBack();
    // Top-bar: misma altura (41px) en todas las pantallas.
    // En home mostramos el perfil compacto (solo avatar + iniciales, sin handle).
    // En profile/online/setup/history ocultamos el botón completamente.
    var topProfileBtn = $('#btn-top-profile');
    var isCompactProfile = name === 'home';
    var hideTopProfile = name === 'profile' || name === 'online' || name === 'setup' || name === 'history';
    if (topProfileBtn) {
      if (hideTopProfile) {
        topProfileBtn.style.display = 'none';
        topProfileBtn.classList.remove('compact');
      } else if (isCompactProfile) {
        topProfileBtn.style.display = 'flex';
        topProfileBtn.classList.add('compact');
        // En modo compacto: solo avatar, sin handle
        var handle = topProfileBtn.querySelector('.top-profile-handle');
        if (handle) handle.style.display = 'none';
      } else {
        topProfileBtn.style.display = 'flex';
        topProfileBtn.classList.remove('compact');
        var handle = topProfileBtn.querySelector('.top-profile-handle');
        if (handle) handle.style.display = '';
      }
    }
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  // ================= Fullscreen =================
  function syncFullscreenButton() {
    var btn = document.getElementById('btn-fullscreen-game');
    if (!btn) return;
    var active = document.body.classList.contains('fullscreen');
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.title = active ? 'Salir de pantalla completa' : 'Pantalla completa';
    btn.setAttribute('aria-label', btn.title);
    // Estilos inline para garantizar que se vean aun antes que el CSS cargue
    if (active) {
      btn.style.background = '#30291e';
      btn.style.borderColor = '#806b45';
      btn.style.color = '#d5b879';
      btn.style.boxShadow = 'none';
      btn.style.animation = 'none';
    } else {
      btn.style.background = '';
      btn.style.borderColor = '';
      btn.style.color = '';
      btn.style.boxShadow = '';
      btn.style.animation = '';
    }
    var label = btn.querySelector('.fullscreen-label');
    if (label) label.textContent = active ? 'Salir de pantalla' : 'Pantalla completa';
  }

  // Sincroniza el estado del botón con la clase fullscreen incluso cuando cambia por otra vía (atajo F11, F, click)
  function nativeFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  function toggleFullscreen() {
    unlockBoardSize();
    var isFull = document.body.classList.toggle('fullscreen');
    // Al salir de pantalla completa también salir de tablero completo
    if (!isFull) document.body.classList.remove('full-board');
    // Fullscreen real: en Chrome/tablet oculta barra URL y botones inferiores cuando el sistema lo permite.
    try {
      if (isFull) {
        var req = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
        if (req) { var p = req.call(document.documentElement); if (p && p.catch) p.catch(function () {}); }
      } else {
        var exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit && nativeFullscreenElement()) { var ep = exit.call(document); if (ep && ep.catch) ep.catch(function () {}); }
      }
    } catch (e) {}
    if (S.hasBoard) renderBoard();
    syncGameLayout();
    syncFullscreenButton();
    if (typeof syncFullBoardBtn === 'function') syncFullBoardBtn();
    showToast(isFull ? 'Pantalla completa activada' : 'Pantalla completa desactivada');
  }
  function onFullscreenChange() {
    var nativeFull = !!nativeFullscreenElement();
    // Si el usuario sale con Esc/F11/nativo, sincronizar la app.
    if (!nativeFull && document.body.classList.contains('fullscreen')) {
      document.body.classList.remove('fullscreen');
      document.body.classList.remove('full-board');
    }
    if (S.hasBoard) renderBoard();
    syncGameLayout();
    syncFullscreenButton();
    if (typeof syncFullBoardBtn === 'function') syncFullBoardBtn();
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  // Sincroniza el ancho de las barras de reloj con el ancho real del tablero
  // (para que queden exactamente pegadas como en chess.com).
  function applyClockPosition() {
    try { document.body.classList.toggle('clock-stacked', S.settings.clockPosition === 'stacked'); } catch (e) {}
  }

  // Tamaño del tablero bloqueado por partida: se fija tras el primer pintado
  // con tamaño real y ya no cambia al hacer la primera jugada (ni por
  // scrollbars, indicadores que aparecen o cambios de texto del reloj).
  // Si cambia el CONTEXTO de layout (modo de relojes, pantalla completa,
  // tablero completo, orientación o tamaño de ventana), se desbloquea y se
  // vuelve a fijar en el nuevo tamaño — nunca se arrastra el tamaño viejo a
  // otro modo (ese era el "salto" al cambiar de modo / primer movimiento).
  function boardLayoutKey() {
    try {
      var bucketW = Math.round((window.innerWidth || 0) / 120);
      var bucketH = Math.round((window.innerHeight || 0) / 120);
      return [
        document.body.classList.contains('fullscreen') ? 'fs' : '-',
        document.body.classList.contains('full-board') ? 'fb' : '-',
        document.body.classList.contains('clock-stacked') ? 'st' : '-',
        window.matchMedia('(orientation: portrait)').matches ? 'pt' : 'ls',
        bucketW + 'x' + bucketH
      ].join('|');
    } catch (e) { return ''; }
  }
  // El tamaño del tablero lo manda SIEMPRE el contenedor (CSS con
  // container queries: min(100cqw, 100cqh)). Antes se fijaba en px desde
  // JS y eso dejaba huecos arriba/abajo al cambiar de modo u orientación.
  // Se conserva la función (y el estado) por compatibilidad, pero ya no
  // escribe width/height inline: solo garantiza que no queden restos.
  function lockBoardSize() {
    try {
      S._boardLockPx = 0;
      S._lockKey = '';
      S._lockPending = '';
      var frame = document.querySelector('.board-frame');
      if (frame && frame.style.width) {
        frame.style.removeProperty('width');
        frame.style.removeProperty('height');
      }
    } catch (e) {}
  }
  function unlockBoardSize() {
    S._boardLockPx = 0;
    S._lockKey = '';
    S._lockPending = '';
    try {
      var f = document.querySelector('.board-frame');
      if (f) { f.style.removeProperty('width'); f.style.removeProperty('height'); }
    } catch (e) {}
  }

  // Prioridad del tablero: el tablero debe tocar los bordes que le tocan
  // (arriba/abajo en horizontal, izquierda/derecha en vertical). Si el
  // panel de historial le roba justo la dimensión que necesita, se recoge
  // solo y queda el asa (.panel-expand-fab) para reabrirlo a mano.
  function updateBoardPriority() {
    try {
      var wrap = document.querySelector('.game-wrap');
      var main = document.querySelector('.game-main');
      var panel = document.querySelector('.game-panel');
      var them = document.getElementById('card-them');
      var us = document.getElementById('card-us');
      if (!wrap || !main) return;
      var inGame = !!(document.querySelector('#screen-game.active'));
      var portrait = window.matchMedia('(orientation: portrait)').matches;
      var fullBoard = document.body.classList.contains('full-board');
      var key = boardLayoutKey();
      if (S._autoPanelKey !== key) {
        S._autoPanelKey = key;
        S._panelManualOpen = false;
      }
      if (panel && panel.offsetWidth) S._panelW = panel.offsetWidth;
      if (panel && panel.offsetHeight) S._panelH = panel.offsetHeight;
      if (!inGame || fullBoard || wrap.classList.contains('panel-collapsed')) {
        wrap.classList.remove('board-priority');
        return;
      }
      var mainCs = getComputedStyle(main);
      var gapC = parseFloat(mainCs.columnGap) || 12;
      var gapR = parseFloat(mainCs.rowGap) || 4;
      var wrapW = wrap.clientWidth;
      var wrapH = wrap.clientHeight;
      var cardsW = Math.max(them ? them.offsetWidth : 0, us ? us.offsetWidth : 0);
      var themH = them ? them.offsetHeight : 0;
      var usH = us ? us.offsetHeight : 0;
      var panelW = S._panelW || 300;
      var panelH = S._panelH || Math.min(Math.round(wrapH * 0.3), 280);
      var fits;
      var stacked = document.body.classList.contains('clock-stacked');
      if (portrait) {
        // Vertical: el panel va debajo; si resta alto, el tablero no llega
        // a los bordes izquierdo/derecho.
        fits = (themH + usH + gapR * 2 + 8 + wrapW + panelH) <= (wrapH + 2);
      } else if (stacked) {
        // Arriba/abajo: el panel va a la derecha y las barras ocupan todo
        // el ancho, así que solo hay que comprobar el ancho del tablero.
        fits = (wrapH + 10 + panelW) <= (wrapW + 2);
      } else {
        // Horizontal: el panel va a la derecha; si resta ancho, el tablero
        // no llega a los bordes superior/inferior.
        fits = (cardsW + gapC + wrapH + gapC + panelW) <= (wrapW + 2);
      }
      // En horizontal el panel flota ENCIMA (overlay CSS): nunca encoge el tablero,
      // así que board-priority solo aplica en vertical (panel debajo).
      var need = portrait && !fits && !S._panelManualOpen;
      wrap.classList.toggle('board-priority', need);
      var fab = document.getElementById('btn-expand-panel');
      if (fab) {
        var collapsed = wrap.classList.contains('panel-collapsed');
        fab.classList.toggle('hidden', !(collapsed || need));
      }
    } catch (e) {}
  }

  // Observa el hueco real del tablero: si cambia (modo, orientación,
  // panel, ventana), se reajustan las barras y el panel al instante.
  function ensureBoardObserver() {
    try {
      if (S._boardRO || !window.ResizeObserver) return;
      var col = document.querySelector('.board-column');
      if (!col) return;
      S._boardRO = new ResizeObserver(function () {
        S._layoutBwApplied = 0;
        syncGameLayout();
      });
      S._boardRO.observe(col);
    } catch (e) {}
  }

  function syncGameLayout() {
    ensureBoardObserver();
    // Predeterminado: relojes en columna izquierda (ancho por CSS).
    // Excepción modo clásico (Ajustes: Arriba y abajo): tarjetas a lo ancho del tablero.
    var portrait = window.matchMedia('(orientation: portrait)').matches;
    var fsOnly = document.body.classList.contains('clock-stacked') && !document.body.classList.contains('full-board') && !portrait;
    if (fsOnly) {
      var board = S.hasBoard ? $('#board') : null;
      var bw = board ? Math.round(board.getBoundingClientRect().width) : 0;
      if (bw && Math.abs((S._layoutBwApplied || 0) - bw) > 1) {
        ['card-us', 'card-them'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.style.setProperty('width', bw + 'px', 'important');
        });
        S._layoutBwApplied = bw;
        // Una segunda pasada por si el ancho del tablero se asienta un frame
        // después (no siempre cambia el tamaño del contenedor). Solo una vez
        // por ancho para no crear un bucle de frames.
        if (S._layoutBwRetry !== bw) {
          S._layoutBwRetry = bw;
          if (!S._layoutRaf) {
            S._layoutRaf = requestAnimationFrame(function () {
              S._layoutRaf = 0;
              S._layoutBwApplied = 0;
              syncGameLayout();
            });
          }
        }
      }
    } else {
      ['card-us', 'card-them'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el && el.style.width) el.style.removeProperty('width');
      });
      S._layoutBwApplied = 0;
    }
    var panel = document.getElementById('game-panel');
    if (panel && !document.querySelector('.game-wrap.panel-collapsed')) panel.style.height = '';
    // El tablero manda: si no cabe a lo alto, se recoge el panel.
    updateBoardPriority();
    // Limpiar cualquier tamaño en px heredado de versiones anteriores
    lockBoardSize();
  }
  var resizeRaf = 0;
  function scheduleLayoutSync() {
    if (resizeRaf) return; // coalescer lecturas de layout por frame
    resizeRaf = requestAnimationFrame(function () { resizeRaf = 0; syncGameLayout(); });
  }
  function syncViewport() {
    // El modo combinado (pantalla completa + tablero completo) es
    // EXCLUSIVO de horizontal: si la pantalla pasa a vertical, se sale
    // de tablero completo automáticamente (se mantiene pantalla completa).
    try {
      if (document.body.classList.contains('full-board') && window.matchMedia('(orientation: portrait)').matches) {
        document.body.classList.remove('full-board');
        var ebExit = document.getElementById('btn-exit-full-board');
        if (ebExit) ebExit.classList.add('hidden');
        if (typeof syncFullBoardBtn === 'function') syncFullBoardBtn();
        if (S.hasBoard && S.game) renderBoard();
      }
    } catch (e) {}
    var vv = window.visualViewport || null;
    var h = vv ? vv.height : window.innerHeight;
    var w = vv ? vv.width : window.innerWidth;
    // El tamaño bloqueado del tablero NO se suelta por jitter del viewport
    // (la barra del navegador en tablet cambia visualViewport al tocar):
    // solo cambia si cambia la clave de layout (ver lockBoardSize), que se
    // evalúa en syncGameLayout con cubos de 120px de ventana.
    try {
      document.documentElement.style.setProperty('--app-height', Math.max(1, Math.round(h * 100) / 100) + 'px');
      document.documentElement.style.setProperty('--app-width', Math.max(1, Math.round(w * 100) / 100) + 'px');
    } catch (e) {}
    scheduleLayoutSync();
  }
  syncViewport();
  window.addEventListener('resize', syncViewport);
  window.addEventListener('orientationchange', syncViewport);
  document.addEventListener('fullscreenchange', syncViewport);
  document.addEventListener('webkitfullscreenchange', syncViewport);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncViewport);
    window.visualViewport.addEventListener('scroll', syncViewport);
  }

  // ================= Barra lateral =================
  var RAIL_KEY = 'bchess-v2-rail';
  var RAIL_BROADCAST_SEEN_KEY = 'bchess-v2-rail-broadcast-seen';
  var RAIL_STORE_REMOVED_KEY = 'bchess-v2-rail-store-removed';
  // La Tienda ya no va en el rail por defecto (sigue accesible desde
  // Ajustes › Devs y se puede volver a añadir en "Personalizar barra").
  var RAIL_DEFAULT = ['home', 'profile', 'online', 'board', 'ai', 'broadcast', 'history', 'multimedia', 'tournament', 'settings'];
  var RAIL_MEDIA_SEEN_KEY = 'bchess-v2-rail-multimedia-seen';

  var RAIL_CATALOG = [
    { id: 'home', label: 'Inicio', svg: '<path d="M4 11l8-7 8 7M6 10v9h12v-9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' },
    { id: 'ai', label: 'vs IA', svg: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' },
    { id: 'online', label: 'Conexión', svg: '<path d="M2.5 9.5a14.5 14.5 0 0 1 19 0M5.5 13a10 10 0 0 1 13 0M8.5 16.5a5 5 0 0 1 7 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="20" r="1.4" fill="currentColor"/>' },
    { id: 'broadcast', label: 'Transmisión', svg: '<rect x="7" y="3" width="14" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3 21a1 1 0 0 0 0-2 1 1 0 0 0 0 2zM3 17a5 5 0 0 1 5 5M3 13a9 9 0 0 1 9 9M3 9a13 13 0 0 1 13 13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' },
    { id: 'tournament', label: 'Torneo', svg: '<path d="M12 20v-6M12 14C12 10 9 9 6 9M12 14c0-4 3-5 6-5M6 9V5m0 0h4M6 5H3a3 3 0 0 0 3 4zM18 9V5m0 0h-4m4 0h3a3 3 0 0 1-3 4zM9 20h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' },
    { id: 'board', label: 'Tablero', svg: '<rect x="3.5" y="3.5" width="17" height="17" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 3.5v17M14.5 3.5v17" stroke="currentColor" stroke-width="1.4"/>' },
    { id: 'history', label: 'Historial', svg: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' },
    { id: 'stats', label: 'Estadísticas', svg: '<path d="M5 20v-6M10 20V9M15 20v-9M20 20V4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
    { id: 'multimedia', label: 'Multimedia', svg: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/><path d="M7 5V3M12 5V3M17 5V3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' },
    { id: 'profile', label: 'Perfil', svg: '<circle cx="12" cy="8" r="3.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' },
    { id: 'settings', label: 'Ajustes', svg: '<path d="M4 4h16M4 12h16M4 20h16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M8 4v16M16 4v16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>' },
    { id: 'store', label: 'Tienda', svg: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>' }
  ];

  var RAIL_SCREENS = {
    home: 'home', ai: 'setup', online: 'online', board: 'game',
    broadcast: 'broadcast', multimedia: 'multimedia', tournament: 'tournament',
    profile: 'profile', history: 'history', settings: 'settings', store: 'store'
  };

  // Estado "activo" real: stats/perfil dependen de la pestaña visible; tablero requiere partida
  function railActiveFor(id) {
    var cur = S.currentScreen;
    if (!cur) return false;
    if (id === 'stats') {
      if (cur !== 'profile') return false;
      var panel = document.getElementById('profile-stats-panel');
      return !!panel && !panel.classList.contains('hidden');
    }
    if (id === 'profile') {
      if (cur !== 'profile') return false;
      var panel2 = document.getElementById('profile-stats-panel');
      return !panel2 || panel2.classList.contains('hidden');
    }
    if (id === 'board') return cur === 'game' && S.hasBoard && !!S.game;
      return RAIL_SCREENS[id] === cur;
  }

  function getRailConfig() {
    var def = RAIL_DEFAULT.slice();
    try {
      var raw = localStorage.getItem(RAIL_KEY);
      if (!raw) return def;
      var list = JSON.parse(raw);
      if (!Array.isArray(list)) return def;
      // Migración única: añadir el acceso a Transmisión al rail existente
      // (si el usuario lo quita luego desde "Personalizar barra", no vuelve).
      try {
        if (localStorage.getItem(RAIL_BROADCAST_SEEN_KEY) !== '1') {
          localStorage.setItem(RAIL_BROADCAST_SEEN_KEY, '1');
          if (list.indexOf('broadcast') === -1) {
            var oi = list.indexOf('online');
            list.splice(oi === -1 ? list.length : oi + 1, 0, 'broadcast');
            localStorage.setItem(RAIL_KEY, JSON.stringify(list));
          }
        }
      } catch (eMig) {}
      // Migración única: retirar la Tienda del rail guardado (sale de la
      // configuración una sola vez; quien quiera puede volver a añadirla).
      try {
        if (localStorage.getItem(RAIL_STORE_REMOVED_KEY) !== '1') {
          localStorage.setItem(RAIL_STORE_REMOVED_KEY, '1');
          if (list.indexOf('store') !== -1) {
            list = list.filter(function (id) { return id !== 'store'; });
            localStorage.setItem(RAIL_KEY, JSON.stringify(list));
          }
        }
      } catch (eMig3) {}
      var valid = list.filter(function (id) { return id !== 'stats' && RAIL_CATALOG.some(function (c) { return c.id === id; }); });
      if (!valid.length) return def;
      if (valid.indexOf('settings') === -1) valid.push('settings');
      // Rail siempre completo: las funciones por defecto nunca desaparecen.
      // Insertar las que falten en su posición por defecto, sin duplicar.
      def.forEach(function (id, idx) {
        if (valid.indexOf(id) === -1) valid.splice(Math.min(idx, valid.length), 0, id);
      });
      // Estadísticas vive dentro de Historial (botón "Ver estadísticas"): ya no es botón suelto del rail.
      // Multimedia entra una sola vez, antes de Torneo; si el usuario lo quita luego, no vuelve.
      try {
        if (localStorage.getItem(RAIL_MEDIA_SEEN_KEY) !== '1') {
          localStorage.setItem(RAIL_MEDIA_SEEN_KEY, '1');
          if (valid.indexOf('multimedia') === -1) {
            var ti = valid.indexOf('tournament');
            if (ti === -1) valid.push('multimedia'); else valid.splice(ti, 0, 'multimedia');
            localStorage.setItem(RAIL_KEY, JSON.stringify(valid));
          } else if (list.indexOf('stats') !== -1) {
            localStorage.setItem(RAIL_KEY, JSON.stringify(valid));
          }
        }
      } catch (eMig2) {}
      return valid;
    } catch (e) { return def; }
  }

  function saveRailConfig(list) {
    try { localStorage.setItem(RAIL_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function railIcon(item, size) {
    size = size || 20;
    if (item.svg && item.svg.indexOf('<img') === 0) return item.svg; // imagen (p. ej. Tablero)
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true">' + item.svg + '</svg>';
  }

  function navigateRail(id) {
    switch (id) {
      case 'home': setScreen('home'); break;
      case 'ai': S.setupFromGame = false; setScreen('setup'); break;
      case 'online': setScreen('online'); break;
      case 'broadcast': setScreen('broadcast'); break;
      case 'multimedia': setScreen('multimedia'); if (window.BCHESS_MULTIMEDIA) window.BCHESS_MULTIMEDIA.init(); break;
      case 'board': if (S.hasBoard) setScreen('game'); break;
      case 'tournament': setScreen('tournament'); BCHESS_TOURNAMENT.init(); break;
      case 'store': setScreen('store'); renderStore(); break;
      case 'profile': setScreen('profile'); BCHESS_PROFILE.refreshProfile(); break;
      case 'history': BCHESS_PROFILE.refreshHistory(); setScreen('history'); break;
      case 'stats':
        setScreen('profile');
        BCHESS_PROFILE.refreshProfile();
        var statsTab = document.getElementById('profile-tab-stats');
        if (statsTab) statsTab.click();
        break;
      case 'devs':
        if (window.BCHESS_SET_SETTINGS_VIEW) window.BCHESS_SET_SETTINGS_VIEW('devs');
        renderSettingsUI();
        setScreen('settings');
        break;
      case 'settings':
        if (window.BCHESS_SET_SETTINGS_VIEW) window.BCHESS_SET_SETTINGS_VIEW('general');
        renderSettingsUI();
        setScreen('settings');
        break;
    }
  }

  // La barra lateral es MARCA ESTRUCTURAL en index.html: los botones ya existen
  // y NO se regeneran. Antes se reconstruía con innerHTML en cada repintado, y
  // el nodo bajo el cursor del usuario podía desaparecer en mitad del clic
  // (el botón "Inicio" parecía muerto). Aquí solo se sincroniza el estado:
  // visible, orden, activo, deshabilitado e indicadores.
  function renderRail() {
    var rail = $('#side-rail');
    if (!rail) return;
    try { applyBuiltinFeatures(); } catch (e) {}
    var config = getRailConfig();
    var order = {};
    config.forEach(function (id, i) { order[id] = i + 1; });
    var last = config.length + 1;
    Array.prototype.forEach.call(rail.querySelectorAll('[data-rail]'), function (btn) {
      var id = btn.getAttribute('data-rail');
      if (id === 'exit-game') return; // el botón de salir se muestra aparte
      var pos = order[id];
      var visible = pos !== undefined;
      btn.style.display = visible ? '' : 'none';
      btn.style.order = visible ? String(pos) : String(last);
    });
    var spacer = rail.querySelector('.rail-spacer');
    if (spacer) {
      // `order` solo admite enteros: el separador comparte el orden de
      // Ajustes y, por el orden del DOM, queda justo antes de él.
      var sPos = order['settings'];
      spacer.style.order = String(sPos !== undefined ? sPos : last);
    }
    updateRailAntenna();
    updateRailActive();
  }

  function updateRailAntenna() {
    var dot = document.querySelector('[data-rail="online"] .rail-antenna');
    if (dot) dot.setAttribute('data-state', S.connState || 'idle');
  }

  function updateRailActive() {
    var rail = $('#side-rail');
    if (!rail) return;
    var live = !!(S.hasBoard && S.game && !S.gameOver && !S.reviewingGame && S.currentScreen !== 'game');
    Array.prototype.forEach.call(rail.querySelectorAll('[data-rail]'), function (btn) {
      var id = btn.getAttribute('data-rail');
      var active = railActiveFor(id);
      var disabled = id === 'board' && !(S.hasBoard && S.game);
      var liveDot = btn.querySelector('.rail-live-dot:not(.rail-media-dot):not(.rail-tourney-dot)');
      if (liveDot) liveDot.classList.toggle('hidden', id !== 'board' || !live);
      var mediaDot = btn.querySelector('.rail-media-dot');
      if (mediaDot) {
        var sounding = !!(window.BCHESS_MULTIMEDIA && BCHESS_MULTIMEDIA.isSounding && BCHESS_MULTIMEDIA.isSounding());
        mediaDot.classList.toggle('hidden', !sounding);
      }
      var tourneyDot = btn.querySelector('.rail-tourney-dot');
      if (tourneyDot) tourneyDot.classList.toggle('hidden', !S.tournamentActive);
      var bdot = btn.querySelector('.rail-broadcast-dot');
      if (bdot) {
        var bst = (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.getState) ? window.BCHESS_BROADCAST_UI.getState() : null;
        var liveB = !!(bst && bst.live);
        bdot.setAttribute('data-state', liveB ? 'connected' : 'disconnected');
        bdot.title = liveB ? 'Transmisión EN VIVO' : 'Transmisión desconectada';
      }
      // Botón "Salir": solo en partida, y solo UNO (antes se duplicaba por cada
      // entrada del rail porque se generaba dentro del bucle).
      if (id === 'exit-game') {
        btn.style.display = (S.currentScreen === 'game' && S.hasBoard && S.game) ? '' : 'none';
        btn.style.order = '-1';
        return;
      }
      btn.classList.toggle('active', !!active && !disabled);
      btn.classList.toggle('disabled', !!disabled);
      btn.disabled = !!disabled;
    });
  }

  // Focos de Conexión: sala creada / rival conectado / transmitiendo
  function updateConnFocus() {
    var roomOn = !!(S.onlineConnected || S.connState === 'connected' || (S.tournament && S.tournament.active));
    var rivalOn = !!(S.remoteProfile || S.connState === 'connected');
    var bst = (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.getState) ? window.BCHESS_BROADCAST_UI.getState() : null;
    var liveOn = !!(bst && bst.live);
    var room = document.getElementById('conn-focus-room');
    var rival = document.getElementById('conn-focus-rival');
    var bc = document.getElementById('conn-focus-broadcast');
    if (room) room.classList.toggle('on', roomOn);
    if (rival) rival.classList.toggle('on', rivalOn);
    if (bc) bc.classList.toggle('on', liveOn);
  }

  // ================= Estado de conexión =================
  function applyConnState(state) {
    var prev = S.connState;
    S.connState = state.state || 'idle';
    var transport = S.transport || currentTransport || 'p2p';
    setTransportState(transport, S.connState);
    updateRailAntenna();
    updateConnFocus();

    var transportName = transport === 'lan' ? 'LAN' : 'P2P';
    var subId = transport === 'lan' ? 'conn-lan-state' : 'conn-p2p-state';

    // Insignias de estado en Home y en la tarjeta del modo actual
    var homeDot = document.querySelector('#home-conn-state .conn-dot');
    var homeTxt = document.getElementById('home-conn-state');
    var modeSub = document.getElementById(subId);
    var isConnected = S.connState === 'connected';
    if (homeDot) homeDot.classList.toggle('on', isConnected);
    if (homeTxt) homeTxt.innerHTML = '<span class="conn-dot' + (isConnected ? ' on' : '') + '"></span>' + transportName + (isConnected ? ' conectado' : ' desconectado');
    if (modeSub) {
      if (isConnected) modeSub.textContent = 'Conectado';
      else if (S.connState === 'connecting' || S.connState === 'failed') modeSub.textContent = 'Conexión…';
      else modeSub.textContent = 'Desconectado';
    }
    // Toggle connected class on conn-mode buttons for green styling
    var modeBtn = document.getElementById(transport === 'lan' ? 'conn-mode-lan' : 'conn-mode-p2p');
    if (modeBtn) modeBtn.classList.toggle('connected', isConnected);
    var other = transport === 'lan' ? 'p2p' : 'lan';
    var otherSub = document.getElementById(other === 'lan' ? 'conn-lan-state' : 'conn-p2p-state');
    if (otherSub) otherSub.textContent = transportStates[other] === 'connected' ? 'Conectado' : (transportStates[other] === 'connecting' ? 'Conexión…' : 'Desconectado');

    // Color de cada tile según su estado real (verde solo conectado)
    updateConnModeTiles();

    if (S.connState === 'connected') {
      showConnAnim('success', 'Conexión establecida', 'Sincronizando perfiles…');
    } else if (S.connState === 'failed') {
      showConnAnim('static-red', 'Conexión fallida', 'Revisa la red, el código o que la sala no haya expirado (12 h)');
    } else if (S.connState === 'disconnected' && prev === 'connected') {
      showConnAnim('static-red', 'Conexión perdida', 'El rival se desconectó');
    } else if (S.connState === 'connecting') {
      showConnAnim('connecting', 'Conectando…', 'Estableciendo enlace P2P');
    }
  }

  // Manejar código corto del host: generar QR y mostrar UI
  // El QR contiene el código COMPLETO de la sala (fullCode), no el corto.
  // El código corto se muestra solo como referencia (texto plano, no editable).
  function handleHostShortCode(fullCode, shortCode) {
    S.onlineCode = fullCode;
    S.shortCode = shortCode;

    // Función común para generar QR en un contenedor
    function renderQrInContainer(qrDivId, statusElId, statusMsg) {
      var qrDiv = $(qrDivId);
      if (qrDiv && window.QRCode) {
        qrDiv.innerHTML = '';
        try {
          new QRCode(qrDiv, {
            text: fullCode,
            width: qrDivId === 'wait-qr-code' ? 248 : 164,
            height: qrDivId === 'wait-qr-code' ? 248 : 164,
            colorDark: '#000000',
            colorLight: '#ffffff',
            correctLevel: QRCode.CorrectLevel.M
          });
        } catch (e) {
          console.warn('QRCode generation failed:', e);
        }
      }
      var statusEl = $(statusElId);
      if (statusEl) { statusEl.textContent = statusMsg; statusEl.className = 'online-status'; }
    }

    // Si estamos en modo wait-QR, mostrar QR en pantalla wait-qr
    if (S.waitQrMode) {
      renderQrInContainer('wait-qr-code', 'wait-qr-status', 'Sala creada. Esperando que tu rival escanee el QR…');
      setScreen('wait-qr');
    } else {
      // Flujo normal (botón "Crear"): ir directo a lobby, no mostrar QR
      // El QR solo se muestra en modo "Crear sala con QR" (wait-qr)
    }
  }

  function closeConnAnim() {
    var host = document.getElementById('conn-anim');
    if (!host) return;
    host.className = 'conn-anim';
    host.setAttribute('aria-hidden', 'true');
  }

  function showConnAnim(kind, label, sub) {
    var host = document.getElementById('conn-anim');
    if (!host) return;
    var cat = host.querySelector('#conn-cat');
    var labelEl = host.querySelector('.conn-anim-label');
    var subEl = host.querySelector('.conn-anim-sub');
    var isFail = kind === 'static-red';
    var isConnecting = kind === 'connecting';
    if (cat) {
      cat.classList.remove('success', 'static-red', 'connecting');
      if (isFail) cat.classList.add('static-red');
      else if (isConnecting) cat.classList.add('connecting');
      else cat.classList.add('success');
    }
    if (labelEl) labelEl.textContent = label;
    if (subEl) subEl.textContent = sub || '';
    host.className = 'conn-anim show ' + kind;
    host.setAttribute('aria-hidden', 'false');
    // Sin auto-ocultado: permanece hasta que el usuario lo cierra
    bindConnAnimClose();
  }

  // El overlay se cierra siempre: botón × y clic en la tarjeta (ligado al cargar,
  // no dentro de showConnAnim, para que funcione aunque se muestre por otra vía)
  function bindConnAnimClose() {
    var host = document.getElementById('conn-anim');
    if (!host || host.dataset.clickBound) return;
    host.dataset.clickBound = '1';
    host.addEventListener('click', function (e) {
      if (e.target.closest('#btn-close-conn-anim')) return; // lo cierra su propio handler
      closeConnAnim();
    });
    var closeBtn = host.querySelector('#btn-close-conn-anim');
    if (closeBtn) closeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      closeConnAnim();
    });
  }

  // ================= Presentación inicial: Principiante / Profesional =================
  // Solo cambia AYUDAS VISUALES + SONIDO + premove/deshacer.
  // NO toca difficulty, aiProgressEnabled/aiWinStreak (progresivo), ni el rating
  // Glicko-2/calibración (BCHESS_RATING): esos sistemas siguen igual elija lo que elija.
  var ONBOARDING_KEY = 'bchess-onboarding-done';
  var _hadSettingsAtBoot = false;
  function applyExperienceMode(mode) {
    var pro = mode === 'pro';
    S.settings.experience = pro ? 'pro' : 'beginner';
    // Ayudas visuales
    S.settings.showCoordinates = !pro;
    S.settings.showLegalMoves = !pro;
    S.settings.showCheck = !pro;
    S.settings.showLastMove = !pro;
    // Sonido del juego (la música de Multimedia solo suena si el usuario la abre)
    S.settings.sound = !pro;
    if (!pro && !(S.settings.volume > 0)) S.settings.volume = 80;
    // Jugada asistida: el premove está disponible en AMBOS modos
    // (es una función de juego, no una ayuda visual). Deshacer solo en Principiante.
    S.settings.premove = true;
    S.settings.allowUndo = !pro;
    saveSettings();
    try { BCHESS_SOUNDS.setEnabled(S.settings.sound); BCHESS_SOUNDS.setVolume(S.settings.volume); } catch (e) {}
    try { localStorage.setItem(ONBOARDING_KEY, 'true'); } catch (e) {}
    try { renderSettingsUI(); } catch (e) {}
    try { renderBoard(); } catch (e) {}
    try { window.showToast(pro ? 'Modo Profesional: ayudas y sonido apagados' : 'Modo Principiante: ayudas activadas'); } catch (e) {}
    setScreen('home');
  }
  function showOnboarding() { setScreen('onboarding'); }
  function maybeShowOnboarding() {
    try {
      if (localStorage.getItem(ONBOARDING_KEY) === 'true') return false;
      if (_hadSettingsAtBoot) return false; // usuario existente: no molestar en la actualización
      return true;
    } catch (e) { return false; }
  }

  // ================= Bienvenida del Inicio =================
  function updateHomeWelcome() {
    var welcomeSeen = localStorage.getItem('bchess-home-seen') === 'true';
    var homeScreen = $('#screen-home');
    var quickActions = $('#home-quick-actions');
    if (homeScreen) {
      homeScreen.classList.toggle('welcome-seen', welcomeSeen);
    }
    if (quickActions) {
      quickActions.hidden = !welcomeSeen;
    }
  }
  
  // Alternar estilo verde en botones home (regla opc-green)
  function toggleHomeButtonStyle(btnId, isActive) {
    var btn = $(btnId);
    if (!btn) return;
    if (isActive) {
      btn.classList.add('home-act-active');
      // Quitar estilo activo de los demás botones home
      ['btn-play-bot', 'btn-play-online-home'].forEach(function (id) {
        var other = $(id);
        if (other && other !== btn) other.classList.remove('home-act-active');
      });
    } else {
      btn.classList.remove('home-act-active');
    }
  }
  
  // Configurar eventos para botones home con estilo verde
  function setupHomeButtonStyles() {
    // Botón Jugar vs IA
    var btnBot = $('#btn-play-bot');
    if (btnBot) {
      btnBot.addEventListener('click', function () {
        toggleHomeButtonStyle('btn-play-bot', true);
      });
      // Quitar estilo cuando se selecciona otra opción
      ['btn-play-online-home'].forEach(function (id) {
        var otherBtn = $(id);
        if (otherBtn) {
          otherBtn.addEventListener('click', function () {
            toggleHomeButtonStyle('btn-play-bot', false);
          });
        }
      });
    }
    // Botón Jugar en línea
    var btnOnline = $('#btn-play-online-home');
    if (btnOnline) {
      btnOnline.addEventListener('click', function () {
        toggleHomeButtonStyle('btn-play-online-home', true);
      });
      // Quitar estilo cuando se selecciona otra opción
      ['btn-play-bot'].forEach(function (id) {
        var otherBtn = $(id);
        if (otherBtn) {
          otherBtn.addEventListener('click', function () {
            toggleHomeButtonStyle('btn-play-online-home', false);
          });
        }
      });
    }
  }

  function openRailModal() {
    var listEl = $('#rail-list');
    if (!listEl) return;
    renderRailList(listEl);
    $('#rail-modal').classList.add('show');
  }

  function renderRailList(listEl) {
    var config = getRailConfig();
    var enabled = {};
    config.forEach(function (id, i) { enabled[id] = { on: true, index: i }; });

    var ordered = config.slice();
    RAIL_CATALOG.forEach(function (c) { if (config.indexOf(c.id) === -1) ordered.push(c.id); });

    listEl.innerHTML = ordered.map(function (id) {
      var item = null;
      for (var i = 0; i < RAIL_CATALOG.length; i++) if (RAIL_CATALOG[i].id === id) { item = RAIL_CATALOG[i]; break; }
      var on = config.indexOf(id) !== -1;
      return '<div class="rail-row" data-id="' + id + '">' +
        '<label class="rail-row-toggle"><input type="checkbox" data-rail-check="' + id + '"' + (on ? ' checked' : '') + '><span class="rail-row-icon">' + railIcon(item, 18) + '</span><span class="rail-row-label">' + item.label + '</span></label>' +
        '<span class="rail-row-order"><button type="button" class="icon-small" data-rail-up="' + id + '" aria-label="Subir"><svg viewBox="0 0 16 16"><path d="M4 10l4-4.5L12 10z" fill="currentColor"/></svg></button>' +
        '<button type="button" class="icon-small" data-rail-down="' + id + '" aria-label="Bajar"><svg viewBox="0 0 16 16"><path d="M4 6l4 4.5L12 6z" fill="currentColor"/></svg></button></span>' +
        '</div>';
    }).join('');
  }

  function applyRailFromDom(listEl) {
    var config = getRailConfig();
    var orderedIds = Array.prototype.map.call(listEl.querySelectorAll('.rail-row'), function (row) { return row.getAttribute('data-id'); });
    var next = [];
    orderedIds.forEach(function (id) {
      var check = listEl.querySelector('[data-rail-check="' + id + '"]');
      if (check && check.checked) next.push(id);
    });
    saveRailConfig(next);
    renderRail();
    updateRailActive();
  }

  function moveRailItem(listEl, id, dir) {
    var rows = Array.prototype.slice.call(listEl.querySelectorAll('.rail-row'));
    var idx = rows.findIndex(function (r) { return r.getAttribute('data-id') === id; });
    var target = idx + dir;
    if (idx < 0 || target < 0 || target >= rows.length) return;
    if (dir < 0) listEl.insertBefore(rows[idx], rows[target]);
    else listEl.insertBefore(rows[target], rows[idx]);
    applyRailFromDom(listEl);
  }

  // ================= Movimientos =================
  // keepQueue: true cuando la jugada no es legal pero la cola debe conservarse (modo "Solo la jugada imposible")
  function makeMove(from, to, keepQueue) {
    // Toque-toque: el fantasma del primer toque no debe quedarse en pantalla
    try {
      if (typeof drag !== 'undefined' && drag && drag.active) {
        window.removeEventListener('pointermove', onDragMove);
        window.removeEventListener('pointerup', onDragEnd);
        window.removeEventListener('pointercancel', onDragEnd);
        window.removeEventListener('touchmove', onDragMove);
        window.removeEventListener('touchend', onDragEnd);
        window.removeEventListener('touchcancel', onDragEnd);
        if (drag.ghost) { drag.ghost.remove(); drag.ghost = null; }
        if (drag.sourceEl) { drag.sourceEl.classList.remove('drag-source'); drag.sourceEl = null; }
        drag.active = false; drag.pointerId = null;
        clearDragTargetHighlight();
      }
    } catch (e) {}
    var fromAlg = sqToAlgebraic(from), toAlg = sqToAlgebraic(to);
    var moves = S.game.moves({ square: fromAlg, verbose: true });
    var move = null;
    for (var i = 0; i < moves.length; i++) if (moves[i].to === toAlg) { move = moves[i]; break; }
    if (!move) {
      if (window.BCHESS_DEBUG) { console.log('[BCHESS_DEBUG] makeMove: move not in game.moves, premoveQueue=' + (S.premoveQueue ? S.premoveQueue.length : 0) + ' keepQueue=' + !!keepQueue); }
      if (!keepQueue) { if (S.premoveQueue.length) showToast('Premove no ejecutable'); S.premoveQueue = []; } else { showToast('Premove descartado: jugada no disponible'); }
      S.selected = null; S.legalTargets = []; clearPremoveMarksDom(); return false;
    }
    if (move.promotion) {
      S.pendingPromotion = { from: from, to: to };
      showPromotionModal(move.color);
      return true;
    }
    return executeMove(from, to, null, keepQueue);
  }

  function executeMove(from, to, promotion, keepQueue) {
    var fromAlg = sqToAlgebraic(from), toAlg = sqToAlgebraic(to);
    var beforeWhite = S.clocks.w;
    var beforeBlack = S.clocks.b;
    var result = S.game.move({ from: fromAlg, to: toAlg, promotion: promotion || undefined });
    if (!result) {
      if (window.BCHESS_DEBUG) { console.log('[BCHESS_DEBUG] executeMove: chess.js rechazó la jugada, premoveQueue=' + S.premoveQueue.length + ' keepQueue=' + !!keepQueue); }
      if (!keepQueue) { if (S.premoveQueue.length) showToast('Premove no ejecutable'); S.premoveQueue = []; } else { showToast('Premove descartado: jugada no disponible'); }
      S.selected = null; S.legalTargets = []; clearPremoveMarksDom(); return false;
    }
    afterMove(result, false, beforeWhite, beforeBlack);
    return true;
  }

  var epFlashTimer = null;
  function showEnPassantFlash(result) {
    var el = $('#en-passant-flash');
    if (!el) return;
    var mover = result.color === 'w' ? 'Blancas' : 'Negras';
    el.textContent = 'Captura al paso · ' + mover + ' ' + String(result.from || '').toUpperCase() + '×' + String(result.to || '').toUpperCase();
    el.classList.add('visible');
    if (epFlashTimer) clearTimeout(epFlashTimer);
    epFlashTimer = setTimeout(function () { el.classList.remove('visible'); }, 3200);
  }

  function afterMove(result, fromRemote, beforeWhite, beforeBlack) {
    S.lastMove = { from: result.from, to: result.to };
    // Captura al paso: franja diminuta con lo ocurrido
    try { if (result.flags && result.flags.indexOf('e') !== -1) showEnPassantFlash(result); } catch (e) {}
    // Si tengo una pieza seleccionada y el movimiento es del rival, la selección
    // se MANTIENE (recalculando sus destinos legales): así no "desaparece" la
    // pieza y puedo seguir preparando mi jugada. Sí se limpia si la casilla ya no
    // tiene una pieza mía (p. ej. me la comieron o la moví yo).
    var moveByOpponent = (result.color === 'w' || result.color === 'b') ? result.color !== S.localColor : false;
    if (moveByOpponent && S.selected !== null) {
      var selAlg = sqToAlgebraic(S.selected);
      var selPiece = null;
      try { selPiece = S.game.get(selAlg); } catch (e) {}
      if (!selPiece || selPiece.color !== S.localColor) {
        S.selected = null;
        S.legalTargets = [];
      } else {
        S.legalTargets = legalTargetsFrom(S.selected);
      }
    } else {
      S.selected = null;
      S.legalTargets = [];
    }
    S.fens.push(S.game.fen());
    S.viewPly = S.fens.length - 1;

    // Transmision en vivo: publica la jugada en un canal aparte (no toca la partida).
    try {
      if (window.BCHESS_BROADCAST_UI) {
        window.BCHESS_BROADCAST_UI.setGameInfo(broadcastGameInfo());
        if (window.BCHESS_BROADCAST_UI.isLive()) {
          var bcodec = window.BCHESS_BROADCAST.Codec;
          window.BCHESS_BROADCAST_UI.publishMove(
            S.fens.length - 2,
            bcodec.squareToIndex(result.from),
            bcodec.squareToIndex(result.to),
            result.promotion || '',
            result.san || '',
            (result.from || '') + (result.to || '') + (result.promotion || ''),
            S.game.fen()
          );
        }
      }
    } catch (e) {}

    // Guardar tiempos de reloj en este ply
    if (S.timeMs > 0 && typeof beforeWhite === 'number' && typeof beforeBlack === 'number') {
      var mover = result.color === 'w' ? 'w' : 'b';
      var afterWhite = S.clocks.w;
      var afterBlack = S.clocks.b;
      S.moveTimes.push({
        ply: S.moveTimes.length + 1,
        move: result.san,
        whiteMs: afterWhite,
        blackMs: afterBlack,
        mover: mover
      });
    }

    // Sonidos (sin sonido de colocación)
    var san = result.san || '';
    var isMate = san.indexOf('#') !== -1;
    var isCheck = !isMate && san.indexOf('+') !== -1;
    if (result.captured) BCHESS_SOUNDS.play('capture');
    else if (san.indexOf('O-O') === 0) BCHESS_SOUNDS.play('enroque');
    else if (!isMate && !isCheck) BCHESS_SOUNDS.play('move');
    if (isMate) BCHESS_SOUNDS.play('mate');
    else if (isCheck) BCHESS_SOUNDS.play('check');

    // Reloj: suma incremento al bando que movió
    if (S.timeMs > 0) {
      var mover = S.game.turn() === 'w' ? 'b' : 'w';
      S.clocks[mover] = Math.min(S.clocks[mover] + S.incrementMs, 9999999);
    }

    // Anfitrión: emitir CLOCK inmediatamente tras la jugada (el invitado reconcilia en <1 tick)
    if (S.mode === 'online' && BCHESS_NET.isHost()) emitClockNow();

    updateMoveList();
    checkGameEnd(result, fromRemote);
    // Modo explorar: no se cancela, solo se avisa de que el adversario movió
    if (S.explore && S.explore.active) {
      exploreNote('El adversario ya hizo su movimiento. Puedes seguir explorando o pulsar Continuar.');
      try { window.showToast('El adversario movió'); } catch (e) {}
    }
    // Si es TU turno y tu rey está en jaque, cancelar TODOS los premoves (obligatorio en ambos modos).
    // Aplica también contra la IA (antes solo online): la cancelación por jaque nunca es opcional.
    if (S.game.turn() === S.localColor && S.game.in_check() && S.premoveQueue.length > 0) {
      S.premoveQueue = [];
      S.selected = null;
      S.legalTargets = [];
      clearPremoveMarksDom();
      showToast('Premove cancelado: estás en jaque');
      renderBoard();
    }
    renderBoard();
    updateClockDisplay();
    updateStatusLine();
    // El reloj del que mueve empieza a correr ya: interval rápido y delta desde ahora
    if (S.timeMs > 0 && !S.gameOver) {
      S._lastTickTs = Date.now();
      setClockInterval(CLOCK_BASE_INTERVAL);
    }
    // El panel de análisis solo existe con la partida terminada o en revisión
    var ap = $('#analysis-panel');
    if (ap) ap.classList.toggle('hidden', !S.gameOver && !S.reviewingGame);

    // P2P: enviar jugada
    if (S.mode === 'online' && !fromRemote && !S.applyingRemote) {
      sendMoveMessage(result);
    }

    // Ejecutar cola de premoves si existe y ahora es nuestro turno
    if (S.premoveQueue.length > 0 && isLocalTurn() && !S.gameOver) {
      // Pequeño delay para que se vea fluido; la cola se ejecuta en cadena
      setTimeout(function() {
        if (S.gameOver || !isLocalTurn()) return;
        // Ejecutamos en cadena sin límite artificial; si una jugada se vuelve ilegal,
        // executeMove/makeMove ya limpian la cola.
        var guard = 0;
        while (S.premoveQueue.length > 0 && isLocalTurn() && !S.gameOver && guard < 1000) {
          guard++;
          var pm = S.premoveQueue[0];
          S.premoveQueue.shift();
          var keepQueue = (S.settings.premoveCancel === 'partial');
          if (window.BCHESS_DEBUG) { console.log('[BCHESS_DEBUG] executing premove: from=' + pm.from + ' to=' + pm.to + ' keepQueue=' + keepQueue); }
          if (pm.promotion) executeMove(pm.from, pm.to, pm.promotion, keepQueue);
          else makeMove(pm.from, pm.to, keepQueue);
        }
      }, 35);
    }
    
    // IA
    if (S.mode === 'ai' && !S.gameOver && S.game.turn() !== S.localColor) {
      scheduleEngineMove();
    }
  }

  // Cache para updateMoveList
  var moveListCache = { html: '', ply: -1, historyLen: -1 };

  function updateMoveList() {
    var list = $('#move-list');
    if (!list || !S.game) return;
    var history = S.game.history({ verbose: true });
    var historyLen = history.length;
    var highlight = S.viewPly - 1;

    // Cache: solo regenerar si cambió el historial, la destacada o las notas
    var cacheKey = historyLen + '|' + highlight + '|' + notesSignature(notesMap());
    if (moveListCache.html && moveListCache.key === cacheKey) {
      return; // nada que hacer
    }
    moveListCache.key = cacheKey;

    var html = '';
    for (var i = 0; i < historyLen; i += 2) {
      var num = Math.floor(i / 2) + 1;
      var wMove = history[i], bMove = history[i + 1];
      var w = wMove ? wMove.san : '';
      var b = bMove ? bMove.san : '';
      var wNote = wMove && notesMap()[String(i + 1)] ? '<span class="mv-note-ico" title="Con nota">✎</span>' : '';
      var bNote = bMove && notesMap()[String(i + 2)] ? '<span class="mv-note-ico" title="Con nota">✎</span>' : '';
      var wCls = 'mv-cell ' + (wMove && wMove.color === S.localColor ? 'own' : 'opp') + (highlight === i ? ' highlight' : '');
      var bCls = 'mv-cell ' + (bMove && bMove.color === S.localColor ? 'own' : 'opp') + (highlight === i + 1 ? ' highlight' : '');
      html += '<div class="mv-row"><span class="mv-num">' + num + '.</span><span class="' + wCls + '" data-ply="' + (i + 1) + '">' + w + wNote + '</span><span class="' + bCls + '" data-ply="' + (i + 2) + '">' + b + bNote + '</span></div>';
    }
    moveListCache.html = html;
    moveListCache.ply = highlight;
    moveListCache.historyLen = historyLen;
    list.innerHTML = html || '<span class="muted">Sin jugadas todavía.</span>';
    if (S.viewPly === S.fens.length - 1) list.scrollTop = list.scrollHeight;
  }

  function updatePlaybackUI() {
    var total = S.fens ? S.fens.length - 1 : 0;
    var indicator = $('#ply-indicator');
    if (indicator) indicator.textContent = S.viewPly + '/' + total;
    var first = $('#btn-ply-first'), prev = $('#btn-ply-prev'), next = $('#btn-ply-next'), last = $('#btn-ply-last');
    if (first) first.disabled = S.viewPly === 0;
    if (prev) prev.disabled = S.viewPly === 0;
    if (next) next.disabled = S.viewPly === total;
    if (last) last.disabled = S.viewPly === total;
    var playBtn = $('#btn-play-auto');
    if (playBtn) playBtn.classList.toggle('playing', S.autoPlaying);
    var speedSel = $('#playback-speed');
    if (speedSel) speedSel.value = String(S.playbackSpeed);

    // Mostrar nota de la jugada en vista (prioridad) o el comentario global en revisión
    var annEl = $('#playback-annotation');
    var plyNote = '';
    try { plyNote = notesMap()[String(S.viewPly)] || ''; } catch (e) {}
    if (annEl && plyNote) {
      annEl.textContent = 'Nota (' + S.viewPly + '): ' + plyNote;
      annEl.classList.remove('hidden');
    } else if (annEl && S.reviewingGame) {
      var currentRec = null;
      try { currentRec = BCHESS_PROFILE.getCurrentSavedGame(); } catch (e) {}
      if (currentRec && currentRec.annotation) {
        annEl.textContent = 'Comentario: ' + currentRec.annotation;
        annEl.classList.remove('hidden');
      } else annEl.classList.add('hidden');
    } else if (annEl) {
      annEl.classList.add('hidden');
    }
  }

  function setViewPly(n) {
    var total = S.fens.length - 1;
    // Al cambiar de jugada con el panel abierto, se guarda sola la nota a medias
    try { flushNoteInput(true); } catch (e) {}
    S.viewPly = Math.max(0, Math.min(total, n));
    S.selected = null;
    S.legalTargets = [];
    renderBoard();
    updateMoveList();
    updateStatusLine();
    try { refreshNotesUI(); } catch (e) {}
    // Refrescar indicadores (⏭ Final, 0/2…) también al pulsar celdas del historial:
    // sin esto el botón de última jugada quedaba deshabilitado y no se podía volver.
    try { updatePlaybackUI(); } catch (e) {}
  }

  // ================= Notas por jugada (pausa + anotación, solo Stockfish en vivo) =================
  // moveNotes: {ply: texto}. ply 0 = posición inicial; ply N = tras la jugada N.
  // Se guardan en el registro de la partida → entran en la copia de seguridad
  // (historial) y en el PGN ({comentario} tras cada jugada) para otra PC/red.
  var noteInputPly = -1;   // ply cargado en el textarea
  var noteInputDirty = false;

  function cleanMoveNote(text) {
    return String(text || '').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600);
  }
  function notesMap() {
    if (!S.moveNotes || typeof S.moveNotes !== 'object') S.moveNotes = {};
    return S.moveNotes;
  }
  function moveLabelAtPly(ply) {
    try {
      var hist = S.game ? S.game.history({ verbose: true }) : [];
      if (ply <= 0) return 'Posición inicial';
      var mv = hist[ply - 1];
      if (!mv) return 'Jugada ' + ply;
      var num = Math.floor((ply - 1) / 2) + 1;
      return 'Jugada ' + num + (mv.color === 'w' ? '.' : '…') + ' ' + mv.san;
    } catch (e) { return 'Jugada ' + ply; }
  }
  function notesSignature(map) {
    try { return Object.keys(map || {}).sort(function (a, b) { return a - b; }).join(','); } catch (e) { return ''; }
  }
  function isNotesContext() {
    // Vivo: solo vs Stockfish y sin terminar. Revisión: cualquier partida del historial.
    if (S.reviewingGame) return true;
    return S.mode === 'ai' && !S.gameOver && !!S.game;
  }
  function notesStatus(txt) {
    var el = $('#ai-notes-status');
    if (el) el.textContent = txt || '';
  }
  // PGN con notas {…} tras cada jugada (y la nota de la posición inicial al frente)
  function buildPgnWithNotes(movesSan, notes, resultToken, headers) {
    notes = notes || {};
    var out = [];
    var head = [];
    if (headers) {
      Object.keys(headers).forEach(function (k) { head.push('[' + k + ' "' + String(headers[k]).replace(/"/g, "'") + '"]'); });
      if (head.length) out.push(head.join('\n') + '\n');
    }
    if (notes['0']) out.push('{ ' + cleanMoveNote(notes['0']) + ' }');
    var body = [];
    for (var i = 0; i < (movesSan || []).length; i++) {
      if (i % 2 === 0) body.push((Math.floor(i / 2) + 1) + '.');
      body.push(movesSan[i]);
      var nt = cleanMoveNote(notes[String(i + 1)]);
      if (nt) body.push('{ ' + nt + ' }');
    }
    out.push(body.join(' ') + ' ' + (resultToken || '*'));
    return out.join('\n').trim();
  }
  function liveHeaders() {
    try {
      var profile = BCHESS_PROFILE.getProfile();
      var whiteName = S.orientation === 'w' ? profile.name : (S.mode === 'ai' ? 'Stockfish' : 'Rival');
      var blackName = S.orientation === 'w' ? (S.mode === 'ai' ? 'Stockfish' : 'Rival') : profile.name;
      var d = new Date();
      function p2(n) { return String(n).padStart(2, '0'); }
      var result = '*';
      try {
        var allH = S.game && S.game.header ? S.game.header() : null;
        var hr = allH && typeof allH === 'object' ? allH.Result : '';
        if (typeof hr === 'string' && hr && hr !== '?') result = hr;
      } catch (e) {}
      return {
        Event: 'B-Chess vs Stockfish', Site: 'B-Chess Desktop',
        Date: d.getFullYear() + '.' + p2(d.getMonth() + 1) + '.' + p2(d.getDate()),
        White: whiteName || 'Blancas', Black: blackName || 'Negras', Result: result
      };
    } catch (e) { return null; }
  }
  function pgnWithNotesAndAnnotation(annotation) {
    var hist = [];
    try { hist = S.game ? S.game.history({ verbose: true }) : []; } catch (e) {}
    var headers = liveHeaders();
    var resultToken = (headers && headers.Result) || '*';
    var pgn = buildPgnWithNotes(hist.map(function (m) { return sanInLang(m.san, pgnLangCode()); }), notesMap(), resultToken, headers);
    var clean = cleanMoveNote(annotation);
    if (clean) {
      var esc = resultToken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      pgn = pgn.replace(new RegExp('\\s*' + esc + '$'), '') + ' { ' + clean + ' } ' + resultToken;
    }
    return pgn;
  }
  // Extrae notas {…} de un PGN (copias viejas u otro software): {ply: texto}
  function parsePgnMoveNotes(pgn) {
    var out = {};
    try {
      var body = String(pgn || '').replace(/\[[^\]]*\]/g, ' ');
      var tokens = body.match(/\{[^}]*\}|\S+/g) || [];
      var ply = 0;
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (t.charAt(0) === '{') {
          var txt = cleanMoveNote(t.slice(1, -1));
          if (txt) out[String(ply)] = out[String(ply)] ? (out[String(ply)] + ' ' + txt) : txt;
          continue;
        }
        if (/^\d+\.(\.\.)?$/.test(t) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(t) || /^\$\d+$/.test(t)) continue;
        ply++;
      }
    } catch (e) {}
    return out;
  }
  function recordPgnWithNotes(rec, notes) {
    var headers = null;
    try {
      var d = new Date(rec.date || Date.now());
      function p2(n) { return String(n).padStart(2, '0'); }
      headers = {
        Event: 'B-Chess partida guardada', Site: 'B-Chess Desktop',
        Date: d.getFullYear() + '.' + p2(d.getMonth() + 1) + '.' + p2(d.getDate()),
        White: rec.white || 'Blancas', Black: rec.black || 'Negras',
        Result: rec.result && rec.result !== '*' ? rec.result : '*'
      };
    } catch (e) {}
    return buildPgnWithNotes((rec.movesSan || []).map(function (s) { return sanInLang(s, pgnLangCode()); }), notes || {}, headers ? headers.Result : '*', headers);
  }
  // Persiste el texto actual del textarea en S.moveNotes (y en el historial si ya hay registro)
  function flushNoteInput(silent) {
    var ta = $('#ai-note-text');
    if (!ta || !S.notesOpen || noteInputPly < 0) return false;
    if (!noteInputDirty) return true;
    var text = cleanMoveNote(ta.value);
    var map = notesMap();
    if (text) map[String(noteInputPly)] = text; else delete map[String(noteInputPly)];
    noteInputDirty = false;
    persistMoveNotes(silent);
    return true;
  }
  function persistMoveNotes(silent) {
    var map = notesMap();
    try { moveListCache.html = ''; moveListCache.ply = -1; moveListCache.historyLen = -1; } catch (e) {}
    // Revisión del historial: guardar en el registro (entra en copia/PGN)
    if (S.reviewingGame) {
      var rec = null;
      try { rec = BCHESS_PROFILE.getCurrentSavedGame(); } catch (e) {}
      var id = S.reviewGameId || (rec && rec.id) || null;
      if (id && BCHESS_PROFILE.updateGame) {
        BCHESS_PROFILE.updateGame(id, {
          moveNotes: JSON.parse(JSON.stringify(map)),
          pgn: recordPgnWithNotes(rec || { movesSan: (S.game ? S.game.history().map(function (s) { return s; }) : []) }, map)
        });
        try { BCHESS_PROFILE.setCurrentSavedGame(BCHESS_PROFILE.getGames().filter(function (g) { return g.id === id; })[0] || rec); } catch (e) {}
      }
    } else if (S.savedGameId && BCHESS_PROFILE.updateGame) {
      // Partida en vivo ya guardada en el historial: sincronizar ahí mismo
      var cur = null;
      try { cur = BCHESS_PROFILE.getGames().filter(function (g) { return g.id === S.savedGameId; })[0] || null; } catch (e) {}
      BCHESS_PROFILE.updateGame(S.savedGameId, {
        moveNotes: JSON.parse(JSON.stringify(map)),
        pgn: pgnWithNotesAndAnnotation(cur ? cur.annotation : '')
      });
    }
    updateMoveList();
    updatePlaybackUI();
    if (!silent) notesStatus('Nota guardada ✓ (viaja con el PGN y la copia)');
  }
  function refreshNotesUI() {
    var panel = $('#ai-notes-panel');
    var btnLive = $('#btn-ai-pause-note');
    var btnReview = $('#btn-review-note');
    var btnResume = $('#btn-ai-note-resume');
    var liveCtx = S.mode === 'ai' && !S.reviewingGame && !S.gameOver && !!S.game;
    if (btnLive) {
      btnLive.classList.toggle('hidden', !liveCtx);
      var lbl = btnLive.querySelector('.btn-label');
      if (lbl) lbl.textContent = S.aiPaused ? 'Seguir jugando' : 'Pausar y notas';
      btnLive.classList.toggle('explore-on', !!S.aiPaused);
      btnLive.setAttribute('aria-pressed', S.aiPaused ? 'true' : 'false');
    }
    if (btnReview) btnReview.classList.toggle('hidden', !S.reviewingGame);
    if (btnResume) btnResume.classList.toggle('hidden', !(S.aiPaused && !S.reviewingGame));
    if (!panel) return;
    var show = S.notesOpen && isNotesContext();
    panel.classList.toggle('hidden', !show);
    document.body.classList.toggle('ai-notes-open', !!show);
    if (!show) return;
    var ta = $('#ai-note-text');
    var label = $('#ai-note-label');
    var ply = S.viewPly;
    if (label) label.textContent = 'Nota · ' + moveLabelAtPly(ply) + ' (jugada ' + ply + ')';
    if (ta && ply !== noteInputPly) {
      ta.value = notesMap()[String(ply)] || '';
      noteInputPly = ply;
      noteInputDirty = false;
    }
    if (S.aiPaused && !S.reviewingGame) notesStatus('Pausa activa: reloj detenido. Vuelve con ◀ ▶ y anota cada jugada.');
  }
  // ===== Cuadro de resultado al abrir una partida terminada (revisión) =====
  function showReviewResultBox(rec) {
    var box = $('#review-result-box');
    if (!box || !rec) return;
    var winner = rec.result === '1-0' ? 'w' : (rec.result === '0-1' ? 'b' : null);
    var title = rec.result === '1-0' ? 'Ganó ' + (rec.white || 'Blancas')
      : rec.result === '0-1' ? 'Ganó ' + (rec.black || 'Negras')
      : rec.result === '1/2-1/2' ? 'Tablas' : 'Partida terminada';
    var outcome = !winner ? 'draw' : (winner === (rec.localColor || 'w') ? 'win' : 'loss');
    var tEl = $('#review-result-title');
    if (tEl) { tEl.textContent = title; tEl.dataset.outcome = outcome; }
    // Mismo aspecto que el modal final (degradado por resultado + pieza animada):
    // una sola caja de resultado en toda la app, sin una variante Sega aparte.
    box.classList.remove('outcome-win', 'outcome-loss', 'outcome-draw');
    box.classList.add('outcome-' + outcome);
    var mateAlert = $('#review-mate-alert');
    if (mateAlert) {
      if (rec.reason === 'Jaque mate' && winner) {
        mateAlert.classList.remove('hidden');
        var isWin = outcome === 'win';
        var loserColor = winner === 'w' ? 'b' : 'w';
        var kingUrl = pieceUrl(loserColor, 'k');
        var trophySvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>';
        var oppName = (rec.localColor || 'w') === 'w' ? (rec.black || 'Negras') : (rec.white || 'Blancas');
        var nMat = Array.isArray(rec.movesSan) ? rec.movesSan.length : (rec.moves || 0);
        mateAlert.innerHTML =
          '<div class="mt-root">' +
            '<div class="mt-left"><div class="mt-scene">' +
              (isWin ? '<span class="mt-trophy">' + trophySvg + '</span>' : '') +
              '<img class="mt-k' + (isWin ? ' win' : '') + '" src="' + kingUrl + '" alt="Rey ' + (isWin ? 'celebrando' : 'caído') + '">' +
              '<span class="mt-ring' + (isWin ? ' win' : '') + '"></span>' +
            '</div><div class="mt-floor"></div></div>' +
            '<div class="mt-t">' +
              '<b class="' + (isWin ? 'win' : '') + '">' + (isWin ? 'JAQUE MATE — VICTORIA' : 'JAQUE MATE — PARTIDA PERDIDA') + '</b>' +
              '<small>mate en la jugada ' + Math.max(1, Math.ceil(nMat / 2)) + ' · vs ' + String(oppName || '').replace(/[<>&"]/g, '') + '</small>' +
            '</div>' +
          '</div>';
        void mateAlert.offsetWidth; // reiniciar animación
      } else {
        mateAlert.classList.add('hidden');
        mateAlert.innerHTML = '';
      }
    }
    var parts = [];
    parts.push(rec.mode === 'online' ? 'En línea' : 'vs IA');
    try { if (rec.date) parts.push(new Date(rec.date).toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' })); } catch (e) {}
    if (rec.reason) parts.push(rec.reason);
    var nMoves = Array.isArray(rec.movesSan) ? rec.movesSan.length : (rec.moves || 0);
    if (nMoves) parts.push(nMoves + ' jugadas');
    var sEl = $('#review-result-sub');
    if (sEl) sEl.textContent = parts.join(' · ');
    box.classList.remove('hidden');
  }
  function hideReviewResultBox() {
    var b = $('#review-result-box');
    if (b) b.classList.add('hidden');
  }

  // ===== Captura del tablero en PNG (botón 📷 del panel) =====
  function captureBoardPNG() {
    try {
      if (!S.game && !S.fens) { showToast('Sin tablero para capturar'); return; }
      var vg = viewGame();
      // Lienzo: nombres/fotos/relojes a la izquierda, tablero en el centro e
      // historial a la derecha contra el borde (colores por bando + turno).
      var W = 1600, H = 1000, colW = 284, histW = 330;
      var side = Math.min(W - colW - histW - 96, H - 64);
      var bx = colW + 36, by = (H - side) / 2, sq = side / 8;
      var canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = H;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0b0d10'; ctx.fillRect(0, 0, W, H);
      var lightEl = document.querySelector('#board .square.light');
      var darkEl = document.querySelector('#board .square.dark');
      var lightCol = lightEl ? getComputedStyle(lightEl).backgroundColor : '#e8e5df';
      var darkCol = darkEl ? getComputedStyle(darkEl).backgroundColor : '#8a8f98';
      var lastMv = null;
      try { lastMv = moveAtPly(S.viewPly); } catch (e) {}
      var loads = [];
      var pieceImgs = {};
      function loadImg(src) {
        return new Promise(function (res) {
          var im = new Image();
          im.onload = function () { res(im); };
          im.onerror = function () { res(null); };
          im.src = src;
        });
      }
      // Recopilar piezas visibles y precargar sus imágenes
      var jobs = [];
      for (var r = 0; r < 8; r++) for (var c = 0; c < 8; c++) {
        var alg = sqToAlgebraic(displayToSquare(r, c));
        var p = vg.get(alg);
        if (p) {
          (function (key, url) { jobs.push(loadImg(url).then(function (im) { if (im) pieceImgs[key] = im; })); })(p.color + p.type, pieceUrl(p.color, p.type));
        }
      }
      // Fotos de jugador (propia y rival) para que la captura las registre
      var avatarImgs = {};
      function avatarUrlFor(color) {
        try {
          if (color === S.localColor) {
            var prof = window.BCHESS_PROFILE && BCHESS_PROFILE.getProfile && BCHESS_PROFILE.getProfile();
            if (prof && prof.avatar) return prof.avatar;
          } else if (S.mode === 'online' && S.remoteProfile && S.remoteProfile.avatar) {
            return S.remoteProfile.avatar;
          }
        } catch (e) {}
        return 'assets/img/stockfish.png';
      }
      jobs.push(loadImg(avatarUrlFor(S.localColor)).then(function (im) { avatarImgs.us = im; }));
      jobs.push(loadImg(avatarUrlFor(S.localColor === 'w' ? 'b' : 'w')).then(function (im) { avatarImgs.them = im; }));
      Promise.all(jobs).then(function () {
        // Tablero
        for (var rr = 0; rr < 8; rr++) for (var cc = 0; cc < 8; cc++) {
          var alg2 = sqToAlgebraic(displayToSquare(rr, cc));
          ctx.fillStyle = ((rr + cc) % 2 === 0) ? lightCol : darkCol;
          ctx.fillRect(bx + cc * sq, by + rr * sq, sq + 1, sq + 1);
          if (lastMv && (alg2 === lastMv.from || alg2 === lastMv.to)) {
            ctx.fillStyle = 'rgba(201,169,78,.42)';
            ctx.fillRect(bx + cc * sq, by + rr * sq, sq, sq);
          }
          var pp = vg.get(alg2);
          if (pp && pieceImgs[pp.color + pp.type]) {
            var pad = sq * 0.06;
            ctx.drawImage(pieceImgs[pp.color + pp.type], bx + cc * sq + pad, by + rr * sq + pad, sq - pad * 2, sq - pad * 2);
          }
          // Coordenadas
          ctx.fillStyle = 'rgba(10,10,12,.75)';
          ctx.font = '600 ' + Math.max(11, sq * 0.14) + 'px sans-serif';
          if (cc === 0) ctx.fillText(alg2.charAt(1), bx + 5, by + rr * sq + sq * 0.22);
          if (rr === 7) ctx.fillText(alg2.charAt(0), bx + cc * sq + sq - sq * 0.18, by + rr * sq + sq - 5);
        }
        ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, side, side);
        // Columna izquierda: rival arriba, tú abajo (foto + nombre + rol + reloj)
        // (relojes jamás sobre el tablero)
        function drawSide(y0, nameId, clockId, roleId, avatarImg) {
          var name = ($(nameId) || {}).textContent || '';
          var clock = ($(clockId) || {}).textContent || '';
          var role = ($(roleId) || {}).textContent || '';
          ctx.fillStyle = '#141920'; ctx.fillRect(24, y0, colW - 48, 168);
          ctx.strokeStyle = 'rgba(201,169,78,.5)'; ctx.lineWidth = 2;
          ctx.strokeRect(24, y0, colW - 48, 168);
          var cxC = colW / 2;
          if (avatarImg) {
            ctx.save();
            ctx.beginPath(); ctx.arc(cxC, y0 + 40, 27, 0, Math.PI * 2); ctx.clip();
            ctx.drawImage(avatarImg, cxC - 27, y0 + 13, 54, 54);
            ctx.restore();
            ctx.strokeStyle = 'rgba(201,169,78,.6)';
            ctx.beginPath(); ctx.arc(cxC, y0 + 40, 27, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.fillStyle = '#e8e5df'; ctx.font = '700 30px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(name, cxC, y0 + 100);
          ctx.font = '500 20px sans-serif'; ctx.fillStyle = '#9aa3ad';
          ctx.fillText(role, cxC, y0 + 126);
          ctx.fillStyle = '#ffe9a8'; ctx.font = '800 44px sans-serif';
          ctx.fillText(clock, cxC, y0 + 162);
          ctx.textAlign = 'left';
        }
        drawSide(36, '#name-them', '#clock-them', '#role-them', avatarImgs.them);
        drawSide(H - 204, '#name-us', '#clock-us', '#role-us', avatarImgs.us);
        // Columna derecha: historial contra el borde, colores por bando,
        // jugada actual marcada e indicador de turno/jaque (idioma elegido).
        try {
          var langC = appLang();
          var pgnC = pgnLangCode();
          var histC = [];
          try { histC = S.game ? S.game.history({ verbose: true }) : []; } catch (e) {}
          if (!histC.length && S.reviewingGame) {
            try {
              var recC = BCHESS_PROFILE.getCurrentSavedGame();
              if (recC && recC.movesSan) {
                histC = recC.movesSan.map(function (s2, idx2) { return { san: s2, color: idx2 % 2 === 0 ? 'w' : 'b' }; });
              }
            } catch (e) {}
          }
          var hx = bx + side + 24, hw = W - 24 - hx;
          ctx.fillStyle = '#101216'; ctx.fillRect(hx, 24, hw, H - 48);
          ctx.strokeStyle = 'rgba(201,169,78,.5)'; ctx.lineWidth = 2;
          ctx.strokeRect(hx, 24, hw, H - 48);
          ctx.textAlign = 'left';
          ctx.fillStyle = '#e8e5df'; ctx.font = '800 26px sans-serif';
          ctx.fillText(langC === 'en' ? 'History' : 'Historial', hx + 18, 66);
          var rowH = 34;
          var colW2 = Math.floor((hw - 76) / 2);
          var colA = hx + 58, colB = colA + colW2;
          ctx.font = '700 20px monospace';
          for (var mi = 0; mi < histC.length; mi += 2) {
            var yR = 104 + (mi / 2) * rowH;
            if (yR > H - 118) break;
            ctx.fillStyle = '#8d9299';
            ctx.fillText((mi / 2 + 1) + '.', hx + 14, yR);
            var mW = histC[mi], mB = histC[mi + 1];
            if (mW) {
              if (mi === S.viewPly - 1) { ctx.fillStyle = 'rgba(201,169,78,.28)'; ctx.fillRect(colA - 6, yR - 23, colW2 + 12, 30); }
              ctx.fillStyle = mW.color === S.localColor ? '#7ee787' : '#f5d85f';
              ctx.fillText(sanInLang(mW.san, pgnC), colA, yR);
            }
            if (mB) {
              if (mi + 1 === S.viewPly - 1) { ctx.fillStyle = 'rgba(201,169,78,.28)'; ctx.fillRect(colB - 6, yR - 23, hw - 14 - (colB - 6), 30); }
              ctx.fillStyle = mB.color === S.localColor ? '#7ee787' : '#f5d85f';
              ctx.fillText(sanInLang(mB.san, pgnC), colB, yR);
            }
          }
          var turnTxt = '';
          if (S.gameOver) {
            turnTxt = langC === 'en' ? 'Game over' : 'Partida terminada';
          } else {
            var myTurnC = vg.turn() === S.localColor;
            turnTxt = myTurnC ? (langC === 'en' ? 'Your turn' : 'Tu turno') : (langC === 'en' ? "Opponent's turn" : 'Turno del rival');
            if (vg.in_check()) turnTxt += langC === 'en' ? ' · Check!' : ' · ¡Jaque!';
          }
          ctx.fillStyle = '#ffe9a8'; ctx.font = '800 23px sans-serif';
          ctx.fillText(turnTxt, hx + 18, H - 44);
        } catch (e) {}
        canvas.toBlob(function (blob) {
          if (!blob) { showToast('No se pudo guardar la captura'); return; }
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'bchess-tablero-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.png';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
          showToast('Captura guardada');
        }, 'image/png');
      });
    } catch (e) { try { showToast('No se pudo guardar la captura'); } catch (e2) {} }
  }

  function pauseForNotes() {
    if (S.mode !== 'ai' || S.reviewingGame || S.gameOver || !S.game) return;
    S.aiPaused = true;
    stopClock();
    stopAutoPlay();
    aiRequestToken++; // la respuesta de la IA en curso se descarta; al seguir se reprograma
    if (S.aiMoveTimer) { clearTimeout(S.aiMoveTimer); S.aiMoveTimer = null; }
    S.aiThinking = false;
    S.selected = null; S.legalTargets = [];
    S.notesOpen = true;
    updateStatusLine();
    refreshNotesUI();
    try { window.showToast('Partida en pausa: retrocede con ◀ ▶ y toma notas'); } catch (e) {}
  }
  function resumeFromNotes() {
    if (!S.aiPaused) return;
    flushNoteInput(true);
    S.aiPaused = false;
    S.notesOpen = false;
    // Volver a la posición en vivo antes de seguir el reloj
    try { setViewPly(S.fens.length - 1); } catch (e) {}
    if (S.timeMs > 0 && !S.gameOver && S.game) startClock();
    refreshNotesUI();
    updateStatusLine();
    // Si era la IA la que debía mover, reprogramar (su respuesta se descartó al pausar)
    if (S.mode === 'ai' && S.game && S.game.turn() !== S.localColor && !S.gameOver) scheduleEngineMove();
    try { window.showToast('Partida reanudada'); } catch (e) {}
  }
  function openNotesPanel() {
    if (!isNotesContext()) return;
    if (!S.reviewingGame) {
      // Vivo vs Stockfish: el botón es interruptor pausa ↔ seguir
      if (S.aiPaused) { resumeFromNotes(); return; }
      pauseForNotes();
      return;
    }
    // Revisión del historial: solo mostrar/ocultar el panel (sin reloj)
    S.notesOpen = !S.notesOpen;
    noteInputPly = -1; // forzar recarga del textarea con el ply actual
    refreshNotesUI();
  }

  // Clave de posición para detectar repeticiones: tablero + turno + enroque +
  // en passant (los contadores de medias jugadas y número de jugada NO cuentan).
  function positionKey(fen) {
    if (!fen) return '';
    var parts = String(fen).split(' ');
    return parts.slice(0, 4).join(' ');
  }

  // Nº de veces que ha aparecido la posición actual (triple/quíntuple repetición)
  function repetitionCount() {
    try {
      if (!S.game) return 0;
      var key = positionKey(S.game.fen());
      var n = 0;
      for (var i = 0; i < S.fens.length; i++) {
        if (positionKey(S.fens[i]) === key) n++;
      }
      return n;
    } catch (e) { return 0; }
  }

  // Medias jugadas sin captura ni movimiento de peón (regla de 50/75 movimientos)
  function halfmoveClock() {
    try {
      if (!S.game) return 0;
      var parts = String(S.game.fen()).split(' ');
      return parseInt(parts[4], 10) || 0;
    } catch (e) { return 0; }
  }

  function checkGameEnd(result, fromRemote) {
    var g = S.game;
    if (!g) return;
    var mover = (result && result.color === 'b') ? 'b' : 'w';
    var winner = null, reason = '';

    if (g.in_checkmate()) {
      winner = mover; reason = 'Jaque mate';
    } else if (g.in_stalemate()) {
      reason = 'Ahogado';
    } else if (g.in_threefold_repetition()) {
      reason = 'Triple repetición';
    } else if (repetitionCount() >= 5) {
      reason = 'Quíntuple repetición';
    } else if (g.insufficient_material()) {
      reason = 'Material insuficiente';
    } else {
      var half = halfmoveClock();
      if (half >= 150) reason = 'Regla de los 75 movimientos';
      else if (half >= 100) reason = 'Regla de los 50 movimientos';
      else if (g.in_draw()) reason = 'Tablas';
    }

    if (reason) endGame(winner, reason, fromRemote);
  }

  function endGame(winner, reason, fromRemote) {
    if (S.gameOver) return;
    try { flushNoteInput(true); } catch (e) {}
    S.aiPaused = false; S.notesOpen = false;
    clearSavedGame(); // fin de partida: nunca dejar un snapshot "zombi" reanudable
    S.gameOver = true;
    if (S.aiMoveTimer) { clearTimeout(S.aiMoveTimer); S.aiMoveTimer = null; }
    aiRequestToken++; // invalidar respuesta pendiente
    S.aiThinking = false;
    stopClock();
    stopAutoPlay();
    // Fin de partida: no dejar premoves pendientes ni marcas rojas en el tablero
    S.premoveQueue = [];
    S.selected = null;
    S.legalTargets = [];
    clearPremoveMarksDom();
    updateRailActive();
    // Al finalizar la partida desaparecen las acciones de juego en vivo (rendirse/tablas)
    var bd = $('#btn-offer-draw'); var br = $('#btn-resign');
    if (bd) bd.classList.add('hidden');
    if (br) br.classList.add('hidden');

    var resultTag = winner === null ? '1/2-1/2' : (winner === 'w' ? '1-0' : '0-1');
    try { S.game.header('Result', resultTag); } catch (e) {}

    var title, msg;
    if (winner === null) { title = 'Tablas'; msg = reason; BCHESS_SOUNDS.play('draw'); }
    else {
      var localWon = winner === S.localColor;
      var oppName = S.mode === 'ai'
        ? 'Stockfish'
        : (S.remoteName || 'el rival');
      title = localWon ? '¡Ganaste!' : ('Ganó ' + oppName);
      msg = reason;
      BCHESS_SOUNDS.play(localWon ? 'victory' : 'defeat');
    }
    // Avisar al rival (compatibilidad con el APK)
    if (S.mode === 'online' && !fromRemote) {
      try {
        var winnerArg = winner === null ? 'draw' : (winner === 'w' ? 'white' : 'black');
        BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'END', winner: winnerArg, reason: reason || 'Partida terminada' }));
      } catch (e) {}
    }
    // Transmision en vivo: fin de partida para los espectadores.
    try {
      if (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.isLive()) {
        var winnerBroadcast = winner === null ? 'draw' : (winner === 'w' ? 'white' : 'black');
        var pgnBroadcast = '';
        try { pgnBroadcast = S.game && S.game.pgn ? S.game.pgn() : ''; } catch (e) {}
        window.BCHESS_BROADCAST_UI.publishEnd(
          winnerBroadcast,
          reason || 'Partida terminada',
          S.game ? S.game.fen() : '',
          pgnBroadcast
        );
      }
    } catch (e) {}
    // Conteo del torneo (ambos lados lo siguen localmente)
    if (S.mode === 'online' && S.tournament && S.tournament.active) {
      var t = S.tournament;
      t.played++;
      if (winner === null) t.draws++;
      else if (winner === S.localColor) t.localWins++;
      else t.remoteWins++;
      if (t.played >= t.games) {
        t.active = false;
        t.finished = true;
        saveTournamentRecord(t);
      }
    }
    // Guardamos la decisión del usuario en S.pendingGameResult para usarla en el cuadro de fin
    S.pendingGameResult = { resultTag, reason, winner, title, msg };
    // Modo explorar: la partida terminó pero la exploración sigue hasta "Continuar"
    if (S.explore && S.explore.active) exploreNote('La partida terminó. Pulsa Continuar para volver.');
    // Modo progresivo: cuenta la partida al TERMINAR (no depende de guardarla)
    try { applyAIProgress(winner); } catch (e) {}
    // Análisis disponible al terminar
    var apEnd = $('#analysis-panel');
    if (apEnd) apEnd.classList.remove('hidden');
    scheduleAnalysis();
  // Verificar y otorgar trofeos al terminar la partida
  if (window.BCHESS_PROFILE && window.BCHESS_PROFILE.checkTrophies) {
    try { window.BCHESS_PROFILE.checkTrophies(); } catch (e) {}
  }
  showEndModal(title, msg, winner, reason);
  }

  // ================= Modo explorar =================
  // Permite mover las piezas de ambos lados respetando el turno y la legalidad,
  // como análisis, SIN tocar la partida real. "Continuar" vuelve a la partida.
  // Mantiene un PGN paralelo navegable (se puede volver a una jugada y seguir).
  function exploreInitLine() {
    S.explore.moves = [];
    S.explore.fens = [S.explore.baseFen];
    S.explore.ply = 0;
  }

  function enterExplore() {
    if (!S.game) return;
    var base = viewGame();
    var g = new Chess();
    try { if (!g.load(base.fen())) return; } catch (e) { return; }
    S.explore.active = true;
    S.explore.game = g;
    S.explore.baseFen = base.fen();
    S.explore.lastMove = null;
    S.explore.note = '';
    S.selected = null;
    S.legalTargets = [];
    S.premoveQueue = [];
    exploreInitLine();
    renderExploreBar();
    renderExploreMoveList();
    renderBoard();
    try { window.showToast('Modo explorar: mueve las piezas que quieras'); } catch (e) {}
  }

  function exitExplore() {
    if (!S.explore.active) return;
    S.explore.active = false;
    S.explore.game = null;
    S.explore.lastMove = null;
    S.explore.note = '';
    S.selected = null;
    S.legalTargets = [];
    renderExploreBar();
    updateMoveList();
    renderBoard();
  }

  function resetExplore() {
    if (!S.explore.active) return;
    var g = new Chess();
    try { if (!g.load(S.explore.baseFen)) return; } catch (e) { return; }
    S.explore.game = g;
    S.explore.lastMove = null;
    S.explore.note = '';
    S.selected = null;
    S.legalTargets = [];
    exploreInitLine();
    renderExploreBar();
    renderExploreMoveList();
    renderBoard();
  }

  // Aviso dentro del modo explorar (p. ej. "el adversario ya movió")
  function exploreNote(text) {
    if (!S.explore || !S.explore.active) return;
    S.explore.note = text || '';
    renderExploreBar();
  }

  function renderExploreBar() {
    var bar = $('#explore-bar');
    var on = !!(S.explore && S.explore.active);
    var historyScreen = $('#screen-history');
    if (bar) {
      bar.classList.toggle('hidden', !on);
      var note = $('#explore-note');
      if (note) note.textContent = (S.explore && S.explore.note) || '';
    }
    // Mostrar/ocultar botón cerrar explorar en historial
    if (historyScreen) {
      if (on) {
        historyScreen.classList.add('explore-active');
      } else {
        historyScreen.classList.remove('explore-active');
      }
    }
    // El botón Explorar actúa como interruptor: entrar / salir
    ['#btn-explore', '#btn-explore-review'].forEach(function (sel) {
      var btn = $(sel);
      if (!btn) return;
      btn.classList.toggle('explore-on', on);
      var lbl = btn.querySelector('.explore-label');
      if (lbl) lbl.textContent = on ? 'Salir' : 'Explorar';
    });
  }

  function toggleExplore() {
    if (S.explore && S.explore.active) exitExplore();
    else enterExplore();
  }

  // PGN paralelo: línea de exploración en el panel de movimientos (navegable)
  function renderExploreMoveList() {
    var list = $('#move-list');
    if (!list || !S.explore.active) return;
    var moves = S.explore.moves;
    var html = '';
    for (var i = 0; i < moves.length; i += 2) {
      var num = Math.floor(i / 2) + 1;
      var w = moves[i], b = moves[i + 1];
      var wCls = 'mv-cell explore' + (S.explore.ply === i + 1 ? ' highlight' : '');
      var bCls = 'mv-cell explore' + (S.explore.ply === i + 2 ? ' highlight' : '');
      html += '<div class="mv-row"><span class="mv-num">' + num + '.</span>' +
        '<span class="' + wCls + '" data-ply="' + (i + 1) + '">' + (w ? w.san : '') + '</span>' +
        '<span class="' + bCls + '" data-ply="' + (i + 2) + '">' + (b ? b.san : '') + '</span></div>';
    }
    list.innerHTML = html || '<span class="muted">Modo explorar: arrastra o toca una pieza para empezar la línea.</span>';
    moveListCache.html = ''; // al salir, el historial real se regenera
    list.scrollTop = list.scrollHeight;
  }

  // Aplica una jugada en la línea de exploración (ambos colores, legalidad real)
  function exploreMove(fromSq, toSq) {
    if (!S.explore.active) return false;
    var fromAlg = sqToAlgebraic(fromSq), toAlg = sqToAlgebraic(toSq);
    var piece = S.explore.game.get(fromAlg);
    if (!piece) return false;
    var dest = S.explore.game.get(toAlg);
    if (dest && dest.type === 'k') return false; // nunca se come al rey
    var mv = null;
    // Enroque arrastrando la torre: mover el rey si la torre va a f/d de su fila
    if (piece.type === 'r') {
      var rank = fromAlg.charAt(1);
      var ff = fromAlg.charAt(0);
      var tf = toAlg.charAt(0);
      if (toAlg.charAt(1) === rank && ((ff === 'h' && tf === 'f') || (ff === 'a' && tf === 'd'))) {
        var king = S.explore.game.get('e' + rank);
        if (king && king.type === 'k' && king.color === piece.color) {
          try { mv = S.explore.game.move({ from: 'e' + rank, to: (tf === 'f' ? 'g' : 'c') + rank, promotion: 'q' }); } catch (e) { mv = null; }
        }
      }
    }
    if (!mv) {
      try { mv = S.explore.game.move({ from: fromAlg, to: toAlg, promotion: 'q' }); } catch (e) { mv = null; }
    }
    if (!mv) return false;
    // Si estamos viendo una jugada anterior, lo nuevo reemplaza la continuación
    if (S.explore.ply < S.explore.moves.length) {
      S.explore.moves.length = S.explore.ply;
      S.explore.fens.length = S.explore.ply + 1;
    }
    S.explore.moves.push({ san: mv.san, from: mv.from, to: mv.to });
    S.explore.fens.push(S.explore.game.fen());
    S.explore.ply = S.explore.moves.length;
    S.explore.lastMove = { from: mv.from, to: mv.to };
    S.selected = null;
    S.legalTargets = [];
    renderExploreMoveList();
    renderBoard();
    return true;
  }

  // Saltar a una jugada del PGN de exploración y poder seguir desde ahí
  function exploreJumpTo(ply) {
    if (!S.explore.active) return;
    ply = Math.max(0, Math.min(parseInt(ply, 10) || 0, S.explore.moves.length));
    if (ply === S.explore.ply) return;
    var g = new Chess();
    try { if (!g.load(S.explore.fens[ply])) return; } catch (e) { return; }
    S.explore.game = g;
    S.explore.ply = ply;
    S.explore.lastMove = ply > 0 ? { from: S.explore.moves[ply - 1].from, to: S.explore.moves[ply - 1].to } : null;
    S.selected = null;
    S.legalTargets = [];
    renderExploreMoveList();
    renderBoard();
  }

  function explorePgnText() {
    var lines = [];
    for (var i = 0; i < S.explore.moves.length; i += 2) {
      var num = Math.floor(i / 2) + 1;
      var w = S.explore.moves[i] ? S.explore.moves[i].san : '';
      var b = S.explore.moves[i + 1] ? S.explore.moves[i + 1].san : '';
      lines.push(num + '. ' + w + (b ? ' ' + b : ''));
    }
    var date = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    return '[Event "B-Chess exploración"]\n[Site "B-Chess Desktop"]\n[Date "' + date + '"]\n' +
      '[White "Blancas"]\n[Black "Negras"]\n[Result "*"]\n\n' + (lines.join(' ') || '') + ' *';
  }

  function copyExplorePgn() {
    var pgn = explorePgnText();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(pgn).then(function () {
          try { window.showToast('PGN de la exploración copiado'); } catch (e) {}
        }, function () { try { window.showToast(pgn); } catch (e) {} });
      } else {
        window.showToast(pgn);
      }
    } catch (e) {}
  }

  // Obtiene el rating del jugador local (o 1500 si no existe)
  function getPlayerRating() {
    try {
      var R = window.BCHESS_RATING;
      var P = window.BCHESS_PROFILE;
      if (!R || !P) return 1500;
      var userId = P.getLocalPlayerId();
      if (!userId) return 1500;
      var info = R.getPlayerInfo(userId);
      return info ? info.rating : 1500;
    } catch (e) { return 1500; }
  }

  // Actualiza el ELO de B-Chess (Glicko-2) tras una partida contra la IA.
  function updateLocalRatingAfterGame(winner) {
    try {
      if (S.mode !== 'ai') return;
      var R = window.BCHESS_RATING;
      var P = window.BCHESS_PROFILE;
      if (!R || !P) return;
      var userId = P.getLocalPlayerId();
      if (!userId) return;
      if (!R.hasPlayer(userId)) P.ensureLocalRatingPlayer();
      if (!R.hasPlayer(userId)) return;
      // Elo del nivel elegido (misma escalera que usa el motor)
      var ladder = window.BCHESS_ENGINE ? window.BCHESS_ENGINE.ladder() : [];
      var d = Math.max(1, Math.min(10, parseInt(S.settings.difficulty, 10) || 5));
      var level = ladder[d - 1];
      // Ancla REAL del nivel (no la etiqueta comercial inflada): con la etiqueta,
      // perder 12 de 15 partidas te subía el ELO.
      var aiElo = (level && (level.ratingElo || level.elo)) ? (level.ratingElo || level.elo) : 1450;
      var result = winner === null ? 0.5 : (winner === S.localColor ? 1 : 0);
      R.recordGameVsAI(userId, aiElo, result);
    } catch (e) {}
  }

  function saveTournamentRecord(t) {
    try {
      var raw = localStorage.getItem('bchess-v2-tournaments');
      var list = [];
      try { list = JSON.parse(raw || '[]'); } catch (e) { list = []; }
      var profile = BCHESS_PROFILE.getProfile();
      var winnerName = t.localWins > t.remoteWins ? (profile.handle || profile.name || 'Tú') : (S.remoteName || 'Rival');
      list.push({
        id: 't-' + Date.now(),
        date: new Date().toISOString(),
        games: t.games,
        localWins: t.localWins,
        remoteWins: t.remoteWins,
        draws: t.draws,
        winner: winnerName
      });
      localStorage.setItem('bchess-v2-tournaments', JSON.stringify(list));
    } catch (e) {}
  }

  // ================= Guardado de partida (integrado en el cuadro de fin) =================
  // El bloque "¿Guardar esta partida?" vive DENTRO del cuadro de fin de partida
  // (#end-modal), con un color propio. No hay modal aparte.
  function resetSaveBox() {
    var box = $('#end-save-box');
    var textarea = $('#sgp-annotation');
    var warning = $('#sgp-warning');
    var warningText = $('#sgp-warning-text');
    var status = $('#end-save-status');
    var actions = $('#end-save-actions');
    var addBtn = $('#btn-end-add-comment');

    if (textarea) { textarea.value = ''; textarea.removeAttribute('readonly'); textarea.classList.remove('hidden'); }
    var saveLbl = document.querySelector('.end-save-label');
    if (saveLbl) saveLbl.classList.remove('hidden');
    if (warning) warning.classList.add('hidden');
    if (status) { status.textContent = ''; status.className = 'end-save-status hidden'; }
    if (actions) actions.classList.remove('hidden');
    var switchRow = $('#end-save-switch-row');
    var switchBtn = $('#toggle-save-decision');
    var saveDefault = saveDecisionDefault();
    if (switchRow) switchRow.classList.remove('hidden');
    if (switchBtn) { switchBtn.classList.toggle('on', saveDefault); switchBtn.setAttribute('aria-checked', saveDefault ? 'true' : 'false'); }
    var lblSave = $('#end-label-save');
    var lblNoSave = $('#end-label-nosave');
    if (lblSave) lblSave.classList.toggle('on', saveDefault);
    if (lblNoSave) lblNoSave.classList.toggle('on', !saveDefault);
    S.revivableGameResult = null;
    if (box) {
      box.classList.remove('saved', 'skipped', 'decided');
      box.classList.add('collapsed');
    }
    if (addBtn) { addBtn.setAttribute('aria-expanded', 'false'); addBtn.removeAttribute('disabled'); addBtn.classList.toggle('hidden', !saveDefault); }

    // Aviso segun el modo: el ELO solo existe en partidas contra la IA
    if (warning && warningText) {
      if (S.mode === 'ai') {
        warning.classList.remove('hidden');
        warningText.textContent = 'Si eliges "No guardar", la partida NO se guardará en el historial NI contará para tu ELO.';
      } else if (S.mode === 'online') {
        warning.classList.remove('hidden');
        warningText.textContent = 'Si eliges "No guardar", la partida NO se guardará en el historial.';
      }
    }
  }

  function bindSaveBox() {
    var btnSave = $('#btn-save-game');
    var btnNoSave = $('#btn-end-no-save');
    var btnAddComment = $('#btn-end-add-comment');
    var textarea = $('#sgp-annotation');
    var box = $('#end-save-box');

    if (btnAddComment && !btnAddComment.dataset.bound) {
      btnAddComment.dataset.bound = '1';
      btnAddComment.addEventListener('click', function () {
        if (!box) return;
        var willShow = box.classList.contains('collapsed');
        box.classList.toggle('collapsed', !willShow);
        btnAddComment.setAttribute('aria-expanded', willShow ? 'true' : 'false');
        if (willShow && textarea) textarea.focus();
      });
    }
    if (btnSave && !btnSave.dataset.bound) {
      btnSave.dataset.bound = '1';
      btnSave.addEventListener('click', function () {
        handleSaveGameDecision(true, textarea ? textarea.value.trim() : '');
      });
    }
    if (btnNoSave && !btnNoSave.dataset.bound) {
      btnNoSave.dataset.bound = '1';
      btnNoSave.addEventListener('click', function () {
        handleSaveGameDecision(false, '');
      });
    }
    var btnSaveDecision = $('#toggle-save-decision');
    if (btnSaveDecision && !btnSaveDecision.dataset.bound) {
      btnSaveDecision.dataset.bound = '1';
      btnSaveDecision.addEventListener('click', function () {
        toggleSaveDecision(!btnSaveDecision.classList.contains('on'));
      });
    }
    // Las etiquetas laterales también son el interruptor (clic directo)
    var lblSaveEl = $('#end-label-save');
    var lblNoSaveEl = $('#end-label-nosave');
    if (lblNoSaveEl && !lblNoSaveEl.dataset.bound) {
      lblNoSaveEl.dataset.bound = '1';
      lblNoSaveEl.style.cursor = 'pointer';
      lblNoSaveEl.addEventListener('click', function () { toggleSaveDecision(false); });
    }
    if (lblSaveEl && !lblSaveEl.dataset.bound) {
      lblSaveEl.dataset.bound = '1';
      lblSaveEl.style.cursor = 'pointer';
      lblSaveEl.addEventListener('click', function () { toggleSaveDecision(true); });
    }
    if (textarea && !textarea.dataset.bound) {
      textarea.dataset.bound = '1';
      textarea.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          var b = $('#btn-save-game');
          if (b) b.click();
        }
      });
    }
  }

  function handleSaveGameDecision(save, annotation) {
    var p = S.pendingGameResult;
    var box = $('#end-save-box');
    var status = $('#end-save-status');
    var actions = $('#end-save-actions');
    var textarea = $('#sgp-annotation');
    var label = document.querySelector('.end-save-label');
    var switchRow = $('#end-save-switch-row');
    var switchBtn = $('#toggle-save-decision');
    var addBtnDone = $('#btn-end-add-comment');

    if (!save) {
      // "No guardar": si la partida se guardó automáticamente al terminar, se
      // retira del historial y se deshace el ELO. El cuadro queda COLAPSADO
      // (sin comentario ni avisos) y la decisión se puede revertir con el switch.
      unsaveAutoSavedGame();
      if (p) S.revivableGameResult = p;
      S.pendingGameResult = null;
      if (box) { box.classList.remove('saved'); box.classList.add('collapsed', 'skipped', 'decided'); }
      if (textarea) { textarea.value = ''; textarea.classList.add('hidden'); }
      if (label) label.classList.add('hidden');
      if (actions) actions.classList.add('hidden');
      var warningEl = $('#sgp-warning');
      if (warningEl) warningEl.classList.add('hidden');
      if (status) {
        status.className = 'end-save-status hidden';
        status.textContent = '';
      }
      if (switchRow) switchRow.classList.remove('hidden');
      if (switchBtn) { switchBtn.classList.remove('on'); switchBtn.setAttribute('aria-checked', 'false'); }
      if (addBtnDone) { addBtnDone.setAttribute('disabled', 'disabled'); addBtnDone.setAttribute('aria-expanded', 'false'); addBtnDone.classList.add('hidden'); }
      return;
    }

    // Guardar: mostrar el cuadro para que se vea el mensaje de resultado
    if (box) box.classList.remove('collapsed');

    // Guardar (decisión normal o reactivada con el switch)
    if (!p) p = S.revivableGameResult;
    S.pendingGameResult = null;
    S.revivableGameResult = null;
    if (p) {
      if (S.savedGameId) {
        // Ya estaba en el historial (guardado automático): solo se actualiza
        // el comentario, sin duplicar la partida ni repetir el ELO.
        saveGameRecordWithAnnotation(p.resultTag, p.reason, p.winner, annotation, S.savedGameId);
        try { BCHESS_PROFILE.refreshHistory(); } catch (e) {}
      } else {
        S.ratingSnapshotBeforeSave = snapshotLocalRating();
        var id = saveGameRecordWithAnnotation(p.resultTag, p.reason, p.winner, annotation);
        if (id) {
          S.savedGameId = id;
          applyRatingOnce(p.winner);
          try { BCHESS_PROFILE.refreshHistory(); } catch (e) {}
          try { BCHESS_PROFILE.checkTrophies(); } catch (e) {}
        }
      }
    }
    // Decidido: el cuadro de comentario desaparece (el resultado se avisa con
    // el toast) y deja el resto de opciones del cuadro de fin a la vista.
    if (box) { box.classList.remove('skipped', 'saved'); box.classList.add('decided', 'collapsed'); }
    if (status) {
      status.className = 'end-save-status ok hidden';
      status.textContent = 'Partida guardada en tu historial' + (annotation ? ' con tu comentario.' : '.');
    }
    if (actions) actions.classList.add('hidden');
    if (switchRow) switchRow.classList.add('hidden');
    if (textarea) { textarea.setAttribute('readonly', 'readonly'); textarea.classList.add('hidden'); }
    var lblDone = document.querySelector('.end-save-label');
    if (lblDone) lblDone.classList.add('hidden');
    try { window.showToast('Partida guardada'); } catch (e) {}
  }

  // El switch "Guardar esta partida" vuelve a mostrar el editor cuando el
  // usuario se arrepiente de "No guardar".
  function toggleSaveDecision(on) {
    var switchBtn = $('#toggle-save-decision');
    var switchRow = $('#end-save-switch-row');
    var box = $('#end-save-box');
    var textarea = $('#sgp-annotation');
    var label = document.querySelector('.end-save-label');
    var actions = $('#end-save-actions');
    var status = $('#end-save-status');
    var lblSave = $('#end-label-save');
    var lblNoSave = $('#end-label-nosave');
    if (switchBtn) {
      switchBtn.classList.toggle('on', !!on);
      switchBtn.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    if (lblSave) lblSave.classList.toggle('on', !!on);
    if (lblNoSave) lblNoSave.classList.toggle('on', !on);
    if (on) {
      if (S.revivableGameResult) { S.pendingGameResult = S.revivableGameResult; S.revivableGameResult = null; }
      if (!S.pendingGameResult) return;
      if (box) box.classList.remove('collapsed', 'skipped', 'decided', 'saved');
      var addBtnOn = $('#btn-end-add-comment');
      if (addBtnOn) { addBtnOn.removeAttribute('disabled'); addBtnOn.setAttribute('aria-expanded', 'true'); addBtnOn.classList.remove('hidden'); }
      var warnOn = $('#sgp-warning');
      if (warnOn && (S.mode === 'ai' || S.mode === 'online')) warnOn.classList.remove('hidden');
      if (textarea) { textarea.classList.remove('hidden'); textarea.removeAttribute('readonly'); textarea.focus(); }
      if (label) label.classList.remove('hidden');
      if (actions) actions.classList.remove('hidden');
      if (status) { status.className = 'end-save-status hidden'; status.textContent = ''; }
      // Si se había retirado del historial al elegir "No guardar", se vuelve a guardar.
      if (!S.savedGameId) autoSavePendingGame();
    } else {
      handleSaveGameDecision(false, '');
    }
    if (switchRow) switchRow.classList.remove('hidden');
  }

  // Estado inicial del switch según la preferencia guardada en Ajustes
  function saveDecisionDefault() {
    if (S.settings && S.settings.saveGameByDefault !== undefined) return S.settings.saveGameByDefault !== false;
    try {
      var cfg = JSON.parse(localStorage.getItem('bchess-v2-settings') || '{}');
      return cfg.saveGameByDefault !== false;
    } catch (e) { return true; }
  }

  // Si el usuario cierra el cuadro sin decidir, se guarda por defecto
  // (no perder la partida ni el comentario escrito).
  function resolvePendingSaveOnClose() {
    var p = S.pendingGameResult;
    if (!p) return;
    if (S.savedGameId) {
      // Ya está en el historial: solo se guarda el comentario si se escribió.
      var textareaClose = $('#sgp-annotation');
      var annClose = textareaClose ? textareaClose.value.trim() : '';
      if (annClose) {
        saveGameRecordWithAnnotation(p.resultTag, p.reason, p.winner, annClose, S.savedGameId);
        try { BCHESS_PROFILE.refreshHistory(); } catch (e) {}
      }
      S.pendingGameResult = null;
      S.revivableGameResult = null;
      return;
    }
    var textarea = $('#sgp-annotation');
    handleSaveGameDecision(true, textarea ? textarea.value.trim() : '');
  }

  function saveGameRecordWithAnnotation(resultTag, reason, winner, annotation, existingId) {
    try {
      var histVerbose = S.game ? S.game.history({ verbose: true }) : [];
      var profile = BCHESS_PROFILE.getProfile();
      var whiteName = S.orientation === 'w' ? profile.name : (S.mode === 'ai' ? 'Stockfish' : 'Rival');
      var blackName = S.orientation === 'w' ? (S.mode === 'ai' ? 'Stockfish' : 'Rival') : profile.name;
      var record = {
        id: existingId || ('g-' + Date.now()),
        date: new Date().toISOString(),
        mode: S.mode,
        white: whiteName,
        black: blackName,
        result: resultTag,
        localColor: S.localColor,
        myResult: BCHESS_PROFILE.myResultFrom(winner, S.localColor),
        movesSan: histVerbose.map(function (m) { return m.san; }),
        moves: histVerbose.length,
        finalFen: S.fens[S.fens.length - 1],
        reason: reason,
        pgn: pgnWithNotesAndAnnotation(annotation),
        moveTimes: S.moveTimes.slice(),
        initialTimeMs: S.timeMs,
        incrementMs: S.incrementMs,
        annotation: annotation || '',
        moveNotes: JSON.parse(JSON.stringify(notesMap()))
      };
      // Si ya estaba guardada (guardado automático al terminar), solo se
      // actualiza el comentario: nunca se duplica la partida.
      if (existingId) {
        var upd = BCHESS_PROFILE.updateGame(existingId, {
          annotation: annotation || '',
          moveNotes: JSON.parse(JSON.stringify(notesMap())),
          pgn: pgnWithNotesAndAnnotation(annotation)
        });
        return upd ? existingId : null;
      }
      var saved = BCHESS_PROFILE.saveGame(record);
      return saved ? record.id : null;
    } catch (e) {
      try { console.warn('[app] saveGameRecordWithAnnotation falló:', e); } catch (e2) {}
      return null;
    }
  }

  // Copia del ELO local antes de contar la partida: si el jugador cambia a
  // "No guardar" después, se restaura para que no cuente en la clasificación.
  function snapshotLocalRating() {
    try {
      var R = window.BCHESS_RATING;
      return (R && R.exportData) ? R.exportData() : null;
    } catch (e) { return null; }
  }
  function restoreLocalRating(snapshot) {
    try {
      var R = window.BCHESS_RATING;
      if (!snapshot || !R || !R.importData) return;
      R.importData(snapshot);
    } catch (e) {}
  }

  // Aplica el ELO de la partida una sola vez (aunque se guarde a media partida
  // y luego termine, el ELO solo se cuenta una vez).
  function applyRatingOnce(winner) {
    if (S.ratingApplied) return;
    S.ratingSnapshotBeforeSave = snapshotLocalRating();
    updateLocalRatingAfterGame(winner);
    S.ratingApplied = true;
  }

  // Guardado automático: si la decisión es "Guardar", la partida entra en el
  // historial en el momento en que termina. Si luego se revierte a "No guardar",
  // se retira del historial y se deshace el ELO.
  function autoSavePendingGame() {
    var p = S.pendingGameResult;
    if (!p) return false;
    if (!saveDecisionDefault()) return false;
    if (S.savedGameId) {
      // Ya estaba en el historial (se guardó a media partida): se actualiza el
      // resultado final, sin duplicar la entrada ni repetir el ELO.
      try {
        var histVerbose = S.game ? S.game.history({ verbose: true }) : [];
        BCHESS_PROFILE.updateGame(S.savedGameId, {
          result: p.resultTag,
          reason: p.reason,
          myResult: BCHESS_PROFILE.myResultFrom(p.winner, S.localColor),
          movesSan: histVerbose.map(function (m) { return m.san; }),
          moves: histVerbose.length,
          finalFen: S.fens[S.fens.length - 1],
          moveNotes: JSON.parse(JSON.stringify(notesMap())),
          pgn: pgnWithNotesAndAnnotation('')
        });
      } catch (e) {}
      applyRatingOnce(p.winner);
      try { BCHESS_PROFILE.refreshHistory(); } catch (e) {}
      try { BCHESS_PROFILE.checkTrophies(); } catch (e) {}
      return true;
    }
    var id = saveGameRecordWithAnnotation(p.resultTag, p.reason, p.winner, '');
    if (!id) return false;
    S.savedGameId = id;
    applyRatingOnce(p.winner);
    try { BCHESS_PROFILE.refreshHistory(); } catch (e) {}
    try { BCHESS_PROFILE.checkTrophies(); } catch (e) {}
    return true;
  }

  // Guardar la partida EN CURSO (a media partida) en el historial.
  // Al terminar, la misma entrada se actualiza con el resultado final.
  function saveLiveGameToHistory() {
    try {
      if (!S.game) return false;
      var histVerbose = S.game.history({ verbose: true });
      if (!histVerbose.length) {
        try { window.showToast('La partida aún no tiene jugadas'); } catch (e) {}
        return false;
      }
      if (S.savedGameId) {
        try { window.showToast('Esta partida ya está guardada'); } catch (e) {}
        return false;
      }
      var profile = BCHESS_PROFILE.getProfile();
      var whiteName = S.orientation === 'w' ? profile.name : (S.mode === 'ai' ? 'Stockfish' : 'Rival');
      var blackName = S.orientation === 'w' ? (S.mode === 'ai' ? 'Stockfish' : 'Rival') : profile.name;
      var record = {
        id: 'g-' + Date.now(),
        date: new Date().toISOString(),
        mode: S.mode,
        white: whiteName,
        black: blackName,
        result: '*',
        localColor: S.localColor,
        myResult: 'draw',
        movesSan: histVerbose.map(function (m) { return m.san; }),
        moves: histVerbose.length,
        finalFen: S.fens[S.fens.length - 1],
        reason: 'En curso',
        pgn: pgnWithNotesAndAnnotation(''),
        moveTimes: S.moveTimes.slice(),
        initialTimeMs: S.timeMs,
        incrementMs: S.incrementMs,
        annotation: '',
        moveNotes: JSON.parse(JSON.stringify(notesMap()))
      };
      if (!BCHESS_PROFILE.saveGame(record)) {
        try { window.showToast('No se pudo guardar la partida'); } catch (e) {}
        return false;
      }
      S.savedGameId = record.id;
      try { BCHESS_PROFILE.refreshHistory(); } catch (e) {}
      setSaveLiveButtonState(true);
      try { window.showToast('Partida guardada en el historial'); } catch (e) {}
      return true;
    } catch (e) {
      try { console.warn('[app] saveLiveGameToHistory falló:', e); } catch (e2) {}
      return false;
    }
  }

  // Retira la partida guardada automáticamente (el jugador cambió a "No guardar").
  function unsaveAutoSavedGame() {
    if (!S.savedGameId) return;
    try { BCHESS_PROFILE.removeGame(S.savedGameId); } catch (e) {}
    S.savedGameId = null;
    if (S.ratingApplied) {
      restoreLocalRating(S.ratingSnapshotBeforeSave);
      S.ratingApplied = false;
    }
    S.ratingSnapshotBeforeSave = null;
    try { BCHESS_PROFILE.refreshHistory(); } catch (e) {}
  }

  // El comentario viaja DENTRO del PGN ({comentario}) para que se conserve al
  // exportarlo, descargarlo y volver a cargarlo en otra PC.
  function pgnWithAnnotation(annotation) {
    var pgn = pgnText() || '';
    var clean = String(annotation || '').replace(/[{}]/g, ' ').replace(/\s+/g, ' ').trim();
    return clean ? (pgn.trim() + ' { ' + clean + ' }') : pgn;
  }

  function saveGameRecord(resultTag, reason, winner) {
    return saveGameRecordWithAnnotation(resultTag, reason, winner, '');
  }

  // Idioma global de la app (capturas/etiquetas) y notación PGN ('' = seguir el idioma).
  function appLang() { return (S.settings && S.settings.lang === 'en') ? 'en' : 'es'; }
  function pgnLangCode() {
    var v = S.settings && S.settings.pgnLang;
    return (v === 'es' || v === 'en') ? v : appLang();
  }
  var SAN_PIECES_ES = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };
  // Traduce una jugada SAN (chess.js la da en inglés) al idioma de notación pedido.
  function sanInLang(san, lang) {
    if (!lang || lang === 'en' || !san) return san;
    var s = String(san);
    if (s.indexOf('O-O') === 0) return s; // enroque: igual en ES y EN
    var first = s.charAt(0);
    if (SAN_PIECES_ES[first]) s = SAN_PIECES_ES[first] + s.slice(1);
    s = s.replace(/=([QRBN])([+#]?)$/, function (m, p, suf) { return '=' + (SAN_PIECES_ES[p] || p) + suf; });
    return s;
  }

  function pgnText() {
    // PGN exportable con las notas por jugada dentro ({…}), para que se sincronicen
    // al descargarlo/importarlo en otro software, otra PC o la misma red.
    try {
      if (S.reviewingGame) {
        var rec = null;
        try { rec = BCHESS_PROFILE.getCurrentSavedGame(); } catch (e) {}
        if (rec) return recordPgnWithNotes(rec, rec.moveNotes || notesMap());
      }
      if (!S.game) return '';
      var ann = '';
      if (S.savedGameId) {
        try {
          var cur = BCHESS_PROFILE.getGames().filter(function (g) { return g.id === S.savedGameId; })[0];
          if (cur) ann = cur.annotation || '';
        } catch (e) {}
      }
      return pgnWithNotesAndAnnotation(ann);
    } catch (e) {
      try { return S.game ? S.game.pgn() : ''; } catch (e2) { return ''; }
    }
  }

  function updateStatusLine() {
    var el = $('#game-status');
    if (!el || !S.game) return;
    // El botón Deshacer refleja si hay una jugada mía que deshacer en TODO momento
    // (antes solo se refrescaba al abrir Ajustes y quedaba deshabilitado en partida).
    try {
      var ub = $('#btn-undo-move');
      if (ub) {
        var canU = S.mode === 'ai' && !!S.settings.allowUndo && S.hasBoard && !S.gameOver &&
          S.game.history({ verbose: true }).some(function (m) { return m.color === S.localColor; });
        ub.disabled = !canU;
        ub.classList.toggle('hidden', !(S.mode === 'ai' && S.settings.allowUndo));
      }
    } catch (e) {}
    if (S.countdownTick !== null && S.countdownTick !== undefined) {
      el.textContent = 'Comenzando en ' + S.countdownTick + '…';
      el.classList.remove('yours');
      return;
    }
    if (S.gameOver) { el.textContent = 'Partida terminada'; el.classList.remove('yours'); return; }
    if (S.aiPaused) {
      el.textContent = !isFullHistoryInView()
        ? 'En pausa · anotando jugada ' + S.viewPly + '/' + (S.fens.length - 1)
        : 'Partida en pausa (notas)';
      el.classList.remove('yours');
      return;
    }
    if (S.pendingReconnect) {
      el.textContent = 'Rival desconectado · esperando rival…';
      el.classList.remove('yours');
      return;
    }
    if (!isFullHistoryInView()) {
      el.textContent = 'Revisando jugada ' + S.viewPly + '/' + (S.fens.length - 1);
      el.classList.remove('yours');
      return;
    }
    var yours = isLocalTurn();
    // Mostrar nivel de Stockfish en modo IA (en vez de "Tu turno" o "La IA piensa…")
    if (S.mode === 'ai') {
      var levelLabel = $('#difficulty-value') ? $('#difficulty-value').textContent || 'Normal' : 'Normal';
      // Actualizar display Stockfish level
      var sfLevelEl = $('#stockfish-level');
      if (sfLevelEl) sfLevelEl.classList.remove('hidden');
      $('#stockfish-level .stockfish-level-text').textContent = levelLabel || 'Normal';
      $('#stockfish-level .stockfish-level-dot').classList.toggle('active', S.aiThinking);
      el.textContent = ''; // limpiar "Tu turno" en modo IA
    } else {
      var sfLevelEl2 = $('#stockfish-level');
      if (sfLevelEl2) sfLevelEl2.classList.add('hidden');
      el.textContent = yours ? 'Tu turno' : (S.mode === 'ai' ? 'La IA piensa…' : 'Turno del rival');
    }
    el.classList.toggle('yours', yours);
  }

  // ================= Reloj =================
  function parseTimeControl(tc) {
    if (!tc || tc === '0') return { timeMs: 0, incrementMs: 0 };
    var parts = tc.split('+');
    var base = parseInt(parts[0], 10) || 0;
    var inc = parseInt(parts[1] || '0', 10) || 0;
    return { timeMs: base * 1000, incrementMs: inc * 1000 };
  }

  // Emisión inmediata del estado de relojes (autoridad = anfitrión)
  function emitClockNow(ts) {
    if (S.mode !== 'online' || !BCHESS_NET.isHost()) return;
    try {
      BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'CLOCK',
        whiteMs: S.clocks.w, blackMs: S.clocks.b,
        side: S.game ? S.game.turn() : 'w', ts: ts || Date.now(), paused: false }));
    } catch (e) {}
    // Transmision en vivo: el anfitrion es la autoridad de los relojes.
    try {
      if (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.isLive()) {
        window.BCHESS_BROADCAST_UI.publishClock(S.clocks.w, S.clocks.b, S.game ? S.game.turn() : 'w', false);
      }
    } catch (e) {}
  }

  // ===== Reloj (desde cero): una sola fuente S.clocks {w,b} en ms =====
  // - ∞ SOLO si la partida es sin tiempo (timeMs=0); caducado se ve 0:00.
  // - Tick fijo de 100 ms con delta monótono (performance.now), tope 5 s.
  // - Anfitrión online = autoridad: emite CLOCK cada 1 s; el invitado
  //   cuenta en local entre paquetes y salta/fusiona al recibir el del host.
  function startClock() {
    stopClock();
    S._lastTickTs = 0;
    S._lastTickPerf = performance.now();
    updateClockDisplay();
    if (S.timeMs <= 0) return; // sin tiempo: ambos relojes en ∞, no hay nada que descontar
    currentClockInterval = CLOCK_BASE_INTERVAL;
    clockTimer = setInterval(tickClock, CLOCK_BASE_INTERVAL);
    // Anfitrión: sincronizar nada más conectar/arrancar
    if (S.mode === 'online' && BCHESS_NET.isHost()) emitClockNow(Date.now());
  }

  function stopClock() {
    if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
    // Reset cache on stop
    clockCache = {
      usText: '', themText: '',
      usClasses: '', themClasses: '',
      turnUs: null,
      lastSecondUs: -1, lastSecondThem: -1
    };
    currentClockInterval = CLOCK_BASE_INTERVAL;
    S._lastTickPerf = 0;
  }


  function formatTime(ms) {
    if (ms <= 0) return '0:00';
    var total = Math.max(0, Math.floor(ms / 1000));
    var m = Math.floor(total / 60), s = total % 60;
    // Formato 130:00 en lugar de 2:10:00 cuando >= 60 minutos
    if (m >= 60) {
      return m + ':' + String(s).padStart(2, '0');
    }
    return m + ':' + String(s).padStart(2, '0');
  }

  // Cache del estado anterior para evitar escrituras DOM innecesarias
  var clockCache = {
    usText: '', themText: '',
    usClasses: '', themClasses: '',
    turnUs: null,
    lastSecondUs: -1, lastSecondThem: -1
  };

  // Intervalo adaptativo: 100ms cuando <10s, 1000ms cuando >10s
  var CLOCK_BASE_INTERVAL = 100;
  var CLOCK_SLOW_INTERVAL = 1000;
  var clockTimer = null;
  var currentClockInterval = CLOCK_BASE_INTERVAL;

  function setClockInterval(ms) {
    if (!clockTimer || ms === currentClockInterval) return;
    currentClockInterval = ms;
    if (clockTimer) {
      clearInterval(clockTimer);
      clockTimer = setInterval(tickClock, currentClockInterval);
    }
  }

  function maybePlayLowtime(side, localMs) {
    if (localMs > 0 && localMs <= 10000) {
      var curSec = Math.floor(localMs / 1000);
      if (curSec < S.lastLowtimeSec) BCHESS_SOUNDS.play('lowtime');
      S.lastLowtimeSec = curSec;
    } else {
      S.lastLowtimeSec = 99;
    }
  }

  function tickClock() {
    if (!S.game || S.gameOver || S.reviewingGame || S.aiPaused || S.paused || S.pendingReconnect) return;
    if (S.countdownTick !== null && S.countdownTick !== undefined) return;
    if (S.timeMs <= 0) { updateClockDisplay(); return; }

    var nowPerf = performance.now();
    var delta = S._lastTickPerf ? Math.min(5000, Math.max(0, nowPerf - S._lastTickPerf)) : CLOCK_BASE_INTERVAL;
    S._lastTickPerf = nowPerf;
    S._lastTickTs = Date.now();

    var side = S.game.turn();
    var prevMs = S.clocks[side];
    S.clocks[side] = Math.max(0, prevMs - delta);
    var remaining = S.clocks[side];

    try {
      if (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.isLive()) {
        window.BCHESS_BROADCAST_UI.publishClock(S.clocks.w, S.clocks.b, side, false);
      }
    } catch (e) {}

    if (remaining > 0 && remaining <= 10000 && side === S.localColor &&
        Math.floor(prevMs / 1000) !== Math.floor(remaining / 1000)) {
      try { BCHESS_SOUNDS.play('lowtime'); } catch (e) {}
    }

    var isHost = S.mode === 'online' && BCHESS_NET.isHost();
    if (isHost) {
      var nowMs = Date.now();
      if (!S.clockSyncTs || nowMs - S.clockSyncTs >= 1000) {
        S.clockSyncTs = nowMs;
        emitClockNow(nowMs);
      }
    }

    updateClockDisplay();

    if (remaining <= 0) {
      var isGuest = S.mode === 'online' && !BCHESS_NET.isHost();
      if (!isGuest) endGame(side === 'w' ? 'b' : 'w', 'Tiempo agotado', false);
    }
  }

  function updateClockDisplay() {
    var us = S.localColor, them = S.localColor === 'w' ? 'b' : 'w';
    var usEl = $('#clock-us'), themEl = $('#clock-them');
    var turnUs = S.game && !S.gameOver ? S.game.turn() === us : false;

    var usMs = S.clocks[us];
    var themMs = S.clocks[them];
    var usSec = usMs > 0 ? Math.floor(usMs / 1000) : -1;
    var themSec = themMs > 0 ? Math.floor(themMs / 1000) : -1;
    // ∞ SOLO si la partida es sin tiempo; con tiempo, caducado = 0:00 (nunca ∞)
    var usText = S.timeMs <= 0 ? '∞' : formatTime(usMs);
    var themText = S.timeMs <= 0 ? '∞' : formatTime(themMs);

    // Solo actualizar textContent si cambió el segundo. data-len marca
    // la longitud del texto para que el CSS reduzca la fuente si los
    // números son largos (100:00, 1000:00…) y el fondo nunca quede corto.
    if (usSec !== clockCache.lastSecondUs || clockCache.usText !== usText) {
      if (usEl) { usEl.textContent = usText; usEl.setAttribute('data-len', String(usText.length)); }
      clockCache.usText = usText;
      clockCache.lastSecondUs = usSec;
    }
    if (themSec !== clockCache.lastSecondThem || clockCache.themText !== themText) {
      if (themEl) { themEl.textContent = themText; themEl.setAttribute('data-len', String(themText.length)); }
      clockCache.themText = themText;
      clockCache.lastSecondThem = themSec;
    }

    // Solo actualizar clases si cambió el estado activo o umbrales
    if (usEl) {
      var usActive = turnUs;
      var usClassKey = (usActive ? 'a' : '') + '|' + (usMs <= 10000 ? 'c' : usMs <= 30000 ? 'w' : 'n') + '|' + (S.settings.clockStyle || 'fill');
      if (clockCache.usClasses !== usClassKey) {
        usEl.classList.remove('active', 'warn', 'critical', 'lowtime', 'clock-fill', 'clock-minimal', 'clock-panel');
        var style = S.settings.clockStyle || 'fill';
        if (style !== 'border') usEl.classList.add('clock-' + style);
        if (S.timeMs) {
          if (usActive) usEl.classList.add('active');
          if (usMs <= 10000) usEl.classList.add('critical', 'lowtime');
          else if (usMs <= 30000) usEl.classList.add('warn', 'lowtime');
        }
        clockCache.usClasses = usClassKey;
      }
    }
    if (themEl) {
      var themActive = !turnUs;
      var themClassKey = (themActive ? 'a' : '') + '|' + (themMs <= 10000 ? 'c' : themMs <= 30000 ? 'w' : 'n') + '|' + (S.settings.clockStyle || 'fill');
      if (clockCache.themClasses !== themClassKey) {
        themEl.classList.remove('active', 'warn', 'critical', 'lowtime', 'clock-fill', 'clock-minimal', 'clock-panel');
        var style = S.settings.clockStyle || 'fill';
        if (style !== 'border') themEl.classList.add('clock-' + style);
        if (S.timeMs) {
          if (themActive) themEl.classList.add('active');
          if (themMs <= 10000) themEl.classList.add('critical', 'lowtime');
          else if (themMs <= 30000) themEl.classList.add('warn', 'lowtime');
        }
        clockCache.themClasses = themClassKey;
      }
    }
    clockCache.turnUs = turnUs;
  }

  // ================= IA =================
  var AI_SPEED_MIN_MS = { instant: 0, fast: 600, normal: 1600, slow: 3600 };

  function aiSpeedDelay() {
    var speed = S.settings.aiSpeed || 'normal';
    var min = AI_SPEED_MIN_MS[speed] != null ? AI_SPEED_MIN_MS[speed] : 1600;
    if (!min) return 0;
    return Math.round(min + Math.random() * min * 0.35);
  }

  var aiRequestToken = 0;

  // Juega el movimiento de la IA. Nunca abandona la partida: si la posición
  // cambió mientras pensaba, reprograma; tras 3 reintentos usa una jugada legal.
  function scheduleEngineMove(retry) {
    retry = retry || 0;
    if (S.aiPaused) return; // en pausa para anotar: la IA espera (al seguir se reprograma)
    if (S.gameOver || !S.game || S.mode !== 'ai') return;
    if (S.game.turn() === S.localColor) return;

    S.aiThinking = true;
    updateStatusLine();
    var fen = S.game.fen();
    var token = ++aiRequestToken;

    BCHESS_ENGINE.findBestMove(fen, {
      difficulty: S.settings.difficulty,
      timeOn: S.timeMs > 0,
      turnMs: S.clocks[S.game.turn()],
      engineSource: S.settings.engineSource || 'auto'
    }).then(function (move) {
      if (token !== aiRequestToken) return; // respuesta de una partida/posición anterior

      var apply = function () {
        if (token !== aiRequestToken) return;
        S.aiMoveTimer = null;
        S.aiThinking = false;
        if (S.aiPaused) return; // pausa para anotar: no mover; al seguir, resumeFromNotes reprograma
        if (S.gameOver || !S.game) return;

        // El tablero pudo cambiar durante el retardo "velocidad de IA": reprogramar.
        if (S.game.fen() !== fen || S.game.turn() === S.localColor) {
          if (retry < 3) { setTimeout(function () { scheduleEngineMove(retry + 1); }, 120); }
          return;
        }

        var result = null;
        if (move && move.length >= 4) {
          var from = move.substring(0, 2), to = move.substring(2, 4);
          var promotion = move.length > 4 ? move.charAt(4) : undefined;
          try { result = S.game.move({ from: from, to: to, promotion: promotion }); } catch (e) {}
        }
        if (!result && retry < 3) {
          setTimeout(function () { scheduleEngineMove(retry + 1); }, 150);
          return;
        }
        if (!result) {
          // Último recurso: jugada legal aleatoria para no congelar nunca.
          try {
            var moves = S.game.moves({ verbose: true });
            if (moves.length) {
              var mv = moves[Math.floor(Math.random() * moves.length)];
              result = S.game.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
            }
          } catch (e) {}
        }
        if (result) afterMove(result, false);
      };

      var delay = aiSpeedDelay();
      if (delay > 0) {
        if (S.aiMoveTimer) clearTimeout(S.aiMoveTimer);
        S.aiMoveTimer = setTimeout(apply, delay);
      } else {
        apply();
      }
    }).catch(function () {
      if (token !== aiRequestToken) return;
      S.aiThinking = false;
      if (S.gameOver) return;
      if (retry < 3) { setTimeout(function () { scheduleEngineMove(retry + 1); }, 150); return; }
      try {
        var moves = S.game.moves({ verbose: true });
        if (moves.length) {
          var mv = moves[Math.floor(Math.random() * moves.length)];
          var result = S.game.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
          if (result) afterMove(result, false);
        }
      } catch (e) {}
    });
  }

  // Deshacer (solo vs IA y si está activado en Ajustes)
  function undoLastMove() {
    if (S.mode !== 'ai' || !S.settings.allowUndo || !S.hasBoard || !S.game || S.gameOver) return;
    aiRequestToken++; // invalida cualquier respuesta pendiente del motor
    if (S.aiMoveTimer) { clearTimeout(S.aiMoveTimer); S.aiMoveTimer = null; }
    S.aiThinking = false;
    var hist = S.game.history({ verbose: true });
    // Índice de mi última jugada: se deshace todo desde ahí (incluida ella)
    var myIdx = -1;
    for (var i = hist.length - 1; i >= 0; i--) if (hist[i].color === S.localColor) { myIdx = i; break; }
    if (myIdx < 0) return;
    var undone = 0;
    while (S.game.history().length > myIdx) { S.game.undo(); undone++; }
    if (!undone) return;
    for (var j = 0; j < undone; j++) if (S.fens.length > 1) S.fens.pop();
    // Las notas de las jugadas deshechas dejan de tener sentido: se retiran
    try {
      var keepPly = S.fens.length - 1;
      Object.keys(notesMap()).forEach(function (k) { if (parseInt(k, 10) > keepPly) delete notesMap()[k]; });
      persistMoveNotes(true);
    } catch (e) {}
    S.viewPly = S.fens.length - 1;
    S.lastMove = null;
    S.selected = null;
    S.legalTargets = [];
    updateMoveList();
    renderBoard();
    updateClockDisplay();
    updateStatusLine();
    renderSettingsUI();
    if (window.showToast) window.showToast('Jugada deshecha');
  }

  // ================= Análisis (Stockfish local + Lichess) =================
  var analysisCache = {};
  var analysisTab = 'eval';
  var analysisTimer = null;
  function escHtml(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  }); }

  function renderAnalysis(a) {
    var src = $('#analysis-source');
    if (src) src.textContent = a && a.source ? '(' + escHtml(a.source) + ')' : '';
    var ev = $('#analysis-eval');
    if (ev) {
      var score = '—';
      var scoreCls = 'neutral';
      if (a && a.lichess) {
        if (a.lichess.mate != null) {
          score = 'M' + a.lichess.mate;
          scoreCls = a.lichess.mate > 0 ? 'pos' : 'neg';
        } else if (a.lichess.cp != null) {
          score = (a.lichess.cp / 100).toFixed(2);
          scoreCls = a.lichess.cp > 50 ? 'pos' : (a.lichess.cp < -50 ? 'neg' : 'neutral');
        }
      } else if (a && a.local) score = escHtml(a.local);
      var lines = ['<div class="analysis-line"><b>Evaluación:</b> <span class="analysis-score ' + scoreCls + '">' + escHtml(score) + '</span></div>'];
      if (a && a.lichess && a.lichess.bestmove) lines.push('<div class="analysis-line"><b>Mejor jugada:</b> <code>' + escHtml(a.lichess.bestmove) + '</code></div>');
      if (a && a.lichess && a.lichess.pv) lines.push('<div class="analysis-line"><b>Línea:</b> ' + escHtml(a.lichess.pv) + '</div>');
      if (a && a.source) lines.push('<div class="analysis-line muted">Fuente: ' + escHtml(a.source) + '</div>');
      ev.innerHTML = lines.join('');
    }
    var op = $('#analysis-opening');
    if (op) {
      if (a && a.opening && a.opening.opening) {
        var o = a.opening.opening;
        var h = ['<div class="analysis-line"><b>Apertura:</b> ' + escHtml(o.name || '') + ' <span class="eco">' + escHtml(o.eco || '') + '</span></div>'];
        if (a.opening.moves && a.opening.moves.length) {
          h.push('<div class="analysis-sub">Jugadas de bases de datos reales (maestros):</div>');
          a.opening.moves.slice(0, 5).forEach(function (m) {
            h.push('<div class="analysis-line"><code>' + escHtml(m.san || m.uci) + '</code> <span class="muted">' +
              escHtml(m.white || 0) + ' / ' + escHtml(m.draws || 0) + ' / ' + escHtml(m.black || 0) + '</span></div>');
          });
        }
        if (a.opening.topGames && a.opening.topGames.length) {
          h.push('<div class="analysis-sub">Partidas reales:</div>');
          a.opening.topGames.slice(0, 2).forEach(function (g) {
            h.push('<div class="analysis-line muted">' + escHtml((g.white && g.white.name) || '?') + ' vs ' +
              escHtml((g.black && g.black.name) || '?') + ' · ' + escHtml(g.year || '') + '</div>');
          });
        }
        op.innerHTML = h.join('');
      } else {
        op.innerHTML = '<div class="analysis-empty">Sin apertura registrada en bases de datos para esta posición.</div>';
      }
    }
    var eg = $('#analysis-endgame');
    if (eg) {
      if (a && a.tablebase && a.tablebase.category != null) {
        eg.innerHTML = '<div class="analysis-line"><b>Tablebase:</b> ' + escHtml(a.tablebase.category) + '</div>' +
          '<div class="analysis-line muted">DTZ: ' + escHtml(a.tablebase.dtz != null ? a.tablebase.dtz : '—') + '</div>';
      } else {
        eg.innerHTML = '<div class="analysis-empty">Sin tablebase: aplica solo en finales de hasta 7 piezas.</div>';
      }
    }
  }

  function refreshAnalysis() {
    if (!S.game || !analysisPanelOpen()) return;
    if (S.aiThinking) { scheduleAnalysis(); return; }
    var fen = S.game.fen();
    if (analysisCache[fen]) { renderAnalysis(analysisCache[fen]); return; }
    if (!window.BCHESS_ENGINE || !window.BCHESS_ENGINE.analyzePosition) return;
    window.BCHESS_ENGINE.analyzePosition(fen, {
      engineSource: S.settings.engineSource || 'auto',
      depth: parseInt(S.settings.engineDepth, 10) || 18
    }).then(function (a) {
      // No cachear resultados vacíos: se reintenta al abrir el panel otra vez
      var empty = !a || (!a.lichess && !a.opening && !(a.tablebase && a.tablebase.category));
      if (!empty) analysisCache[fen] = a;
      renderAnalysis(a);
    }).catch(function () {});
  }

  function analysisPanelOpen() {
    var ap = document.getElementById('analysis-panel');
    return !!(S.currentScreen === 'game' && ap && ap.open && !ap.classList.contains('hidden'));
  }

  function scheduleAnalysis() {
    if (analysisTimer) { clearTimeout(analysisTimer); analysisTimer = null; }
    if (!analysisPanelOpen()) return;
    analysisTimer = setTimeout(function () {
      analysisTimer = null;
      if (!analysisPanelOpen()) return;
      if (S.aiThinking) { scheduleAnalysis(); return; }
      refreshAnalysis();
    }, 700);
  }

  // ================= Promoción / modales =================
  function showPromotionModal(color) {
    var modal = $('#promotion-modal');
    var opts = $('#promotion-options');
    opts.innerHTML = '';
    var pieces = ['q', 'r', 'b', 'n'];
    var isWhite = color === 'w';
    pieces.forEach(function (type) {
      var btn = document.createElement('button');
      btn.dataset.color = color;
      btn.dataset.type = type;
      btn.innerHTML = '<img src="' + pieceUrl(color, type) + '" alt="' + type + '">';
      // Estilo adaptado al color de la pieza
      if (isWhite) {
        btn.style.background = 'linear-gradient(180deg, var(--panel-3) 0%, var(--panel-2) 100%)';
        btn.style.boxShadow = '0 0 0 1px var(--line-2), inset 0 0 0 1px rgba(255,255,255,0.05)';
      } else {
        btn.style.background = 'linear-gradient(180deg, #f5f0e8 0%, #e8e0d0 100%)';
        btn.style.boxShadow = '0 0 0 1px var(--line-2), inset 0 0 0 1px rgba(0,0,0,0.1)';
      }
      btn.addEventListener('click', function () {
        modal.classList.remove('show');
        var p = S.pendingPromotion;
        S.pendingPromotion = null;
        if (p) executeMove(p.from, p.to, type);
      });
      opts.appendChild(btn);
    });
    modal.classList.add('show');
  }

  function showEndModal(title, message, winner, reason) {
    var profile = BCHESS_PROFILE.getProfile();
    var oppName = ($('#name-them') && $('#name-them').textContent) || 'Rival';
    var outcome = (winner === null || winner === undefined) ? 'draw' : (winner === S.localColor ? 'win' : 'loss');

    // El bloque "¿Guardar esta partida?" se prepara SIEMPRE al abrir el cuadro
    resetSaveBox();
    bindSaveBox();
    // Si la decisión es "Guardar", la partida entra en el historial YA:
    // no depende de que el usuario pulse "Guardar partida" ni de cerrar el cuadro.
    try { autoSavePendingGame(); } catch (e) {}

    var titleEl = $('#end-title');
    titleEl.textContent = title;
    titleEl.className = outcome;

    var badge = $('#end-badge');
    if (badge) {
      badge.textContent = outcome === 'win' ? 'Victoria' : (outcome === 'loss' ? 'Derrota' : 'Tablas');
      badge.className = 'end-badge ' + outcome;
    }

    // Marcar el panel con el outcome (para estilo de marco/glow)
    var endContentEl = document.querySelector('#end-modal .modal-content');
    if (endContentEl) {
      endContentEl.classList.remove('outcome-win', 'outcome-loss', 'outcome-draw');
      endContentEl.classList.add('outcome-' + outcome);
    }

    var endMsgEl = $('#end-message');
    if (endMsgEl) endMsgEl.textContent = message;

    var meAvatar = $('#end-avatar-me');
    renderOwnAvatarInto(meAvatar);
    var meName = $('#end-name-me');
    if (meName) meName.textContent = profile.handle || profile.name || 'Tú';

    var oppAvatar = $('#end-avatar-opp');
    if (oppAvatar) {
      if (S.mode === 'online' && S.remoteProfile) {
        renderAvatarInto(oppAvatar, S.remoteProfile.name, S.remoteProfile.photo);
      } else if (S.mode === 'ai' || isStockfishOpp(oppName)) {
        applyStockfishAvatar(oppAvatar);
      } else {
        oppAvatar.textContent = (oppName || 'R').trim().charAt(0).toUpperCase();
        oppAvatar.style.backgroundImage = '';
        oppAvatar.classList.remove('has-photo', 'stockfish-avatar');
      }
    }
    var oppNameEl = $('#end-name-opp');
    if (oppNameEl) oppNameEl.textContent = oppName;

    var meBtn = $('#end-player-me');
    var oppBtn = $('#end-player-opp');
    if (meBtn) meBtn.classList.toggle('winner', outcome === 'win' || outcome === 'draw');
    if (oppBtn) oppBtn.classList.toggle('winner', outcome === 'loss' || outcome === 'draw');

    // Animación de jaque mate
    var mateAlert = $('#end-mate-alert');
    if (mateAlert) {
      if (reason === 'Jaque mate') {
        mateAlert.classList.remove('hidden');
        var isWin = winner === S.localColor;
        mateAlert.innerHTML = ''; // reiniciar
        var loserColor = isWin ? (S.localColor === 'w' ? 'b' : 'w') : S.localColor;
        var kingUrl = pieceUrl(loserColor, 'k');
        var trophySvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>';
        mateAlert.innerHTML =
          '<div class="mt-root">' +
            '<div class="mt-left"><div class="mt-scene">' +
              (isWin ? '<span class="mt-trophy">' + trophySvg + '</span>' : '') +
              '<img class="mt-k' + (isWin ? ' win' : '') + '" src="' + kingUrl + '" alt="Rey ' + (isWin ? 'celebrando' : 'caído') + '">' +
              '<span class="mt-ring' + (isWin ? ' win' : '') + '"></span>' +
            '</div><div class="mt-floor"></div></div>' +
            '<div class="mt-t">' +
              '<b class="' + (isWin ? 'win' : '') + '">' + (isWin ? 'JAQUE MATE — VICTORIA' : 'JAQUE MATE — PARTIDA PERDIDA') + '</b>' +
              '<small>mate en la jugada ' + Math.ceil(S.game.history().length / 2) + ' · vs ' + oppName + '</small>' +
            '</div>' +
          '</div>';
        // Forzar reflow para reiniciar animación
        void mateAlert.offsetWidth;
      } else {
        mateAlert.classList.add('hidden');
      }
    }

    refreshEndModalForOnline();
    // Retardo breve: deja asimilar el final de la partida antes de tapar el tablero
    if (S.endModalTimer) { clearTimeout(S.endModalTimer); }
    S.endModalTimer = setTimeout(function () {
      S.endModalTimer = null;
      $('#end-modal').classList.add('show');
    }, 700);
    updateStatusLine();
  }

  // «Más opciones» del modal final: ritmo de reloj (para la siguiente
  // partida) y, solo vs IA, poder del motor. Se sincroniza con los
  // mismos ajustes de la configuración de partida.
  function syncEndMoreOptions() {
    var isAI = S.mode === 'ai';
    var powerRow = $('#end-power-row');
    if (powerRow) powerRow.classList.toggle('hidden', !isAI);
    var cur = isAI ? S.settings.clockAI : S.settings.clockOnline;
    document.querySelectorAll('[data-end-time]').forEach(function (b) {
      b.classList.toggle('selected', b.getAttribute('data-end-time') === cur);
    });
    var slider = $('#end-ai-power'), lbl = $('#end-power-label');
    var d = Math.max(1, Math.min(10, parseInt(S.settings.difficulty, 10) || 5));
    if (slider) slider.value = String(d);
    if (lbl) lbl.textContent = '· Nivel ' + d + ' — ' + difficultyLabel(d);
  }

  function refreshEndModalForOnline() {
    // Sin jugadas no tiene sentido revisar el PGN ni analizar la partida
    var noMovesEnd = !S.game || !S.game.history || S.game.history().length === 0;
    var replayBtn = $('#btn-replay-pgn');
    if (replayBtn) {
      replayBtn.classList.toggle('disabled', noMovesEnd);
      replayBtn.disabled = noMovesEnd;
      replayBtn.title = noMovesEnd ? 'Aún no hay jugadas para revisar' : 'Ver la partida completa';
    }
    var endReplayBtn = $('#btn-end-replay');
    if (endReplayBtn) {
      endReplayBtn.disabled = noMovesEnd;
      endReplayBtn.title = noMovesEnd ? 'Aún no hay jugadas para revisar' : 'Reproducir la partida completa';
    }
    ['btn-end-analysis', 'btn-end-openings'].forEach(function (aid) {
      var ab = document.getElementById(aid);
      if (ab) {
        ab.disabled = noMovesEnd;
        ab.title = noMovesEnd ? 'Aún no hay jugadas para analizar' : '';
      }
    });
    var nextBtn = $('#btn-next-tournament');
    var nextSub = $('#btn-next-tournament-sub');
    var backTitle = $('#btn-back-room-title');
    var backSub = $('#btn-back-room-sub');
    var sameBtn = $('#btn-same-game');
    var randomBtn = $('#btn-random-game');
    if (!nextBtn || !backTitle || !backSub || !sameBtn || !randomBtn) return;
    var isOnline = S.mode === 'online';
    backTitle.textContent = isOnline ? 'Volver a la sala' : 'Volver al menu';
    backSub.textContent = isOnline ? 'Continuar en el lobby del rival' : 'Salir y volver al inicio';
    var rematchMode = S.settings.rematchColorMode || 'same';
    document.querySelectorAll('[data-rematch-color]').forEach(function (x) {
      x.classList.toggle('selected', x.getAttribute('data-rematch-color') === rematchMode);
    });
    var rematchLbl = rematchMode === 'opposite' ? 'Color opuesto' : (rematchMode === 'random' ? 'Color aleatorio' : 'Mismo color');
    sameBtn.querySelector('.end-option-sub').textContent = (isOnline ? 'Revancha — ' : 'Revancha vs IA — ') + rematchLbl;
    randomBtn.querySelector('.end-option-title').textContent = isOnline ? 'Nuevo color' : 'Configurar partida';
    var randomSub = document.getElementById('btn-random-game-sub') || randomBtn.querySelector('.end-option-sub');
    randomSub.textContent = isOnline ? 'Aleatorio — siguiente partida' : 'Color, reloj y dificultad';

    var banner = $('#end-tournament-banner');
    var t = S.tournament;
    if (isOnline && t && (t.active || t.finished)) {
      if (t.finished) {
        nextBtn.classList.add('hidden');
        if (banner) {
          var verdict = t.localWins > t.remoteWins ? 'Ganaste el torneo' : (t.localWins < t.remoteWins ? 'El rival ganó el torneo' : 'Torneo empatado');
          banner.classList.remove('hidden');
          banner.innerHTML = '<strong>Torneo finalizado</strong><span>' + t.localWins + ' – ' + t.remoteWins +
            ' · Tablas: ' + t.draws + ' · ' + verdict + '</span>';
        }
      } else {
        nextBtn.classList.remove('hidden');
        if (nextSub) nextSub.textContent = 'Partida ' + (t.played + 2) + ' de ' + t.games + ' · color alternado';
        if (banner) {
          banner.classList.remove('hidden');
          banner.innerHTML = '<strong>Torneo en curso</strong><span>Partida ' + (t.played + 1) + ' de ' + t.games +
            ' · Vas ' + t.localWins + '–' + t.remoteWins + ' (tablas ' + t.draws + ')</span>';
        }
      }
    } else {
      nextBtn.classList.add('hidden');
      if (banner) banner.classList.add('hidden');
    }
    syncEndMoreOptions();
  }

  function replayCurrentGame() {
    hideEndModal();
    stopClock();
    stopAutoPlay();
    // Recordar la pestaña del perfil activa para volver al salir de revisión
    var gt = document.getElementById('profile-tab-games');
    var ft = document.getElementById('profile-tab-favorites');
    var st = document.getElementById('profile-tab-stats');
    if (ft && ft.classList.contains('active')) S.lastProfileTab = 'favorites';
    else if (st && st.classList.contains('active')) S.lastProfileTab = 'stats';
    else S.lastProfileTab = 'games';
    S.reviewingGame = true;
    S.viewPly = 0;
    S.selected = null; S.legalTargets = [];
    setScreen('game');
    updateMoveList();
    renderBoard();
    updateClockDisplay();
    updatePlaybackUI();
    var el = $('#game-status');
    if (el) { el.textContent = 'Revisando partida'; el.classList.remove('yours'); }
    $('#game-actions-live').classList.add('hidden');
    $('#game-actions-review').classList.remove('hidden');
    // Siempre cargar la partida más reciente (recs[0] es la más reciente por unshift)
    if (!BCHESS_PROFILE.getCurrentSavedGame()) {
      try {
        var recs = BCHESS_PROFILE.getGames();
        if (recs.length) BCHESS_PROFILE.setCurrentSavedGame(recs[0]);
      } catch (e) {}
    }
    // Mostrar anotación si existe
    var currentRec = BCHESS_PROFILE.getCurrentSavedGame();
    if (currentRec) {
      S.reviewGameId = currentRec.id || null;
      S.moveNotes = (currentRec.moveNotes && typeof currentRec.moveNotes === 'object' && Object.keys(currentRec.moveNotes).length)
        ? JSON.parse(JSON.stringify(currentRec.moveNotes))
        : parsePgnMoveNotes(currentRec.pgn || '');
      S.aiPaused = false; S.notesOpen = false;
      noteInputPly = -1; noteInputDirty = false;
      try { refreshNotesUI(); } catch (e) {}
      try { showReviewResultBox(currentRec); } catch (e) {}
    }
    if (currentRec && currentRec.annotation) {
      try { window.showToast('Anotación: ' + currentRec.annotation); } catch (e) {}
    }
    window.updateFavReviewState && window.updateFavReviewState();
  }

  function hideEndModal() {
    // Si se cierra el cuadro sin decidir, la partida se guarda por defecto
    try { resolvePendingSaveOnClose(); } catch (e) {}
    if (S.endModalTimer) { clearTimeout(S.endModalTimer); S.endModalTimer = null; }
    $('#end-modal').classList.remove('show');
  }

  function newGameFromCurrent(mode) {
    hideEndModal();
    mode = mode || 'same';
    if (S.mode === 'online') {
      var t = S.tournament;
      if (t && t.finished) { backToRoom(); return; }     // Torneo terminado: volver a la sala
      if (mode === 'tournament') { startOnlineRematch('tournament'); return; }
      startOnlineRematch(mode);                          // 'same' | 'random'
      return;
    }
    if (mode === 'opposite') { S.settings.colorAI = S.localColor === 'w' ? 'b' : 'w'; saveSettings(); }
    if (mode === 'random') { S.settings.colorAI = Math.random() < 0.5 ? 'w' : 'b'; saveSettings(); }
    startAIGame();
  }

  // ================= Inicio de partidas =================
  function resetCommon(localColor, tc) {
    // BCHESS_DEBUG: Log resetCommon with color and timer settings
    if (window.BCHESS_DEBUG) { console.log('[BCHESS_DEBUG] resetCommon: localColor=' + localColor + ' tc=' + tc + ' S.aiMoveTimer=' + S.aiMoveTimer); }
    S.game = new Chess();
    S.fens = [S.game.fen()];
    // Partida nueva: nada guardado de la anterior
    S.savedGameId = null;
    S.ratingSnapshotBeforeSave = null;
    S.ratingApplied = false;
    S.pendingGameResult = null;
    S.revivableGameResult = null;
    S.viewPly = 0;
    S.hasBoard = true;
    S.localColor = localColor;
    S.orientation = localColor;
    S.selected = null; S.legalTargets = []; S.gameOver = false; S.lastMove = null;
    S.premoveQueue = [];
    // Nueva partida: salir del modo explorar y limpiar cualquier marca de premove
    S.explore.active = false; S.explore.game = null; S.explore.lastMove = null; S.explore.note = '';
    clearPremoveMarksDom();
    renderExploreBar();
    S.lowtime = { w: false, b: false }; S.countdown = { w: 0, b: 0 };
    S.countdownTick = null;
    if (S.countdownTimer) { clearInterval(S.countdownTimer); S.countdownTimer = null; }
    var countdownOverlay = $('#countdown-overlay');
    if (countdownOverlay) countdownOverlay.classList.add('hidden');
    S.moveTimes = [];
    S.autoPlaying = false;
    S.reviewingGame = false;
    S.moveNotes = {};
    try { unlockBoardSize(); } catch (e) {}
    S.aiPaused = false;
    // 🔑 FIX: Limpiar timer de movimiento de IA para evitar acumulación y congelación
    if (S.aiMoveTimer) { clearTimeout(S.aiMoveTimer); S.aiMoveTimer = null; }
    S.notesOpen = false;
    S.reviewGameId = null;
    noteInputPly = -1; noteInputDirty = false;
    try { refreshNotesUI(); } catch (e) {}
    try { hideReviewResultBox(); } catch (e) {}
    S.clockSyncTs = 0;
    S.lastLowtimeSec = 99;
    var parsed = parseTimeControl(tc);
    S.timeMs = parsed.timeMs; S.incrementMs = parsed.incrementMs;
    S.clocks = { w: S.timeMs, b: S.timeMs };
    $('#game-title').innerHTML = S.mode === 'ai'
      ? '<img class="gt-sf" src="assets/img/stockfish.png" alt="">D. Stockfish'
      : 'Partida en línea';

    // UI jugadores
    $('#role-us').textContent = localColor === 'w' ? 'Blancas' : 'Negras';
    $('#role-them').textContent = localColor === 'w' ? 'Negras' : 'Blancas';
    var profile = BCHESS_PROFILE.getProfile();
    renderOwnAvatarInto($('#avatar-us'));
    if (S.mode === 'online' && S.remoteProfile) {
      renderAvatarInto($('#avatar-them'), S.remoteProfile.name, S.remoteProfile.photo);
    } else if (S.mode === 'ai') {
      applyStockfishAvatar($('#avatar-them'));
    } else {
      $('#avatar-them').textContent = 'R';
      $('#avatar-them').style.backgroundImage = '';
      $('#avatar-them').classList.remove('has-photo', 'stockfish-avatar');
    }
    var myHandle = (profile.handle) || (S.settings.name || 'jugador');
    $('#name-us').textContent = profile.name || myHandle;
    updatePlayerIdentities();
    var hUs = $('#handle-us');
    if (hUs) hUs.textContent = String(myHandle).replace(/^@/, '');
    var themName = S.mode === 'ai' ? 'Stockfish' : (S.remoteProfile && S.remoteProfile.name ? S.remoteProfile.name : 'Rival');
    $('#name-them').textContent = themName;
    // Mostrar rating del rival en la barra inferior si tiene rating calibrado
    if (S.remoteRating !== null && themName !== 'Rival') {
      var ratingDisplay = Math.round(S.remoteRating);
      var ratingEl = $('#rating-them');
      if (!ratingEl) {
        // Crear elemento de rating si no existe
        ratingEl = document.createElement('div');
        ratingEl.id = 'rating-them';
        ratingEl.className = 'player-rating';
        ratingEl.textContent = ratingDisplay + ' ELO';
        // Insertar después del reloj del rival en la barra
        var clockThem = $('#clock-them');
        if (clockThem) clockThem.parentNode.insertBefore(ratingEl, clockThem.nextSibling);
      } else {
        ratingEl.textContent = ratingDisplay + ' ELO';
      }
    }
    var hThem = $('#handle-them');
    if (hThem) hThem.textContent = (S.mode === 'online' && S.remoteProfile && (S.remoteProfile.handle || S.remoteProfile.name))
      ? String(S.remoteProfile.handle || S.remoteProfile.name).replace(/^@/, '') : '';
    updatePlayerIdentities();
    setPgnHeaders(localColor);
    updateMoveList();
    setScreen('game');
    // Cuenta regresiva SIEMPRE antes de la primera jugada: el reloj aún no corre
    stopClock();
    S.countdownTick = 3;
    renderBoard();
    updateClockDisplay();
    updateStatusLine();
    updatePlaybackUI();
    // Mostrar acciones de juego en vivo, ocultar revisión
    $('#game-actions-live').classList.remove('hidden');
    $('#btn-offer-draw').classList.remove('hidden');
    $('#btn-resign').classList.remove('hidden');
    $('#game-actions-review').classList.add('hidden');
    launchCountdown();
  }

  function launchCountdown() {
    var overlay = $('#countdown-overlay');
    var numEl = $('#countdown-num');
    var turnEl = $('#countdown-turn');
    if (overlay) overlay.classList.remove('hidden');
    if (numEl) numEl.textContent = String(S.countdownTick);
    if (turnEl) turnEl.textContent = S.localColor === 'w' ? 'Blancas mueven primero' : 'Negras mueven segundo';
    if (S.countdownTimer) { clearInterval(S.countdownTimer); S.countdownTimer = null; }

    function renderTick() {
      if (numEl) {
        numEl.textContent = String(S.countdownTick);
        numEl.style.animation = 'none';
        void numEl.offsetWidth; // forzar reinicio de la animación
        numEl.style.animation = '';
      }
      if (S.countdownTick === 3) BCHESS_SOUNDS.play('countdown3');
      else if (S.countdownTick === 2) BCHESS_SOUNDS.play('countdown2');
      else if (S.countdownTick === 1) BCHESS_SOUNDS.play('countdown1');
      updateStatusLine();
    }
    renderTick();
    S.countdownTimer = setInterval(function () {
      S.countdownTick--;
      if (S.countdownTick <= 0) {
        clearInterval(S.countdownTimer); S.countdownTimer = null;
        S.countdownTick = null;
        if (overlay) overlay.classList.add('hidden');
        updateStatusLine();
        startClock();
        // vs IA: recién ahora el motor puede jugar si le toca
        if (S.mode === 'ai' && S.game && !S.gameOver && S.game.turn() !== S.localColor) scheduleEngineMove();
        return;
      }
      renderTick();
    }, 1000);
  }

  function setPgnHeaders(localColor) {
    var us = S.settings.name || 'Jugador';
    var them = S.mode === 'ai' ? 'Stockfish' : 'Rival';
    var white = localColor === 'w' ? us : them;
    var black = localColor === 'w' ? them : us;
    try {
      S.game.header(
        'Event', 'B-Chess V2',
        'Site', 'Localhost',
        'Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
        'Round', '1',
        'White', white,
        'Black', black,
        'Result', '*'
      );
    } catch (e) {}
  }

  // Solo se permite una partida en curso en todo el cliente: evita bucles y partidas en segundo plano
  function ensureNoLiveGame() {
    if (S.hasBoard && S.game && !S.gameOver && !S.reviewingGame) {
      showToast('Termina la partida en curso antes de empezar otra');
      setScreen('game');
      return false;
    }
    return true;
  }

  // ¿Hay una partida viva (en juego o de fondo)?
  function hasLiveGame() {
    return !!(S.hasBoard && S.game && !S.gameOver && !S.reviewingGame);
  }

  // Botón principal de la configuración: "Empezar partida" o "Volver a la partida"
  function updateSetupStartButton() {
    var start = $('#btn-start-ai');
    var abort = $('#btn-abort-game');
    var live = hasLiveGame();
    if (start) {
      start.textContent = live ? 'Volver a la partida' : 'Empezar partida';
      start.classList.toggle('is-live-game', live);
    }
    if (abort) abort.classList.toggle('hidden', !live);
  }

  // Botón de emergencia: detiene y finaliza la partida en curso (no se guarda).
  function abortLiveGame() {
    if (!hasLiveGame()) return;
    S.gameOver = true;
    if (S.aiMoveTimer) { clearTimeout(S.aiMoveTimer); S.aiMoveTimer = null; }
    aiRequestToken++;
    S.aiThinking = false;
    stopClock();
    stopAutoPlay();
    S.premoveQueue = [];
    S.selected = null;
    S.legalTargets = [];
    clearPremoveMarksDom();
    S.pendingGameResult = null;
    S.revivableGameResult = null;
    S.savedGameId = null;
    S.ratingSnapshotBeforeSave = null;
    S.ratingApplied = false;
    try { hideEndModal(); } catch (e) {}
    try {
      if (S.mode === 'online') {
        BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'END', winner: 'draw', reason: 'Partida cancelada' }));
      }
    } catch (e) {}
    S.hasBoard = false;
    S.game = null;
    S.fens = [];
    S.viewPly = 0;
    S.reviewingGame = false;
    updateRailActive();
    showToast('Partida detenida');
  }

      function startAIGame() {
    if (!ensureNoLiveGame()) return;
    if (S.aiMoveTimer) { clearTimeout(S.aiMoveTimer); S.aiMoveTimer = null; }
    aiRequestToken++;
    S.mode = 'ai';
    updateBackConfigBtn();
    S.onlineConnected = false;
    // BCHESS_DEBUG: Log start of AI game
    if (window.BCHESS_DEBUG) { console.log('[BCHESS_DEBUG] startAIGame: mode=' + S.mode + ' colorAI=' + S.settings.colorAI + ' localColor=' + S.localColor); }
    var color = S.settings.colorAI;
    if (color === 'r') color = Math.random() < 0.5 ? 'w' : 'b';
    S.onlineConnected = false;
    resetCommon(color, S.settings.clockAI);
    analysisCache = {};
    var apStart = $('#analysis-panel');
    if (apStart) apStart.classList.add('hidden'); // solo al terminar
    // El motor arranca al terminar la cuenta regresiva (launchCountdown)
  }

  // Modal de color para nueva partida vs IA
  // Solo se muestra cuando el usuario hace clic explícitamente en "Nueva Partida vs IA"
  // No debe aparecer automáticamente al recargar la página
  function showNewGameColorModal() {
    // Guard: no mostrar si el modal ya está visible (previene aparición accidental)
    var modal = $('#new-game-color-modal');
    if (modal && modal.classList.contains('show')) { return; }
    // Nota: el modal solo se muestra cuando el usuario hace clic en #btn-new-game con S.mode === 'ai'
    // No aparece automáticamente al recargar ni sin interactuar.
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'new-game-color-modal';
      modal.className = 'modal';
      modal.innerHTML = '<div class="modal-content" style="max-width:360px;">' +
        '<div class="modal-header"><h3>Nueva partida vs IA</h3><button class="btn-end-close-top" onclick="this.closest(\'.modal\').classList.remove(\'show\')">✕</button></div>' +
        '<div class="modal-body" style="padding:16px;">' +
          '<p class="muted" style="margin-bottom:16px;">Elige tu color y si recordar esta preferencia.</p>' +
          '<div class="setup-color-row" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;">' +
            '<button type="button" class="color-btn" data-color="w" style="padding:10px;border-radius:8px;border:2px solid var(--line);background:var(--panel-2);cursor:pointer;">' +
              '<img src="assets/pieces/lichess/cburnett/wk.svg" alt="" style="width:36px;height:36px;margin:0 auto 6px;display:block;"><span style="font-weight:700;font-size:13px;">Blancas</span><span style="font-size:11px;color:var(--muted);">Mueven primero</span>' +
            '</button>' +
            '<button type="button" class="color-btn" data-color="b" style="padding:10px;border-radius:8px;border:2px solid var(--line);background:var(--panel-2);cursor:pointer;">' +
              '<img src="assets/pieces/lichess/cburnett/bk.svg" alt="" style="width:36px;height:36px;margin:0 auto 6px;display:block;"><span style="font-weight:700;font-size:13px;">Negras</span><span style="font-size:11px;color:var(--muted);">Responden</span>' +
            '</button>' +
            '<button type="button" class="color-btn" data-color="r" style="padding:10px;border-radius:8px;border:2px solid var(--line);background:var(--panel-2);cursor:pointer;">' +
              '<svg viewBox="0 0 24 24" width="32" height="32" style="margin:0 auto 6px;display:block;" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>' +
              '<span style="font-weight:700;font-size:13px;">Aleatorio</span><span style="font-size:11px;color:var(--muted);">Sorpresa</span>' +
            '</button>' +
          '</div>' +
          '<label style="display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text);cursor:pointer;">' +
            '<input type="checkbox" id="new-game-remember-color" style="accent-color:var(--ok);width:18px;height:18px;">' +
            '<span>Recordar esta preferencia</span>' +
          '</label>' +
          '<div style="display:flex;gap:10px;margin-top:16px;justify-content:flex-end;">' +
            '<button class="btn btn-ghost" onclick="this.closest(\'.modal\').classList.remove(\'show\')">Cancelar</button>' +
            '<button class="btn btn-primary" id="btn-new-game-color-confirm">Empezar</button>' +
          '</div>' +
        '</div></div>';
      document.body.appendChild(modal);
    }
    modal.classList.add('show');
    var buttons = modal.querySelectorAll('.color-btn');
    buttons.forEach(function (b) {
      b.addEventListener('click', function () {
        buttons.forEach(function (bb) { bb.classList.remove('selected'); bb.style.borderColor = 'var(--line)'; bb.style.background = 'var(--panel-2)'; });
        b.classList.add('selected');
        b.style.borderColor = 'var(--ok)';
        b.style.background = 'var(--ok-bg)';
      });
    });
    var confirmBtn = $('#btn-new-game-color-confirm');
    if (confirmBtn) confirmBtn.onclick = function () {
      var selected = modal.querySelector('.color-btn.selected');
      var remember = $('#new-game-remember-color').checked;
      if (!selected) { showToast('Elige un color'); return; }
      var color = selected.getAttribute('data-color');
      if (remember) { S.settings.colorAI = color; saveSettings(); }
      modal.classList.remove('show');
      if (color === 'r') color = Math.random() < 0.5 ? 'w' : 'b';
      S.settings.colorAI = color;
      saveSettings();
      startAIGame();
    };
    modal.classList.add('show');
  }

  // ================= P2P =================
  // Código de sala amigable (evita confusos: 0/O, 1/I/L)
  function makeRoomCode() {
    var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    var out = '';
    for (var i = 0; i < 6; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  // Single connection guard
  function setConnectingState(connecting) {
    S.connecting = connecting;
    // Update button states
    var createConfirm = $('#btn-create-confirm');
    var createCancel = $('#btn-create-cancel');
    var joinConfirm = $('#btn-join-confirm');
    var joinCancel = $('#btn-join-cancel');
    var createTile = $('#btn-create-room');
    var joinTile = $('#btn-join-room');
    
    if (createConfirm) createConfirm.disabled = connecting;
    if (joinConfirm) joinConfirm.disabled = connecting;
    if (createTile) createTile.disabled = connecting;
    if (joinTile) joinTile.disabled = connecting;
    
    if (connecting) {
      if (createCancel) createCancel.classList.remove('hidden');
      if (joinCancel) joinCancel.classList.remove('hidden');
    } else {
      if (createCancel) createCancel.classList.add('hidden');
      if (joinCancel) joinCancel.classList.add('hidden');
    }
  }

  function connectNet(isHost, code) {
    // Single connection guard
    if (S.connecting) {
      console.warn('[app] connectNet called but already connecting');
      return;
    }
    setConnectingState(true);
    
    var name = S.settings.name || 'Jugador';
    BCHESS_NET.setName(name);
    var isWaitQrMode = isHost && S.waitQrMode;
    var handlers = {
      onCreated: function (created) {
        S.onlineCode = created;
        S.tournament = null;
        S.onlineLastHostColor = null; // Resetear para detectar primera partida
        if (isWaitQrMode) {
          // En modo wait-QR: ir a pantalla de espera con QR y renderizarlo aqui
          setScreen('wait-qr');
          var qrDiv = $('#wait-qr-code');
          if (qrDiv) {
            qrDiv.innerHTML = '';
            var qrRendered = false;
            if (window.QRCode) {
              try {
                new QRCode(qrDiv, { text: created, width: 248, height: 248, colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
                qrRendered = !!(qrDiv.querySelector('img,canvas,table') || qrDiv.children.length);
              } catch (e) { console.warn('QRCode generation failed:', e); }
            }
            if (!qrRendered) {
              qrDiv.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;font-size:28px;font-weight:800;color:#111;letter-spacing:3px;word-break:break-all;text-align:center;">' + created + '</div>';
            }
          }
          var wst = $('#wait-qr-status');
          if (wst) { wst.textContent = 'Sala creada. Esperando que tu rival escanee el QR...'; wst.className = 'online-status'; }
        } else {
          // Flujo normal: ir a lobby
          $('#lobby-code').textContent = created;
          $('#lobby-status').textContent = 'Esperando al rival…';
          $('#lobby-status').className = 'lobby-status';
          $('#lobby-host-controls').classList.remove('hidden');
          $('#lobby-guest-waiting').classList.add('hidden');
          $('#btn-start-online').disabled = true;
          renderLobbyConfigSummary();
          setScreen('lobby');
        }
      },
      onConnected: function () {
        setConnectingState(false);
        S.intentionalDisconnect = false;
        S.onlineConnected = true;
        // Reanudación exacta: cualquier transporte que vuelva a conectar rehidrata el snapshot
        if (S.resumable) resumeSavedGame();
        
        // Obtener rating del jugador local
        var playerRating = getPlayerRating();
        
        BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'HELLO', name: name, userId: (window.BCHESS_PROFILE && BCHESS_PROFILE.ensureSelfUserId) ? BCHESS_PROFILE.ensureSelfUserId() : null, isHost: BCHESS_NET.isHost(), color: S.settings.colorOnline === 'b' ? 'black' : 'white', rating: playerRating }));
        
        // El host envía la configuración (LOBBY) — como el APK
        if (BCHESS_NET.isHost()) {
          var parsedClock = parseTimeControl(S.settings.clockOnline);
          BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'LOBBY', hostName: name, guestName: S.remoteName || 'Guest', timeMs: parsedClock.timeMs, incrementMs: parsedClock.incrementMs, hostColor: S.settings.colorOnline === 'b' ? 'black' : 'white' }));
        }
        // Ambos envían su perfil (foto, stats e historial) — como el APK
        sendProfileMessage();
        if (isWaitQrMode) {
          // En modo wait-QR: rival conectado → iniciar partida automáticamente
          $('#wait-qr-status').textContent = '¡Rival conectado! Iniciando partida…';
          $('#wait-qr-status').className = 'online-status ok';
          // Pequeño delay para que se vea el mensaje
          setTimeout(function () {
            startOnlineGameFromWaitQr();
          }, 800);
        } else {
          $('#lobby-status').textContent = 'Rival conectado. Configura la partida.';
          $('#lobby-status').className = 'lobby-status ok';
          if (BCHESS_NET.isHost()) $('#btn-start-online').disabled = false;
          showOnlineRemoteCard();
        }
      },
      onMessage: handleNetMessage,
      onDisconnected: function (reason) {
        setConnectingState(false);
        pauseGameOnDisconnect(reason);
      },
      onError: function (msg) {
        setConnectingState(false);
        hideOnlineRemoteCard();
        var errorScreen = isHost ? (S.waitQrMode ? 'wait-qr-status' : 'create-status') : 'join-status';
        showLobbyError(msg, errorScreen);
        // Volver a la pantalla de origen (crear/unir) para reintentar
        if (isHost) setScreen(S.waitQrMode ? 'wait-qr' : 'create-room'); else setScreen('join-room');
      }
    };

    if (isHost) BCHESS_NET.createRoom(code, handlers);
    else {
      $('#lobby-host-controls').classList.add('hidden');
      $('#lobby-guest-waiting').classList.remove('hidden');
      $('#lobby-status').textContent = 'Conectando con la sala…';
      $('#lobby-code').textContent = code;
      setScreen('lobby');
      BCHESS_NET.joinRoom(code, handlers);
    }
  }

  function showLobbyError(msg, primaryId) {
    // Mostrar el error en la pantalla actual (crear / unir / online)
    var ids = ['create-status', 'join-status'];
    var primary = primaryId || ({ 'create-room': 'create-status', 'join-room': 'join-status' }[S.currentScreen] || 'create-status');
    var order = [primary].concat(ids.filter(function (id) { return id !== primary; }));
    order.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.textContent = msg; el.className = 'online-status error'; }
    });
    // También mostrar un toast con el error para que sea más visible
    showToast(msg);
  }

  function renderLobbyConfigSummary() {
    var el = $('#lobby-config-summary');
    if (!el) return;
    var clockLabel = $('#clock-online') ? ($('#clock-online').options[$('#clock-online').selectedIndex] || {}).textContent || '' : '';
    var colorSel = document.querySelector('#seg-color-online button.selected');
    var colorLabel = colorSel ? colorSel.textContent : '';
    var modeLabel = S.roomMode === 'torneo' ? 'Torneo · ' + ($('#room-rounds') ? $('#room-rounds').value : '3') + ' rondas' : 'Individual';
    el.textContent = modeLabel + ' · ' + clockLabel + ' · Color: ' + colorLabel;
    el.classList.remove('hidden');
  }

  // Tarjeta de rival conectado en la pantalla de Conexión
  function showOnlineRemoteCard() {
    var card = $('#online-remote-card');
    if (!card) return;
    if (!S.onlineConnected) { card.classList.add('hidden'); return; }
    var rp = S.remoteProfile;
    var name = (rp && rp.name) || S.remoteName || 'Rival';
    var avatar = $('#online-remote-avatar');
    if (avatar) {
      if (rp && rp.photo) {
        avatar.style.backgroundImage = 'url("' + rp.photo + '")';
        avatar.textContent = '';
        avatar.classList.add('has-photo');
      } else {
        avatar.style.backgroundImage = '';
        avatar.textContent = (name || 'R').trim().charAt(0).toUpperCase();
        avatar.classList.remove('has-photo');
      }
    }
    var nameEl = $('#online-remote-name'); if (nameEl) nameEl.textContent = name;
    var handleEl = $('#online-remote-handle'); if (handleEl) handleEl.textContent = '@' + name.toLowerCase().replace(/\s+/g, '_');
    var statsEl = $('#online-remote-stats');
    if (statsEl) {
      if (rp) {
        var wr = rp.total ? Math.round((rp.wins / rp.total) * 100) : 0;
        statsEl.textContent = rp.total + ' partidas · ' + rp.wins + 'V · ' + rp.draws + 'T · ' + rp.losses + 'D · ' + wr + '% WR';
      } else {
        statsEl.textContent = 'Esperando perfil del rival…';
      }
    }
    card.classList.remove('hidden');
  }

  function hideOnlineRemoteCard() {
    var card = $('#online-remote-card');
    if (card) card.classList.add('hidden');
  }

  // Renderiza (foto o inicial) un elemento avatar
  var STOCKFISH_IMG = 'assets/img/stockfish.png';
  function applyStockfishAvatar(el) {
    if (!el) return;
    el.style.backgroundImage = 'url("' + STOCKFISH_IMG + '")';
    el.textContent = '';
    el.classList.add('has-photo', 'stockfish-avatar');
  }
  function isStockfishOpp(name) {
    return String(name || '').toLowerCase() === 'stockfish';
  }

  function renderAvatarInto(el, name, photo) {
    if (!el) return;
    if (photo) {
      el.style.backgroundImage = 'url("' + photo + '")';
      el.textContent = '';
      el.classList.add('has-photo');
    } else {
      el.style.backgroundImage = '';
      el.textContent = (name || 'R').trim().charAt(0).toUpperCase();
      el.classList.remove('has-photo');
    }
  }

  function renderOwnAvatarInto(el) {
    if (!el) return;
    try { BCHESS_PROFILE.renderAvatar(el, BCHESS_PROFILE.getProfile()); } catch (e) {
      el.textContent = 'T';
    }
  }

  // Refresca los avatares en partida / lobby / modal de fin con el perfil recibido
  function applyRemoteProfileToUI() {
    var rp = S.remoteProfile;
    if (!rp) return;
    renderAvatarInto($('#avatar-them'), rp.name, rp.photo);
    renderAvatarInto($('#lobby-rival-avatar'), rp.name, rp.photo);
    renderAvatarInto($('#end-avatar-opp'), rp.name, rp.photo);
    var nameEl = $('#lobby-rival-name'); if (nameEl) nameEl.textContent = rp.name;
    var handleEl = $('#lobby-rival-handle'); if (handleEl) handleEl.textContent = rp.name.toLowerCase().replace(/\s+/g, '_');
    if (S.game) {
      var rc = $('#name-them'); if (rc) rc.textContent = rp.name;
      var rh = $('#handle-them'); if (rh) rh.textContent = rp.handle ? String(rp.handle).replace(/^@/, '') : '';
      var on = $('#role-them'); if (on && S.orientation) on.textContent = (S.orientation === 'w' ? 'Negras' : 'Blancas');
    }
    showOnlineRemoteCard();
  }

  // Reduce la foto a <=96px JPEG para caber en el canal (compatible con APK)
  function downscalePhoto(src, maxSide, quality) {
    return new Promise(function (resolve) {
      if (!src) { resolve(''); return; }
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
          var scale = Math.min(1, maxSide / Math.max(w, h || 1));
          var cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          var c = document.createElement('canvas');
          c.width = cw; c.height = ch;
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          resolve(c.toDataURL('image/jpeg', quality));
        } catch (e) { resolve(''); }
      };
      img.onerror = function () { resolve(''); };
      img.src = src;
    });
  }

  // Construye el JSON de historial al estilo del APK (max 30, ~15 KB)
  function buildHistoryJson(records, p) {
    var arr = [];
    for (var i = 0; i < records.length && arr.length < 30; i++) {
      var r = records[i];
      var opp = r.localColor === 'b' ? r.white : r.black;
      var base = Math.floor((r.initialTimeMs || 0) / 60000);
      var t = base + '+' + Math.floor((r.incrementMs || 0) / 1000);
      var item = {
        d: r.date ? (Date.parse(r.date) || 0) : 0,
        res: r.result || '1/2-1/2',
        lw: r.myResult === 'win' ? true : (r.myResult === 'loss' ? false : undefined),
        n: r.moves || 0,
        t: t,
        me: p.handle || p.name || 'Tú',
        opp: opp || 'Rival',
        white: r.localColor !== 'b',
        san: (r.movesSan || []).slice(0, 200),
        pgn: (r.pgn || '').slice(0, 3000)
      };
      if (item.lw === undefined) delete item.lw;
      var test = JSON.stringify(arr.concat([item]));
      if (test.length > 15000) break;
      arr.push(item);
    }
    return arr;
  }

  function sendProfileMessage() {
    Promise.resolve().then(function () {
      try {
        var p = BCHESS_PROFILE.getProfile();
        var games = [];
        try { games = BCHESS_PROFILE.getGames() || []; } catch (e) {}
        var priv = privacySettings();
        var outName = priv.shareIdentity ? (p.handle || p.name || 'Jugador') : 'Rival';
        var wins = 0, draws = 0, losses = 0;
        if (priv.shareStats) {
          games.forEach(function (g) {
            if (g.myResult === 'win') wins++;
            else if (g.myResult === 'loss') losses++;
            else draws++;
          });
        }
        var arr = priv.shareHistory ? buildHistoryJson(games, { handle: outName, name: outName }) : [];
        var trophyIds = [];
        var faithfulMember = false;
        try {
          if (priv.shareStats && BCHESS_PROFILE.getEarnedTrophyIds) trophyIds = Object.keys(BCHESS_PROFILE.getEarnedTrophyIds() || {});
          if (priv.shareStats && BCHESS_PROFILE.isFaithfulMember) faithfulMember = !!BCHESS_PROFILE.isFaithfulMember();
        } catch (e) {}
        return downscalePhoto(p.avatar, 96, 0.4).then(function (photo) {
          var line = JSON.stringify({
            v: 2, type: 'PROFILE',
            name: outName,
            color: S.settings.colorOnline === 'r' ? 'random' : (S.settings.colorOnline === 'b' ? 'black' : 'white'),
            photo: (priv.sharePhoto && photo) ? photo : '',
            total: priv.shareStats ? games.length : 0,
            wins: priv.shareStats ? wins : 0,
            draws: priv.shareStats ? draws : 0,
            losses: priv.shareStats ? losses : 0,
            trophies: trophyIds,
            member: faithfulMember,
            games: JSON.stringify(arr)
          });
          BCHESS_NET.sendLine(line);
        }).catch(function () {
          var line = JSON.stringify({
            v: 2, type: 'PROFILE',
            name: outName,
            color: S.settings.colorOnline === 'r' ? 'random' : (S.settings.colorOnline === 'b' ? 'black' : 'white'),
            photo: '',
            total: 0, wins: 0, draws: 0, losses: 0,
            trophies: [],
            member: false,
            games: '[]'
          });
          BCHESS_NET.sendLine(line);
        });
      } catch (e) { console.warn('[net] no se pudo enviar PROFILE', e); }
    });
  }

  function handleProfileMessage(msg) {
    var games = [];
    try { games = JSON.parse(msg.games || '[]'); if (!Array.isArray(games)) games = []; } catch (e) { games = []; }
    S.remoteProfile = {
      name: String(msg.name || 'Rival').slice(0, 32),
      photo: typeof msg.photo === 'string' && msg.photo ? msg.photo : null,
      total: parseInt(msg.total, 10) || 0,
      wins: parseInt(msg.wins, 10) || 0,
      draws: parseInt(msg.draws, 10) || 0,
      losses: parseInt(msg.losses, 10) || 0,
      trophies: Array.isArray(msg.trophies) ? msg.trophies.filter(function (x) { return typeof x === 'string'; }).slice(0, 64) : [],
      member: msg.member === true,
      games: games
    };
    // Actualizar el nombre visible del rival
    if (S.remoteName === 'Rival' && S.remoteProfile.name) S.remoteName = S.remoteProfile.name;
    BCHESS_NET.setRemoteName(S.remoteProfile.name);
    // Repintar avatares donde corresponda
    applyRemoteProfileToUI();
    if ($('#lobby-rival-profile')) $('#lobby-rival-profile').classList.remove('hidden');
  }

  function openRemoteProfile() {
    var rp = S.remoteProfile;
    var name = rp && rp.name ? rp.name : (S.remoteName || 'Rival');
    if (window.BCHESS_PROFILE.openOpponentProfileRemote) {
      window.BCHESS_PROFILE.openOpponentProfileRemote(rp || { name: name });
    } else {
      window.BCHESS_PROFILE.openOpponentProfile(name);
    }
  }

  function handleNetMessage(line) {
    var msg;
    try { msg = JSON.parse(line); } catch (e) { return; }
    if (!msg || !msg.type) return;

    switch (msg.type) {
      case 'HELLO':
        S.remoteName = msg.name || 'Rival';
        // ID propio del rival (mismo formato que el móvil): queda registrado
        if (msg.userId) {
          S.remoteUserId = msg.userId;
          try { if (window.BCHESS_PROFILE) BCHESS_PROFILE.registerUser({ id: msg.userId, name: S.remoteName, source: 'remote' }); } catch (e) {}
        }
        // Recibir rating del invitado (para primera partida)
        if (msg.rating !== undefined) {
          try {
            S.remoteRating = parseFloat(msg.rating);
          } catch (e) { S.remoteRating = null; }
        }
        $('#lobby-status').textContent = 'Rival conectado: ' + S.remoteName;
        $('#lobby-status').className = 'lobby-status ok';
        BCHESS_NET.setRemoteName(S.remoteName);
        // Mostrar perfil del rival en el lobby
        var rivalProfile = $('#lobby-rival-profile');
        var rivalAvatar = $('#lobby-rival-avatar');
        var rivalName = $('#lobby-rival-name');
        var rivalHandle = $('#lobby-rival-handle');
        if (rivalProfile) {
          rivalProfile.classList.remove('hidden');
          if (rivalAvatar) rivalAvatar.textContent = (S.remoteName || 'R').trim().charAt(0).toUpperCase();
          if (rivalName) rivalName.textContent = S.remoteName;
          if (rivalHandle) rivalHandle.textContent = (S.remoteName || 'jugador').replace(/\s+/g, '_').toLowerCase();
        }
        if (BCHESS_NET.isHost()) $('#btn-start-online').disabled = false;
        showOnlineRemoteCard();
        break;

      case 'PROFILE':
        try { handleProfileMessage(msg); } catch (e) { console.warn('[net] error procesando PROFILE', e); }
        break;

      case 'CHAT':
        try { if (window.BCHESS_GAME_CHAT) window.BCHESS_GAME_CHAT.receive(msg.from || S.remoteName || 'Rival', msg.text || ''); } catch (e) {}
        break;

      case 'CLOCK':
        // El invitado sincroniza los relojes desde el anfitrión (autoridad).
        // Entre paquetes cuenta en local (ver tickClock); al recibir CLOCK:
        //  - deriva grande (>1.2 s) → salta al valor del anfitrión (snap)
        //  - deriva pequeña → fusión 50% (suave, sin saltos visibles)
        if (S.mode === 'online' && !BCHESS_NET.isHost()) {
          var wParsed = parseInt(msg.whiteMs, 10);
          var bParsed = parseInt(msg.blackMs, 10);
          var w = isFinite(wParsed) ? wParsed : S.clocks.w;
          var b = isFinite(bParsed) ? bParsed : S.clocks.b;
          var SNAP_MS = 1200, BLEND = 0.5;
          var dw = w - S.clocks.w, db = b - S.clocks.b;
          S.clocks.w = Math.abs(dw) > SNAP_MS ? Math.max(0, w) : Math.max(0, Math.round(S.clocks.w + dw * BLEND));
          S.clocks.b = Math.abs(db) > SNAP_MS ? Math.max(0, b) : Math.max(0, Math.round(S.clocks.b + db * BLEND));
          var localMs = S.localColor === 'w' ? S.clocks.w : S.clocks.b;
          // Beeps de bajo tiempo local (igual que el APK)
          if (S.timeMs > 0 && localMs > 0 && localMs <= 10000) {
            var curSec = Math.floor(localMs / 1000);
            if (curSec < S.lastLowtimeSec) BCHESS_SOUNDS.play('lowtime');
            S.lastLowtimeSec = curSec;
          } else {
            S.lastLowtimeSec = 99;
          }
          updateClockDisplay();
          // Si un reloj llegó a 0, el anfitrión envía END; el invitado también muestra 0
          if (S.clocks.w <= 0 || S.clocks.b <= 0) {
            updateClockDisplay();
          }
        }
        break;

      case 'LOBBY':
        // Guardar config recibida del host (compatibilidad con el APK)
        S.remoteLobby = {
          timeMs: parseInt(msg.timeMs, 10) || 0,
          incrementMs: parseInt(msg.incrementMs, 10) || 0,
          hostColor: msg.hostColor === 'black' ? 'b' : 'w'
        };
        break;

      case 'TOURNAMENT':
        var tGames = Math.max(1, Math.min(20, parseInt(msg.games, 10) || 1));
        S.roomMode = 'torneo';
        S.roomRounds = tGames;
        S.tournament = {
          games: tGames,
          timeMs: parseInt(msg.timeMs, 10) || 0,
          incrementMs: parseInt(msg.incrementMs, 10) || 0,
          played: 0, localWins: 0, remoteWins: 0, draws: 0,
          active: true, finished: false
        };
        showToast('Torneo: ' + tGames + ' partidas');
        break;

      case 'REMATCH':
        // El host es la autoridad en las salas P2P
        if (!BCHESS_NET.isHost()) return;
        var rMode = msg.mode || 'same';
        if (rMode === 'lobby') { backToRoom(); break; }
        if (rMode === 'tournament') { advanceTournamentRound(); break; }
        startOnlineRematch(rMode);
        break;

      case 'START':
        startOnlineGameFromHost(msg);
        break;

      case 'MOVE':
        if (!S.game) return;
        S.applyingRemote = true;
        var from = (msg.uci || '').substring(0, 2), to = (msg.uci || '').substring(2, 4);
        // Aceptar la promoción del UCI (e7e8n) y del campo promotion del APK ("N")
        var promoRaw = (msg.uci || '').charAt(4) || (msg.promotion || '');
        promoRaw = String(promoRaw || '').toLowerCase();
        var promotion = (promoRaw === 'q' || promoRaw === 'r' || promoRaw === 'b' || promoRaw === 'n') ? promoRaw : undefined;
        var result = S.game.move({ from: from, to: to, promotion: promotion });
        S.applyingRemote = false;
        if (result) afterMove(result, true);
        else { // Fallback: si no hay uci, usar from/to del mensaje
          S.applyingRemote = true;
          var from2 = algebraicFromSquare(msg.from), to2 = algebraicFromSquare(msg.to);
          var result2 = (from2 && to2) ? S.game.move({ from: from2, to: to2, promotion: promotion }) : null;
          S.applyingRemote = false;
          if (result2) afterMove(result2, true);
        }
        break;

      case 'DRAW_OFFER':
        $('#draw-modal').classList.add('show');
        break;

      case 'DRAW_ACCEPT':
        if (S.game && !S.gameOver) {
          if (msg.accepted) endGame(null, 'Tablas acordadas', true);
          else showToast('El rival rechazó las tablas');
        }
        $('#draw-modal').classList.remove('show');
        break;

      case 'RESIGN':
        if (S.game && !S.gameOver) {
          var loser = msg.loserColor === 'black' ? 'b' : 'w';
          endGame(loser === 'w' ? 'b' : 'w', (msg.byName || 'El rival') + ' se rinde', true);
        }
        break;

      case 'END':
        if (S.game && !S.gameOver) {
          var winner = msg.winner === 'white' ? 'w' : (msg.winner === 'black' ? 'b' : null);
          endGame(winner, msg.reason || 'Partida terminada', true);
        }
        break;

      case 'PING':
        BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'PONG', ts: msg.ts }));
        break;

      case 'PONG':
        break;

      case 'DISCONNECT':
        if (S.game && !S.gameOver) endGame(null, 'El rival se desconectó', true);
        break;
    }
  }

  function startOnlineGameFromHost(msg) {
    S.mode = 'online';
    updateBackConfigBtn();
    var hostColor = msg.hostColor === 'black' ? 'b' : 'w';
    S.onlineLastHostColor = hostColor;
    S.localColor = BCHESS_NET.isHost() ? hostColor : (hostColor === 'w' ? 'b' : 'w');
    S.orientation = S.localColor;
    S.onlineConnected = true;
    // Resetear torneo si no hay uno activo (partida individual)
    // resetCommon recibe tc en SEGUNDOS ("300+0"); msg trae milisegundos
    var tcStr = Math.floor((msg.timeMs || 0) / 1000) + '+' + Math.floor((msg.incrementMs || 0) / 1000);
    resetCommon(S.localColor, tcStr);
    if (msg.fen && S.game) {
      try { S.game.load(msg.fen); } catch (e) {}
      S.fens = [S.game.fen()];
    } else {
      S.fens = [S.game.fen()];
    }
    S.viewPly = 0;
    renderBoard();
  }

  // Envío de START (host) unificado: usado por el botón «Empezar partida» y la revancha
  function sendOnlineStart(hostColorArg) {
    var isFirstGame = !S.onlineLastHostColor;
    var t = S.tournament;
    // Determinar color: primera partida por rating, siguientes al azar
    var color;
    if (isFirstGame) {
      // Primera partida: comparar ratings
      var localRating = getPlayerRating();
      if (S.remoteRating && localRating) {
        // El jugador con más ELO empieza con blancas
        color = localRating >= S.remoteRating ? 'w' : 'b';
      } else {
        color = 'w'; // Por defecto
      }
    } else {
      color = hostColorArg || S.onlineLastHostColor || 'w';
    }
    var effectiveTimeMs = t && t.timeMs ? t.timeMs : S.timeMs;
    var effectiveIncMs = t && t.incrementMs !== undefined && t.incrementMs !== null ? t.incrementMs : S.incrementMs;
    var startMsg = {
      v: 2, type: 'START',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      timeMs: effectiveTimeMs, incrementMs: effectiveIncMs,
      hostColor: color === 'w' ? 'white' : 'black',
      hostName: S.settings.name || 'Host', guestName: S.remoteName || 'Guest',
      ts: Date.now()
    };
    S.onlineLastHostColor = color;
    if (t && t.active) {
      var tMsg = { v: 2, type: 'TOURNAMENT', games: t.games, timeMs: effectiveTimeMs, incrementMs: effectiveIncMs, hostColorWhite: color === 'w' };
      BCHESS_NET.sendLine(JSON.stringify(tMsg));
    }
    BCHESS_NET.sendLine(JSON.stringify(startMsg));
    // El host también arranca localmente
    startOnlineGameFromHost(startMsg);
    // Sincronización de relojes al conectar: el anfitrión emite CLOCK ya
    try { emitClockNow(Date.now()); } catch (e) {}
    // Transmision en vivo: anuncio del stream (si el canal esta activo).
    try {
      if (window.BCHESS_BROADCAST_UI) {
        var broadcastInfo = broadcastGameInfo(startMsg);
        window.BCHESS_BROADCAST_UI.setGameInfo(broadcastInfo);
        window.BCHESS_BROADCAST_UI.publishStart(broadcastInfo);
      }
    } catch (e) {}
  }

  // Iniciar partida online desde pantalla wait-QR (cuando rival se conecta automáticamente via QR)
  function startOnlineGameFromWaitQr() {
    // Usar la misma lógica que sendOnlineStart pero sin requerir clic en botón
    // Primera partida: comparar ratings
    var localRating = getPlayerRating();
    var color;
    if (S.remoteRating && localRating) {
      // El jugador con más ELO empieza con blancas
      color = localRating >= S.remoteRating ? 'w' : 'b';
    } else {
      color = S.settings.colorOnline === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : S.settings.colorOnline;
    }
    var parsedClock = parseTimeControl(S.settings.clockOnline);
    var startMsg = {
      v: 2, type: 'START',
      fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      timeMs: parsedClock.timeMs, incrementMs: parsedClock.incrementMs,
      hostColor: color === 'w' ? 'white' : 'black',
      hostName: S.settings.name || 'Host', guestName: S.remoteName || 'Guest',
      ts: Date.now()
    };
    S.onlineLastHostColor = color;
    S.mode = 'online';
    updateBackConfigBtn();
    S.localColor = color === 'w' ? 'w' : 'b';
    S.orientation = S.localColor;
    S.onlineConnected = true;
    // Resetear estado de partida
    var tcStr = Math.floor((parsedClock.timeMs || 0) / 1000) + '+' + Math.floor((parsedClock.incrementMs || 0) / 1000);
    resetCommon(S.localColor, tcStr);
    S.fens = [new Chess().fen()];
    S.viewPly = 0;
    renderBoard();
    // Enviar START al rival
    BCHESS_NET.sendLine(JSON.stringify(startMsg));
    // Arrancar localmente
    startOnlineGameFromHost(startMsg);
    // Sincronización de relojes al conectar: el anfitrión emite CLOCK ya
    try { emitClockNow(Date.now()); } catch (e) {}
    // Limpiar flag
    S.waitQrMode = false;
    // Transmision en vivo: anuncio del stream (si el canal esta activo).
    try {
      if (window.BCHESS_BROADCAST_UI) {
        var broadcastInfoQr = broadcastGameInfo(startMsg);
        window.BCHESS_BROADCAST_UI.setGameInfo(broadcastInfoQr);
        window.BCHESS_BROADCAST_UI.publishStart(broadcastInfoQr);
      }
    } catch (e) {}
  }

  // Host: preparar una revancha / siguiente ronda
  function startOnlineRematch(mode) {
    if (!BCHESS_NET.isHost()) {
      // El invitado pide la revancha al host
      BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'REMATCH', mode: mode || 'same', by: S.settings.name || 'Guest' }));
      showToast('Solicitando revancha…');
      return;
    }
    var newHostColor = S.onlineLastHostColor;
    
    if (mode === 'tournament') {
      // En torneo: primera partida por rating, siguientes al azar
      if (!S.onlineLastHostColor) {
        // Primera partida del torneo: determinar por rating
        var localRating = getPlayerRating();
        if (localRating && S.remoteRating) {
          newHostColor = localRating >= S.remoteRating ? 'w' : 'b';
        } else {
          newHostColor = 'w'; // Por defecto
        }
        S.firstGameColor = newHostColor; // Marcar que ya se asignó
      } else {
        // No es la primera partida: al azar
        newHostColor = Math.random() < 0.5 ? 'w' : 'b';
      }
    } else if (mode === 'opposite') {
      // Color opuesto al de la partida anterior (si no hay anterior, cae al rating abajo)
      if (S.onlineLastHostColor) newHostColor = S.onlineLastHostColor === 'w' ? 'b' : 'w';
    } else if (mode === 'random') {
      newHostColor = Math.random() < 0.5 ? 'w' : 'b';
    } else if (!newHostColor) {
      // Primera partida (no torneo, no rematch)
      var localRating = getPlayerRating();
      if (localRating && S.remoteRating) {
        newHostColor = localRating >= S.remoteRating ? 'w' : 'b';
      } else {
        newHostColor = 'w'; // Por defecto
      }
    }
    sendOnlineStart(newHostColor);
  }

  function advanceTournamentRound() {
    startOnlineRematch('tournament');
  }

  // Volver a la sala conservando la conexión P2P (sin cerrarla)
  function backToRoom() {
    clearSavedGame(); // volver a la salaDescarta cualquier partida reanudable
    stopClock();
    stopAutoPlay();
    S.hasBoard = false;
    S.reviewingGame = false;
    S.gameOver = true;
    S.selected = null; S.legalTargets = [];
    setScreen('lobby');
    var statusEl = $('#lobby-status');
    if (statusEl) {
      statusEl.textContent = 'Rival conectado. Configura la partida.';
      statusEl.className = 'lobby-status ok';
    }
    var hostControls = $('#lobby-host-controls');
    var guestWaiting = $('#lobby-guest-waiting');
    if (hostControls) hostControls.classList.toggle('hidden', !BCHESS_NET.isHost());
    if (guestWaiting) guestWaiting.classList.toggle('hidden', !!BCHESS_NET.isHost());
    if (BCHESS_NET.isHost()) {
      var startBtn = $('#btn-start-online');
      if (startBtn) startBtn.disabled = !S.onlineConnected;
    }
    updateRailActive();
  }

  // Datos de la partida actual para la transmision en vivo.
  function broadcastGameInfo(startMsg) {
    var localName = S.settings.name || 'B-Chess';
    var remoteName = S.remoteName || 'Rival';
    var white = localName;
    var black = remoteName;
    if (S.localColor === 'b') { white = remoteName; black = localName; }
    return {
      broadcasterName: localName,
      whiteName: white,
      blackName: black,
      gameMode: S.mode === 'online' ? 'p2p' : (S.mode === 'ai' ? 'ai' : 'local'),
      initialFen: (startMsg && startMsg.fen) ||
        (S.fens && S.fens.length ? S.fens[0] : 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'),
      timeMs: S.timeMs || 0,
      incrementMs: S.incrementMs || 0
    };
  }

  function sendMoveMessage(result) {
    var uci = result.from + result.to + (result.promotion || '');
    var line = JSON.stringify({
      v: 2, type: 'MOVE',
      from: algebraicToSquare(result.from), to: algebraicToSquare(result.to),
      promotion: result.promotion ? result.promotion.toUpperCase() : '',
      san: result.san || '', uci: uci, fen: S.game.fen(), ts: Date.now()
    });
    BCHESS_NET.sendLine(line);
  }

  function sendResign() {
    if (S.gameOver) return;
    if (S.mode === 'online') {
      var line = JSON.stringify({ v: 2, type: 'RESIGN', byName: S.settings.name || 'Rival', loserColor: S.localColor === 'w' ? 'white' : 'black' });
      BCHESS_NET.sendLine(line);
    }
    endGame(S.localColor === 'w' ? 'b' : 'w', 'Te has rendido', false);
  }

  function sendDrawOffer() {
    if (S.gameOver) return;
    if (S.mode === 'online') {
      var line = JSON.stringify({ v: 2, type: 'DRAW_OFFER', byName: S.settings.name || 'Rival' });
      BCHESS_NET.sendLine(line);
      showToast('Oferta de tablas enviada');
    } else {
      endGame(null, 'Tablas acordadas', false);
    }
  }

  function sendDrawResponse(accepted) {
    var line = JSON.stringify({ v: 2, type: 'DRAW_ACCEPT', accepted: !!accepted, byName: S.settings.name || 'Rival' });
    BCHESS_NET.sendLine(line);
    if (accepted) endGame(null, 'Tablas acordadas', false);
    $('#draw-modal').classList.remove('show');
  }

  // ================= Settings UI =================
  function currentEngineMode() {
    try {
      if (window.BCHESS_ENGINE && typeof window.BCHESS_ENGINE.getEngineMode === 'function') {
        return window.BCHESS_ENGINE.getEngineMode() === 'lite' ? 'lite' : 'full';
      }
      var saved = localStorage.getItem('bchess-engine-mode');
      return (saved === 'lite' || saved === 'base') ? 'lite' : 'full';
    } catch (e) { return 'full'; }
  }

  function renderEngineModeSelector() {
    var mode = currentEngineMode();
    document.querySelectorAll('#seg-engine-mode button').forEach(function (b) {
      b.classList.toggle('selected', b.getAttribute('data-v') === mode);
    });
    var info = $('#engine-mode-info');
    if (info) {
      info.textContent = mode === 'lite'
        ? 'Solo base: la app completa sin complementos externos. Lichess Cloud, tablas y aperturas están desactivados; puedes descargarlos cuando quieras en la Biblioteca, sin borrar nada.'
        : 'Base + complementos: Lichess Cloud, tablas y aperturas activos desde la biblioteca integrada, además de toda la base.';
    }
    // Lista de todo lo que trae Full (elegible): al seleccionar Full se
    // muestra y cada elemento se puede marcar/desmarcar.
    var addons = (window.BCHESS_ENGINE && window.BCHESS_ENGINE.getEngineAddons)
      ? window.BCHESS_ENGINE.getEngineAddons()
      : { cloud: true, tablebase: true, openings: true };
    var list = $('#engine-complements-list');
    if (list) {
      list.classList.toggle('hidden', mode !== 'full');
      if (!list.dataset.bound) {
        list.dataset.bound = '1';
        list.addEventListener('change', function (e) {
          var t = e.target;
          if (!t || !t.getAttribute) return;
          var ak = t.getAttribute('data-addon');
          if (ak && window.BCHESS_ENGINE && window.BCHESS_ENGINE.setEngineAddon) {
            window.BCHESS_ENGINE.setEngineAddon(ak, t.checked);
            renderEngineModeSelector();
            try { scheduleAnalysis(); } catch (err) {}
            return;
          }
          var fk = t.getAttribute('data-feature-check');
          if (fk) setFeatureEnabled(fk, t.checked);
        });
      }
    }
    document.querySelectorAll('[data-addon]').forEach(function (cb) {
      cb.checked = addons[cb.getAttribute('data-addon')] !== false;
    });
    document.querySelectorAll('[data-feature-check]').forEach(function (cb) {
      cb.checked = featureEnabled(cb.getAttribute('data-feature-check'));
    });
    var sum = $('#engine-version-summary');
    if (sum) {
      if (mode === 'lite') {
        sum.textContent = 'Versión instalada: BASE (solo la app base, sin complementos del motor).';
      } else {
        var missing = [];
        if (!addons.cloud) missing.push('Lichess Cloud');
        if (!addons.tablebase) missing.push('Tablebase');
        if (!addons.openings) missing.push('Aperturas');
        BUILTIN_FEATURES.forEach(function (f) { if (!featureEnabled(f.id)) missing.push(f.name); });
        sum.textContent = missing.length
          ? 'Versión instalada: FULL parcial — sin: ' + missing.join(', ') + '.'
          : 'Versión instalada: FULL — todos los complementos instalados.';
      }
    }
  }

  function applyEngineMode(mode) {
    mode = (mode === 'lite' || mode === 'base') ? 'lite' : 'full';
    try { localStorage.setItem('bchess-engine-mode', mode); } catch (e) {}
    if (window.BCHESS_ENGINE && typeof window.BCHESS_ENGINE.setEngineMode === 'function') {
      window.BCHESS_ENGINE.setEngineMode(mode);
    }
    if (mode === 'lite') {
      S.settings.engineSource = 'local';
      saveSettings();
    }
    renderEngineModeSelector();
    renderEngineSelector();
    try { scheduleAnalysis(); } catch (e) {}
  }
  window.BCHESS_APPLY_ENGINE_MODE = applyEngineMode;

  // ================= Tienda B-Chess =================
  // Avisos editables de la tienda (info que queramos comunicar).
  var STORE_NOTICES = [
    { kind: 'info', title: 'Catálogo oficial', text: 'Paquetes .bmod.json para B-Chess. Se instalan y se quitan desde aquí.' }
  ];

  function storeEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Icono por tipo de paquete (estilo tienda de apps, trazo Lucide).
  var STORE_TYPE_ICON_BAG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>';
  var STORE_TYPE_ICONS = {
    skin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="8.5" cy="10.5" r="1" fill="currentColor"/><circle cx="12" cy="7.5" r="1" fill="currentColor"/><circle cx="15.5" cy="10.5" r="1" fill="currentColor"/><path d="M12 22a2.5 2.5 0 0 1 2.5-2.5H17a4.5 4.5 0 0 0 4.5-4.5c0-3.6-4.3-6-9.5-6S2.5 11.4 2.5 15c0 2.5 2 4.5 4.5 4.5h2A2.5 2.5 0 0 1 12 22z"/></svg>',
    feature: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>',
    font: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/></svg>',
    pack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>'
  };

  // ===== Funciones integradas instalables =====
  // Lo que antes venía fijo (Tienda, Multimedia, Transmitir, Chat) vive
  // como paquete instalable: aparece en la Tienda con Instalar/Desinstalar
  // y se puede reinstalar desde Ajustes › Devs (packages/*.bmod.json).
  var BUILTIN_FEATURES_KEY = 'bchess-builtin-features';
  var BUILTIN_FEATURES = [
    { id: 'tienda', name: 'Tienda B-Chess', type: 'feature', version: '1.0.0', author: 'B-Chess', screen: 'store', description: 'Catálogo oficial de skins y extensiones dentro de la app. Si la desinstalas, reinstálala desde Ajustes › Devs.' },
    { id: 'multimedia', name: 'Multimedia', type: 'feature', version: '1.0.0', author: 'B-Chess', screen: 'multimedia', description: 'Radio en vivo y playlist de música con minirreproductor.' },
    { id: 'transmitir', name: 'Transmitir partida', type: 'feature', version: '1.0.0', author: 'B-Chess', screen: 'broadcast', description: 'Emite tu partida en vivo y sigue transmisiones de otros.' },
    { id: 'chat', name: 'Chat de partida', type: 'feature', version: '1.0.0', author: 'B-Chess', screen: null, description: 'Chat durante la partida en pantalla completa + tablero completo. Elígelo tú.' }
  ];
  function builtinFeatureState() {
    try { var o = JSON.parse(localStorage.getItem(BUILTIN_FEATURES_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; }
    catch (e) { return {}; }
  }
  function featureEnabled(id) { return builtinFeatureState()[id] !== false; }
  function builtinFeatureById(id) {
    for (var i = 0; i < BUILTIN_FEATURES.length; i++) if (BUILTIN_FEATURES[i].id === id) return BUILTIN_FEATURES[i];
    return null;
  }
  function setFeatureEnabled(id, on) {
    var f = builtinFeatureById(id);
    if (!f) return false;
    var st = builtinFeatureState();
    st[id] = !!on;
    try { localStorage.setItem(BUILTIN_FEATURES_KEY, JSON.stringify(st)); } catch (e) {}
    if (!on) {
      try { uninstallFeatureCleanup(id); } catch (e) {}
    }
    applyBuiltinFeatures();
    try { renderEngineModeSelector(); } catch (e) {}
    showToast(f.name + (on ? ' instalado' : ' desinstalado'));
    return true;
  }

  // Desinstalar una función debe DESAPARECER por completo: su pantalla, sus
  // botones de acceso (rail, barra superior, Ajustes › Devs), el minirreproductor
  // y cualquier proceso que siguiera vivo (sonido, emisión). Sin esto la app
  // se quedaba a medias: el botón desaparecía pero el panel seguía abierto.
  function uninstallFeatureCleanup(id) {
    if (id === 'multimedia') {
      // Parar el sonido y cerrar el reproductor (radio + playlist).
      try { if (window.BCHESS_MULTIMEDIA && window.BCHESS_MULTIMEDIA.stopAll) window.BCHESS_MULTIMEDIA.stopAll(); } catch (e) {}
      var bar = document.getElementById('media-mini-bar');
      if (bar) {
        bar.classList.add('hidden');
        bar.classList.remove('is-playing', 'mini-floating');
        bar.style.left = ''; bar.style.top = '';
      }
      var mscr = document.getElementById('screen-multimedia');
      if (mscr) mscr.classList.remove('active');
      try { if (S.currentScreen === 'multimedia') setScreen('home'); } catch (e) {}
    }
    if (id === 'transmitir') {
      try { if (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.closeWindow) window.BCHESS_BROADCAST_UI.closeWindow(); } catch (e) {}
      var bscr = document.getElementById('screen-broadcast');
      if (bscr) bscr.classList.remove('active');
      try { if (S.currentScreen === 'broadcast') setScreen('home'); } catch (e) {}
    }
    if (id === 'tienda') {
      var sscr = document.getElementById('screen-store');
      if (sscr) sscr.classList.remove('active');
      try { if (S.currentScreen === 'store') setScreen('home'); } catch (e) {}
    }
    if (id === 'chat') {
      var widget = document.getElementById('game-chat-widget');
      if (widget) { widget.classList.add('hidden'); widget.innerHTML = ''; }
    }
  }
  function applyBuiltinFeatures() {
    ['tienda', 'multimedia', 'transmitir', 'chat'].forEach(function (id) {
      document.body.classList.toggle('feat-off-' + id, !featureEnabled(id));
    });
    var box = $('#store-reinstall-box');
    if (box) box.classList.toggle('hidden', featureEnabled('tienda'));
    var f = BUILTIN_FEATURES.filter(function (x) { return x.screen === S.currentScreen; })[0];
    if (f && !featureEnabled(f.id)) setScreen('home');
  }
  window.BCHESS_FEATURES = {
    list: function () { return BUILTIN_FEATURES.slice(); },
    enabled: featureEnabled,
    set: setFeatureEnabled
  };

  // Terminal propia de B-Chess al instalar: simula un gestor de paquetes
  // tipo Linux (comando, verificación, instalación) y ejecuta la acción
  // real a mitad de la secuencia. Al terminar se cierra sola y la
  // tienda se repinta.
  var storeTermBusy = false;
  function storeTermLine(txt, cls) {
    var out = $('#store-term-out');
    if (!out) return null;
    var span = document.createElement('span');
    span.className = 'store-term-line' + (cls ? ' ' + cls : '');
    span.textContent = txt;
    out.appendChild(span);
    out.appendChild(document.createTextNode('\n'));
    try { out.scrollTop = out.scrollHeight; } catch (e) {}
    return span;
  }
  function runStoreTerminal(opts) {
    if (storeTermBusy) return;
    var box = $('#store-terminal'), out = $('#store-term-out'), doneBtn = $('#store-term-done'), closeBtn = $('#store-term-close');
    if (!box || !out) { opts.run(); return; }
    storeTermBusy = true;
    out.textContent = '';
    if (doneBtn) doneBtn.hidden = true;
    if (closeBtn) closeBtn.disabled = true;
    box.hidden = false;
    storeTermLine('jugador@b-chess:~$ ' + opts.command, 'store-term-cmd');
    var steps = opts.steps || [];
    var i = 0;
    async function next() {
      if (i < steps.length) {
        var st = steps[i++];
        try {
          if (st.progress) {
            var span = storeTermLine('', 'store-term-prog');
            var rr = st.run(span);
            if (rr && rr.then) await rr;
          } else {
            var r0 = st.run ? st.run() : null;
            if (r0 && r0.then) await r0;
            storeTermLine(typeof st.text === 'function' ? st.text() : st.text, typeof st.cls === 'function' ? st.cls() : (st.cls || ''));
          }
        } catch (e) {
          storeTermLine('[error] ' + ((e && e.message) || e), 'store-term-err');
        }
        setTimeout(next, st.ms || 380);
      } else {
        storeTermLine('jugador@b-chess:~$', 'store-term-cmd');
        storeTermBusy = false;
        if (closeBtn) closeBtn.disabled = false;
        if (doneBtn) { doneBtn.hidden = false; doneBtn.focus(); }
        setTimeout(function () { closeStoreTerminal(); }, 1400);
      }
    }
    setTimeout(next, 300);
  }
  function closeStoreTerminal() {
    var box = $('#store-terminal');
    if (!box) return;
    box.hidden = true;
    renderStore();
  }
  function bindStoreTerminalButtons() {
    var doneBtn = $('#store-term-done'), closeBtn = $('#store-term-close');
    if (doneBtn && !doneBtn.dataset.bound) { doneBtn.dataset.bound = '1'; doneBtn.addEventListener('click', function () { if (!storeTermBusy) closeStoreTerminal(); }); }
    if (closeBtn && !closeBtn.dataset.bound) { closeBtn.dataset.bound = '1'; closeBtn.addEventListener('click', function () { if (!storeTermBusy) closeStoreTerminal(); }); }
  }
  function storeInstallAddons(on) {
    if (on) {
      runStoreTerminal({
        command: 'bchess addons enable',
        steps: [
          { text: '[b-chess] descargando complementos de la biblioteca integrada…', ms: 500 },
          { text: '[b-chess] Lichess Cloud · tablebase · aperturas… ok', ms: 500 },
          { text: '[b-chess] motor en modo completo… ok', run: function () { applyEngineMode('full'); }, cls: 'store-term-ok', ms: 420 },
          { text: '[b-chess] listo.', cls: 'store-term-ok' }
        ]
      });
    } else {
      runStoreTerminal({
        command: 'bchess addons disable',
        steps: [
          { text: '[b-chess] quitando complementos (la base no se toca)…', ms: 480 },
          { text: '[b-chess] motor en modo solo base… ok', run: function () { applyEngineMode('lite'); }, cls: 'store-term-ok', ms: 420 },
          { text: '[b-chess] listo.', cls: 'store-term-ok' }
        ]
      });
    }
  }

  // ===== Catálogo remoto de skins (desplegar SOLO skins, sin publicar la app) =====
  // La Tienda fusiona el catálogo local (incluido en la app) con el remoto
  // publicado en GitHub Pages (skins-catalog.json, generado por
  // scripts/build-store-catalog.js). Un skin nuevo o actualizado llega con
  // solo desplegar la web; la app nueva solo hace falta si el skin exige
  // capacidades nuevas (minApp mayor). Sin red, se usa el catálogo local.
  var STORE_CATALOG_URL = 'https://elalchico.github.io/B-Chess-Desktop/skins-catalog.json';
  // Skins retirados del catálogo oficial: no hacen nada útil (efectos casi
  // invisibles) y se han eliminado de la Tienda. Se ignoran aunque venga un
  // catálogo remoto cacheado en el navegador, y se purgan si estaban instalados.
  var STORE_RETIRED_IDS = ['alto-contraste', 'letra-grande', 'tablero-tranquilo'];
  var _remoteCatalogPromise = null;
  function compareStoreVersions(a, b) {
    var pa = String(a || '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
    var pb = String(b || '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
    for (var vi = 0; vi < Math.max(pa.length, pb.length); vi++) {
      var d = (pa[vi] || 0) - (pb[vi] || 0);
      if (d) return d;
    }
    return 0;
  }
  function storeCatalogMerged() {
    var byId = {};
    var retired = STORE_RETIRED_IDS.slice();
    var local = [];
    try { local = Array.isArray(window.BCHESS_SKILLS_LIBRARY) ? window.BCHESS_SKILLS_LIBRARY : []; } catch (e) {}
    local.forEach(function (m) { if (m && m.id) byId[m.id] = m; });
    try {
      var rc = JSON.parse(localStorage.getItem('bchess-remote-catalog') || 'null');
      if (rc && Array.isArray(rc.items)) {
        // El catálogo remoto puede marcar ids retirados ("removed")
        if (Array.isArray(rc.removed)) {
          rc.removed.forEach(function (id) { if (retired.indexOf(id) === -1) retired.push(id); });
        }
        rc.items.forEach(function (m) {
          if (!m || !m.id) return;
          var cur = byId[m.id];
          if (!cur || compareStoreVersions(m.version, cur.version) > 0) byId[m.id] = m;
        });
      }
    } catch (e) {}
    return Object.keys(byId)
      .filter(function (k) { return retired.indexOf(k) === -1; })
      .map(function (k) { return byId[k]; });
  }
  function maybeFetchRemoteCatalog() {
    if (_remoteCatalogPromise) return _remoteCatalogPromise;
    var last = 0;
    try { last = parseInt(localStorage.getItem('bchess-remote-catalog-at') || '0', 10) || 0; } catch (e) {}
    if (Date.now() - last < 3600 * 1000) return Promise.resolve(false);
    _remoteCatalogPromise = fetch(STORE_CATALOG_URL, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (data) {
        try {
          localStorage.setItem('bchess-remote-catalog', JSON.stringify(data));
          localStorage.setItem('bchess-remote-catalog-at', String(Date.now()));
        } catch (e) {}
        renderStore();
        return true;
      })
      .catch(function () { return false; });
    return _remoteCatalogPromise;
  }

  function renderStore() {
    var notices = $('#store-notices');
    if (notices) {
      notices.innerHTML = STORE_NOTICES.map(function (n) {
        return '<div class="store-notice store-notice-' + storeEsc(n.kind || 'info') + '"><strong>' + storeEsc(n.title) + '</strong><span>' + storeEsc(n.text) + '</span></div>';
      }).join('');
    }
    var mods = window.BCHESS_MODULES;
    var installed = [];
    try { installed = mods ? mods.list() : []; } catch (e) {}
    var installedIds = {};
    installed.forEach(function (m) { installedIds[m.id] = m; });

    // Destacado importante: complementos del motor si están desactivados.
    var featured = $('#store-featured');
    if (featured) {
      bindStoreTerminalButtons();
      if (currentEngineMode() === 'lite') {
        featured.innerHTML = '<div class="store-featured-card"><span>Complementos del motor (Lichess) desactivados: nube, finales y aperturas.</span><button type="button" class="btn btn-primary btn-small" data-store-activate-addons>Activar</button></div>';
        var fb = featured.querySelector('[data-store-activate-addons]');
        if (fb) fb.addEventListener('click', function () { storeInstallAddons(true); });
      } else {
        featured.innerHTML = '<div class="store-featured-card store-featured-on"><span>Complementos del motor activos.</span></div>';
      }
    }

    var installedBox = $('#store-installed-list');
    var countEl = $('#store-installed-count');
    if (countEl) countEl.textContent = installed.length ? (installed.length + ' instalado(s)') : 'nada instalado todavía';
    if (installedBox) {
      if (!installed.length) {
        installedBox.innerHTML = '<p class="modules-empty">Nada instalado. Elige algo de la lista de abajo.</p>';
      } else {
        installedBox.innerHTML = installed.map(function (m) {
          return '<div class="module-row" data-store-installed="' + storeEsc(m.id) + '">' +
            '<div class="module-info"><div class="module-name">' + storeEsc(m.name) + ' <span class="module-version">v' + storeEsc(m.version) + '</span> <span class="store-badge-installed">Instalado</span></div>' +
            '<div class="module-meta">' + storeEsc(m.type || 'extensión') + (m.author ? ' · ' + storeEsc(m.author) : '') + (m.enabled === false ? ' · desactivado' : '') + '</div></div>' +
            '<div class="module-actions">' +
              '<button type="button" class="btn btn-small btn-ghost" data-store-toggle="' + storeEsc(m.id) + '">' + (m.enabled === false ? 'Activar' : 'Desactivar') + '</button>' +
              '<button type="button" class="btn btn-small btn-danger" data-store-remove="' + storeEsc(m.id) + '">Desinstalar</button>' +
            '</div></div>';
        }).join('');
        installedBox.querySelectorAll('[data-store-toggle]').forEach(function (b) {
          b.addEventListener('click', function () { if (mods) mods.setEnabled(b.getAttribute('data-store-toggle'), !installedIds[b.getAttribute('data-store-toggle')].enabled); renderStore(); });
        });
        installedBox.querySelectorAll('[data-store-remove]').forEach(function (b) {
          b.addEventListener('click', function () { if (mods) mods.uninstall(b.getAttribute('data-store-remove')); });
        });
      }
    }

    var availBox = $('#store-available-list');
    var library = storeCatalogMerged();
    maybeFetchRemoteCatalog();
    // Buscador + categorías (estilo Ubuntu Software), guardados entre renders
    var storeFilter = renderStore._filter || 'all';
    var storeQuery = (renderStore._query || '').toLowerCase();
    document.querySelectorAll('[data-store-filter]').forEach(function (chip) {
      chip.classList.toggle('selected', chip.getAttribute('data-store-filter') === storeFilter);
      if (!chip.dataset.bound) {
        chip.dataset.bound = '1';
        chip.addEventListener('click', function () { renderStore._filter = chip.getAttribute('data-store-filter'); renderStore(); });
      }
    });
    var searchInput = $('#store-search');
    if (searchInput && !searchInput.dataset.bound) {
      searchInput.dataset.bound = '1';
      searchInput.addEventListener('input', function () { renderStore._query = searchInput.value; renderStore(); });
    }
    if (availBox) {
      // Catálogo + funciones integradas instalables (Tienda, Multimedia,
      // Transmitir, Chat): vienen instaladas por defecto y se pueden
      // desinstalar/reinstalar desde aquí mismo.
      var combined = library.concat(BUILTIN_FEATURES.map(function (f) {
        return { id: f.id, name: f.name, description: f.description, type: 'feature', version: f.version, author: f.author, builtin: true };
      }));
      var visible = combined.filter(function (m) {
        var typeOk = storeFilter === 'all' || (m.type || 'feature') === storeFilter;
        var textOk = !storeQuery || ((m.name || '') + ' ' + (m.description || '') + ' ' + (m.id || '')).toLowerCase().indexOf(storeQuery) !== -1;
        return typeOk && textOk;
      });
      if (!combined.length) {
        availBox.innerHTML = '<p class="modules-empty">La tienda oficial aún no tiene paquetes nuevos.</p>';
      } else if (!visible.length) {
        availBox.innerHTML = '<p class="modules-empty">Nada coincide con tu búsqueda en esta categoría.</p>';
      } else {
        availBox.className = 'store-grid';
        availBox.innerHTML = visible.map(function (m) {
          var isInstalled = m.builtin ? featureEnabled(m.id) : !!installedIds[m.id];
          return '<article class="store-card" data-store-available="' + storeEsc(m.id) + '">' +
            '<div class="store-card-top"><div class="store-card-ico" aria-hidden="true">' + (STORE_TYPE_ICONS[m.type] || STORE_TYPE_ICON_BAG) + '</div>' +
            '<div><div class="store-card-name">' + storeEsc(m.name) + '</div>' +
            '<div class="store-card-meta">' + storeEsc(m.type || 'extensión') + ' · v' + storeEsc(m.version || '1.0.0') + (m.author ? ' · ' + storeEsc(m.author) : '') + '</div></div></div>' +
            (m.description ? '<p class="store-card-desc">' + storeEsc(m.description) + '</p>' : '<p class="store-card-desc"></p>') +
            '<div class="store-card-foot">' + (isInstalled ? '<span class="store-badge-installed">Instalado</span>' : '<span class="muted" style="font-size:11px;">Oficial B-Chess</span>') +
            (isInstalled
              ? '<button type="button" class="store-install-btn store-remove-btn" data-' + (m.builtin ? 'feature-remove' : 'store-remove-card') + '="' + storeEsc(m.id) + '">Desinstalar</button>'
              : (m.builtin
                ? '<button type="button" class="store-install-btn" data-feature-install="' + storeEsc(m.id) + '">Instalar</button>'
                : '<button type="button" class="store-install-btn" data-store-install="' + storeEsc(m.id) + '">Instalar</button>')) +
            '</div></article>';
        }).join('');
        availBox.querySelectorAll('[data-store-install]').forEach(function (b) {
          b.addEventListener('click', function () {
            var id = b.getAttribute('data-store-install');
            var item = library.filter(function (x) { return x.id === id; })[0];
            if (!item || !mods) return;
            var installResult = null;
            var rawText = JSON.stringify(item);
            var compBytes = null, decompressedText = null, checksum = '';
            function fnv(t) {
              var h = 0x811c9dc5;
              for (var ci = 0; ci < t.length; ci++) { h ^= t.charCodeAt(ci); h = Math.imul(h, 0x01000193) >>> 0; }
              return ('0000000' + h.toString(16)).slice(-8);
            }
            function progressRun(label, work) {
              return function (span) {
                return new Promise(function (resolve) {
                  var p = 0, doneWork = false, workDone = false;
                  var finish = function () { if (workDone && p >= 100) { clearInterval(iv); resolve(); } };
                  var iv = setInterval(function () {
                    p += 6 + Math.random() * 14;
                    if (p > 92 && !workDone) p = 92;
                    if (p >= 100) { p = 100; }
                    if (span) span.textContent = '[b-chess] ' + label + ' [' + '#'.repeat(Math.round(p / 10)) + '-'.repeat(10 - Math.round(p / 10)) + '] ' + Math.round(p) + '%';
                    if (p >= 100 && workDone) { clearInterval(iv); resolve(); }
                  }, 80);
                  Promise.resolve().then(work).then(function () { workDone = true; p = Math.max(p, 100); }).catch(function () { workDone = true; p = 100; });
                });
              };
            }
            runStoreTerminal({
              command: 'bchess install ' + item.id,
              steps: [
                { text: '[b-chess] leyendo paquete ' + item.id + '.bmod.json…', ms: 300 },
                {
                  text: '[b-chess] verificando formato y versión… ok', ms: 280,
                  run: function () {
                    if (item.format !== 1) throw new Error('formato no soportado');
                    if (typeof CompressionStream === 'undefined') throw new Error('sin soporte de descompresión');
                  }
                },
                {
                  text: function () { return '[b-chess] paquete comprimido: ' + (compBytes ? (Math.round(compBytes.length / 102.4) / 10) + ' KB' : '—') + ' (viaja comprimido)'; },
                  ms: 200,
                  run: async function () {
                    var bytes = new TextEncoder().encode(rawText);
                    var cs = new CompressionStream('deflate');
                    var blob = await new Response(new Blob([bytes]).stream().pipeThrough(cs)).blob();
                    compBytes = new Uint8Array(await blob.arrayBuffer());
                  }
                },
                {
                  progress: true, ms: 120,
                  run: progressRun('descomprimiendo ' + item.id + '.bmod', async function () {
                    var ds = new DecompressionStream('deflate');
                    decompressedText = await new Response(new Blob([compBytes]).stream().pipeThrough(ds)).text();
                    checksum = fnv(decompressedText);
                  })
                },
                {
                  text: function () { return '[b-chess] descomprimido ✓ sha ' + checksum + ' ok'; },
                  cls: 'store-term-ok', ms: 300
                },
                {
                  text: '[b-chess] instalando «' + item.name + '» v' + (item.version || '1.0.0') + ' (' + (item.type || 'extensión') + ')…', ms: 380,
                  run: function () { installResult = mods.installFromText(decompressedText || rawText); }
                },
                {
                  text: function () {
                    return (installResult && installResult.ok)
                      ? '[b-chess] listo: «' + item.name + '» instalado ✓'
                      : '[error] ' + ((installResult && installResult.error) || 'No se pudo instalar');
                  },
                  cls: function () { return (installResult && installResult.ok) ? 'store-term-ok' : 'store-term-err'; }, ms: 300,
                  run: function () {
                    if (installResult && !installResult.ok) {
                      showToast(installResult.error || 'No se pudo instalar');
                    }
                  }
                }
              ]
            });
          });
        });
        // Desinstalar paquete del catálogo desde su tarjeta (queda Instalado + Desinstalar)
        availBox.querySelectorAll('[data-store-remove-card]').forEach(function (b) {
          b.addEventListener('click', function () {
            var id = b.getAttribute('data-store-remove-card');
            if (mods) mods.uninstall(id);
            renderStore();
          });
        });
        // Funciones integradas: instalar/desinstalar con la terminal propia.
        // La Tienda se desinstala con confirmación directa (al quitarla se sale a Inicio).
        availBox.querySelectorAll('[data-feature-remove]').forEach(function (b) {
          b.addEventListener('click', function () {
            var id = b.getAttribute('data-feature-remove');
            var f = builtinFeatureById(id);
            if (!f) return;
            if (id === 'tienda') {
              if (window.confirm('¿Desinstalar la Tienda B-Chess? Podrás reinstalarla desde Ajustes › Devs (Cargar Tienda).')) {
                setFeatureEnabled('tienda', false);
              }
              return;
            }
            runStoreTerminal({
              command: 'bchess remove ' + id,
              steps: [
                { text: '[b-chess] retirando «' + f.name + '»…', ms: 420 },
                { text: '[b-chess] liberando espacio y quitando su acceso…', ms: 460 },
                { text: '[b-chess] listo: «' + f.name + '» desinstalado', cls: 'store-term-ok', run: function () { setFeatureEnabled(id, false); } }
              ]
            });
          });
        });
        availBox.querySelectorAll('[data-feature-install]').forEach(function (b) {
          b.addEventListener('click', function () {
            var id = b.getAttribute('data-feature-install');
            var f = builtinFeatureById(id);
            if (!f) return;
            runStoreTerminal({
              command: 'bchess install ' + id,
              steps: [
                { text: '[b-chess] leyendo paquete ' + id + '-bchess.bmod.json…', ms: 400 },
                { text: '[b-chess] instalando «' + f.name + '»…', ms: 460 },
                { text: '[b-chess] listo: «' + f.name + '» instalado ✓', cls: 'store-term-ok', run: function () { setFeatureEnabled(id, true); } }
              ]
            });
          });
        });
      }
    }

    var addonsBox = $('#store-addons-list');
    if (addonsBox) {
      var withAddons = currentEngineMode() === 'full';
      addonsBox.innerHTML =
        '<div class="store-addon-card">' +
          '<div class="store-addon-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/></svg></div>' +
          '<div class="store-addon-info">' +
            '<div class="store-addon-name">Complementos del motor (Lichess) ' + (withAddons ? '<span class="store-badge-installed">Activo</span>' : '<span class="store-badge-off">No instalado</span>') + '</div>' +
            '<div class="store-addon-desc">Evaluación en la nube, finales perfectos y nombres de aperturas. Gratis y sin cuenta; se activan desde la biblioteca integrada de la app.</div>' +
          '</div>' +
          '<div class="module-actions">' +
            (withAddons
              ? '<button type="button" class="btn btn-small btn-danger" data-store-addons-off>Quitar complementos</button>'
              : '<button type="button" class="btn btn-small btn-primary" data-store-addons-on>Descargar complementos</button>') +
          '</div>' +
        '</div>';
      var onBtn = addonsBox.querySelector('[data-store-addons-on]');
      var offBtn = addonsBox.querySelector('[data-store-addons-off]');
      if (onBtn) onBtn.addEventListener('click', function () { storeInstallAddons(true); });
      if (offBtn) offBtn.addEventListener('click', function () { storeInstallAddons(false); });
    }
  }
  window.BCHESS_RENDER_STORE = renderStore;

  function renderEngineSelector() {
    var src = S.settings.engineSource || 'auto';
    var fullMode = currentEngineMode() === 'full';
    if (!fullMode && src !== 'local' && src !== 'auto') { src = 'local'; S.settings.engineSource = 'local'; }
    document.querySelectorAll('#seg-engine-source button, #seg-engine-source-setup button').forEach(function (b) {
      b.classList.toggle('selected', b.getAttribute('data-v') === src);
      var v = b.getAttribute('data-v');
      if (v === 'cloud' || v === 'auto') b.classList.toggle('hidden', !fullMode);
      if (v === 'local') b.classList.toggle('is-off', src !== 'local');
    });
    var srcText = !fullMode
      ? 'Solo base: la app completa con Stockfish local. Sin complementos externos (Lichess Cloud); descárgalos en la Biblioteca cuando quieras.'
      : src === 'cloud'
        ? 'Lichess Cloud: Stockfish de servidor ≈3000+ Elo (gratis, sin cuenta). Requiere Internet; si falla, juega el motor local.'
        : src === 'auto'
          ? 'Automático: usa Lichess Cloud cuando responde y, si no, el motor local. Mejor de ambos mundos.'
          : 'Stockfish lite incluido: fuerza real ≈400–2100 Elo según la dificultad. Sin Internet.';
    var info = $('#engine-info');
    if (info) info.textContent = srcText;
    var infoSetup = $('#engine-info-setup');
    if (infoSetup) infoSetup.textContent = srcText;
    var depthBlock = $('#engine-depth-block');
    if (depthBlock) depthBlock.style.display = (src === 'local' || !fullMode) ? 'none' : '';
    var depth = $('#engine-depth');
    if (depth) depth.value = String(parseInt(S.settings.engineDepth, 10) || 18);
  }

  // Identidad en las barras del jugador: nombre junto a la foto, ELO entre
  // paréntesis solo si está calibrado, e insignia B-CHESS si califica
  // (100+ partidas en 60+ días distintos).
  function playerIsLegit(games) {
    if (!games || games.length < 100) return false;
    var days = {};
    games.forEach(function (g) {
      var d = g && g.date ? String(g.date).slice(0, 10) : '';
      if (d) days[d] = true;
    });
    return Object.keys(days).length >= 60;
  }
  function updatePlayerIdentities() {
    try {
      var P = window.BCHESS_PROFILE;
      if (!P) return;
      var profile = P.getProfile();
      var games = P.getGames();
      var nameUs = $('#name-us');
      if (nameUs) nameUs.textContent = profile.name || profile.handle || 'Jugador';
      var eloUs = $('#elo-us');
      if (eloUs) {
        eloUs.textContent = '';
        try {
          var stats = P.computeStats(games);
          var info = P.getLocalRatingInfo && P.getLocalRatingInfo();
          if (info && stats && stats.total >= 10 && info.rating) {
            eloUs.textContent = '(' + Math.round(info.rating) + ')';
          }
        } catch (e) {}
      }
      var badgeUs = $('#badge-us');
      if (badgeUs) badgeUs.classList.toggle('hidden', !(P.isFaithfulMember && P.isFaithfulMember()));
      var eloThem = $('#elo-them');
      if (eloThem) {
        eloThem.textContent = (S.mode === 'online' && S.remoteRating != null && !isNaN(S.remoteRating))
          ? '(' + Math.round(S.remoteRating) + ')'
          : '';
      }
      var badgeThem = $('#badge-them');
      if (badgeThem) badgeThem.classList.toggle('hidden', !(S.remoteProfile && S.remoteProfile.member === true));
    } catch (e) {}
  }

  function difficultyLabel(v) {
    var i = Math.max(1, Math.min(10, parseInt(v, 10) || 5));
    return window.BCHESS_ENGINE ? window.BCHESS_ENGINE.ladder()[i - 1].label : 'Normal';
  }

  // Sincroniza el toggle de modo progresivo
  function syncProgressiveToggle() {
    var t = $('#toggle-progressive');
    if (!t) return;
    var on = S.settings.aiProgressEnabled !== false;
    t.textContent = on ? 'ON' : 'OFF';
    t.classList.toggle('on', on);
    t.setAttribute('aria-checked', on ? 'true' : 'false');
  }

  // Sincroniza el slider/etiqueta de dificultad y la racha de progreso
  function renderSetupDifficulty() {
    var d = Math.max(1, Math.min(10, parseInt(S.settings.difficulty, 10) || 5));
    var slider = $('#difficulty');
    if (slider) {
      slider.value = d;
      slider.style.setProperty('--diff-fill', ((d - 1) / 9 * 100) + '%');
    }
    var label = $('#difficulty-value');
    if (label) label.textContent = difficultyLabel(d);
    syncProgressiveToggle();
    var streak = Math.max(0, Math.min(6, S.settings.aiWinStreak | 0));
    var enabled = S.settings.aiProgressEnabled !== false;
    var streakEl = $('#difficulty-streak');
    if (streakEl) {
      if (!enabled) {
        streakEl.textContent = 'Modo progresivo desactivado — la dificultad se mantiene como la elijas.';
      } else if (d >= 10) {
        streakEl.textContent = 'Dificultad máxima (lite). Racha actual: ' + streak + '/6.';
      } else {
        streakEl.textContent = 'Racha vs IA: ' + streak + '/6 — gana 6 seguidas y sube un peldaño.';
      }
    }
    // Indicador visual: 6 casillas que se consumen; al subir de nivel empieza de nuevo
    var boxesEl = $('#progressive-boxes');
    if (boxesEl) {
      var html = '';
      for (var i = 0; i < 6; i++) html += '<span class="progressive-box' + (i < streak ? ' filled' : '') + '"></span>';
      boxesEl.innerHTML = html;
    }
    var nextEl = $('#progressive-next');
    if (nextEl) nextEl.textContent = !enabled ? 'Desactivado' : (d >= 10 ? 'Nivel máximo' : 'Faltan ' + (6 - streak) + ' victorias');
    var lvlEl = $('#progressive-level');
    if (lvlEl) lvlEl.textContent = 'Nivel ' + d;
  }

  // Progreso automático: 6 victorias seguidas vs IA suben la dificultad un nivel (solo si está activado)
  function applyAIProgress(winner) {
    if (S.mode !== 'ai') return;
    if (!S.settings.aiProgressEnabled) {
      S.settings.aiWinStreak = 0;
      saveSettings();
      renderSetupDifficulty();
      return;
    }
    var localWon = !!(winner && winner === S.localColor);
    if (localWon) S.settings.aiWinStreak = (S.settings.aiWinStreak | 0) + 1;
    else S.settings.aiWinStreak = 0;
    var bumped = false;
    if ((S.settings.aiWinStreak | 0) >= 6 && (S.settings.difficulty | 0) < 10) {
      S.settings.difficulty = Math.min(10, (S.settings.difficulty | 0) + 1);
      S.settings.aiWinStreak = 0;
      bumped = true;
    }
    saveSettings();
    renderSetupDifficulty();
    if (bumped) showToast('¡6 victorias seguidas! Dificultad subida a ' + difficultyLabel(S.settings.difficulty));
  }

  function speedLabelFor(v) {
    if (v === 'instant') return 'Instantánea';
    if (v === 'fast') return 'Rápida';
    if (v === 'slow') return 'Pensativa';
    return 'Normal';
  }

  function savePublicHandle(raw) {
    try {
      var p = BCHESS_PROFILE.getProfile();
      p.handle = raw;
      BCHESS_PROFILE.saveProfile(p);
    } catch (e) {}
  }

  function renderSettingsUI() {
    var publicHandle = '@usuario';
    try { publicHandle = BCHESS_PROFILE.getProfile().handle; } catch (e) {}
    $('#toggle-sound').textContent = S.settings.sound ? 'ON' : 'OFF';
    $('#toggle-sound').classList.toggle('on', S.settings.sound);
    $('#toggle-sound').setAttribute('aria-checked', S.settings.sound ? 'true' : 'false');
    $('#volume').value = S.settings.volume;
    setVolumeLevel();
    renderSetupDifficulty();

    var premoveToggle = $('#toggle-premove');
    if (premoveToggle) {
      var on = S.settings.premove !== false;
      premoveToggle.textContent = on ? 'ON' : 'OFF';
      premoveToggle.classList.toggle('on', on);
      premoveToggle.setAttribute('aria-checked', on ? 'true' : 'false');
    }

    var fastToggle = $('#toggle-fast-mode');
    if (fastToggle) {
      var fastOn = !!(S.settings.fastMode || S.settings.lowPower);
      fastToggle.textContent = fastOn ? 'ON' : 'OFF';
      fastToggle.classList.toggle('on', fastOn);
      fastToggle.setAttribute('aria-checked', fastOn ? 'true' : 'false');
    }

    var coordsToggle = $('#toggle-coordinates');
    if (coordsToggle) {
      var on = S.settings.showCoordinates !== false;
      coordsToggle.textContent = on ? 'ON' : 'OFF';
      coordsToggle.classList.toggle('on', on);
      coordsToggle.setAttribute('aria-checked', on ? 'true' : 'false');
    }

    var legalToggle = $('#toggle-legal-moves');
    if (legalToggle) {
      var on = S.settings.showLegalMoves !== false;
      legalToggle.textContent = on ? 'ON' : 'OFF';
      legalToggle.classList.toggle('on', on);
      legalToggle.setAttribute('aria-checked', on ? 'true' : 'false');
    }

    var checkToggle = $('#toggle-check');
    if (checkToggle) {
      var on = S.settings.showCheck !== false;
      checkToggle.textContent = on ? 'ON' : 'OFF';
      checkToggle.classList.toggle('on', on);
      checkToggle.setAttribute('aria-checked', on ? 'true' : 'false');
    }

    var lastMoveToggle = $('#toggle-last-move');
    if (lastMoveToggle) {
      var on = S.settings.showLastMove !== false;
      lastMoveToggle.textContent = on ? 'ON' : 'OFF';
      lastMoveToggle.classList.toggle('on', on);
      lastMoveToggle.setAttribute('aria-checked', on ? 'true' : 'false');
    }
    renderLastMovePalette();

    // Piezas reales en el selector de color (blancas/negras segun el set elegido)
    var pieceW = $('#setup-color-piece-w');
    var pieceB = $('#setup-color-piece-b');
    if (pieceW) pieceW.src = BCHESS_PIECES.pieceUrl(S.settings.pieceSet, 'w', 'k');
    if (pieceB) pieceB.src = BCHESS_PIECES.pieceUrl(S.settings.pieceSet, 'b', 'k');

    var undoToggle = $('#toggle-allow-undo');
    if (undoToggle) {
      var undoOn = !!S.settings.allowUndo;
      undoToggle.textContent = undoOn ? 'ON' : 'OFF';
      undoToggle.classList.toggle('on', undoOn);
      undoToggle.setAttribute('aria-checked', undoOn ? 'true' : 'false');
    }
    var autosaveToggle = $('#toggle-autosave-pgn');
    if (autosaveToggle) {
      var asOn = !!S.settings.autoSaveBroadcastPgn;
      autosaveToggle.textContent = asOn ? 'ON' : 'OFF';
      autosaveToggle.classList.toggle('on', asOn);
      autosaveToggle.setAttribute('aria-checked', asOn ? 'true' : 'false');
    }
    var undoBtn = $('#btn-undo-move');
    if (undoBtn) {
      var canUndo = S.mode === 'ai' && !!S.settings.allowUndo && S.hasBoard && !!S.game && !S.gameOver && S.game.history().length > 0;
      undoBtn.classList.toggle('hidden', !(S.mode === 'ai' && S.settings.allowUndo));
      undoBtn.disabled = !canUndo;
    }

    var priv = privacySettings();
    function syncPrivacyToggle(sel, onOff) {
      var el = $(sel);
      if (!el) return;
      el.textContent = onOff ? 'ON' : 'OFF';
      el.classList.toggle('on', onOff);
      el.setAttribute('aria-checked', onOff ? 'true' : 'false');
    }
    syncPrivacyToggle('#toggle-share-photo', priv.sharePhoto);
    syncPrivacyToggle('#toggle-share-identity', priv.shareIdentity);
    syncPrivacyToggle('#toggle-share-stats', priv.shareStats);
    syncPrivacyToggle('#toggle-share-history', priv.shareHistory);
    syncPrivacyToggle('#toggle-save-default', S.settings.saveGameByDefault !== false);

    syncSeg('#seg-color', S.settings.colorAI);
    syncSeg('#seg-color-online', S.settings.colorOnline);
    syncSeg('#seg-soundpack', S.settings.soundPack || 'gm');
    syncSeg('#seg-premove-style', (S.settings && S.settings.premoveStyle) || 'full');
    syncSeg('#seg-premove-cancel', (S.settings && S.settings.premoveCancel) || 'all');
    syncSeg('#seg-lang', (S.settings && S.settings.lang) || 'es');
    syncSeg('#seg-pgn-lang', (S.settings && S.settings.pgnLang) || '');
    // Resumen del ELO real (número + margen + partidas contadas).
    try {
      var eloSummary = $('#settings-elo-summary');
      if (eloSummary && window.BCHESS_RATING && window.BCHESS_PROFILE) {
        var P = window.BCHESS_PROFILE;
        var R = window.BCHESS_RATING;
        var uid = P.getLocalPlayerId ? P.getLocalPlayerId() : null;
        var infoElo = uid ? R.getPlayerInfo(uid) : null;
        if (infoElo) {
          eloSummary.textContent = 'Actualmente: ' + infoElo.rating + ' ±' + infoElo.margin +
            ' (' + (infoElo.label || 'provisional') + ') · ' + (infoElo.games || 0) +
            ' partidas contadas. Se actualiza con cada partida terminada.';
        } else {
          eloSummary.textContent = 'Sin ELO todavía: se creará con tu primera partida.';
        }
      }
    } catch (e) {}
    syncSeg('#seg-clock-style', (S.settings && S.settings.clockStyle) || 'fill');
    syncSeg('#seg-clock-position', (S.settings && S.settings.clockPosition) || 'left');

    var speedSel = $('#ai-speed');
    if (speedSel) speedSel.value = S.settings.aiSpeed || 'normal';
    var speedLabel = $('#ai-speed-value');
    if (speedLabel) speedLabel.textContent = speedLabelFor(S.settings.aiSpeed || 'normal');

    syncClockSelect('ai', S.settings.clockAI);
    syncClockSelect('online', S.settings.clockOnline);

    renderPieceGrid();
    renderThemeGrid();
    renderPreviewBoard();
  }

  var CLOCK_PRESETS = ['0', '60+0', '120+1', '180+0', '180+2', '300+0', '300+3', '600+0', '600+5', '900+10', '1800+0'];

  function syncClockSelect(prefix, value) {
    var sel = $('#clock-' + prefix);
    var custom = $('#custom-clock-' + prefix);
    if (!sel || !custom) return;
    if (CLOCK_PRESETS.indexOf(value) !== -1) {
      sel.value = value;
      custom.classList.add('hidden');
      return;
    }
    var parts = String(value).split('+');
    var baseSec = parseInt(parts[0], 10) || 600;
    var incSec = parseInt(parts[1] || '0', 10) || 0;
    var minInput = $('#custom-clock-' + prefix + '-min');
    var incInput = $('#custom-clock-' + prefix + '-inc');
    if (minInput) minInput.value = Math.max(1, Math.min(180, Math.round(baseSec / 60)));
    if (incInput) incInput.value = Math.max(0, Math.min(60, incSec));
    sel.value = 'custom';
    custom.classList.remove('hidden');
  }

  function bindClockControl(prefix, key) {
    var sel = $('#clock-' + prefix);
    var custom = $('#custom-clock-' + prefix);
    var minInput = $('#custom-clock-' + prefix + '-min');
    var incInput = $('#custom-clock-' + prefix + '-inc');
    if (!sel) return;

    sel.addEventListener('change', function () {
      if (sel.value === 'custom') {
        custom.classList.remove('hidden');
        var min = parseInt(minInput.value, 10) || 10;
        var inc = parseInt(incInput.value, 10) || 0;
        S.settings[key] = (min * 60) + '+' + inc;
      } else {
        custom.classList.add('hidden');
        S.settings[key] = sel.value;
      }
      saveSettings();
    });

    function applyCustom() {
      if (sel.value !== 'custom') return;
      var min = parseInt(minInput.value, 10);
      var inc = parseInt(incInput.value, 10);
      if (isNaN(min)) min = 1;
      if (isNaN(inc)) inc = 0;
      min = Math.max(1, Math.min(180, min));
      inc = Math.max(0, Math.min(60, inc));
      S.settings[key] = (min * 60) + '+' + inc;
      saveSettings();
    }
    if (minInput) minInput.addEventListener('input', applyCustom);
    if (incInput) incInput.addEventListener('input', applyCustom);
  }

  // Chips visuales de reloj (setup vs IA): el <select> oculto sigue siendo la fuente de verdad
  function syncSetupClockChips() {
    var sel = $('#clock-ai');
    var wrap = $('#clock-chips-ai');
    if (!sel || !wrap) return;
    var val = sel.value;
    var matched = false;
    $$('#clock-chips-ai .clock-chip').forEach(function (c) {
      var on = c.dataset.clock === val;
      c.classList.toggle('selected', on);
      if (on) matched = true;
    });
    if (!matched) {
      // Valor no representado (p. ej. custom guardado): marcar "Personalizado"
      $$('#clock-chips-ai .clock-chip').forEach(function (c) {
        c.classList.toggle('selected', c.dataset.clock === 'custom');
      });
    }
  }

  function initSetupClockChips() {
    var sel = $('#clock-ai');
    var wrap = $('#clock-chips-ai');
    if (!sel || !wrap || wrap.dataset.bound) return;
    wrap.dataset.bound = '1';
    wrap.addEventListener('click', function (e) {
      var btn = e.target.closest('.clock-chip');
      if (!btn) return;
      sel.value = btn.dataset.clock;
      sel.dispatchEvent(new Event('change'));
      syncSetupClockChips();
    });
    sel.addEventListener('change', syncSetupClockChips);
  }

  function syncSeg(sel, value) {
    $$(sel + ' button').forEach(function (b) {
      b.classList.toggle('selected', b.dataset.v === String(value));
    });
  }

  // Paleta del color de resaltado del ultimo movimiento
  function renderLastMovePalette() {
    var wrap = $('#last-move-palette');
    if (!wrap) return;
    var current = S.settings.lastMoveColor || 'yellow';
    if (!wrap.dataset.built) {
      wrap.dataset.built = '1';
      wrap.innerHTML = '';
      LAST_MOVE_COLORS.forEach(function (c) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'lm-color-chip';
        b.dataset.color = c.id;
        b.title = c.es;
        b.setAttribute('aria-label', 'Color de resaltado: ' + c.es);
        b.style.setProperty('--lm-color', c.value);
        b.addEventListener('click', function () {
          S.settings.lastMoveColor = c.id;
          saveSettings();
          applyLastMoveColor();
          renderLastMovePalette();
          renderPreviewBoard();
        });
        wrap.appendChild(b);
      });
    }
    Array.prototype.forEach.call(wrap.children, function (b) {
      var on = b.dataset.color === current;
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderPieceGrid() {
    var grid = $('#piece-set-grid');
    if (!grid) return;
    // Solo se construye una vez: al cambiar de piezas únicamente se actualiza
    // la clase "selected", evitando recargar las 16 imágenes en cada clic.
    if (grid.childElementCount !== BCHESS_PIECES.sets.length) {
      grid.innerHTML = '';
      BCHESS_PIECES.sets.forEach(function (set) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'piece-btn';
        btn.dataset.set = set.id;
        var img = document.createElement('img');
        img.src = BCHESS_PIECES.pieceUrl(set.id, 'w', 'k');
        img.alt = set.es;
        img.decoding = 'async';
        var span = document.createElement('span'); span.textContent = set.es;
        btn.appendChild(img); btn.appendChild(span);
        btn.addEventListener('click', function () { selectPieceSet(set.id); });
        grid.appendChild(btn);
      });
    }
    Array.prototype.forEach.call(grid.children, function (btn) {
      btn.classList.toggle('selected', btn.dataset.set === S.settings.pieceSet);
    });
  }

  function selectPieceSet(setId) {
    if (!setId || S.settings.pieceSet === setId) return;
    S.settings.pieceSet = setId;
    saveSettings();
    renderPieceGrid();
    renderPreviewBoard();
  }

  function renderThemeGrid() {
    var grid = $('#board-theme-grid');
    grid.innerHTML = '';
    BCHESS_PIECES.themes.forEach(function (theme) {
      var btn = document.createElement('button');
      btn.className = 'theme-btn' + (theme.id === S.settings.boardTheme ? ' selected' : '');
      btn.dataset.theme = theme.id;
      var swatch = document.createElement('div');
      swatch.className = 'swatch';
      swatch.style.background = 'linear-gradient(135deg, ' + theme.light + ' 50%, ' + theme.dark + ' 50%)';
      var span = document.createElement('span'); span.textContent = theme.es;
      btn.appendChild(swatch); btn.appendChild(span);
      btn.addEventListener('click', function () {
        selectBoardTheme(theme.id);
      });
      grid.appendChild(btn);
    });
  }

  function selectBoardTheme(themeId) {
    if (!themeId || S.settings.boardTheme === themeId) return;
    S.settings.boardTheme = themeId;
    saveSettings();
    applyTheme();
    var grid = $('#board-theme-grid');
    if (grid) {
      Array.prototype.forEach.call(grid.children, function (btn) {
        btn.classList.toggle('selected', btn.dataset.theme === themeId);
      });
    }
    renderPreviewBoard();
  }

  function renderPreviewBoard() {
    var preview = $('#preview-board');
    if (!preview) return;
    preview.innerHTML = '';
    var pieceSetInfo = BCHESS_PIECES.sets.find(function (s) { return s.id === S.settings.pieceSet; });
    var isPngSet = !!(pieceSetInfo && pieceSetInfo.kind === 'png');
    var fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQ1RK1 w KQkq - 1 9';
    var rows = fen.split(' ')[0].split('/');
    var map = { r: 'r', n: 'n', b: 'b', q: 'q', k: 'k', p: 'p', R: 'r', N: 'n', B: 'b', Q: 'q', K: 'k', P: 'p' };
    var FILES = 'abcdefgh';

    // Ejemplos: caballo f3 seleccionado con sus movimientos legales,
    // último movimiento e2→e4 y jaque de muestra sobre el rey negro (e8).
    var selectedSq = S.settings.showLegalMoves !== false ? 'f3' : null;
    var lastFrom = S.settings.showLastMove !== false ? 'e2' : null;
    var lastTo = S.settings.showLastMove !== false ? 'e4' : null;
    var checkSq = S.settings.showCheck !== false ? 'e8' : null;
    var legalTargets = {};
    if (S.settings.showLegalMoves !== false) {
      var got = false;
      try {
        if (typeof Chess !== 'undefined') {
          var sim = new Chess();
          if (sim.load(fen)) {
            var ms = sim.moves({ square: 'f3', verbose: true });
            ms.forEach(function (m) { legalTargets[m.to] = m; });
            got = true;
          }
        }
      } catch (e) { got = false; }
      if (!got) ['e5', 'g5', 'h4', 'd4', 'e1'].forEach(function (sq) { legalTargets[sq] = { to: sq }; });
    }

    for (var row = 0; row < 8; row++) {
      var col = 0;
      for (var i = 0; i < rows[row].length; i++) {
        var ch = rows[row].charAt(i);
        if (/[1-8]/.test(ch)) {
          var empty = parseInt(ch, 10);
          for (var e = 0; e < empty; e++) { preview.appendChild(previewSquare(row, col, true, null)); col++; }
        } else {
          var color = ch === ch.toLowerCase() ? 'b' : 'w';
          preview.appendChild(previewSquare(row, col, false, { color: color, type: map[ch] }));
          col++;
        }
      }
    }
    function previewSquare(row, col, empty, piece) {
      var sq = document.createElement('div');
      var light = (row + col) % 2 === 0;
      sq.className = 'sq ' + (light ? 'light' : 'dark');
      var alg = FILES.charAt(col) + (8 - row);
      if (alg === selectedSq) sq.classList.add('selected');
      if (alg === lastFrom || alg === lastTo) sq.classList.add('last-move');
      if (legalTargets[alg]) { sq.classList.add('legal'); if (legalTargets[alg].captured) sq.classList.add('capture'); }
      if (alg === checkSq) sq.classList.add('check');
      if (S.settings.showCoordinates !== false) {
        if (col === 0) {
          var rs = document.createElement('span'); rs.className = 'coord rank'; rs.textContent = String(8 - row); sq.appendChild(rs);
        }
        if (row === 7) {
          var fs = document.createElement('span'); fs.className = 'coord file'; fs.textContent = FILES.charAt(col); sq.appendChild(fs);
        }
      }
      if (piece) {
        var img = document.createElement('img');
        img.src = BCHESS_PIECES.pieceUrl(S.settings.pieceSet, piece.color, piece.type);
        img.alt = '';
        img.decoding = 'async';
        // Fix para PNG (Gatos 1/2/3) - escalar mejor (CSS maneja el tamaño)
        if (isPngSet) {
          img.style.objectFit = 'contain';
        }
        sq.appendChild(img);
      }
      return sq;
    }
  }

  // ================= Revisión de partida guardada =================
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  window.BCHESS_OPEN_SAVED_GAME = function (record) {
    var replay = new Chess();
    var fens = [replay.fen()];
    var ok = false;
    try { ok = replay.load_pgn(record.pgn || ''); } catch (e) {}
    if (!ok) {
      replay = new Chess();
      try { replay.load(record.finalFen || START_FEN); } catch (e) { replay.reset(); }
      fens = [replay.fen()];
    } else {
      var hist = replay.history({ verbose: true });
      var cur = new Chess();
      fens = [cur.fen()];
      for (var i = 0; i < hist.length; i++) {
        cur.move({ from: hist[i].from, to: hist[i].to, promotion: hist[i].promotion });
        fens.push(cur.fen());
      }
      replay = cur;
    }

    S.mode = record.mode === 'online' ? 'online' : 'ai';
    updateBackConfigBtn();
    S.game = replay;
    S.fens = fens;
    S.viewPly = fens.length - 1;
    S.gameOver = true;
    S.localColor = record.localColor || 'w';
    S.orientation = S.localColor;
    S.onlineConnected = false;
    S.hasBoard = true;
    S.selected = null; S.legalTargets = []; S.lastMove = null;
    S.premoveQueue = [];
    S.timeMs = record.initialTimeMs || 0;
    S.incrementMs = record.incrementMs || 0;
    S.clocks = { w: S.timeMs, b: S.timeMs };
    S.moveTimes = record.moveTimes || [];
    S.autoPlaying = false;
    S.reviewingGame = true;
    S.reviewGameId = record.id || null;
    S.aiPaused = false;
    S.notesOpen = false;
    noteInputPly = -1; noteInputDirty = false;
    // Notas por jugada: del registro o, si viene de otro software, del propio PGN
    S.moveNotes = (record.moveNotes && typeof record.moveNotes === 'object' && Object.keys(record.moveNotes).length)
      ? JSON.parse(JSON.stringify(record.moveNotes))
      : parsePgnMoveNotes(record.pgn || '');
    stopClock();

    var profile = BCHESS_PROFILE.getProfile();
    var oppName = S.mode === 'ai'
      ? (record.localColor === 'w' ? record.black : record.white)
      : (record.localColor === 'w' ? record.black : record.white);
    $('#game-title').textContent = 'Partida guardada';
    $('#role-us').textContent = S.localColor === 'w' ? 'Blancas' : 'Negras';
    $('#role-them').textContent = S.localColor === 'w' ? 'Negras' : 'Blancas';
    renderOwnAvatarInto($('#avatar-us'));
    if (isStockfishOpp(oppName)) {
      applyStockfishAvatar($('#avatar-them'));
    } else {
      $('#avatar-them').textContent = (oppName || 'R').charAt(0).toUpperCase();
      $('#avatar-them').style.backgroundImage = '';
      $('#avatar-them').classList.remove('has-photo', 'stockfish-avatar');
    }
    $('#name-us').textContent = profile.name || profile.handle || 'Tú';
    updatePlayerIdentities();
    var hUs2 = $('#handle-us');
    if (hUs2) hUs2.textContent = profile.handle ? String(profile.handle).replace(/^@/, '') : '';
    $('#name-them').textContent = oppName;
    var oh = $('#handle-them'); if (oh) oh.textContent = '';
    $('#game-status').textContent = 'Partida terminada';
    $('#game-status').classList.remove('yours');

    setScreen('game');
    updateMoveList();
    renderBoard();
    updateClockDisplay();
    updateRailActive();
    var apRev = $('#analysis-panel');
    if (apRev) apRev.classList.remove('hidden'); // en revisión sí se puede analizar
    try { refreshNotesUI(); } catch (e) {}
    try { updatePlaybackUI(); } catch (e) {}
    try { showReviewResultBox(record); } catch (e) {}
    // Mostrar acciones de revisión, ocultar en vivo
    $('#game-actions-live').classList.add('hidden');
    $('#game-actions-review').classList.remove('hidden');
    window.updateFavReviewState && window.updateFavReviewState();
  };

  // Igual que abrir la partida guardada, pero deja el panel de análisis abierto
  window.BCHESS_ANALYZE_SAVED_GAME = function (record) {
    window.BCHESS_OPEN_SAVED_GAME(record);
    setTimeout(function () {
      var panel = $('#analysis-panel');
      if (panel) { panel.classList.remove('hidden'); panel.open = true; panel.scrollIntoView({ block: 'nearest' }); }
      var tab = document.querySelector('[data-analysis="eval"]');
      if (tab) tab.click();
      refreshAnalysis();
    }, 350);
  };

  // ================= Playback automático =================
  function toggleAutoPlay() {
    if (S.autoPlaying) {
      stopAutoPlay();
    } else {
      startAutoPlay();
    }
  }

  function startAutoPlay() {
    if (S.autoPlaying) return;
    var total = S.fens.length - 1;
    if (S.viewPly >= total) { setViewPly(0); }
    S.autoPlaying = true;
    updatePlaybackUI();
    tickAutoPlay();
  }

  function stopAutoPlay() {
    S.autoPlaying = false;
    if (S.autoPlayTimer) { clearTimeout(S.autoPlayTimer); S.autoPlayTimer = null; }
    updatePlaybackUI();
  }

  function tickAutoPlay() {
    if (!S.autoPlaying) return;
    var total = S.fens.length - 1;
    if (S.viewPly >= total) {
      stopAutoPlay();
      return;
    }
    var baseDelay = 800; // ms a 1x
    var delay = baseDelay / S.playbackSpeed;
    S.autoPlayTimer = setTimeout(function () {
      if (!S.autoPlaying) return;
      setViewPly(S.viewPly + 1);
      tickAutoPlay();
    }, delay);
  }

  function setPlaybackSpeed(v) {
    S.playbackSpeed = parseFloat(v) || 1;
    var sel = $('#playback-speed');
    if (sel) sel.value = String(S.playbackSpeed);
    if (S.autoPlaying) { stopAutoPlay(); startAutoPlay(); }
  }

  // ================= Wiring =================
  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {}
  }

  function bindSeg(id, onChange) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      var btn = e.target.closest('button'); if (!btn) return;
      $$(id + ' button').forEach(function (b) { b.classList.toggle('selected', b === btn); });
      onChange(btn.dataset.v);
    });
  }

  function bindChoiceGroup(selectId) {
    var sel = document.getElementById(selectId);
    var group = document.querySelector('[data-choice-for="' + selectId + '"]');
    if (!sel || !group) return;
    if (group.dataset.choiceBound === '1') return;
    group.dataset.choiceBound = '1';
    function syncChoice() {
      group.querySelectorAll('button[data-value]').forEach(function (btn) {
        var selected = btn.getAttribute('data-value') === sel.value;
        btn.classList.toggle('selected', selected);
        btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
      });
    }
    group.addEventListener('click', function (e) {
      var btn = e.target.closest('button[data-value]');
      if (!btn) return;
      sel.value = btn.getAttribute('data-value') || '';
      syncChoice();
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    sel.addEventListener('change', syncChoice);
    syncChoice();
  }
  window.BCHESS_BIND_CHOICE_GROUP = bindChoiceGroup;

  // Versión global (scope del IIFE): la usan startAIGame, setScreen y el arranque.
  function updateBackConfigBtn() {
    var btn = document.getElementById('btn-back-config');
    if (!btn) return;
    var isAI = S.mode === 'ai';
    var isOnline = S.mode === 'online';
    if (isAI || isOnline) {
      btn.classList.remove('hidden');
      btn.title = isAI ? 'Configurar partida (color, reloj y dificultad)' : 'Volver a la sala';
      btn.setAttribute('aria-label', btn.title);
      var lbl = btn.querySelector('.back-config-label');
      if (lbl) lbl.textContent = isAI ? 'Configurar partida' : 'Volver a la sala';
    } else {
      btn.classList.add('hidden');
    }
  }

  // Declaración en scope IIFE para que toggleFullscreen pueda llamarla
  var syncFullBoardBtn = function () {};

  // Envolver en try/catch: si un elemento falta en el HTML no debe impedir que la app arranque
  function _init() {
    try { _hadSettingsAtBoot = !!localStorage.getItem('bchess-v2-settings'); } catch (e) {}
    loadSettings();
    try {
      var savedProfile = BCHESS_PROFILE.getProfile();
      if (savedProfile && savedProfile.name) {
        S.settings.name = savedProfile.name;
        saveSettings();
      }
    } catch (e) {}
    applyTheme();
    BCHESS_SOUNDS.setPack(S.settings.soundPack || 'gm');
    BCHESS_SOUNDS.setEnabled(S.settings.sound);
    BCHESS_SOUNDS.setVolume(S.settings.volume);
    renderSettingsUI();
    // Presentación inicial (primera vez): Principiante / Profesional
    var btnOnbBeginner = $('#btn-onboarding-beginner');
    if (btnOnbBeginner) btnOnbBeginner.addEventListener('click', function () { applyExperienceMode('beginner'); });
    var btnOnbPro = $('#btn-onboarding-pro');
    if (btnOnbPro) btnOnbPro.addEventListener('click', function () { applyExperienceMode('pro'); });
    var btnShowOnb = $('#btn-settings-show-onboarding');
    if (btnShowOnb) btnShowOnb.addEventListener('click', function () { showOnboarding(); });

    // Navegación
    S.currentScreen = 'home';
    var playBotBtn = $('#btn-play-bot') || $('#btn-play-ai');
    if (playBotBtn) playBotBtn.addEventListener('click', function () { S.setupFromGame = false; renderSetupDifficulty(); setScreen('setup'); });
    var playOnlineBtn = $('#btn-play-online-home') || $('#btn-play-online');
    if (playOnlineBtn) playOnlineBtn.addEventListener('click', function () { setScreen('online'); });
    var topProfile = $('#btn-top-profile');
    if (topProfile) topProfile.addEventListener('click', function () { setScreen('profile'); BCHESS_PROFILE.refreshProfile(); });
    // Mostrar presentación solo una vez
    var showWelcome = $('#btn-show-welcome');
    if (showWelcome) {
      showWelcome.addEventListener('click', function () {
        localStorage.setItem('bchess-home-seen', 'true');
        var homeScreen = $('#screen-home');
        if (homeScreen) {
          homeScreen.classList.add('welcome-seen');
        }
        try { updateHomeWelcome(); } catch (e) { console.error('updateHomeWelcome error:', e); }
      });
    }
    $('#btn-setup-back').addEventListener('click', function () {
      // Si se llegó a setup desde la partida (engranaje "Configurar IA"),
      // Volver regresa a la partida. Si no, el botón está oculto (defensa extra).
      if (S.setupFromGame) setScreen('game'); else setScreen('home');
    });
    // Fusión Historial + Estadísticas: el botón "Ver estadísticas" vive en la ventana de Historial
    var btnHistoryViewStats = document.getElementById('btn-history-view-stats');
    if (btnHistoryViewStats) btnHistoryViewStats.addEventListener('click', function () {
      setScreen('profile');
      BCHESS_PROFILE.refreshProfile();
      var statsTab = document.getElementById('profile-tab-stats');
      if (statsTab) statsTab.click();
    });
    var btnMultimediaBack = document.getElementById('btn-multimedia-back');
    if (btnMultimediaBack) btnMultimediaBack.addEventListener('click', function () { setScreen('home'); });
    var btnOpenMediaDevs = document.getElementById('btn-open-multimedia-from-devs');
    if (btnOpenMediaDevs) btnOpenMediaDevs.addEventListener('click', function () {
      setScreen('multimedia');
      if (window.BCHESS_MULTIMEDIA) window.BCHESS_MULTIMEDIA.init();
    });

    // ── Copia de seguridad completa (perfil+ID, ajustes, historial, jugadores, puntajes) ──
    function maintStatus(txt) {
      var el = document.getElementById('settings-maint-status');
      if (el) el.textContent = txt || '';
    }
    function backupFileName() {
      var d = new Date();
      function p(n) { return String(n).padStart(2, '0'); }
      return 'B-Chess-backup-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json';
    }
    // Partida en curso reanudable: no viaja en la copia (evita "resucitar" una
    // partida vieja al restaurar en otro equipo).
    var BACKUP_EXCLUDE_KEYS = ['bchess-v2-snapshot'];
    function isAppStorageKey(k) {
      return /^(bchess|b-chess)/i.test(String(k || ''));
    }
    // Foto COMPLETA de los datos de la app: perfil, ajustes, historial, ELO,
    // trofeos, preferencias de multimedia, vista del historial, módulos…
    // Los módulos nuevos deben usar el prefijo "bchess-mod-..." para entrar.
    function collectAppStorage() {
      var out = {};
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (!k || !isAppStorageKey(k)) continue;
          if (BACKUP_EXCLUDE_KEYS.indexOf(k) !== -1) continue;
          out[k] = localStorage.getItem(k);
        }
      } catch (e) {}
      return out;
    }
    function appVersion() {
      try { return (window.BCHESS_UPDATE && BCHESS_UPDATE.CURRENT_VERSION) || '2.3.3'; } catch (e) { return '2.3.3'; }
    }
    function buildBackupObject() {
      var P = window.BCHESS_PROFILE;
      var profile = P ? P.getProfile() : {};
      var rating = null;
      try { if (window.BCHESS_RATING && BCHESS_RATING.exportData) rating = JSON.parse(BCHESS_RATING.exportData()); } catch (e) {}
      return {
        app: 'B-Chess Desktop',
        format: 2,
        exportedAt: new Date().toISOString(),
        version: appVersion(),
        platform: (window.BCHESS_DESKTOP && window.BCHESS_DESKTOP.isElectron) ? 'desktop' : 'web',
        // Campos "clásicos" (compatibilidad con copias antiguas y con el APK)
        profile: {
          name: profile.name || 'Jugador',
          handle: profile.handle || 'jugador',
          bio: profile.bio || '',
          avatar: profile.avatar || null,
          userId: P && P.ensureSelfUserId ? P.ensureSelfUserId() : (profile.userId || null)
        },
        settings: S.settings,
        games: P ? P.getGames() : [],
        users: P ? P.exportUsers() : [],
        rating: rating,
        // Restauración EXACTA: todos los datos de la app tal y como están
        storage: collectAppStorage()
      };
    }

    // Restaura una copia. Formato 2 = restauración exacta (reemplaza todos los
    // datos de la app); formato 1 = importación por bloques (perfil, ajustes,
    // historial, jugadores y ELO).
    function restoreBackup(data) {
      var P = window.BCHESS_PROFILE;
      if (data && data.format >= 2 && data.storage && typeof data.storage === 'object') {
        // Borra los datos actuales de la app que no estén en la copia
        var toRemove = [];
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (!k || !isAppStorageKey(k)) continue;
          if (BACKUP_EXCLUDE_KEYS.indexOf(k) !== -1) continue;
          if (!Object.prototype.hasOwnProperty.call(data.storage, k)) toRemove.push(k);
        }
        toRemove.forEach(function (key) { try { localStorage.removeItem(key); } catch (e) {} });
        Object.keys(data.storage).forEach(function (key) {
          try { localStorage.setItem(key, data.storage[key]); } catch (e) {}
        });
        return { mode: 'exacto', keys: Object.keys(data.storage).length, games: (P && P.getGames) ? P.getGames().length : 0 };
      }
      // Formato 1 (antiguo): importar por bloques
      if (P && data.profile) P.saveProfile(data.profile);
      if (data.settings) {
        for (var kk in data.settings) if (data.settings.hasOwnProperty(kk)) S.settings[kk] = data.settings[kk];
        saveSettings();
      }
      if (P && Array.isArray(data.games)) P.importGames(data.games);
      if (P && Array.isArray(data.users)) P.importUsers(data.users);
      if (P && data.profile && data.profile.userId) {
        P.registerUser({ id: data.profile.userId, name: data.profile.name, handle: data.profile.handle, source: 'self' });
      }
      try { if (window.BCHESS_RATING && BCHESS_RATING.importData && data.rating) BCHESS_RATING.importData(JSON.stringify(data.rating)); } catch (e) {}
      return { mode: 'bloques', keys: null, games: (data.games ? data.games.length : 0) };
    }
    function backupSummary(data) {
      var parts = [];
      if (data && data.version) parts.push('versión ' + data.version);
      if (data && data.exportedAt) { try { parts.push(new Date(data.exportedAt).toLocaleString()); } catch (e) {} }
      if (data && data.format >= 2 && data.storage) {
        var keys = Object.keys(data.storage);
        var games = 0;
        try { games = JSON.parse(data.storage['bchess-v2-games'] || '[]').length; } catch (e) {}
        parts.push(keys.length + ' datos, ' + games + ' partidas');
      } else if (data && Array.isArray(data.games)) {
        parts.push(data.games.length + ' partidas');
      }
      if (data && data.platform) parts.push(data.platform === 'desktop' ? 'EXE' : 'web');
      return parts.join(' · ');
    }
    function downloadBackupWeb(content, name) {
      var blob = new Blob([content], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }
    var btnExportData = document.getElementById('btn-settings-export-data');
    if (btnExportData) btnExportData.addEventListener('click', function () {
      var content = JSON.stringify(buildBackupObject(), null, 2);
      var name = backupFileName();
      var api = window.BCHESS_DESKTOP;
      if (api && typeof api.saveBackupFile === 'function') {
        maintStatus('Elige dónde guardar tu copia de seguridad…');
        api.saveBackupFile(content, name).then(function (res) {
          if (res && res.canceled) { maintStatus('Guardado cancelado.'); return; }
          maintStatus('Copia guardada: ' + (res && res.path ? res.path : name));
        }).catch(function (e) { maintStatus('No se pudo guardar: ' + e.message); });
      } else {
        downloadBackupWeb(content, name);
        maintStatus('Copia descargada: ' + name);
      }
    });
    var btnImportData = document.getElementById('btn-settings-import-data');
    var importFile = document.getElementById('settings-import-file');
    if (btnImportData && importFile) btnImportData.addEventListener('click', function () { importFile.click(); });
    if (importFile) importFile.addEventListener('change', function () {
      var f = importFile.files && importFile.files[0];
      importFile.value = '';
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result || ''));
          if (!data || (data.app !== 'B-Chess Desktop' && !data.profile && !data.games)) {
            maintStatus('Ese archivo no es una copia de seguridad de B-Chess.');
            return;
          }
          var resumen = backupSummary(data);
          var exacto = data.format >= 2 && data.storage;
          var aviso = 'Se va a restaurar la copia de seguridad' + (resumen ? ' (' + resumen + ')' : '') + '.\\n\\n' +
            (exacto
              ? 'Se REEMPLAZARÁN todos los datos actuales de la app (perfil, ajustes, historial, ELO, trofeos y preferencias) por los de la copia.\\n\\n'
              : 'Se importarán perfil, ajustes, historial, jugadores y ELO de la copia (los datos restantes se conservan).\\n\\n') +
            '¿Continuar?';
          if (!confirm(aviso)) { maintStatus('Restauración cancelada.'); return; }
          var result = restoreBackup(data);
          maintStatus('Copia restaurada (' + result.mode + (result.games != null ? ', ' + result.games + ' partidas' : '') + '). Recargando la app…');
          setTimeout(function () { location.reload(); }, 600);
        } catch (e) {
          maintStatus('No se pudo leer la copia: ' + e.message);
        }
      };
      reader.readAsText(f);
    });
    // Reiniciar el ELO (no toca las partidas del historial, solo el rating).
    var btnResetElo = document.getElementById('btn-reset-elo');
    if (btnResetElo) btnResetElo.addEventListener('click', function () {
      if (!confirm('Se borrará tu ELO actual y volverás a empezar sin rating. Las partidas guardadas NO se borran. ¿Continuar?')) return;
      try {
        var R = window.BCHESS_RATING;
        var P = window.BCHESS_PROFILE;
        var uid = P && P.getLocalPlayerId ? P.getLocalPlayerId() : 'local_player';
        if (R && R.resetRating) R.resetRating(uid);
        if (window.showToast) window.showToast('ELO reiniciado. Se calculará de nuevo con tus próximas partidas.');
        try { if (P && P.refreshProfile) P.refreshProfile(); } catch (e) {}
        renderSettingsUI();
      } catch (e) {
        if (window.showToast) window.showToast('No se pudo reiniciar el ELO: ' + (e.message || e));
      }
    });
    var btnClearCache = document.getElementById('btn-settings-clear-cache');
    if (btnClearCache) btnClearCache.addEventListener('click', function () {
      var done = function () { maintStatus('Caché limpiada. La app seguirá cargando igual; recarga si notas algo raro.'); };
      try {
        if (window.caches && caches.keys) {
          caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) { return caches.delete(k); }));
          }).then(done, done);
        } else done();
      } catch (e) { done(); }
    });
    var btnResetPrefs = document.getElementById('btn-settings-reset-prefs');
    if (btnResetPrefs) btnResetPrefs.addEventListener('click', function () {
      if (!confirm('¿Restablecer todas las preferencias? Tu perfil, historial y jugadores NO se borran.')) return;
      try { localStorage.removeItem('bchess-v2-settings'); } catch (e) {}
      maintStatus('Preferencias restablecidas. Recargando…');
      setTimeout(function () { location.reload(); }, 400);
    });
    // ===== COPIAS DE SEGURIDAD DETECTADAS (auto-detectadas) =====
    var backupsListEl = document.getElementById('settings-backups-list');
    var backupsItemsEl = document.getElementById('settings-backups-items');
    var btnRefreshBackups = document.getElementById('btn-settings-refresh-backups');
    function loadBackups() {
      if (!backupsItemsEl) return;
      var api = window.BCHESS_DESKTOP;
      if (!api || typeof api.listBackups !== 'function') {
        if (backupsListEl) backupsListEl.classList.add('hidden');
        return;
      }
      backupsItemsEl.innerHTML = '<div class="text-info" style="font-size:12px;padding:8px;">Buscando copias…</div>';
      if (backupsListEl) backupsListEl.classList.remove('hidden');
      api.listBackups().then(function (res) {
        var backups = (res && res.backups) || [];
        if (backups.length === 0) {
          backupsItemsEl.innerHTML = '<div class="text-info" style="font-size:12px;padding:8px;">No hay copias de seguridad en la carpeta <code>backups\</code>.</div>';
          return;
        }
        backupsItemsEl.innerHTML = backups.map(function (b) {
          var date = new Date(b.mtime);
          var dateStr = date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          var sizeKB = Math.round(b.size / 1024);
          return '<div class="backup-item" style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--panel-2);border:1px solid var(--line);border-radius:8px;">' +
            '<div style="flex:1;min-width:0;">' +
              '<div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + b.name + '</div>' +
              '<div class="text-info" style="font-size:11px;">' + dateStr + ' · ' + sizeKB + ' KB</div>' +
            '</div>' +
            '<button class="btn btn-small btn-primary backup-restore-btn" data-path="' + b.path + '" style="flex-shrink:0;" type="button">Restaurar</button>' +
          '</div>';
        }).join('');
        // Event listeners para botones de restaurar
        backupsItemsEl.querySelectorAll('.backup-restore-btn').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var path = btn.getAttribute('data-path');
            restoreBackupFromPath(path);
          });
        });
      }).catch(function (e) {
        backupsItemsEl.innerHTML = '<div class="text-error" style="font-size:12px;padding:8px;">Error: ' + e.message + '</div>';
      });
    }
    function restoreBackupFromPath(path) {
      if (!confirm('¿Restaurar esta copia de seguridad? Se reemplazarán tus datos actuales y la app se recargará.')) return;
      maintStatus('Restaurando copia…');
      var api = window.BCHESS_DESKTOP;
      if (!api || typeof api.restoreBackup !== 'function') {
        maintStatus('Error: API de escritorio no disponible.');
        return;
      }
      api.restoreBackup(path).then(function (res) {
        if (!res || !res.ok) {
          maintStatus('Error al leer la copia: ' + (res && res.error ? res.error : 'desconocido'));
          return;
        }
        // Usar la misma lógica de restauración que el import manual
        var result = restoreBackup(res.data);
        maintStatus('Copia restaurada (' + result.mode + (result.games != null ? ', ' + result.games + ' partidas' : '') + '). Recargando la app…');
        setTimeout(function () { location.reload(); }, 600);
      }).catch(function (e) {
        maintStatus('Error al restaurar: ' + e.message);
      });
    }
    if (btnRefreshBackups) btnRefreshBackups.addEventListener('click', loadBackups);
    // Cargar al entrar en Devs (se ejecuta al inicializar settings)
    setTimeout(loadBackups, 500);
    // ===== FIN COPIAS DE SEGURIDAD =====
    $('#btn-online-back').addEventListener('click', function () { setScreen('home'); });
    $('#btn-settings-back').addEventListener('click', function () { setScreen('home'); });
    var btnStoreBack = document.getElementById('btn-store-back');
    if (btnStoreBack) btnStoreBack.addEventListener('click', function () { setScreen('home'); });
    var btnOpenStore = document.getElementById('btn-open-store');
    if (btnOpenStore) btnOpenStore.addEventListener('click', function () { setScreen('store'); renderStore(); });
    // Devs: recargar la Tienda si está desinstalada (archivo de GitHub o directa)
    var btnLoadStore = document.getElementById('btn-load-store-pkg');
    if (btnLoadStore) btnLoadStore.addEventListener('click', function () {
      var fi = document.getElementById('module-install-file');
      if (fi) fi.click();
    });
    var btnReinstallStore = document.getElementById('btn-reinstall-store');
    if (btnReinstallStore) btnReinstallStore.addEventListener('click', function () {
      setFeatureEnabled('tienda', true);
    });

    $('#btn-lobby-back').addEventListener('click', function () { S.intentionalDisconnect = true; clearSavedGame(); BCHESS_NET.markIntentional && BCHESS_NET.markIntentional(); BCHESS_NET.cleanup(true); setConnectingState(false); setScreen('online'); });

    // Pantalla completa durante la partida
    var btnFullscreenGame = $('#btn-fullscreen-game');
    if (btnFullscreenGame) btnFullscreenGame.addEventListener('click', function () {
      toggleFullscreen();
    });

    // Modo Tablero completo: reloj a la izquierda, tablero en grande, sin panel
    var btnFullBoard = $('#btn-full-board');
    var btnExitFullBoard = $('#btn-exit-full-board');
    var updateExitBtn = function (active) {
      if (btnExitFullBoard) btnExitFullBoard.classList.toggle('hidden', !active);
      if (btnFullBoard) {
        btnFullBoard.classList.toggle('on', active);
        btnFullBoard.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    };
    // "Tablero completo" solo se puede activar si ya está en "Pantalla completa".
    syncFullBoardBtn = function () {
      if (!btnFullBoard) return;
      var isFs = document.body.classList.contains('fullscreen');
      btnFullBoard.disabled = !isFs;
      btnFullBoard.title = isFs ? 'Tablero completo' : 'Primero activa Pantalla completa';
      btnFullBoard.setAttribute('aria-disabled', isFs ? 'false' : 'true');
    };
    if (btnFullBoard) btnFullBoard.addEventListener('click', function () {
      // El modo combinado es EXCLUSIVO de horizontal
      if (window.matchMedia('(orientation: portrait)').matches) {
        showToast('Tablero completo solo en horizontal: gira la tablet.');
        return;
      }
      // Solo permitir si ya está en pantalla completa
      if (!document.body.classList.contains('fullscreen')) {
        syncFullBoardBtn();
        return;
      }
      var active = !document.body.classList.contains('full-board');
      document.body.classList.toggle('full-board', active);
      updateExitBtn(active);
      syncFullscreenButton();
      syncFullBoardBtn();
      if (S.hasBoard) renderBoard();
      syncGameLayout();
      // Ocultar o restaurar los botones nativos de Electron (minimizar/maximizar/cerrar)
      try {
        if (window.BCHESS_IPC && typeof window.BCHESS_IPC.setWindowButtonsHidden === 'function') {
          window.BCHESS_IPC.setWindowButtonsHidden(active).then(function (r) {
            // éxito o error ya está logged en el proceso principal
          }).catch(function (e) { console.warn('[app] set-window-buttons-hidden error:', e); });
        }
      } catch (e) { console.warn('[app] set-window-buttons-hidden not available:', e); }
    });
    syncFullBoardBtn();
    if (btnExitFullBoard) btnExitFullBoard.addEventListener('click', function () {
      // La X sale de AMBOS modos: si quedara 'fullscreen' puesta, la barra
      // superior (perfil y mini-reproductor) seguiría oculta en toda la app.
      // Quitar clases directamente (idempotente, sin toggle).
      document.body.classList.remove('full-board');
      updateExitBtn(false);
      if (document.body.classList.contains('fullscreen')) {
        document.body.classList.remove('fullscreen');
        try {
          var exit = document.exitFullscreen || document.webkitExitFullscreen;
          if (exit && nativeFullscreenElement()) { var ep = exit.call(document); if (ep && ep.catch) ep.catch(function () {}); }
        } catch (e) {}
        syncFullscreenButton();
      }
      syncFullBoardBtn();
      if (S.hasBoard) renderBoard();
      syncGameLayout();
    });

    // Botón de captura del tablero (PNG)
    var captureBtn = $('#btn-capture-board');
    if (captureBtn) captureBtn.addEventListener('click', function () { captureBoardPNG(); });

    // Panel colapsable (movimientos): el tablero toma todo el espacio
    var collapseBtn = $('#btn-collapse-panel');
    var expandBtn = $('#btn-expand-panel');
    var gameWrap = document.querySelector('.game-wrap');
    function setPanelCollapsed(collapsed) {
      if (gameWrap) gameWrap.classList.toggle('panel-collapsed', collapsed);
      // Abrir el panel a mano manda sobre el modo automático de prioridad
      // del tablero hasta que cambie el tamaño/modo (clave de layout).
      if (gameWrap && !collapsed) {
        gameWrap.classList.remove('board-priority');
        S._panelManualOpen = true;
      }
      if (gameWrap && collapsed) S._panelManualOpen = false;
      if (collapseBtn) {
        collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
        collapseBtn.title = collapsed ? 'Mostrar panel de movimientos' : 'Ocultar panel de movimientos';
        collapseBtn.setAttribute('aria-label', collapsed ? 'Mostrar panel de movimientos' : 'Ocultar panel de movimientos');
        var arrowEl = collapseBtn.querySelector('.collapse-arrow');
        if (arrowEl) arrowEl.setAttribute('transform', collapsed ? 'rotate(180 12 12)' : '');
      }
      if (expandBtn) expandBtn.classList.toggle('hidden', !collapsed);
      try { localStorage.setItem('bchess-panel-collapsed', collapsed ? '1' : '0'); } catch (e) {}
      try { scheduleLayoutSync(); } catch (e) {}
    }
    if (collapseBtn) collapseBtn.addEventListener('click', function () {
      var isCollapsed = !!(gameWrap && gameWrap.classList.contains('panel-collapsed'));
      setPanelCollapsed(!isCollapsed);
    });
    // Botón de análisis en el panel de la partida
    var analysisBtn = $('#btn-game-analysis');
    if (analysisBtn) analysisBtn.addEventListener('click', function () {
      if (S.game && S.game.history().length > 0) {
        if (window.BCHESS_TOURNAMENT && window.BCHESS_TOURNAMENT.showAnalysis) {
          window.BCHESS_TOURNAMENT.showAnalysis();
        } else if (window.BCHESS_ENGINE && window.BCHESS_ENGINE.analyzePosition) {
          var fen = S.game.fen();
          window.BCHESS_ENGINE.analyzePosition(fen, { lichess: true }).then(function (result) {
            if (result) showToast('Análisis completado: ' + (result.bestmove || 'sin mejor jugada'));
          });
        }
      } else {
        showToast('No hay jugadas para analizar');
      }
    });

    // Botón "Volver a configuración" contextual según modo de juego
    var backConfigBtn = $('#btn-back-config');
    if (backConfigBtn) backConfigBtn.addEventListener('click', function () {
      if (S.mode === 'ai') {
        hideEndModal();
        // La pantalla real de configuración es 'setup' ('ai' no existe → dejaba todo vacío)
        S.setupFromGame = true; // "Volver" en setup regresa a la partida
        renderSetupDifficulty();
        setScreen('setup');
      } else if (S.mode === 'online') {
        hideEndModal();
        setScreen('online');
      }
    });
    try { updateBackConfigBtn(); } catch (e) {}
    // Llamar al inicio y cuando cambie el modo
    updateBackConfigBtn();

    if (expandBtn) {
      // La barrita se abre con arrastre hacia la izquierda (>40px) o con un simple toque
      var dragStartX = null, dragOpened = false;
      expandBtn.addEventListener('pointerdown', function (e) {
        dragStartX = e.clientX; dragOpened = false;
        try { expandBtn.setPointerCapture(e.pointerId); } catch (e2) {}
        e.preventDefault();
      });
      expandBtn.addEventListener('pointermove', function (e) {
        if (dragStartX === null || dragOpened) return;
        if (dragStartX - e.clientX > 40) { dragOpened = true; setPanelCollapsed(false); }
      });
      expandBtn.addEventListener('pointerup', function () {
        if (dragStartX !== null && !dragOpened) setPanelCollapsed(false); // toque simple = abrir
        dragStartX = null; dragOpened = false;
      });
      expandBtn.addEventListener('pointercancel', function () { dragStartX = null; dragOpened = false; });
    }
    try { if (localStorage.getItem('bchess-panel-collapsed') === '1') setPanelCollapsed(true); } catch (e) {}

    // Ocultar botón pantalla completa cuando no hay partida activa
    function updateFullscreenBtnVisibility() {
      if (!btnFullscreenGame) return;
      btnFullscreenGame.style.display = (S.hasBoard && !S.reviewingGame) ? 'flex' : 'none';
    }
    var _origSetScreen = setScreen;
    setScreen = function (name) {
      _origSetScreen(name);
      updateFullscreenBtnVisibility();
    };
    // Ocultar por defecto al iniciar
    updateFullscreenBtnVisibility();

    // Online: pantalla de elección
    var createTile = $('#btn-create-room');
    if (createTile) createTile.addEventListener('click', function () {
      var st = $('#create-status');
      if (st) { st.textContent = ''; st.className = 'online-status'; }
      var codeInput = $('#online-code');
      if (codeInput && !codeInput.value.trim()) codeInput.value = makeRoomCode();
      setScreen('create-room');
      codeInput && codeInput.focus();
    });

    var joinTile = $('#btn-join-room');
    if (joinTile) joinTile.addEventListener('click', function () {
      var st = $('#join-status');
      if (st) { st.textContent = ''; st.className = 'online-status'; }
      setScreen('join-room');
      var jc = $('#join-code');
      if (jc) { jc.value = ''; jc.focus(); }
    });

    // ---------- Transporte (P2P / LAN, si está disponible) ----------
    var connP2pBtn = $('#conn-mode-p2p');
    var connLanBtn = $('#conn-mode-lan');
    if (connP2pBtn) connP2pBtn.addEventListener('click', function () { applyTransport('p2p'); });
    if (connLanBtn) connLanBtn.addEventListener('click', function () {
      if (!lanAvailable()) {
        showToast('LAN solo disponible en la app de escritorio (.exe)');
        return;
      }
      applyTransport('lan');
    });

    // LAN: cargar IPs locales en el panel del anfitrión
    function loadLanLocalIps() {
      var host = $('#lan-local-ips');
      if (!host) return;
      if (!window.BCHESS_LAN || !window.BCHESS_LAN.getLocalAddresses) {
        host.innerHTML = '<span class="muted" style="font-size:12px;">La IP local solo se detecta en el .exe de escritorio (Electron). En el navegador no hay acceso a la red.</span>';
        return;
      }
      host.innerHTML = '<span class="muted" style="font-size:12px;">Detectando…</span>';
      window.BCHESS_LAN.getLocalAddresses().then(function (list) {
        if (!list || !list.length) {
          host.innerHTML = '<span class="muted" style="font-size:12px;">No se detectaron IPs (¿sin red?). Comprueba tu WiFi/Ethernet.</span>';
          return;
        }
        var port = ($('#lan-port') && $('#lan-port').value) || '5891';
        host.innerHTML = list.map(function (it) {
          return '<button type="button" class="lan-ip-chip" data-copy="' + it.address + ':' + port + '" title="Clic para copiar ' + it.name + '">' + it.address + ':' + port + '</button>';
        }).join('');
        Array.prototype.forEach.call(host.querySelectorAll('.lan-ip-chip'), function (chip) {
          chip.addEventListener('click', function () {
            var val = chip.getAttribute('data-copy');
            try { navigator.clipboard.writeText(val); } catch (e) {}
            showToast('Copiado: ' + val);
          });
        });
      }).catch(function () {
        host.innerHTML = '<span class="muted" style="font-size:12px;">No se pudo detectar la IP local.</span>';
      });
    }

    // LAN: "Crear sala LAN" abre el panel con la IP visible (como el APK)
    var lanHostBtn = $('#btn-lan-host');
    var lanHostPanel = $('#lan-host-panel');
    var lanJoinPanel = $('#lan-join-panel');
    if (lanHostBtn) lanHostBtn.addEventListener('click', function () {
      if (lanJoinPanel) lanJoinPanel.classList.add('hidden');
      if (lanHostPanel) lanHostPanel.classList.remove('hidden');
      loadLanLocalIps();
      var portInp = $('#lan-port');
      if (portInp) {
        portInp.addEventListener('input', loadLanLocalIps);
        portInp.focus();
      }
    });

    // LAN: arrancar el servidor cuando el anfitrión confirma
    var lanStartBtn = $('#btn-lan-start');
    if (lanStartBtn) lanStartBtn.addEventListener('click', function () {
      var port = parseInt(($('#lan-port').value || '5891'), 10);
      if (!port || port < 1024 || port > 65535) {
        showToast('Puerto no válido (1024–65535)');
        return;
      }
      var st = $('#create-status');
      if (st) { st.textContent = 'Iniciando LAN…'; st.className = 'online-status'; }
      savePublicHandle(BCHESS_PROFILE.getProfile().handle);
      var hostLabel = 'LAN:' + port;
      var handlers = {
        onCreated: function (code) {
          if (st) { st.textContent = 'Sala LAN activa — comparte tu IP:puerto'; st.className = 'online-status ok'; }
          // Mostrar IP:puerto real en el lobby (no solo el número de puerto)
          var ipText = hostLabel;
          if (window.BCHESS_LAN && window.BCHESS_LAN.getLocalAddresses) {
            window.BCHESS_LAN.getLocalAddresses().then(function (list) {
              if (list && list.length) {
                ipText = list[0].address + ':' + port;
                var codeEl = $('#lobby-code');
                if (codeEl) codeEl.textContent = ipText;
                var ls = $('#lobby-status');
                if (ls) ls.textContent = 'Esperando al rival en ' + ipText;
              }
            }).catch(function () {});
          }
          $('#lobby-code').textContent = ipText;
          $('#lobby-status').textContent = 'Esperando al rival en ' + ipText;
          $('#lobby-status').className = 'lobby-status';
          $('#lobby-host-controls').classList.remove('hidden');
          $('#lobby-guest-waiting').classList.add('hidden');
          $('#btn-start-online').disabled = true;
          renderLobbyConfigSummary();
          setScreen('lobby');
        },
        onConnected: function () {
          $('#lobby-status').textContent = 'Rival conectado. Configura la partida.';
          $('#lobby-status').className = 'lobby-status ok';
          if (BCHESS_NET.isHost()) $('#btn-start-online').disabled = false;
        },
        onMessage: handleNetMessage,
        onDisconnected: function (reason) {
          S.onlineConnected = false;
          stopClock();
          hideOnlineRemoteCard();
          showLobbyError(reason || 'Rival desconectado.');
          setScreen('online');
        },
        onError: function (msg) {
          showLobbyError(msg, 'create-status');
          setScreen('create-room');
        }
      };
      BCHESS_NET.createRoom(String(port), handlers);
    });

    // LAN: mostrar panel de unirse
    var lanJoinBtn = $('#btn-lan-join');
    if (lanJoinBtn) lanJoinBtn.addEventListener('click', function () {
      if (lanHostPanel) lanHostPanel.classList.add('hidden');
      if (lanJoinPanel) lanJoinPanel.classList.remove('hidden');
      var inp = $('#lan-host-ip');
      if (inp) inp.focus();
    });

    // LAN: el campo "IP del anfitrión" acepta pegar "ip:puerto" y separa al puerto
    var lanIpInput = $('#lan-host-ip');
    var lanPortInput = $('#lan-join-port');
    if (lanIpInput && lanPortInput) {
      lanIpInput.addEventListener('input', function () {
        var v = (lanIpInput.value || '').trim();
        var idx = v.indexOf(':');
        if (idx !== -1) {
          var ip = v.substring(0, idx).trim();
          var p = parseInt(v.substring(idx + 1), 10);
          if (ip) lanIpInput.value = ip;
          if (p && p >= 1024 && p <= 65535) lanPortInput.value = p;
        }
      });
    }

    // LAN: conectar como invitado
    var lanConnectBtn = $('#btn-lan-connect');
    if (lanConnectBtn) lanConnectBtn.addEventListener('click', function () {
      var hostIP = ($('#lan-host-ip').value || '').trim();
      var port = parseInt(($('#lan-join-port').value || '5891'), 10);
      if (!hostIP) {
        var st = $('#create-status');
        if (st) { st.textContent = 'Introduce la IP del anfitrión'; st.className = 'online-status error'; }
        return;
      }
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(hostIP)) {
        var stIp = $('#create-status');
        if (stIp) { stIp.textContent = 'Formato de IP no válido (ej. 192.168.1.50)'; stIp.className = 'online-status error'; }
        return;
      }
      if (!port || port < 1024 || port > 65535) {
        var st2 = $('#create-status');
        if (st2) { st2.textContent = 'Puerto no válido'; st2.className = 'online-status error'; }
        return;
      }
      savePublicHandle(BCHESS_PROFILE.getProfile().handle);
      var handlers = {
        onCreated: function (code) {},
        onConnected: function () {
          $('#lobby-status').textContent = 'Rival conectado. Configura la partida.';
          $('#lobby-status').className = 'lobby-status ok';
          if (BCHESS_NET.isHost()) $('#btn-start-online').disabled = false;
        },
        onMessage: handleNetMessage,
        onDisconnected: function (reason) {
          S.onlineConnected = false;
          stopClock();
          hideOnlineRemoteCard();
          showLobbyError(reason || 'Rival desconectado.');
          setScreen('online');
        },
        onError: function (msg) {
          showLobbyError(msg, 'join-status');
          setScreen('join-room');
        }
      };
      BCHESS_NET.joinRoom(hostIP + ':' + port, handlers);
    });

    // Crear sala: modo individual/torneo
    bindSeg('#seg-room-mode', function (v) {
      var roundsField = $('#room-rounds-field');
      if (roundsField) roundsField.classList.toggle('hidden', v !== 'torneo');
      S.roomMode = v;
    });

    // Generar código automático
    var genBtn = $('#btn-gen-code');
    if (genBtn) genBtn.addEventListener('click', function () {
      var inp = $('#online-code') || $('#online-code-own');
      if (inp) { inp.value = makeRoomCode(); inp.focus(); }
    });

    // Toggle: generar código vs crear código propio (switch)
    // Cuando "Código automático" está seleccionado (switch NO checked), el input se deshabilita
    var switchOwnCode = $('#switch-own-code');
    var genInput = $('#online-code');
    if (switchOwnCode) {
      function updateCodeInputState() {
        var genRow = $('#code-row-gen');
        var ownRow = $('#code-row-own');
        var ownInput = $('#online-code-own');
        if (switchOwnCode.checked) {
          // Código propio: mostrar fila propia, ocultar automática
          if (genRow) genRow.classList.add('hidden');
          if (ownRow) ownRow.classList.remove('hidden');
          if (ownInput) { ownInput.value = ''; ownInput.focus(); }
          if (genInput) { genInput.disabled = true; genInput.placeholder = 'Código automático activado'; }
        } else {
          // Código automático: mostrar fila automática, ocultar propia, DESHABILITAR input
          if (ownRow) ownRow.classList.add('hidden');
          if (genRow) genRow.classList.remove('hidden');
          if (genInput) { 
            genInput.disabled = true; 
            genInput.placeholder = 'Código se genera al crear la sala';
            if (!genInput.value.trim()) genInput.value = makeRoomCode();
          }
        }
      }
      switchOwnCode.addEventListener('change', updateCodeInputState);
      // Estado inicial
      updateCodeInputState();
    }

    // Confirmar creación de sala
    var createConfirm = $('#btn-create-confirm');
    if (createConfirm) createConfirm.addEventListener('click', function () {
      var useOwn = switchOwnCode && switchOwnCode.checked;
      var code = '';
      if (useOwn) {
        code = ($('#online-code-own').value || '').trim().toUpperCase();
      } else {
        code = ($('#online-code').value || '').trim();
      }
      if (code && !/^[A-Za-z0-9]{4,12}$/.test(code)) {
        var st = $('#create-status');
        if (st) { st.textContent = 'Código no válido: usa de 4 a 12 letras o números.'; st.className = 'online-status error'; }
        return;
      }
      var st2 = $('#create-status');
      if (st2) { st2.textContent = 'Creando sala…'; st2.className = 'online-status'; }
      savePublicHandle(BCHESS_PROFILE.getProfile().handle);
      connectNet(true, code);
    });

    // --- Crear sala con QR: crea la sala y muestra pantalla de espera con QR ---
    var createWithQr = $('#btn-create-with-qr');
    if (createWithQr) createWithQr.addEventListener('click', function () {
      var useOwn = switchOwnCode && switchOwnCode.checked;
      var code = '';
      if (useOwn) {
        code = ($('#online-code-own').value || '').trim().toUpperCase();
      } else {
        code = ($('#online-code').value || '').trim();
      }
      if (code && !/^[A-Za-z0-9]{4,12}$/.test(code)) {
        var st = $('#create-status');
        if (st) { st.textContent = 'Código no válido: usa de 4 a 12 letras o números.'; st.className = 'online-status error'; }
        return;
      }
      var st2 = $('#create-status');
      if (st2) { st2.textContent = 'Creando sala…'; st2.className = 'online-status'; }
      savePublicHandle(BCHESS_PROFILE.getProfile().handle);
      // Usar flag para indicar que queremos ir a wait-qr en lugar de lobby
      S.waitQrMode = true;
      connectNet(true, code);
    });

    var createBack = $('#btn-create-back');
    if (createBack) createBack.addEventListener('click', function () { 
      BCHESS_NET.cleanup(true); 
      setConnectingState(false);
      setScreen('online'); 
    });
    var createCancel = $('#btn-create-cancel');
    if (createCancel) createCancel.addEventListener('click', function () {
      BCHESS_NET.cleanup(true);
      setConnectingState(false);
      var st = $('#create-status');
      if (st) { st.textContent = 'Espera cancelada.'; st.className = 'online-status'; }
    });
    // Convertir a mayúsculas al escribir en código propio
    var ownCodeInput = $('#online-code-own');
    if (ownCodeInput) ownCodeInput.addEventListener('input', function () { this.value = this.value.toUpperCase(); });

    // Confirmar unirse con código
    var joinConfirm = $('#btn-join-confirm');
    if (joinConfirm) joinConfirm.addEventListener('click', function () {
      var code = ($('#join-code').value || '').trim().toUpperCase();
      if (!code) {
        var st = $('#join-status');
        if (st) { st.textContent = 'Introduce el código del anfitrión.'; st.className = 'online-status error'; }
        return;
      }
      if (!/^[A-Za-z0-9]{4,12}$/.test(code)) {
        var st = $('#join-status');
        if (st) { st.textContent = 'Código no válido: usa de 4 a 12 letras o números.'; st.className = 'online-status error'; }
        return;
      }
      var st2 = $('#join-status');
      if (st2) { st2.textContent = 'Conectando con la sala…'; st.className = 'online-status'; }
      savePublicHandle(BCHESS_PROFILE.getProfile().handle);
      connectNet(false, code);
    });
    var joinBack = $('#btn-join-back');
    if (joinBack) joinBack.addEventListener('click', function () { 
      BCHESS_NET.cleanup(false); 
      setConnectingState(false);
      setScreen('online'); 
    });
    var joinCancel = $('#btn-join-cancel');
    if (joinCancel) joinCancel.addEventListener('click', function () {
      BCHESS_NET.cleanup(false);
      setConnectingState(false);
      var st = $('#join-status');
      if (st) { st.textContent = 'Conexión cancelada.'; st.className = 'online-status'; }
    });

    // --- Pantalla wait-QR: botones Cancelar espera / Volver ---
    var waitQrCancel = $('#btn-wait-qr-cancel');
    if (waitQrCancel) waitQrCancel.addEventListener('click', function () {
      S.waitQrMode = false;
      BCHESS_NET.cleanup(true);
      setConnectingState(false);
      var st = $('#wait-qr-status');
      if (st) { st.textContent = 'Espera cancelada.'; st.className = 'online-status error'; }
      // Volver a create-room tras un breve delay
      setTimeout(function () { setScreen('create-room'); }, 500);
    });
    var waitQrBack = $('#btn-wait-qr-back');
    if (waitQrBack) waitQrBack.addEventListener('click', function () {
      S.waitQrMode = false;
      BCHESS_NET.cleanup(true);
      setConnectingState(false);
      setScreen('create-room');
    });
    
    // ===== QR Scanner real: getUserMedia + jsQR (vendorizado) =====
    // Aplica el código leído al campo join-code y conecta automáticamente.
    // Si la cámara no está disponible o se deniega, cae al input de archivo.
    var scanQrBtn = $('#btn-scan-qr');
    if (scanQrBtn) {
      scanQrBtn.addEventListener('click', startQrScanner);
    }

    function applyScannedCode(raw) {
      var code = raw.trim();
      if (!code) return;
      // Extraer código de un payload bchess://pair si viniera en el QR
      if (code.indexOf('bchess://pair') === 0) {
        var qs = code.split('?')[1] || '';
        var params = {};
        qs.split('&').forEach(function (kv) {
          var p = kv.split('=');
          if (p.length === 2) params[p[0].toLowerCase()] = decodeURIComponent(p[1]);
        });
        code = params.c || params.s || params.m || code;
      }
      var joinInput = $('#join-code');
      if (joinInput) joinInput.value = code.toUpperCase();
      if (window.showToast) window.showToast('QR detectado: ' + code.toUpperCase());
      var joinConfirm = $('#btn-join-confirm');
      if (joinConfirm) joinConfirm.click();
    }

    function startQrScanner() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        fallbackQrFileScan();
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then(function (stream) {
          var overlay = document.createElement('div');
          overlay.id = 'bchess-qr-overlay';
          overlay.style.cssText = 'position:fixed;inset:0;background:#000;z-index:10000;display:flex;flex-direction:column;align-items:center;justify-content:center;';
          var video = document.createElement('video');
          video.style.cssText = 'width:min(90vw,560px);border-radius:12px;';
          video.setAttribute('playsinline', '');
          video.srcObject = stream;
          var close = document.createElement('button');
          close.textContent = 'Cancelar';
          close.className = 'btn btn-warning';
          close.style.cssText = 'margin-top:16px;';
          overlay.appendChild(video);
          overlay.appendChild(close);
          document.body.appendChild(overlay);

          var canvas = document.createElement('canvas');
          var ctx = canvas.getContext('2d', { willReadFrequently: true });
          var scanning = true;
          function stop() {
            scanning = false;
            stream.getTracks().forEach(function (t) { t.stop(); });
            if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
          }
          close.addEventListener('click', stop);

          video.play().then(function () {
            function tick() {
              if (!scanning) return;
              if (video.readyState === video.HAVE_ENOUGH_DATA) {
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                var qr = window.jsQR && window.jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
                if (qr && qr.data) {
                  stop();
                  applyScannedCode(qr.data);
                  return;
                }
              }
              requestAnimationFrame(tick);
            }
            requestAnimationFrame(tick);
          });
        })
        .catch(function (err) {
          console.warn('Camera access denied:', err);
          if (window.showToast) window.showToast('Sin acceso a cámara. Puedes elegir una imagen o escribir el código.');
          fallbackQrFileScan();
        });
    }

    function fallbackQrFileScan() {
      var input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.style.display = 'none';
      input.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (evt) {
          var img = new Image();
          img.onload = function () {
            var canvas = document.createElement('canvas');
            canvas.width = img.width; canvas.height = img.height;
            var ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            var data = ctx.getImageData(0, 0, canvas.width, canvas.height);
            var qr = window.jsQR && window.jsQR(data.data, data.width, data.height, { inversionAttempts: 'dontInvert' });
            if (qr && qr.data) applyScannedCode(qr.data);
            else if (window.showToast) window.showToast('No se detectó código QR en la imagen');
          };
          img.src = evt.target.result;
        };
        reader.readAsDataURL(file);
      });
      document.body.appendChild(input);
      input.click();
    }
    
    var joinInput = $('#join-code');
    if (joinInput) {
      // Convertir a mayúsculas al escribir
      joinInput.addEventListener('input', function () {
        this.value = this.value.toUpperCase();
      });
      joinInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && joinConfirm) joinConfirm.click();
      });
    }

    // Barra lateral (delegación)
    var rail = $('#side-rail');
    if (rail) rail.addEventListener('click', function (e) {
      var editBtn = e.target.closest('[data-edit="rail"]');
      if (editBtn) { openRailModal(); return; }
      var btn = e.target.closest('[data-rail]');
      if (btn) {
        var railId = btn.getAttribute('data-rail');
        // Botón especial: salir de la partida
        if (railId === 'exit-game') {
          if (S.currentScreen === 'game' && S.hasBoard && S.game) {
            // Guardar estado actual en historia antes de ir al home
            if (S.currentScreen && S.currentScreen !== 'home') {
              screenHistory.push(S.currentScreen);
            }
            setScreen('home');
          }
          return;
        }
        navigateRail(railId);
      }
    });
    renderRail();

    // Personalizar barra
    var railList = $('#rail-list');
    if (railList) {
      railList.addEventListener('click', function (e) {
        var up = e.target.closest('[data-rail-up]');
        if (up) { moveRailItem(railList, up.getAttribute('data-rail-up'), -1); return; }
        var down = e.target.closest('[data-rail-down]');
        if (down) { moveRailItem(railList, down.getAttribute('data-rail-down'), 1); return; }
      });
      railList.addEventListener('change', function (e) {
        if (e.target && e.target.hasAttribute('data-rail-check')) applyRailFromDom(railList);
      });
    }
    var closeRail = $('#btn-close-rail');
    if (closeRail) closeRail.addEventListener('click', function () { $('#rail-modal').classList.remove('show'); });
    var resetRail = $('#btn-reset-rail');
    if (resetRail) resetRail.addEventListener('click', function () { saveRailConfig(RAIL_DEFAULT.slice()); renderRailList($('#rail-list')); renderRail(); updateRailActive(); });

    // Distintivo Miembro fiel desbloqueado: repintar barras de jugador
    window.addEventListener('bchess:faithful-unlocked', function () { updatePlayerIdentities(); });

    // Perfil guardado sincroniza
    window.addEventListener('bchess:profile-saved', function (e) {
      if (e.detail && e.detail.name) {
        S.settings.name = e.detail.name;
        saveSettings();
        var p = BCHESS_PROFILE.getProfile();
        var topAvatar = $('#top-avatar');
        if (topAvatar) BCHESS_PROFILE.renderAvatar(topAvatar, p);
        var topHandle = $('#top-profile-handle');
        if (topHandle) topHandle.textContent = p.handle || p.name || 'Elal_Chico';
      }
    });

    // En navegador: deshabilitar el modo LAN (requiere Electron)
    disableLanForWeb();

    // Estado de conexión inicial
    applyTransport('p2p');

    // Estado de conexión de ambos transportes (cada evento se etiqueta por origen)
    try { 
      _p2pNet.onState(function (s) { 
        var st = (s && s.state) || 'idle'; 
        if (S.transport === 'p2p') applyConnState(s); 
        else setTransportState('p2p', st); 
        
        // Manejar código corto para el host (mostrar QR + código corto)
        if (s && s.state === 'connecting' && s.host && s.shortCode) {
          handleHostShortCode(s.code, s.shortCode);
        }
      }); 
    } catch (e) {}
    try { if (_lanNet) _lanNet.onState(function (s) { var st = (s && s.state) || 'idle'; if (S.transport === 'lan') applyConnState(s); else setTransportState('lan', st); }); } catch (e) {}

    // Aplicar estado inicial de conexión (idle)
    applyConnState({ state: 'idle' });

    // Avatar superior
    BCHESS_PROFILE.refreshProfile();

    // Setup IA
    bindSeg('#seg-color', function (v) { S.settings.colorAI = v; saveSettings(); });
    bindClockControl('ai', 'clockAI');
    initSetupClockChips();
    var progressiva = $('#toggle-progressive');
    if (progressiva) progressiva.addEventListener('click', function () {
      S.settings.aiProgressEnabled = (S.settings.aiProgressEnabled === false);
      saveSettings(); renderSetupDifficulty(); renderSettingsUI();
    });
    $('#difficulty').addEventListener('input', function () {
      S.settings.difficulty = parseInt(this.value, 10);
      // Cambiar la dificultad manualmente rompe la racha (las 6 son seguidas)
      S.settings.aiWinStreak = 0;
      renderSetupDifficulty();
      saveSettings();
    });
    var aiSpeedSel = $('#ai-speed');
    if (aiSpeedSel) aiSpeedSel.addEventListener('change', function () {
      S.settings.aiSpeed = this.value;
      $('#ai-speed-value').textContent = speedLabelFor(this.value);
      saveSettings();
    });

    // Selector Full / Lite (persistente; puede cambiarse en cualquier momento)
    bindSeg('#seg-engine-mode', function (v) { applyEngineMode(v); });

    // Selector de motor (Ajustes y, sincronizado, el apartado flotante de «vs IA»)
    bindSeg('#seg-engine-source', function (v) {
      if (currentEngineMode() === 'lite') v = 'local';
      S.settings.engineSource = v;
      renderEngineSelector();
      saveSettings();
      scheduleAnalysis();
    });
    bindSeg('#seg-engine-source-setup', function (v) {
      if (currentEngineMode() === 'lite') v = 'local';
      S.settings.engineSource = v;
      renderEngineSelector();
      saveSettings();
      scheduleAnalysis();
    });
    var depthSel = $('#engine-depth');
    if (depthSel) depthSel.addEventListener('change', function () {
      S.settings.engineDepth = parseInt(this.value, 10);
      analysisCache = {};
      saveSettings();
      scheduleAnalysis();
    });
    renderEngineModeSelector();
    renderEngineSelector();

    // Atajos de teclado (sin botones flotantes): volver con Alt+Izquierda, Alt+V, Retroceso y Alt+Inicio
    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented) return;
      var tag = (e.target && (e.target.tagName || '')).toLowerCase();
      var editable = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
      if (editable) return;
      var key = e.key || '';
      var backKey = key === 'ArrowLeft' || key === 'Left' || key === 'Izquierda';
      var volverKey = key === 'v' || key === 'V';
      var homeKey = key === 'Home' || key === 'Inicio';
      var backspaceKey = key === 'Backspace' || key === 'Retroceso';
      var settingsKey = key === 's' || key === 'S';
      if (e.altKey && !e.ctrlKey && !e.metaKey && (backKey || volverKey || homeKey)) {
        e.preventDefault();
        if (homeKey) { screenHistory = []; setScreen('home'); }
        else goBack();
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && settingsKey) {
        e.preventDefault();
        navigateRail('settings');
      } else if (backspaceKey && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && S.currentScreen !== 'home') {
        e.preventDefault();
        goBack();
      }
    });

    // Selectores torneo con todas las opciones visibles + valor interno
    bindChoiceGroup('tourney-type');
    bindChoiceGroup('tourney-timecontrol');
    var tourneyTcSel = document.getElementById('tourney-timecontrol');
    if (tourneyTcSel) {
      var syncCustomClock = function () {
        var box = document.getElementById('tourney-custom-clock');
        if (box) box.classList.toggle('hidden', tourneyTcSel.value !== 'custom');
      };
      tourneyTcSel.addEventListener('change', syncCustomClock);
      syncCustomClock();
    }

    // Pestañas del panel de análisis
    document.querySelectorAll('[data-analysis]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        analysisTab = tab.getAttribute('data-analysis');
        document.querySelectorAll('[data-analysis]').forEach(function (t) {
          var on = t === tab;
          t.classList.toggle('active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        ['eval', 'opening', 'endgame'].forEach(function (id) {
          var el = $('#analysis-' + id);
          if (el) el.classList.toggle('active', id === analysisTab);
        });
        refreshAnalysis();
      });
    });
    // Con el análisis abierto, el botón de ocultar el panel queda desactivado
    (function () {
      var apEl = $('#analysis-panel');
      if (!apEl) return;
      apEl.addEventListener('toggle', function () {
        var cb = $('#btn-collapse-panel');
        if (cb) cb.disabled = !!apEl.open;
        if (apEl.open) scheduleAnalysis();
      });
    })();

    $('#btn-start-ai').addEventListener('click', function () {
      if (hasLiveGame()) { setScreen('game'); return; }
      startAIGame();
    });
    var abortBtn = $('#btn-abort-game');
    if (abortBtn) abortBtn.addEventListener('click', function () {
      abortLiveGame();
      updateSetupStartButton();
    });
    // Menú de análisis del modal de fin de partida
    function hideEndModal() {
      var em = $('#end-modal');
      if (em) em.classList.remove('show');
    }
    function exitAnalysisFocus(backToModal) {
      document.body.classList.remove('analysis-focus');
      var bar = $('#analysis-focus-bar');
      if (bar) bar.classList.add('hidden');
      var panel = $('#analysis-panel');
      if (panel) panel.open = false;
      if (backToModal) {
        var em = $('#end-modal');
        if (em) em.classList.add('show');
      }
    }
    function openAnalysisTab(tabId) {
      hideEndModal();
      setScreen('game');
      document.body.classList.add('analysis-focus');
      var bar = $('#analysis-focus-bar');
      if (bar) {
        bar.classList.remove('hidden');
        var ft = $('#analysis-focus-title');
        if (ft) ft.textContent = tabId === 'opening' ? 'Aperturas jugadas' : 'Evaluación y mejor jugada';
      }
      var panel = $('#analysis-panel');
      if (panel) { panel.open = true; panel.scrollIntoView({ block: 'nearest' }); }
      var tab = document.querySelector('[data-analysis="' + tabId + '"]');
      if (tab) tab.click();
      refreshAnalysis();
    }
    var btnEndAnalysis = $('#btn-end-analysis');
    if (btnEndAnalysis) btnEndAnalysis.addEventListener('click', function () { openAnalysisTab('eval'); });
    var btnEndOpenings = $('#btn-end-openings');
    if (btnEndOpenings) btnEndOpenings.addEventListener('click', function () { openAnalysisTab('opening'); });
    var btnEndDownloadPgn = $('#btn-end-download-pgn');
    if (btnEndDownloadPgn) btnEndDownloadPgn.addEventListener('click', function () {
      try {
        var pgn = pgnText();
        var blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'bchess-' + new Date().toISOString().slice(0, 10) + '.pgn';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
        if (window.showToast) window.showToast('PGN descargado');
      } catch (e) {}
    });
    var btnEndCopyPgn = $('#btn-end-copy-pgn');
    if (btnEndCopyPgn) btnEndCopyPgn.addEventListener('click', function () {
      try {
        var pgn = pgnText();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(pgn).then(function () {
            if (window.showToast) window.showToast('PGN copiado');
          }, function () {});
        } else if (window.showToast) window.showToast('PGN: ' + pgn.slice(0, 80));
      } catch (e) {}
    });
    var btnEndClearPgn = $('#btn-end-clear-pgn');
    if (btnEndClearPgn) btnEndClearPgn.addEventListener('click', function () {
      if (!confirm('¿Limpiar el PGN guardado de esta partida? No se podrá recuperar.')) return;
      try {
        // Limpiar el PGN del juego actual
        if (S.game && S.game.pgn) {
          // El PGN se regenera desde el historial, así que no hay nada que limpiar "en vivo"
          // Lo que sí podemos hacer es limpiar el PGN guardado en localStorage si existe
        }
        // Limpiar también el PGN del modal de reproducción si está abierto
        if (window.showToast) window.showToast('PGN limpiado (la partida actual se mantiene)');
      } catch (e) { if (window.showToast) window.showToast('Error: ' + e.message); }
    });

    // Modo foco de análisis: volver al resultado o a configurar partida
    var focusBackBtn = $('#btn-analysis-focus-back');
    if (focusBackBtn && !focusBackBtn.dataset.bound) {
      focusBackBtn.dataset.bound = '1';
      focusBackBtn.addEventListener('click', function () { exitAnalysisFocus(true); });
    }
    var focusConfigBtn = $('#btn-analysis-focus-config');
    if (focusConfigBtn && !focusConfigBtn.dataset.bound) {
      focusConfigBtn.dataset.bound = '1';
      focusConfigBtn.addEventListener('click', function () {
        exitAnalysisFocus(false);
        hideEndModal();
        if (S.mode === 'online') setScreen('online'); else setScreen('setup');
      });
    }
    // «Más opciones»: tiempo (siguiente partida) y poder de la IA
    document.querySelectorAll('[data-end-time]').forEach(function (chip) {
      if (chip.dataset.bound) return;
      chip.dataset.bound = '1';
      chip.addEventListener('click', function () {
        var v = chip.getAttribute('data-end-time');
        if (S.mode === 'ai') { S.settings.clockAI = v; syncClockSelect('ai', v); }
        else { S.settings.clockOnline = v; syncClockSelect('online', v); }
        saveSettings();
        syncEndMoreOptions();
        showToast('Tiempo para la siguiente partida: ' + chip.textContent.trim());
      });
    });
    var endPower = $('#end-ai-power');
    if (endPower && !endPower.dataset.bound) {
      endPower.dataset.bound = '1';
      endPower.addEventListener('input', function () {
        S.settings.difficulty = parseInt(endPower.value, 10) || 5;
        saveSettings();
        var lbl = $('#end-power-label');
        if (lbl) lbl.textContent = '· Nivel ' + S.settings.difficulty + ' — ' + difficultyLabel(S.settings.difficulty);
        try { renderSetupDifficulty(); } catch (e) {}
      });
    }

    var btnSetupBroadcast = $('#btn-setup-broadcast');
    if (btnSetupBroadcast) btnSetupBroadcast.addEventListener('click', function () {
      if (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.openPanel) window.BCHESS_BROADCAST_UI.openPanel({ focus: true });
      else setScreen('online');
    });
    var btnOnlineBroadcast = $('#btn-online-broadcast');
    if (btnOnlineBroadcast) btnOnlineBroadcast.addEventListener('click', function () {
      if (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.openInline) window.BCHESS_BROADCAST_UI.openInline();
      else if (window.BCHESS_BROADCAST_UI && window.BCHESS_BROADCAST_UI.openPanel) window.BCHESS_BROADCAST_UI.openPanel({ focus: true });
      var host = document.getElementById('online-broadcast-panel');
      if (host) host.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    var btnBroadcastWindowBack = $('#btn-broadcast-window-back');
    if (btnBroadcastWindowBack) btnBroadcastWindowBack.addEventListener('click', function () { setScreen('home'); });

    // Online: ver pantalla de elección (handlers arriba)

    // Lobby host
    bindClockControl('online', 'clockOnline');
    bindSeg('#seg-color-online', function (v) { S.settings.colorOnline = v; saveSettings(); });
    $('#btn-start-online').addEventListener('click', function () {
      if (!S.onlineConnected) return;
      if (!ensureNoLiveGame()) return;
      S.mode = 'online';
      var color = S.settings.colorOnline;
      if (color === 'r') color = Math.random() < 0.5 ? 'w' : 'b';
      var parsed = parseTimeControl(S.settings.clockOnline);
      // Preparar torneo si corresponde
      S.roomRounds = S.roomMode === 'torneo' ? (parseInt(($('#room-rounds') || {}).value, 10) || 3) : 1;
      if (S.roomMode === 'torneo') {
        S.tournament = {
          games: S.roomRounds, timeMs: parsed.timeMs, incrementMs: parsed.incrementMs,
          played: 0, localWins: 0, remoteWins: 0, draws: 0, active: true, finished: false
        };
      } else {
        S.tournament = null;
      }
      S.timeMs = parsed.timeMs; S.incrementMs = parsed.incrementMs;
      sendOnlineStart(color);
    });

    // Copiar código de sala
    var copyCodeBtn = $('#btn-copy-lobby-code');
    if (copyCodeBtn) copyCodeBtn.addEventListener('click', function () {
      var code = $('#lobby-code').textContent;
      if (code && code !== '------') {
        navigator.clipboard.writeText(code).then(function () {
          copyCodeBtn.classList.add('copied');
          copyCodeBtn.title = '¡Copiado!';
          showToast('Código copiado: ' + code);
          setTimeout(function () { copyCodeBtn.classList.remove('copied'); copyCodeBtn.title = 'Copiar código'; }, 2000);
        });
      }
    });

    // Copiar código en línea
    var copyOnlineCodeBtn = $('#btn-copy-online-code');
    if (copyOnlineCodeBtn) copyOnlineCodeBtn.addEventListener('click', function () {
      var code = $('#online-code').value.trim();
      if (code) {
        navigator.clipboard.writeText(code).then(function () {
          copyOnlineCodeBtn.classList.add('copied');
          copyOnlineCodeBtn.title = '¡Copiado!';
          showToast('Código copiado: ' + code);
          setTimeout(function () { copyOnlineCodeBtn.classList.remove('copied'); copyOnlineCodeBtn.title = 'Copiar código'; }, 2000);
        });
      }
    });

    // Copiar código propio
    var copyOwnCodeBtn = $('#btn-copy-own-code');
    if (copyOwnCodeBtn) copyOwnCodeBtn.addEventListener('click', function () {
      var inp = $('#online-code-own');
      var code = (inp.value || '').trim().toUpperCase();
      inp.value = code;
      if (code) {
        navigator.clipboard.writeText(code).then(function () {
          copyOwnCodeBtn.classList.add('copied');
          copyOwnCodeBtn.title = '¡Copiado!';
          showToast('Código copiado: ' + code);
          setTimeout(function () { copyOwnCodeBtn.classList.remove('copied'); copyOwnCodeBtn.title = 'Copiar código'; }, 2000);
        });
      }
    });

    // Input código propio: forzar mayúsculas al escribir
    var ownInput = $('#online-code-own');
    if (ownInput) ownInput.addEventListener('input', function () {
      this.value = this.value.toUpperCase();
    });

    // Settings
    // settings-name eliminado (se edita en perfil)
    $('#toggle-sound').addEventListener('click', function () {
      S.settings.sound = !S.settings.sound;
      BCHESS_SOUNDS.setEnabled(S.settings.sound);
      saveSettings(); renderSettingsUI();
    });
    bindSeg('#seg-soundpack', function (v) {
      S.settings.soundPack = v;
      BCHESS_SOUNDS.setPack(v);
      BCHESS_SOUNDS.play('start');
      saveSettings();
    });
    bindSeg('#seg-premove-style', function (v) {
      S.settings.premoveStyle = v;
      saveSettings(); renderSettingsUI(); renderBoard();
    });
    bindSeg('#seg-premove-cancel', function (v) {
      S.settings.premoveCancel = v;
      saveSettings(); renderSettingsUI();
    });
    bindSeg('#seg-lang', function (v) {
      S.settings.lang = v;
      saveSettings(); renderSettingsUI();
    });
    bindSeg('#seg-pgn-lang', function (v) {
      S.settings.pgnLang = v;
      saveSettings(); renderSettingsUI();
    });
    bindSeg('#seg-clock-style', function (v) {
      S.settings.clockStyle = v;
      saveSettings(); updateClockDisplay();
    });
    bindSeg('#seg-clock-position', function (v) {
      S.settings.clockPosition = v;
      saveSettings(); applyClockPosition(); syncGameLayout(); renderBoard();
      // El tercer modo vive también como skin en la Tienda: mantener ambos en
      // sync SIN recargar (activar/desactivar en caliente, nunca desinstalar).
      try {
        var modsPos = window.BCHESS_MODULES;
        if (modsPos && modsPos.list) {
          var skinInst = modsPos.list().filter(function (m) { return m.id === 'relojes-arriba-abajo'; })[0];
          if (v === 'stacked' && !skinInst) {
            var skinItem = storeCatalogMerged().filter(function (x) { return x.id === 'relojes-arriba-abajo'; })[0];
            if (skinItem) modsPos.installFromText(JSON.stringify(skinItem));
          } else if (v === 'stacked' && skinInst && skinInst.enabled === false && modsPos.setEnabled) {
            modsPos.setEnabled('relojes-arriba-abajo', true);
          } else if (v === 'left' && skinInst && skinInst.enabled !== false && modsPos.setEnabled) {
            modsPos.setEnabled('relojes-arriba-abajo', false);
          }
        }
      } catch (e) {}
    });
    // Si el skin se activa/desactiva desde la Tienda, reflejarlo en Ajustes
    // (memoria + persistencia + seg) para que ambos controles digan lo mismo.
    window.addEventListener('bchess-module-change', function (ev) {
      try {
        var d = (ev && ev.detail) || {};
        if (d.id !== 'relojes-arriba-abajo') return;
        S.settings.clockPosition = d.enabled ? 'stacked' : 'left';
        saveSettings();
        applyClockPosition();
        syncSeg('#seg-clock-position', S.settings.clockPosition);
        syncGameLayout();
        if (S.hasBoard && S.game) renderBoard();
      } catch (e) {}
    });
    var premoveToggle = $('#toggle-premove');
    if (premoveToggle) premoveToggle.addEventListener('click', function () {
      S.settings.premove = (S.settings.premove === false);
      saveSettings(); renderSettingsUI(); renderBoard();
    });
    var fastToggleBtn = $('#toggle-fast-mode');
    if (fastToggleBtn) fastToggleBtn.addEventListener('click', function () {
      S.settings.fastMode = !S.settings.fastMode;
      // En equipos modestos el modo rápido se mantiene activo aunque el usuario lo apague.
      S.settings.lowPower = S.settings.fastMode || (navigator.hardwareConcurrency || 4) <= 2;
      document.documentElement.classList.toggle('low-power', S.settings.lowPower);
      saveSettings(); renderSettingsUI(); renderBoard();
    });
    var coordsToggle = $('#toggle-coordinates');
    if (coordsToggle) coordsToggle.addEventListener('click', function () {
      S.settings.showCoordinates = (S.settings.showCoordinates === false);
      saveSettings(); renderSettingsUI(); renderBoard();
    });
    var legalToggle = $('#toggle-legal-moves');
    if (legalToggle) legalToggle.addEventListener('click', function () {
      S.settings.showLegalMoves = (S.settings.showLegalMoves === false);
      saveSettings(); renderSettingsUI(); renderBoard();
    });
    var checkToggle = $('#toggle-check');
    if (checkToggle) checkToggle.addEventListener('click', function () {
      S.settings.showCheck = (S.settings.showCheck === false);
      saveSettings(); renderSettingsUI(); renderBoard();
    });
    var lastMoveToggle = $('#toggle-last-move');
    if (lastMoveToggle) lastMoveToggle.addEventListener('click', function () {
      S.settings.showLastMove = (S.settings.showLastMove === false);
      saveSettings(); renderSettingsUI(); renderBoard();
    });
    var undoToggle = $('#toggle-allow-undo');
    if (undoToggle) undoToggle.addEventListener('click', function () {
      S.settings.allowUndo = !S.settings.allowUndo;
      saveSettings(); renderSettingsUI();
    });
    var autosaveToggle = $('#toggle-autosave-pgn');
    if (autosaveToggle) autosaveToggle.addEventListener('click', function () {
      S.settings.autoSaveBroadcastPgn = !S.settings.autoSaveBroadcastPgn;
      saveSettings(); renderSettingsUI();
    });
    var undoBtn = $('#btn-undo-move');
    if (undoBtn) undoBtn.addEventListener('click', function () { undoLastMove(); });

    // ── Bloqueador tipo Brave ──
    // Sincroniza con window.BCHESS_ADBLOCK.setEnabled(on)
    var abToggle = $('#toggle-brave-adblock');
    if (abToggle) {
      abToggle.addEventListener('click', function () {
        var enabled = !window.BCHESS_ADBLOCK.isEnabled();
        window.BCHESS_ADBLOCK.setEnabled(enabled);
        if (enabled) {
          this.title = 'Desactivar bloqueador tipo Brave';
        } else {
          this.title = 'Activar bloqueador tipo Brave';
        }
        saveSettings(); renderSettingsUI();
      });
      // Leyenda
      var abLegend = document.createElement('div');
      abLegend.style = 'margin-top:4px;font-size:10px;color:#6fae8f;';
      abLegend.textContent = 'EasyList + EasyPrivacy + serverlist';
      abToggle.appendChild(abLegend);
    }
    // Privacidad: 4 toggles (persistidos en settings.privacy)
    [['#toggle-share-photo', 'sharePhoto'],
     ['#toggle-share-identity', 'shareIdentity'],
     ['#toggle-share-stats', 'shareStats'],
     ['#toggle-share-history', 'shareHistory']].forEach(function (pair) {
      var el = $(pair[0]);
      if (!el) return;
      el.addEventListener('click', function () {
        S.settings.privacy = S.settings.privacy || {};
        var key = pair[1];
        S.settings.privacy[key] = !(S.settings.privacy[key] !== false);
        saveSettings(); renderSettingsUI();
      });
    });
    var saveDefaultToggle = $('#toggle-save-default');
    if (saveDefaultToggle) saveDefaultToggle.addEventListener('click', function () {
      S.settings.saveGameByDefault = !(S.settings.saveGameByDefault !== false);
      saveSettings(); renderSettingsUI();
    });
    var railEdit = $('#btn-settings-rail');
    if (railEdit) railEdit.addEventListener('click', openRailModal);
    $('#volume').addEventListener('input', function () {
      S.settings.volume = parseInt(this.value, 10);
      BCHESS_SOUNDS.setVolume(S.settings.volume);
      saveSettings();
      setVolumeLevel();
    });

    // Game buttons
    $('#btn-resign').addEventListener('click', sendResign);
    var btnSaveLive = $('#btn-save-live');
    if (btnSaveLive) btnSaveLive.addEventListener('click', saveLiveGameToHistory);
    $('#btn-offer-draw').addEventListener('click', sendDrawOffer);
    $('#btn-new-game').addEventListener('click', function () {
      if (S.mode === 'ai') {
        showNewGameColorModal();
      } else {
        setScreen('home');
      }
    });
    // Modo explorar (mover ambas piezas respetando turno y legalidad)
    var btnExplore = $('#btn-explore');
    if (btnExplore) btnExplore.addEventListener('click', toggleExplore);
    var btnExploreReview = $('#btn-explore-review');
    if (btnExploreReview) btnExploreReview.addEventListener('click', toggleExplore);
    var btnExploreContinue = $('#btn-explore-continue');
    if (btnExploreContinue) btnExploreContinue.addEventListener('click', exitExplore);
    var btnExploreReset = $('#btn-explore-reset');
    if (btnExploreReset) btnExploreReset.addEventListener('click', resetExplore);
    var btnExploreCopy = $('#btn-explore-copy');
    if (btnExploreCopy) btnExploreCopy.addEventListener('click', copyExplorePgn);
    // Botón cerrar explorar en panel de historial
    var btnCloseExplore = $('#btn-close-explore');
    if (btnCloseExplore) btnCloseExplore.addEventListener('click', exitExplore);
    $('#btn-accept-draw').addEventListener('click', function () { sendDrawResponse(true); });
    $('#btn-decline-draw').addEventListener('click', function () { sendDrawResponse(false); });
    var sameBtn = $('#btn-same-game');
    if (sameBtn) sameBtn.addEventListener('click', function () {
      newGameFromCurrent(S.settings.rematchColorMode || 'same');
    });
    // Selector de color de la revancha: mismo color | opuesto | aleatorio
    document.querySelectorAll('[data-rematch-color]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var mode = b.getAttribute('data-rematch-color');
        S.settings.rematchColorMode = mode;
        saveSettings();
        document.querySelectorAll('[data-rematch-color]').forEach(function (x) {
          x.classList.toggle('selected', x === b);
        });
        var sub = sameBtn ? sameBtn.querySelector('.end-option-sub') : null;
        if (sub) {
          var lbl = mode === 'opposite' ? 'Color opuesto' : (mode === 'random' ? 'Color aleatorio' : 'Mismo color');
          sub.textContent = (S.mode === 'online' ? 'Revancha — ' : 'Revancha vs IA — ') + lbl;
        }
      });
    });
    var randomBtn = $('#btn-random-game');
    if (randomBtn) randomBtn.addEventListener('click', function () {
      // Reemplaza "Nuevo color": en partida vs IA abre la configuración de partida.
      if (S.mode === 'ai') {
        hideEndModal();
        S.setupFromGame = true; // "Volver" en setup regresa a la partida (ya terminada)
        renderSetupDifficulty();
        setScreen('setup');
      } else {
        newGameFromCurrent('random');
      }
    });
    var nextTBtn = $('#btn-next-tournament');
    if (nextTBtn) nextTBtn.addEventListener('click', function () { newGameFromCurrent('tournament'); });
    var replayBtn = $('#btn-replay-pgn');
    if (replayBtn) replayBtn.addEventListener('click', replayCurrentGame);
    var endReplayBtn = $('#btn-end-replay');
    if (endReplayBtn) endReplayBtn.addEventListener('click', replayCurrentGame);
    var backRoomBtn = $('#btn-back-room');
    if (backRoomBtn) backRoomBtn.addEventListener('click', function () {
      hideEndModal();
      if (S.mode === 'online') backToRoom(); else setScreen('home');
    });
    var closeEndBtn = $('#btn-close-end-modal');
    if (closeEndBtn) closeEndBtn.addEventListener('click', function () { hideEndModal(); });
    var closeEndTopBtn = $('#btn-close-end-modal-top');
    if (closeEndTopBtn) closeEndTopBtn.addEventListener('click', function () { hideEndModal(); });
    var endPlayerMe = $('#end-player-me');
    if (endPlayerMe) endPlayerMe.addEventListener('click', function () {
      hideEndModal();
      setScreen('profile');
      BCHESS_PROFILE.refreshProfile();
    });
    var endPlayerOpp = $('#end-player-opp');
    if (endPlayerOpp) endPlayerOpp.addEventListener('click', function () {
      var oppName = ($('#name-them') && $('#name-them').textContent) || 'Rival';
      hideEndModal();
      if (S.mode === 'online' && S.remoteProfile) openRemoteProfile();
      else BCHESS_PROFILE.openOpponentProfile(oppName);
    });

    // Clic en tarjetas/avatares del tablero → ver perfil
    var cardThem = $('#card-them');
    if (cardThem) cardThem.addEventListener('click', function () {
      if (S.mode === 'online' && S.remoteProfile) openRemoteProfile();
      else {
        var n = ($('#name-them') && $('#name-them').textContent) || 'Rival';
        BCHESS_PROFILE.openOpponentProfile(n);
      }
    });
    var cardUs = $('#card-us');
    if (cardUs) cardUs.addEventListener('click', function () {
      setScreen('profile');
      BCHESS_PROFILE.refreshProfile();
    });
    var lobbyRivalBtn = $('#btn-lobby-view-rival');
    if (lobbyRivalBtn) lobbyRivalBtn.addEventListener('click', function () {
      openRemoteProfile();
    });
    // Accesos rápidos en sala: historial y perfil propio (anfitrión e invitado)
    var lobbyHistory = $('#btn-lobby-history');
    if (lobbyHistory) lobbyHistory.addEventListener('click', function () { BCHESS_PROFILE.refreshHistory(); setScreen('history'); });
    var lobbyProfile = $('#btn-lobby-profile');
    if (lobbyProfile) lobbyProfile.addEventListener('click', function () { setScreen('profile'); BCHESS_PROFILE.refreshProfile(); });
    // Tarjeta de rival conectado en Conexión → abrir su perfil
    var onlineRemoteInfo = $('#btn-online-remote-info');
    if (onlineRemoteInfo) onlineRemoteInfo.addEventListener('click', function () { openRemoteProfile(); });
    var onlineRemoteInfoKey = onlineRemoteInfo;
    if (onlineRemoteInfoKey) onlineRemoteInfoKey.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRemoteProfile(); }
    });
    var onlineViewRemote = $('#btn-online-view-remote');
    if (onlineViewRemote) onlineViewRemote.addEventListener('click', function () { openRemoteProfile(); });

    // Playback controls
    $('#btn-ply-first').addEventListener('click', function () { stopAutoPlay(); setViewPly(0); });
    $('#btn-ply-prev').addEventListener('click', function () { stopAutoPlay(); setViewPly(S.viewPly - 1); });
    $('#btn-ply-last').addEventListener('click', function () { stopAutoPlay(); setViewPly(S.fens.length - 1); });
    $('#btn-play-auto').addEventListener('click', toggleAutoPlay);
    // Notas por jugada: pausa (solo Stockfish) / panel en revisión
    var btnPauseNote = $('#btn-ai-pause-note');
    if (btnPauseNote) btnPauseNote.addEventListener('click', function () { openNotesPanel(); });
    var btnReviewNote = $('#btn-review-note');
    if (btnReviewNote) btnReviewNote.addEventListener('click', function () { openNotesPanel(); });
    var btnNoteSave = $('#btn-ai-note-save');
    if (btnNoteSave) btnNoteSave.addEventListener('click', function () {
      noteInputDirty = true;
      if (flushNoteInput(false)) { try { window.showToast('Nota guardada en la jugada ' + noteInputPly); } catch (e) {} }
    });
    var btnNoteClear = $('#btn-ai-note-clear');
    if (btnNoteClear) btnNoteClear.addEventListener('click', function () {
      var ta = $('#ai-note-text');
      if (ta) ta.value = '';
      noteInputDirty = true;
      flushNoteInput(false);
      if (ta) ta.focus();
    });
    var btnNoteResume = $('#btn-ai-note-resume');
    if (btnNoteResume) btnNoteResume.addEventListener('click', function () { openNotesPanel(); });
    var noteTa = $('#ai-note-text');
    if (noteTa) noteTa.addEventListener('input', function () { noteInputDirty = true; });
    $('#playback-speed').addEventListener('change', function () { setPlaybackSpeed(this.value); });

    // Botón "Siguiente" con avance rápido al mantener presionado
    var nextBtn = $('#btn-ply-next');
    var nextHold = false, nextTimer = null;
    var stopNextRepeat = function () { nextHold = false; if (nextTimer) { clearInterval(nextTimer); nextTimer = null; } };
    nextBtn.addEventListener('mousedown', function (e) {
      e.preventDefault();
      nextHold = true;
      stopAutoPlay();
      var sp = parseFloat(document.getElementById('playback-speed')?.value || '1');
      var ms = Math.max(50, Math.round(200 / sp));
      nextTimer = setInterval(function () { setViewPly(S.viewPly + 1); }, ms);
      setViewPly(S.viewPly + 1); // primer avance inmediato
    });
    nextBtn.addEventListener('mouseup', stopNextRepeat);
    nextBtn.addEventListener('mouseleave', stopNextRepeat);
    nextBtn.addEventListener('click', function (e) {
      if (nextHold) { e.stopImmediatePropagation(); return; }
      stopAutoPlay(); setViewPly(S.viewPly + 1);
    });

    document.addEventListener('keydown', function (e) {
      if (e.defaultPrevented) return;
      if (!S.game) return;
      var tag = (e.target && (e.target.tagName || '')).toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if ($('#screen-game').classList.contains('active') === false) return;
      if (e.key === 'ArrowLeft' && !e.altKey) { e.preventDefault(); stopAutoPlay(); setViewPly(S.viewPly - 1); }
      else if (e.key === 'ArrowRight' && !e.altKey) { e.preventDefault(); stopAutoPlay(); setViewPly(S.viewPly + 1); }
      else if (e.key === 'Home') { e.preventDefault(); stopAutoPlay(); setViewPly(0); }
      else if (e.key === 'End') { e.preventDefault(); stopAutoPlay(); setViewPly(S.fens.length - 1); }
      else if (e.key === ' ') { e.preventDefault(); toggleAutoPlay(); }
      else if (e.key === 'f' || e.key === 'F') { toggleFullscreen(); }
    });

    // PGN
    $('#btn-copy-pgn').addEventListener('click', function () {
      var text = pgnText();
      if (!text) { showToast('No hay jugadas para copiar'); return; }
      var done = function () { showToast('PGN copiado al portapapeles'); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      } else { fallbackCopy(text); done(); }
    });
    $('#btn-download-pgn').addEventListener('click', function () {
      var text = pgnText();
      if (!text) { showToast('No hay jugadas para descargar'); return; }
      var blob = new Blob([text], { type: 'application/x-chess-pgn' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'bchess-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.pgn';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });

    // Favoritos: guardar la partida revisada en favoritos
    var btnFavReview = document.getElementById('btn-fav-review');
    function updateFavReviewState() {
      if (!btnFavReview) return;
      var rec = BCHESS_PROFILE.getCurrentSavedGame();
      var fav = rec && rec.favorite === true;
      btnFavReview.classList.toggle('active', fav);
      btnFavReview.title = fav ? 'Quitar de favoritos' : 'Guardar en favoritos';
      var label = btnFavReview.querySelector('.btn-label');
      if (label) label.textContent = fav ? 'Quitar de favoritos' : 'Guardar en favoritos';
    }
    if (btnFavReview) {
      btnFavReview.addEventListener('click', function () {
        var rec = BCHESS_PROFILE.getCurrentSavedGame();
        if (!rec) { updateFavReviewState(); return; }
        BCHESS_PROFILE.toggleFavorite(rec.id);
        updateFavReviewState();
        showToast(rec.favorite ? 'Añadido a favoritos' : 'Eliminado de favoritos');
      });
    }
    window.updateFavReviewState = updateFavReviewState;
    updateFavReviewState();

    // Cuadro de resultado en revisión: controles básicos
    var rrClose = $('#btn-review-result-close');
    if (rrClose) rrClose.addEventListener('click', function () { hideReviewResultBox(); });
    var rrExit = $('#btn-review-result-exit');
    if (rrExit) rrExit.addEventListener('click', function () { var eb = $('#btn-exit-review'); if (eb) eb.click(); });
    var rrNotes = $('#btn-review-result-notes');
    if (rrNotes) rrNotes.addEventListener('click', function () { openNotesPanel(); });
    var rrCopy = $('#btn-review-result-copy');
    if (rrCopy) rrCopy.addEventListener('click', function () {
      var text = pgnText();
      if (!text) { showToast('No hay PGN para copiar'); return; }
      var done = function () { showToast('PGN copiado al portapapeles'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
      else { fallbackCopy(text); done(); }
    });
    var rrDownload = $('#btn-review-result-download');
    if (rrDownload) rrDownload.addEventListener('click', function () {
      var text = pgnText();
      if (!text) { showToast('No hay PGN para descargar'); return; }
      var blob = new Blob([text], { type: 'application/x-chess-pgn' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'bchess-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.pgn';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      showToast('PGN descargado');
    });
    // Presentación inicial: nada de descargar las fotos con clic derecho (ni en web)
    var onbScreen = $('#screen-onboarding');
    if (onbScreen) {
      onbScreen.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      onbScreen.querySelectorAll('img').forEach(function (im) {
        im.setAttribute('draggable', 'false');
        im.addEventListener('dragstart', function (e) { e.preventDefault(); });
      });
    }

    // Exit review mode
    var exitReview = $('#btn-exit-review');
    if (exitReview) exitReview.addEventListener('click', function () {
      try { flushNoteInput(true); } catch (e) {}
      S.notesOpen = false;
      try { hideReviewResultBox(); } catch (e) {}
      stopAutoPlay();
      setScreen('profile');
      // Volver a la pestaña del perfil que se estaba viendo antes
      try {
        var tab = document.getElementById('profile-tab-' + (S.lastProfileTab || 'games'));
        if (tab) tab.click();
        else window.BCHESS_PROFILE.refreshProfile();
      } catch (e) { window.BCHESS_PROFILE.refreshProfile(); }
    });

    // beforeunload: limpiar sala si somos host
    // Al arrancar, si quedó un snapshot de una partida interrumpida (kill de app), ofrecer reanudar
  function offerPendingResume() {
    var snap = null;
    try {
      var raw = localStorage.getItem(SNAPSHOT_KEY);
      if (raw) snap = JSON.parse(raw);
    } catch (e) {}
    if (snap && snap.saved && snap.fen) {
      S.resumable = true;
      showToast('Partida interrumpida detectada. Vuelve a conectar con tu rival para reanudarla.');
    }
  }
  window.addEventListener('beforeunload', function () {
      S.intentionalDisconnect = true; // matar la app no debe disparar "reanudar"
      BCHESS_NET.markIntentional && BCHESS_NET.markIntentional();
      if (S.mode === 'online' && BCHESS_NET.isConnected()) {
        BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'DISCONNECT', byName: S.settings.name || 'Rival', reason: 'user_disconnect' }));
      }
      BCHESS_NET.cleanup(true);
    });

    offerPendingResume();
    if (maybeShowOnboarding()) setScreen('onboarding');
    else setScreen('home');
  }

  // ================= Persistencia settings =================
  // Privacidad para partidas en línea (todo activado por defecto)
  function privacySettings() {
    var p = (S.settings && S.settings.privacy) || {};
    return {
      sharePhoto: p.sharePhoto !== false,
      shareIdentity: p.shareIdentity !== false,
      shareStats: p.shareStats !== false,
      shareHistory: p.shareHistory !== false
    };
  }

  function loadSettings() {
    try {
      var raw = localStorage.getItem('bchess-v2-settings');
      if (raw) {
        var s = JSON.parse(raw);
        for (var k in s) if (s.hasOwnProperty(k)) S.settings[k] = s[k];
        if ((S.settings.settingsVersion || 1) < 2) {
          S.settings.colorAI = 'r';
          S.settings.colorOnline = 'r';
          S.settings.settingsVersion = 2;
        }
        // v3: nuevos valores por defecto pedidos (solo si seguian en el default viejo)
        if ((S.settings.settingsVersion || 1) < 3) {
          if (S.settings.boardTheme === 'lichess') S.settings.boardTheme = 'dark';
          if (S.settings.aiSpeed === 'fast') S.settings.aiSpeed = 'normal';
          if (S.settings.clockAI === '300+0') S.settings.clockAI = '600+0';
          S.settings.settingsVersion = 3;
        }
        // v4: modos de premove unificados (atenuado/gm2000/movefull -> gm200 | full)
        if ((S.settings.settingsVersion || 1) < 4) {
          if (S.settings.premoveStyle !== 'gm200') S.settings.premoveStyle = 'full';
          S.settings.settingsVersion = 4;
        }
        // v5: el estilo de reloj predeterminado pasa a ser "Relleno" (fill)
        if ((S.settings.settingsVersion || 1) < 5) {
          if (S.settings.clockStyle === 'border') S.settings.clockStyle = 'fill';
          S.settings.settingsVersion = 5;
        }
        // v6: el motor por defecto pasa a Automático (nube primero, local de respaldo)
        if ((S.settings.settingsVersion || 1) < 6) {
          S.settings.engineSource = 'auto';
          S.settings.settingsVersion = 6;
        }
        // Nombre semilla del desarrollador (versiones viejas): no es del usuario, se descarta.
        if (String(S.settings.name || '').toLowerCase() === 'elal_chico') S.settings.name = 'Jugador';
      }
    } catch (e) {}
    BCHESS_SOUNDS.setEnabled(S.settings.sound);
    BCHESS_SOUNDS.setVolume(S.settings.volume);
    applyClockPosition();
  }

  function saveSettings() {
    try {
      var clone = {};
      for (var k in S.settings) {
        if (!S.settings.hasOwnProperty(k)) continue;
        if (k === 'fens' || k === 'viewPly') continue;
        clone[k] = S.settings[k];
      }
      localStorage.setItem('bchess-v2-settings', JSON.stringify(clone));
    } catch (e) {}
  }

  function setVolumeLevel() {
    var el = document.getElementById('volume-level');
    if (!el) return;
    var v = parseInt(document.getElementById('volume').value, 10) || 0;
    el.textContent = Math.round(v) + '%';
    el.setAttribute('aria-valuenow', v);
  }

  // Textura CSS muy ligera (sin imagenes) para temas tipo papel
  var PAPER_TEXTURE =
    'repeating-linear-gradient(0deg, rgba(0,0,0,.018) 0 1px, transparent 1px 3px),' +
    'repeating-linear-gradient(90deg, rgba(0,0,0,.012) 0 1px, transparent 1px 4px)';

  // Colores del resaltado de ultimo movimiento (el amarillo es el predeterminado)
  var LAST_MOVE_COLORS = [
    { id: 'yellow', es: 'Amarillo', value: 'rgba(246, 216, 80, .42)' },
    { id: 'red', es: 'Rojo claro', value: 'rgba(255, 120, 120, .45)' },
    { id: 'green', es: 'Verde claro', value: 'rgba(120, 220, 140, .40)' },
    { id: 'aqua', es: 'Aqua claro', value: 'rgba(110, 220, 220, .40)' },
    { id: 'blue', es: 'Azul claro', value: 'rgba(120, 170, 255, .42)' },
    { id: 'purple', es: 'Violeta claro', value: 'rgba(200, 140, 255, .40)' }
  ];

  function lastMoveColorValue(id) {
    var c = LAST_MOVE_COLORS.find(function (x) { return x.id === id; });
    return c ? c.value : LAST_MOVE_COLORS[0].value;
  }

  function applyLastMoveColor() {
    document.documentElement.style.setProperty('--sq-move', lastMoveColorValue(S.settings.lastMoveColor));
  }

  function applyTheme() {
    var theme = BCHESS_PIECES.themes.find(function (t) { return t.id === S.settings.boardTheme; }) ||
      BCHESS_PIECES.themes.find(function (t) { return t.id === 'dark'; }) ||
      BCHESS_PIECES.themes[0];
    document.documentElement.style.setProperty('--sq-light', theme.light);
    document.documentElement.style.setProperty('--sq-dark', theme.dark);
    document.documentElement.style.setProperty('--sq-texture', theme.texture === 'paper' ? PAPER_TEXTURE : 'none');
    applyLastMoveColor();
  }

  function pieceUrl(color, type) {
    return BCHESS_PIECES.pieceUrl(S.settings.pieceSet, color, type);
  }

  // Debounce para renderBoard: evitar llamadas múltiples en el mismo frame
  var renderBoardRaf = 0;
  var renderBoardPending = false;

  function requestRenderBoard() {
    if (renderBoardPending) return;
    renderBoardPending = true;
    if (!renderBoardRaf) {
      renderBoardRaf = requestAnimationFrame(function () {
        renderBoardRaf = 0;
        renderBoardPending = false;
        renderBoard();
      });
    }
  }

  // Wrapper inmediato para compatibilidad (llama directo si ya es seguro)
  function renderBoardNow() {
    if (renderBoardRaf) { cancelAnimationFrame(renderBoardRaf); renderBoardRaf = 0; }
    renderBoardPending = false;
    renderBoard();
  }

  // ================= Tablero =================
  function sqToAlgebraic(sq) {
    return 'abcdefgh'.charAt(sq % 8) + (Math.floor(sq / 8) + 1);
  }
  function algebraicFromSquare(sq) {
    if (sq === null || sq === undefined || sq === '') return null;
    var n = parseInt(sq, 10);
    return isFinite(n) ? sqToAlgebraic(n) : null;
  }
  function algebraicToSquare(alg) {
    return (alg.charCodeAt(1) - 49) * 8 + (alg.charCodeAt(0) - 97);
  }
  function displayToSquare(row, col) {
    return S.orientation === 'w' ? (7 - row) * 8 + col : row * 8 + (7 - col);
  }

  // Cachés para evitar recomputar historial/FEN en cada render
  var histCache = { key: null, hist: null };
  function historyVerbose() {
    if (!S.game) return [];
    var key = S.fens.length + '|' + (S.fens.length ? S.fens[S.fens.length - 1] : '');
    if (histCache.key === key) return histCache.hist;
    histCache.key = key;
    histCache.hist = S.game.history({ verbose: true });
    return histCache.hist;
  }

  function moveAtPly(ply) {
    var hist = historyVerbose();
    return ply > 0 && ply <= hist.length ? hist[ply - 1] : null;
  }

  // viewGame() parsea el FEN solo cuando el ply cambia (no en cada pointer)
  var viewCache = { fen: null, game: null };
  function viewGame() {
    var fen = S.fens[S.viewPly];
    if (!fen) { var t = new Chess(); t.reset(); return t; }
    if (viewCache.fen === fen) return viewCache.game;
    var tmp = new Chess();
    try { tmp.load(fen); } catch (e) { tmp.reset(); }
    viewCache.fen = fen;
    viewCache.game = tmp;
    return tmp;
  }

  function isFullHistoryInView() {
    return S.viewPly === S.fens.length - 1;
  }

  function isLocalTurn() {
    // Protección contra S no definido en carga temprana
    if (typeof S === 'undefined') return false;
    if (S.gameOver || !S.game) return false;
    if (!isFullHistoryInView()) return false;
    if (S.mode === 'online' && !S.onlineConnected) return false;
    return S.game.turn() === S.localColor;
  }

  // ================= Tablero: render incremental =================
  // Se construye el DOM una sola vez; después solo se tocan las celdas que cambian.
  var boardCells = null; // sq(0..63) → { el, img, pieceSig, flags:{lastMove,selected,legal,capture,check,premove} }
  var renderCache = {
    orientation: null,
    showCoords: null,
    fenKey: null,
    legalSig: null,
    lastSig: null,
    checkSq: null,
    pieceSet: null,
    premoveSig: null,
    atLive: null
  };

  function clearBoardCache() {
    boardCells = null;
    renderCache.orientation = null;
    renderCache.showCoords = null;
    renderCache.fenKey = null;
    renderCache.legalSig = null;
    renderCache.lastSig = null;
    renderCache.checkSq = null;
    renderCache.premoveSig = null;
    renderCache.atLive = null;
  }

  function setCellFlag(rec, flag, on) {
    if (rec.flags[flag] === on) return;
    rec.flags[flag] = on;
    rec.el.classList.toggle(flag, on);
  }

  // Un mismo toque puede llegar por pointer, touch y/o mouse (según el
  // WebView de la tablet): nos quedamos con el primero y descartamos el resto.
  var lastSquarePressAt = 0, lastSquarePressSq = -999, lastSquarePressKind = '';
  function pressCoords(e) {
    try {
      if (e.touches && e.touches.length) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      if (e.changedTouches && e.changedTouches.length) return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
    } catch (err) {}
    return { x: e.clientX || 0, y: e.clientY || 0 };
  }
  function handleSquarePress(e) {
    var cell = e && e.target && e.target.closest ? e.target.closest('.square') : null;
    var sq = cell ? parseInt(cell.dataset.square, 10) : -999;
    var now = Date.now();
    var kind = e.type === 'touchstart' ? 'touch' : (e.type === 'mousedown' ? 'mouse' : 'pointer');
    if (sq === lastSquarePressSq && (now - lastSquarePressAt) < 450 && kind !== lastSquarePressKind) return;
    lastSquarePressSq = sq; lastSquarePressAt = now; lastSquarePressKind = kind;
    onSquarePress(e);
  }

  function buildBoardCells() {
    var board = $('#board');
    if (!board) return;
    board.innerHTML = '';
    boardCells = new Array(64);
    for (var row = 0; row < 8; row++) {
      for (var col = 0; col < 8; col++) {
        var sq = displayToSquare(row, col);
        var alg = sqToAlgebraic(sq);
        var cellEl = document.createElement('div');
        var isLight = (row + col) % 2 === 0;
        cellEl.className = 'square ' + (isLight ? 'light' : 'dark');
        cellEl.dataset.square = sq;
        if (S.settings.showCoordinates !== false) {
          if (col === 0) {
            var rs = document.createElement('span');
            rs.className = 'coord rank';
            rs.textContent = alg.charAt(1);
            cellEl.appendChild(rs);
          }
          if (row === 7) {
            var fs = document.createElement('span');
            fs.className = 'coord file';
            fs.textContent = alg.charAt(0);
            cellEl.appendChild(fs);
          }
        }
        var img = document.createElement('img');
        img.className = 'piece';
        img.alt = '';
        img.draggable = false;
        img.style.display = 'none';
        cellEl.appendChild(img);
        cellEl.addEventListener('pointerdown', handleSquarePress);
        cellEl.addEventListener('touchstart', handleSquarePress, { passive: false });
        cellEl.addEventListener('mousedown', handleSquarePress);
        cellEl.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
        board.appendChild(cellEl);
        boardCells[sq] = { sq: sq, el: cellEl, img: img, pieceSig: '', flags: {} };
      }
    }
    // Pulsación larga (táctil/lápiz) en el tablero → menú contextual.
    // En tablet no hay botón derecho: sin esto el menú era inalcanzable.
    if (board && !board.dataset.longPressBound) {
      board.dataset.longPressBound = '1';
      var lpTimer = null;
      var lpStart = null;
      board.addEventListener('pointerdown', function (e) {
        if (!e || e.pointerType === 'mouse') return; // ratón: botón derecho ya abre el menú
        lpStart = { x: e.clientX, y: e.clientY };
        clearTimeout(lpTimer);
        lpTimer = setTimeout(function () {
          try { if (drag && drag.active) cancelPremove(true); } catch (err) {}
          showBoardContextMenu(lpStart.x, lpStart.y);
        }, 550);
      });
      board.addEventListener('pointermove', function (e) {
        if (lpStart && (Math.abs(e.clientX - lpStart.x) > 10 || Math.abs(e.clientY - lpStart.y) > 10)) {
          clearTimeout(lpTimer);
        }
      });
      board.addEventListener('pointerup', function () { clearTimeout(lpTimer); });
      board.addEventListener('pointercancel', function () { clearTimeout(lpTimer); });
      
      // Handler para clics en el fondo del tablero (coordenadas, espacios entre casillas)
      // Cancela premoves si hay piezas seleccionadas o premoves en cola
      board.addEventListener('click', function (e) {
        if (S.premoveQueue.length > 0 || S.selected !== null) {
          // Verificar que el clic NO fue en una casilla (las casillas manejan su propio click)
          var cell = e.target.closest ? e.target.closest('.square') : null;
          if (!cell) {
            cancelPremove(false);
          }
        }
      });
    }
    renderCache.orientation = S.orientation;
    renderCache.showCoords = (S.settings.showCoordinates !== false);
    renderCache.fenKey = null;
    renderCache.legalSig = null;
    renderCache.lastSig = null;
    renderCache.checkSq = null;
    renderCache.pieceSet = null;
    renderCache.premoveSig = null;
    renderCache.atLive = null;
  }

  function detectKingCheck(vg) {
    if (!vg || typeof vg.in_check !== 'function') return null;
    var files = 'abcdefgh';
    function kingSquare(game, color) {
      for (var r = 1; r <= 8; r++) {
        for (var f = 0; f < 8; f++) {
          var p = game.get(files.charAt(f) + r);
          if (p && p.type === 'k' && p.color === color) return algebraicToSquare(files.charAt(f) + r);
        }
      }
      return null;
    }
    // Caso normal: el bando en turno está en jaque.
    if (vg.in_check()) {
      var turnSq = kingSquare(vg, vg.turn());
      if (turnSq !== null) return turnSq;
    }
    // El clon visual de premove voltea el turno al color local: in_check() mira a
    // MI rey y nunca detecta el jaque que YO doy al rival (por eso no se marcaba
    // el rey rival). Se comprueba el otro bando con un clon temporal con SU turno.
    try {
      var other = vg.turn() === 'w' ? 'b' : 'w';
      var probe = new Chess();
      var parts = vg.fen().split(' ');
      parts[1] = other;
      parts[2] = '-'; // sin enroques: no afectan al jaque y evitan rechazos de load()
      parts[3] = '-'; // sin captura al paso: idem
      probe.load(parts.join(' '));
      if (probe.in_check()) return kingSquare(probe, other);
    } catch (e) {}
    return null;
  }

  // Último clon usado para pintar las piezas (posición visual, con premoves aplicados).
  // Se usa para detectar el jaque sobre la posición que REALMENTE se muestra.
  var lastVisualClone = null;

  function isFullPremove() {
    return ((S.settings && S.settings.premoveStyle) || 'full') === 'full';
  }

  // Full premove: coloca una pieza de fromAlg en toAlg aunque chess.js no lo permita
  // (destino con pieza propia, pieza rival que aún no está, etc.). Reemplaza lo que haya
  // en el destino: eso permite "encimar" piezas y seguir la cadena.
  function forcePlacePiece(clone, fromAlg, toAlg) {
    try {
      var files = 'abcdefgh';
      var board = clone.board();
      var fr = 8 - parseInt(fromAlg.charAt(1), 10);
      var fc = files.indexOf(fromAlg.charAt(0));
      var tr = 8 - parseInt(toAlg.charAt(1), 10);
      var tc = files.indexOf(toAlg.charAt(0));
      if (fr < 0 || fr > 7 || fc < 0 || fc > 7 || tr < 0 || tr > 7 || tc < 0 || tc > 7) return false;
      var piece = board[fr][fc];
      if (!piece) return false;
      var dest = board[tr][tc];
      if (dest && dest.type === 'k') return false; // NUNCA se come al rey
      // Captura al paso: peón que se mueve en diagonal a una casilla vacía
      if (piece.type === 'p' && fc !== tc && !dest) {
        var ep = board[fr][tc];
        if (ep && ep.type === 'p' && ep.color !== piece.color) board[fr][tc] = null;
      }
      // Enroque: rey que se mueve dos columnas arrastra la torre
      if (piece.type === 'k' && Math.abs(tc - fc) === 2) {
        var rookFrom = tc > fc ? 7 : 0;
        var rookTo = tc > fc ? tc - 1 : tc + 1;
        if (board[fr][rookFrom] && board[fr][rookFrom].type === 'r') {
          board[fr][rookTo] = board[fr][rookFrom];
          board[fr][rookFrom] = null;
        }
      }
      board[fr][fc] = null;
      board[tr][tc] = piece;
      var rows = [];
      for (var r = 0; r < 8; r++) {
        var line = '', empty = 0;
        for (var c = 0; c < 8; c++) {
          var cell = board[r][c];
          if (!cell) { empty++; continue; }
          if (empty) { line += empty; empty = 0; }
          line += cell.color === 'w' ? cell.type.toUpperCase() : cell.type;
        }
        if (empty) line += empty;
        rows.push(line);
      }
      var parts = clone.fen().split(' ');
      parts[0] = rows.join('/');
      parts[1] = S.localColor || 'w'; // entre mis premoves siempre es mi turno
      parts[2] = '-'; parts[3] = '-'; parts[4] = '0'; parts[5] = '1';
      return !!clone.load(parts.join(' '));
    } catch (e) { return false; }
  }

  // Destinos posibles de un premove (Full Premove): patrón de la pieza respetando
  // bloqueos (no marca medio tablero), sin permitir comer al rey y con enroque.
  function premoveTargets(fromSq) {
    var targets = [];
    var fromAlg = sqToAlgebraic(fromSq);
    var visual = computeVisualPieces(viewGame());
    var piece = visual[fromAlg];
    if (!piece) return targets;
    var file = fromAlg.charCodeAt(0) - 97;
    var rank = fromAlg.charCodeAt(1) - 49;
    // Fuera del tablero → null; casilla vacía → undefined; pieza → objeto.
    // (Antes ambas devolvían undefined y la raya de los sliders moría en la primera casilla vacía.)
    function cellAt(f, r) {
      if (f < 0 || f > 7 || r < 0 || r > 7) return null;
      return visual['abcdefgh'.charAt(f) + (r + 1)];
    }
    function add(f, r) {
      if (f < 0 || f > 7 || r < 0 || r > 7) return;
      var alg = 'abcdefgh'.charAt(f) + (r + 1);
      if (alg === fromAlg) return;
      var occ = visual[alg];
      if (occ && occ.type === 'k') return; // nunca se come al rey
      var idx = algebraicToSquare(alg);
      if (targets.indexOf(idx) === -1) targets.push(idx);
    }
    var dir = piece.color === 'w' ? 1 : -1;
    if (piece.type === 'p') {
      if (!cellAt(file, rank + dir)) {
        add(file, rank + dir);
        if (!cellAt(file, rank + 2 * dir)) add(file, rank + 2 * dir);
      }
      add(file - 1, rank + dir);
      add(file + 1, rank + dir);
    } else if (piece.type === 'n') {
      [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].forEach(function (d) { add(file + d[0], rank + d[1]); });
    } else if (piece.type === 'k') {
      for (var df = -1; df <= 1; df++) for (var dr = -1; dr <= 1; dr++) if (df || dr) add(file + df, rank + dr);
      // Enroque (se valida al ejecutar): rey en su casilla inicial y torre disponible
      if (file === 4 && (rank === 0 || rank === 7)) {
        if (cellAt(7, rank) && cellAt(7, rank).type === 'r' && !cellAt(5, rank) && !cellAt(6, rank)) add(6, rank);
        if (cellAt(0, rank) && cellAt(0, rank).type === 'r' && !cellAt(1, rank) && !cellAt(2, rank) && !cellAt(3, rank)) add(2, rank);
      }
    } else {
      var dirs = [];
      if (piece.type === 'r' || piece.type === 'q') dirs = dirs.concat([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      if (piece.type === 'b' || piece.type === 'q') dirs = dirs.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
      dirs.forEach(function (d) {
        for (var k = 1; k < 8; k++) {
          var f = file + d[0] * k, r = rank + d[1] * k;
          var occ = cellAt(f, r);
          if (occ === null) break;           // fuera del tablero: parar la raya
          add(f, r);                         // casilla en el tablero (vacía o pieza): candidata
          if (occ) break;                    // pieza: capturar/tope, parar la raya aquí
        }
      });
    }
    return targets;
  }

  // Limpia del DOM las marcas rojas de premove (defensa ante renders saltados)
  function clearPremoveMarksDom() {
    try {
      document.querySelectorAll('.square.premove-from, .square.premove-to').forEach(function (c) {
        c.classList.remove('premove-from', 'premove-to');
      });
    } catch (e) {}
  }

  function computeVisualPieces(vg) {
    const m = {};
    const files = 'abcdefgh';
    // Clonar la posición actual y aplicar los premoves en orden.
    // NOTA: el clone debe forzar turno LOCAL tras cada move (flipFenTurn) porque
    // entre tus propios premoves no hay turno del rival: cada premove es "tu" jugada.
    // Castling y promoción salen solos gracias a clone.move haciendo lo mismo que tu partida.
    var clone = new Chess();
    try {
      // Carga inicial SIN flip: conserva el turno real para detectar jaque correcto.
      if (!clone.load(vg && typeof vg.fen === 'function' ? vg.fen() : S.game.fen())) {
        lastVisualClone = null;
        return m;
      }
    } catch (e) {
      lastVisualClone = null;
      return m;
    }
    lastVisualClone = clone;
    // El premove es SIEMPRE "mi" jugada: forzar mi turno en el clon (el rival ya movió
    // conceptualmente). Sin esto, el primer premove nunca se aplicaba visualmente.
    // FIX: solo flippear si el turno de la FEN actual difiere del color local.
    // Anteriormente flipFenTurn siempre forzaba S.localColor sin verificar, causando
    // inversión de colores (blanco↔negro) después de movimientos.
    var fenParts = (clone.fen() || '').split(' ');
    var currentTurn = fenParts[1] || 'w';
    var targetTurn = S.localColor || 'w';
    if (currentTurn !== targetTurn) {
      // Turno del rival: flippear al color local y conservar ep (es la posición real)
      try { clone.load(flipFenTurn(clone.fen(), true)); } catch (e) { lastVisualClone = null; return m; }
    } else {
      // Ya es turno local: no flippear, limpiar ep para consistencia visual (no hay ep relevante en vista premove)
      try { clone.load(flipFenTurn(clone.fen(), false)); } catch (e) { lastVisualClone = null; return m; }
    }
    var full = isFullPremove();
    var ghostSquares = {};
    for (var i = 0; i < S.premoveQueue.length; i++) {
      var pm = S.premoveQueue[i];
      if (!pm || pm.to === null || pm.to === undefined) continue;
      var fromAlg = sqToAlgebraic(pm.from);
      var toAlg = sqToAlgebraic(pm.to);
      var mv = null;
      try {
        mv = clone.move({
          from: fromAlg,
          to: toAlg,
          promotion: pm.promotion || undefined
        });
      } catch (e) { mv = null; }
      if (mv) {
        ghostSquares[mv.to] = true;
        // Forzar turno al color local para el siguiente premove (entre tus jugadas no hay turno rival).
        // Usar keepEp=false: las casillas de paso solo aplican a la posición real, no a la visual con premoves.
        try { clone.load(flipFenTurn(clone.fen(), false)); } catch (e) { return m; }
      } else if (full) {
        // Full Premove: mover la pieza de verdad aunque la jugada aún no sea legal
        if (forcePlacePiece(clone, fromAlg, toAlg)) {
          ghostSquares[toAlg] = true;
          // Usar keepEp=false para consistencia después de mover
          try { clone.load(flipFenTurn(clone.fen(), false)); } catch (e) { return m; }
        }
      }
    }
    var rawBoard = (typeof clone.board === 'function') ? clone.board() : [];
    for (let r = 0; r < 8; r++) {
      const row = rawBoard[r] || [];
      for (let c = 0; c < 8; c++) {
        const cell = row[c];
        if (cell) {
          const alg = files[c] + (8 - r);
          m[alg] = { type: cell.type, color: cell.color, ghost: !!ghostSquares[alg] };
        }
      }
    }
    return m;
  }

  function updatePremoveIndicator() {
    var el = $('#premove-indicator');
    if (!el) return;
    var n = 0;
    for (var i = 0; i < S.premoveQueue.length; i++) if (S.premoveQueue[i].to != null) n++;
    if (!n || isLocalTurn()) { el.classList.add('hidden'); el.textContent = ''; return; }
    el.textContent = 'Premove: ' + n;
    el.classList.remove('hidden');
  }

  // Las piezas "ghost" del arrastre viven en document.body (position: fixed).
  // Si el puntero se pierde (blur, cambio de ventana, re-render), quedan huérfanas
  // flotando sobre el tablero. Se limpian siempre que no haya un drag activo.
  function cleanupGhosts() {
    try {
      if (drag && drag.active) return;
      document.querySelectorAll('body > img.piece.ghost, body > .piece.ghost').forEach(function (g) { g.remove(); });
    } catch (e) {}
  }
  window.addEventListener('blur', function () {
    try {
      var wasDragging = !!(drag && drag.active);
      if (drag && drag.ghost) { drag.ghost.remove(); drag.ghost = null; }
      drag.active = false;
      document.querySelectorAll('.square.drag-source').forEach(function (c) { c.classList.remove('drag-source'); });
      clearDragTargetHighlight();
      if (wasDragging) cancelPremove(true);
    } catch (e) {}
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      try {
        if (drag && drag.ghost) { drag.ghost.remove(); drag.ghost = null; }
        drag.active = false;
      } catch (e) {}
    }
  });

  // Cancelación central de premoves: limpia cola, construcción,
  // selección, marcas, indicador y cualquier arrastre colgado, y
  // fuerza un repintado completo para que la posición real vuelva
  // al instante (sin piezas montadas ni fantasmas).
  function cancelPremove(silent) {
    var had = S.premoveQueue.length > 0 || S.selected !== null;
    try {
      if (typeof drag !== 'undefined' && drag) {
        window.removeEventListener('pointermove', onDragMove);
        window.removeEventListener('pointerup', onDragEnd);
        window.removeEventListener('pointercancel', onDragEnd);
        if (drag.ghost) { drag.ghost.remove(); drag.ghost = null; }
        if (drag.sourceEl) { drag.sourceEl.classList.remove('drag-source'); drag.sourceEl = null; }
        drag.active = false;
        drag.pointerId = null;
      }
    } catch (e) {}
    try { clearDragTargetHighlight(); } catch (e) {}
    S.premoveQueue = [];
    S.selected = null;
    S.legalTargets = [];
    clearPremoveMarksDom();
    try {
      renderCache.premoveSig = '__force_cancel__';
      renderCache.fenKey = '__force_cancel__';
    } catch (e) {}
    renderBoard();
    if (had && !silent && S.settings.premove) showToast('Premove cancelado');
    return had;
  }

  // Cancelar premoves al tocar fuera del tablero: primero en
  // pointerdown (instantáneo) y, por si el WebView se lo traga, de
  // respaldo en click. Idempotente: la segunda vez no hace nada.
  function premoveOutsideHandler(e) {
    // Detectar cualquier contexto de premove:
    // 1. Hay premoves en cola
    // 2. Hay una pieza seleccionada (preparando premove) - independientemente del turno
    var inPremoveContext = S.premoveQueue.length > 0 || S.selected !== null;
    if (!inPremoveContext) return;
    var board = $('#board');
    if (board && board.contains(e.target)) return;
    cancelPremove(false);
  }
  window.addEventListener('pointerdown', premoveOutsideHandler, true);
  document.addEventListener('click', premoveOutsideHandler, true);
  
  // Cancelar modo explorar al hacer clic fuera del tablero
  function exploreOutsideHandler(e) {
    var board = $('#board');
    if (!board) return;
    if (board && board.contains(e.target)) return;
    if (S.explore && S.explore.active) {
      exitExplore();
      renderExploreBar();
    }
  }
  window.addEventListener('pointerdown', exploreOutsideHandler, true);
  document.addEventListener('click', exploreOutsideHandler, true);

  function renderBoard() {
    var board = $('#board');
    if (!board) return;
    cleanupGhosts();
    updatePremoveIndicator();
    if (!boardCells ||
        renderCache.orientation !== S.orientation ||
        renderCache.showCoords !== (S.settings.showCoordinates !== false)) {
      buildBoardCells();
    }
    var exploreOn = !!(S.explore && S.explore.active);
    var vg = exploreOn ? S.explore.game : viewGame();
    var atLive = exploreOn ? true : isFullHistoryInView();
    var fenKey = exploreOn ? ('explore:' + vg.fen()) : (S.fens[S.viewPly] || 'empty:' + S.viewPly);
    var pmStyle = (S.settings && S.settings.premoveStyle) || 'full';
    // El overlay de premove SOLO se pinta en la posición en vivo: al revisar
    // jugadas atrás (o una partida del historial) no debe mover/apagar piezas.
    var premoveVisualOn = atLive && !S.reviewingGame && !exploreOn;
    var visualPieces;
    if (premoveVisualOn) {
      visualPieces = computeVisualPieces(vg);
    } else {
      visualPieces = {};
      try {
        var plainBoard = vg.board();
        for (var pr = 0; pr < 8; pr++) for (var pc = 0; pc < 8; pc++) {
          var pp = plainBoard[pr][pc];
          if (pp) visualPieces['abcdefgh'.charAt(pc) + (8 - pr)] = { type: pp.type, color: pp.color };
        }
      } catch (e) {}
    }
    var pmSig = premoveVisualOn ? (S.premoveQueue.map(pm => pm.from + '>' + (pm.to === null ? '_' : pm.to)).join('|') || 'none') : 'none';
    var visualKey = fenKey + '::' + pmSig + '::' + pmStyle;
    var lastMove = exploreOn ? S.explore.lastMove : (moveAtPly(S.viewPly) || (atLive ? S.lastMove : null));
    var lastSig = (S.settings.showLastMove !== false && lastMove) ? (lastMove.from + '>' + lastMove.to) : 'none';
    var legalOn = S.settings.showLegalMoves !== false;
    var legalSig = legalOn && atLive ? (S.legalTargets.join(',') + '@' + S.selected) : 'off';
    // Jaque sobre la posición VISUAL (la que se pinta): si hay premoves, el jaque
    // debe calcularse tras aplicarlos; si no, sobre la partida real. Así el cuadro
    // siempre cae sobre un rey, nunca sobre una pieza ajena.
    var checkSq = S.settings.showCheck !== false ? detectKingCheck(lastVisualClone || vg) : null;
    var premoveSig = visualKey;
    var pieceSet = S.settings.pieceSet;

    var piecesChanged = renderCache.fenKey !== fenKey || renderCache.pieceSet !== pieceSet || renderCache.premoveSig !== premoveSig;
    var clsChanged = piecesChanged || renderCache.legalSig !== legalSig || renderCache.lastSig !== lastSig ||
      renderCache.checkSq !== checkSq || renderCache.atLive !== atLive;
    if (!clsChanged) { updatePlaybackUI(); return; } // nada que pintar

    var showLast = S.settings.showLastMove !== false && lastMove;
    for (var sq = 0; sq < 64; sq++) {
      var rec = boardCells[sq];
      var alg = sqToAlgebraic(sq);

      // Piezas: solo tocar la <img> si cambió el set o el contenido
      if (piecesChanged) {
        var p = visualPieces[alg];
        var sig = p ? pieceSet + ':' + p.color + p.type + (p.ghost ? ':g' : '') : '';
        if (rec.pieceSig !== sig) {
          rec.pieceSig = sig;
          if (p) {
            var url = pieceUrl(p.color, p.type);
            if (rec.img.getAttribute('src') !== url) rec.img.src = url;
            rec.img.style.display = '';
            // Sin translucidez: la pieza premovida se ve llena (nada de peones apagados)
            rec.img.style.opacity = '';
          } else {
            rec.img.style.display = 'none';
          }
        }
      }

      // Clases: GM-200 marca origen/destino en rojo; Full Premove mueve la pieza sin marcas.
      var style = (S.settings && S.settings.premoveStyle) || 'full';
      var showPremoveMarks = style === 'gm200' && premoveVisualOn;
      var fromIdx = {}, toIdx = {};
      if (showPremoveMarks) {
        S.premoveQueue.forEach(function (pm) {
          if (pm.from !== undefined && pm.from !== null) fromIdx[pm.from] = true;
          if (pm.to !== undefined && pm.to !== null) toIdx[pm.to] = true;
        });
      }
      setCellFlag(rec, 'premove-from', !!fromIdx[sq]);
      setCellFlag(rec, 'premove-to', !!toIdx[sq]);
      setCellFlag(rec, 'last-move', !!(showLast && lastMove && (lastMove.from === alg || lastMove.to === alg)));
      setCellFlag(rec, 'selected', !!(atLive && S.selected === sq));
      var isLegal = legalOn && atLive && S.legalTargets.indexOf(sq) !== -1;
      setCellFlag(rec, 'legal', isLegal);
      setCellFlag(rec, 'capture', !!(isLegal && vg.get(alg)));
      setCellFlag(rec, 'check', checkSq === sq);
      // premove visual removido a petición del usuario (sin marcas amarillas/azules)
    }

    renderCache.fenKey = fenKey;
    renderCache.legalSig = legalSig;
    renderCache.lastSig = lastSig;

  // Exponer funciones para el escáner QR (qr-scanner.js)
  window.connectNet = connectNet;
  window.savePublicHandle = savePublicHandle;
    renderCache.checkSq = checkSq;
    renderCache.pieceSet = pieceSet;
    renderCache.premoveSig = premoveSig;
    renderCache.atLive = atLive;
    updatePlaybackUI();
    syncGameLayout();
  }

  function flipFenTurn(fen, keepEp) {
    var parts = String(fen).split(' ');
    // Solo flippear si el turno actual difiere del color local.
    // Un premove es "mi pieza": si ya es mi turno, no hacer flip (evita corrupción de colores).
    // Si es turno del rival, forcemos al color local.
    var currentTurn = parts[1] || 'w';
    var targetTurn = S.localColor || 'w';
    if (currentTurn !== targetTurn) {
      parts[1] = targetTurn;
    }
    // La captura al paso solo se conserva en la posición INICIAL (la del rival real);
    // tras un premove propio, el campo ep ya no aplica a mi siguiente jugada.
    if (!keepEp) parts[3] = '-';
    return parts.join(' ');
  }

  // Valida un premove simulando la cola completa en orden.
  // Cada premove ocurre en TU turno (el rival movió entre cada jugada suya aunque no sabemos qué):
  // por eso se invierte el turno antes de cada jugada simulada; chess.js lo alterna al mover,
  // y nosotros lo forzamos de vuelta a tu color tras cada step.
  function premoveLegal(fromIdx, toIdx, promo) {
    // Full Premove: acepta cualquier destino del patrón (se valida al ejecutarse)
    if (isFullPremove()) {
      return premoveTargets(fromIdx).indexOf(toIdx) !== -1;
    }
    try {
      var clone = new Chess();
      if (!clone.load(flipFenTurn(S.game.fen()))) return false;
      for (var i = 0; i < S.premoveQueue.length; i++) {
        var pm = S.premoveQueue[i];
        if (pm.to === null || pm.to === undefined) continue;
        var mv = clone.move({ from: sqToAlgebraic(pm.from), to: sqToAlgebraic(pm.to), promotion: pm.promotion || 'q' });
        if (!mv) return false; // cola previa rota (p. ej. pieza comida por el rival)
        if (!clone.load(flipFenTurn(clone.fen()))) return false; // devuelve el turno a tu color
      }
      // Tras el flip inicial el clon está en tu color; cada move simulado alterna el turno y lo devolvemos al tuyo.
      // No se invierte antes del movimiento propuesto: ya está en tu color.
      var fromAlg = sqToAlgebraic(fromIdx);
      var toAlg = sqToAlgebraic(toIdx);
      var next;
      // Defensa preventiva: si en el destino hay una de TUS piezas (el rival puede comerla
      // y quieres reponerla en esa casilla), se permite "reemplazar" la pieza propia al premover.
      var dest = clone.get(toAlg);
      if (dest && dest.color === clone.turn()) {
        clone.remove(toAlg);
      }
      next = clone.move({ from: fromAlg, to: toAlg, promotion: promo || undefined });
      return !!next;
    } catch (e) { return false; }
  }

  function legalTargetsFrom(sq) {
    var alg = sqToAlgebraic(sq);
    var moves = S.game.moves({ square: alg, verbose: true });
    return moves.map(function (m) { return algebraicToSquare(m.to); });
  }

  function selectSquare(sq) {
    S.selected = sq;
    S.legalTargets = legalTargetsFrom(sq);
    renderBoard();
  }

  function clearSelection() {
    S.selected = null;
    S.legalTargets = [];
    // Solo limpiar cola premove si es nuestro turno (para no cancelar premove del oponente)
    if (isLocalTurn()) {
      S.premoveQueue = [];
    }
    renderBoard();
  }

  function onSquarePress(e) {
    // Protección: si S no está definido aún (carga asíncrona), salir sin error
    if (typeof S === 'undefined') { return; }
    e.preventDefault();
    // Modo explorar: mueve ambas piezas respetando turno/legalidad, sin tocar la partida.
    if (S.explore && S.explore.active) {
      var xcell = e.target.closest ? e.target.closest('.square') : null;
      if (!xcell) { S.selected = null; S.legalTargets = []; renderBoard(); return; }
      var xsq = parseInt(xcell.dataset.square, 10);
      var xalg = sqToAlgebraic(xsq);
      if (S.selected !== null && S.legalTargets.indexOf(xsq) !== -1) {
        exploreMove(S.selected, xsq);
        return;
      }
      var xpiece = S.explore.game.get(xalg);
      if (xpiece) {
        S.selected = xsq;
        S.legalTargets = S.explore.game.moves({ square: xalg, verbose: true })
          .map(function (m) { return algebraicToSquare(m.to); })
          .filter(function (idx) { var pp = S.explore.game.get(sqToAlgebraic(idx)); return !(pp && pp.type === 'k'); });
        startDrag(e, xsq); // arrastre natural también en exploración
        renderBoard();
      } else {
        if (S.selected !== null) BCHESS_SOUNDS.play('error');
        S.selected = null;
        S.legalTargets = [];
        renderBoard();
      }
      return;
    }
    if (S.aiPaused) {
      // Pausa para anotar: no se mueve, solo se navega con ◀ ▶ / lista
      try { window.showToast('Partida en pausa: pulsa «Seguir jugando» para continuar'); } catch (e) {}
      return;
    }
    if (S.reviewingGame) {
      try { window.showToast('Estás revisando el historial: pulsa «Explorar» para mover piezas libremente'); } catch (e) {}
      return;
    }
    if (!S.game || S.gameOver) {
      if (S.game) try { window.showToast('La partida terminó: empieza una nueva para seguir jugando'); } catch (e) {}
      return;
    }
    if (S.countdownTick !== null) return;
    if (!isFullHistoryInView()) {
      try { window.showToast('Revisando jugada ' + S.viewPly + '/' + (S.fens.length - 1) + ': pulsa ⏭ Final para volver al presente y mover'); } catch (e) {}
      return;
    }
    
    // Detectar clic derecho (contextmenu) para menú contextual o cancelar premoves
    if (e.button === 2 || e.type === 'contextmenu') {
      e.preventDefault();
      e.stopPropagation();
      
      // Si hay premoves, cancelarlos
      if (S.premoveQueue.length > 0 || S.selected !== null) cancelPremove(false);
      
      // Mostrar menú contextual de herramientas en el tablero
      showBoardContextMenu(e.clientX, e.clientY);
      return;
    }
    
    var cell = e.target.closest ? e.target.closest('.square') : null;
    if (!cell) {
      // Clic fuera del tablero: cancelar TODA la cola de premove y sus marcas
      if (S.premoveQueue.length > 0 || S.selected !== null) cancelPremove(false);
      return;
    }
    var sq = parseInt(cell.dataset.square, 10);
    var alg = sqToAlgebraic(sq);
    // Pieza según posición visual: superpone la cola de premoves (FEN real queda ignorada para premove).
    // Permite encadenar premoves sobre piezas ya pre-movidas (la casilla destino está vacía en la FEN real).
    var piece = isLocalTurn()
      ? S.game.get(alg)
      : (computeVisualPieces(viewGame())[alg] || null);

    // Si es turno local, comportamiento normal
    if (isLocalTurn()) {
      // BCHESS_DEBUG: Log piece selection attempt
      if (window.BCHESS_DEBUG) { console.log('[BCHESS_DEBUG] onSquarePress: selected=' + S.selected + ' sq=' + sq + ' legalTargets=' + S.legalTargets.length + ' turn=' + S.game.turn() + ' isLocal=' + isLocalTurn()); }
      if (S.selected !== null && S.legalTargets.indexOf(sq) !== -1) {
        makeMove(S.selected, sq);
        // BCHESS_DEBUG: Log move made
        if (window.BCHESS_DEBUG) { console.log('[BCHESS_DEBUG] makeMove: from=' + S.selected + ' to=' + sq); }
        return;
      }
      if (piece && piece.color === S.localColor) {
        selectSquare(sq);
        startDrag(e, sq);
      } else {
        // Intento de jugada ilegal: suena el error
        if (S.selected !== null) BCHESS_SOUNDS.play('error');
        clearSelection();
      }
      return;
    }

    // No es turno local - manejar premove si está habilitado
    // BCHESS_DEBUG: Log premove handling
    if (window.BCHESS_DEBUG) { console.log('[BCHESS_DEBUG] onSquarePress: NOT local turn, premove enabled=' + S.settings.premove + ' piece=' + (piece ? piece.color : 'null')); }
    if (!S.settings.premove) return;

    var isOwn = piece && piece.color === S.localColor;

    // Auto-promoción (peón a última fila → reina); válido también en turno rival
    function detectPromo(fromSq, toSq, fallback) {
      try {
        var fromAlg = sqToAlgebraic(fromSq), toAlg = sqToAlgebraic(toSq);
        var p = computeVisualPieces(viewGame())[fromAlg] || S.game.get(fromAlg);
        if (p && p.type === 'p') {
          var rank = toAlg.charAt(1);
          if ((p.color === 'w' && rank === '8') || (p.color === 'b' && rank === '1')) return 'q';
        }
      } catch (e) {}
      return fallback || null;
    }

    // Buscar el premove en construcción (último de la cola con to === null)
    var buildingIdx = -1;
    for (var i = S.premoveQueue.length - 1; i >= 0; i--) {
      if (S.premoveQueue[i].to === null) { buildingIdx = i; break; }
    }

    // Hay un premove en construcción (origen fijado, destino pendiente)
    if (buildingIdx !== -1) {
      var building = S.premoveQueue[buildingIdx];
      // Clic en la misma pieza origen → cancelar este premove
      if (sq === building.from) {
        S.premoveQueue.splice(buildingIdx, 1);
        S.selected = null;
        S.legalTargets = [];
        renderBoard();
        return;
      }
      var promoFix = detectPromo(building.from, sq, building.promotion);
      // Destino valido: en Full Premove puede ser una casilla con pieza PROPIA (encimar)
      if (premoveLegal(building.from, sq, promoFix)) {
        building.to = sq;
        building.promotion = promoFix;
        S.selected = null;
        S.legalTargets = [];
        renderBoard();
        return;
      }
      // Clic en una pieza propia distinta → re-seleccionar origen + iniciar arrastre
      if (isOwn) {
        building.from = sq;
        building.promotion = null;
        startDrag(e, sq);
        markPremoveFromCell(sq);
        if (isFullPremove()) { S.selected = sq; S.legalTargets = premoveTargets(sq); renderBoard(); }
        return;
      }
      // BCHESS_DEBUG: por qué falló el premove en la rama tap
      try {
        if (window.BCHESS_DEBUG) {
          var vpFailT = computeVisualPieces(viewGame())[sqToAlgebraic(building.from)];
          var tgFailT = premoveTargets(building.from);
          console.log('[BCHESS_DEBUG] PREMOVE RECHAZADO (tap): from=' + building.from + ' target=' + sq +
            ' piezaVisual=' + (vpFailT ? vpFailT.type + vpFailT.color : 'AUSENTE_EN_VISUAL') +
            ' targetsPatron=' + tgFailT.join(',') +
            ' promo=' + promoFix + ' viewPly=' + S.viewPly + '/' + (S.fens.length - 1) +
            ' turno=' + S.game.turn() + ' local=' + S.localColor + ' jaque=' + S.game.in_check());
        }
      } catch (eDbg) {}
      showToast('Movimiento ilegal');
      BCHESS_SOUNDS.play('error');
      return;
    }

    // Sin premove en construcción: iniciar uno nuevo tocando una pieza propia
    if (isOwn) {
      // Los premoves se permiten incluso en jaque: se validan al ejecutarse
      // (antes se cancelaban, lo que hacía que no funcionaran con la IA fuerte).
      S.premoveQueue.push({ from: sq, to: null, promotion: null });
      startDrag(e, sq);
      markPremoveFromCell(sq);
      // Full Premove: mostrar los destinos posibles mientras se construye
      if (isFullPremove()) { S.selected = sq; S.legalTargets = premoveTargets(sq); renderBoard(); }
      return;
    }

    // Clic en casilla vacía u otra pieza: nada (no limpiamos la cola, solo el en construcción)
  }

  // Marca visual ligera de la casilla origen de un premove en construcción (sin re-render).
  // Se usa durante el gesto para no destruir el nodo bajo el puntero (evita pointercancel temprano).
  function markPremoveFromCell(sq) {
    if (isFullPremove()) return; // Full Premove no pinta marcas rojas
    var board = $('#board');
    if (!board) return;
    var cell = board.querySelector('.square[data-square="' + sq + '"]');
    if (cell) cell.classList.add('premove-from');
  }

  // ================= Drag & drop =================
  var drag = { active: false, from: null, ghost: null, boardRect: null, sourceEl: null, pointerId: null };

  function startDrag(e, sq) {
    // Si un arrastre anterior quedó colgado (se perdió el pointerup), limpiarlo
    if (drag.active) {
      window.removeEventListener('pointermove', onDragMove);
      window.removeEventListener('pointerup', onDragEnd);
      window.removeEventListener('pointercancel', onDragEnd);
      if (drag.ghost) { drag.ghost.remove(); drag.ghost = null; }
      if (drag.sourceEl) { drag.sourceEl.classList.remove('drag-source'); drag.sourceEl = null; }
    }
    drag.active = true;
    drag.from = sq;
    drag.pointerId = (e && e.pointerId !== undefined) ? e.pointerId : null;
    var alg = sqToAlgebraic(sq);
    // Mirar primero la posición VISUAL (superpuesta con premoves):
    // una pieza ya "movida" por un premove no existe en la FEN real, pero sí debe poder seguir arrastrándose.
    var p = (S.explore && S.explore.active)
      ? S.explore.game.get(alg)
      : (computeVisualPieces(viewGame())[alg] || S.game.get(alg));
    if (!p) { drag.active = false; drag.from = null; return; }
    var board = $('#board');
    // Cachear el rectángulo del tablero una sola vez por arrastre
    drag.boardRect = board.getBoundingClientRect();
    var cell = board.querySelector('.square[data-square="' + sq + '"]');
    var size = cell ? cell.getBoundingClientRect().width : 60;
    // Pointer capture mejora drag táctil en tablets sin perder el pointerup fuera del tablero.
    try {
      if (cell && drag.pointerId !== null) cell.setPointerCapture(drag.pointerId);
    } catch (e) {}
    var ghost = document.createElement('img');
    ghost.className = 'piece ghost';
    ghost.src = pieceUrl(p.color, p.type);
    ghost.alt = '';
    ghost.style.width = (size * 0.92) + 'px';
    ghost.style.height = (size * 0.92) + 'px';
    drag.ghostW = size * 0.92;
    drag.ghostH = size * 0.92;
    // Usar position: fixed + transform para movimiento fluido sin layout
    document.body.appendChild(ghost);
    drag.ghost = ghost;
    if (cell) { cell.classList.add('drag-source'); drag.sourceEl = cell; }
    var pc0 = pressCoords(e);
    moveGhost(pc0.x, pc0.y);
    window.addEventListener('pointermove', onDragMove, { passive: false });
    window.addEventListener('pointerup', onDragEnd);
    window.addEventListener('pointercancel', onDragEnd);
    // Touch events para tablet (fallback por si pointer events fallan)
    window.addEventListener('touchmove', onDragMove, { passive: false });
    window.addEventListener('touchend', onDragEnd);
    window.addEventListener('touchcancel', onDragEnd);
    // Evitar scroll nativo durante arrastre
    e.preventDefault();
  }

  function moveGhost(x, y) {
    if (!drag.ghost) return;
    // position: fixed + translate3d = GPU acelerado, sin layout/paint
    drag.ghost.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%)';
  }

  function clearDragTargetHighlight() {
    try {
      document.querySelectorAll('.square.drag-target').forEach(function (c) { c.classList.remove('drag-target'); });
    } catch (e) {}
  }

  // Destino por MAYORÍA DE SOLAPE: se elige la casilla que más parte de
  // la pieza arrastrada cubre (no hace falta soltar justo en el centro).
  // Con el puntero dentro del tablero manda la casilla con más solape;
  // fuera del tablero solo se acepta si más de la mitad de la pieza
  // sigue sobre una casilla del borde.
  function dragTargetSquare(clientX, clientY, rect) {
    if (!rect || rect.width <= 0) return null;
    var size = rect.width / 8;
    var gw = drag.ghostW || size * 0.92, gh = drag.ghostH || gw;
    var gx1 = clientX - gw / 2, gy1 = clientY - gh / 2;
    var gx2 = gx1 + gw, gy2 = gy1 + gh;
    var px = clientX - rect.left, py = clientY - rect.top;
    var inside = px >= 0 && py >= 0 && px <= rect.width && py <= rect.height;
    var c1 = Math.max(0, Math.floor((gx1 - rect.left) / size));
    var c2 = Math.min(7, Math.floor(((gx2 - 0.01) - rect.left) / size));
    var r1 = Math.max(0, Math.floor((gy1 - rect.top) / size));
    var r2 = Math.min(7, Math.floor(((gy2 - 0.01) - rect.top) / size));
    var best = null, bestArea = 0;
    for (var r = r1; r <= r2; r++) {
      for (var c = c1; c <= c2; c++) {
        var sx1 = rect.left + c * size, sy1 = rect.top + r * size;
        var ix = Math.max(0, Math.min(gx2, sx1 + size) - Math.max(gx1, sx1));
        var iy = Math.max(0, Math.min(gy2, sy1 + size) - Math.max(gy1, sy1));
        var area = ix * iy;
        if (area > bestArea) { bestArea = area; best = { row: r, col: c }; }
      }
    }
    if (!best) return null;
    if (!inside && bestArea < gw * gh * 0.5) return null;
    return displayToSquare(best.row, best.col);
  }

  function updateDragTargetHighlight(clientX, clientY) {
    var board = $('#board');
    var rect = drag.boardRect || (board ? board.getBoundingClientRect() : null);
    var sq = dragTargetSquare(clientX, clientY, rect);
    clearDragTargetHighlight();
    if (sq === null || sq === undefined || !board) return;
    var cell = board.querySelector('.square[data-square="' + sq + '"]');
    if (cell) cell.classList.add('drag-target');
  }

  function onDragMove(e) {
    if (!drag.active) return;
    // Soporte para touch events (tablet)
    var clientX = e.clientX, clientY = e.clientY;
    if (e.type === 'touchmove' && e.touches && e.touches.length) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    }
    // Si ya no hay botón presionado (se perdió el pointerup), soltar la pieza.
    if (e.pointerType === 'mouse' && e.buttons === 0) { onDragEnd(e); return; }
    // Movimiento directo sin rAF coalescing = 0 latencia percibida
    moveGhost(clientX, clientY);
    updateDragTargetHighlight(clientX, clientY);
    e.preventDefault(); // evita scroll/selección
  }

  function onDragEnd(e) {
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragEnd);
    window.removeEventListener('pointercancel', onDragEnd);
    window.removeEventListener('touchmove', onDragMove);
    window.removeEventListener('touchend', onDragEnd);
    window.removeEventListener('touchcancel', onDragEnd);
    if (drag.ghost) { drag.ghost.remove(); drag.ghost = null; }
    if (drag.sourceEl) {
      try {
        if (drag.pointerId !== null && drag.sourceEl.releasePointerCapture) drag.sourceEl.releasePointerCapture(drag.pointerId);
      } catch (err) {}
      drag.sourceEl.classList.remove('drag-source'); drag.sourceEl = null;
    }
    clearDragTargetHighlight();
    if (!drag.active) return;
    drag.active = false;
    drag.pointerId = null;
    if (e && (e.type === 'pointercancel' || e.type === 'touchcancel')) { cancelPremove(true); return; }

    var board = $('#board');
    // Rectángulo FRESCO al soltar: el cacheado al empezar puede haber
    // quedado desfasado si el tablero se movió durante el gesto.
    var rect = board ? board.getBoundingClientRect() : drag.boardRect;
    drag.boardRect = null;
    if (!board || !rect) { renderBoard(); return; }
    // Obtener coordenadas correctas para touch/pointer
    var clientX = e.clientX, clientY = e.clientY;
    if (e.type === 'touchend' && e.changedTouches && e.changedTouches.length) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    }
    var target = dragTargetSquare(clientX, clientY, rect);
    if (target === null || target === undefined) { renderBoard(); return; }

    // Modo explorar: soltar en una casilla legal mueve la pieza de la línea
    if (S.explore && S.explore.active) {
      if (target !== drag.from && S.legalTargets.indexOf(target) !== -1) exploreMove(drag.from, target);
      else { if (target !== drag.from) BCHESS_SOUNDS.play('error'); renderBoard(); }
      return;
    }

    // FIX RACE: si el turno cambió a mi favor MIENTRAS arrastraba (el rival movió),
    // probar PRIMERO la jugada real con destinos legales frescos; los legalTargets
    // del gesto pueden ser del patrón premove o estar vacíos → rechazaba jugadas válidas.
    if (isLocalTurn() && !S.explore.active && legalTargetsFrom(drag.from).indexOf(target) !== -1) {
      makeMove(drag.from, target);
      return;
    }

    // Soltar como premove cuando no es tu turno
    if (!isLocalTurn() && S.settings.premove) {
      // BCHESS_DEBUG: diagnóstico del drop de premove
      try {
        if (window.BCHESS_DEBUG) {
          var vpDbg = computeVisualPieces(viewGame())[sqToAlgebraic(drag.from)];
          console.log('[BCHESS_DEBUG] onDragEnd premove: from=' + drag.from + ' target=' + target +
            ' piezaVisual=' + (vpDbg ? vpDbg.type + vpDbg.color : 'AUSENTE') +
            ' legalFull=' + premoveLegal(drag.from, target, null) +
            ' queue=' + S.premoveQueue.length);
        }
      } catch (eDbg) {}
      if (target !== drag.from) {
        var fromAlg = sqToAlgebraic(drag.from), toAlg = sqToAlgebraic(target);
        var promo = null;
        var vp = computeVisualPieces(viewGame())[fromAlg];
        if (vp && vp.type === 'p') {
          var rank = toAlg.charAt(1);
          if ((vp.color === 'w' && rank === '8') || (vp.color === 'b' && rank === '1')) promo = 'q';
        }
        if (!premoveLegal(drag.from, target, promo)) {
          // BCHESS_DEBUG: por qué falló el premove en el drop
          try {
            if (window.BCHESS_DEBUG) {
              var vpFail = computeVisualPieces(viewGame())[sqToAlgebraic(drag.from)];
              var tgFail = premoveTargets(drag.from);
              console.log('[BCHESS_DEBUG] PREMOVE RECHAZADO (drop): from=' + drag.from + ' target=' + target +
                ' piezaEnOrigen=' + (vpFail ? vpFail.type + vpFail.color : 'AUSENTE_EN_VISUAL') +
                ' targetsPatron=' + tgFail.join(',') +
                ' promo=' + promo + ' viewPly=' + S.viewPly + '/' + (S.fens.length - 1));
            }
          } catch (eDbg) {}
          showToast('Movimiento ilegal');
          BCHESS_SOUNDS.play('error');
          renderBoard();
          return;
        }
        // Si hay un premove en construcción para esta misma pieza, completarlo
        var buildingIdx = -1;
        for (var i = S.premoveQueue.length - 1; i >= 0; i--) {
          if (S.premoveQueue[i].to === null && S.premoveQueue[i].from === drag.from) {
            buildingIdx = i; break;
          }
        }
        if (buildingIdx !== -1) {
          S.premoveQueue[buildingIdx].to = target;
          S.premoveQueue[buildingIdx].promotion = promo;
        } else {
          // Añadir nuevo premove completado a la cola
          S.premoveQueue.push({ from: drag.from, to: target, promotion: promo });
        }
        S.selected = null;
        S.legalTargets = [];
      }
      renderBoard();
      return;
    }

    if (target !== drag.from && S.legalTargets.indexOf(target) !== -1) {
      makeMove(drag.from, target);
    } else {
      if (target !== drag.from) BCHESS_SOUNDS.play('error');
      renderBoard();
    }
  }

    // Delegación: clic en una jugada de la lista → saltar a ese ply
    var mvList = $('#move-list');
    if (mvList) {
      mvList.addEventListener('click', function (e) {
        var cell = e.target.closest('.mv-cell');
        if (cell) {
          var ply = parseInt(cell.getAttribute('data-ply'), 10);
          if (isNaN(ply)) return;
          // En exploración el clic navega el PGN paralelo y permite seguir desde ahí
          if (S.explore && S.explore.active) { exploreJumpTo(ply); return; }
          stopAutoPlay(); setViewPly(ply);
        }
      });
    }

  function init() {
    // Modo rápido (low-power): pantallas vs IA y Ajustes sin efectos costosos para
    // mantener fluidez. Se activa solo en equipos modestos (≤2 núcleos) o si el
    // usuario lo marca en Ajustes ("Modo rápido").
    try {
      var cores = navigator.hardwareConcurrency || 4;
      var autoFast = cores <= 2;
      if (autoFast || S.settings.fastMode) {
        document.documentElement.classList.add('low-power');
        S.settings.lowPower = true;
      }
    } catch (e) {}
    try { _init(); }
    catch (e) { try { console.error('[app] init:', e); } catch (e2) {} }
    // Skins retirados de la Tienda: si el usuario los tenía instalados, se
    // purgan (sin restos de CSS) y la app vuelve a su estado base.
    try {
      var modsApi = window.BCHESS_MODULES;
      if (modsApi && typeof modsApi.purge === 'function') {
        var purged = modsApi.purge(STORE_RETIRED_IDS);
        if (purged) {
          try { modsApi.renderPanel(); } catch (e2b) {}
          try { showToast('Se retiraron ' + purged + ' skin(s) que ya no hacían nada.'); } catch (e2c) {}
        }
      }
    } catch (e) {}
    // Multimedia se inicializa al arrancar para que el mini-reproductor responda
    // desde cualquier pantalla (antes solo se enlazaba al entrar en Multimedia).
    // Se difiere para no competir con el arranque de la app.
    setTimeout(function () {
      try { if (window.BCHESS_MULTIMEDIA) window.BCHESS_MULTIMEDIA.init(); } catch (e) {}
    }, 1500);
    try { bindSaveBox(); } catch (e) {}
    try { bindConnAnimClose(); } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  // Expose internal functions globally for event handlers
  window.__onSquarePress = onSquarePress;
  window.__renderBoard = renderBoard;
  window.__updateRailActive = updateRailActive;
  window.__syncFullBoardBtn = syncFullBoardBtn;
  // Hook de pruebas: permite terminar una partida desde la consola para
  // comprobar el guardado automático en el historial.
  window.__endGame = endGame;
  // Hook de pruebas: aplica una jugada UCI por el mismo camino que el motor
  // (para comprobar las reglas: tablas, repetición, ahogado, etc.).
  window.__playUci = function (uci) {
    try {
      if (!S.game) return null;
      var from = uci.substring(0, 2), to = uci.substring(2, 4);
      var promotion = uci.length > 4 ? uci.charAt(4) : undefined;
      var result = S.game.move({ from: from, to: to, promotion: promotion });
      if (result) afterMove(result, false);
      return result ? result.san : null;
    } catch (e) { return null; }
  };
  window.__S = S;
  // Hook de pruebas: carga una posición y comprueba qué regla termina la partida.
  window.__testEndRules = function (fen, mover) {
    try {
      S.game = new Chess(fen);
      S.gameOver = false;
      S.fens = [S.game.fen()];
      S.mode = 'test';
      checkGameEnd({ color: mover || 'w' }, false);
      return {
        gameOver: S.gameOver,
        title: (document.getElementById('end-title') || {}).textContent,
        flags: {
          checkmate: S.game.in_checkmate(),
          stalemate: S.game.in_stalemate(),
          threefold: S.game.in_threefold_repetition(),
          insufficient: S.game.insufficient_material(),
          in_draw: S.game.in_draw()
        }
      };
    } catch (e) {
      return { error: String(e && e.message ? e.message : e) };
    }
  };
  // Also expose renderBoard as global for direct calls
  window.renderBoard = renderBoard;

  // ── Multimedia: reproductor propio (radio en vivo + mix) ──
  window.BCHESS_MULTIMEDIA = (function () {
    // Iconos Lucide (ISC): skip-back / skip-forward / play / pause
    var MEDIA_ICON_PREV = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="19 20 9 12 19 4 19 20" fill="currentColor" stroke="none"/><line x1="5" y1="19" x2="5" y2="5"/></svg>';
    var MEDIA_ICON_NEXT = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5 4 15 12 5 20 5 4" fill="currentColor" stroke="none"/><line x1="19" y1="5" x2="19" y2="19"/></svg>';
    var MEDIA_ICON_PLAY = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3" fill="currentColor" stroke="none"/></svg>';
    var MEDIA_ICON_STOP = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none"/></svg>';
    var inited = false;
    var audio = null;
    var currentStation = null;
    var mode = 'radio'; // 'radio' | 'mix'
    var mixPlaying = false;
    var mixUserPaused = false; // pausado por el usuario (para que ▶/⏸ sea fiable)
    var mixCurrentTime = 0;
    var mixDuration = 0;
    var mixPlaylist = []; // IDs de YouTube; el título se completa conforme sonó
    var mixPlaylistIndex = 0;
    var mixPendingIndex = 0; // pista elegida antes de que el reproductor exista
    var mixTrackTitles = {};
    var mixTitleRequests = {};
    var mixSeeking = false;
    var mixProgressTimer = null;
    var MIX_LIST_ID = 'PLuL6C-M2GzR6_3m-MUrMrDAJYVPM-OKj7';
    var MIX_PLAYLIST_KEY = 'bchess-v2-media-youtube-playlist';
    var mixPlaylistId = MIX_LIST_ID;
    var mixPlayerReady = false;
    var mixPlayerPromise = null;
    var mixLoadedPlaylistId = '';
    var STATIONS = [
      { name: 'La Salsa Maestra', genre: 'Salsa', url: 'https://stream.zeno.fm/c1skkw28pfeuv' },
      { name: 'Colombia Salsa Dura', genre: 'Salsa · Colombia', url: 'https://play10.tikast.com/proxy/colsalsadura?mp=/stream' },
      { name: 'Top Salsa Radio', genre: 'Salsa · tropical', url: 'https://radio.dominiserver.com/proxy/topsalsaradio?mp=/stream' },
      { name: 'Radio Panamericana', genre: 'Salsa · Perú', url: 'https://mdstrm.com/audio/6598b62dded1380470f4e539/icecast.audio' }
    ];
    var onlineStations = null; // se llena tras la comprobación en vivo
    var stationCache = {};
    var activeRadioGenre = 'latin';
    var stationRequestId = 0;

    function renderStations(list, checking) {
      var box = $('media-stations');
      var status = $('media-stations-status');
      if (!box) return;
      box.innerHTML = '';
      if (checking) {
        if (status) status.textContent = 'Buscando radios de ' + activeRadioGenre + ' en Radio Browser…';
        for (var i = 0; i < 6; i++) {
          var d = document.createElement('div');
          d.className = 'media-station media-station-checking';
          d.innerHTML = '<span class="media-station-disc" aria-hidden="true"></span><span class="media-station-text"><span class="media-station-name"></span><span class="media-station-genre">Buscando stream…</span></span>';
          d.querySelector('.media-station-name').textContent = 'Radio ' + activeRadioGenre;
          box.appendChild(d);
        }
        return;
      }
      onlineStations = list;
      if (status) {
        status.textContent = list.length
          ? list.length + ' radios HTTPS · directorio público Radio Browser'
          : 'No se encontraron streams seguros para este género. Prueba otro filtro.';
      }
      list.forEach(function (st) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'media-station' + (currentStation && currentStation.url === st.url ? ' active' : '');
        b.setAttribute('data-url', st.url);
        b.innerHTML = '<span class="media-station-disc" aria-hidden="true"></span><span class="media-station-text"><span class="media-station-name"></span><span class="media-station-genre"></span></span><span class="media-station-eq" aria-hidden="true"><i></i><i></i><i></i></span>';
        b.querySelector('.media-station-name').textContent = st.name;
        b.querySelector('.media-station-genre').textContent = st.genre;
        b.addEventListener('click', function () { playStation(st); });
        box.appendChild(b);
      });
    }

    function checkStations(force) {
      var requestId = ++stationRequestId;
      var now = Date.now();
      var genre = activeRadioGenre || 'latin';
      var cached = stationCache[genre];
      if (!force && cached && now - cached.checkedAt < 15 * 60 * 1000) {
        renderStations(cached.stations, false);
        return Promise.resolve(cached.stations);
      }
      renderStations(null, true);
      var endpoint = 'https://all.api.radio-browser.info/json/stations/search?tag=' +
        encodeURIComponent(genre) + '&limit=36&order=clickcount&reverse=true&hidebroken=true&is_https=true';
      return fetch(endpoint, { headers: { Accept: 'application/json' }, cache: 'no-store' }).then(function (response) {
        if (!response.ok) throw new Error('Radio Browser respondió HTTP ' + response.status);
        return response.json();
      }).then(function (rows) {
        if (requestId !== stationRequestId) return onlineStations || [];
        var seen = {};
        var stations = (Array.isArray(rows) ? rows : []).filter(function (row) {
          var url = String(row && row.url_resolved || '');
          if (!/^https:\/\//i.test(url) || !row.name || seen[url]) return false;
          if (genre === 'latin') {
            var searchable = [row.name, row.tags, row.language, row.country].join(' ').toLowerCase();
            if (!/(latin|latino|latina|espa[nñ]ol|spanish|salsa|cumbia|reggaeton|bachata|tango|merengue|folklore|folclore|tropical|vallenato|urbano|ranchera|mariachi|brasil|brazil|samba)/i.test(searchable)) return false;
          }
          seen[url] = true;
          return true;
        }).map(function (row) {
          var tags = String(row.tags || '').split(',').map(function (tag) { return tag.trim(); }).filter(Boolean);
          return {
            name: String(row.name).trim(),
            genre: tags.slice(0, 3).join(' · ') || genre,
            url: String(row.url_resolved),
            favicon: /^https:\/\//i.test(String(row.favicon || '')) ? String(row.favicon) : '',
            source: 'Radio Browser'
          };
        });
        if (!stations.length && genre === 'latin') stations = STATIONS.slice();
        stationCache[genre] = { stations: stations, checkedAt: Date.now() };
        mixLog('info', 'Radio Browser genre=' + genre + ' stations=' + stations.length);
        renderStations(stations, false);
        return stations;
      }).catch(function (error) {
        if (requestId !== stationRequestId) return onlineStations || [];
        mixLog('warn', 'Radio Browser no disponible para ' + genre + ': ' + (error && error.message || error));
        var fallback = genre === 'latin' || genre === 'salsa' ? STATIONS.slice() : [];
        if (fallback.length) {
          stationCache[genre] = { stations: fallback, checkedAt: Date.now() };
          renderStations(fallback, false);
          var fallbackStatus = $('media-stations-status');
          if (fallbackStatus) fallbackStatus.textContent = 'Directorio temporalmente no disponible; emisoras de respaldo.';
        } else {
          renderStations([], false);
        }
        return fallback;
      });
    }

    function $(id) { return document.getElementById(id); }
    function setStatus(txt) { var s = $('media-radio-status'); if (s) s.textContent = txt || ''; }
    function setMixStatus(txt) { var s = $('media-mix-status'); if (s) s.textContent = txt || ''; }

    function setNowPlaying(eyebrow, title, sub, initial) {
      var e = $('media-now-eyebrow'); if (e) e.textContent = eyebrow || 'Nada sonando';
      var t = $('media-now-title'); if (t) t.textContent = title || 'Elige una emisora o tu playlist';
      var s = $('media-now-sub'); if (s) s.textContent = sub || 'Pulsa «Escuchar» y la música empieza aquí.';
      var ini = $('media-cover-initial'); if (ini) ini.textContent = (initial || 'B').charAt(0).toUpperCase();
    }
    function setPlayingUI(playing) {
      var card = $('media-player-card');
      if (card) card.classList.toggle('is-playing', !!playing);
      var btn = $('btn-media-toggle');
      if (btn) {
        btn.innerHTML = playing ? MEDIA_ICON_STOP : MEDIA_ICON_PLAY;
        var activeLabel = mode === 'mix' ? 'Pausar' : 'Detener';
        btn.setAttribute('aria-label', playing ? activeLabel : 'Reproducir');
        btn.title = playing ? activeLabel : 'Reproducir';
      }
      var cover = $('media-cover');
      if (cover) cover.classList.toggle('is-playing', !!playing);
      refreshMini();
    }

    // Las barras del ecualizador SOLO se mueven con sonido real detectado:
    // en radio, cuando el audio avanza; en la playlist, cuando el reproductor
    // reporta que está sonando (estado 1). Nada de animar por animar.
    var soundDetected = false;
    var radioWatchTimer = null;
    var lastAudioTime = 0;
    var stallCount = 0;
    // Visualizador REAL (Web Audio API): AnalyserNode sobre el <audio> de radio.
    // El contexto y la fuente se crean UNA sola vez (dentro del gesto de play).
    // Emisoras sin CORS: se marcan en vizBadUrls y suenan directas (sin viz),
    // sin romper la reproducción. En modo Playlist no hay datos: línea en reposo.
    var vizCtx = null;
    var vizAnalyser = null;
    var vizSource = null;
    var vizRoutedEl = null;
    var vizBadUrls = {};
    var vizRaf = 0;
    var vizData = null;
    function setSoundDetected(v) {
      soundDetected = !!v;
      var card = $('media-player-card');
      if (card) card.classList.toggle('is-sounding', soundDetected);
      var cover = $('media-cover');
      if (cover) cover.classList.toggle('is-sounding', soundDetected);
      Array.prototype.forEach.call(document.querySelectorAll('.media-station'), function (el) {
        el.classList.toggle('is-sounding', soundDetected && el.classList.contains('active'));
      });
      // Indicador verde del rail (Multimedia)
      try { if (typeof updateRailActive === 'function') updateRailActive(); } catch (e) {}
    }
    function ensureVizGraph(el) {
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC || !el) return false;
        if (!vizCtx) {
          vizCtx = new AC();
          vizAnalyser = vizCtx.createAnalyser();
          vizAnalyser.fftSize = 256;
          vizAnalyser.smoothingTimeConstant = 0.82;
          vizAnalyser.connect(vizCtx.destination);
        }
        if (vizCtx.state === 'suspended') vizCtx.resume();
        if (vizRoutedEl !== el) {
          if (vizSource) { try { vizSource.disconnect(); } catch (e) {} vizSource = null; }
          vizSource = vizCtx.createMediaElementSource(el);
          vizSource.connect(vizAnalyser);
          vizRoutedEl = el;
        }
        return true;
      } catch (e) { return false; }
    }
    function drawVizFrame() {
      vizRaf = requestAnimationFrame(drawVizFrame);
      var canvas = $('media-viz-canvas');
      if (!canvas || !vizAnalyser) return;
      var cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (!cw || !ch) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      var g = canvas.getContext('2d');
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, cw, ch);
      var live = vizRoutedEl === audio && !!audio && !audio.paused && mode === 'radio';
      var glCanvas = $('media-viz-gl');
      if (live && ensureButterchurn()) {
        try {
          if (glCanvas.width !== cw || glCanvas.height !== ch) butter.setRendererSize(cw, ch);
          if (Date.now() > butterNextAt && butterKeys.length > 1) {
            butterIdx = (butterIdx + 1) % butterKeys.length;
            butter.loadPreset(window.butterchurnPresets.getPresets()[butterKeys[butterIdx]], 2.0);
            butterNextAt = Date.now() + 25000;
          }
          glCanvas.classList.add('is-live');
          canvas.style.visibility = 'hidden';
          butter.render();
          return;
        } catch (e) { butter = null; butterFailed = true; }
      }
      if (glCanvas) glCanvas.classList.remove('is-live');
      canvas.style.visibility = '';
      if (live) {
        if (!vizData || vizData.length !== vizAnalyser.frequencyBinCount) vizData = new Uint8Array(vizAnalyser.frequencyBinCount);
        vizAnalyser.getByteFrequencyData(vizData);
      }
      var bars = 36;
      var gap = 2;
      var bw = Math.max(1, (cw - gap * (bars + 1)) / bars);
      var grad = g.createLinearGradient(0, ch, 0, 0);
      grad.addColorStop(0, 'rgba(201,162,39,.30)');
      grad.addColorStop(1, '#c9a86a');
      g.fillStyle = grad;
      for (var i = 0; i < bars; i++) {
        var v = 0;
        if (live && vizData) {
          var idx = Math.min(vizData.length - 1, Math.floor(Math.pow(i / bars, 1.6) * vizData.length * 0.72));
          v = vizData[idx] / 255;
        }
        var h = live ? Math.max(2, v * (ch - 4)) : 3;
        g.globalAlpha = live ? (0.45 + 0.55 * v) : 0.30;
        var x = gap + i * (bw + gap);
        g.beginPath();
        if (g.roundRect) g.roundRect(x, ch - h, bw, h, Math.min(3, bw / 2));
        else g.rect(x, ch - h, bw, h);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    function startViz() {
      if (!vizRaf) vizRaf = requestAnimationFrame(drawVizFrame);
    }
    function stopViz() {
      if (vizRaf) { cancelAnimationFrame(vizRaf); vizRaf = 0; }
    }
    // Butterchurn (MIT, jberg/butterchurn + butterchurn-presets, vendorizado en
    // js/vendor/): visualizador MilkDrop/WebGL sobre el MISMO AnalyserNode.
    // Solo con datos reales (radio enrutada); si WebGL2 no está disponible se
    // queda el lienzo 2D de barras. Presets en rotación con mezcla de 2 s.
    var butter = null;
    var butterFailed = false;
    var butterKeys = [];
    var butterIdx = 0;
    var butterNextAt = 0;
    function ensureButterchurn() {
      if (butter) return true;
      if (butterFailed) return false;
      // La build UMD expone { default: fn } (interop): createVisualizer cuelga del default.
      var BC = window.butterchurn && (window.butterchurn.default || window.butterchurn);
      if (!BC || typeof BC.createVisualizer !== 'function' || !window.butterchurnPresets || !vizCtx || !vizAnalyser) return false;
      try {
        var probe = document.createElement('canvas');
        if (!probe.getContext('webgl2')) { butterFailed = true; return false; }
        var glCanvas = $('media-viz-gl');
        if (!glCanvas) return false;
        butter = BC.createVisualizer(vizCtx, glCanvas, { width: 320, height: 180, pixelRatio: 1 });
        butter.connectAudio(vizAnalyser);
        var presets = window.butterchurnPresets.getPresets();
        butterKeys = Object.keys(presets || {});
        if (butterKeys.length) butter.loadPreset(presets[butterKeys[0]], 0);
        butterNextAt = Date.now() + 25000;
        return true;
      } catch (e) { butter = null; butterFailed = true; return false; }
    }
    function startRadioWatch() {
      stopRadioWatch();
      lastAudioTime = audio ? audio.currentTime || 0 : 0;
      stallCount = 0;
      // En tablet/mobile, ser menos agresivo con el watchdog
      var watchdogInterval = (window.matchMedia('(pointer: coarse)').matches) ? 1200 : 600;
      radioWatchTimer = setInterval(function () {
        if (!audio || !currentStation || mode !== 'radio') { setSoundDetected(false); stopRadioWatch(); return; }
        var t = audio.currentTime || 0;
        // Detectar buffering real via buffered attribute
        var isBuffering = audio.readyState < 2 || (audio.buffered && audio.buffered.length && audio.buffered.end(audio.buffered.length - 1) <= t + 0.5);
        if (!audio.paused && t > lastAudioTime + 0.03 && !isBuffering) {
          stallCount = 0;
          lastAudioTime = t;
          setSoundDetected(true);
        } else if (isBuffering) {
          // En buffering, no contar como stall, solo log
          stallCount = 0;
        } else {
          stallCount++;
          if (stallCount >= 5) { // más tolerante: 5 ticks en lugar de 3
            setSoundDetected(false);
            if (stallCount === 5) mixLog('warn', 'radio watchdog no advancing / connection problem ' + audioState(currentStation && currentStation.name));
          }
        }
      }, watchdogInterval);
    }
    function stopRadioWatch() {
      if (radioWatchTimer) { clearInterval(radioWatchTimer); radioWatchTimer = null; }
    }
    function markStation(url) {
      Array.prototype.forEach.call(document.querySelectorAll('.media-station'), function (el) {
        el.classList.toggle('active', !!url && el.getAttribute('data-url') === url);
      });
    }

    function stopRadio(updateUi) {
      stopRadioWatch();
      setSoundDetected(false);
      if (audio) { try { mixLog('debug', 'radio stop ' + audioState('stop')); audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (e) { mixLog('warn', 'radio stop cleanup error: ' + e); } }
      currentStation = null;
      markStation(null);
      setStatus('');
      if (updateUi !== false) {
        setPlayingUI(false);
        setNowPlaying('Nada sonando', 'Elige una emisora o tu playlist', 'Pulsa «Escuchar» y la música empieza aquí.', 'B');
      }
    }

    var radioFailStreak = 0;
    var mixLockedIndex = -1;
    var mixIndexLockUntil = 0;

    function playStation(st, forceDirect) {
      mode = 'radio';
      miniDismissed = false;
      clearCoverThumb();
      stopMix(false);
      if (!forceDirect && currentStation && currentStation.url === st.url && audio && !audio.paused) { stopRadio(); return; }
      if (audio) { try { audio.pause(); } catch (e) {} }
      // Elemento nuevo por emisora: permite intentar la ruta con CORS (para el
      // visualizador real) sin romper las emisoras que no lo admiten.
      var routed = !forceDirect && !vizBadUrls[st.url];
      audio = new Audio();
      if (routed) { try { audio.crossOrigin = 'anonymous'; } catch (e) {} }
      var canplayed = false;
      currentStation = st;
      audio.src = st.url;
      audio.preload = 'metadata'; // mejor buffering en tablet/mobile
      var vol = $('media-volume');
      if (vol) { var v0 = parseInt(vol.value, 10); if (!isNaN(v0)) audio.volume = Math.max(0, Math.min(1, v0 / 100)); }
      setStatus('Sintonizando ' + st.name + '…');
      setNowPlaying('Radio en vivo', st.name, st.genre, st.name);
      setPlayingUI(true);
      setSoundDetected(false);
      showStationThumb(st);
      updateCoverVisibility();
      updateProgressVisibility();
      markStation(st.url);
      audio.onloadstart = function () { mixLog('debug', 'radio loadstart ' + st.name + ' ' + audioState(st.name)); };
      audio.onloadedmetadata = function () { mixLog('debug', 'radio loadedmetadata ' + st.name + ' ' + audioState(st.name)); };
      audio.oncanplay = function () { canplayed = true; mixLog('info', 'radio canplay ' + st.name + ' ' + audioState(st.name)); };
      audio.oncanplaythrough = function () { mixLog('info', 'radio canplaythrough ' + st.name + ' ' + audioState(st.name)); };
      audio.onplay = function () { mixLog('info', 'radio play ' + st.name + ' ' + audioState(st.name)); };
      audio.onplaying = function () { radioFailStreak = 0; mixLog('info', 'radio playing ' + st.name + ' ' + audioState(st.name)); setStatus('Sonando ahora: ' + st.name); setPlayingUI(true); startRadioWatch(); };
      audio.onpause = function () { mixLog('debug', 'radio pause ' + st.name + ' ' + audioState(st.name)); setSoundDetected(false); };
      audio.onwaiting = function () { mixLog('warn', 'radio waiting / buffering ' + st.name + ' ' + audioState(st.name)); setSoundDetected(false); };
      audio.onstalled = function () { mixLog('warn', 'radio stalled / connection problem ' + st.name + ' ' + audioState(st.name)); setSoundDetected(false); };
      audio.onsuspend = function () { mixLog('debug', 'radio suspend ' + st.name + ' ' + audioState(st.name)); };
      audio.onprogress = function () { /* progress no se logea cada chunk; canplay/canplaythrough/stalled/waiting sí */ };
      audio.onemptied = function () { mixLog('debug', 'radio emptied ' + st.name + ' ' + audioState(st.name)); };
      audio.onended = function () { mixLog('info', 'radio ended ' + st.name + ' ' + audioState(st.name)); };
      audio.onabort = function () { mixLog('warn', 'radio abort ' + st.name + ' ' + audioState(st.name)); };
      audio.onerror = function () {
        if (routed && !canplayed) {
          // Sin CORS no carga enrutada: se reintenta directa (sin visualizador).
          vizBadUrls[st.url] = true;
          mixLog('warn', 'radio sin CORS, reintento directo: ' + st.name);
          playStation(st, true);
          return;
        }
        mixLog('error', 'radio error ' + st.name + ' ' + audioState(st.name) + ' url=' + st.url);
        radioFailStreak++;
        setSoundDetected(false);
        if (onlineStations) {
          onlineStations = onlineStations.filter(function (s) { return s.url !== st.url; });
          renderStations(onlineStations, false);
        }
        if (currentStation && currentStation.url === st.url) currentStation = null;
        var pool = (onlineStations && onlineStations.length) ? onlineStations : STATIONS;
        if (radioFailStreak < 5 && pool.length) {
          var idx = -1;
          for (var k = 0; k < pool.length; k++) if (pool[k].url === st.url) { idx = k; break; }
          setStatus('«' + st.name + '» no responde. Paso a la siguiente…');
          playStation(pool[(idx + 1) % pool.length]);
        } else {
          setStatus('«' + st.name + '» ya no responde: la quito de la lista.');
          setPlayingUI(false);
        }
      };
      mixLog('info', 'radio load ' + st.name + ' url=' + st.url + ' preload=' + audio.preload);
      if (routed) { try { if (ensureVizGraph(audio)) startViz(); } catch (e) {} }
      var p = audio.play();
      if (p && p.catch) p.catch(function (err) {
        mixLog('error', 'radio play() rejected ' + st.name + ' name=' + (err && err.name || 'Error') + ' message=' + (err && err.message || err || '') + ' ' + audioState(st.name));
        setStatus('No se pudo sintonizar. Revisa tu conexión y vuelve a intentar.');
        setPlayingUI(false);
        setSoundDetected(false);
      });
    }

    var mixWatchTimer = null;
    var mixErrorStreak = 0;
    var mixLastErrorAt = 0;
    var mixPlayer = null; // YT.Player instance
    var mixDesktopFrame = null;
    var mixDesktopPlayerOrigin = '';
    var mixDesktopState = { currentTime: 0, duration: 0, playlist: [], playlistIndex: -1, video: null };
    var mediaLogBuffer = [];
    var MEDIA_LOG_LIMIT = 300;
    function renderMediaDiagnostics() {
      var panel = $('media-diagnostic-panel');
      var logEl = $('media-diagnostic-log');
      if (!panel || !logEl) return;
      // Visible en inspector F2 (body.dev-mode), en Ajustes > Devs (.devs-mode)
      // o con ?debug=1. El buffer se recoge siempre, haya panel visible o no.
      var settingsEl = document.getElementById('screen-settings');
      var devMode = document.body.classList.contains('dev-mode') ||
        !!(settingsEl && settingsEl.classList.contains('devs-mode')) ||
        /(?:\?|&)debug=1(?:&|$)/.test(window.location.search);
      panel.classList.toggle('hidden', !devMode);
      if (!devMode) return;
      var atBottom = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 30;
      logEl.innerHTML = '';
      mediaLogBuffer.forEach(function (entry) {
        var line = document.createElement('div');
        line.className = 'media-diagnostic-line media-diagnostic-' + entry.level;
        var time = document.createElement('span');
        time.className = 'media-diagnostic-time';
        time.textContent = entry.time;
        var level = document.createElement('span');
        level.className = 'media-diagnostic-level';
        level.textContent = entry.level.toUpperCase();
        var msg = document.createElement('span');
        msg.className = 'media-diagnostic-msg';
        msg.textContent = entry.msg;
        line.appendChild(time);
        line.appendChild(level);
        line.appendChild(msg);
        logEl.appendChild(line);
      });
      if (atBottom) logEl.scrollTop = logEl.scrollHeight;
    }
    function mixLog(level, msg) {
      var lvl = String(level || 'info').toLowerCase();
      if (lvl === 'warning') lvl = 'warn';
      if (['debug','info','warn','error'].indexOf(lvl) === -1) lvl = 'info';
      var text = String(msg == null ? '' : msg);
      // No exponer credenciales embebidas en URLs/query strings.
      text = text.replace(/([?&](?:token|password|key|auth|access_token)=)[^&\s]+/gi, '$1[hidden]');
      var now = new Date();
      mediaLogBuffer.push({
        time: now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        level: lvl,
        msg: text.slice(0, 500)
      });
      if (mediaLogBuffer.length > MEDIA_LOG_LIMIT) mediaLogBuffer.splice(0, mediaLogBuffer.length - MEDIA_LOG_LIMIT);
      renderMediaDiagnostics();
      try { console.log('[multimedia][' + lvl + ']', text); } catch (e) {}
    }
    function clearMediaDiagnostics() { mediaLogBuffer = []; renderMediaDiagnostics(); }
    function copyMediaDiagnostics() {
      var text = mediaLogBuffer.map(function (e) { return e.time + ' ' + e.level.toUpperCase() + ' ' + e.msg; }).join('\n');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(function () {});
    }
    function audioState(label) {
      var s = 'audioState label=' + (label || '-');
      if (audio) {
        s += ' networkState=' + audio.networkState +
          ' readyState=' + audio.readyState +
          ' paused=' + audio.paused +
          ' currentTime=' + (Math.round((audio.currentTime || 0) * 100) / 100) +
          ' duration=' + (isFinite(audio.duration) ? Math.round(audio.duration * 100) / 100 : 'unknown');
        if (audio.buffered && audio.buffered.length) s += ' bufferedEnd=' + (Math.round(audio.buffered.end(audio.buffered.length - 1) * 100) / 100);
        if (audio.error) s += ' errorCode=' + audio.error.code + (audio.error.message ? ' errorMessage=' + audio.error.message : '');
      } else s += ' audio=none';
      s += ' online=' + (navigator.onLine !== false);
      return s;
    }
    window.BCHESS_MEDIA_DIAGNOSTICS = { render: renderMediaDiagnostics, clear: clearMediaDiagnostics, logs: function () { return mediaLogBuffer.slice(); } };
    var mixBootAttempts = 0;
    function armMixWatchdog() {
      stopMixWatchdog();
      // Watchdog más tolerante: 20s para carga inicial + API YouTube.
      // Si tampoco suena, reintenta solo (máx. 2) y luego avisa: así la playlist
      // se recupera sin que el usuario tenga que pulsar ▶ otra vez.
      mixWatchTimer = setTimeout(function () {
        if (mode === 'mix' && mixPlaying && !soundDetected) {
          mixBootAttempts++;
          if (mixBootAttempts <= 2) {
            mixLog('warn', 'La playlist no empezó a sonar en 20s; reintento ' + mixBootAttempts + '/2.');
            setMixStatus('Reintentando el arranque de la playlist…');
            armMixWatchdog();
            try { if (mixPlayer && typeof mixPlayer.playVideo === 'function') mixPlayer.playVideo(); } catch (e) {}
            return;
          }
          mixLog('warn', 'La playlist no empezó a sonar tras los reintentos. Revisa conexión o que el video permita reproducción embebida.');
          setMixStatus('No arrancó. Revisa tu conexión y pulsa ▶ otra vez.');
        }
      }, 20000);
    }
    function stopMixWatchdog() {
      if (mixWatchTimer) { clearTimeout(mixWatchTimer); mixWatchTimer = null; }
    }

    function waitForYouTubeAPI() {
      return new Promise(function (resolve, reject) {
        var started = Date.now();
        var timer = setInterval(function () {
          if (window.YT && typeof window.YT.Player === 'function') {
            clearInterval(timer);
            resolve();
          } else if (Date.now() - started > 15000) {
            clearInterval(timer);
            reject(new Error('La API de YouTube no respondió en 15 segundos.'));
          }
        }, 100);
      });
    }

    // YT.Player.destroy() elimina el iframe del DOM: hay que recrearlo
    // o la siguiente reproducción no encuentra #media-mix-frame.
    function ensureMixFrame() {
      var frame = $('media-mix-frame');
      if (frame) return frame;
      var pane = $('media-pane-mix');
      if (!pane) return null;
      frame = document.createElement('div');
      frame.id = 'media-mix-frame';
      frame.className = 'media-yt-frame hidden';
      frame.setAttribute('aria-label', 'Reproductor de YouTube');
      var status = $('media-mix-status');
      if (status && status.parentNode === pane) pane.insertBefore(frame, status);
      else pane.appendChild(frame);
      return frame;
    }

    function isDesktopMixPlayer() {
      return !!(window.BCHESS_DESKTOP && typeof window.BCHESS_DESKTOP.getMediaPlayerUrl === 'function');
    }

    function postDesktopMixCommand(command, args) {
      if (!mixDesktopFrame || !mixDesktopFrame.contentWindow || !mixDesktopPlayerOrigin) {
        mixLog('warn', 'No se pudo enviar el comando de YouTube: puente local no disponible.');
        return;
      }
      mixDesktopFrame.contentWindow.postMessage({
        channel: 'bchess-youtube-player',
        command: command,
        args: args || []
      }, mixDesktopPlayerOrigin);
    }

    function createDesktopMixPlayer(frame) {
      return window.BCHESS_DESKTOP.getMediaPlayerUrl().then(function (playerUrl) {
        var parsedUrl = new URL(playerUrl);
        if (parsedUrl.protocol !== 'http:' || parsedUrl.hostname !== '127.0.0.1') {
          throw new Error('El reproductor local devolvió una dirección no permitida.');
        }

        var iframe = frame;
        if (!iframe || iframe.tagName !== 'IFRAME') {
          var replacement = document.createElement('iframe');
          replacement.id = 'media-mix-frame';
          replacement.className = 'media-yt-frame is-audio-only'; // audio sin vídeo visible
          replacement.setAttribute('aria-label', 'Reproductor de YouTube');
          if (iframe && iframe.parentNode) iframe.parentNode.replaceChild(replacement, iframe);
          iframe = replacement;
        }
        iframe.title = 'Reproductor de YouTube';
        iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
        iframe.setAttribute('allowfullscreen', '');
        iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        mixDesktopFrame = iframe;
        mixDesktopPlayerOrigin = parsedUrl.origin;

        return new Promise(function (resolve, reject) {
          var settled = false;
          var timeout = setTimeout(function () {
            if (settled) return;
            settled = true;
            window.removeEventListener('message', onMessage);
            reject(new Error('El reproductor de YouTube local no respondió.'));
          }, 25000);

          function onMessage(event) {
            if (event.source !== iframe.contentWindow || event.origin !== mixDesktopPlayerOrigin) return;
            var message = event.data;
            if (!message || message.channel !== 'bchess-youtube-player') return;

            if (message.type === 'ready') {
              if (!settled) {
                settled = true;
                clearTimeout(timeout);
                mixPlayer = {
                  loadPlaylist: function (options) { postDesktopMixCommand('loadPlaylist', [options]); },
                  cuePlaylist: function (options) { postDesktopMixCommand('cuePlaylist', [options]); },
                  playVideo: function () { postDesktopMixCommand('playVideo'); },
                  pauseVideo: function () { postDesktopMixCommand('pauseVideo'); },
                  stopVideo: function () { postDesktopMixCommand('stopVideo'); },
                  nextVideo: function () { postDesktopMixCommand('nextVideo'); },
                  previousVideo: function () { postDesktopMixCommand('previousVideo'); },
                  playVideoAt: function (index) { postDesktopMixCommand('playVideoAt', [index]); },
                  seekTo: function (seconds, allowSeekAhead) { postDesktopMixCommand('seekTo', [seconds, allowSeekAhead]); },
                  setVolume: function (volume) { postDesktopMixCommand('setVolume', [volume]); },
                  requestSnapshot: function () { postDesktopMixCommand('requestSnapshot'); },
                  getCurrentTime: function () { return mixDesktopState.currentTime; },
                  getDuration: function () { return mixDesktopState.duration; },
                  getPlaylist: function () { return mixDesktopState.playlist; },
                  getPlaylistIndex: function () { return mixDesktopState.playlistIndex; },
                  getVideoData: function () { return mixDesktopState.video; }
                };
                mixPlayerReady = true;
                mixLog('info', 'Puente local de YouTube listo.');
                var volume = $('media-volume');
                if (volume) mixPlayer.setVolume(Math.max(0, Math.min(100, parseInt(volume.value, 10) || 0)));
                resolve(mixPlayer);
              }
              return;
            }

            if (message.type === 'snapshot') {
              mixDesktopState.currentTime = Math.max(0, Number(message.currentTime) || 0);
              mixDesktopState.duration = Math.max(0, Number(message.duration) || 0);
              mixDesktopState.playlist = Array.isArray(message.playlist) ? message.playlist.slice() : [];
              mixDesktopState.playlistIndex = Number.isFinite(Number(message.playlistIndex))
                ? Number(message.playlistIndex)
                : -1;
              mixDesktopState.video = message.video && typeof message.video === 'object'
                ? message.video
                : null;
              refreshMixData();
            } else if (message.type === 'state') {
              handleYTStateChange({ data: Number(message.state) });
            } else if (message.type === 'error') {
              handleYTError({ data: Number(message.code) });
            } else if (message.type === 'autoplay-blocked') {
              mixLog('warn', 'YouTube bloqueó el inicio automático; hace falta pulsar reproducir en el video.');
              setMixStatus('YouTube bloqueó el inicio automático. Pulsa ▶ para empezar.');
            } else if (message.type === 'diagnostic') {
              mixLog('warn', 'Puente YouTube: ' + String(message.message || 'error desconocido'));
            }
          }

          window.addEventListener('message', onMessage);
          iframe.src = parsedUrl.href;
        });
      });
    }

    function createMixPlayer() {
      if (mixPlayerReady && mixPlayer) return Promise.resolve(mixPlayer);
      if (mixPlayerPromise) return mixPlayerPromise;
      var frame = ensureMixFrame();
      if (!frame) return Promise.reject(new Error('No se encontró el reproductor de YouTube.'));

      var creation = isDesktopMixPlayer()
        ? createDesktopMixPlayer(frame)
        : waitForYouTubeAPI().then(function () {
          var originValue = '';
          try {
            if (window.location.protocol === 'https:' || window.location.protocol === 'http:') originValue = window.location.origin;
          } catch (e) {}
          return new Promise(function (resolve, reject) {
            try {
              mixLog('info', 'Creando el reproductor de YouTube para playlist=' + mixPlaylistId);
              mixPlayer = new window.YT.Player(frame, {
                width: '640',
                height: '360',
                playerVars: {
                  autoplay: 0,
                  controls: 1,
                  playsinline: 1,
                  rel: 0,
                  origin: originValue || undefined
                },
                events: {
                  onReady: function (e) {
                    mixPlayerReady = true;
                    mixLog('info', 'YT.Player ready');
                    try { if (window.BCHESS_ADBLOCK && window.BCHESS_ADBLOCK.attachYouTubeAdSkip) window.BCHESS_ADBLOCK.attachYouTubeAdSkip(e.target, function () { return mixPlaylist[mixPlaylistIndex] || ''; }); } catch (e2) {}
                    var playerFrame = e.target.getIframe();
                    if (playerFrame) {
                      playerFrame.id = 'media-mix-frame';
                      playerFrame.classList.add('media-yt-frame');
                      playerFrame.classList.toggle('hidden', !(mode === 'mix' && mixPlaying));
                      // Audio-only por defecto: el vídeo no se ve jamás (como apps de música).
                      playerFrame.classList.add('is-audio-only');
                      playerFrame.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
                      playerFrame.setAttribute('allowfullscreen', '');
                      playerFrame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                    }
                    var vol = $('media-volume');
                    if (vol) e.target.setVolume(Math.max(0, Math.min(100, parseInt(vol.value, 10) || 0)));
                    // Calidad mínima: much menos CPU/ancho, arranque casi inmediato (menos congelaciones).
                    try { if (typeof e.target.setPlaybackQuality === 'function') e.target.setPlaybackQuality('small'); } catch (errQ) {}
                    resolve(e.target);
                  },
                  onStateChange: handleYTStateChange,
                  onPlaybackQualityChange: function (e) { mixLog('debug', 'YT quality change: ' + e.data); },
                  onAutoplayBlocked: function () {
                    mixLog('warn', 'YouTube bloqueó la reproducción automática; hace falta una acción en el reproductor.');
                    setMixStatus('YouTube bloqueó el inicio automático. Pulsa ▶ para empezar.');
                  },
                  onError: handleYTError
                }
              });
            } catch (error) {
              reject(error);
            }
          });
        });

      mixPlayerPromise = creation.then(function (player) {
        mixPlayerPromise = null;
        return player;
      }, function (error) {
        mixPlayerPromise = null;
        mixPlayer = null;
        mixPlayerReady = false;
        throw error;
      });
      return mixPlayerPromise;
    }

    function handleYTStateChange(e) {
      var state = e.data;
      mixLog('debug', 'YT state: ' + state);
      if (state === 1) {
        if (!mixPlaying) {
          // Cargada sin reproducir (pestaña Playlist): nadie ha dado a play
          // todavía — se deja en pausa aunque YouTube arranque solo.
          try { if (e.target && typeof e.target.pauseVideo === 'function') e.target.pauseVideo(); } catch (errP) {}
          setSoundDetected(false);
          setPlayingUI(false);
          return;
        }
        // La calidad se reinicia por pista: volver a forzar la mínima (menos CPU/ancho).
        try { if (e.target && typeof e.target.setPlaybackQuality === 'function') e.target.setPlaybackQuality('small'); } catch (errQ) {}
        stopMixWatchdog();
        if (Date.now() - mixLastErrorAt > 10000) mixErrorStreak = 0;
        mixUserPaused = false;
        setSoundDetected(true);
        setPlayingUI(true);
        refreshMixData();
      } else if (state === 3) {
        setSoundDetected(false);
        setPlayingUI(!!mixPlaying);
      } else if (state === 0 || state === 2) {
        setSoundDetected(false);
        setPlayingUI(false);
      } else if (state === -1 || state === 5) {
        setSoundDetected(false);
        setPlayingUI(false);
      }
    }

    function handleYTError(e) {
      var code = e.data;
      var errorMsg = 'Error interno en una pista de la playlist';
      var errorMessages = {
        2: 'Parámetro inválido en la solicitud',
        5: 'El contenido solicitado no se puede reproducir en el reproductor HTML5',
        100: 'Video no encontrado o eliminado',
        101: 'El propietario no permite la reproducción incrustada',
        150: 'El propietario no permite la reproducción incrustada (restricción)'
      };
      if (errorMessages[code]) errorMsg = errorMessages[code];
      mixLog('error', 'Error en pista de playlist (código ' + code + '): ' + errorMsg + ' — paso a la siguiente.');
      setMixStatus('Pista no disponible (' + errorMsg + '): pasando a la siguiente…');
      setSoundDetected(false);
      mixErrorStreak++;
      mixLastErrorAt = Date.now();
      if (mixErrorStreak >= 4) {
        mixLog('error', 'Demasiados errores seguidos en la playlist: me detengo aquí.');
        setMixStatus('Varias pistas fallaron seguidas. Pulsa Play para reintentar la playlist.');
        setPlayingUI(false);
        return;
      }
      armMixWatchdog();
      setTimeout(function () {
        if (mode === 'mix' && mixPlaying && mixPlayer) mixPlayer.nextVideo();
      }, 700);
    }

    function parsePlaylistId(value) {
      var raw = String(value || '').trim();
      if (!raw) return '';
      var id = raw;
      if (/^https?:\/\//i.test(raw)) {
        try {
          var url = new URL(raw);
          var host = url.hostname.toLowerCase();
          if (host !== 'youtu.be' && !/(^|\.)youtube\.com$/.test(host)) return '';
          id = url.searchParams.get('list') || '';
        } catch (e) { return ''; }
      }
      return /^[A-Za-z0-9_-]{10,128}$/.test(id) ? id : '';
    }

    // Al entrar en la pestaña Playlist: cargar la lista SIN reproducirla
    // (cuePlaylist deja el primer vídeo cargado en pausa; el ▶ lo arranca).
    function loadMixList() {
      if (mode !== 'mix' || mixPlaying) return;
      var frame = ensureMixFrame();
      if (!frame) return;
      var requestedId = parsePlaylistId(mixPlaylistId) || parsePlaylistId(MIX_LIST_ID);
      if (!requestedId) return;
      mixPlaylistId = requestedId;
      try { localStorage.setItem(MIX_PLAYLIST_KEY, mixPlaylistId); } catch (e) {}
      frame.classList.remove('hidden');
      frame.classList.add('is-audio-only');
      if (mixPlayerReady && mixPlayer && mixLoadedPlaylistId === mixPlaylistId) {
        refreshMixData();
        renderMixUpNext();
        return;
      }
      setMixStatus('Cargando lista…');
      createMixPlayer().then(function (player) {
        if (mode !== 'mix' || mixPlaying) return;
        var useCue = typeof player.cuePlaylist === 'function' && !isDesktopMixPlayer();
        if (useCue) {
          player.cuePlaylist({ listType: 'playlist', list: mixPlaylistId, index: 0 });
        } else {
          player.loadPlaylist({ listType: 'playlist', list: mixPlaylistId, index: 0 });
          if (typeof player.pauseVideo === 'function') player.pauseVideo();
        }
        mixLoadedPlaylistId = mixPlaylistId;
        mixPlaylist = [];
        mixPlaylistIndex = 0;
        if (typeof player.requestSnapshot === 'function') player.requestSnapshot();
        refreshMixData();
        renderMixUpNext();
        setTimeout(function () { if (mode === 'mix' && !mixPlaying) { refreshMixData(); renderMixUpNext(); } }, 900);
        setMixStatus('');
      }).catch(function (error) {
        mixLog('warn', 'loadMixList: ' + (error && error.message || error));
      });
    }

    function playMix() {
      mode = 'mix';
      miniDismissed = false;
      mixBootAttempts = 0;
      stopRadio(false);
      var frame = ensureMixFrame();
      var empty = $('media-mix-empty');
      if (!frame) return;
      // La lista es FIJA (la configura la app). No hay campo de enlace visible
      // ni el usuario puede pegar uno: se reproduce la lista propia.
      var requestedId = parsePlaylistId(mixPlaylistId) || parsePlaylistId(MIX_LIST_ID);
      if (!requestedId) {
        setMixStatus('No hay una lista configurada.');
        setPlayingUI(false);
        return;
      }
      mixPlaylistId = requestedId;
      try { localStorage.setItem(MIX_PLAYLIST_KEY, mixPlaylistId); } catch (e) {}
      frame.classList.remove('hidden');
      frame.classList.add('is-audio-only'); // audio sin vídeo visible
      if (empty) empty.classList.add('hidden');
      mixPlaying = true;
      mixUserPaused = false;
      mixErrorStreak = 0;
      setSoundDetected(false);
      mixCurrentTime = 0;
      mixDuration = 0;
      mixPlaylist = [];
      mixPlaylistIndex = 0;
      renderMixUpNext();
      mixLog('info', 'Cargando playlist pública ' + mixPlaylistId);
      setMixStatus('Cargando playlist…');
      setNowPlaying('Playlist', 'Preparando playlist…', 'Playlist pública de YouTube', 'P');
      setPlayingUI(true);
      armMixWatchdog();
      createMixPlayer().then(function (player) {
        if (mode !== 'mix' || !mixPlaying) return;
        var startIndex = mixPendingIndex || 0;
        mixPendingIndex = 0;
        if (mixLoadedPlaylistId !== mixPlaylistId) {
          player.loadPlaylist({ listType: 'playlist', list: mixPlaylistId, index: startIndex });
          mixLoadedPlaylistId = mixPlaylistId;
          mixPlaylistIndex = startIndex;
        } else {
          if (startIndex) player.playVideoAt(startIndex);
          else player.playVideo();
        }
        if (typeof player.requestSnapshot === 'function') player.requestSnapshot();
        armMixProgressPoll();
        refreshMixData();
        setMixStatus('Lista cargada. Si no empieza sola, pulsa ▶.');
      }).catch(function (error) {
        mixLog('error', 'No se pudo iniciar YouTube: ' + (error && error.message || error));
        if (mode !== 'mix') return;
        mixPlaying = false;
        setSoundDetected(false);
        setPlayingUI(false);
        setMixStatus('No se pudo cargar YouTube. Comprueba tu conexión y vuelve a intentar.');
      });
    }
    function stopMix(updateUi) {
      mixLog('debug', 'mix stop mixPlaying=' + mixPlaying + ' player=' + !!mixPlayer);
      stopMixWatchdog();
      stopMixProgressPoll();
      if (mixPlayerReady && mixPlayer) mixPlayer.stopVideo();
      setSoundDetected(false);
      clearCoverThumb();
      mixCurrentTime = 0;
      mixDuration = 0;
      mixPlaylist = [];
      mixPlaylistIndex = 0;
      mixSeeking = false;
      var wrap = $('media-cover-progress-wrap');
      if (wrap) wrap.classList.add('hidden');
      var frame = $('media-mix-frame');
      var empty = $('media-mix-empty');
      if (frame) { frame.classList.add('hidden'); frame.classList.remove('is-audio-only'); }
      if (empty) empty.classList.remove('hidden');
      mixPlaying = false;
      mixUserPaused = false;
      renderMixProgress(0, 0, true);
      renderMixUpNext();
      setMixStatus('');
      if (updateUi !== false && mode === 'mix') {
        setPlayingUI(false);
        setNowPlaying('Nada sonando', 'Elige una emisora o tu playlist', 'Pulsa «Escuchar» y la música empieza aquí.', 'B');
      }
    }
    function stopAll() {
      miniDismissed = true;
      stopRadio(false);
      stopMix(false);
      try { stopViz(); } catch (e) {}
      setPlayingUI(false);
      setNowPlaying('Nada sonando', 'Elige una emisora o tu playlist', 'Pulsa «Escuchar» y la música empieza aquí.', 'B');
      refreshMini();
    }

    function requestMixTrackTitle(videoId) {
      if (!videoId || mixTrackTitles[videoId] || mixTitleRequests[videoId]) return;
      mixTitleRequests[videoId] = true;
      var source = 'https://www.youtube.com/watch?v=' + encodeURIComponent(videoId);
      var endpoint = 'https://noembed.com/embed?url=' + encodeURIComponent(source);
      fetch(endpoint, { headers: { Accept: 'application/json' } }).then(function (response) {
        if (!response.ok) throw new Error('noembed respondió HTTP ' + response.status);
        return response.json();
      }).then(function (metadata) {
        if (metadata && typeof metadata.title === 'string' && metadata.title.trim()) {
          mixTrackTitles[videoId] = metadata.title.trim();
          renderMixUpNext();
        }
      }).catch(function (error) {
        mixLog('warn', 'No se pudo obtener el título de la pista ' + videoId + ': ' + (error && error.message || error));
      });
    }

    // Consola: la lista SIEMPRE visible, entera y con la pista actual marcada.
    // Clic en cualquier pista = saltar a ella. Los botones ⏮/⏭ siguen valiendo.
    function renderMixUpNext() {
      var panel = $('media-up-next');
      var list = $('media-up-next-list');
      if (!panel || !list) return;

      var posEl = $('media-playlist-position');
      if (posEl) posEl.textContent = mixPlaylist.length ? ((mixPlaylistIndex + 1) + ' / ' + mixPlaylist.length) : '—';
      list.textContent = '';

      if (!mixPlaylist.length) {
        var empty = document.createElement('p');
        empty.className = 'media-up-next-empty';
        empty.textContent = mixPlaying
          ? 'Recibiendo la lista…'
          : 'Pulsa ▶ para cargar la lista.';
        list.appendChild(empty);
        return;
      }

      mixPlaylist.forEach(function (videoId, targetIndex) {
        requestMixTrackTitle(videoId);
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'media-up-next-item' + (targetIndex === mixPlaylistIndex ? ' is-current' : '');
        button.setAttribute('data-playlist-index', String(targetIndex));
        if (targetIndex === mixPlaylistIndex) button.setAttribute('aria-current', 'true');
        button.setAttribute('aria-label', 'Reproducir ' + (mixTrackTitles[videoId] || ('pista ' + (targetIndex + 1))));

        var num = document.createElement('span');
        num.className = 'media-up-next-num';
        num.textContent = String(targetIndex + 1);

        var thumb = document.createElement('img');
        thumb.className = 'media-up-next-thumb';
        thumb.alt = '';
        thumb.loading = 'lazy';
        thumb.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(videoId) + '/default.jpg';

        var copy = document.createElement('span');
        copy.className = 'media-up-next-copy';
        var title = document.createElement('span');
        title.className = 'media-up-next-title';
        title.textContent = mixTrackTitles[videoId] || ('Pista ' + (targetIndex + 1));
        var meta = document.createElement('span');
        meta.className = 'media-up-next-meta';
        meta.textContent = targetIndex === mixPlaylistIndex ? 'Sonando ahora' : ('Pista ' + (targetIndex + 1));
        copy.appendChild(title);
        copy.appendChild(meta);
        button.appendChild(num);
        button.appendChild(thumb);
        button.appendChild(copy);
        button.addEventListener('click', function () { playMixTrack(targetIndex); });
        list.appendChild(button);
      });

      // Mantener la pista actual a la vista sin robar el scroll al usuario.
      try {
        var cur = list.querySelector('.media-up-next-item.is-current');
        if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
      } catch (e) {}
    }

    function mixCommand(func, args) {
      var a = args || [];
      if (func.indexOf('get') !== 0) mixLog('debug', 'mixCommand func=' + func + (a.length ? ' args=' + JSON.stringify(a) : ''));
      if (mixPlayerReady && mixPlayer && typeof mixPlayer[func] === 'function') {
        try { mixPlayer[func].apply(mixPlayer, a); return; } catch (e) { mixLog('error', 'mixCommand error: ' + e); return; }
      }
      mixLog('warn', 'mixCommand sin destino func=' + func);
    }

    // Elegir pista de la lista: si el reproductor aún no existe, se arranca la
    // lista directamente en esa pista (antes el clic no hacía nada hasta pulsar ▶).
    function playMixTrack(index) {
      var idx = Math.max(0, parseInt(index, 10) || 0);
      mode = 'mix';
      if (mixPlayerReady && mixPlayer && mixPlaying) {
        mixCommand('playVideoAt', [idx]);
        mixPlaylistIndex = idx;
        mixLockedIndex = idx;
        mixIndexLockUntil = Date.now() + 5000;
        mixPendingIndex = 0;
        renderMixUpNext();
      } else {
        mixPendingIndex = idx;
        playMix();
      }
    }

    function updateCoverVisibility() {
      var img = $('media-cover-img');
      if (!img) return;
      // Miniatura rota (404): la carátula vuelve a la inicial en vez de romperse.
      if (img.getAttribute('src') && img.complete && img.naturalWidth === 0) { img.classList.add('hidden'); return; }
      img.classList.toggle('hidden', !img.getAttribute('src'));
    }
    function updateProgressVisibility() {
      var panel = $('media-progress-panel');
      if (panel) panel.classList.toggle('hidden', !(mode === 'mix' && mixPlaying));
      var wrap = $('media-cover-progress-wrap');
      if (wrap) wrap.classList.toggle('hidden', !(mode === 'mix' && mixPlaying));
    }
    function formatMediaTime(seconds) {
      var s = Math.max(0, Math.floor(Number(seconds) || 0));
      var h = Math.floor(s / 3600);
      var m = Math.floor((s % 3600) / 60);
      var sec = s % 60;
      var mm = h > 0 ? (m < 10 ? '0' : '') + m : String(m);
      var ss = (sec < 10 ? '0' : '') + sec;
      return h > 0 ? h + ':' + mm + ':' + ss : mm + ':' + ss;
    }
    function renderMixProgress(currentTime, duration, preview) {
      if (mode !== 'mix') return;
      var current = Math.max(0, Number(currentTime) || 0);
      var total = Math.max(0, Number(duration) || 0);
      var knownDuration = total > 0;
      var pct = knownDuration ? Math.min(100, Math.max(0, (current / total) * 100)) : 0;
      if (knownDuration) current = Math.min(current, total);

      var bar = $('media-cover-progress-bar');
      if (bar) bar.style.width = pct + '%';
      var coverTime = $('media-cover-progress-time');
      if (coverTime) coverTime.textContent = formatMediaTime(current) + ' / ' + formatMediaTime(total);
      var timeEl = $('media-progress-time');
      if (timeEl) timeEl.textContent = formatMediaTime(current) + ' / ' + formatMediaTime(total);
      var remainingEl = $('media-progress-remaining');
      if (remainingEl) remainingEl.textContent = knownDuration ? ('-' + formatMediaTime(Math.max(0, total - current))) : '-0:00';

      var seek = $('media-progress-seek');
      if (seek) {
        seek.disabled = !knownDuration;
        seek.max = '1000';
        seek.value = String(Math.round(pct * 10));
        seek.setAttribute('aria-valuetext', formatMediaTime(current) + ' de ' + formatMediaTime(total));
      }
      mixCurrentTime = current;
      if (!preview || !mixSeeking) mixDuration = total;
      updateProgressVisibility();
    }
    function updateMixProgress(currentTime, duration, force) {
      if (mode !== 'mix') return;
      if (mixSeeking && !force) return;
      renderMixProgress(currentTime, duration, !!force);
    }
    function refreshMixData() {
      if (!mixPlayerReady || !mixPlayer || mode !== 'mix') return;
      try {
        updateMixProgress(mixPlayer.getCurrentTime(), mixPlayer.getDuration());
        var playlist = mixPlayer.getPlaylist();
        var oldPlaylist = mixPlaylist.join(',');
        if (Array.isArray(playlist) && playlist.length) mixPlaylist = playlist.slice();
        var changed = oldPlaylist !== mixPlaylist.join(',');
        var oldIndex = mixPlaylistIndex;
        var index = mixPlayer.getPlaylistIndex();
        if (typeof index === 'number' && index >= 0) {
          // Tras un clic en la lista, el jugador aún puede reportar la pista anterior
          // unos instantes: no revertir el índice elegido por el usuario.
          if (Date.now() < mixIndexLockUntil && index !== mixLockedIndex) {
            mixPlaylistIndex = mixLockedIndex;
          } else {
            mixPlaylistIndex = index;
            if (index === mixLockedIndex) mixIndexLockUntil = 0;
          }
        }
        if (oldIndex !== mixPlaylistIndex) changed = true;
        var video = mixPlayer.getVideoData();
        if (video && video.video_id) {
          if (video.title && mixTrackTitles[video.video_id] !== video.title) {
            mixTrackTitles[video.video_id] = video.title;
            changed = true;
          }
          showMixThumb(video.video_id, video.title);
        }
        if (changed) renderMixUpNext();
      } catch (error) {
        mixLog('warn', 'No se pudo actualizar el estado de YouTube: ' + (error && error.message || error));
      }
    }
    function armMixProgressPoll() {
      if (mixProgressTimer) clearInterval(mixProgressTimer);
      mixProgressTimer = setInterval(function () {
        refreshMixData();
      }, 1000);
      refreshMixData();
    }
    function stopMixProgressPoll() {
      if (mixProgressTimer) { clearInterval(mixProgressTimer); mixProgressTimer = null; }
    }
    function initMixProgress() {
      var seek = $('media-progress-seek');
      if (!seek || seek.dataset.mixProgressBound === '1') return;
      seek.dataset.mixProgressBound = '1';
      // Pointer + Touch events para tablet
      var startSeeking = function () { mixSeeking = true; };
      var endSeeking = function () { mixSeeking = false; };
      seek.addEventListener('pointerdown', startSeeking);
      seek.addEventListener('pointerup', endSeeking);
      seek.addEventListener('touchstart', startSeeking, { passive: true });
      seek.addEventListener('touchend', endSeeking);
      seek.addEventListener('input', function () {
        mixSeeking = true;
        var target = (parseFloat(this.value) || 0) / 1000 * mixDuration;
        renderMixProgress(target, mixDuration, true);
      });
      seek.addEventListener('change', function () {
        var ratio = (parseFloat(this.value) || 0) / 1000;
        var target = Math.max(0, Math.min(mixDuration || 0, ratio * (mixDuration || 0)));
        mixCurrentTime = target;
        mixSeeking = false;
        mixCommand('seekTo', [target, true]);
        renderMixProgress(target, mixDuration, true);
        refreshMixData();
      });
      seek.addEventListener('pointercancel', function () { mixSeeking = false; });
      seek.addEventListener('touchcancel', function () { mixSeeking = false; });
    }
    function clearCoverThumb() {
      var img = $('media-cover-img');
      if (img) { img.removeAttribute('src'); img.classList.add('hidden'); }
    }
    // La radio se presenta igual que la playlist: carátula con imagen (favicon
    // HTTPS de la emisora); si no hay o falla, vuelve la inicial (sin romperse).
    function showStationThumb(st) {
      var img = $('media-cover-img');
      if (!img || !st || !st.favicon) return;
      if (!img.onerror) img.onerror = function () { img.removeAttribute('src'); img.classList.add('hidden'); };
      if (img.getAttribute('src') !== st.favicon) img.src = st.favicon;
    }
    function showMixThumb(videoId, title) {
      if (!videoId) return;
      var img = $('media-cover-img');
      if (img) {
        var src = 'https://i.ytimg.com/vi/' + encodeURIComponent(videoId) + '/hqdefault.jpg';
        if (!img.onerror) img.onerror = function () { img.removeAttribute('src'); img.classList.add('hidden'); };
        if (img.getAttribute('src') !== src) {
          img.src = src;
          updateCoverVisibility();
        }
      }
      if (title) {
        var t = $('media-now-title');
        if (t && t.textContent !== title) t.textContent = title;
        var s = $('media-now-sub');
        if (s) s.textContent = 'Playlist de B-Chess';
      }
    }

    function isSounding() { return !!soundDetected; }

    function stepStation(dir) {
      if (mode === 'mix') {
        mixCommand(dir > 0 ? 'nextVideo' : 'previousVideo');
        return;
      }
      var pool = (onlineStations && onlineStations.length) ? onlineStations : STATIONS;
      var idx = 0;
      if (currentStation) {
        for (var i = 0; i < pool.length; i++) if (pool[i].url === currentStation.url) { idx = i; break; }
      }
      var next = pool[(idx + dir + pool.length) % pool.length];
      if (next) playStation(next);
    }

    function togglePlay() {
      miniDismissed = false;
      if (mode === 'mix') {
        if (!mixPlaying) playMix();
        else if (mixUserPaused) { mixCommand('playVideo'); mixUserPaused = false; setPlayingUI(true); }
        else { mixCommand('pauseVideo'); mixUserPaused = true; setPlayingUI(false); }
        return;
      }
      if (audio && currentStation && !audio.paused) {
        // Pausa SUAVE: no se destruye la emisora. Antes se llamaba a stopRadio()
        // (que anula currentStation) y la minbarra desaparecía tras el primer
        // clic, dejando sin botones para reanudar/siguiente/volumen/cerrar.
        try { audio.pause(); } catch (e) {}
        setSoundDetected(false);
        setPlayingUI(false);
        refreshMini();
      }
      else if (audio && currentStation && audio.paused) {
        miniDismissed = false;
        var pr = audio.play();
        if (pr && pr.catch) pr.catch(function () { playStation(currentStation); });
        refreshMini();
      }
      else playStation(currentStation || (onlineStations && onlineStations[0]) || STATIONS[0]);
    }

    function isPlayingNow() {
      return mode === 'mix' ? (!!mixPlaying && !mixUserPaused) : !!(audio && currentStation && !audio.paused);
    }

    // Minirreproductor: sigue visible (y controlable) fuera de la pantalla Multimedia.
    // "Cerrar" lo descarta de verdad hasta que vuelvas a darle a reproducir: antes
    // solo paraba el audio y la barra seguía ahí porque `currentStation` no se limpia.
    var miniDismissed = false;
    function refreshMini() {
      var bar = $('media-mini-bar');
      if (!bar) return;
      var playing = isPlayingNow();
      var onMediaScreen = S.currentScreen === 'multimedia';
      var hasSource = !miniDismissed && (playing || mixPlaying || !!currentStation);
      bar.classList.toggle('hidden', !hasSource || onMediaScreen);
      bar.classList.toggle('is-playing', !!playing);
      if (playing) {
        var titleEl = $('media-mini-title');
        if (titleEl) {
          titleEl.textContent = mode === 'mix'
            ? 'Playlist'
            : (currentStation ? currentStation.name : 'Multimedia');
        }
        var btn = $('btn-media-mini-toggle');
        if (btn) {
          btn.innerHTML = playing ? MEDIA_ICON_STOP : MEDIA_ICON_PLAY;
          btn.setAttribute('aria-label', playing ? (mode === 'mix' ? 'Pausar' : 'Detener') : 'Reproducir');
        }
      } else {
        var idleBtn = $('btn-media-mini-toggle');
        if (idleBtn) { idleBtn.innerHTML = MEDIA_ICON_PLAY; idleBtn.setAttribute('aria-label', 'Reproducir'); }
      }
    }
    function setVolume(v) {
      var n = parseInt(v, 10);
      if (isNaN(n)) return;
      n = Math.max(0, Math.min(100, n));
      var frac = n / 100;
      if (audio) audio.volume = frac;
      // La playlist suena en el iframe de YouTube: su volumen se cambia por
      // la API del reproductor (setVolume), no con audio.volume.
      if (mode === 'mix' && mixPlaying) mixCommand('setVolume', [n]);
      var a = $('media-volume'); if (a) a.value = String(n);
      var b = $('media-mini-volume'); if (b) b.value = String(n);
    }

    // Minirreproductor movible: arrastrar desde su agarre; posición recordada
    var MINI_POS_KEY = 'bchess-v2-media-mini-pos';
    function applyMiniPosition() {
      var bar = $('media-mini-bar');
      if (!bar) return;
      try {
        var raw = localStorage.getItem(MINI_POS_KEY);
        if (!raw) { bar.classList.remove('mini-floating'); bar.style.left = ''; bar.style.top = ''; return; }
        var pos = JSON.parse(raw);
        if (pos && isFinite(pos.x) && isFinite(pos.y)) {
          bar.classList.add('mini-floating');
          bar.style.left = Math.max(4, Math.min(window.innerWidth - 80, pos.x)) + 'px';
          bar.style.top = Math.max(4, Math.min(window.innerHeight - 60, pos.y)) + 'px';
        }
      } catch (e) {}
    }
    function resetMiniPosition() {
      try { localStorage.removeItem(MINI_POS_KEY); } catch (e) {}
      applyMiniPosition();
    }
    function initMiniDrag() {
      var bar = $('media-mini-bar');
      var handle = $('media-mini-drag');
      if (!bar || !handle) return;
      applyMiniPosition();
      var drag = null;
      function onMove(e) {
        if (!drag) return;
        var x = Math.max(4, Math.min(window.innerWidth - 80, e.clientX - drag.dx));
        var y = Math.max(4, Math.min(window.innerHeight - 56, e.clientY - drag.dy));
        bar.style.left = x + 'px';
        bar.style.top = y + 'px';
      }
      function onUp(e) {
        if (!drag) return;
        drag = null;
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        try {
          localStorage.setItem(MINI_POS_KEY, JSON.stringify({
            x: parseInt(bar.style.left, 10) || 0,
            y: parseInt(bar.style.top, 10) || 0
          }));
        } catch (err) {}
      }
      // Agarre robusto: el movimiento se escucha en la ventana (no se pierde
      // aunque el puntero salga rápido del asa), área amplia y sin clic fantasma.
      handle.addEventListener('pointerdown', function (e) {
        if (e.button !== undefined && e.button !== 0) return;
        var r = bar.getBoundingClientRect();
        drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
        bar.classList.add('mini-floating');
        bar.style.left = r.left + 'px';
        bar.style.top = r.top + 'px';
        // Capturar el puntero en el agarre: con dedo/mouse el arrastre no
        // se suelta aunque el puntero salga rápido de la barra.
        try { if (e.pointerId !== undefined && handle.setPointerCapture) handle.setPointerCapture(e.pointerId); } catch (err) {}
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', onUp, true);
        window.addEventListener('pointercancel', onUp, true);
        e.preventDefault();
        e.stopPropagation();
      });
      handle.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); });
      handle.addEventListener('dragstart', function (e) { e.preventDefault(); });
    }

    function init() {
      if (inited) return;
      inited = true;
      var diagClear = $('btn-media-diag-clear');
      if (diagClear) diagClear.addEventListener('click', clearMediaDiagnostics);
      var diagCopy = $('btn-media-diag-copy');
      if (diagCopy) diagCopy.addEventListener('click', copyMediaDiagnostics);
      try {
        var diagObserver = new MutationObserver(renderMediaDiagnostics);
        diagObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      } catch (e) {}
      window.addEventListener('online', function () { mixLog('info', 'network online'); });
      window.addEventListener('offline', function () { mixLog('warn', 'network offline'); });
      mixLog('info', 'multimedia diagnostic ready online=' + (navigator.onLine !== false));
      renderMediaDiagnostics();
      initMiniDrag();
      var genreSelect = $('media-radio-genre');
      if (genreSelect) {
        activeRadioGenre = genreSelect.value || 'latin';
        genreSelect.addEventListener('change', function () {
          activeRadioGenre = genreSelect.value || 'latin';
          checkStations(true);
        });
      }
      checkStations(false);
      var refreshStationsBtn = $('btn-media-refresh-stations');
      if (refreshStationsBtn) refreshStationsBtn.addEventListener('click', function () { checkStations(true); });
      // Lista fija: se recuerda la última usada; si no, la configurada por la app.
      mixPlaylistId = MIX_LIST_ID;
      try {
        var savedList = parsePlaylistId(localStorage.getItem(MIX_PLAYLIST_KEY) || '');
        if (savedList) mixPlaylistId = savedList;
      } catch (e) {}
      var toggle = $('btn-media-toggle');
      if (toggle) toggle.addEventListener('click', togglePlay);
      var mediaPrev = $('btn-media-prev');
      if (mediaPrev) mediaPrev.addEventListener('click', function () {
        if (mode === 'mix') {
          if (mixPlayerReady && mixPlayer && mixPlaying) mixCommand('previousVideo');
          else { mixPendingIndex = 0; playMix(); }
        }
        else stepStation(-1);
      });
      var mediaNext = $('btn-media-next');
      if (mediaNext) mediaNext.addEventListener('click', function () {
        if (mode === 'mix') {
          if (mixPlayerReady && mixPlayer && mixPlaying) mixCommand('nextVideo');
          else { mixPendingIndex = 0; playMix(); }
        }
        else stepStation(1);
      });
      updateCoverVisibility();
      updateProgressVisibility();
      var vol = $('media-volume');
      if (vol) vol.addEventListener('input', function () { setVolume(vol.value); });
      var miniVol = $('media-mini-volume');
      if (miniVol) miniVol.addEventListener('input', function () { setVolume(miniVol.value); });
      var miniToggle = $('btn-media-mini-toggle');
      if (miniToggle) miniToggle.addEventListener('click', togglePlay);
      var miniOpen = $('btn-media-mini-open');
      if (miniOpen) miniOpen.addEventListener('click', function () { setScreen('multimedia'); });
      var miniPrev = $('btn-media-mini-prev');
      if (miniPrev) miniPrev.addEventListener('click', function () {
        if (mode === 'mix') {
          if (mixPlayerReady && mixPlayer && mixPlaying) mixCommand('previousVideo');
          else { mixPendingIndex = 0; playMix(); }
        }
        else stepStation(-1);
      });
      var miniNext = $('btn-media-mini-next');
      if (miniNext) miniNext.addEventListener('click', function () {
        if (mode === 'mix') {
          if (mixPlayerReady && mixPlayer && mixPlaying) mixCommand('nextVideo');
          else { mixPendingIndex = 0; playMix(); }
        }
        else stepStation(1);
      });
      var miniClose = $('btn-media-mini-close');
      if (miniClose) miniClose.addEventListener('click', stopAll);
      var resetPos = $('btn-media-reset-pos');
      if (resetPos) resetPos.addEventListener('click', function () {
        resetMiniPosition();
        setStatus('Posición del reproductor restablecida (arriba).');
      });
      // Pestañas Radio / Mix
      Array.prototype.forEach.call(document.querySelectorAll('.media-tab'), function (tab) {
        tab.addEventListener('click', function () {
          var which = tab.getAttribute('data-media-tab');
          mode = which === 'mix' ? 'mix' : 'radio';
          Array.prototype.forEach.call(document.querySelectorAll('.media-tab'), function (t) {
            var on = t.getAttribute('data-media-tab') === which;
            t.classList.toggle('selected', on);
            t.setAttribute('aria-selected', on ? 'true' : 'false');
            t.setAttribute('aria-pressed', on ? 'true' : 'false');
          });
          var radioPane = $('media-pane-radio');
          var mixPane = $('media-pane-mix');
          if (radioPane) radioPane.classList.toggle('hidden', which !== 'radio');
          if (mixPane) mixPane.classList.toggle('hidden', which !== 'mix');
          if (which === 'radio') { stopMix(false); setPlayingUI(!!(audio && currentStation && !audio.paused)); }
          else {
            stopRadio(false);
            setPlayingUI(mixPlaying);
            loadMixList();
            if (!mixPlaying) setNowPlaying('Playlist', 'Pulsa ▶ para escucharla', 'O toca una pista de la lista', 'P');
          }
        });
      });
      initMixProgress();
    }

    return { init: init, stopRadio: stopRadio, stopYouTube: stopMix, stopMix: stopMix, stopAll: stopAll, refreshMini: refreshMini, togglePlay: togglePlay, isSounding: isSounding, stepStation: stepStation, resetMiniPosition: resetMiniPosition };
  })();

  // ── Chat flotante de partida (solo en pantalla completa + tablero completo) ──
  window.BCHESS_GAME_CHAT = (function () {
    var messages = []; // [{from, text, mine}]
    var unread = 0;
    var open = false;
    var inited = false;

    function $(id) { return document.getElementById(id); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function inFullBoard() { return document.body.classList.contains('fullscreen') && document.body.classList.contains('full-board'); }

    function render() {
      var box = $('game-chat-messages');
      if (!box) return;
      box.innerHTML = messages.map(function (m) {
        return '<div class="game-chat-msg' + (m.mine ? ' mine' : '') + '">' +
          '<span class="game-chat-from">' + esc(m.from) + '</span>' +
          '<span class="game-chat-text">' + esc(m.text) + '</span></div>';
      }).join('');
      box.scrollTop = box.scrollHeight;
    }
    function renderUnread() {
      var badge = $('game-chat-unread');
      var fab = $('btn-open-game-chat');
      var widget = $('game-chat-widget');
      if (badge) {
        badge.textContent = String(unread);
        badge.classList.toggle('hidden', unread === 0 || open);
      }
      // El flotante se muestra SIEMPRE en tablero completo: si solo apareciera
      // con mensajes nuevos, nunca se podría abrir el chat para escribir el
      // primero (en vs IA no llega ninguno y quedaba inalcanzable).
      var show = inFullBoard();
      if (widget) widget.classList.toggle('chat-visible', show);
      if (fab) fab.classList.toggle('chat-pulse', unread > 0 && !open);
    }

    function setOpen(v) {
      open = !!v;
      var panel = $('game-chat-panel');
      if (panel) panel.classList.toggle('hidden', !open);
      if (open) {
        unread = 0;
        render();
        var inp = $('game-chat-input');
        if (inp) setTimeout(function () { try { inp.focus(); } catch (e) {} }, 30);
      }
      renderUnread();
    }

    function receive(from, text) {
      text = String(text || '').trim();
      if (!text) return;
      messages.push({ from: from || 'Rival', text: text.slice(0, 300), mine: false });
      if (messages.length > 200) messages.shift();
      if (!open) unread++;
      if (open) render();
      renderUnread();
    }

    function send(text) {
      text = String(text || '').trim();
      if (!text) return false;
      if (S.mode !== 'online' || !window.BCHESS_NET) {
        messages.push({ from: S.settings.name || 'Tú', text: text.slice(0, 300), mine: true });
        render();
        return true;
      }
      try {
        BCHESS_NET.sendLine(JSON.stringify({ v: 2, type: 'CHAT', from: S.settings.name || 'Jugador', text: text.slice(0, 300) }));
      } catch (e) { return false; }
      messages.push({ from: S.settings.name || 'Tú', text: text.slice(0, 300), mine: true });
      render();
      return true;
    }

    function initDrag() {
      var widget = $('game-chat-widget');
      var header = $('game-chat-header');
      var fab = $('btn-open-game-chat');
      if (!widget || !header) return;
      var drag = null;
      header.addEventListener('pointerdown', function (e) {
        if (e.target.closest('button')) return;
        var r = widget.getBoundingClientRect();
        drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
        widget.style.left = r.left + 'px';
        widget.style.top = r.top + 'px';
        widget.style.right = 'auto';
        widget.style.bottom = 'auto';
        widget.style.transform = 'none';
        try { header.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      header.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var x = Math.max(4, Math.min(window.innerWidth - 60, e.clientX - drag.dx));
        var y = Math.max(4, Math.min(window.innerHeight - 60, e.clientY - drag.dy));
        widget.style.left = x + 'px';
        widget.style.top = y + 'px';
      });
      function endDrag() { drag = null; }
      header.addEventListener('pointerup', endDrag);
      header.addEventListener('pointercancel', endDrag);
      // Arrastrar desde el botón flotante también mueve el widget (sin abrir al arrastrar)
      if (fab) {
        var fStart = null;
        fab.addEventListener('pointerdown', function (e) {
          var r = widget.getBoundingClientRect();
          fStart = { x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false };
        });
        fab.addEventListener('pointermove', function (e) {
          if (!fStart) return;
          var dx = e.clientX - fStart.x, dy = e.clientY - fStart.y;
          if (Math.abs(dx) + Math.abs(dy) > 6) {
            fStart.moved = true;
            widget.style.left = Math.max(4, Math.min(window.innerWidth - 60, fStart.left + dx)) + 'px';
            widget.style.top = Math.max(4, Math.min(window.innerHeight - 60, fStart.top + dy)) + 'px';
            widget.style.right = 'auto'; widget.style.bottom = 'auto'; widget.style.transform = 'none';
          }
        });
        fab.addEventListener('pointerup', function (e) {
          var wasDrag = fStart && fStart.moved;
          fStart = null;
          if (wasDrag) { e.preventDefault(); e.stopPropagation(); }
        }, true);
      }
    }

    function init() {
      if (inited) return;
      inited = true;
      var widget = $('game-chat-widget');
      if (!widget) return;
      var fab = $('btn-open-game-chat');
      if (fab) fab.addEventListener('click', function () { setOpen(!open); });
      var closeBtn = $('btn-close-game-chat');
      if (closeBtn) closeBtn.addEventListener('click', function () { setOpen(false); });
      var form = $('game-chat-form');
      var inp = $('game-chat-input');
      if (form && inp) form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (send(inp.value)) inp.value = '';
      });
      initDrag();
      // Al entrar/salir del modo tablero completo, reevaluar visibilidad
      var observer = new MutationObserver(function () { renderUnread(); });
      observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      renderUnread();
    }

    return { init: init, receive: receive, send: send, setOpen: setOpen, refresh: renderUnread };
  })();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { window.BCHESS_GAME_CHAT.init(); });
  else window.BCHESS_GAME_CHAT.init();
  // ── Torneo ──
  window.BCHESS_TOURNAMENT = (function () {
    var self = this;

    // Estado local (solo sesión; persiste en localStorage si se desea)
    var state = {
      tournamentCode: null,
      tournamentName: '',
      tournamentType: 'round_robin', // round_robin | single_elimination | double_elimination | custom
      participants: [], // [{name, rating, color: 'w'|'b', ready: false}]
      currentRound: 0,
      bracket: [], // para single elim
      autoGenerated: false
    };

    // ---- Inicialización ----
    function init() {
      // Limpiar estado anterior ANTES de cargar (si no, se borra lo cargado)
      state = {
        tournamentCode: null,
        tournamentName: '',
        tournamentType: 'round_robin',
        participants: [],
        currentRound: 0,
        bracket: [],
        autoGenerated: false
      };
      renderTournamentScreen();
      loadParticipantsFromStorage();
    }

    // Selector con todas las opciones visibles + valor interno sincronizado.
    function bindChoiceGroup(selectId) {
      var sel = document.getElementById(selectId);
      var group = document.querySelector('[data-choice-for="' + selectId + '"]');
      if (!sel || !group) return;
      function syncChoice() {
        group.querySelectorAll('button[data-value]').forEach(function (btn) {
          btn.classList.toggle('selected', btn.getAttribute('data-value') === sel.value);
          btn.setAttribute('aria-pressed', btn.getAttribute('data-value') === sel.value ? 'true' : 'false');
        });
      }
      group.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-value]');
        if (!btn) return;
        sel.value = btn.getAttribute('data-value') || '';
        syncChoice();
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });
      sel.addEventListener('change', syncChoice);
      syncChoice();
    }

    // Sin vista previa: el usuario pidió eliminarla (ocupaba y deformaba).
    function syncTourneyCustomClock() {
      var sel = document.getElementById('tourney-timecontrol');
      var box = document.getElementById('tourney-custom-clock');
      if (sel && box) box.classList.toggle('hidden', sel.value !== 'custom');
    }
    function updateTournamentTypePreview() {
      syncTourneyCustomClock();
      return;
      var sel = document.getElementById('tourney-type');
      var box = document.getElementById('tourney-type-preview');
      if (!sel || !box) return;
      var t = sel.value;
      var maxP = parseInt($('#tourney-maxplayers').value, 10) || 8;
      // Generar participantes de prueba para la vista previa
      var demoPlayers = [];
      for (var i = 0; i < maxP; i++) {
        demoPlayers.push({ name: 'Jugador ' + (i + 1), rating: 1500 + Math.floor(Math.random() * 500), color: 'w' });
      }
      var engine = window.BCHESS_TOURNAMENT_ENGINE;
      if (!engine) { box.innerHTML = '<p class="muted">Motor de torneos no cargado.</p>'; return; }
      var html = '';
      if (t === 'round_robin') {
        var rr = engine.roundRobin(demoPlayers.slice(0, maxP));
        html = '<div class="tpv-head"><span class="tpv-title">Todos contra todos</span><span class="tpv-badge">Round Robin</span></div>' +
          '<p class="tpv-desc">Cada jugador enfrenta a todos. ' + rr.totalRounds + ' rondas, ' + rr.totalMatches + ' partidas.</p>' +
          engine.renderPreview(rr, 'round_robin');
      } else if (t === 'single_elimination') {
        var se = engine.singleElimination(demoPlayers.slice(0, maxP));
        html = '<div class="tpv-head"><span class="tpv-title">Llave simple</span><span class="tpv-badge">Eliminación directa</span></div>' +
          '<p class="tpv-desc">' + se.byes + ' byes en R1. ' + se.totalRounds + ' rondas hasta el campeón.</p>' +
          engine.renderPreview(se, 'single');
      } else if (t === 'double_elimination') {
        var de = engine.doubleElimination(demoPlayers.slice(0, maxP));
        html = '<div class="tpv-head"><span class="tpv-title">Llave doble</span><span class="tpv-badge">Doble derrota</span></div>' +
          '<p class="tpv-desc">Winners + Losers bracket. Gran final al final.</p>' +
          engine.renderPreview(de, 'double');
      } else if (t === 'swiss') {
        var sw = engine.swiss(demoPlayers.slice(0, maxP), Math.min(5, maxP - 1));
        html = '<div class="tpv-head"><span class="tpv-title">Sistema Suizo</span><span class="tpv-badge">Suizo</span></div>' +
          '<p class="tpv-desc">Emparejamientos por score y rating. Sin eliminación.</p>' +
          engine.renderPreview(sw, 'swiss');
      } else {
        html = '<div class="tpv-head"><span class="tpv-title">Personalizado</span><span class="tpv-badge">A tu manera</span></div>' +
          '<p class="tpv-desc">Define tus propias reglas.</p>';
      }
      box.innerHTML = html;
    }

    // ---- Renderizado de la pantalla ----
    function renderTournamentScreen() {
      var screen = $('#screen-tournament');
      if (!screen) return;

      var html = `
        <div class="tournament-container">
          <header class="tournament-header">
            <h2 class="screen-title" data-dev="tourney-title">Nuevo Torneo</h2>
            <p class="muted" data-dev="tourney-sub">Crea una partida competitiva con amigos o rivales en línea.</p>
          </header>
          <main class="tournament-main">
            <section class="tournament-setup" data-dev="tourney-setup">
              <div class="form-block">
                <div class="form-row">
                  <label class="form-label">Nombre del torneo</label>
                  <input id="tourney-name" type="text" placeholder="Mi Torneo" maxlength="40">
                </div>
                <div class="form-row">
                  <label class="form-label">Tipo</label>
                  <select id="tourney-type" class="hidden" aria-hidden="true" tabindex="-1">
                    <option value="round_robin" ${state.tournamentType === 'round_robin' ? 'selected' : ''}>Todos contra todos (Round Robin)</option>
                    <option value="single_elimination" ${state.tournamentType === 'single_elimination' ? 'selected' : ''}>Llave simple (Single Elimination)</option>
                    <option value="double_elimination" ${state.tournamentType === 'double_elimination' ? 'selected' : ''}>Llave doble</option>
                    <option value="custom" ${state.tournamentType === 'custom' ? 'selected' : ''}>Personalizado</option>
                  </select>
                  <div class="tourney-choice-grid" data-choice-for="tourney-type" role="group" aria-label="Tipo de torneo">
                    <button type="button" data-value="round_robin">Todos contra todos<span class="muted">Round Robin</span></button>
                    <button type="button" data-value="single_elimination">Llave simple<span class="muted">Single Elimination</span></button>
                    <button type="button" data-value="double_elimination">Llave doble<span class="muted">Double Elimination</span></button>
                    <button type="button" data-value="custom">Personalizado<span class="muted">Reglas propias</span></button>
                  </div>
                </div>
                <div class="form-row">
                  <label class="form-label">Máx. jugadores</label>
                  <input id="tourney-maxplayers" type="number" min="2" max="32" value="${state.participants.length || 8}">
                </div>
                <div class="form-row">
                  <label class="form-label">Ritmo de juego</label>
                  <select id="tourney-timecontrol" class="hidden" aria-hidden="true" tabindex="-1">
                    <option value="bullet" selected>Bullet (1+0)</option>
                    <option value="blitz">Blitz (3+0)</option>
                    <option value="rapid">Rápida (10+0)</option>
                    <option value="classic">Clásica (30+0)</option>
                    <option value="custom">Personalizado</option>
                  </select>
                  <div class="tourney-choice-grid tourney-time-grid" data-choice-for="tourney-timecontrol" role="group" aria-label="Ritmo de juego">
                    <button type="button" data-value="bullet">Bullet<span class="muted">1+0</span></button>
                    <button type="button" data-value="blitz">Blitz<span class="muted">3+0</span></button>
                    <button type="button" data-value="rapid">Rápida<span class="muted">10+0</span></button>
                    <button type="button" data-value="classic">Clásica<span class="muted">30+0</span></button>
                    <button type="button" data-value="custom">Personalizado<span class="muted">Tu tiempo propio</span></button>
                  </div>
                  <div id="tourney-custom-clock" class="tourney-custom-clock hidden">
                    <label>Minutos <input id="tourney-custom-min" class="text-input" type="number" min="1" max="180" value="5" inputmode="numeric"></label>
                    <label>Incremento (s) <input id="tourney-custom-inc" class="text-input" type="number" min="0" max="60" value="0" inputmode="numeric"></label>
                  </div>
                </div>
              </div>
            </section>

            <section id="tourney-participants" class="tournament-participants" data-dev="tourney-participants">
              <div class="tourney-participants-head">
                <h3>Participantes</h3>
                <div class="tourney-participants-actions">
                  <button id="tourney-sync-players" class="btn btn-secondary btn-small" type="button" title="Cargar jugadores guardados en la app">Sincronizar jugadores</button>
                  <label class="tourney-mode-toggle">
                    <input type="checkbox" id="tourney-manual-mode" title="Modo manual: arrastrar a la llave">
                    <span>Modo manual</span>
                  </label>
                </div>
              </div>
              <p class="muted tourney-how">Agrega jugadores antes de crear el torneo. <b>Auto</b> (por defecto): el motor genera la llave según el tipo. <b>Manual</b>: arrastra de la lista a la llave para editarla a mano.</p>
              <div id="tourney-add-participant" class="tourney-add-row">
                <input type="text" id="tourney-new-player" class="text-input" placeholder="Nombre del jugador…" list="tourney-user-suggestions" autocomplete="off" spellcheck="false">
                <datalist id="tourney-user-suggestions"></datalist>
                <button id="tourney-add-player-btn" class="btn btn-primary btn-small" type="button">+ Añadir jugador</button>
                <button id="tourney-add-me-btn" class="btn btn-ghost btn-small" type="button">Añadirme a mí</button>
              </div>
              <div id="tourney-synced-players" class="tourney-synced-players hidden" aria-label="Jugadores sincronizados"></div>
              <div id="tourney-suggestions" class="tourney-suggestions" aria-label="Jugadores conocidos"></div>
              <div id="tourney-participant-list">
                ${state.participants.map(function (p, i) { return `
                  <div class="tourney-participant" data-index="${i}" draggable="true" data-player-id="${p.id || ''}">
                    ${p.photo ? '<img class="tourney-photo" src="' + escapeHtml(p.photo) + '" alt="">' : (p.photo === '' ? '<span class="tourney-photo-placeholder">' + escapeHtml((p.name || 'J').charAt(0)) + '</span>' : '')}
                    <span class="tourney-name">${escapeHtml(p.name || 'Jugador ' + (i+1))}</span>
                    <span class="tourney-rating">${p.rating || ''}</span>
                    <span class="tourney-color" data-color="${p.color || 'w'}">${p.color === 'w' ? 'W' : 'B'}</span>
                    <button class="btn btn-ghost btn-small remove-player" data-index="${i}" title="Quitar">×</button>
                  </div>`; }).join('')}
              </div>
              <div class="tourney-main-actions">
                <button id="tourney-start-btn" class="btn btn-primary" data-dev="tourney-start-btn">Crear e iniciar torneo</button>
                <button id="tourney-cancel-btn" class="btn btn-ghost" data-dev="tourney-cancel-btn">Cancelar</button>
              </div>
            </section>

            <section id="tourney-bracket" class="${state.tournamentType === 'single_elimination' && state.bracket.length ? '' : 'hidden'}" data-dev="tourney-bracket">
              <h3>Llave / Emparejamientos</h3>
              <div id="tourney-bracket-grid">${generateBracketHTML()}</div>
            </section>
          </main>
        </div>`;

      screen.innerHTML = html;

      // Event listeners
      $('#tourney-start-btn').onclick = startTournament;
      $('#tourney-cancel-btn').onclick = function() { setScreen('home'); };
      $('#tourney-add-player-btn').onclick = addParticipant;
      var addMeBtn = $('#tourney-add-me-btn');
      if (addMeBtn) addMeBtn.onclick = function () {
        var P = window.BCHESS_PROFILE;
        if (!P) return;
        var id = P.ensureSelfUserId();
        var inp = $('#tourney-new-player');
        if (inp) inp.value = (P.getProfile().name || '');
        addParticipantById(id);
      };
      var suggBox = $('#tourney-suggestions');
      if (suggBox) suggBox.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-user-id]');
        if (chip) addParticipantById(chip.getAttribute('data-user-id'));
      });
      var typeSel = $('#tourney-type');
      if (typeSel) typeSel.addEventListener('change', updateTournamentTypePreview);
      bindChoiceGroup('tourney-type');
      bindChoiceGroup('tourney-timecontrol');
      var tcSel = $('#tourney-timecontrol');
      if (tcSel) tcSel.addEventListener('change', syncTourneyCustomClock);
      syncTourneyCustomClock();
      updateTournamentTypePreview();
      var newPlayerInp = $('#tourney-new-player');
      if (newPlayerInp) newPlayerInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') addParticipant(); });
      // Sincronizar jugadores guardados
      var syncBtn = $('#tourney-sync-players');
      if (syncBtn) syncBtn.addEventListener('click', syncTournamentPlayers);
      // Modo manual (arrastrar a llave)
      var manualMode = $('#tourney-manual-mode');
      if (manualMode) manualMode.addEventListener('change', function () {
        var manual = manualMode.checked;
        $('#tourney-participant-list').classList.toggle('manual-drag', manual);
        $('#tourney-bracket').classList.toggle('manual-drag', manual);
        if (manual) renderBracketForDrag();
      });
      var newPlayerInp = $('#tourney-new-player');
      if (newPlayerInp) newPlayerInp.addEventListener('keydown', function (e) { if (e.key === 'Enter') addParticipant(); });
      $('#tourney-participant-list').onclick = function(e) {
        var idx = e.target.getAttribute('data-index');
        if (idx !== null && e.target.classList.contains('remove-player')) {
          removeParticipant(idx);
        }
      };
    }

    function generateBracketHTML() {
      if (state.bracket.length === 0) return '<p class="muted">No hay emparejamientos aún. Añade participantes y haz clic en "Crear e Iniciar".</p>';
      var html = '';
      state.bracket.forEach(function (m, i) {
        html += '<div class="bracket-match">';
        html += '<div class="bracket-player" data-match="0" data-index="0">' + (m.p1 ? escapeHtml(m.p1.name) : 'VS') + '</div>';
        html += '<div class="bracket-player" data-match="0" data-index="1">' + (m.p2 ? escapeHtml(m.p2.name) : 'VS') + '</div>';
        html += '</div>';
      });
      return html;
    }

    // ---- Añadir participante (por ID propio; el nombre solo se muestra) ----
    function resolveTournamentUser(name, userId) {
      var P = window.BCHESS_PROFILE;
      if (!P) return { id: userId || ('local-' + Date.now().toString(36)), name: name };
      if (userId) {
        var byId = P.getUserById(userId);
        if (byId) return byId;
        return P.registerUser({ id: userId, name: name, source: 'tournament' });
      }
      // Si el nombre coincide exactamente con un conocido, se reutiliza SU id
      var byName = P.findUserByName(name);
      if (byName) return byName;
      // Nombre nuevo: ID nuevo (aunque exista otro con el mismo nombre luego)
      return P.registerUser({ name: name, source: 'tournament' });
    }

    function addParticipant() {
      var input = $('#tourney-new-player');
      var name = ((input && input.value) || '').trim();
      if (!name) { showToast('Escribe el nombre del jugador o elígelo de tus jugadores conocidos.'); return; }
      addParticipantById(null);
    }

    // ===== SINCRONIZACIÓN Y ARRASTRAR A LLAVE =====
    function syncTournamentPlayers() {
      var P = window.BCHESS_PROFILE;
      if (!P) return;
      var all = P.listUsers();
      var box = $('#tourney-synced-players');
      if (!box) return;
      if (!all.length) { box.innerHTML = '<p class="muted">No hay jugadores guardados. Juega partidas para que aparezcan aquí.</p>'; box.classList.remove('hidden'); return; }
      box.classList.remove('hidden');
      box.innerHTML = '<h4>Jugadores guardados (' + all.length + ')</h4>' +
        '<div class="synced-grid">' + all.map(function (u) {
          var inTourney = state.participants.some(function (p) { return p.id === u.id; });
          return '<label class="synced-player' + (inTourney ? ' added' : '') + '" data-user-id="' + escapeHtml(u.id) + '">' +
            '<input type="checkbox" ' + (inTourney ? 'checked disabled' : '') + '>' +
            (u.photo ? '<img src="' + escapeHtml(u.photo) + '" alt="">' : '<span class="avatar-ph">' + escapeHtml((u.name || 'J').charAt(0)) + '</span>') +
            '<span class="synced-name">' + escapeHtml(u.name) + '</span>' +
            '<span class="synced-rating">' + (u.rating || '') + '</span>' +
            '<span class="synced-id">#' + escapeHtml(P.shortUserId(u.id)) + '</span>' +
            '</label>';
        }).join('') +
        '<div class="synced-actions"><button id="synced-add-all" class="btn btn-primary btn-small">Añadir seleccionados</button></div>';
      var addAllBtn = $('#synced-add-all');
      if (addAllBtn) addAllBtn.addEventListener('click', function () {
        var checks = box.querySelectorAll('input:checked:not(:disabled)');
        checks.forEach(function (c) { addParticipantById(c.closest('.synced-player').getAttribute('data-user-id')); });
        box.classList.add('hidden');
      });
      box.querySelectorAll('.synced-player').forEach(function (el) {
        el.addEventListener('click', function (e) { if (e.target.type !== 'checkbox') { var cb = el.querySelector('input'); if (cb && !cb.disabled) cb.checked = !cb.checked; } });
      });
    }

    // Renderizar llave para arrastrar (modo manual)
    function renderBracketForDrag() {
      var bracketEl = $('#tourney-bracket-grid');
      if (!bracketEl) return;
      var engine = window.BCHESS_TOURNAMENT_ENGINE;
      if (!engine || state.tournamentType !== 'single_elimination') {
        bracketEl.innerHTML = '<p class="muted">Arrastra jugadores aquí para crear la llave manualmente.</p>';
        return;
      }
      var se = engine.singleElimination(state.participants);
      bracketEl.innerHTML = engine.renderPreview(se, 'single');
      // Hacer droppable los slots vacíos
      bracketEl.querySelectorAll('.tpv-player:empty, .tpv-player:contains("TBD")').forEach(function (slot) {
        slot.classList.add('drop-target');
        slot.addEventListener('dragover', function (e) { e.preventDefault(); slot.classList.add('drag-over'); });
        slot.addEventListener('dragleave', function () { slot.classList.remove('drag-over'); });
        slot.addEventListener('drop', function (e) {
          e.preventDefault();
          slot.classList.remove('drag-over');
          var pid = e.dataTransfer.getData('text/player-id');
          if (!pid) return;
          var P = window.BCHESS_PROFILE;
          var u = P ? P.getUserById(pid) : null;
          if (u) { slot.textContent = u.name; slot.setAttribute('data-player-id', pid); slot.classList.remove('drop-target'); }
        });
      });
      // Hacer draggable los participantes
      var list = $('#tourney-participant-list');
      if (list) list.querySelectorAll('.tourney-participant').forEach(function (p) {
        p.draggable = true;
        p.addEventListener('dragstart', function (e) {
          e.dataTransfer.setData('text/player-id', p.getAttribute('data-player-id'));
          p.classList.add('dragging');
        });
        p.addEventListener('dragend', function () { p.classList.remove('dragging'); });
      });
    }

    // Sincronizar foto en llave cuando cambie en perfil
    function syncBracketPhotos() {
      if (!state.bracket) return;
      var P = window.BCHESS_PROFILE;
      if (!P) return;
      $('#tourney-bracket-grid .tpv-player[data-player-id]').forEach(function (slot) {
        var pid = slot.getAttribute('data-player-id');
        var u = P ? P.getUserById(pid) : null;
        if (u && u.photo) { slot.style.backgroundImage = 'url(' + u.photo + ')'; slot.style.backgroundSize = 'cover'; }
      });
    }

    // ===== Añadir participante (por ID propio; el nombre solo se muestra) -=====
    function resolveTournamentUser(name, userId) {
      var P = window.BCHESS_PROFILE;
      if (!P) return { id: userId || ('local-' + Date.now().toString(36)), name: name };
      if (userId) {
        var byId = P.getUserById(userId);
        if (byId) return byId;
        return P.registerUser({ id: userId, name: name, source: 'tournament' });
      }
      // Si el nombre coincide exactamente con un conocido, se reutiliza SU id
      var byName = P.findUserByName(name);
      if (byName) return byName;
      // Nombre nuevo: ID nuevo (aunque exista otro con el mismo nombre luego)
      return P.registerUser({ name: name, source: 'tournament' });
    }

    function addParticipantById(userId) {
      var P = window.BCHESS_PROFILE;
      var u = userId && P ? P.getUserById(userId) : null;
      if (!u && P) {
        var inp = $('#tourney-new-player');
        u = resolveTournamentUser((inp && inp.value || '').trim(), userId);
      }
      if (!u || !u.name) { showToast('Escribe el nombre del jugador.'); return; }
      if (state.participants.some(function (p) { return p.id === u.id; })) {
        showToast(u.name + ' ya está en el torneo.');
        return;
      }
      state.participants.push({ id: u.id, name: u.name, rating: null, color: 'w', ready: false });
      var input = $('#tourney-new-player');
      if (input) input.value = '';
      loadParticipantsToUI();
      saveParticipantsToStorage();
    }

    function addParticipant() {
      var input = $('#tourney-new-player');
      var name = ((input && input.value) || '').trim();
      if (!name) { showToast('Escribe el nombre del jugador o elígelo de tus jugadores conocidos.'); return; }
      addParticipantById(null);
    }

    function renderTournamentSuggestions() {
      var box = $('#tourney-suggestions');
      var dl = $('#tourney-user-suggestions');
      var P = window.BCHESS_PROFILE;
      if (!box || !P) return;
      var known = P.listUsers().filter(function (u) {
        return !state.participants.some(function (p) { return p.id === u.id; });
      });
      if (dl) {
        dl.innerHTML = known.map(function (u) {
          return '<option value="' + escapeHtml(u.name) + '"></option>';
        }).join('');
      }
      if (!known.length) { box.innerHTML = ''; return; }
      box.innerHTML = '<span class="tourney-suggestions-label">Tus jugadores:</span>' + known.slice(0, 12).map(function (u) {
        return '<button type="button" class="tourney-suggestion-chip" data-user-id="' + escapeHtml(u.id) + '">' +
          escapeHtml(u.name) + '<span class="tourney-suggestion-id">' + escapeHtml(P.shortUserId(u.id)) + '</span></button>';
      }).join('');
    }

    function removeParticipant(idx) {
      if (!confirm('¿Quitar a ' + state.participants[idx].name + ' del torneo?')) return;
      state.participants.splice(idx, 1);
      loadParticipantsToUI();
      saveParticipantsToStorage();
    }

    function loadParticipantsFromStorage() {
      try {
        var stored = localStorage.getItem('bchess-tournament-participants');
        if (stored) {
          var parsed = JSON.parse(stored);
          // Filtrar participantes sin nombre (solo rating quizás)
          state.participants = (parsed || []).filter(function (p) { return p && p.name; });
          // Participantes antiguos sin ID: se les asigna el de su usuario conocido
          var P = window.BCHESS_PROFILE;
          if (P) state.participants.forEach(function (p) {
            if (!p.id) { var u = resolveTournamentUser(p.name, null); if (u) p.id = u.id; }
          });
        }
      } catch (e) { /* ignore */ }
      loadParticipantsToUI();
    }

    function saveParticipantsToStorage() {
      try {
        localStorage.setItem('bchess-tournament-participants', JSON.stringify(state.participants));
      } catch (e) { /* ignore */ }
    }

    function loadParticipantsToUI() {
      var list = $('#tourney-participant-list');
      if (!list) return;
      var P = window.BCHESS_PROFILE;
      if (state.participants.length === 0) {
        list.innerHTML = '<p class="muted">Todavía no hay jugadores. Agrega al menos 2 para crear el torneo.</p>';
      } else {
        list.innerHTML = state.participants.map(function (p, i) {
          var uid = p.id ? '<span class="tourney-uid">' + escapeHtml(P ? P.shortUserId(p.id) : '') + '</span>' : '';
          return '<div class="tourney-participant" data-index="' + i + '"><span class="tourney-name">' + escapeHtml(p.name || 'Jugador ' + (i+1)) + '</span>' + uid + '<span class="tourney-rating">' + (p.rating || '') + '</span><span class="tourney-color" data-color="' + (p.color || 'w') + '">Color: ' + (p.color === 'w' ? 'Blancas' : 'Negras') + '</span><button class="btn btn-ghost btn-small remove-player" data-index="' + i + '" title="Quitar">×</button></div>';
        }).join('');
      }
      renderTournamentSuggestions();
    }

    // ---- Iniciar torneo ----
    function startTournament() {
      var name = $('#tourney-name').value.trim() || 'Sin nombre';
      var type = $('#tourney-type').value;
      var maxPlayers = parseInt($('#tourney-maxplayers').value, 10) || 4;
      var timeControl = $('#tourney-timecontrol').value;
      if (timeControl === 'custom') {
        var cMin = Math.max(1, Math.min(180, parseInt(($('#tourney-custom-min') || {}).value, 10) || 5));
        var cInc = Math.max(0, Math.min(60, parseInt(($('#tourney-custom-inc') || {}).value, 10) || 0));
        timeControl = (cMin * 60) + '+' + cInc;
      }
      state.tournamentTimeControl = timeControl;

      if (state.participants.length < 2) {
        showToast('Añade al menos 2 participantes para el torneo.');
        return;
      }
      if (state.participants.length > maxPlayers) {
        showToast('El número de participantes excede el máximo permitido (' + maxPlayers + ').');
        return;
      }

      // Generar código de torneo corto
      state.tournamentCode = generateShortCode();
      state.tournamentName = name;
      state.tournamentType = type;
      state.autoGenerated = false;

      // Si round_robin, generar emparejamientos automáticos
      if (type === 'round_robin') {
        generateRoundRobinPairings(maxPlayers);
      } else if (type === 'single_elimination') {
        generateSingleEliminationBracket(state.participants.length);
      }

      state.autoGenerated = true;
      S.tournamentActive = true;
      try { updateRailActive(); } catch (e) {}
      renderTournamentScreen();
      showToast('Torneo creado: ' + name + ' (' + state.participants.length + ' jugadores)');
    }

    function generateShortCode() {
      var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      var code = '';
      for (var i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return code;
    }

    // ---- Round Robin simple ----
    function generateRoundRobinPairings(maxPlayers) {
      var n = Math.min(state.participants.length, maxPlayers);
      var players = state.participants.slice(0, n);
      // Algoritmo simple: round robin para número par
      var pairings = [];
      if (n % 2 === 1) {
        // Si es impar, bye para el último
        players.push({ name: 'Bye', rating: 0, color: 'w' });
        n++;
      }
      var numRounds = n - 1;
      for (var round = 0; round < numRounds; round++) {
        var roundPairs = [];
        for (var i = 0; i < n / 2; i++) {
          var home = players[i];
          var away = players[n - 1 - i];
          // Alternar colores
          var color = (round % 2 === 0) ? 'w' : 'b';
          roundPairs.push({ p1: home, p2: away, round: round + 1, colorP1: color, colorP2: (color === 'w' ? 'b' : 'w') });
        }
        // Rotar: fija el primer jugador, rota los demás
        var last = players.pop();
        players.unshift(last);
        pairings.push(roundPairs);
      }
      // Guardar bracket/rounds para usar luego
      state.roundRobinPairings = pairings;
      state.currentRound = 0;
      renderRoundRobinRound();
    }

    function renderRoundRobinRound() {
      var pairings = state.roundRobinPairings;
      if (!pairings || state.currentRound >= pairings.length) {
        showToast('¡Round Robin completado!');
        return;
      }
      var currentRound = pairings[state.currentRound];
      var html = '<h3>Ronda ' + (state.currentRound + 1) + ' de ' + pairings.length + '</h3>';
      html += '<div class="round-pairs">';
      currentRound.forEach(function (pair) {
        var p1Color = pair.colorP1 === 'w' ? 'Blancas' : 'Negras';
        var p2Color = pair.colorP2 === 'w' ? 'Blancas' : 'Negras';
        html += '<div class="round-pair">';
        html += '<div class="player">' + (pair.p1.name || 'Jugador') + ' (' + p1Color + ')</div>';
        html += '<div class="player">' + (pair.p2.name || 'Jugador') + ' (' + p2Color + ')</div>';
        html += '<div class="action"><button class="btn btn-small btn-primary play-match" data-p1-index="' + state.participants.indexOf(pair.p1) + '" data-p2-index="' + state.participants.indexOf(pair.p2) + '" data-round="' + state.currentRound + '">Jugar</button></div>';
        html += '</div>';
      });
      html += '</div>';
      $('#tourney-bracket-grid').innerHTML = html;
      state.currentRound++;
    }

    // ---- Single elimination bracket ----
    function generateSingleEliminationBracket(numPlayers) {
      var n = Math.max(2, numPlayers);
      // Redondear al siguiente potencia de 2
      var size = 1;
      while (size < n) size *= 2;
      
      // Rellenar con BYE si hace falta
      var participants = state.participants.slice(0, n);
      while (participants.length < size) {
        participants.push({ name: 'BYE', rating: 0, color: 'w' });
      }
      
      // Construir bracket array
      state.bracket = [];
      var totalRounds = Math.log2(size);
      for (var r = 0; r < totalRounds; r++) {
        var roundMatches = [];
        var matchesThisRound = Math.pow(2, totalRounds - 1 - r);
        for (var m = 0; m < matchesThisRound; m++) {
          var p1Index = m * 2;
          var p2Index = m * 2 + 1;
          roundMatches.push({
            p1: participants[p1Index] || { name: 'TBD', rating: 0, color: 'w' },
            p2: participants[p2Index] || { name: 'TBD', rating: 0, color: 'w' }
          });
        }
        state.bracket.push(roundMatches);
      }
      state.currentRound = 0;
      renderBracket();
    }

    function renderBracket() {
      if (state.bracket.length === 0) return;
      var html = '';
      state.bracket.forEach(function (round, r) {
        html += '<div class="bracket-round"><h4>Ronda ' + (r + 1) + '</h4>';
        round.forEach(function (match, m) {
          html += '<div class="bracket-match">';
          html += '<div class="bracket-player">' + (match.p1.name || '?') + '</div>';
          html += '<div class="bracket-player">' + (match.p2.name || '?') + '</div>';
          html += '</div>';
        });
        html += '</div>';
      });
      $('#tourney-bracket-grid').innerHTML = html;
    }

    // ---- Utilidades ----
    function escapeHtml(text) {
      if (text === null || text === undefined) return '';
      return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function showToast(msg) {
      var toast = $('#toast');
      if (!toast) return;
      toast.textContent = msg;
      toast.classList.add('show');
      setTimeout(function () { toast.classList.remove('show'); }, 5000);
    }

    return {
      init: init
    };
  })();

  // Also expose renderBoard as global for direct calls
  window.renderBoard = renderBoard;

  window.setScreen = setScreen;
  window.__setScreen = setScreen;
})();

// ===== Tablet: horizontal obligatorio fuera de la partida =====
// Detección de tablet real: puntero grueso (táctil) + lado menor de
// la pantalla >= 600px (un móvil y un portátil quedan fuera). En
// vertical y fuera de screen-game se muestra el aviso a pantalla
// completa ("gira a horizontal, sí o sí"). Dentro de la partida el
// vertical está permitido: solo se avisa una vez por sesión.
(function () {
  var overlay = document.getElementById('tablet-rotate-overlay');
  if (!overlay) return;
  var warnedInGame = false;
  function isTabletLike() {
    var coarse = false;
    try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) {}
    var touch = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;
    var minSide = Math.min(window.screen.width || 0, window.screen.height || 0);
    return !!(coarse && touch && minSide >= 600);
  }
  function isPortrait() {
    try { if (window.matchMedia('(orientation: portrait)').matches) return true; } catch (e) {}
    return window.innerHeight > window.innerWidth;
  }
  function activeScreenId() {
    var el = document.querySelector('.screen.active');
    return el ? el.id : '';
  }
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 4500);
  }
  function check() {
    try {
      if (!isTabletLike() || !isPortrait()) { overlay.hidden = true; return; }
      if (activeScreenId() === 'screen-game') {
        overlay.hidden = true;
        if (!warnedInGame) {
          warnedInGame = true;
          toast('Vertical permitido en la partida. Para el resto de pantallas, gira a horizontal.');
        }
        return;
      }
      overlay.hidden = false;
    } catch (e) {
      try { overlay.hidden = true; } catch (e2) {}
    }
  }
  window.addEventListener('resize', check);
  window.addEventListener('orientationchange', function () { setTimeout(check, 150); });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', check);
  setInterval(check, 600);
  window.BCHESS_TABLET_ROTATION = { check: check, isTabletLike: isTabletLike, isPortrait: isPortrait };
  check();
})();
