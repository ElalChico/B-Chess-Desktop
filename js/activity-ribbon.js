/*
 * B-Chess · ActivityRibbon — puerto vanilla del componente React Bits
 * "ActivityRibbon" (sin React): curva suavizada con scrubber, lectura grande
 * con dígitos rodantes, delta vs. muestra anterior, rejilla y rango.
 *
 * Uso: BCHESS_RIBBON.mount(hostEl, {
 *   label: 'Partidas por día', unit: 'partidas',
 *   data: [{ label: '3 dic', value: 5 }, ...],
 *   color: '#2ea043'
 * }) -> { setData(data), destroy() }
 */
window.BCHESS_RIBBON = (function () {
  'use strict';

  var uid = 0;
  var nfInt = new Intl.NumberFormat('es-ES');
  var nfCompact = new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 2 });

  function clamp(i, n) { return Math.max(0, Math.min(n - 1, Math.round(i))); }
  function fmt(v) { return nfInt.format(v); }

  // Misma geometría que el componente original: viewBox 1000x100, tangentes
  // de Catmull-Rom para suavizar sin overshoot.
  function trace(data, rounded) {
    var values = data.map(function (p) { return Math.max(0, p.value); });
    var peak = values.reduce(function (m, v) { return Math.max(v, m); }, 0) || 1;
    var order = Math.pow(10, Math.floor(Math.log10(peak)));
    var top = Math.ceil(peak / order) * order;
    var last = values.length - 1;
    var y = values.map(function (v) { return 100 - (v / top) * 100; });
    var tangent = y.map(function (v, i) {
      var left = v - y[i - 1], right = y[i + 1] - v;
      if (i === 0) return right;
      if (i === last) return left;
      return left * right > 0 ? (2 * left * right) / (left + right) : 0;
    });
    var step = 1000 / Math.max(1, last);
    var d = y.map(function (v, i) {
      if (i === 0) return 'M0 ' + v;
      if (!rounded) return 'L' + i * step + ' ' + v;
      return 'C' + (i - 2 / 3) * step + ' ' + (y[i - 1] + tangent[i - 1] / 3) + ' ' +
        (i - 1 / 3) * step + ' ' + (v - tangent[i] / 3) + ' ' + i * step + ' ' + v;
    }).join('');
    function sampleY(f) {
      if (last < 1) return y[0] != null ? y[0] : 100;
      var i = Math.min(Math.floor(f * last), last - 1);
      var u = f * last - i;
      if (!rounded) return y[i] + (y[i + 1] - y[i]) * u;
      return y[i] + (y[i + 1] - y[i]) * u * u * (3 - 2 * u) +
        u * (1 - u) * ((1 - u) * tangent[i] - u * tangent[i + 1]);
    }
    return { d: last === 0 ? 'M0 ' + y[0] + 'H1000' : d, sampleY: sampleY, top: top };
  }

  var ICON_LABEL = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 12V9m4 3V4m4 8V7m4 5V2"/></svg>';
  var ICON_DELTA_UP = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 11.5 6 7l3 3 5.5-6M10 4h4.5v4.5"/></svg>';
  var ICON_DELTA_DOWN = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="transform:scaleY(-1)"><path d="M1.5 11.5 6 7l3 3 5.5-6M10 4h4.5v4.5"/></svg>';
  var ICON_DELTA_FLAT = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8h12"/></svg>';

  function mount(host, opts) {
    var o = opts || {};
    var label = o.label || 'Actividad';
    var unit = o.unit || '';
    var color = o.color || '#2ea043';
    var height = o.height || 115;
    var strokeWidth = o.strokeWidth || 2.25;
    var rounded = o.rounded !== false;
    var showGrid = o.showGrid !== false;
    var showDelta = o.showDelta !== false;
    var showRange = o.showRange !== false;
    var formatValue = o.formatValue || fmt;
    var onChange = typeof o.onIndexChange === 'function' ? o.onIndexChange : null;

    uid += 1;
    var gid = 'acg' + uid;

    // ---------- DOM ----------
    host.innerHTML = '';
    var root = document.createElement('div');
    root.className = 'activity-ribbon';
    root.style.setProperty('--ac-ink', color);

    var header = document.createElement('div');
    header.className = 'activity-ribbon__header';
    var labelEl = document.createElement('span');
    labelEl.className = 'activity-ribbon__label';
    labelEl.innerHTML = ICON_LABEL;
    labelEl.appendChild(document.createTextNode(label));
    header.appendChild(labelEl);
    var deltaEl = document.createElement('span');
    deltaEl.className = 'activity-ribbon__delta';
    deltaEl.style.display = 'none';
    header.appendChild(deltaEl);
    root.appendChild(header);

    var line = document.createElement('div');
    line.className = 'activity-ribbon__line';
    var numberEl = document.createElement('span');
    numberEl.className = 'activity-ribbon__number';
    var digitsEl = document.createElement('span');
    digitsEl.className = 'activity-ribbon__digits';
    numberEl.appendChild(digitsEl);
    line.appendChild(numberEl);
    var unitEl = document.createElement('span');
    unitEl.className = 'activity-ribbon__unit';
    unitEl.textContent = unit;
    line.appendChild(unitEl);
    root.appendChild(line);

    var chart = document.createElement('div');
    chart.className = 'activity-ribbon__chart';
    var plot = document.createElement('div');
    plot.className = 'activity-ribbon__plot';
    plot.style.height = height + 'px';
    plot.setAttribute('role', 'slider');
    plot.setAttribute('tabindex', '0');
    plot.setAttribute('aria-label', label);
    chart.appendChild(plot);
    var scaleEl = document.createElement('div');
    scaleEl.className = 'activity-ribbon__scale';
    scaleEl.setAttribute('aria-hidden', 'true');
    chart.appendChild(scaleEl);
    root.appendChild(chart);
    host.appendChild(root);

    var svgNS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'activity-ribbon__curve');
    svg.setAttribute('viewBox', '0 0 1000 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    var defs = document.createElementNS(svgNS, 'defs');
    var grad = document.createElementNS(svgNS, 'linearGradient');
    grad.setAttribute('id', gid);
    grad.setAttribute('x1', '0'); grad.setAttribute('x2', '0');
    grad.setAttribute('y1', '0'); grad.setAttribute('y2', '100');
    grad.setAttribute('gradientUnits', 'userSpaceOnUse');
    var stop0 = document.createElementNS(svgNS, 'stop');
    stop0.setAttribute('stop-color', 'var(--ac-ink)');
    stop0.setAttribute('stop-opacity', '.4');
    var stop1 = document.createElementNS(svgNS, 'stop');
    stop1.setAttribute('stop-opacity', '.015');
    stop1.setAttribute('offset', '1');
    grad.appendChild(stop0); grad.appendChild(stop1);
    defs.appendChild(grad);
    svg.appendChild(defs);
    var pathGhost = document.createElementNS(svgNS, 'path');
    pathGhost.setAttribute('vector-effect', 'non-scaling-stroke');
    pathGhost.setAttribute('stroke', 'currentColor');
    pathGhost.setAttribute('opacity', '.23');
    pathGhost.setAttribute('stroke-width', String(strokeWidth));
    pathGhost.setAttribute('stroke-linecap', 'round');
    pathGhost.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(pathGhost);
    var clipG = document.createElementNS(svgNS, 'g');
    clipG.setAttribute('style', 'clip-path: inset(-10% calc(100% - var(--ac-x)) -10% -1%)');
    var pathFill = document.createElementNS(svgNS, 'path');
    pathFill.setAttribute('stroke', 'none');
    var pathSolid = document.createElementNS(svgNS, 'path');
    pathSolid.setAttribute('vector-effect', 'non-scaling-stroke');
    pathSolid.setAttribute('stroke', 'var(--ac-ink)');
    pathSolid.setAttribute('stroke-width', String(strokeWidth));
    pathSolid.setAttribute('stroke-linecap', 'round');
    pathSolid.setAttribute('stroke-linejoin', 'round');
    clipG.appendChild(pathFill); clipG.appendChild(pathSolid);
    svg.appendChild(clipG);
    plot.appendChild(svg);

    var guides = [];
    if (showGrid) {
      for (var gi = 0; gi < 3; gi++) {
        var gEl = document.createElement('span');
        gEl.className = 'activity-ribbon__guide';
        gEl.setAttribute('aria-hidden', 'true');
        gEl.style.top = (gi * 50) + '%';
        plot.appendChild(gEl);
        guides.push(gEl);
      }
    }
    var hairline = document.createElement('div');
    hairline.className = 'activity-ribbon__hairline';
    hairline.setAttribute('aria-hidden', 'true');
    plot.appendChild(hairline);
    var pointEl = document.createElement('div');
    pointEl.className = 'activity-ribbon__point';
    pointEl.setAttribute('aria-hidden', 'true');
    plot.appendChild(pointEl);
    var stamp = document.createElement('span');
    stamp.className = 'activity-ribbon__stamp';
    stamp.setAttribute('data-stamp', '');
    stamp.setAttribute('aria-hidden', 'true');
    plot.appendChild(stamp);
    var ticksWrap = document.createElement('span');
    ticksWrap.setAttribute('aria-hidden', 'true');
    plot.appendChild(ticksWrap);

    // ---------- Estado ----------
    var data = [];
    var graphic = null;
    var selected = 0;
    var progress = 0.5;       // fracción animada actual
    var animFrame = 0;
    var destroyed = false;
    var ticks = [];           // { el, f }
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    // ---------- Readout rodante ----------
    var roll = {
      from: { text: '', index: 0 },
      to: { text: '', index: 0 },
      direction: 1, position: 0, velocity: 0
    };
    var rollFrame = 0;
    var rollStart = function () {};
    function applyRollStyles() {
      var from = roll.from.text, to = roll.to.text;
      var aligned = from.length === to.length;
      var blur = Math.min(1.05, Math.abs(roll.velocity) * 0.072);
      Array.prototype.forEach.call(digitsEl.children, function (glyph, i) {
        var digit = glyph.querySelector('.activity-ribbon__digit');
        var ghost = glyph.querySelector('.activity-ribbon__ghost');
        function place(el, off) {
          if (!el) return;
          var y = (off - roll.position) * roll.direction;
          el.style.transform = 'translateY(' + (y * 84) + '%) scaleY(' + (1 - y * y * 0.15) + ')';
          el.style.opacity = String(Math.min(1, Math.max(0, (1 - Math.abs(y)) * 2.5)));
          el.style.filter = blur > 0.1 ? 'blur(' + blur.toFixed(2) + 'px)' : '';
        }
        if (aligned) { place(digit, 0); place(ghost, 1); }
        else if (i === 0) { place(digit, 0); place(ghost, 1); }
      });
    }
    function renderDigits() {
      var from = roll.from.text, to = roll.to.text;
      var aligned = from.length === to.length;
      digitsEl.innerHTML = '';
      var chars = aligned ? from.split('') : [from];
      chars.forEach(function (ch, i) {
        var glyph = document.createElement('span');
        glyph.className = 'activity-ribbon__glyph';
        var next = aligned ? to[i] : to;
        if (ch === next) {
          var only = document.createElement('span');
          only.className = 'activity-ribbon__digit';
          only.textContent = ch;
          glyph.appendChild(only);
        } else {
          var d = document.createElement('span');
          d.className = 'activity-ribbon__digit';
          d.textContent = ch;
          var gh = document.createElement('span');
          gh.className = 'activity-ribbon__ghost';
          gh.setAttribute('data-in', next);
          glyph.appendChild(d); glyph.appendChild(gh);
        }
        digitsEl.appendChild(glyph);
      });
    }
    function rollSettle() {
      roll.from = { text: roll.to.text, index: roll.to.index };
      roll.position = 0; roll.velocity = 0;
      renderDigits(); applyRollStyles();
    }
    function rollTick(now) {
      var goal = roll.to;
      var reverse = (goal.index - roll.from.index) * roll.direction < 0;
      var dest = goal.text === roll.from.text ? 0 : goal.text === roll.to.text ? 1 : reverse ? -1 : 2;
      var dt = Math.max(0, Math.min((now - lastTick) / 1000, 0.05));
      lastTick = now;
      var rate = (dest === 2 || dest === -1) ? 18 : 27;
      var distance = roll.position - dest;
      var slope = roll.velocity + rate * distance;
      var decay = Math.exp(-rate * dt);
      roll.position = dest + (distance + slope * dt) * decay;
      roll.velocity = (roll.velocity - rate * slope * dt) * decay;
      applyRollStyles();
      if (dest === 2 && roll.position >= 1) {
        roll.from = { text: roll.to.text, index: roll.to.index };
        roll.to = { text: roll.to.text, index: roll.to.index };
        roll.position -= 1;
        renderDigits();
      } else if (dest === -1 && roll.position <= 0) {
        roll.from = { text: roll.from.text, index: roll.from.index };
        roll.to = { text: roll.from.text, index: roll.from.index };
        roll.position += 1;
        renderDigits();
      }
      if ((dest === 0 && roll.position < 0.002) || (dest === 1 && roll.position > 0.998)) {
        rollSettle();
        return;
      }
      rollFrame = requestAnimationFrame(rollTick);
    }
    var lastTick = 0;
    rollStart = function () {
      var next = roll.to;
      if (reduced.matches) { rollSettle(); return; }
      if (rollFrame) {
        if (roll.to.text === next.text && roll.position < 0.03 && (next.index - roll.from.index) * roll.direction > 0) return;
      }
      if (rollFrame) return;
      lastTick = performance.now();
      rollFrame = requestAnimationFrame(function (t) { rollFrame = 0; rollTick(t); });
    };
    function setReadout(text, index) {
      roll.to = { text: text, index: index };
      roll.direction = nextDirection(roll.from.index, index);
      renderDigits();
      rollStart();
    }
    function nextDirection(from, to) { return to >= from ? 1 : -1; }

    // ---------- Etiquetas de rango ----------
    function layoutLabels(f) {
      if (!showRange) return;
      var width = plot.clientWidth;
      if (!width) return;
      var half = stamp.offsetWidth / 2;
      ticks.forEach(function (t) {
        var left = t.f * (width - t.el.offsetWidth);
        var right = left + t.el.offsetWidth;
        var x = Math.min(width - 12, Math.max(12, width * f));
        var gap = Math.max(left - x, x - right) - half;
        t.el.style.opacity = String(Math.max(0, Math.min(1, (gap - 4) / 12)));
      });
    }

    // ---------- Animación de la fracción ----------
    function animateFraction() {
      cancelAnimationFrame(animFrame);
      var fraction = data.length > 1 ? selected / (data.length - 1) : 0.5;
      var from = progress;
      var duration = reduced.matches ? 0 : Math.min(260, 80 + Math.abs(from - fraction) * 350);
      var start = performance.now();
      function draw(now) {
        var t = duration ? Math.max(0, Math.min(1, (now - start) / duration)) : 1;
        var f = fraction + (from - fraction) * Math.pow(1 - t, 3);
        progress = f;
        layoutLabels(f);
        root.style.setProperty('--ac-x', (f * 100) + '%');
        if (graphic) root.style.setProperty('--ac-y', graphic.sampleY(f) + '%');
        if (t < 1 && from !== fraction) animFrame = requestAnimationFrame(draw);
      }
      draw(start);
    }

    // ---------- Selección ----------
    function choose(i, silent) {
      var n = data.length;
      if (!n) return;
      var next = clamp(i, n);
      if (selected === next && !silent) return;
      selected = next;
      var cur = data[selected];
      var value = formatValue(cur.value);
      numberEl.setAttribute('data-measure', measureText());
      setReadout(value, selected);
      stamp.textContent = cur.label;
      plot.setAttribute('aria-valuenow', String(selected));
      plot.setAttribute('aria-valuemin', '0');
      plot.setAttribute('aria-valuemax', String(n - 1));
      plot.setAttribute('aria-valuetext', cur.label + ', ' + value + (unit ? ' ' + unit : ''));
      if (showDelta) {
        var prev = data[selected - 1] ? data[selected - 1].value : null;
        if (prev != null && prev > 0) {
          var delta = ((cur.value - prev) / prev) * 100;
          deltaEl.style.display = '';
          deltaEl.setAttribute('data-up', String(delta >= 0));
          deltaEl.setAttribute('title', delta.toFixed(1).replace('.', ',') + ' % respecto a la muestra anterior');
          deltaEl.innerHTML = (delta === 0 ? ICON_DELTA_FLAT : (delta > 0 ? ICON_DELTA_UP : ICON_DELTA_DOWN)) +
            '<span>' + (delta > 0 ? '+' : '') + delta.toFixed(1).replace('.', ',') + ' %</span>';
        } else {
          deltaEl.style.display = 'none';
        }
      }
      animateFraction();
      if (onChange) onChange(selected, cur);
    }
    function measureText() {
      var widest = '';
      data.forEach(function (p) {
        var s = formatValue(p.value);
        if (s.length > widest.length) widest = s;
      });
      return widest;
    }

    function pointFromEvent(e) {
      var b = plot.getBoundingClientRect();
      if (!b.width) return;
      choose(((data.length - 1) * (e.clientX - b.left)) / b.width);
    }
    var captured = false;
    function onPointerDown(e) {
      if (!e.isPrimary || e.button !== 0) return;
      try { plot.setPointerCapture(e.pointerId); captured = true; } catch (err) {}
      plot.focus({ preventScroll: true });
      plot.setAttribute('data-engaged', 'true');
      pointFromEvent(e);
    }
    function onPointerMove(e) {
      if (e.pointerType === 'mouse' && !captured) plot.setAttribute('data-engaged', 'true');
      if (e.pointerType === 'mouse' || captured) pointFromEvent(e);
    }
    function onPointerLeave(e) {
      if (e.pointerType === 'mouse' && !captured) plot.setAttribute('data-engaged', 'false');
    }
    function onLostCapture() {
      captured = false;
      if (!plot.matches(':hover')) plot.setAttribute('data-engaged', 'false');
    }
    function onKeyDown(e) {
      var page = Math.max(1, Math.floor(data.length / 10));
      var map = {
        ArrowLeft: selected - 1, ArrowDown: selected - 1,
        ArrowUp: selected + 1, ArrowRight: selected + 1,
        Home: 0, End: data.length - 1,
        PageUp: selected + page, PageDown: selected - page
      };
      if (Object.prototype.hasOwnProperty.call(map, e.key)) {
        e.preventDefault();
        choose(map[e.key]);
      }
    }
    function onFocus() {
      if (document.activeElement === plot && plot.matches(':focus-visible')) plot.setAttribute('data-engaged', 'true');
    }
    function onBlur() { plot.setAttribute('data-engaged', 'false'); }

    plot.addEventListener('pointerdown', onPointerDown);
    plot.addEventListener('pointermove', onPointerMove);
    plot.addEventListener('pointerleave', onPointerLeave);
    plot.addEventListener('lostpointercapture', onLostCapture);
    plot.addEventListener('keydown', onKeyDown);
    plot.addEventListener('focus', onFocus);
    plot.addEventListener('blur', onBlur);

    var ro = ('ResizeObserver' in window) ? new ResizeObserver(function () { layoutLabels(progress); }) : null;
    if (ro) {
      ro.observe(plot);
      ro.observe(stamp);
    }

    // ---------- Datos ----------
    function setData(next) {
      data = (next || []).slice();
      ticksWrap.innerHTML = '';
      ticks = [];
      if (!data.length) {
        graphic = null;
        pathGhost.setAttribute('d', '');
        pathFill.setAttribute('d', '');
        pathSolid.setAttribute('d', '');
        scaleEl.innerHTML = '';
        return;
      }
      graphic = trace(data, rounded);
      pathGhost.setAttribute('d', graphic.d);
      pathFill.setAttribute('d', graphic.d + 'L1000 100H0Z');
      pathFill.setAttribute('fill', 'url(#' + gid + ')');
      pathSolid.setAttribute('d', graphic.d);
      var scale = [graphic.top, graphic.top / 2, 0];
      scaleEl.innerHTML = '';
      scale.forEach(function (v) {
        var s = document.createElement('span');
        s.textContent = nfCompact.format(v);
        scaleEl.appendChild(s);
      });
      if (showRange) {
        var n = data.length;
        var idxs = [0, Math.floor(n / 2), n - 1];
        var seen = {};
        idxs.forEach(function (i) {
          if (seen[i]) return;
          seen[i] = true;
          var at = n === 1 ? 0.5 : i / (n - 1);
          var t = document.createElement('span');
          t.className = 'activity-ribbon__tick';
          t.textContent = data[i].label;
          t.style.left = (at * 100) + '%';
          t.style.transform = 'translateX(-' + (at * 100) + '%)';
          t.style.opacity = '0';
          ticksWrap.appendChild(t);
          ticks.push({ el: t, f: at });
        });
        if (ro) ticks.forEach(function (t) { ro.observe(t.el); });
      }
      selected = data.length - 1;
      progress = data.length > 1 ? 1 : 0.5;
      roll.from = { text: '', index: 0 };
      roll.to = { text: '', index: 0 };
      roll.position = 0; roll.velocity = 0;
      choose(selected, true);
      layoutLabels(progress);
    }

    function destroy() {
      destroyed = true;
      cancelAnimationFrame(animFrame);
      cancelAnimationFrame(rollFrame);
      if (ro) ro.disconnect();
      plot.removeEventListener('pointerdown', onPointerDown);
      plot.removeEventListener('pointermove', onPointerMove);
      plot.removeEventListener('pointerleave', onPointerLeave);
      plot.removeEventListener('lostpointercapture', onLostCapture);
      plot.removeEventListener('keydown', onKeyDown);
      plot.removeEventListener('focus', onFocus);
      plot.removeEventListener('blur', onBlur);
      host.innerHTML = '';
    }

    setData(o.data || []);
    return {
      setData: setData,
      destroy: destroy,
      dispose: destroy, // compatible con el ciclo de vida de stats.js (disposeAll)
      resize: function () { layoutLabels(progress); }
    };
  }

  return { mount: mount };
})();
