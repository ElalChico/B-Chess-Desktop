/*
 * B-Chess · Instalación inicial: Base + Complementos.
 * La base es la app completa y siempre se instala. Los complementos
 * (Lichess Cloud, tablas, aperturas) son opcionales y se eligen aquí
 * o después en Ajustes > Biblioteca. No existe una "versión Lite":
 * sin complementos sigues teniendo la base completa.
 * Internamente se conserva el valor legacy 'lite' = solo base y
 * 'full' = base + complementos, con alias 'base' aceptado.
 */
(function () {
  'use strict';

  var KEY = 'bchess-engine-mode';
  var BASE_DESC = 'Base completa: Stockfish local, partidas P2P/LAN, torneos, historial, perfil, trofeos y multimedia. Siempre incluida, sin descargas extra.';
  var ADDONS_DESC = 'Complementos: Lichess Cloud (~3000+ Elo), finales de tablebase y aperturas reales. Son servicios en línea que se activan al instante (sin archivos extra); puedes apagarlos cuando quieras sin perder la base.';

  function savedMode() {
    try {
      var v = localStorage.getItem(KEY);
      if (v === 'full' || v === 'lite' || v === 'base') return v === 'base' ? 'lite' : v;
    } catch (e) {}
    return '';
  }

  function renderModeSettings(mode) {
    document.querySelectorAll('#seg-engine-mode button').forEach(function (b) {
      b.classList.toggle('selected', b.getAttribute('data-v') === mode);
    });
    var info = document.getElementById('engine-mode-info');
    if (info) {
      info.textContent = mode === 'lite'
        ? 'Solo base: la app completa sin complementos externos. Puedes descargarlos cuando quieras en la Biblioteca de abajo.'
        : 'Base + complementos activos: Lichess Cloud, tablas y aperturas, además de toda la base.';
    }
  }

  function chooseMode(mode) {
    mode = (mode === 'lite' || mode === 'base') ? 'lite' : 'full';
    if (window.BCHESS_APPLY_ENGINE_MODE) {
      window.BCHESS_APPLY_ENGINE_MODE(mode);
    } else {
      try { localStorage.setItem(KEY, mode); } catch (e) {}
      if (window.BCHESS_ENGINE && typeof window.BCHESS_ENGINE.setEngineMode === 'function') {
        window.BCHESS_ENGINE.setEngineMode(mode);
      }
      renderModeSettings(mode);
    }
    return mode;
  }

  // Solo se pregunta al instalar (Electron o PWA instalada). En la web
  // normal (pestaña del navegador) NO aparece: se usa base+complementos
  // por defecto y, cuando la PWA se instale, se preguntará una sola vez.
  function isInstalledApp() {
    try {
      if (window.BCHESS_DESKTOP && window.BCHESS_DESKTOP.isElectron) return true;
    } catch (e) {}
    try {
      // APK Capacitor (Android): preguntar una sola vez al instalar.
      if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) return true;
      if (window.Capacitor && window.Capacitor.getPlatform && window.Capacitor.getPlatform() !== 'web') return true;
    } catch (e) {}
    try {
      if (window.navigator && window.navigator.standalone === true) return true;
      var mq = window.matchMedia || function () { return { matches: false }; };
      return mq('(display-mode: standalone)').matches ||
        mq('(display-mode: fullscreen)').matches ||
        mq('(display-mode: window-controls-overlay)').matches;
    } catch (e) { return false; }
  }

  function init() {
    var current = savedMode();
    if (current) { renderModeSettings(current); return; }
    if (!isInstalledApp()) { renderModeSettings('full'); return; }
    if (document.getElementById('engine-mode-installer')) return;

    var overlay = document.createElement('div');
    overlay.id = 'engine-mode-installer';
    overlay.className = 'install-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Instalar B-Chess: elige base o base con complementos');

    overlay.innerHTML =
      '<div class="install-card" role="document">' +
        '<div class="install-head">' +
          '<img class="install-logo" src="assets/img/icon-192.png" alt="" width="44" height="44">' +
          '<div class="install-head-text">' +
            '<div class="install-eyebrow">Instalación B-Chess</div>' +
            '<h2 id="install-title">Elige cómo quieres tu B-Chess</h2>' +
            '<p>La <strong>base</strong> es la app completa y se instala siempre. Los <strong>complementos</strong> son servicios en línea opcionales que se activan al instante (sin descargas ni archivos extra).</p>' +
          '</div>' +
        '</div>' +
        '<div class="install-options" role="group" aria-labelledby="install-title">' +
          '<button type="button" class="install-option" data-install-mode="full">' +
            '<span class="install-option-badge">Recomendado</span>' +
            '<span class="install-option-title">Base + complementos</span>' +
            '<span class="install-option-desc">Todo lo de la base, más Lichess Cloud (~3000+ Elo), finales de tablebase y aperturas reales.</span>' +
            '<span class="install-option-list">Stockfish local · P2P/LAN · Torneos · Historial · Multimedia · Lichess Cloud · Tablebase · Aperturas</span>' +
            '<span class="install-option-cta">Instalar con complementos</span>' +
          '</button>' +
          '<button type="button" class="install-option" data-install-mode="lite">' +
            '<span class="install-option-badge install-option-badge-base">Sin descargas extra</span>' +
            '<span class="install-option-title">Solo la base</span>' +
            '<span class="install-option-desc">La app completa, sin servicios externos. Offline total; los complementos quedan a un toque en Ajustes › Biblioteca para cuando los quieras.</span>' +
            '<span class="install-option-list">Stockfish local · P2P/LAN · Torneos · Historial · Multimedia</span>' +
            '<span class="install-option-cta install-option-cta-ghost">Instalar solo la base</span>' +
          '</button>' +
        '</div>' +
        '<p class="install-foot">Da igual lo que elijas ahora: puedes cambiarlo en <strong>Ajustes › Base + Complementos</strong> y en la <strong>Biblioteca</strong>, sin perder nada.</p>' +
      '</div>';

    document.body.appendChild(overlay);
    overlay.querySelectorAll('[data-install-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        chooseMode(btn.getAttribute('data-install-mode') || 'full');
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      });
    });
  }

  window.BCHESS_SETUP_MODE = { chooseMode: chooseMode, renderModeSettings: renderModeSettings, key: KEY };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
