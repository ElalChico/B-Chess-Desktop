/**
 * B-Chess Modules - módulos instalables en caliente (skins, fuentes, funciones).
 *
 * Un módulo es un archivo .bmod.json:
 * {
 *   "format": 1,
 *   "id": "skin-neon",                 // solo minúsculas, números y guiones
 *   "name": "Skin Neón",
 *   "version": "1.0.0",
 *   "type": "skin",                   // skin | font | feature | theme | pack
 *   "author": "Elal Chico",
 *   "description": "Pinta todos los botones de neón",
 *   "minApp": "2.3.3",                // opcional
 *   "css": "...",                     // opcional
 *   "js": "..."                       // opcional (recibe el objeto "api")
 * }
 *
 * Al desinstalar se quita TODO lo que el módulo añadió (estilos, listeners
 * registrados con api.onCleanup, datos propios) y la app vuelve a su estado
 * base: exactamente igual que si nunca se hubiera instalado.
 *
 * Los datos de los módulos usan el prefijo "bchess-mod-" para que la copia de
 * seguridad los incluya automáticamente.
 */
window.BCHESS_MODULES = (function () {
  var REGISTRY_KEY = 'bchess-mod-registry';   // JSON: [{id, name, version, type, author, enabled, installedAt}]
  var PAYLOAD_PREFIX = 'bchess-mod-';          // bchess-mod-<id> = JSON completo del módulo
  var SETTINGS_SUFFIX = '-settings';           // bchess-mod-<id>-settings = ajustes del módulo
  var FORMAT = 1;

  var running = {}; // id -> { cleanups: [], styles: [], disabled: fn }

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function readRegistry() {
    try {
      var list = JSON.parse(localStorage.getItem(REGISTRY_KEY) || '[]');
      return Array.isArray(list) ? list.filter(function (m) { return m && m.id; }) : [];
    } catch (e) { return []; }
  }
  function writeRegistry(list) {
    try { localStorage.setItem(REGISTRY_KEY, JSON.stringify(list)); } catch (e) {}
  }
  function readPayload(id) {
    try { return JSON.parse(localStorage.getItem(PAYLOAD_PREFIX + id) || 'null'); } catch (e) { return null; }
  }
  function writePayload(id, mod) {
    try { localStorage.setItem(PAYLOAD_PREFIX + id, JSON.stringify(mod)); return true; } catch (e) { return false; }
  }
  function removePayload(id) {
    try { localStorage.removeItem(PAYLOAD_PREFIX + id); } catch (e) {}
    try { localStorage.removeItem(PAYLOAD_PREFIX + id + SETTINGS_SUFFIX); } catch (e) {}
  }

  function appVersion() {
    try { return (window.BCHESS_UPDATE && window.BCHESS_UPDATE.CURRENT_VERSION) || '2.3.3'; } catch (e) { return '2.3.3'; }
  }

  // Comparación simple de versiones "x.y.z"
  function semverParts(v) {
    return String(v || '0').replace(/^v/, '').split('.').map(function (n) { return parseInt(n, 10) || 0; });
  }
  function semverLt(a, b) {
    var pa = semverParts(a), pb = semverParts(b);
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var x = pa[i] || 0, y = pb[i] || 0;
      if (x < y) return true;
      if (x > y) return false;
    }
    return false;
  }

  // Devuelve { ok, error?, module? } sin tocar nada.
  function validate(mod) {
    if (!mod || typeof mod !== 'object') return { ok: false, error: 'El archivo no es un módulo válido (JSON).' };
    if (mod.format !== FORMAT) return { ok: false, error: 'Formato de módulo no soportado (se espera format ' + FORMAT + ').' };
    if (!/^[a-z0-9][a-z0-9-]{2,40}$/.test(String(mod.id || ''))) {
      return { ok: false, error: 'ID inválido: usa minúsculas, números y guiones (3-41 caracteres).' };
    }
    if (!mod.name || typeof mod.name !== 'string') return { ok: false, error: 'Falta el nombre del módulo.' };
    if (!mod.version) return { ok: false, error: 'Falta la versión del módulo.' };
    if (typeof mod.css !== 'string' && typeof mod.js !== 'string') {
      return { ok: false, error: 'El módulo no trae nada que instalar (falta "css" o "js").' };
    }
    if (mod.minApp && semverLt(appVersion(), mod.minApp)) {
      return { ok: false, error: 'Este módulo requiere B-Chess ' + mod.minApp + ' o superior (tienes ' + appVersion() + ').' };
    }
    if (mod.maxApp && semverLt(mod.maxApp, appVersion())) {
      return { ok: false, error: 'Este módulo es para B-Chess ' + mod.maxApp + ' o anterior (tienes ' + appVersion() + ').' };
    }
    return { ok: true, module: mod };
  }

  // Avisa a la app (Ajustes/Tienda) de que un módulo entró/salió, para que
  // los controles propios de la app (p. ej. Relojes y perfiles) queden en sync.
  function emitChange(id, enabled) {
    try { window.dispatchEvent(new CustomEvent('bchess-module-change', { detail: { id: id, enabled: !!enabled } })); } catch (e) {}
  }

  // Ejecuta un módulo: inyecta su CSS y corre su JS con la API.
  function run(mod) {
    if (running[mod.id]) return running[mod.id];
    var entry = { cleanups: [], styles: [] };
    running[mod.id] = entry;

    if (mod.css) {
      var style = document.createElement('style');
      style.setAttribute('data-bchess-module', mod.id);
      style.textContent = mod.css;
      document.head.appendChild(style);
      entry.styles.push(style);
    }

    if (mod.js) {
      var api = makeApi(mod, entry);
      try {
        // eslint-disable-next-line no-new-func
        var fn = new Function('api', '"use strict";\n' + mod.js + '\n//# sourceURL=bchess-mod-' + mod.id + '.js');
        fn(api);
      } catch (e) {
        try { console.error('[módulo ' + mod.id + '] error al ejecutar:', e); } catch (e2) {}
        setStatus('El módulo «' + mod.name + '» falló al ejecutarse: ' + (e && e.message ? e.message : e));
      }
    }
    emitChange(mod.id, true);
    return entry;
  }

  function makeApi(mod, entry) {
    return {
      appVersion: appVersion(),
      module: { id: mod.id, name: mod.name, version: mod.version, type: mod.type || 'feature' },
      // Ajustes propios del módulo (se guardan con sus datos y viajan en la copia)
      getSetting: function (key, fallback) {
        try {
          var all = JSON.parse(localStorage.getItem(PAYLOAD_PREFIX + mod.id + SETTINGS_SUFFIX) || '{}');
          return Object.prototype.hasOwnProperty.call(all, key) ? all[key] : fallback;
        } catch (e) { return fallback; }
      },
      setSetting: function (key, value) {
        try {
          var all = JSON.parse(localStorage.getItem(PAYLOAD_PREFIX + mod.id + SETTINGS_SUFFIX) || '{}');
          all[key] = value;
          localStorage.setItem(PAYLOAD_PREFIX + mod.id + SETTINGS_SUFFIX, JSON.stringify(all));
        } catch (e) {}
      },
      // Lo que el módulo añada fuera de su CSS (listeners en window, intervalos,
      // nodos del DOM…) se registra aquí y se deshace al desinstalar.
      onCleanup: function (fn) { if (typeof fn === 'function') entry.cleanups.push(fn); },
      log: function () {
        try { console.log.apply(console, ['[módulo ' + mod.id + ']'].concat(Array.prototype.slice.call(arguments))); } catch (e) {}
      }
    };
  }

  // Deshace todo lo que hizo un módulo en memoria.
  function stop(id) {
    var entry = running[id];
    if (!entry) return;
    delete running[id];
    entry.cleanups.slice().reverse().forEach(function (fn) { try { fn(); } catch (e) {} });
    entry.styles.forEach(function (s) { try { s.remove(); } catch (e) {} });
    emitChange(id, false);
  }

  function applyAll() {
    readRegistry().forEach(function (m) {
      if (m.enabled === false) return;
      var payload = readPayload(m.id);
      if (!payload) return;
      var v = validate(payload);
      if (!v.ok) return;
      run(payload);
    });
  }

  function installFromText(text) {
    var mod;
    try { mod = JSON.parse(String(text || '')); } catch (e) { return { ok: false, error: 'El archivo no es JSON válido.' }; }
    var v = validate(mod);
    if (!v.ok) return v;
    mod = v.module;
    var existing = readRegistry().filter(function (m) { return m.id === mod.id; })[0];
    if (existing && !confirm('El módulo «' + mod.name + '» ya está instalado (' + existing.version + '). ¿Reemplazarlo por la versión ' + mod.version + '?')) {
      return { ok: false, error: 'Instalación cancelada.' };
    }
    if (!writePayload(mod.id, mod)) {
      return { ok: false, error: 'No hay espacio para guardar el módulo (almacenamiento lleno).' };
    }
    var list = readRegistry().filter(function (m) { return m.id !== mod.id; });
    list.push({
      id: mod.id, name: mod.name, version: mod.version,
      type: mod.type || 'feature', author: mod.author || '',
      enabled: true, installedAt: new Date().toISOString()
    });
    writeRegistry(list);
    stop(mod.id);
    run(mod);
    renderPanel();
    return { ok: true, module: mod };
  }

  function setEnabled(id, enabled) {
    var list = readRegistry();
    var mod = list.filter(function (m) { return m.id === id; })[0];
    if (!mod) return;
    mod.enabled = !!enabled;
    writeRegistry(list);
    stop(id);
    if (enabled) {
      var payload = readPayload(id);
      var v = payload ? validate(payload) : { ok: false };
      if (v.ok) run(payload);
    }
    renderPanel();
  }

  function uninstall(id) {
    var list = readRegistry();
    var mod = list.filter(function (m) { return m.id === id; })[0];
    if (!mod) return;
    if (!confirm('¿Desinstalar «' + mod.name + '»? La app volverá a como era sin este módulo.')) return;
    stop(id);
    removePayload(id);
    writeRegistry(list.filter(function (m) { return m.id !== id; }));
    // Recarga para que no quede ningún resto del módulo en memoria
    location.reload();
  }

  // Purga silenciosa (sin confirm ni recarga) de módulos retirados del
  // catálogo oficial: se quitan del registro y se limpian sus estilos/JS.
  function purge(ids) {
    var kill = Array.isArray(ids) ? ids.slice() : [ids];
    if (!kill.length) return 0;
    var list = readRegistry();
    var removed = 0;
    kill.forEach(function (id) {
      if (list.some(function (m) { return m.id === id; })) {
        stop(id);
        removePayload(id);
        removed++;
      }
    });
    if (!removed) return 0;
    writeRegistry(list.filter(function (m) { return kill.indexOf(m.id) === -1; }));
    return removed;
  }

  var statusEl = null;
  function terminalLine(txt) {
    var out = $('skills-terminal-output');
    if (!out || !txt) return;
    var line = document.createElement('div');
    line.className = 'skills-terminal-line';
    line.textContent = String(txt);
    out.appendChild(line);
    while (out.children.length > 120) out.removeChild(out.firstChild);
    try { out.scrollTop = out.scrollHeight; } catch (e) {}
  }
  function setStatus(txt) {
    if (!statusEl) statusEl = $('modules-status');
    if (statusEl) statusEl.textContent = txt || '';
    if (txt) terminalLine(txt);
  }

  function installedIds() {
    return readRegistry().map(function (m) { return m.id; });
  }

  function officialLibrary() {
    try {
      return Array.isArray(window.BCHESS_SKILLS_LIBRARY) ? window.BCHESS_SKILLS_LIBRARY : [];
    } catch (e) { return []; }
  }

  function findInLibrary(id) {
    return officialLibrary().filter(function (m) { return m && m.id === id; })[0] || null;
  }

  function renderPanel() {
    var box = $('modules-list');
    var list = readRegistry();
    if (box) {
      box.innerHTML = '';
      if (!list.length) {
        box.innerHTML = '<p class="modules-empty">No hay módulos instalados. La app está en su versión base.</p>';
      } else {
        list.forEach(function (m) {
          var row = document.createElement('div');
          row.className = 'module-row' + (m.enabled === false ? ' is-off' : '');
          row.setAttribute('data-module', m.id);
          row.innerHTML =
            '<div class="module-info">' +
              '<div class="module-name">' + esc(m.name) + ' <span class="module-version">v' + esc(m.version) + '</span></div>' +
              '<div class="module-meta">' + esc(m.type || 'feature') + (m.author ? ' · ' + esc(m.author) : '') + '</div>' +
            '</div>' +
            '<div class="module-actions">' +
              '<button class="btn btn-small btn-ghost" data-action="toggle" type="button">' + (m.enabled === false ? 'Activar' : 'Desactivar') + '</button>' +
              '<button class="btn btn-small btn-danger" data-action="uninstall" type="button">Desinstalar</button>' +
            '</div>';
          row.querySelector('[data-action="toggle"]').addEventListener('click', function () { setEnabled(m.id, m.enabled === false); });
          row.querySelector('[data-action="uninstall"]').addEventListener('click', function () { uninstall(m.id); });
          box.appendChild(row);
        });
      }
    }
    renderLibrary();
  }

  function renderLibrary() {
    var libBox = $('skills-library-list');
    if (!libBox) return;
    var installed = installedIds();
    var lib = officialLibrary();
    libBox.innerHTML = '';
    if (!lib.length) {
      libBox.innerHTML = '<p class="modules-empty">La biblioteca incluida no tiene módulos.</p>';
      return;
    }
    lib.forEach(function (m) {
      if (!m || !m.id) return;
      var isInstalled = installed.indexOf(m.id) !== -1;
      var row = document.createElement('div');
      row.className = 'module-row skills-library-row';
      row.setAttribute('data-skill', m.id);
      row.innerHTML =
        '<div class="module-info">' +
          '<div class="module-name">' + esc(m.name) + ' <span class="module-version">v' + esc(m.version || '1.0.0') + '</span></div>' +
          '<div class="module-meta">' + esc(m.type || 'feature') + (m.author ? ' · ' + esc(m.author) : '') + '</div>' +
          (m.preview ? '<img class="store-card-preview" src="' + esc(m.preview) + '" alt="" loading="lazy">' : '') +
          (m.description ? '<div class="module-meta skills-library-desc">' + esc(m.description) + '</div>' : '') +
        '</div>' +
        '<div class="module-actions">' +
          (isInstalled
            ? '<button class="btn btn-small btn-danger" data-skill-action="uninstall" type="button">Desinstalar</button>'
            : '<button class="btn btn-small btn-primary" data-skill-action="install" type="button">Instalar</button>') +
        '</div>';
      var btn = row.querySelector('[data-skill-action]');
      if (btn) {
        btn.addEventListener('click', function () {
          if (isInstalled) uninstall(m.id);
          else installBuiltIn(m.id);
        });
      }
      libBox.appendChild(row);
    });
  }

  function installBuiltIn(id) {
    var mod = findInLibrary(id);
    if (!mod) { setStatus('No existe ese módulo en la biblioteca incluida.'); return; }
    if (installedIds().indexOf(id) !== -1) { setStatus('El módulo ya está instalado.'); return; }
    var res = installFromText(JSON.stringify(mod));
    if (!res.ok) setStatus(res.error || 'No se pudo instalar.');
    renderLibrary();
  }

  function listInstalled() {
    var list = readRegistry();
    if (!list.length) { setStatus('No hay módulos instalados.'); return; }
    list.forEach(function (m) {
      terminalLine('[instalado] ' + m.id + ' · ' + m.name + ' · v' + m.version + (m.enabled === false ? ' · desactivado' : ' · activo'));
    });
    setStatus(list.length + ' módulo(s) instalado(s).');
  }

  function listLibrary() {
    var lib = officialLibrary();
    var installed = installedIds();
    if (!lib.length) { setStatus('Biblioteca vacía.'); return; }
    lib.forEach(function (m) {
      terminalLine('[biblioteca] ' + m.id + ' · ' + m.name + (installed.indexOf(m.id) !== -1 ? ' · instalado' : ''));
    });
    setStatus(lib.length + ' módulo(s) disponible(s) en la biblioteca incluida.');
  }

  function clearTerminal() {
    var out = $('skills-terminal-output');
    if (out) out.innerHTML = '';
    var status = $('modules-status');
    if (status) status.textContent = '';
  }

  function bindUi() {
    var installBtn = $('btn-module-install');
    var fileInput = $('module-install-file');
    if (installBtn && fileInput) {
      installBtn.addEventListener('click', function () { fileInput.click(); });
      fileInput.addEventListener('change', function () {
        var f = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          var res = installFromText(reader.result);
          setStatus(res.ok ? ('Módulo «' + res.module.name + '» instalado.' ) : (res.error || 'No se pudo instalar.'));
          // Paquetes oficiales de funciones integradas (packages/ del repo):
          // tienda-bchess, multimedia-bchess, transmitir-bchess, chat-bchess
          // reactivan la función correspondiente de la app.
          if (res.ok && res.module && /-bchess$/.test(String(res.module.id || '')) && window.BCHESS_FEATURES) {
            var fid = String(res.module.id).replace(/-bchess$/, '');
            if (window.BCHESS_FEATURES.set(fid, true) !== false) {
              setStatus('Función «' + res.module.name + '» reinstalada en la app.');
            }
          }
        };
        reader.onerror = function () { setStatus('No se pudo leer el archivo.'); };
        reader.readAsText(f);
      });
    }
    var reloadBtn = $('btn-module-reload');
    if (reloadBtn) reloadBtn.addEventListener('click', function () { location.reload(); });
    document.querySelectorAll('[data-skill-command]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cmd = btn.getAttribute('data-skill-command');
        if (cmd === 'list') listInstalled();
        else if (cmd === 'library') listLibrary();
        else if (cmd === 'clear') clearTerminal();
        else if (cmd === 'reload') location.reload();
      });
    });
  }

  function init() {
    applyAll();
    renderPanel();
    bindUi();
    terminalLine('B-Chess Skills listo. Usa botones: listar, biblioteca, instalar, desinstalar, limpiar.');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  return {
    list: readRegistry,
    installFromText: installFromText,
    uninstall: uninstall,
    purge: purge,
    setEnabled: setEnabled,
    renderPanel: renderPanel,
    appVersion: appVersion
  };
})();
