## Torneos - Guía paso a paso

### Crear un torneo

1. **Abrir pantalla Torneo** → Rail → botón 🏆 (llave) → "Nuevo Torneo"
2. **Configurar**:
   - **Nombre**: identificador del torneo
   - **Tipo**:
     - **Round Robin** (Todos contra todos) — cada jugador enfrenta a todos; gana quien más puntos sume
     - **Single Elimination** (Llave simple) — eliminatoria directa, byes en R1, seeding por rating
     - **Double Elimination** (Llave doble) — Winners/Losers bracket + Gran Final (con final de desempate si gana LB)
     - **Suizo** — emparejamientos por score/rating, sin eliminación, colores alternados
   - **Máx. jugadores**: 2–32
   - **Ritmo**: Bullet (1+0), Blitz (3+0), Rápida (10+0), Clásica (30+0)
3. **Añadir participantes** (antes de crear):
   - **Sincronizar** → botón 🔄 carga jugadores guardados (perfil + historial)
   - **Checkboxes** + **"Añadir seleccionados"** en lote
   - **"Añadirme a mí"** → auto-agrega tu perfil
   - **Escribir nombre** → crea ID nuevo (aunque exista mismo nombre, IDs únicos)
   - **Drag & drop** a la lista (modo manual)
   - Mínimo 2, máximo según configurado
4. **Crear e Iniciar** → genera llave real (Round Robin: tabla rondas; Eliminación: árbol visual; Suizo: rondas por score)
5. **Transmitir** (opcional): Rail → 📡 → "Configurar transmisión" → "Iniciar transmisión"

### Unirse a torneo (jugador remoto)

1. Anfitrión comparte **código de 6 caracteres** (ej: `A7K9M2`)
2. Rival: **Conexión** → **Unirse** → introduce código → escribe su nombre
3. Anfitrión ve al rival en lista → lo **añade al torneo** (botón + en lista de sincronizados o escribiendo nombre)
4. Anfitrión pulsa **"Crear e Iniciar"** → emparejamientos generados

### Modo espectador (estilo Lichess)

- **Rail** → 📡 (Transmisión) → abre pantalla espectador
- **Vista multi-tablón**: grid de tableros activos (nombres, ELO, relojes, jugada actual)
- **Click en tablero** → vista individual ampliada
- **Botón rotar** (↻) → gira tablero 180°
- **Nombres, ELO, relojes, jugada actual** visibles en cada tablero
- **Rotación 180°** persistente por tablero

### Transmisión continua (no se corta)

- Al crear torneo y pulsar **"Iniciar transmisión"** → emite todo el torneo
- **NO se corta al terminar partida** → detecta siguiente ronda automáticamente
- **Solo se detiene** cuando anfitrión pulsa **"Dejar de transmitir"**
- **En partidas individuales**: detecta revancha → continúa emitiendo
- **Espectadores** ven: nombres, ELO, relojes, jugada actual, historial de jugadas

### Espectador multi-tablón (estilo Lichess)

- **Vista grid**: todos los tableros activos a la vez
- **Click en tablero** → vista individual ampliada
- **Botón rotar (↻)** → gira 180°
- **Nombres, ELO, relojes, jugada actual** visibles en cada tablero
- **Rotación 180°** persistente por tablero

### Unirse a torneo (jugador remoto)

1. Anfitrión comparte **código de 6 caracteres** (ej: `A7K9M2`)
2. Rival: **Conexión** → **Unirse** → introduce código → escribe su nombre
3. Anfitrión ve al rival en lista → lo **añade al torneo** (desde lista de sincronizados o escribiendo nombre)
4. Anfitrión pulsa **"Crear e Iniciar"** → emparejamientos generados

---

## Configuración — Fondo negro puro

