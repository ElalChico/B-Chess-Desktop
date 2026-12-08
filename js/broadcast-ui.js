/*
 * B-Chess Desktop - UI de transmision en vivo (panel + indicador EN VIVO).
 *
 * El panel se inyecta solo (no depende del HTML estatico) para no interferir
 * con el resto de la interfaz. La partida en curso NUNCA se toca: la
 * transmision va por un canal WebSocket aparte.
 */
(function () {
  'use strict';

  if (!window.BCHESS_BROADCAST) return;

  var client = new window.BCHESS_BROADCAST.Client();
  var state = {
    relayUrl: '',
    relayInfo: null,
    streamId: '',
    password: '',
    live: false,
    spectators: 0,
    game: null,
    lastPublish: 0
  };

  var refs = {};

  // ------------------------------------------------------------------
  // Utilidades
  // ------------------------------------------------------------------

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  // Iconos de linea (SVG propio, sin emojis ni glows)
  var ICONS = {
    broadcast: '<path d="M4.5 9a11 11 0 0 1 15 0M7.5 12.5a7 7 0 0 1 9 0M10.5 16a3 3 0 0 1 3 0"/><circle cx="12" cy="19" r="1.3"/>',
    link: '<path d="M10 14a5 5 0 0 0 7 0l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-2 2a5 5 0 0 0 7 7l1-1"/>',
    hash: '<path d="M9 3 7 21M17 3l-2 18M4 8h17M3 16h17"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    play: '<path d="M7 5v14l11-7z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    check: '<path d="M4 12.5 9 17.5 20 6.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>'
  };

  function svgIcon(name, size) {
    var span = el('span', 'bc-ico');
    span.innerHTML = '<svg viewBox="0 0 24 24" width="' + (size || 16) + '" height="' + (size || 16) +
      '" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICONS[name] || '') + '</svg>';
    return span;
  }

  function btnWithIcon(className, icon, label, id) {
    var b = el('button', className);
    if (id) b.id = id;
    b.type = 'button';
    b.appendChild(svgIcon(icon, 15));
    b.appendChild(el('span', null, label));
    return b;
  }

  function randomCode() {
    return window.BCHESS_BROADCAST.randomId('b3');
  }

  function setStatus(text) {
    if (refs.status) {
      refs.status.textContent = text || '';
      // Estado de conexión visible (verde = emitiendo, ámbar = preparando)
      var t = String(text || '');
      refs.status.classList.toggle('is-live', t.indexOf('EN VIVO') === 0);
      refs.status.classList.toggle('is-error', t.indexOf('Error') === 0);
      refs.status.classList.toggle('is-idle', !t || t.indexOf('Preparado') === 0 || t.indexOf('Transmision detenida') === 0);
    }
    var msg = String(text || '');
    updateConnPill(
      msg.indexOf('EN VIVO') === 0 ? 'live' :
      msg.indexOf('Error') === 0 ? 'error' :
      msg.indexOf('Conectando') === 0 ? 'connecting' :
      (!msg || msg.indexOf('Preparado') === 0 || msg.indexOf('Transmision detenida') === 0) ? 'idle' : null
    );
    updateOverlayHint();
    updateSetupBroadcastButton();
  }

  // Píldora de conexión del encabezado del panel
  function updateConnPill(kind) {
    if (!refs.connPill) return;
    if (kind) refs.connPill.dataset.state = kind;
    var k = refs.connPill.dataset.state || 'idle';
    var label = refs.connPill.querySelector('.bc-pill-label');
    if (label) label.textContent = k === 'live' ? 'Conectado' : k === 'connecting' ? 'Conectando' : k === 'error' ? 'Error' : 'Desconectado';
    updateRailDot();
    updateFocusLights();
  }

  // Focos del panel: servidor (anfitrión) y transmisión conectada
  function updateFocusLights() {
    var serverOn = !!(state.connecting || state.live);
    var clientOn = !!state.live;
    if (refs.focusServer) refs.focusServer.classList.toggle('server-running', serverOn);
    if (refs.focusClient) refs.focusClient.classList.toggle('client-connected', clientOn);
    var onlineFocus = document.getElementById('conn-focus-broadcast');
    if (onlineFocus) onlineFocus.classList.toggle('on', clientOn);
  }

  // Luz del botón "Transmisión" del rail: gris si está apagada, verde si emite
  function updateRailDot() {
    var dot = document.querySelector('[data-rail="broadcast"] .rail-broadcast-dot');
    if (!dot) return;
    var live = !!state.live;
    dot.setAttribute('data-state', live ? 'connected' : 'disconnected');
    dot.title = live ? 'Transmisión EN VIVO' : 'Transmisión desconectada';
  }

  // Texto de ayuda del panel enfocado (overlay)
  function updateOverlayHint() {
    if (!refs.overlayHint) return;
    var live = !!state.live;
    refs.overlayHint.classList.toggle('is-live', live);
    refs.overlayHint.textContent = live
      ? 'Conectado · EN VIVO' + (state.streamId ? ' · ' + state.streamId : '') + '. Puedes guardar y seguir configurando.'
      : 'Sin transmitir. Configura la conexión y pulsa «Transmitir partida».';
  }

  // El botón de la configuración de partida refleja si ya hay transmisión
  function updateSetupBroadcastButton() {
    var b = document.getElementById('btn-setup-broadcast');
    if (!b) return;
    b.classList.toggle('broadcast-connected', !!state.live);
    b.textContent = state.live ? 'Transmisión conectada' : 'Configurar transmisión';
  }

  // Historial de jugadas de la transmisión (emitidas o recibidas)
  var moveLog = [];
  function logBroadcastMove(san, extraClass) {
    if (!san) return;
    moveLog.push({ san: san, cls: extraClass || '' });
    if (moveLog.length > 200) moveLog.shift();
    var box = document.getElementById('broadcast-moves');
    if (!box) return;
    box.innerHTML = '';
    moveLog.forEach(function (m, i) {
      var span = el('span', 'bcast-mv ' + m.cls, (i % 2 === 0 ? (Math.floor(i / 2) + 1) + '. ' : '') + m.san);
      box.appendChild(span);
    });
    box.scrollTop = box.scrollHeight;
  }

  function toast(text) {
    try {
      if (typeof window.showToast === 'function') window.showToast(text);
    } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------
  // Badge EN VIVO
  // ------------------------------------------------------------------

  function ensureBadge() {
    if (refs.badge) return refs.badge;
    var badge = el('div', 'broadcast-live-badge');
    badge.id = 'broadcast-live-badge';
    badge.appendChild(el('span', 'dot'));
    badge.appendChild(el('span', null, 'EN VIVO'));
    var count = el('span', null, '0');
    count.id = 'broadcast-live-count';
    badge.appendChild(count);
    document.body.appendChild(badge);
    refs.badge = badge;
    refs.badgeCount = count;
    return badge;
  }

  function updateBadge() {
    var badge = ensureBadge();
    if (state.live) {
      badge.classList.add('visible');
      if (refs.badgeCount) refs.badgeCount.textContent = String(state.spectators);
    } else {
      badge.classList.remove('visible');
    }
  }

  // ------------------------------------------------------------------
  // Visor de espectador (iframe aislado: no toca la partida)
  // ------------------------------------------------------------------

  function ensureViewer() {
    if (refs.viewer) return refs.viewer;
    var viewer = el('div', 'broadcast-viewer');
    viewer.id = 'broadcast-viewer';
    var head = el('div', 'broadcast-viewer-head');
    var title = el('span', null, 'Transmision en vivo');
    title.id = 'broadcast-viewer-title';
    var close = el('button', 'btn btn-ghost', 'Cerrar');
    close.addEventListener('click', function () { closeViewer(); });
    head.appendChild(title);
    head.appendChild(close);
    var frame = el('iframe');
    frame.id = 'broadcast-viewer-frame';
    frame.setAttribute('title', 'Espectador B-Chess');
    viewer.appendChild(head);
    viewer.appendChild(frame);
    document.body.appendChild(viewer);
    refs.viewer = viewer;
    refs.viewerFrame = frame;
    refs.viewerTitle = title;
    return viewer;
  }

  function openOverlay(url, title) {
    var viewer = ensureViewer();
    if (refs.viewerFrame) refs.viewerFrame.src = url;
    if (refs.viewerTitle) refs.viewerTitle.textContent = title || 'Transmision en vivo';
    viewer.classList.add('visible');
  }

  function openViewer() {
    var base = window.BCHESS_BROADCAST.toWebSocketBase(state.relayUrl);
    var httpBase = base.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
    var query = '?stream=' + encodeURIComponent(state.streamId) +
      '&relay=' + encodeURIComponent(base) +
      '&name=' + encodeURIComponent(state.spectatorName || 'Espectador');
    if (state.password) query += '&password=' + encodeURIComponent(state.password);
    // Autoguardado del PGN de la transmisión (opción de Ajustes)
    try {
      var cfg = JSON.parse(localStorage.getItem('bchess-v2-settings') || '{}');
      if (cfg.autoSaveBroadcastPgn) query += '&autosave=1';
    } catch (e) {}
    openOverlay(httpBase + '/spectator' + query, 'Transmision ' + state.streamId);
  }

  // ScreenCutRelay es un TRANSMISOR de pantalla: aqui solo se mira.
  function screenCutRelayHost() {
    var host = (refs.inScr && refs.inScr.value ? refs.inScr.value : '').trim();
    return host || '127.0.0.1:5000';
  }

  function openScreenCutRelay() {
    var host = screenCutRelayHost();
    var url = /^https?:\/\//i.test(host) ? host : 'http://' + host;
    if (url.charAt(url.length - 1) !== '/') url += '/';
    openOverlay(url, 'ScreenCutRelay · ' + host);
  }

  // Tablero de la partida de ScreenCutRelay (modo espectador de B-Chess).
  function openScreenCutRelayBoard() {
    var host = screenCutRelayHost();
    var base = window.BCHESS_BROADCAST.toWebSocketBase(state.relayUrl);
    var httpBase = base.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
    openOverlay(httpBase + '/spectator?screencut=' + encodeURIComponent(host),
      'Tablero ScreenCutRelay · ' + host);
  }

  function closeViewer() {
    if (refs.viewer) refs.viewer.classList.remove('visible');
    if (refs.viewerFrame) refs.viewerFrame.src = 'about:blank';
  }

  // ------------------------------------------------------------------
  // Panel
  // ------------------------------------------------------------------

  function buildPanel() {
    if (refs.panel) return refs.panel;
    var panel = el('div', 'broadcast-panel');
    panel.id = 'broadcast-panel';

    // --- Estado de conexión (el título lo pone la ventana que lo contiene) ---
    var statusRow = el('div', 'broadcast-status-row');
    var pill = el('span', 'broadcast-conn-pill');
    pill.id = 'broadcast-conn-pill';
    pill.dataset.state = 'idle';
    pill.appendChild(el('span', 'bc-dot'));
    pill.appendChild(el('span', 'bc-pill-label', 'Desconectado'));
    statusRow.appendChild(pill);
    panel.appendChild(statusRow);

    // --- Focos de estado: servidor (anfitrion) y transmision conectada ---
    var focusRow = el('div', 'broadcast-focus-row');
    focusRow.id = 'broadcast-focus-row';
    var focusServer = el('span', 'broadcast-focus-server');
    focusServer.id = 'broadcast-focus-server';
    focusServer.appendChild(el('span', 'focus-dot'));
    focusServer.appendChild(el('span', null, 'Servidor de transmisión'));
    var focusClient = el('span', 'broadcast-focus-client');
    focusClient.id = 'broadcast-focus-client';
    focusClient.appendChild(el('span', 'focus-dot'));
    focusClient.appendChild(el('span', null, 'Transmitiendo'));
    focusRow.appendChild(focusServer);
    focusRow.appendChild(focusClient);
    panel.appendChild(focusRow);

    // --- Seccion: conexion ---
    var secConn = el('div', 'broadcast-section');
    secConn.appendChild(el('div', 'broadcast-section-title', 'Conexión'));
    var grid = el('div', 'broadcast-grid');

    function field(id, icon, label, input, placeholder, type) {
      var f = el('div', 'broadcast-field');
      var lab = el('label', null, '');
      lab.setAttribute('for', id);
      lab.appendChild(svgIcon(icon, 13));
      lab.appendChild(el('span', null, label));
      f.appendChild(lab);
      input.type = type || 'text';
      input.id = id;
      input.placeholder = placeholder || '';
      input.autocomplete = 'off';
      input.spellcheck = false;
      f.appendChild(input);
      grid.appendChild(f);
      return input;
    }

    var inRelay = field('broadcast-relay', 'link', 'Relay (URL)', el('input'), 'ws://192.168.1.50:5892');
    var inCode = field('broadcast-code', 'hash', 'Código de transmisión', el('input'), 'b3-abc123');
    var inPass = field('broadcast-password', 'lock', 'Contraseña (opcional)', el('input'), 'Vacío = público', 'password');
    var inName = field('broadcast-name', 'user', 'Tu nombre', el('input'), 'Espectador');
    var inScr = field('broadcast-screencut', 'monitor', 'ScreenCutRelay (host)', el('input'), '127.0.0.1:5000');
    secConn.appendChild(grid);
    panel.appendChild(secConn);

    // --- Seccion: acciones ---
    var secAct = el('div', 'broadcast-section');
    secAct.appendChild(el('div', 'broadcast-section-title', 'Acciones'));
    var actions = el('div', 'broadcast-actions');
    var btnStart = btnWithIcon('btn btn-primary broadcast-btn', 'play', 'Transmitir partida', 'broadcast-start');
    var btnStop = btnWithIcon('btn btn-ghost broadcast-btn', 'stop', 'Detener', 'broadcast-stop');
    btnStop.style.display = 'none';
    var btnView = btnWithIcon('btn btn-ghost broadcast-btn', 'eye', 'Ver transmisión', 'broadcast-view');
    var btnCode = btnWithIcon('btn btn-ghost broadcast-btn', 'copy', 'Copiar enlace', 'broadcast-copy');
    var btnScr = btnWithIcon('btn btn-ghost broadcast-btn', 'monitor', 'Ver ScreenCutRelay', 'broadcast-screencut-btn');
    var btnScrBoard = btnWithIcon('btn btn-ghost broadcast-btn', 'grid', 'Tablero ScreenCutRelay', 'broadcast-screencut-board-btn');
    actions.appendChild(btnStart);
    actions.appendChild(btnStop);
    actions.appendChild(btnView);
    actions.appendChild(btnCode);
    actions.appendChild(btnScr);
    actions.appendChild(btnScrBoard);
    secAct.appendChild(actions);
    panel.appendChild(secAct);

    var status = el('div', 'broadcast-status', 'Preparado.');
    status.id = 'broadcast-status';
    panel.appendChild(status);

    // --- Historial de jugadas de la transmisión ---
    var secMoves = el('div', 'broadcast-section broadcast-section-moves');
    var mvHead = el('div', 'broadcast-moves-head', 'Historial de jugadas');
    secMoves.appendChild(mvHead);
    var mvBox = el('div', 'broadcast-moves');
    mvBox.id = 'broadcast-moves';
    mvBox.innerHTML = '<span class="broadcast-moves-empty">Aún sin jugadas transmitidas…</span>';
    secMoves.appendChild(mvBox);
    panel.appendChild(secMoves);

    refs.panel = panel;
    refs.inRelay = inRelay;
    refs.inCode = inCode;
    refs.inPass = inPass;
    refs.inName = inName;
    refs.inScr = inScr;
    refs.status = status;
    refs.btnStart = btnStart;
    refs.btnStop = btnStop;
    refs.btnView = btnView;
    refs.btnCopy = btnCode;
    refs.connPill = pill;
    refs.focusServer = focusServer;
    refs.focusClient = focusClient;

    btnStart.addEventListener('click', startBroadcast);
    btnStop.addEventListener('click', stopBroadcast);
    btnView.addEventListener('click', openViewer);
    btnCode.addEventListener('click', copyLink);
    btnScr.addEventListener('click', openScreenCutRelay);
    btnScrBoard.addEventListener('click', openScreenCutRelayBoard);

    inRelay.addEventListener('change', function () { state.relayUrl = inRelay.value.trim(); });
    inCode.addEventListener('change', function () { state.streamId = inCode.value.trim(); });
    inPass.addEventListener('change', function () { state.password = inPass.value; });
    inName.addEventListener('change', function () { state.spectatorName = inName.value.trim(); });

    return panel;
  }

  // ------------------------------------------------------------------
  // Panel enfocado (overlay): al pulsar "Configurar transmisión" se ve
  // SOLO este panel; "Guardar y continuar" vuelve a la configuración.
  // ------------------------------------------------------------------

  function ensureConfigOverlay() {
    if (refs.overlay) return refs.overlay;
    var ov = el('div', 'broadcast-config-overlay');
    ov.id = 'broadcast-config-overlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-labelledby', 'broadcast-config-title');

    var card = el('div', 'broadcast-config-card');
    var head = el('header', 'broadcast-config-head');
    var ico = el('span', 'broadcast-config-ico');
    ico.appendChild(svgIcon('broadcast', 20));
    var htxt = el('div', 'broadcast-config-head-txt');
    var h = el('h2', null, 'Configurar transmisión');
    h.id = 'broadcast-config-title';
    htxt.appendChild(h);
    htxt.appendChild(el('p', null, 'Emite la partida por un canal aparte. Al guardar vuelves a configurar el resto de la partida.'));
    var close = el('button', 'broadcast-config-close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Cerrar');
    close.appendChild(svgIcon('close', 16));
    close.addEventListener('click', closeConfig);
    head.appendChild(ico);
    head.appendChild(htxt);
    head.appendChild(close);
    card.appendChild(head);

    var body = el('div', 'broadcast-config-body');
    body.id = 'broadcast-config-body';
    card.appendChild(body);

    var foot = el('footer', 'broadcast-config-foot');
    var hint = el('div', 'broadcast-config-hint');
    hint.id = 'broadcast-config-hint';
    var cont = btnWithIcon('btn btn-primary broadcast-config-continue', 'check', 'Guardar y continuar', 'broadcast-config-continue');
    cont.addEventListener('click', closeConfig);
    foot.appendChild(hint);
    foot.appendChild(cont);
    card.appendChild(foot);

    ov.appendChild(card);
    document.body.appendChild(ov);
    refs.overlay = ov;
    refs.overlayBody = body;
    refs.overlayHint = hint;
    return ov;
  }

  function openConfig(opts) {
    opts = opts || {};
    mount();
    // Dentro de Conexión: el panel queda abierto en la propia pantalla
    if (opts.inline) {
      var inlineHost = document.getElementById('online-broadcast-panel');
      if (inlineHost) {
        refs.overlay.classList.remove('visible');
        document.body.classList.remove('broadcast-config-open');
        if (refs.panel && refs.panel.parentNode !== inlineHost) inlineHost.appendChild(refs.panel);
        updateOverlayHint();
        return;
      }
    }
    // Desde el rail: se abre como pantalla normal (no modal)
    if (opts.window) {
      var host = document.getElementById('broadcast-window-body');
      if (host) {
        refs.overlay.classList.remove('visible');
        document.body.classList.remove('broadcast-config-open');
        if (refs.panel && refs.panel.parentNode !== host) host.appendChild(refs.panel);
        return;
      }
    }
    if (refs.overlayBody && refs.panel && refs.panel.parentNode !== refs.overlayBody) refs.overlayBody.appendChild(refs.panel);
    refs.overlay.classList.add('visible');
    document.body.classList.add('broadcast-config-open');
    updateOverlayHint();
    if (refs.inRelay) {
      setTimeout(function () { try { refs.inRelay.focus(); } catch (e) {} }, 60);
    }
  }

  // Vuelve a dejar el panel dentro del overlay (al salir de la pantalla normal)
  function closeWindow() {
    ensureConfigOverlay();
    if (refs.panel && refs.overlayBody && refs.panel.parentNode !== refs.overlayBody) {
      refs.overlayBody.appendChild(refs.panel);
    }
  }

  function closeConfig() {
    if (refs.overlay) refs.overlay.classList.remove('visible');
    document.body.classList.remove('broadcast-config-open');
    updateSetupBroadcastButton();
  }

  function mount() {
    ensureConfigOverlay();
    if (!refs.panel) buildPanel();
    if (refs.panel && refs.panel.parentNode !== refs.overlayBody) refs.overlayBody.appendChild(refs.panel);
  }

  function copyLink() {
    var base = window.BCHESS_BROADCAST.toWebSocketBase(state.relayUrl);
    var httpBase = base.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
    var link = httpBase + '/spectator?stream=' + encodeURIComponent(state.streamId);
    if (state.password) link += '&password=' + encodeURIComponent(state.password);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(function () {
        toast('Enlace de espectador copiado');
      }, function () {
        toast(link);
      });
    } else {
      toast(link);
    }
  }

  // ------------------------------------------------------------------
  // Acciones
  // ------------------------------------------------------------------

  function startBroadcast() {
    state.relayUrl = refs.inRelay.value.trim();
    state.streamId = refs.inCode.value.trim() || randomCode();
    state.password = refs.inPass.value;
    if (refs.inCode) refs.inCode.value = state.streamId;
    if (!state.relayUrl) {
      setStatus('Indica la URL del relay (por ejemplo ws://192.168.1.50:5892).');
      return;
    }
    var game = state.game || {};
    var ok = client.startBroadcast({
      relayUrl: state.relayUrl,
      streamId: state.streamId,
      password: state.password || null,
      maxSpectators: 50,
      info: {
        broadcasterName: game.broadcasterName || 'B-Chess Desktop',
        whiteName: game.whiteName || 'Blancas',
        blackName: game.blackName || 'Negras',
        gameMode: game.gameMode || 'online',
        initialFen: game.initialFen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        timeMs: game.timeMs || 0,
        incrementMs: game.incrementMs || 0,
        startedAt: Date.now()
      }
    });
    if (!ok) {
      setStatus('No se pudo iniciar la transmision.');
      return;
    }
    state.connecting = true;
    refs.btnStart.style.display = 'none';
    refs.btnStop.style.display = '';
    setStatus('Conectando con el relay…');
  }

  function stopBroadcast() {
    client.stopBroadcast('Transmision detenida');
    state.live = false;
    state.connecting = false;
    state.spectators = 0;
    refs.btnStart.style.display = '';
    refs.btnStop.style.display = 'none';
    updateBadge();
    updateFocusLights();
    setStatus('Transmision detenida.');
  }

  // ------------------------------------------------------------------
  // Eventos del cliente
  // ------------------------------------------------------------------

  client.on('state', function (info) {
    state.live = info.state === 'live';
    state.connecting = info.state === 'connecting';
    state.spectators = info.spectatorCount || 0;
    updateBadge();
    if (info.state === 'live') {
      setStatus('EN VIVO · ' + state.spectators + ' espectador(es). Codigo: ' + state.streamId);
    } else if (info.state === 'error') {
      setStatus('Error: ' + (info.error || 'desconocido'));
    } else if (info.state === 'connecting') {
      setStatus('Conectando con el relay…');
    } else if (info.state === 'idle') {
      setStatus('Preparado.');
    }
  });

  client.on('event', function (event) {
    if (event.type === 'spectatorJoined') {
      setStatus('EN VIVO · ' + state.spectators + ' espectador(es). Entro ' + event.name + '.');
    } else if (event.type === 'spectatorLeft') {
      setStatus('EN VIVO · ' + state.spectators + ' espectador(es). Salio ' + event.name + '.');
    } else if (event.type === 'error') {
      setStatus('Error: ' + (event.message || ''));
    }
  });

  // ------------------------------------------------------------------
  // API para app.js (publicacion de la partida)
  // ------------------------------------------------------------------

  var api = {
    client: client,

    /** Guarda los datos de la partida actual (para el anuncio del stream). */
    setGameInfo: function (info) {
      state.game = info || null;
    },

    /** Anuncia el inicio de la partida transmitida. */
    publishStart: function (info) {
      state.game = info || state.game;
      if (!state.live) return false;
      return client.publishSnapshot({
        streamId: client.streamId,
        fen: (info && info.initialFen) || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        moves: [],
        whiteName: (info && info.whiteName) || '',
        blackName: (info && info.blackName) || '',
        whiteMs: (info && info.timeMs) || 0,
        blackMs: (info && info.timeMs) || 0,
        sideToMove: 'white',
        paused: false,
        ply: 0,
        gameMode: (info && info.gameMode) || 'online',
        ts: Date.now()
      });
    },

    /** Publica una jugada (indices 0..63 como en el APK). */
    publishMove: function (ply, from, to, promotion, san, uci, fen) {
      if (!state.live) return false;
      logBroadcastMove(san, 'sent');
      return client.publishMove({
        ply: ply,
        from: from,
        to: to,
        promotion: promotion || '',
        san: san || '',
        uci: uci || '',
        fen: fen || ''
      });
    },

    /** Publica los relojes (maximo 1 por segundo). */
    publishClock: function (whiteMs, blackMs, sideToMove, paused) {
      if (!state.live) return false;
      var now = Date.now();
      if (now - state.lastPublish < 1000) return false;
      state.lastPublish = now;
      return client.publishClock({
        whiteMs: whiteMs,
        blackMs: blackMs,
        sideToMove: sideToMove,
        paused: !!paused
      });
    },

    /** Publica el final de la partida. */
    publishEnd: function (result, reason, finalFen, pgn) {
      if (!state.live) return false;
      var sent = client.publishEnd({
        result: result,
        reason: reason,
        finalFen: finalFen,
        pgn: pgn
      });
      state.live = false;
      updateBadge();
      if (refs.btnStart) refs.btnStart.style.display = '';
      if (refs.btnStop) refs.btnStop.style.display = 'none';
      setStatus('Transmision finalizada.');
      return sent;
    },

    isLive: function () {
      return state.live;
    },

    getState: function () {
      return { live: !!state.live, connecting: !!state.connecting, streamId: state.streamId || '' };
    },

    openPanel: function (opts) {
      openConfig(opts);
    },

    openInline: function () {
      openConfig({ inline: true });
    },

    closeWindow: function () {
      closeWindow();
    },

    closePanel: function () {
      closeConfig();
    }
  };

  window.BCHESS_BROADCAST_UI = api;

  // ------------------------------------------------------------------
  // Arranque
  // ------------------------------------------------------------------

  function init() {
    mount();
    state.relayUrl = 'ws://127.0.0.1:5892';
    state.streamId = randomCode();
    state.spectatorName = 'Espectador';
    if (refs.inRelay) refs.inRelay.value = state.relayUrl;
    if (refs.inCode) refs.inCode.value = state.streamId;
    if (refs.inName) refs.inName.value = state.spectatorName;
    if (refs.inScr) refs.inScr.value = '127.0.0.1:5000';
    updateConnPill();
    updateSetupBroadcastButton();

    var native = window.BCHESS_BROADCAST_NATIVE;
    if (native && typeof native.getRelayInfo === 'function') {
      native.getRelayInfo().then(function (info) {
        if (!info) return;
        state.relayInfo = info;
        var urls = info.wsUrls || [];
        var preferred = urls.filter(function (u) { return u.indexOf('127.0.0.1') === -1; })[0] || urls[0];
        if (preferred) {
          state.relayUrl = preferred;
          if (refs.inRelay) refs.inRelay.value = preferred;
          setStatus('Relay local activo (' + info.port + '). Comparte esa URL con el APK o la web.');
        }
      }).catch(function () { /* sin info: se usa el valor por defecto */ });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
