/*
 * B-Chess V2 · Piezas y temas del tablero
 * 13 sets SVG de Lichess + 3 sets PNG propios.
 * Los SVG se generaron desde los VectorDrawable de Android con tools/convert_vector_drawables.py
 */
window.BCHESS_PIECES = {
  sets: [
    { id: 'cburnett', es: 'Clásico', en: 'Classic', kind: 'svg' },
    { id: 'alpha', es: 'Alpha', en: 'Alpha', kind: 'svg' },
    { id: 'anarcandy', es: 'Anarcandy', en: 'Anarcandy', kind: 'svg' },
    { id: 'anarcandywhite', es: 'Anarcandy Blanco', en: 'Anarcandy White', kind: 'svg' },
    { id: 'companion', es: 'Cómplice', en: 'Companion', kind: 'svg' },
    { id: 'horsey', es: 'Horsey', en: 'Horsey', kind: 'svg' },
    { id: 'leipzig', es: 'Leipzig', en: 'Leipzig', kind: 'svg' },
    { id: 'merida', es: 'Merida', en: 'Merida', kind: 'svg' },
    { id: 'pixel', es: 'Pixel', en: 'Pixel', kind: 'svg' },
    { id: 'riohacha', es: 'Riohacha', en: 'Riohacha', kind: 'svg' },
    { id: 'staunty', es: 'Staunty', en: 'Staunty', kind: 'svg' },
    { id: 'tatiana', es: 'Tatiana', en: 'Tatiana', kind: 'svg' },
    { id: 'icpieces', es: 'Icpieces', en: 'Icpieces', kind: 'svg' },
    { id: 'set1', es: 'Gatos 1', en: 'Cats 1', kind: 'png' },
    { id: 'set2', es: 'Gatos 2', en: 'Cats 2', kind: 'png' },
    { id: 'set3', es: 'Gatos 3', en: 'Cats 3', kind: 'png' }
  ],

  // Temas del tablero: solo pares de colores + textura CSS opcional (ligeros, sin imagenes).
  // Inspirados en paletas clasicas de ajedrez de dominio publico.
  themes: [
    { id: 'lichess', es: 'Lichess', light: '#f0d9b5', dark: '#b58863' },
    { id: 'wood', es: 'Madera', light: '#ead7b7', dark: '#8b5a2b' },
    { id: 'blue', es: 'Azul', light: '#dee3e6', dark: '#8ca2ad' },
    { id: 'green', es: 'Verde', light: '#ffffdd', dark: '#86a666' },
    { id: 'red', es: 'Rojo', light: '#f2d7d5', dark: '#b03a2e' },
    { id: 'dark', es: 'Oscuro', light: '#9a9a9a', dark: '#4a4a4a' },
    { id: 'paper', es: 'Papel', light: '#f5efdc', dark: '#c9bfa5', texture: 'paper' },
    { id: 'parchment', es: 'Pergamino', light: '#f0e6c8', dark: '#c2a878', texture: 'paper' },
    { id: 'ink', es: 'Tinta', light: '#e8e4da', dark: '#6b6455', texture: 'paper' },
    { id: 'marble', es: 'Mármol', light: '#e8e8e8', dark: '#7a7a7a' },
    { id: 'tournament', es: 'Torneo', light: '#e8f0e0', dark: '#7a9a6a' },
    { id: 'coffee', es: 'Café', light: '#e6d3b3', dark: '#7b5540' },
    { id: 'slate', es: 'Pizarra', light: '#d8dee3', dark: '#5d6d7e' },
    { id: 'coral', es: 'Coral', light: '#f7d9c4', dark: '#c97b5a' },
    { id: 'mint', es: 'Menta', light: '#e0f2e9', dark: '#8fbfa8' },
    { id: 'royal', es: 'Real', light: '#e6e0f0', dark: '#8a79a8' },
    { id: 'sand', es: 'Arena', light: '#f2e6c9', dark: '#c9a86a' },
    { id: 'sky', es: 'Cielo', light: '#e3eef7', dark: '#90aecd' },
    // GM-3000: paletas de torneo de alta gama (la principal es la predeterminada del paquete)
    { id: 'gm3000', es: 'GM-3000', light: '#eeeed2', dark: '#769656' },
    { id: 'gm3000-azul', es: 'GM-3000 Azul', light: '#e8eef2', dark: '#7e9bb5' },
    { id: 'gm3000-madera', es: 'GM-3000 Madera', light: '#f0d9b5', dark: '#a9744f' },
    { id: 'gm3000-noche', es: 'GM-3000 Noche', light: '#cfd1c9', dark: '#565b52' }
  ],

  pieceUrl(setId, color, type) {
    const set = this.sets.find(s => s.id === setId) || this.sets[0];
    const code = color + type; // w/b + kqrbnp
    if (set.kind === 'svg') return 'assets/pieces/lichess/' + set.id + '/' + code + '.svg';
    return 'assets/pieces/nuestras/' + set.id + '/' + code + '.png';
  },

  setLabel(id, isEn) {
    const s = this.sets.find(x => x.id === id);
    return s ? (isEn ? s.en : s.es) : id;
  },

  themeLabel(id, isEn) {
    const t = this.themes.find(x => x.id === id);
    return t ? t.es : id;
  }
};
