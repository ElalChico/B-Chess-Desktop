/*
 * B-Chess V2 · P2P por Firebase Realtime Database + WebRTC DataChannel.
 * Mismo esquema que el APK: matches/<código> { createdAt, offer, answer, iceCandidates/{host,guest} }
 * - Host: crea oferta, escucha respuesta e ICE del invitado.
 * - Guest: escucha oferta, responde, envía ICE.
 * - Una vez conectados, Firebase queda fuera de la partida.
 * - El tráfico de juego va por el DataChannel (DTLS).
 */
window.BCHESS_NET = (function () {
  const STUN = { iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    // TURN gratuito (relay) para cuando el PC/móvil están en redes distintas o el navegador bloquea la red local
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' }
  ] };
  const WATCHDOG_MS = 90000;
  const STALE_MS = 24 * 60 * 60 * 1000; // 24 horas (igual que el APK)
  const SHORT_CODE_TTL = 10 * 60 * 1000; // 10 minutos para códigos cortos
  const SHORT_CODES_REF = 'shortCodes'; // nodo en Firebase para mapeo corto->real

  const state = {
    pc: null,
    dc: null,
    ref: null,
    code: null,
    isHost: false,
    connected: false,
    watchdog: null,
    name: 'Jugador',
    remoteName: 'Rival',
    shouldReconnect: false,           // true al conectar, false en desconexión MANUAL
    reconnectAttempts: 0,
    reconnectTimer: null,
    lastHandlers: null
  };
  const MAX_RECONNECT = 5;
  const RECONNECT_DELAY = 1500;

  const listeners = [];

  function onState(fn) { listeners.push(fn); }
  function emitState(s) {
    try { if (window.BCHESS_CONN_DEBUG) console.log('[net] state', s); } catch (e) {}
    listeners.forEach(function (f) { try { f(s); } catch (e) {} });
  }

  let db = null;

  function initFirebase() {
    if (db) return true;
    if (!window.BCHESS_FIREBASE_CONFIG) {
      console.error('[net] BCHESS_FIREBASE_CONFIG no definido');
      return false;
    }
    try {
      if (!window.firebase || !firebase.database) {
        console.error('[net] Firebase SDK no cargado');
        return false;
      }
      if (!firebase.apps || firebase.apps.length === 0) {
        console.log('[net] Inicializando Firebase...');
        firebase.initializeApp(window.BCHESS_FIREBASE_CONFIG);
      }
      db = firebase.database();
      console.log('[net] Firebase inicializado correctamente');
      return true;
    } catch (e) {
      console.error('[net] Firebase init failed', e);
      return false;
    }
  }

  function normalizeJoinCode(raw) {
    const code = (raw || '').trim();
    if (!code) return '';
    if (code.indexOf('-') !== 0 && /^[A-Za-z0-9]{4,12}$/.test(code)) return code.toUpperCase();
    return code; // claves push de Firebase empiezan por '-'
  }

  // ===== Short Codes (6 dígitos) =====
  function generateShortCode() {
    // 6 caracteres alfanuméricos (sin 0, O, 1, I, L para evitar confusiones)
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }

  function saveShortCode(shortCode, realCode, hostId) {
    if (!db) return Promise.resolve();
    const ref = db.ref(SHORT_CODES_REF + '/' + shortCode.toUpperCase());
    return ref.set({
      realCode: realCode,
      hostId: hostId,
      createdAt: firebase.database.ServerValue.TIMESTAMP
    }).catch(function(err) {
      console.warn('[net] saveShortCode failed:', err);
    });
  }

  function resolveShortCode(shortCode) {
    if (!db) return Promise.resolve(null);
    const ref = db.ref(SHORT_CODES_REF + '/' + shortCode.toUpperCase());
    return ref.once('value').then(function(snap) {
      if (!snap.exists()) return null;
      const data = snap.val();
      const createdAt = data.createdAt;
      const expired = !createdAt || (Date.now() - createdAt > SHORT_CODE_TTL);
      if (expired) {
        ref.remove().catch(function() {});
        return null;
      }
      return data.realCode;
    }).catch(function(err) {
      console.warn('[net] resolveShortCode failed:', err);
      return null;
    });
  }

  function cleanupShortCode(shortCode) {
    if (!db) return Promise.resolve();
    return db.ref(SHORT_CODES_REF + '/' + shortCode.toUpperCase()).remove().catch(function() {});
  }

  function startWatchdog(onError) {
    clearWatchdog();
    state.watchdog = setTimeout(function () {
      if (!state.connected) {
        cleanup(false);
        emitState({ state: 'failed', reason: 'No se pudo conectar en 90 s' });
        onError && onError('No se pudo conectar en 90 s. Revisa la red o el código.');
      }
    }, WATCHDOG_MS);
  }

  function clearWatchdog() {
    if (state.watchdog) { clearTimeout(state.watchdog); state.watchdog = null; }
  }

  function clearReconnectTimer() {
    if (state.reconnectTimer) { clearTimeout(state.reconnectTimer); state.reconnectTimer = null; }
  }

  // Reintento automático: 5 intentos × 1.5 s. Solo se corta en la raíz con shouldReconnect=false
  // (desconexión manual) o al agotar los intentos. El contador se resetea solo con éxito.
  function scheduleReconnect(handlers) {
    if (!state.shouldReconnect || state.reconnectTimer) return;
    if (state.reconnectAttempts >= MAX_RECONNECT) {
      emitState({ state: 'failed', reason: 'No se pudo reconectar tras 5 intentos' });
      handlers.onError && handlers.onError('No se pudo reconectar. Revisa la red y vuelve a crear/unirte a la sala.');
      return;
    }
    state.reconnectAttempts++;
    emitState({ state: 'connecting', reason: 'Reconectando… (' + state.reconnectAttempts + '/' + MAX_RECONNECT + ')' });
    state.reconnectTimer = setTimeout(function () {
      state.reconnectTimer = null;
      if (!state.shouldReconnect) return;
      // WebRTC no tiene un "reconectar" mágico: rehacemos el signaling sobre la MISMA sala.
      // El host vuelve a generar la oferta; el invitado vuelve a escucharla.
      try {
        var ref = state.ref;
        if (!ref) return;
        var pc = new RTCPeerConnection(STUN);
        state.pc = pc;
        pc.onicecandidate = function (e) {
          if (e.candidate) ref.child('iceCandidates/' + (state.isHost ? 'host' : 'guest')).push(JSON.stringify({
            sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex, candidate: e.candidate.candidate
          }));
        };
        if (state.isHost) {
          var ndc = pc.createDataChannel('chess-data', { ordered: true });
          setupDataChannel(ndc, handlers);
          pc.createOffer().then(function (o) { return pc.setLocalDescription(o); })
            .then(function () { ref.child('offer').set(pc.localDescription.sdp); })
            .catch(function () { scheduleReconnect(handlers); });
          ref.child('answer').off();
          ref.child('answer').on('value', function (snap) {
            var sdp = snap.val();
            if (sdp && pc.signalingState === 'stable' && !pc.remoteDescription) {
              pc.setRemoteDescription({ type: 'answer', sdp: sdp }).catch(function () {});
            }
          });
        } else {
          pc.ondatachannel = function (e) { setupDataChannel(e.channel, handlers); };
          ref.child('offer').off();
          ref.child('offer').on('value', function (snap) {
            var sdp = snap.val();
            if (sdp && pc.signalingState === 'stable') {
              pc.setRemoteDescription({ type: 'offer', sdp: sdp })
                .then(function () { return pc.createAnswer(); })
                .then(function (a) { return pc.setLocalDescription(a); })
                .then(function () { ref.child('answer').set(pc.localDescription.sdp); })
                .catch(function () {});
            }
          });
        }
      } catch (e) {
        scheduleReconnect(handlers);
      }
    }, RECONNECT_DELAY);
  }

  function setupDataChannel(dc, handlers) {
    state.dc = dc;
    dc.onopen = function () {
      state.connected = true;
      state.shouldReconnect = true;
      state.reconnectAttempts = 0; // el contador SOLO se resetea al tener éxito, no al intentar
      clearReconnectTimer();
      clearWatchdog();
      emitState({ state: 'connected', code: state.code });
      handlers.onConnected && handlers.onConnected();
    };
    dc.onmessage = function (e) {
      const line = String(e.data || '').trim();
      if (line) handlers.onMessage && handlers.onMessage(line);
    };
    dc.onclose = function () {
      if (state.connected) {
        state.connected = false;
        emitState({ state: 'disconnected', reason: 'Conexión cerrada' });
        handlers.onDisconnected && handlers.onDisconnected('Conexión cerrada');
        scheduleReconnect(handlers);
      }
    };
    dc.onerror = function (err) {
      emitState({ state: 'failed', reason: 'Error en el canal de datos' });
      handlers.onError && handlers.onError('Error en el canal de datos');
      scheduleReconnect(handlers);
    };
  }

  function createPeerConnection(ref, role, handlers) {
    const pc = new RTCPeerConnection(STUN);
    state.pc = pc;

    pc.onicecandidate = function (e) {
      if (!e.candidate) return;
      const c = {
        sdpMid: e.candidate.sdpMid,
        sdpMLineIndex: e.candidate.sdpMLineIndex,
        candidate: e.candidate.candidate
      };
      ref.child('iceCandidates/' + role).push(JSON.stringify(c));
    };

    pc.onconnectionstatechange = function () {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (state.connected) {
          state.connected = false;
          emitState({ state: 'disconnected', reason: 'Conexión perdida' });
          handlers.onDisconnected && handlers.onDisconnected('Conexión perdida');
          scheduleReconnect(handlers);
        } else if (pc.connectionState === 'failed') {
          emitState({ state: 'failed', reason: 'Conexión perdida' });
          scheduleReconnect(handlers);
        }
      }
    };

    return pc;
  }

  function listenIce(ref, role, pc) {
    ref.child('iceCandidates/' + role).on('child_added', function (snap) {
      try {
        const c = JSON.parse(snap.val());
        pc.addIceCandidate(new RTCIceCandidate(c)).catch(function(e) {
          console.warn('[net] addIceCandidate failed:', e);
        });
      } catch (e) { console.warn('[net] Invalid ICE candidate:', e); }
    }, function(err) {
      console.error('[net] listenIce error:', err);
      if (err.code === 'PERMISSION_DENIED') {
        // Silencioso - el onError se maneja en createRoom/joinRoom
      }
    });
  }

  function createRoom(customCode, handlers) {
    handlers = handlers || {};
    state.lastHandlers = handlers;
    if (!initFirebase()) { handlers.onError && handlers.onError('Firebase no está disponible.'); return; }

    const custom = (customCode || '').trim();
    console.log('[net] createRoom called with:', custom || '(auto-generated)');

    // Generar un hostId simple basado en el nombre del usuario
    function getHostId() {
      var name = state.name || 'Jugador';
      var hash = 0;
      for (var i = 0; i < name.length; i++) hash = ((hash << 5) - hash) + name.charCodeAt(i);
      return Math.abs(hash).toString(36);
    }

    function openRoom(code) {
      state.isHost = true;
      state.code = code;
      state.connected = false;
      emitState({ state: 'connecting', code: code, host: true });

      const ref = db.ref('matches/' + code);
      state.ref = ref;
      ref.child('createdAt').set(firebase.database.ServerValue.TIMESTAMP);
      ref.child('hostId').set(getHostId());

      // Generar y guardar código corto (6 dígitos)
      const shortCode = generateShortCode();
      state.shortCode = shortCode;
      saveShortCode(shortCode, code, getHostId()).then(function() {
        // Emitir ambos códigos para que la UI pueda mostrar QR + código corto
        emitState({ state: 'connecting', code: code, host: true, shortCode: shortCode });
      }).catch(function(err) {
        console.warn('[net] Could not save short code:', err);
        emitState({ state: 'connecting', code: code, host: true });
      });

      const pc = createPeerConnection(ref, 'host', handlers);
      const dc = pc.createDataChannel('chess-data', { ordered: true });
      setupDataChannel(dc, handlers);

      pc.createOffer()
        .then(function (offer) { return pc.setLocalDescription(offer); })
        .then(function () { ref.child('offer').set(pc.localDescription.sdp); })
        .catch(function () { handlers.onError && handlers.onError('No se pudo crear la oferta.'); });

      ref.child('answer').on('value', function (snap) {
        const sdp = snap.val();
        if (sdp && !pc.remoteDescription) {
          pc.setRemoteDescription({ type: 'answer', sdp: sdp }).catch(function () {});
        }
      });

      listenIce(ref, 'guest', pc);
      startWatchdog(handlers.onError);
      handlers.onCreated && handlers.onCreated(code);
    }

    if (!custom) {
      const key = db.ref('matches').push().key;
      openRoom(key);
      return;
    }

    const norm = normalizeJoinCode(custom);
    if (!/^[A-Z0-9]{4,12}$/.test(norm)) {
      handlers.onError && handlers.onError('Código no válido: usa de 4 a 12 letras o números.');
      return;
    }

    const ref = db.ref('matches/' + norm);
    ref.once('value').then(function (snap) {
      if (!snap.exists()) { openRoom(norm); return; }
      const createdAt = snap.child('createdAt').val();
      const stale = !createdAt || (Date.now() - createdAt > STALE_MS);
      const existingHostId = snap.child('hostId').val();
      const currentHostId = getHostId();
      
      // Permitir sobrescribir si es el mismo host o si la sala está vencida
      if (stale || existingHostId === currentHostId) { 
        ref.remove().then(function () { openRoom(norm); }); 
        return; 
      }
      handlers.onError && handlers.onError('El código ' + norm + ' ya está en uso por otro host. Elige otro.');
    }).catch(function (err) {
      console.error('[net] createRoom ref.once error:', err);
      if (err.code === 'PERMISSION_DENIED') {
        handlers.onError && handlers.onError('Permiso denegado en Firebase. Revisa las reglas de Realtime Database.');
      } else {
        // Si falla la verificación, abrir directamente
        openRoom(norm);
      }
    });
  }

  function joinRoom(rawCode, handlers) {
    handlers = handlers || {};
    state.lastHandlers = handlers;
    if (!initFirebase()) { handlers.onError && handlers.onError('Firebase no está disponible.'); return; }

    const normalized = normalizeJoinCode(rawCode);
    console.log('[net] joinRoom called with:', rawCode, '-> normalized:', normalized);
    if (!normalized) { handlers.onError && handlers.onError('Código de partida inválido.'); return; }

    // Si parece código corto (6 chars alfanuméricos), resolverlo primero
    const isShortCode = /^[A-Za-z0-9]{6}$/.test(normalized);
    if (isShortCode) {
      resolveShortCode(normalized.toUpperCase()).then(function(realCode) {
        if (!realCode) {
          handlers.onError && handlers.onError('Código corto inválido o expirado (10 min). Usa el código completo.');
          return;
        }
        console.log('[net] Short code resolved:', normalized, '->', realCode);
        joinRoomWithCode(realCode, handlers);
      }).catch(function(err) {
        console.error('[net] resolveShortCode error:', err);
        handlers.onError && handlers.onError('Error resolviendo código corto: ' + err.message);
      });
      return;
    }

    // Código completo normal
    joinRoomWithCode(normalized, handlers);
  }

  function joinRoomWithCode(code, handlers) {
    state.isHost = false;
    state.code = code;
    state.connected = false;
    emitState({ state: 'connecting', code: code, host: false });

    const ref = db.ref('matches/' + code);
    state.ref = ref;

    // No unirse a salas que no existen; permitir unirse a salas vencidas (advertencia)
    ref.once('value').then(function (snap) {
      if (!snap.exists()) { handlers.onError && handlers.onError('El código no existe.'); return; }
      const createdAt = snap.child('createdAt').val();
      const stale = !createdAt || (Date.now() - createdAt > STALE_MS);
      if (stale) {
        console.warn('[net] Sala vencida (>' + (STALE_MS/86400000) + ' días) pero permitiendo unirse:', code);
        // NO eliminamos la sala, solo advertimos
      }
      // Continuar con la conexión...
      setupGuestConnection(ref, handlers);
    }).catch(function (err) {
      console.error('[net] joinRoom ref.once error:', err);
      if (err.code === 'PERMISSION_DENIED') {
        handlers.onError && handlers.onError('Permiso denegado en Firebase. Revisa las reglas de Realtime Database.');
      } else {
        handlers.onError && handlers.onError('Error al verificar el código: ' + err.message);
      }
    });
  }

  function setupGuestConnection(ref, handlers) {
    const pc = createPeerConnection(ref, 'guest', handlers);
    pc.ondatachannel = function (e) { setupDataChannel(e.channel, handlers); };

    ref.child('offer').on('value', function (snap) {
      const sdp = snap.val();
      if (!sdp || pc.remoteDescription) return;
      pc.setRemoteDescription({ type: 'offer', sdp: sdp })
        .then(function () { return pc.createAnswer(); })
        .then(function (answer) { return pc.setLocalDescription(answer); })
        .then(function () { ref.child('answer').set(pc.localDescription.sdp); })
        .catch(function () { handlers.onError && handlers.onError('No se pudo aplicar la oferta.'); });
    });

    listenIce(ref, 'host', pc);
    startWatchdog(handlers.onError);
  }

  function sendLine(line) {
    if (state.dc && state.dc.readyState === 'open') {
      try { state.dc.send(line); } catch (e) { console.error('[net] send failed', e); }
    }
  }

  function cleanup(removeRoom) {
    state.shouldReconnect = false;   // limpieza manual/real: cortar el reintento en la raíz
    state.reconnectAttempts = 0;
    clearReconnectTimer();
    clearWatchdog();
    try { state.dc && state.dc.close(); } catch (e) {}
    try { state.pc && state.pc.close(); } catch (e) {}
    state.dc = null;
    state.pc = null;
    if (removeRoom !== false && state.isHost && state.ref) {
      try { state.ref.remove(); } catch (e) {}
    }
    const wasConnected = state.connected;
    state.connected = false;
    state.ref = null;
    emitState({ state: wasConnected ? 'disconnected' : 'idle', reason: 'cancel' });
  }

  function setName(name) { state.name = name || 'Jugador'; }
  function setRemoteName(name) { state.remoteName = name || 'Rival'; }
  function getCode() { return state.code; }
  function isHost() { return state.isHost; }
  function isConnected() { return state.connected; }
  function markIntentional() { state.shouldReconnect = false; clearReconnectTimer(); } // desconexión manual: cortar reintento

  return {
    createRoom: createRoom,
    joinRoom: joinRoom,
    sendLine: sendLine,
    cleanup: cleanup,
    setName: setName,
    setRemoteName: setRemoteName,
    getCode: getCode,
    isHost: isHost,
    isConnected: isConnected,
    markIntentional: markIntentional,
    onState: onState
  };
})();
