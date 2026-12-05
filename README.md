# B-Chess Desktop

**B-Chess**: el mismo motor y las mismas piezas en dos versiones: **APK para Android** (con Bluetooth) y **Desktop para Windows** (esta aplicación). Son la misma app, adaptada a cada plataforma.

> El repositorio del APK (versión móvil con Bluetooth) es [ElalChico/B-Chess](https://github.com/ElalChico/B-Chess).  
> Este repositorio es SOLO la versión PC/Windows.

## Descarga

### Descarga directa (siempre la última versión)

<a href="https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe"><img src="https://img.shields.io/badge/DESCARGAR%20AHORA-B--Chess--Desktop--Setup.exe-2ea043?style=for-the-badge&logo=windows&logoColor=white&labelColor=106e2a" alt="Descargar ahora" /></a>

[![Descargar B-Chess Desktop](https://img.shields.io/badge/Descargar-B--Chess--Desktop--Setup.exe-2ea043?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe)

**Descarga directa →** [**B-Chess-Desktop-Setup.exe**](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) (siempre apunta a la última versión — ahora **v2.2.86**)

[![Última versión](https://img.shields.io/github/v/release/ElalChico/B-Chess-Desktop?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)
[![Descargas](https://img.shields.io/github/downloads/ElalChico/B-Chess-Desktop/total?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-blue.svg?style=flat-square)](LICENSE)

### Cuadro de versiones

| Versión | Plataforma | Bluetooth | LAN | P2P | Descarga |
|---------|------------|-----------|-----|-----|----------|
| **B-Chess Desktop** | Windows (.exe) | ❌ No | ✅ Sí | ✅ Sí | [Setup.exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) |
| **B-Chess Web** | Navegador (PWA) | ❌ No | ❌ No | ✅ Sí | [elalchico.github.io/B-Chess-Desktop/](https://elalchico.github.io/B-Chess-Desktop/) |
| **B-Chess APK** | Android (.apk) | ✅ Sí | ✅ Sí | ✅ Sí | [Repo del APK](https://github.com/ElalChico/B-Chess) |

> **La versión web es la versión Desktop adaptada para el navegador** — no es la APK. No tiene acceso a sockets TCP (LAN deshabilitada) ni a Bluetooth (SPP clásico). Para esas funciones usa el .exe de Windows o el APK de Android.

## PRUÉBALO AHORA EN EL NAVEGADOR (versión web)

<a href="https://elalchico.github.io/B-Chess-Desktop/"><img src="https://img.shields.io/badge/PRU%C3%89BALO%20AHORA%20EN%20EL%20NAVEGADOR-WEB%20P2P-1f6feb?style=for-the-badge&logo=githubpages&logoColor=white&labelColor=1552c9" alt="Pruébalo ahora en el navegador" /></a>

**[PRUÉBALO AHORA EN EL NAVEGADOR — B-CHESS DESKTOP WEB](https://elalchico.github.io/B-Chess-Desktop/)**

La versión web (GitHub Pages/PWA) se actualiza sola con cada push a este repositorio. Funciona en Chrome y Edge, se instala como app propia y guarda el historial en el navegador (localStorage).

> **Qué funciona en el navegador:** **P2P (Internet)** — salas de 6 caracteres por WebRTC, compatible PC↔PC y PC↔APK. **LAN (IP:puerto) NO funciona en el navegador** (los navegadores no exponen sockets TCP crudos; en la web el botón aparece como «Solo en .exe») y **Bluetooth no existe en la web** (el APK sí lo tiene). Para jugar en red local usa la [descarga de escritorio (.exe)](#descarga) de arriba o el [APK de Android](https://github.com/ElalChico/B-Chess) para Bluetooth.

## Qué es

B-Chess es una aplicación para jugar ajedrez principalmente **por P2P (Internet) y LAN (red local)**. También puedes practicar contra la IA (Stockfish) como opción secundaria.

- **En línea P2P** — salas de 6 caracteres, conexión directa dispositivo↔dispositivo vía WebRTC, compatible con el APK móvil (mismo protocolo `v:2`). **Funciona también en la versión web**.
- **LAN / Red local** — juega PC↔PC y PC↔APK por **TCP directo** (puerto 5891), sin Internet. El anfitrión ve su IP local con un toque; el invitado solo introduce `IP:puerto`. **Solo en la app de escritorio (.exe), no en la versión web.**
- **VS IA** — motor **Stockfish** adaptado con fuerza ajustable (~400–3190 Elo, 10 niveles). Opción secundaria para practicar.
- **Torneos** — partidas individuales o por rondas con colores alternados y marcador.
- **Historial local** — PGN + miniaturas + estadísticas gráficas (resumen, flujo, aperturas, progreso, resultados por color) con gráficos grandes en tarjetas iguales.
- **Premove** — encadena jugadas por adelantado como en Lichess. **Ilimitado** (sin límite de 4-5 jugadas), se cancela al hacer clic fuera del tablero y se cancela automáticamente si el rival te deja en jaque. Permite defensa sobre pieza propia.
- **Relojes** con autoridad del anfitrión y sincronización por red.
- **Privacidad en línea** — eliges qué compartes con el rival: foto, identidad (@handle/nombre), estadísticas G/E/P e historial de partidas. Todo viene activado por defecto.
- **Actualizaciones automáticas** — como en el APK: la app comprueba cada release y se actualiza sola, **reemplazando la instalación anterior** (sin copias viejas ocupando espacio).
- **Icono Stockfish** propio como avatar del rival vs IA; fotos y usernames en tablero y fin de partida.
- **Historial** con vistas Tarjetas / Compacta / Lista.
- **Importar historial** desde B-Chess Desktop / APK / PWA, **GM-3000** y **GM-2000** (JSON o PGN, con archivo, pegado o nuestro formato) y **duplicados detectados**.
- **Favoritos con nota** — marca partidas con alfiner y añade una nota propia desde un modal.
- **Conexión P2P con gato vectorial** — animación SVG fluida (respira, parpadea, cola móvil), sin píxeles ni fondo, en verde/ámbar/rojo según el estado. GIF del gatito Wi-Fi en conexión exitosa y gato con cable roto en conexión perdida (fondo negro).
- **Panel de movimientos colapsable** para dar todo el ancho al tablero.
- **Pantalla completa / Tablero completo**: el tablero mantiene siempre la perspectiva cuadrada (lado menor del contenedor), sin deformarse.
- **Perfil HUD** — rediseño serio tipo juego: avatar octogonal, estadísticas estilo HUD.
- **Botón "Configurar IA"** — engranaje compacto que no tapa los otros botones del panel.
- **Reproducción automática**: el botón play se convierte en pausa al reproducir.
- **Estilo de reloj**: nuevo modo "Relleno" en ajustes — el reloj se pinta de verde en tu turno y rojo al agotarse el tiempo, con letras negras (modo "Borde" clásico disponible).
- **Al finalizar la partida**, desaparecen los botones "Tablas" y "Rendirse" (no aplican al revisar historial).
- **Revisión de partidas**: mantén pulsado "Siguiente" para avanzar el historial más rápido; al salir de la revisión vuelves a la pestaña del perfil que estabas viendo.
- **ELO B-Chess (Glicko-2) real en Perfil** — rating inicial 1200, sube/baja con partidas vs IA y P2P, no se pierde al cambiar nombre (id estable `local_player` + migración automática).
- **Top-bar 41px fijo** en todas las pantallas; en Inicio muestra avatar compacto 34px + username con fuente gaming (Orbitron) y glow neón.
- **Crear sala con QR** — nuevo botón que muestra QR 280px en pantalla de espera; el rival escanea y **se conecta automáticamente** (sin escribir código).
- **Código automático deshabilitado** — en "Crear sala", el switch "Código automático" deshabilita el input (placeholder: "Código se genera al crear la sala").
- **Conexión: fondo negro total** — todos los estados (éxito, fallo, conectando) usan `#000` puro, inmersión total.
- **Estados de conexión app-style** — indicador circular pulsante (rojo/verde/ámbar) + sombras coloreadas + transiciones suaves.
- **QR solo en modo "Crear sala con QR"** — antes no aparece nada; evita que el invitado escanee sala inexistente.

## Instalación

### Opción A — Instalador nativo para Windows (recomendada)

1. Descarga el instalador con el botón de arriba o desde **[Releases · B-Chess Desktop](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)**.
2. Ejecuta `B-Chess-Desktop-Setup.exe`. Se crea en el menú Inicio con su icono.
3. **Actualizaciones automáticas:** al instalarse, la app comprueba automáticamente los releases de este repo; cuando se publica una versión nueva, la app la descarga e instala **sin desinstalar** — tu historial, avatar y ajustes se conservan. Las actualizaciones usan un `blockmap` (descarga solo lo que cambia).

> **Nota:** para partidas por LAN / PC↔APK debes usar la Opción A (la PWA en el navegador no tiene acceso a sockets TCP). **Bluetooth no está disponible en escritorio ni en la web** — el APK de Android sí incluye Bluetooth (SPP clásico). Para Bluetooth, usa el [APK de Android](https://github.com/ElalChico/B-Chess).

### Opción B — PWA en el navegador

1. Abre **https://elalchico.github.io/B-Chess-Desktop/** en Chrome o Edge.
2. Pulsa el icono **Instalar B-Chess Desktop** en la barra.
3. Se instala como una app propia y se actualiza sola al abrirla (service worker).

> **Qué funciona en la versión web (Opción B):** **solo P2P (Internet)**. Los navegadores no pueden abrir sockets TCP crudos, así que **LAN está deshabilitada** en la versión web (el botón aparece atenuado como «Solo en .exe»). Bluetooth no existe. **Si quieres jugar en red local, usa la [Opción A — instalador .exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest).**

## Desarrollo

```bash
python -m http.server 8090   # abre http://127.0.0.1:8090/
npm install
npm start                    # abre la app Electron de escritorio
npm run build                # genera dist/B-Chess-Desktop-Setup.exe
npm run release              # build + publica release en GitHub (requiere GH_TOKEN)
```

## Conexión: modos disponibles

| Modo | Web (GitHub Pages) | .exe (Electron) | APK (Android) | Descripción |
|------|--------------------|-----------------|-------------|-------------|
| **P2P (Internet)** | ✅ Funciona | ✅ Funciona | ✅ Funciona | Código de 6 caracteres, WebRTC + Firebase signaling. Compatible PC↔PC y PC↔APK. |
| **LAN (IP Local)** | ❌ Deshabilitada | ✅ Funciona | ✅ Funciona | TCP directo puerto 5891. Compatible PC↔PC y PC↔APK. Requiere red local. |
| **Bluetooth** | ❌ No existe | ❌ No existe | ✅ Sí (SPP clásico) | Web Bluetooth API solo soporta BLE (no SPP clásico). |

> El .exe conserva LAN; la versión web (GitHub Pages/PWA) solo ofrece P2P. LAN en la web está **deshabilitada a propósito** (los navegadores no exponen sockets TCP).

## Licencia

MIT — Hecho por Elal Chico.
