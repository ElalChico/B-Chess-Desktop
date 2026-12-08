/*
 * B-Chess Desktop · Sonidos
 * Dos paquetes con los mismos sonidos del APK:
 *  - GM      → set gm_* (por defecto)
 *  - Clásico → set lichess/clásico (capture, check, checkmate…)
 * Nunca suena al seleccionar una pieza ni al soltarla.
 *
 * Se mantiene un <Audio> por sonido (pool persistente): crear uno nuevo en
 * cada jugada puede hacer que el navegador lo recolecte antes de reproducir.
 * El primer gesto del usuario "desbloquea" el audio (política de autoplay).
 */
window.BCHESS_SOUNDS = (function () {
  var base = 'assets/sounds/';

  var packs = {
    gm: {
      move: 'gm_move.mp3', capture: 'gm_capture.mp3', check: 'gm_check.mp3',
      mate: 'gm_mate.mp3', error: 'gm_error.mp3', draw: 'gm_draw.mp3',
      start: 'gm_start.mp3', enroque: 'gm_enroque.mp3', torre: 'gm_torre.mp3',
      victory: 'victory.mp3', defeat: 'defeat.mp3',
      connect: 'gm_connect.mp3', connectError: 'gm_connect_error.mp3',
      lowtime: 'lowtime.mp3', countdown3: 'countdown3.mp3',
      countdown2: 'countdown2.mp3', countdown1: 'countdown1.mp3'
    },
    clasico: {
      move: 'move.mp3', capture: 'capture.mp3', check: 'check.mp3',
      mate: 'checkmate.mp3', error: 'error.mp3', draw: 'draw.mp3',
      start: 'confirmation.mp3', enroque: 'move.mp3', torre: 'move.mp3',
      victory: 'victory.mp3', defeat: 'defeat.mp3',
      connect: 'confirmation.mp3', connectError: 'error.mp3',
      lowtime: 'lowtime.mp3', countdown3: 'countdown3.mp3',
      countdown2: 'countdown2.mp3', countdown1: 'countdown1.mp3'
    }
  };

  var packId = 'gm';
  var files = packs.gm;
  var enabled = true;
  var volume = 0.8;
  var pool = {};       // nombre → Audio persistente
  var unlocked = false;
  var DEBUG = /(?:\?|&)debug=1(?:&|$)/.test(window.location.search);
  function log() { if (DEBUG) { try { console.log('[sounds]', ...arguments); } catch (e) {} } }

  function getAudio(name, src) {
    var key = packId + '|' + name;
    var a = pool[key];
    if (!a) {
      a = new Audio(base + src);
      a.preload = 'auto';
      pool[key] = a;
    }
    return a;
  }

  // Desbloqueo: un primer gesto permite reproducir audio en el navegador.
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      var a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=');
      a.volume = 0.001;
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
      if (window.AudioContext || window.webkitAudioContext) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        var ctx = new Ctx();
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      }
      log('audio desbloqueado');
    } catch (e) { log('unlock error', e); }
  }
  try {
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
      document.addEventListener(ev, unlock, { once: true, passive: true });
    });
  } catch (e) {}

  function play(name) {
    if (!enabled) { log('desactivado', name); return; }
    var src = files[name];
    if (!src) { log('sonido no existe', name); return; }
    try {
      var a = getAudio(name, src);
      var v = volume;
      if (!isFinite(v) || v < 0 || v > 1) v = 0.8;
      a.volume = v;
      // Reiniciar desde el principio por si se solapa con la jugada anterior
      try { a.currentTime = 0; } catch (e) {}
      var p = a.play();
      if (p && p.catch) p.catch(function (err) {
        log('play bloqueado', name, String(err));
        // Reintento único tras desbloqueo
        unlock();
        try { a.play().catch(function () {}); } catch (e2) {}
      });
      log('play', name, src, v);
    } catch (e) { log('play error', name, e); }
  }

  function setPack(pack) {
    if (!packs[pack]) pack = 'gm';
    packId = pack;
    files = packs[pack];
    log('pack', packId);
  }
  function getPack() { return packId; }

  function setEnabled(v) { enabled = v !== false && v !== 0 && v !== 'false'; }
  function isEnabled() { return enabled; }
  function setVolume(v) {
    var n = Number(v);
    if (!isFinite(n)) n = 80;
    volume = Math.max(0, Math.min(1, n / 100));
    Object.keys(pool).forEach(function (k) { pool[k].volume = volume; });
  }
  function getVolume() { return Math.round(volume * 100); }

  return { play: play, setPack: setPack, getPack: getPack, setEnabled: setEnabled,
           isEnabled: isEnabled, setVolume: setVolume, getVolume: getVolume, unlock: unlock };
})();
