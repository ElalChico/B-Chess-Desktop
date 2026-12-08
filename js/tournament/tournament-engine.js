/**
 * B-Chess Tournament Engine — Algoritmos reales de torneos
 * Basado en algoritmos estándar + adaptaciones para ajedrez (colores, byes, seeding)
 * Independiente de gm-3000 pero inspirado en sus algoritmos de bracket
 */
window.BCHESS_TOURNAMENT_ENGINE = (function () {

  // ============================================================
  // UTILIDADES BASE
  // ============================================================
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function nextPowerOfTwo(n) {
    var p = 1;
    while (p < n) p <<= 1;
    return p;
  }
  function log2(n) { return Math.log2(n); }

  // ============================================================
  // 1. ROUND ROBIN (Todos contra todos)
  // Algoritmo del círculo (circle method) — estándar en ajedrez
  // ============================================================
  function generateRoundRobin(participants, options) {
    options = options || {};
    var double = options.double || false; // doble vuelta
    var n = participants.length;
    if (n < 2) return { rounds: [], error: 'Mínimo 2 jugadores' };

    // Si es impar, agregamos BYE
    var hasBye = (n % 2 !== 0);
    var players = participants.map(function (p, i) { return { id: i, player: p, bye: false }; });
    if (hasBye) players.push({ id: n, player: { name: 'BYE', rating: 0, color: 'w' }, bye: true });

    var total = players.length;
    var rounds = total - 1;
    var half = total / 2;
    var allRounds = [];

    // Circle method: fijamos el último, rotamos el resto
    var circle = players.slice();
    for (var r = 0; r < rounds; r++) {
      var roundMatches = [];
      for (var i = 0; i < half; i++) {
        var p1 = circle[i];
        var p2 = circle[total - 1 - i];
        if (!p1.bye && !p2.bye) {
          roundMatches.push({
            p1: { id: p1.id, name: p1.player.name, rating: p1.player.rating || 0, color: 'w' },
            p2: { id: p2.id, name: p2.player.name, rating: p2.player.rating || 0, color: 'b' }
          });
        }
      }
      allRounds.push({ round: r + 1, matches: roundMatches });
      // Rotar: fijar el último, mover el resto
      var last = circle.pop();
      circle.splice(1, 0, last);
    }
    if (double) {
      // Segunda vuelta: invertir colores
      var secondHalf = allRounds.map(function (r) {
        return {
          round: r.round + rounds,
          matches: r.matches.map(function (m) { return { p1: m.p2, p2: m.p1 }; })
        };
      });
      allRounds = allRounds.concat(secondHalf);
    }
    return { rounds: allRounds, totalRounds: allRounds.length, totalMatches: allRounds.reduce(function (a, r) { return a + r.matches.length; }, 0) };
  }

  // ============================================================
  // 2. SINGLE ELIMINATION (Llave simple)
  // Potencia de 2 más cercana, byes en primera ronda, seeding
  // ============================================================
  function generateSingleElimination(participants, options) {
    options = options || {};
    var seeded = options.seeded !== false; // por rating por defecto
    var n = participants.length;
    if (n < 2) return { bracket: [], error: 'Mínimo 2 jugadores' };

    // Ordenar por rating (seeding) si corresponde
    var players = participants.map(function (p, i) { return { id: i, name: p.name, rating: p.rating || 0, color: p.color || 'w', originalIndex: i }; });
    if (seeded) players.sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });

    var size = nextPowerOfTwo(n);
    var byes = size - n;

    // Construir primera ronda con byes
    var round = [];
    var idx = 0;
    for (var i = 0; i < size / 2; i++) {
      var p1 = (idx < n && idx < byes) ? { name: 'BYE', bye: true } : players[idx++];
      var p2 = (idx < n) ? players[idx++] : { name: 'BYE', bye: true };
      round.push({ p1: p1, p2: p2, winner: null });
    }
    var bracket = [round];

    // Generar rondas siguientes
    var currentSize = size / 2;
    while (currentSize > 1) {
      var nextRound = [];
      for (var i = 0; i < currentSize / 2; i++) {
        nextRound.push({ p1: { name: 'TBD', from: { round: bracket.length - 1, match: i * 2 } }, p2: { name: 'TBD', from: { round: bracket.length - 1, match: i * 2 + 1 } }, winner: null });
      }
      bracket.push(nextRound);
      currentSize /= 2;
    }
    return { bracket: bracket, size: size, byes: byes, totalRounds: bracket.length };
  }

  // ============================================================
  // 3. DOUBLE ELIMINATION (Llave doble)
  // Winners bracket + Losers bracket, gran final
  // ============================================================
  function generateDoubleElimination(participants, options) {
    var se = generateSingleElimination(participants, options);
    var size = se.size;
    var totalPlayers = participants.length;

    // Winners bracket = single elim normal
    var wb = se.bracket;
    var wbRounds = wb.length;

    // Losers bracket: los perdedores de WB caen a LB
    // LB empieza en ronda 1 con los perdedores de la primera ronda de WB
    var lbRounds = [];
    var lbSize = size / 2;
    var lb = [];
    for (var i = 0; i < lbSize; i++) {
      lb.push({ p1: { name: 'L-WB1-M' + (i*2) }, p2: { name: 'L-WB1-M' + (i*2+1) }, winner: null });
    }
    lbRounds.push(lb);

    // Rondas LB: alternan entre "nuevos caídos" y "ganadores LB"
    var wbRound = 1;
    while (lbRounds[lbRounds.length - 1].length > 1) {
      var prev = lbRounds[lbRounds.length - 1];
      var next = [];
      if (lbRounds.length % 2 === 1) {
        // Ronda con nuevos caídos de WB
        for (var i = 0; i < prev.length / 2; i++) {
          next.push({
            p1: { from: { bracket: 'lb', round: lbRounds.length - 1, match: i * 2 } },
            p2: { from: { bracket: 'wb', round: wbRound, match: i * 2 } },
            winner: null
          });
          next.push({
            p1: { from: { bracket: 'lb', round: lbRounds.length - 1, match: i * 2 + 1 } },
            p2: { from: { bracket: 'wb', round: wbRound, match: i * 2 + 1 } },
            winner: null
          });
        }
        wbRound++;
      } else {
        // Ronda interna de LB
        for (var j = 0; j < prev.length / 2; j++) {
          next.push({
            p1: { from: { bracket: 'lb', round: lbRounds.length - 1, match: j * 2 } },
            p2: { from: { bracket: 'lb', round: lbRounds.length - 1, match: j * 2 + 1 } },
            winner: null
          });
        }
      }
      lbRounds.push(next);
    }

    // Gran final: ganador WB vs ganador LB (si gana LB, hay final de desempate)
    var gf = [{
      p1: { from: { bracket: 'wb', round: wb.length - 1, match: 0 } },
      p2: { from: { bracket: 'lb', round: lbRounds.length - 1, match: 0 } },
      winner: null
    }];

    return {
      winnersBracket: wb,
      losersBracket: lbRounds,
      grandFinal: gf,
      totalRounds: wb.length + lbRounds.length + 1
    };
  }

  // ============================================================
  // 4. SWISS SYSTEM (Suizo) — para torneos grandes
  // ============================================================
  function generateSwiss(participants, numRounds, options) {
    options = options || {};
    var players = participants.map(function (p, i) { return {
      id: i, name: p.name, rating: p.rating || 0, score: 0,
      opponents: [], colorHistory: [], color: 'w'
    }; });
    players.sort(function (a, b) { return b.rating - a.rating; });

    var rounds = [];
    for (var r = 0; r < numRounds; r++) {
      // Ordenar por score desc, rating desc
      players.sort(function (a, b) {
        if (b.score !== a.score) return b.score - a.score;
        return b.rating - a.rating;
      });
      var paired = new Array(players.length).fill(false);
      var roundMatches = [];
      for (var i = 0; i < players.length; i++) {
        if (paired[i]) continue;
        var p1 = players[i];
        // Buscar rival: mejor score posible, sin repetir rival, alternar color
        var bestJ = -1;
        for (var j = i + 1; j < players.length; j++) {
          if (paired[j]) continue;
          if (p1.opponents.indexOf(j) !== -1) continue;
          var p2 = players[j];
          // Preferir color opuesto
          if (p1.colorHistory.length && p2.colorHistory.length &&
              p1.colorHistory[p1.colorHistory.length - 1] === p2.colorHistory[p2.colorHistory.length - 1]) {
            // mismo color último juego, buscar otro si posible
            var alt = -1;
            for (var k = j + 1; k < players.length; k++) {
              if (!paired[k] && p1.opponents.indexOf(k) === -1) {
                var pk = players[k];
                if (pk.colorHistory.length && pk.colorHistory[pk.colorHistory.length - 1] !== p1.colorHistory[p1.colorHistory.length - 1]) { alt = k; break; }
              }
            }
            if (alt !== -1) { bestJ = alt; break; }
          }
          bestJ = j;
          break;
        }
        if (bestJ === -1) { // fallback: cualquiera disponible
          for (var k = i + 1; k < players.length; k++) if (!paired[k] && p1.opponents.indexOf(k) === -1) { bestJ = k; break; }
        }
        if (bestJ === -1) continue; // bye forzado
        var p2 = players[bestJ];
        paired[i] = paired[bestJ] = true;
        // Asignar color: alternar
        var c1 = p1.colorHistory.length ? (p1.colorHistory[p1.colorHistory.length - 1] === 'w' ? 'b' : 'w') : 'w';
        var c2 = c1 === 'w' ? 'b' : 'w';
        roundMatches.push({
          p1: { id: p1.id, name: p1.name, rating: p1.rating, score: p1.score, color: c1 },
          p2: { id: p2.id, name: p2.name, rating: p2.rating, score: p2.score, color: c2 }
        });
        p1.opponents.push(bestJ); p2.opponents.push(i);
        p1.colorHistory.push(c1); p2.colorHistory.push(c2);
      }
      // Bye si impar
      for (var i = 0; i < players.length; i++) if (!paired[i]) {
        var p = players[i];
        roundMatches.push({ p1: { id: p.id, name: p.name, rating: p.rating, score: p.score, color: 'w' }, p2: { bye: true } });
        p.score += 1; // punto por bye
      }
      rounds.push({ round: rounds.length + 1, matches: roundMatches });
      // Actualizar scores tras ronda (se hace al reportar resultados)
    }
    return { rounds: rounds, players: players };
  }

  // ============================================================
  // UTILIDAD: renderizado de bracket en HTML (para vista previa)
  // ============================================================
  function renderBracketPreview(bracketData, type) {
    if (type === 'single') return renderSingleBracket(bracketData);
    if (type === 'double') return renderDoubleBracket(bracketData);
    if (type === 'round_robin') return renderRoundRobin(bracketData);
    if (type === 'swiss') return renderSwiss(bracketData);
    return '<p class="muted">Vista previa no disponible para este formato.</p>';
  }

  function renderSingleBracket(bracket) {
    var html = '<div class="tpv-bracket-single">';
    bracket.forEach(function (round, r) {
      html += '<div class="tpv-round"><span class="tpv-round-label">R' + (r + 1) + '</span>';
      round.forEach(function (m, i) {
        var p1 = m.p1 && m.p1.name ? escapeHtml(m.p1.name) : (m.p1 && m.p1.bye ? '<em>BYE</em>' : 'TBD');
        var p2 = m.p2 && m.p2.name ? escapeHtml(m.p2.name) : (m.p2 && m.p2.bye ? '<em>BYE</em>' : 'TBD');
        html += '<div class="tpv-match"><span class="tpv-player">' + p1 + '</span><span class="tpv-vs">vs</span><span class="tpv-player">' + p2 + '</span></div>';
      });
      html += '</div>';
    });
    html += '</div>';
    return html;
  }

  function renderDoubleBracket(data) {
    var html = '<div class="tpv-bracket-double">';
    // Winners
    html += '<div class="tpv-bracket-col"><h4>Winners Bracket</h4>' + renderSingleBracket(data.winnersBracket) + '</div>';
    // Losers
    html += '<div class="tpv-bracket-col"><h4>Losers Bracket</h4>';
    data.losersBracket.forEach(function (round, r) {
      html += '<div class="tpv-round"><span class="tpv-round-label">L' + (r + 1) + '</span>';
      round.forEach(function (m) {
        var p1 = m.p1 ? (m.p1.name || 'TBD') : 'TBD';
        var p2 = m.p2 ? (m.p2.name || 'TBD') : 'TBD';
        html += '<div class="tpv-match"><span class="tpv-player">' + escapeHtml(p1) + '</span><span class="tpv-vs">vs</span><span class="tpv-player">' + escapeHtml(p2) + '</span></div>';
      });
      html += '</div>';
    });
    html += '</div>';
    // Grand Final
    html += '<div class="tpv-grand-final"><h4>Gran Final</h4>';
    data.grandFinal.forEach(function (m) {
      var p1 = m.p1 ? escapeHtml(m.p1.name || 'Ganador WB') : 'Ganador WB';
      var p2 = m.p2 ? escapeHtml(m.p2.name || 'Ganador LB') : 'Ganador LB';
      html += '<div class="tpv-match gf"><span class="tpv-player">' + p1 + '</span><span class="tpv-vs">vs</span><span class="tpv-player">' + p2 + '</span></div>';
    });
    html += '</div></div>';
    return html;
  }

  function renderRoundRobin(data) {
    var html = '<div class="tpv-round-robin">';
    data.rounds.forEach(function (r) {
      html += '<div class="tpv-rr-round"><h4>Ronda ' + r.round + '</h4>';
      r.matches.forEach(function (m) {
        html += '<div class="tpv-match"><span class="tpv-player">' + escapeHtml(m.p1.name) + '</span><span class="tpv-vs">vs</span><span class="tpv-player">' + escapeHtml(m.p2.name) + '</span></div>';
      });
      html += '</div>';
    });
    html += '</div>';
    return html;
  }

  function renderSwiss(data) {
    var html = '<div class="tpv-swiss">';
    data.rounds.forEach(function (r) {
      html += '<div class="tpv-rr-round"><h4>Ronda ' + r.round + '</h4>';
      r.matches.forEach(function (m) {
        html += '<div class="tpv-match"><span class="tpv-player">' + escapeHtml(m.p1.name) + ' (' + (m.p1.score || 0) + ')</span><span class="tpv-vs">vs</span><span class="tpv-player">' + escapeHtml(m.p2.name) + ' (' + (m.p2.score || 0) + ')</span></div>';
      });
      html += '</div>';
    });
    html += '</div>';
    return html;
  }

  function escapeHtml(t) {
    if (!t) return '';
    return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ============================================================
  // API PÚBLICA
  // ============================================================
  return {
    roundRobin: generateRoundRobin,
    singleElimination: generateSingleElimination,
    doubleElimination: generateDoubleElimination,
    swiss: generateSwiss,
    renderPreview: renderBracketPreview,
    escapeHtml: escapeHtml
  };
})();