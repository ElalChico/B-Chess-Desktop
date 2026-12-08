# Plan de Trabajo - B-Chess Desktop v2.3.2+

## FASE 1: README - Documentación Completa

### 1.1 Actualizar README con Feature Box
- [ ] Agregar cuadro de características principales al inicio
- [ ] Mantener solo novedades principales en README
- [ ] Mover detalles a Release Notes

### 1.2 Documentación de Torneos - Paso a Paso
- [ ] Cómo crear un torneo (paso a paso)
- [ ] Modo local vs online (>8 jugadores)
- [ ] Espectadores y transmisión en vivo
- [ ] Transmisión que continúa hasta que el anfitrión la detiene
- [ ] Modo espectador multi-tablero / individual
- [ ] Rotación de tableros en modo espectador
- [ ] Cómo agregar jugadores (sincronizar desde historial)
- [ ] Llenar torneo - no más entradas cuando está lleno
- [ ] Modo manual vs automático
- [ ] Transmisión que NO se corta al terminar partida

### 1.3 Actualizar Capturas de Pantalla
- [ ] Agregar capturas de: Torneo, Torneo Setup, Participantes, Llave, Espectador
- [ ] Actualizar capturas existentes si cambiaron UI

### 1.4 Feature Box en README
- [ ] Cuadro visual con características principales al inicio

---

## FASE 2: Código - Torneos y Espectadores

### 2.1 Motor de Torneos Real (tournament-engine.js)
- [ ] Round Robin (circle method)
- [ ] Single Elimination (potencia de 2, byes, seeding por rating)
- [ ] Double Elimination (Winners/Losers bracket + Gran Final)
- [ ] Sistema Suizo (score+rating+colores, sin repetir rivales)
- [ ] `renderPreview()` para vista previa real en tiempo real

### 2.2 Panel de Participantes Rediseñado
- [ ] Botón "🔄 Sincronizar jugadores" → carga jugadores guardados
- [ ] Checkboxes + "Añadir seleccionados" en lote
- [ ] Toggle "Modo manual" → arrastrar a llave
- [ ] Drag & drop nativo: lista → huecos de llave
- [ ] Foto de perfil se sincroniza en llave
- [ ] Sugerencias (datalist) + "Añadirme a mí"

### 2.3 Vista Previa de Llave Real
- [ ] Usa motor real con jugadores demo según maxPlayers
- [ ] Diagramas reales: Round Robin, Single/Double Elim, Suizo

### 2.2 Espectador Multi-Tablero (Tipo Lichess)
- [ ] Vista multi-tablero para torneos
- [ ] Vista individual al seleccionar tablero
- [ ] Rotación de tablero en espectador
- [ ] Nombres, relojes, jugadas en cada tablero

### 2.4 Transmisión Continua
- [ ] Transmisión NO se corta al terminar partida
- [ ] Continúa hasta que anfitrión apriete "Dejar de transmitir"
- [ ] Detecta rondas automáticamente
- [ ] En individual: vuelve a jugar si se aprieta "Revancha"

---

## FASE 3: Perfil - Trofeos e Insignias

### 3.1 Trofeos reales (Catálogo Editable)
- [x] 16 trofeos con iconos SVG, colores por rareza
- [x] Simulación desactivada; criterios reales sobre estadísticas/partidas
- [x] Catálogo editable en `js/profile.js` (`TROPHY_CATALOG`)
- [x] Trofeos reales en `localStorage.bchess-v2-trophies`

### 3.2 Insignia B-CHESS (Miembro activo)
- [x] 100+ partidas en 60+ días = insignia B-CHESS dorada
- [x] Condición real `isBchessMember()`; oculta hasta cumplir; `Miembro activo`
- [x] Visible en perfil y en barra del jugador (ELO + insignia)
- [x] En rival aparece si su app la reporta

### 3.3 Perfil - Layout
- [ ] Trofeos en grid al final del perfil
- [ ] Insignia B-CHESS junto al ELO
- [ ] Contador "X de Y ganados"

---

## FASE 4: Configuración - Fondo Oscuro

### 4.1 Fondo Negro Puro en Settings
- [ ] `#000000` o `#050505` en lugar de azulado/celeste
- [ ] Consistente en todos los paneles

---

## FASE 5: Optimización de Rendimiento

### 5.1 Auditoría de Rendimiento
- [ ] Eliminar listeners duplicados
- [ ] Debounce en inputs/search
- [ ] Lazy loading de módulos pesados (engine, tournament)
- [ ] Memoización de renders costosos
- [ ] Web Workers para cálculos pesados (Glicko, engine)
- [ ] Limpieza de event listeners al cambiar pantalla

### 5.2 Auditoría de Memoria
- [ ] Leaks en event listeners
- [ ] Limpieza de intervals/timeouts al cambiar pantalla
- [ ] WeakRef/WeakMap para caches

---

## FASE 6: Transmisión Continua en Torneos

### 6.1 Transmisión que NO se corta
- [ ] Detecta fin de partida → espera siguiente ronda
- [ ] Solo se detiene con botón "Dejar de transmitir"
- [ ] En individual: detecta "Revancha" → continua transmisión

### 6.2 Espectador Multi-Tablero
- [ ] Grid de tableros activos
- [ ] Click en tablero → vista individual
- [ ] Rotación de tablero (botón girar)
- [ ] Nombres, ELO, relojes, jugadas por tablero

### 6.3 Rotación de Tablero en Espectador
- [ ] Botón girar 180°
- [ ] Persiste preferencia por tablero

---

## FASE 7: Verificación y Release

### 7.1 Verificación Completa
- [ ] Build exitoso
- [ ] Encoding UTF-8 verificado
- [ ] Tests manuales: torneo, espectador, transmisión, perfil
- [ ] Verificar que no hay roturas previas

### 7.2 Release v2.3.2+
- [ ] Build + upload assets
- [ ] Release notes detalladas
- [ ] README actualizado
- [ ] GitHub Pages actualizado

---

## PRIORIDADES INMEDIATAS (Orden de ejecución)

1. **README** - Feature box + documentación torneos + capturas
2. **Tournament Engine** - Motor real + vista previa real
3. **Participantes** - Sync + drag&drop + modo manual
3. **Espectador Multi-Tablero** - Vista Lichess-style
4. **Transmisión Continua** - No se corta
4. **Perfil** - Trofeos + Insignia B-CHESS
4. **Config** - Fondo negro puro
5. **Optimización** - Auditoría rendimiento
6. **Release** - Build + Release Notes + README final