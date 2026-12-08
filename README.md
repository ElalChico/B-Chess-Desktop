# B-Chess Desktop

<img src="assets/img/logo.png" alt="Logo de B-Chess" width="120" />

> **Proyecto de código abierto (open source)** — bajo licencia MIT. Puedes ver el código, compilarlo tú mismo, reportar errores y aportar mejoras en este repositorio. Sin cuentas, sin rastreo y sin sorpresas: tus datos quedan en tu equipo.

```text
$ b-chess --info
app......... B-Chess Desktop v2.3.2
autor....... Elal Chico (s4møth)
licencia.... MIT · código abierto
plataforma.. Windows (.exe) · Web/PWA
motor....... Stockfish local + Lichess Cloud
red......... P2P (Internet) · LAN solo .exe
datos....... 100% locales en tu equipo
```

> **Proyecto de código abierto (open source)** — bajo licencia MIT. Puedes ver el código, compilarlo tú mismo, reportar errores y aportar mejoras en este repositorio. Sin cuentas, sin rastreo y sin sorpresas: tus datos quedan en tu equipo.

```text
$ b-chess --info
app......... B-Chess Desktop v2.3.2
autor....... Elal Chico (s4møth)
licencia.... MIT · código abierto
plataforma.. Windows (.exe) · Web/PWA
motor....... Stockfish local + Lichess Cloud
red......... P2P (Internet) · LAN solo .exe
datos....... 100% locales en tu equipo
```

## 🎯 Características Principales

