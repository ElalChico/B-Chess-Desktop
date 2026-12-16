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
  function renderBadge() {
    var badge = $('announce-badge');
    var btn = $('btn-announcements');
    var n = unreadItems().length;
    if (badge) {
      badge.textContent = '';
      badge.classList.toggle('hidden', n === 0);
      badge.setAttribute('aria-hidden', 'true');
    }
    if (btn) btn.setAttribute('aria-label', n > 0 ? 'Mensajes (' + n + ' sin leer)' : 'Mensajes');
  }
  function renderList() {
    var box = $('announcements-list');
    if (!box) return;
    if (!items.length) {
      box.innerHTML = '<p class="muted announce-empty">Todavía no hay mensajes. Cuando el equipo publique un aviso, aparecerá aquí.</p>';
      return;
    }
    var seen = seenIds();
    box.innerHTML = items.map(function (a) {
      var isNew = seen.indexOf(a.id) === -1;
      return '<article class="announce-item' + (isNew ? ' is-unread' : '') + '">' +
        (isNew ? '<span class="announce-new">Nuevo</span>' : '') +
        '<h3 class="announce-item-title">' + esc(a.title) + '</h3>' +
        '<div class="announce-item-date">' + esc(fmtDate(a.date)) + '</div>' +
        '<p class="announce-item-body">' + esc(a.body) + '</p>' +
        (a.link ? '<a class="announce-item-link" href="' + esc(a.link) + '" target="_blank" rel="noopener noreferrer">Abrir enlace</a>' : '') +
        '</article>';
    }).join('');
  }
  // Al mostrar la pantalla de Mensajes: pinta la lista y marca todo como leído.
  function onScreenShown() {
    renderList();
    saveSeen(items.map(function (a) { return a.id; }));
    renderBadge();
  }
  function load() {
    return fetch(URL + '?t=' + Date.now(), { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (list) {
        if (!Array.isArray(list)) return;
        items = list.filter(function (a) { return a && a.id && a.title; });
        renderBadge();
        // Si la pantalla ya está visible, repinta con los datos frescos.
        var scr = $('screen-announcements');
        if (scr && scr.classList.contains('active')) renderList();
      })
      .catch(function () { /* sin red o sin avisos: silencio */ });
  }
  function init() {
    if (inited) return;
    inited = true;
    load();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  return { init: init, refresh: load, onScreenShown: onScreenShown };
})();