En **Ajustes**, el fondo es **negro puro (#000000)** — sin tonalidades azuladas ni celestes. Todos los paneles, modales y tarjetas usan fondo negro puro para inmersión total.

---

## Perfil — Trofeos e insignia B-CHESS

### Trofeos simulados (catálogo editable)

- **16 trofeos** con rareza (Común/Raro/Épico/Legendario), iconos SVG, colores
- **Badge SIMULACIÓN** visible mientras `TROPHY_SIMULATION=true`
- **Catálogo editable** en `js/profile.js` → `TROPHY_CATALOG` (icono, color, rareza, criterio)
- **Apagar simulación**: `TROPHY_SIMULATION=false` + datos reales en `localStorage.bchess-v2-trophies`

### Insignia B-CHESS (jugador legítimo)

- **Criterio**: 100+ partidas totales + 60+ días distintos jugando
- **Visible**: en perfil (junto a ELO) y en barra del jugador durante partida (junto al ELO)
- **En rival**: aparece si su app la reporta (compatible cross-platform)

---

## Capturas de la app

> **Nota**: Las capturas se irán actualizando conforme evolucione la UI. Las actuales muestran la estructura base.

### 1. Inicio — acceso rápido

![Inicio de B-Chess](docs/screenshots/01-inicio.png)

Pantalla de bienvenida con el logo sin fondo ni rotación, acceso directo a **Jugar vs IA** (Stockfish) y **Jugar en línea** (P2P). Abajo, los chips informativos y el estado de conexión con la versión instalada.

### 2. Configurar partida vs IA — modo progresivo

![Configuración vs IA](docs/screenshots/02-setup-ia.png)

Elige color, reloj, dificultad (niveles 1–10) y velocidad de la IA. Arriba, el panel del **modo progresivo**: 6 casillas que se consumen por victoria; al completarlas subes un peldaño y empiezan de nuevo. La racha se muestra en vivo bajo el control de dificultad.

### 3. Perfil — estadísticas, trofeos e insignia B-CHESS

![Perfil del jugador](docs/screenshots/03-perfil.png)

Avatar redondo sin animación, @handle, badge **PROGRESIVO**, ELO B-Chess (Glicko-2) entre paréntesis si calibrado, **insignia B-CHESS** dorada (100+ partidas / 60+ días), **trofeos simulados** en grid con rareza, contador "X de Y ganados", badge **SIMULACIÓN**. Incluye importación, favoritos y gráficas (resumen, flujo, aperturas, progreso, color).

### 4. Ajustes — fondo negro puro

![Ajustes generales](docs/screenshots/04-ajustes.png)

Fondo **negro puro (#000000)**. Vista previa en vivo del tablero (22 temas y 16 sets de piezas), sonido, premove, coordenadas, estilo de reloj, movimientos legales, indicación de jaque, deshacer, autoguardado de PGN y privacidad P2P. Pestaña **Devs** con update, diagnóstico, mantenimiento, seguridad y notas de versión.

### 5. Historial — importar partidas

![Historial de partidas](docs/screenshots/05-historial.png)

Guarda cada partida con PGN, miniaturas, tiempos y anotaciones. Filtros **Todas / vs IA / En línea**. El botón **Importar historial** abre un selector: todas, solo del torneo, marcadas con casillas o solo vs IA. Compatible con B-Chess Desktop, APK/PWA, GM-3000 y GM-2000.

### 6. Torneo — crear, participantes, llave real

![Torneo - Configuración](docs/screenshots/06-torneo-setup.png)
![Torneo - Participantes](docs/screenshots/06b-torneo-participantes.png)
![Torneo - Llave real](docs/screenshots/06c-torneo-llave.png)

Configuración: nombre, tipo (Round Robin / Single Elim / Double Elim / Suizo), máx jugadores, ritmo.  
Participantes: sincronizar desde app, añadir en lote, drag & drop a llave (modo manual), foto en llave.  
Llave real: Round Robin (tabla rondas), Eliminación (árbol visual), Suizo (rondas por score).

### 7. Espectador multi-tablón (estilo Lichess)

![Espectador multi-tablón](docs/screenshots/07-espectador-multiboard.png)

Grid de tableros activos: nombres, ELO, relojes, jugada actual. Click → vista individual. Botón rotar (↻) 180°. Nombres, ELO, relojes, jugada actual por tablero.

### 8. Transmisión continua

![Transmisión continua](docs/screenshots/08-transmision-continua.png)

No se corta al terminar partida. Detecta siguiente ronda automáticamente. Solo para con "Dejar de transmitir". En individual detecta revancha y continúa.

### 9. Espectador multi-tablón (estilo Lichess)

![Espectador multi-tablón](docs/screenshots/09-espectador-multiboard.png)

Grid de tableros activos: nombres, ELO, relojes, jugada actual. Click → vista individual. Botón rotar (↻) 180°. Nombres, ELO, relojes, jugada actual por tablero.

### 10. Transmisión continua

![Transmisión continua](docs/screenshots/10-transmision-continua.png)

No se corta al terminar partida. Detecta siguiente ronda automáticamente. Solo para con "Dejar de transmitir".

### 11. Configuración — fondo negro puro

![Configuración fondo negro](docs/screenshots/11-config-fondo-negro.png)

Fondo **negro puro (#000000)** en todos los paneles, modales y tarjetas.

### 12. Perfil — trofeos e insignia B-CHESS

![Perfil trofeos](docs/screenshots/12-perfil-trofeos.png)

Grid de trofeos con rareza, badge SIMULACIÓN, contador "X de Y". Insignia B-CHESS dorada (100+ partidas / 60+ días) junto a ELO.

---

## Cómo jugar — modos de conexión

| Modo | Web (GitHub Pages) | .exe (Electron) | APK (Android) | Descripción |
|------|--------------------|-----------------|-------------|-------------|
| **P2P (Internet)** | ✅ Funciona | ✅ Funciona | ✅ Funciona | Código de 6 caracteres, WebRTC + Firebase signaling. Compatible PC↔PC y PC↔APK. |
| **LAN (IP local)** | ❌ Deshabilitada | ✅ Funciona | ✅ Funciona | TCP directo puerto 5891. Compatible PC↔PC y PC↔APK. Requiere red local. |
| **Bluetooth** | ❌ No existe | ❌ No existe | ✅ Sí (SPP clásico) | Web Bluetooth API solo soporta BLE (no SPP clásico). |

> El .exe conserva LAN; la versión web (GitHub Pages/PWA) solo ofrece P2P. LAN en la web está **deshabilitada a propósito** (los navegadores no exponen sockets TCP).

---

## Desarrollo

```bash
python -m http.server 8090   # abre http://127.0.0.1:8090/
npm install
npm start                    # abre la app Electron de escritorio
npm run build                # genera dist/B-Chess-Desktop-Setup.exe
npm run release              # build + publica release en GitHub (requiere GH_TOKEN)
```

---

## Licencia

MIT — Hecho por Elal Chico.