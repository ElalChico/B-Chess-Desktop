/*
 * B-Chess · Mensajes (avisos del desarrollador)
 *
 * Lee announcements.json desde GitHub Pages (la misma URL absoluta que usa el
 * actualizador): publicar un aviso = editar ese archivo en el repo y hacer
 * push; Pages lo sirve en ~1 min y la app lo recoge al abrirse.
 *
 * La pantalla de Mensajes (botón de la barra lateral, tras Torneos) lista el
 * historial completo; los no leídos se marcan con un foquito verde en el botón
 * y quedan leídos al abrir la pantalla. Sin red o sin archivo: silencio.
 */
window.BCHESS_ANNOUNCE = (function () {
  'use strict';
  var URL = 'https://elalchico.github.io/B-Chess-Desktop/announcements.json';
  var SEEN_KEY = 'bchess-announce-seen-v1';
  var items = [];
  var inited = false;
  var loading = false;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function seenIds() {
    try {
      var v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function saveSeen(ids) {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(ids)); } catch (e) {}
  }
  function unreadItems() {
    var seen = seenIds();
    return items.filter(function (a) { return seen.indexOf(a.id) === -1; });
  }
  function fmtDate(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || ''));
    if (!m) return String(d || '');
    var months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    var mon = months[parseInt(m[2], 10) - 1] || '';
    return parseInt(m[3], 10) + (mon ? ' ' + mon : '') + ' ' + m[1];
  }
  function fmtTime(d) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T?(\d{2})?:?(\d{2})?/.exec(String(d || ''));
    if (!m) return '';
    if (m[4] && m[5]) return m[4] + ':' + m[5];
    return '';
  }
  function renderBadge() {
    var badge = $('announce-badge');
    var btn = $('btn-announcements');
    var countEl = $('msg-unread-count');
    var n = unreadItems().length;
    if (badge) {
      badge.textContent = '';
      badge.classList.toggle('hidden', n === 0);
      badge.setAttribute('aria-hidden', 'true');
    }
    if (countEl) {
      countEl.textContent = n;
      countEl.classList.toggle('hidden', n === 0);
    }
    if (btn) btn.setAttribute('aria-label', n > 0 ? 'Mensajes (' + n + ' sin leer)' : 'Mensajes');
  }
  function renderList() {
    var box = $('announcements-list');
    var statusText = $('msg-status-text');
    if (!box) return;
    if (!items.length) {
      box.innerHTML = '<div class="msg-empty">' +
        '<div class="msg-empty-icon">' +
        '<svg viewBox="0 0 24 24" width="40" height="40"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z" fill="currentColor"/></svg>' +
        '</div>' +
        '<h3 class="msg-empty-title">Sin mensajes</h3>' +
        '<p class="msg-empty-text">Cuando el equipo de B-Chess publique un aviso, aparecerá aquí.</p>' +
        '</div>';
      if (statusText) statusText.textContent = 'No hay mensajes nuevos';
      return;
    }
    var seen = seenIds();
    var unreadCount = unreadItems().length;
    if (statusText) {
      statusText.textContent = unreadCount > 0
        ? unreadCount + ' mensaje' + (unreadCount > 1 ? 's' : '') + ' nuevo' + (unreadCount > 1 ? 's' : '')
        : 'Todos los mensajes leídos';
    }
    box.innerHTML = items.map(function (a) {
      var isNew = seen.indexOf(a.id) === -1;
      var time = fmtTime(a.date);
      return '<div class="msg-bubble' + (isNew ? ' is-unread' : '') + '">' +
        '<div class="msg-bubble-header">' +
        '<span class="msg-bubble-sender">B-Chess</span>' +
        (time ? '<span class="msg-bubble-time">' + esc(time) + '</span>' : '') +
        '</div>' +
        '<h4 class="msg-bubble-title">' + esc(a.title) + '</h4>' +
        '<p class="msg-bubble-body">' + esc(a.body) + '</p>' +
        '<div class="msg-bubble-header" style="margin-top:8px;margin-bottom:0;">' +
        '<span class="msg-bubble-time">' + esc(fmtDate(a.date)) + '</span>' +
        '</div>' +
        (a.link ? '<a class="msg-bubble-link" href="' + esc(a.link) + '" target="_blank" rel="noopener noreferrer">' +
          '<svg viewBox="0 0 24 24"><path d="M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z" fill="currentColor"/></svg>' +
          'Abrir enlace</a>' : '') +
        '</div>';
    }).join('');
  }
  // Al mostrar la pantalla de Mensajes: pinta la lista y marca todo como leído.
  function onScreenShown() {
    renderList();
    saveSeen(items.map(function (a) { return a.id; }));
    renderBadge();
  }
  function load() {
    if (loading) return Promise.resolve();
    loading = true;
    var statusText = $('msg-status-text');
    if (statusText) statusText.textContent = 'Actualizando...';
    return fetch(URL + '?t=' + Date.now(), { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (list) {
        loading = false;
        if (!Array.isArray(list)) return;
        items = list.filter(function (a) { return a && a.id && a.title; });
        renderBadge();
        // Si la pantalla ya está visible, repinta con los datos frescos.
        var scr = $('screen-announcements');
        if (scr && scr.classList.contains('active')) renderList();
      })
      .catch(function () {
        loading = false;
        var statusText = $('msg-status-text');
        if (statusText) statusText.textContent = 'Sin conexión';
      });
  }
  function init() {
    if (inited) return;
    inited = true;
    load();
    // Botón de refrescar
    var btnRefresh = $('btn-msg-refresh');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', function () {
        load().then(function () {
          renderList();
        });
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  return { init: init, refresh: load, onScreenShown: onScreenShown };
})();