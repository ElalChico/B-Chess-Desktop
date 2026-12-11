/**
 * B-Chess Rating Engine — Glicko-2 Implementation
 * Sistema de rating propio estilo Lichess/Chess.com
 * Carpeta: js/rating/
 */

// Glicko-2 standalone implementation (no external dependencies)
/**
 * Glicko-2 Rating System
 * Basado en el paper de Mark Glickman
 * Referencia: http://www.glicko.net/glicko/glicko2.pdf
 */

class Glicko2 {
  constructor(options = {}) {
    // Parámetros del sistema
    this.tau = options.tau || 0.5;        // Volatilidad del sistema (0.3-1.2)
    this.rating = options.rating || 1500; // Rating inicial
    this.rd = options.rd || 350;          // Desviación inicial (incertidumbre)
    this.vol = options.vol || 0.06;       // Volatilidad inicial
    
    // Constantes
    this.q = Math.log(10) / 400;
    this.PI2 = Math.PI * Math.PI;
  }

  // Crear un nuevo jugador
  makePlayer(rating = this.rating, rd = this.rd, vol = this.vol) {
    return new Player(this, rating, rd, vol);
  }

  // Convertir rating Glicko a ELO escala (mu)
  _ratingToMu(rating) {
    return (rating - 1500) / 173.7178;
  }

  // Convertir ELO escala a rating Glicko
  _muToRating(mu) {
    return 173.7178 * mu + 1500;
  }

  // Convertir RD a phi
  _rdToPhi(rd) {
    return rd / 173.7178;
  }

  // Convertir phi a RD
  _phiToRd(phi) {
    return phi * 173.7178;
  }

  // Función g(phi)
  _g(phi) {
    return 1 / Math.sqrt(1 + 3 * phi * phi / this.PI2);
  }

  // Función E(s | mu, mu_j, phi_j)
  _E(mu, mu_j, phi_j) {
    return 1 / (1 + Math.exp(-this._g(phi_j) * (mu - mu_j)));
  }

  // Actualizar ratings después de un período de rating
  updateRatings(matchResults) {
    // matchResults: array de [playerA, playerB, score]
    // score: 1 = A gana, 0.5 = empate, 0 = B gana
    
    for (const [playerA, playerB, score] of matchResults) {
      this._updatePlayer(playerA, playerB, score);
      this._updatePlayer(playerB, playerA, 1 - score);
    }
  }

  _updatePlayer(player, opponent, score) {
    const mu = player.mu;
    const phi = player.phi;
    const mu_j = opponent.mu;
    const phi_j = opponent.phi;
    
    const g_phi_j = this._g(phi_j);
    const E = this._E(mu, mu_j, phi_j);
    
    // Varianza estimada
    const v = 1 / (g_phi_j * g_phi_j * E * (1 - E));
    
    // Mejora estimada
    const delta = v * g_phi_j * (score - E);
    
    // Nueva volatilidad (iteración de Newton-Raphson)
    let vol = player.vol;
    const a = Math.log(vol * vol);
    const tau = this.tau;
    const phi_sq = phi * phi;
    
    function f(x) {
      const e_x = Math.exp(x);
      const denom = phi_sq + v + e_x;
      return e_x * (delta * delta - phi_sq - v - e_x) / (2 * denom * denom) - (x - a) / (tau * tau);
    }
    
    // Newton-Raphson para encontrar nueva volatilidad
    let A = a;
    let B = delta * delta > phi_sq + v ? Math.log(delta * delta - phi_sq - v) : a - tau;
    let fA = f(A);
    let fB = f(B);
    
    for (let i = 0; i < 100 && Math.abs(B - A) > 1e-6; i++) {
      const C = A + (A - B) * fA / (fB - fA);
      const fC = f(C);
      if (fC * fB <= 0) {
        A = B;
        fA = fB;
      } else {
        fA /= 2;
      }
      B = C;
      fB = fC;
    }
    
    vol = Math.exp(A / 2);
    
    // Nueva phi (RD)
    const phi_star = Math.sqrt(phi_sq + vol * vol);
    const phi_new = 1 / Math.sqrt(1 / (phi_star * phi_star) + 1 / v);
    
    // Nuevo mu (rating)
    const mu_new = mu + phi_new * phi_new * g_phi_j * (score - E);
    
    // Actualizar jugador
    player.mu = mu_new;
    player.phi = phi_new;
    player.vol = vol;
  }

  // Período de inactividad: aumenta RD
  applyInactivity(player, periods = 1) {
    for (let i = 0; i < periods; i++) {
      player.phi = Math.sqrt(player.phi * player.phi + player.vol * player.vol);
    }
  }
}

// Clase Player
class Player {
  constructor(glicko, rating, rd, vol) {
    this.glicko = glicko;
    this.mu = glicko._ratingToMu(rating);
    this.phi = glicko._rdToPhi(rd);
    this.vol = vol;
    this.gamesPlayed = 0; // para display rating durante calibración
  }

  incrementGames() {
    this.gamesPlayed++;
  }

  getRating() {
    return Math.round(this.glicko._muToRating(this.mu));
  }

  getRd() {
    return Math.round(this.glicko._phiToRd(this.phi));
  }

  getVol() {
    return this.vol;
  }

  // Rating conservador para mostrar (rating - 2*RD).
  // Durante la calibración (RD > 100 o pocas partidas) usamos rating - RD
  // para evitar la inflación artificial al bajar RD rápidamente.
  getDisplayRating() {
    const rd = this.getRd();
    const rating = this.getRating();
    // En calibración (RD alto o menos de 10 partidas): menos conservador
    if (rd > 100 || this.gamesPlayed < 10) {
      return Math.max(100, rating - rd);
    }
    // Estable: fórmula conservadora estándar (Lichess/Chess.com)
    return Math.max(100, rating - 2 * rd);
  }

  // Expectativa de ganar contra otro jugador
  expectedScore(opponent) {
    return this.glicko._E(this.mu, opponent.mu, opponent.phi);
  }
}

// Exportar
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Glicko2, Player };
} else if (typeof window !== 'undefined') {
  window.Glicko2 = Glicko2;
  window.Glicko2Player = Player;
}