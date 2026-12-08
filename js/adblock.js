/*
 * B-Chess · Bloqueador de anuncios (motor Brave adblock-rust)
 * ----------------------------------------------------------
 * Usa el motor de brave/adblock-rust (portado a JS por Ghostery, mismo
 * núcleo y misma sintaxis de filtros) empaquetado en
 * js/vendor/adblock/adblocker.bundle.js (MPL-2.0, ver LICENSE-MPL-2.0.txt).
 *
 * - Listas: EasyList + EasyPrivacy + Peter Lowe (anti tracking).
 * - Intercepta fetch() y XMLHttpRequest de la app.
 * - Oculta elementos publicitarios por reglas cosméticas (## / #@#).
 * - En el reproductor de YouTube salta los anuncios con la IFrame API.
 *
 * Todo es local: las listas se descargan de raw.githubusercontent.com y el
 * motor compilado se cachea en IndexedDB para no parsear en cada arranque.
 */
window.BCHESS_ADBLOCK = (function () {
  'use strict';

  var AB = window.BCHESS_ADBLOCK_ENGINE || null;

  var LIST_URLS = [
    'https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/easylist/easylist.txt',
    'https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/easylist/easyprivacy.txt',
    'https://raw.githubusercontent.com/ghostery/adblocker/master/packages/adblocker/assets/peter-lowe/serverlist.txt'
  ];

  // Dominios que NUNCA deben bloquearse: son la app itself (Firebase, updates,
  // APIs de ajedrez, radio y el propio reproductor).
  var ALLOW_HOSTS = [
    'firebaseio.com', 'firebaseapp.com', 'firebase.google.com', 'gstatic.com',
    'googleapis.com', 'github.com', 'githubusercontent.com', 'githubassets.com',
    'lichess.org', 'radio-browser.info', 'de1.api.radio-browser.info',
    'youtube.com', 'youtu.be', 'ytimg.com', 'google.com', 'googlevideo.com',
    'b-chess.app', 'elalchico.github.io'
  ];

  var state = {
    enabled: true,
    ready: false,
    loading: false,
    engine: null,
    ruleCount: 0,
    blockedCount: 0,
    cosmeticRules: 0,
    error: null,
    lastUpdate: 0
  };

  var COSMETIC_STYLE_ID = 'bchess-adblock-style';
  var origFetch = null;
  var origXhrOpen = null;
  var patched = false;

  function hostOf(url) {
    try {
      var s = String(url || '');
      if (s.indexOf('data:') === 0 || s.indexOf('blob:') === 0 || s.indexOf('file:') === 0) return '';
      var m = s.match(/^https?:\/\/([^\/:?#]+)/i);
      return m ? m[1].toLowerCase() : '';
    } catch (e) { return ''; }
  }

  function isAllowed(url) {
    var h = hostOf(url);
    if (!h) return true;
    for (var i = 0; i < ALLOW_HOSTS.length; i++) {
      var a = ALLOW_HOSTS[i];
      if (h === a || h.slice(-(a.length + 1)) === '.' + a) return true;
    }
    return false;
  }

  // ---- Índice de reglas cosméticas (## selector) -------------------------
  var cosmeticIndex = null;

  function buildCosmeticIndex(engine) {
    var index = {};
    var rules = [];
    try {
      rules = engine.getFilters ? engine.getFilters() : [];
    } catch (e) { rules = []; }
    for (var i = 0; i < rules.length; i++) {
      var f = rules[i];
      if (!f || f.type !== 'cosmetic') continue;
      var selector = f.selector;
      if (!selector) continue;
      var domains = f.domains || [];
      if (domains && domains.length) {
        for (var d = 0; d < domains.length; d++) {
          if (!index[domains[d]]) index[domains[d]] = [];
          index[domains[d]].push(selector);
        }
      } else {
        if (!index['*']) index['*'] = [];
        index['*'].push(selector);
      }
    }
    state.cosmeticRules = rules.length;
    return index;
  }

  function applyCosmeticRules() {
    if (!state.enabled) {
      var old = document.getElementById(COSMETIC_STYLE_ID);
      if (old) old.parentNode.removeChild(old);
      return;
    }
    var selectors = [];
    if (cosmeticIndex) {
      var generic = cosmeticIndex['*'] || [];
      for (var i = 0; i < generic.length; i++) selectors.push(generic[i]);
    }
    var style = document.getElementById(COSMETIC_STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = COSMETIC_STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = selectors.join(',\n');
  }

  // ---- Motor ------------------------------------------------------------
  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) return reject(new Error('no indexedDB'));
      var req = indexedDB.open('bchess-adblock', 1);
      req.onupgradeneeded = function () {
        try { req.result.createObjectStore('engine'); } catch (e) {}
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('idb error')); };
    });
  }

  function idbRead(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('engine', 'readonly');
        var rq = tx.objectStore('engine').get(key);
        rq.onsuccess = function () { resolve(rq.result || null); };
        rq.onerror = function () { reject(rq.error); };
      });
    });
  }

  function idbWrite(key, value) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('engine', 'readwrite');
        tx.objectStore('engine').put(value, key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function idbDelete(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction('engine', 'readwrite');
        tx.objectStore('engine').delete(key);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
      });
    });
  }

  function cacheKey() {
    return 'engine-v1-' + LIST_URLS.length + '-' + (AB && AB.ENGINE_VERSION ? AB.ENGINE_VERSION : 'x');
  }

  function buildEngine() {
    if (!AB || !AB.FiltersEngine) return Promise.reject(new Error('motor no disponible'));
    var config = {
      enableHtmlFiltering: false,
      loadNetworkFilters: true,
      loadCosmeticFilters: true,
      loadGenericCosmeticsFilters: false,
      loadPreprocessors: false,
      debug: false
    };
    return AB.FiltersEngine.fromLists(function (input, init) {
      return fetch(input, init);
    }, LIST_URLS, config).then(function (engine) {
      try {
        var n = engine.getFilters ? engine.getFilters().length : 0;
        state.ruleCount = n;
      } catch (e) { state.ruleCount = 0; }
      return engine;
    });
  }

  function init(opts) {
    opts = opts || {};
    if (!state.enabled) return Promise.resolve(false);
    if (state.ready) return Promise.resolve(true);
    if (state.loading) return state.loading;
    state.loading = true;
    state.error = null;

    var cached = opts.force ? Promise.resolve(null) : idbRead(cacheKey()).catch(function () { return null; });

    state.loading = cached.then(function (buf) {
      if (buf && buf.length) {
        try {
          return AB.FiltersEngine.deserialize(buf);
        } catch (e) { return null; }
      }
      return null;
    }).then(function (engine) {
      if (engine) return engine;
      return buildEngine().then(function (eng) {
        try {
          var ser = eng.serialize();
          idbWrite(cacheKey(), ser).catch(function () {});
        } catch (e) {}
        return eng;
      });
    }).then(function (engine) {
      state.engine = engine;
      cosmeticIndex = buildCosmeticIndex(engine);
      state.ready = true;
      state.loading = false;
      state.lastUpdate = Date.now();
      applyCosmeticRules();
      patchNetwork();
      return true;
    }).catch(function (err) {
      state.loading = false;
      state.error = (err && err.message) ? err.message : 'error';
      return false;
    });

    return state.loading;
  }

  function refresh() {
    return idbDelete(cacheKey()).catch(function () {}).then(function () {
      state.ready = false;
      state.engine = null;
      return init({ force: true });
    });
  }

  // ---- Interceptación de red -------------------------------------------
  function matchRequest(url, type) {
    if (!state.ready || !state.engine) return null;
    if (isAllowed(url)) return null;
    try {
      var req = AB.Request.fromRawDetails({ url: String(url), type: type || 'other' });
      return state.engine.match(req);
    } catch (e) { return null; }
  }

  function isBlocked(url, type) {
    return !!matchRequest(url, type || 'other');
  }

  function patchNetwork() {
    if (patched) return;
    patched = true;
    origFetch = window.fetch ? window.fetch.bind(window) : null;
    if (origFetch) {
      window.fetch = function (input, init) {
        try {
          var url = (typeof input === 'string') ? input : (input && input.url ? input.url : String(input));
          if (isBlocked(url, 'other')) {
            state.blockedCount++;
            notify();
            return Promise.reject(new Error('Bloqueado por el filtro de anuncios: ' + url));
          }
        } catch (e) {}
        return origFetch(input, init);
      };
    }
    if (window.XMLHttpRequest && XMLHttpRequest.prototype) {
      origXhrOpen = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (method, url) {
        try {
          if (isBlocked(url, 'other')) {
            state.blockedCount++;
            notify();
            throw new Error('Bloqueado por el filtro de anuncios: ' + url);
          }
        } catch (e) {
          if (e && e.message && e.message.indexOf('Bloqueado') === 0) throw e;
        }
        return origXhrOpen.apply(this, arguments);
      };
    }
  }

  // ---- Notificación a la UI (Ajustes) -----------------------------------
  var statusListeners = [];
  function notify() {
    for (var i = 0; i < statusListeners.length; i++) {
      try { statusListeners[i](status()); } catch (e) {}
    }
  }

  function status() {
    return {
      enabled: state.enabled,
      ready: state.ready,
      loading: state.loading,
      rules: state.ruleCount,
      blocked: state.blockedCount,
      error: state.error,
      lists: LIST_URLS.length,
      engineVersion: (AB && AB.ENGINE_VERSION) ? AB.ENGINE_VERSION : null,
      lastUpdate: state.lastUpdate
    };
  }

  // ---- Salto de anuncios en YouTube (IFrame API) ------------------------
  function attachYouTubeAdSkip(player, getVideoId) {
    if (!player || player.__bchessAdSkip) return;
    player.__bchessAdSkip = true;
    var skip = function () {
      try {
        var vid = typeof getVideoId === 'function' ? getVideoId() : '';
        if (!vid) return;
        var t = 0;
        try { t = player.getCurrentTime() || 0; } catch (e) {}
        // Recargar el vídeo en su punto actual cancela el anuncio en curso.
        player.cueVideoById({ videoId: vid, startSeconds: Math.max(0, t) });
        if (player.loadVideoById) player.loadVideoById({ videoId: vid, startSeconds: Math.max(0, t) });
      } catch (e) {}
    };
    try {
      player.addEventListener('onStateChange', function (e) {
        var st = e && e.data;
        var AD_PLAYING = 5, AD_PAUSED = 6; // YT.PlayerState
        if (st === AD_PLAYING || st === AD_PAUSED) skip();
      });
    } catch (e) {}
    try {
      player.addEventListener('onAdsLoaded', skip);
    } catch (e) {}
    try {
      player.addEventListener('onAdError', skip);
    } catch (e) {}
  }

  return {
    init: init,
    refresh: refresh,
    isBlocked: isBlocked,
    matchRequest: matchRequest,
    setEnabled: function (on) {
      state.enabled = !!on;
      if (!state.enabled) {
        applyCosmeticRules();
      } else if (!state.ready) {
        init();
      }
      notify();
      return state.enabled;
    },
    isEnabled: function () { return state.enabled; },
    status: status,
    onStatus: function (fn) { if (typeof fn === 'function') statusListeners.push(fn); },
    attachYouTubeAdSkip: attachYouTubeAdSkip,
    // Usado por la radio: si la URL de la emisión coincide con un filtro, se corta.
    shouldBlockMedia: function (url) { return isBlocked(url, 'media'); }
  };
})();
