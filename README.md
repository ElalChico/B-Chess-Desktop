| — | — | — | — |# B-Chess Desktop

[![Versión](https://img.shields.io/github/v/release/ElalChico/B-Chess-Desktop)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)

**B-Chess Desktop v2.5.9-stable** — ajedrez para escritorio (Electron): partidas contra la IA (Stockfish), P2P en línea, LAN, torneos (Round Robin, Single/Double Elimination, Suizo), espectador multi-tablón, perfil con trofeos reales, historial, PGN, **mensajes oficiales estilo app profesional**, multimedia y actualizaciones automáticas.

Versión web (GitHub Pages): https://elalchico.github.io/B-Chess-Desktop/

---

## Formatos: cuál es cuál (resumen)

B-Chess existe en **cuatro formatos**. No son lo mismo: la **web y la web para tablet son demos** (no tienen todo lo del `.exe` completo).

| Formato | Dónde | Qué es |
|---------|-------|--------|
| **`.EXE` completo** | Windows (este repo) | La versión **completa**: IA Stockfish, P2P, LAN, torneos, multimedia, relay local de transmisión y actualizaciones automáticas. Al instalar eliges **Base** o **Base + complementos**. |
| **APK real** | Android (repo [`ElalChico/B-Chess`](https://github.com/ElalChico/B-Chess)) | La app **nativa de Android**, hecha para móvil: Bluetooth presencial, P2P a distancia, Stockfish, torneos, perfil e historial. Es *la* APK de verdad; se actualiza sola desde sus releases. |
| **Web** | Navegador (PC, tablet o móvil) | **Demo** en el navegador: misma interfaz y juego (IA, P2P, torneos, perfil), pero sin instalar nada y sin las funciones de PC (sin LAN de escritorio ni relay local). Tus datos quedan en el navegador. |
| **Web para tablet (demo)** | Tablet Android, como PWA instalada o APK empaquetada de esta web | La **demo web adaptada a tablet**: pantalla completa sin barra del navegador, tablero ajustado en vertical/horizontal, táctil/premove natural. **No es la APK real** (sin Bluetooth nativo) ni el `.exe` (sin LAN/relay de PC): es la web, pensada para probar en tablet. |

> **En una frase:** para jugar en serio en PC → **`.EXE` completo** · en Android → **APK real** · para probar en el navegador o en tablet sin instalar el programa → **web / web-tablet (demo)**. Las tres hablan el mismo protocolo P2P y comparten PGN, historial y ELO.

### Comparación rápida

|  | **.EXE completo** | **APK real (Android)** | **Web (demo)** | **Web tablet (demo)** |
|---|---|---|---|---|
| Plataforma | Windows | Android | Cualquier navegador | Tablet Android |
| Bluetooth presencial | — | ✅ | — | — |
| P2P en línea | ✅ | ✅ | ✅ | ✅ |
| LAN entre PCs | ✅ | — | — | — |
| IA Stockfish | ✅ | ✅ | ✅ | ✅ |
| Torneos | ✅ | ✅ | ✅ | ✅ |
| Tienda / skins | ✅ | — | ✅ | ✅ |
| Relay de transmisión local | ✅ | — | — | — |
| Se instala como app | ✅ programa | ✅ APK | Solo pestaña | ✅ PWA / APK demo |
| Actualización | Automática | Automática | Al abrir la página | Al abrir la app |

---

## Descargas

**Hay una sola versión: v2.5.9.** Es la versión estable y la única publicada; las anteriores se retiraron.

| Recurso | Descripción | Enlace |
|---------|-------------|--------|
| **Descargar B-Chess Desktop (Windows)** | Instalador Windows x64 (NSIS). Al instalar eliges **Base** o **Base + complementos**. | [Instalador 2.5.9](https://github.com/ElalChico/B-Chess-Desktop/releases/download/v2.5.9-rebuild/B-Chess-Desktop-2.5.9-Setup.exe) · [Nombre fijo (siempre el último)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) |
| **APK para tablet (Android)** | **La misma app web empaquetada con Capacitor, con carga de la web en vivo** (`server.url`): se abre a pantalla completa y **siempre ves la última versión al abrirla** (no hay que reinstalar para actualizar el contenido). Pensada solo para tablets que no aceptan el .exe, o para quien no quiera usar el navegador. | [B-Chess-Desktop-Tablet.apk](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Tablet.apk) |
| **Web (sin instalar nada)** | La misma app completa en el navegador. Datos en tu navegador. | [Abrir B-Chess Desktop en el navegador](https://elalchico.github.io/B-Chess-Desktop/) |
| **APK real (Android, otra app)** | La app nativa de Android (Bluetooth, app del repo B-Chess). No es necesaria para usar B-Chess Desktop. | [B-Chess-latest.apk](https://github.com/ElalChico/B-Chess/releases/latest/download/B-Chess-latest.apk) · [Repo](https://github.com/ElalChico/B-Chess) |

> **La APK de tablet es la misma web empaquetada** con Capacitor (misma interfaz, IA, torneos, perfil e historial), pero **carga la web publicada en vivo** (`server.url`): cada vez que la abres estás en **la versión más reciente**, sin reinstalar nada. También hay un botón **«APK para tablet»** dentro de la app (pantalla de actualización) para instalarla en cualquier momento.
> **El .EXE se actualiza solo** (electron-updater); la web/PWA se actualiza al abrir o recargar; la APK de tablet siempre abre la última versión web al iniciarla.

<p>
  <a href="https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe"><img alt="Descargar B-Chess Desktop" src="https://img.shields.io/badge/Descargar-B--Chess%20Desktop-blue?style=for-the-badge"></a>
  <a href="https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Tablet.apk"><img alt="Descargar APK para tablet" src="https://img.shields.io/badge/Descargar%20APK-tablet-green?style=for-the-badge"></a>
</p>

### Assets de la release v2.5.9

1. `B-Chess-Desktop-2.5.9-Setup.exe` — instalador Windows x64 (NSIS), nombre versionado.
2. `B-Chess-Desktop-Setup.exe` — alias de nombre fijo, idéntico byte a byte; es el que usan los botones permanentes.
3. `B-Chess-Desktop-2.5.9-Setup.exe.blockmap` — mapa para actualizaciones delta de electron-updater.
4. `latest.yml` — manifiesto de actualización automática (versión, sha512, tamaño, URL del instalador).
5. `B-Chess-Desktop-Tablet.apk` — APK de tablet (wrapper Capacitor con `server.url` a la web en vivo: siempre la última versión al abrir). Es el único APK de la release (alias sin versión).

Requisitos: Windows 10/11 x64 (instalador) · Android 8+ (APK tablet) · cualquier navegador moderno (web).

---

## Funcionalidades

### Juego
- Partidas contra la IA (Stockfish integrado, niveles) o entre humanos.
- Modos de conexión: P2P (WebRTC + Firebase, código de 6 caracteres), LAN (TCP puerto 5891, solo escritorio), Bluetooth solo en APK/Android.
- Relojes, ritmos, premove, movimientos legales, jaque, deshacer, PGN, autoguardado.
- Menú contextual del tablero (clic derecho): cancelar premoves, copiar FEN/PGN/FEN URL, girar, voltear, analizar, herramientas.
- Chat flotante arrastrable en pantalla completa + tablero completo.
- Temas (22) y sets de piezas (16); fondo negro puro (`#000000`) en configuración.

### Torneos
- Tipos: Round Robin, Single Elimination, Double Elimination, Suizo.
- Participantes sincronizados, añadir en lote, drag & drop, seeding, rondas, llave visual, progresión automática.
- Espectador multi-tablón estilo Lichess; transmisión continua; rotación 180°; vista individual.

### Perfil
- Estadísticas, ELO B-Chess (Glicko-2), historial con PGN y anotaciones, importación/exportación, favoritos, gráficas.
- **Trofeos reales**: 15 trofeos con rareza (algunos con escudo clásico); se evalúan contra estadísticas y partidas reales (`localStorage.bchess-v2-trophies`), sin simulación. Completarlos todos desbloquea el **distintivo Miembro fiel de B-Chess** (reconocimiento, no trofeo): ultra-pequeño junto al nombre en partida y en verde en la biografía del perfil.
- Temas (22) y sets de piezas (16) desde Ajustes; extensiones se instalan desde la terminal de Ajustes › Devs.

### Multimedia
- Radio, playlist YouTube, minirreproductor con memoria de posición, volumen persistente, controles, barras de progreso/tiempo.

### Mensajes
- **App profesional de avisos** estilo WhatsApp/Telegram: cabecera con avatar B-Chess, contador de no leídos, burbujas de mensaje animadas.
- Avisos oficiales del equipo: torneos, novedades y actualizaciones.
- Foquito verde en el rail cuando hay mensajes nuevos.
- Actualización automática al abrir la app + botón de refrescar manual.
- Los mensajes se cargan desde `announcements.json` en GitHub Pages.

### Actualización
- El `.EXE` se actualiza solo (electron-updater). La web/PWA se actualiza al abrirla, y el APK de tablet carga siempre la web más reciente al abrirse.

---

## Capturas reales

### 1. Inicio

![Inicio de B-Chess](docs/screenshots/01-inicio.png)

Bienvenida con acceso rápido a **Jugar vs IA** (Stockfish) y **Jugar en línea** (P2P). Marco con el mismo aire en los cuatro lados y fondo negro con gradiente suave.

### 2. Configurar partida vs IA

![Configuración vs IA](docs/screenshots/02-setup-ia.png)

Color, reloj, dificultad (niveles 1–10), velocidad de la IA; modo progresivo; dificultad en vivo.

### 3. Perfil

![Perfil del jugador](docs/screenshots/03-perfil.png)

Perfil con ELO, estadísticas, **trofeos reales con las piezas del tablero** y el distintivo **Miembro fiel de B-Chess** al completarlos todos. Partidas, favoritos y gráficas.

### 4. Ajustes

![Ajustes generales](docs/screenshots/04-ajustes.jpg)

Vista previa en vivo del tablero; temas y conjuntos de piezas (resumen dorado desplegable); sonido; premove; coordenadas; estilo y posición de reloj (izquierda o arriba/abajo); movimientos legales; indicación de jaque; deshacer; autoguardado PGN; privacidad P2P; pestaña Devs (update, diagnóstico, mantenimiento, seguridad, notas de versión).

### 5. Historial

![Historial de partidas](docs/screenshots/05-historial.png)

PGN, miniaturas, tiempos, anotaciones; filtros Todas / vs IA / En línea; importar historial (todas, torneo, marcadas, vs IA); compatible con B-Chess Desktop, APK/PWA, GM-3000, GM-2000.

### 6. Conexión y transmisión

![Conexión y transmisión](docs/screenshots/06-conexion-transmision.png)

P2P con código de 6 caracteres; transmisión; sala multi-tablero; conexión LAN/P2P.

### 7. Partida

![Partida](docs/screenshots/07-partida.jpg)

Tablero a los bordes con foto, nombre y reloj de cada jugador siempre visibles: el reloj en turno va en verde fuerte (el mismo en los dos lados) y se pone en rojo al agotarse el tiempo. Movimientos, panel de análisis, chat y menú contextual.

![Partida con relojes arriba y abajo](docs/screenshots/07b-partida-arriba-abajo.jpg)

Modo clásico «arriba y abajo»: reloj y perfil del rival arriba y el tuyo abajo, a lo ancho del tablero e historial a la derecha. Se activa en Ajustes › Relojes y perfiles.

### 8. Fin de partida y revisión

![Revisión de una partida terminada](docs/screenshots/10-revision-mate.jpg)

La caja de resultado al revisar una partida recuperada es la misma del final de partida en directo: degradado según el resultado y la pieza animada (rey que cae en la derrota, trofeo en la victoria), con Copiar/Descargar PGN, notas por jugada y Salir de la revisión.

### 9. Mensajes (app profesional de avisos)

![Mensajes B-Chess](docs/screenshots/11-mensajes.png)

App profesional de avisos estilo WhatsApp/Telegram: cabecera con avatar B-Chess, contador de no leídos, burbujas de mensaje animadas y foquito verde en el rail cuando hay mensajes nuevos. Los avisos se cargan automáticamente al abrir la app.

### 10. Tablero completo: tablero centrado

![Tablero completo centrado](docs/screenshots/12-tablero-completo.png)

En pantalla completa + tablero completo el tablero queda **centrado en la pantalla**: los relojes flotan a la izquierda sin robar ancho, así que no se desplaza ni en escritorio ni en tablet.

### 11. Multimedia

![Multimedia](docs/screenshots/13-multimedia.png)

Radio en vivo y playlist de YouTube con minirreproductor arrastrable, volumen persistente, carpetas por género y barra de progreso.

---

## Web y tablet

### Web (GitHub Pages)

Página servida desde `main`. Versión actual desplegada: **v2.5.9**. URL: https://elalchico.github.io/B-Chess-Desktop/

### Tablet (web demo instalada)

La **web para tablet** es una **demo**: la misma web adaptada e instalable como app (PWA en Android/Chrome o APK empaquetada de esta web). Es distinta de la **APK real** de Android (app nativa del repo `ElalChico/B-Chess`, con Bluetooth) y del **`.EXE` completo** de PC.

- **Instalación**: En la tablet abre la web → Chrome sugiere instalarla («Instalar aplicación»); una vez instalada se abre a pantalla completa, sin barra de direcciones.
- **Actualización**: Al **abrir** la app se baja la versión actual (service worker sin caché); no se actualiza "al bajar" la página como una web normal.
- **Orientación**: se recomienda **horizontal** y es obligatoria fuera de la partida: si la tablet está en vertical en Inicio, Perfil, Ajustes…, aparece un aviso a pantalla completa para girarla. **Dentro de la partida el vertical está permitido** (con un aviso breve al entrar).
- **Tablero**: Ajustado en vertical y horizontal; en horizontal ocupa el ancho útil y en pantalla completa + tablero completo queda **centrado**.
- **Táctil**: Arrastrar piezas con el dedo (también en tablets menos sensibles), premove, casillas y botones grandes (≥48px), sin zoom accidental al tocar.
- **Qué incluye (demo)**: IA (Stockfish), P2P, torneos, trofeos, ELO, historial, multimedia.
- **Qué NO incluye**: Bluetooth nativo (eso es la APK real), LAN/relay local de PC y el instalador del `.exe` (eso es la versión completa de Windows).
- **Compatible**: Mismo protocolo P2P (WebRTC/Firebase), mismo PGN/historial/ELO que el `.EXE` y la APK real. Partidas cruzadas Desktop ↔ Tablet ↔ APK Android.

> **Nota**: En una pestaña normal de Chrome (sin instalar) la barra del navegador permanece visible; instalada como app (PWA/APK demo) se abre a pantalla completa.

### Compatibilidad B-Chess APK

**Esta versión Desktop es totalmente compatible con B-Chess APK** (repo: `ElalChico/B-Chess`):

- ✅ Partidas P2P cruzadas: Desktop ↔ Android ↔ Web
- ✅ Mismo protocolo B3 (WebRTC + Firebase handshake)
- ✅ Historial compartido (importar/exportar PGN/JSON entre plataformas)
- ✅ ELO Glicko-2 unificado
- ✅ Torneos Bluetooth (solo APK) y P2P (todas)
- ✅ Multicast/Relay B3: Desktop actúa como relay, APK como espectador/emisor

---

## Licencia

MIT — Hecho por Elal Chico.
