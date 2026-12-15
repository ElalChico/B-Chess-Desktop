/*
 * B-Chess — Splash de arranque alineado con el Inicio.
 *
 * El logo (y el nombre) del splash se colocan exactamente donde están los
 * del Home: mismo tamaño, misma posición y mismo estilo. Así la transición
 * splash -> Inicio parece un único elemento que se funde, en vez de que el
 * logo "salte" de sitio mientras la pantalla de fondo cambia.
 *
 * La caja real se mide del DOM (no se estima a ojo), compensando la escala de
 * la animación de entrada del logo del Home. Si el Home no está visible
 * (onboarding, bienvenida ya vista, etc.) el splash se queda centrado.
 */
(function () {
  'use strict';

  var MAX_FRAMES = 150; // reintento suave durante los primeros ~2,5 s
  var frames = 0;
  var rafId = null;
  var ready = false;

  function untransformedBox(el) {
    var r = el.getBoundingClientRect();
    var w = el.offsetWidth || r.width;
    var h = el.offsetHeight || r.height;
    // La animación de entrada escala el logo (scale .97): corregimos para
    // trabajar con la caja real (sin transform) del layout.
    var scale = (r.width && w) ? (r.width / w) : 1;
    if (!isFinite(scale) || scale <= 0) scale = 1;
    var cx = r.left + r.width / 2;
    var cy = r.top + r.height / 2;
    return { left: cx - w / 2, top: cy - h / 2, width: w, height: h };
  }

  function clearInline(el) {
    if (!el) return;
    var props = ['position', 'left', 'top', 'width', 'height', 'margin',
      'marginLeft', 'fontSize', 'fontWeight', 'letterSpacing', 'color',
      'fontFamily', 'textAlign', 'lineHeight', 'whiteSpace'];
    props.forEach(function (p) { el.style[p] = ''; });
  }

  function align() {
    var splash = document.getElementById('app-splash');
    if (!splash) return false;
    var sLogo = splash.querySelector('.app-splash-logo');
    var sName = splash.querySelector('.app-splash-name');
    var home = document.getElementById('screen-home');
    var hLogo = document.querySelector('.home-logo');
    var hTitle = document.querySelector('.home-title');
    if (!sLogo || !hLogo) return false;

    var homeVisible = !!(home && home.classList.contains('active') &&
      hLogo.offsetWidth > 0 && getComputedStyle(hLogo).visibility !== 'hidden');

    if (!homeVisible) {
      splash.classList.remove('is-aligned');
      clearInline(sLogo);
      clearInline(sName);
      return false;
    }

    // Logo: misma caja que el del Home (tamaño y posición exactos)
    var b = untransformedBox(hLogo);
    sLogo.style.position = 'fixed';
    sLogo.style.left = Math.round(b.left) + 'px';
    sLogo.style.top = Math.round(b.top) + 'px';
    sLogo.style.width = Math.round(b.width) + 'px';
    sLogo.style.height = Math.round(b.height) + 'px';
    sLogo.style.margin = '0';

    // Nombre: se alinea con el título del Home (mismo texto, misma tipografía)
    if (sName && hTitle) {
      var tb = untransformedBox(hTitle);
      var cs = getComputedStyle(hTitle);
      var w = Math.round(tb.width);
      var cx = tb.left + tb.width / 2;
      sName.style.position = 'fixed';
      sName.style.left = Math.round(cx) + 'px';
      sName.style.top = Math.round(tb.top) + 'px';
      sName.style.width = w + 'px';
      sName.style.height = Math.round(tb.height) + 'px';
      sName.style.margin = '0';
      sName.style.marginLeft = (-Math.round(w / 2)) + 'px';
      sName.style.fontSize = cs.fontSize;
      sName.style.fontWeight = cs.fontWeight;
      sName.style.letterSpacing = cs.letterSpacing;
      sName.style.color = cs.color;
      sName.style.fontFamily = cs.fontFamily;
      sName.style.textAlign = cs.textAlign;
      sName.style.lineHeight = cs.lineHeight;
      sName.style.whiteSpace = 'nowrap';
    }

    splash.classList.add('is-aligned');
    return true;
  }

  function markReady() {
    if (ready) return;
    ready = true;
    try { document.body.classList.add('splash-ready'); } catch (e) {}
  }

  function tick() {
    frames++;
    align();
    if (frames < MAX_FRAMES && window.requestAnimationFrame) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  function start() {
    align();
    markReady();
    if (!rafId && window.requestAnimationFrame) rafId = window.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.addEventListener('resize', function () { align(); });
  window.addEventListener('orientationchange', function () { align(); });

  // Utilidad para depurar/verificar desde la consola del navegador.
  window.BCHESS_SPLASH = { align: align };
})();