| Área | Funcionalidad |
|------|---------------|
| ♟️ **Juego** | vs IA (Stockfish local 400–3190 Elo), Lichess Cloud (≈3000+), selector local/cloud/auto, dificultad 1–10, modo progresivo, full premove ilimitado, captura al paso |
| 🌐 **Multijugador** | P2P por Internet (código 6 chars, WebRTC), LAN TCP (solo .exe), compatible PC↔PC y PC↔APK |
| 🏆 **Torneos** | Round Robin, Single/Double Elimination, Suizo — llaves reales, seeding por rating, byes, drag & drop manual, sincronización de jugadores |
| 📡 **Transmisión** | Protocolo B3, relay incluido (puerto 5892), espectador multi-tablero (estilo Lichess), rotación de tablero, transmisión continua hasta que el anfitrión la detiene |
| 📊 **Análisis** | Stockfish local + Lichess Cloud, aperturas reales (masters DB), tablebase ≤7 piezas, panel al terminar + menú en modal final |
| 👤 **Perfil** | ELO Glicko-2 real, historial con vistas/importación, favoritos con nota, gráficas (resumen, flujo, aperturas, progreso, color), **trofeos simulados**, **insignia B-CHESS** (100+ partidas / 60+ días) |
| 🎨 **Interfaz** | 22 temas tablero, 16 sets piezas, 4 estilos reloj, sonidos GM/Clásico, optimización CPU modestas (Atom), temas oscuros puros (#000) |
| 🔒 **Privacidad** | 100% local, sin cuentas, sin telemetría, control total de qué compartes en P2P |
| 🔄 **Actualizaciones** | Auto-actualización via GitHub Releases (blockmap), conserva historial/ajustes |

---

> **B-Chess**: el mismo motor y las mismas piezas en dos versiones: **APK para Android** (con Bluetooth) y **Desktop para Windows** (esta aplicación). Son la misma app, adaptada a cada plataforma.

> El repositorio del APK (versión móvil con Bluetooth) es [ElalChico/B-Chess](https://github.com/ElalChico/B-Chess).  
> Este repositorio es SOLO la versión PC/Windows.

## Descarga

### Descarga directa (siempre la última versión — v2.3.2)

<a href="https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe"><img src="https://img.shields.io/badge/DESCARGAR%20AHORA-B--Chess--Desktop--Setup.exe-2ea043?style=for-the-badge&logo=windows&logoColor=white&labelColor=106e2a" alt="Descargar ahora" /></a>

[![Última versión](https://img.shields.io/github/v/release/ElalChico/B-Chess-Desktop?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)
[![Descargas reales: 45+](https://img.shields.io/badge/Descargas-45%2B-2ea043?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-blue.svg?style=flat-square)](LICENSE)

### Cuadro de versiones

| Versión | Plataforma | Bluetooth | LAN | P2P | Descarga |
|---------|------------|-----------|-----|-----|----------|
| **B-Chess Desktop** | Windows (.exe) | ❌ No | ✅ Sí | ✅ Sí | [Setup.exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) |
| **B-Chess Web** | Navegador (PWA) | ❌ No | ❌ No | ✅ Sí | [elalchico.github.io/B-Chess-Desktop/](https://elalchico.github.io/B-Chess-Desktop/) |
| **B-Chess APK** | Android (.apk) | ✅ Sí | ✅ Sí | ✅ Sí | [Repo del APK](https://github.com/ElalChico/B-Chess) |

> **La versión web es la versión Desktop adaptada para el navegador** — no es la APK. No tiene acceso a sockets TCP (LAN deshabilitada) ni a Bluetooth (SPP clásico). Para esas funciones usa el .exe de Windows o el APK de Android.

## Novedades en v2.3.2

- **Torneos completos**: Round Robin, Single/Double Elimination, Suizo — motor real con llaves reales, byes, seeding por rating
- **Espectador multi-tablón** (estilo Lichess): vista multi-tablón, click para vista individual, rotación de tablero, nombres/ELO/relojes por tablero
- **Transmisión continua**: no se corta al terminar partida; solo se detiene cuando el anfitrión aprieta "Dejar de transmitir"; en individual detecta revancha y continua
- **Espectador multi-tablón**: vista grid estilo Lichess, click para vista individual, rotación 180°, nombres/ELO/relojes por tablero
- **Participantes con sync + drag&drop**: botón "Sincronizar" carga jugadores guardados, checkboxes + "Añadir seleccionados", modo manual con drag&drop a llave, foto en llave
- **Transmisión continua**: no se corta al terminar partida; solo para con "Dejar de transmitir"; en individual detecta revancha
- **Trofeos simulados** (catálogo editable): 16 trofeos con rareza, badge SIMULACIÓN, catálogo editable en `TROPHY_CATALOG`
- **Insignia B-CHESS** (jugador legítimo): 100+ partidas en 60+ días = insignia dorada en perfil y barra del jugador
- **Perfil**: trofeos en grid, insignia B-CHESS junto a ELO, ELO entre paréntesis solo si calibrado
- **Configuración**: fondo negro puro (#000000) en lugar de azulado
- **Stockfish labels limpias**: `Maestro ≈2600`, `Gran Maestro ≈2900`, `Ultra ≈3190`
- **Setup sin scroll**: tarjetas compactas, chips reloj reducidos, botones sticky compactos
- **Modal fin partida**: 3 columnas (responsive), botones compactos, modal más ancho (720px)
- **Playlist YouTube**: barra de progreso + tiempo, portada dinámica, barra oculta en modo barras/radio
- **Radio**: sonda en vivo, solo emisoras activas, botón refrescar, auto-elimina si muere
- **Minirreproductor**: barra superior compacta, arrastre robusto, posición recordada, botón reset
- **Chat flotante** (fullscreen+fullboard): arrastrable, aparece solo con mensaje nuevo
- **Botón análisis** en panel partida (icono gráfica)
- **Insignia B-CHESS** (100+ partidas / 60+ días): dorada en perfil y barra del jugador
- **Trofeos simulados** (catálogo editable): 16 trofeos, rareza, badge SIMULACIÓN
- **Insignia B-CHESS** en perfil y barra del jugador (100+ partidas / 60+ días)
- **Config**: fondo negro puro (#000000) en lugar de azulado
- **Labels Stockfish**: `Maestro ≈2600`, `Gran Maestro ≈2900`, `Ultra ≈3190`
- **Setup sin scroll**: tarjetas compactas, chips reloj reducidos, botones sticky compactos
- **Radio**: sonda en vivo, solo emisoras activas, refrescar, auto-elimina si muere
- **Playlist YouTube**: barra progreso + tiempo, portada dinámica, barra oculta en modo barras/radio
- **Minirreproductor**: barra superior compacta, arrastre robusto, posición recordada, botón reset
- **Chat flotante** (fullscreen+fullboard): arrastrable, aparece solo con mensaje nuevo
- **Botón análisis** en panel partida (icono gráfica)
- **Trofeos simulados** (catálogo editable): 16 trofeos, rareza, badge SIMULACIÓN
- **Insignia B-CHESS** en perfil y barra del jugador (100+ partidas / 60+ días)
- **Config**: fondo negro puro (#000000) en lugar de azulado
- **Labels Stockfish**: `Maestro ≈2600`, `Gran Maestro ≈2900`, `Ultra ≈3190`
- **Setup sin scroll**: tarjetas compactas, chips reloj reducidos, botones sticky compactos

---

## 🏆 Torneos - Guía Paso a Paso

### Crear un Torneo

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

### Unirse a Torneo (Jugador Remoto)
1. Anfitrión comparte **código de 6 caracteres** (ej: `A7K9M2`)
2. Rival: **Conexión** → **Unirse** → introduce código → escribe su nombre
3. Anfitrión ve al rival en lista → lo **añade al torneo** (botón + en lista de sincronizados o escribiendo nombre)
4. Anfitrión pulsa **"Crear e Iniciar"** → emparejamientos generados

### Modo Espectador (Estilo Lichess)
- **Rail** → 📡 (Transmisión) → abre pantalla espectador
- **Vista multi-tablón**: grid de tableros activos (nombres, ELO, relojes, jugada actual)
- **Click en tablero** → vista individual ampliada
- **Botón rotar** (↻) → gira tablero 180°
- **Nombres, ELO, relojes, jugada actual** visibles en cada tablero
- **Rotación 180°** persistente por tablero

### Transmisión Continua (No se corta)
- Al crear torneo y pulsar **"Iniciar transmisión"** → emite todo el torneo
- **NO se corta al terminar partida** → detecta siguiente ronda automáticamente
- **Solo se detiene** cuando anfitrión pulsa **"Dejar de transmitir"**
- **En partidas individuales**: detecta revancha → continua emitiendo
- **Espectadores** ven: nombres, ELO, relojes, jugada actual, historial de jugadas

### Espectador Multi-Tablón (Estilo Lichess)
- **Vista grid**: todos los tableros activos a la vez
- **Click en tablero** → vista individual ampliada
- **Botón rotar (↻)** → gira 180°
- **Info por tablero**: nombres, ELO, relojes, jugada actual, historial
- **Rotación 180°** persistente por tablero

### Unirse a Torneo (Jugador Remoto)
1. Anfitrión comparte **código de 6 caracteres** (ej: `A7K9M2`)
2. Rival: **Conexión** → **Unirse** → introduce código → escribe su nombre
3. Anfitrión ve al rival en lista → lo **añade al torneo** (desde lista de sincronizados o escribiendo nombre)
4. Anfitrión pulsa **"Crear e Iniciar"** → emparejamientos generados

---

## ⚙️ Configuración - Fondo Negro Puro

En **Ajustes**, el fondo es **negro puro (#000000)** — sin tonalidades azuladas ni celestes. Todos los paneles, modales y tarjetas usan fondo negro puro para inmersión total.

---

## 🏅 Perfil - Trofeos e Insignia B-CHESS

### Trofeos Simulados (Catálogo Editable)
- **16 trofeos** con rareza (Común/Raro/Épico/Legendario), iconos SVG, colores
- **Badge SIMULACIÓN** visible mientras `TROPHY_SIMULATION=true`
- **Catálogo editable** en `js/profile.js` → `TROPHY_CATALOG` (icono, color, rareza, criterio)
- **Apagar simulación**: `TROPHY_SIMULATION=false` + datos reales en `localStorage.bchess-v2-trophies`

### Insignia B-CHESS (Jugador Legítimo)
- **Criterio**: 100+ partidas totales + 60+ días distintos jugando
- **Visible**: en perfil (junto a ELO) y en barra del jugador durante partida (junto al ELO)
- **En rival**: aparece si su app la reporta (compatible cross-platform)

---

## 📸 Capturas de la app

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

### 7. Espectador Multi-Tablón (Estilo Lichess)
![Espectador Multi-Tablón](docs/screenshots/07-espectador-multiboard.png)

Grid de tableros activos: nombres, ELO, relojes, jugada actual. Click → vista individual. Botón rotar (↻) 180°. Nombres, ELO, relojes, jugada actual por tablero.

### 8. Transmisión Continua
![Transmisión Continua](docs/screenshots/08-transmision-continua.png)

No se corta al terminar partida. Detecta siguiente ronda automáticamente. Solo para con "Dejar de transmitir". En individual detecta revancha y continúa.

### 9. Espectador Multi-Tablón (Estilo Lichess)
![Espectador Multi-Tablón](docs/screenshots/09-espectador-multiboard.png)

Grid de tableros, click para vista individual, botón rotar (↻), nombres/ELO/relojes/jugada actual.

### 10. Transmisión Continua
![Transmisión Continua](docs/screenshots/10-transmision-continua.png)

No se corta al terminar partida. Detecta siguiente ronda. Solo para con "Dejar de transmitir".

### 11. Configuración - Fondo Negro Puro
![Configuración Fondo Negro](docs/screenshots/11-config-fondo-negro.png)

Fondo **negro puro (#000000)** en todos los paneles, modales y tarjetas.

### 12. Perfil - Trofeos e Insignia B-CHESS
![Perfil Trofeos](docs/screenshots/12-perfil-trofeos.png)

Grid de trofeos con rareza, badge SIMULACIÓN, contador "X de Y". Insignia B-CHESS dorada (100+ partidas / 60+ días) junto a ELO.

---

## 🎮 Cómo Jugar - Modos de Conexión

| Modo | Web (GitHub Pages) | .exe (Electron) | APK (Android) | Descripción |
|------|--------------------|-----------------|-------------|-------------|
| **P2P (Internet)** | ✅ Funciona | ✅ Funciona | ✅ Funciona | Código de 6 caracteres, WebRTC + Firebase signaling. Compatible PC↔PC y PC↔APK. |
| **LAN (IP Local)** | ❌ Deshabilitada | ✅ Funciona | ✅ Funciona | TCP directo puerto 5891. Compatible PC↔PC y PC↔APK. Requiere red local. |
| **Bluetooth** | ❌ No existe | ❌ No existe | ✅ Sí (SPP clásico) | Web Bluetooth API solo soporta BLE (no SPP clásico). |

> El .exe conserva LAN; la versión web (GitHub Pages/PWA) solo ofrece P2P. LAN en la web está **deshabilitada a propósito** (los navegadores no exponen sockets TCP).

---

## 🛠️ Desarrollo

```bash
python -m http.server 8090   # abre http://127.0.0.1:8090/
npm install
npm start                    # abre la app Electron de escritorio
npm run build                # genera dist/B-Chess-Desktop-Setup.exe
npm run release              # build + publica release en GitHub (requiere GH_TOKEN)
```

---

## 📝 Licencia

MIT — Hecho por Elal Chico.