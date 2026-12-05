# B-Chess Desktop

**B-Chess**: el mismo motor y las mismas piezas en dos versiones: **APK para Android** (con Bluetooth) y **Desktop para Windows** (esta aplicaci�n). Son la misma app, adaptada a cada plataforma.

> El repositorio del APK (versi�n m�vil con Bluetooth) es [ElalChico/B-Chess](https://github.com/ElalChico/B-Chess).  
> Este repositorio es SOLO la versi�n PC/Windows.

## Descarga

### Descarga directa (siempre la �ltima versi�n)

<a href="https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe"><img src="https://img.shields.io/badge/DESCARGAR%20AHORA-B--Chess--Desktop--Setup.exe-2ea043?style=for-the-badge&logo=windows&logoColor=white&labelColor=106e2a" alt="Descargar ahora" /></a>

[![Descargar B-Chess Desktop](https://img.shields.io/badge/Descargar-B--Chess--Desktop--Setup.exe-2ea043?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe)

**Descarga directa ?** [**B-Chess-Desktop-Setup.exe**](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) (siempre apunta a la �ltima versi�n - ahora **v2.2.84**)

[![�ltima versi�n](https://img.shields.io/github/v/release/ElalChico/B-Chess-Desktop?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)
[![Descargas](https://img.shields.io/github/downloads/ElalChico/B-Chess-Desktop/total?style=flat-square)](https://github.com/ElalChico/B-Chess-Desktop/releases)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-blue.svg?style=flat-square)](LICENSE)

### Cuadro de versiones

| Versi�n | Plataforma | Bluetooth | LAN | P2P | Descarga |
|---------|------------|-----------|-----|-----|----------|
| **B-Chess Desktop** | Windows (.exe) | ? No | ? S� | ? S� | [Setup.exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest/download/B-Chess-Desktop-Setup.exe) |
| **B-Chess Web** | Navegador (PWA) | ? No | ? No | ? S� | [elalchico.github.io/B-Chess-Desktop/](https://elalchico.github.io/B-Chess-Desktop/) |
| **B-Chess APK** | Android (.apk) | ? S� | ? S� | ? S� | [Repo del APK](https://github.com/ElalChico/B-Chess) |

> **La versi�n web es la versi�n Desktop adaptada para el navegador** - no es la APK. No tiene acceso a sockets TCP (LAN deshabilitada) ni a Bluetooth (SPP cl�sico). Para esas funciones usa el .exe de Windows o el APK de Android.

## PRU�BALO AHORA EN EL NAVEGADOR (versi�n web)

<a href="https://elalchico.github.io/B-Chess-Desktop/"><img src="https://img.shields.io/badge/PRU%C3%89BALO%20AHORA%20EN%20EL%20NAVEGADOR-WEB%20P2P-1f6feb?style=for-the-badge&logo=githubpages&logoColor=white&labelColor=1552c9" alt="Pru�balo ahora en el navegador" /></a>

**[PRU�BALO AHORA EN EL NAVEGADOR - B-CHESS DESKTOP WEB](https://elalchico.github.io/B-Chess-Desktop/)**

La versi�n web (GitHub Pages/PWA) se actualiza sola con cada push a este repositorio. Funciona en Chrome y Edge, se instala como app propia y guarda el historial en el navegador (localStorage).

> **Qu� funciona en el navegador:** **P2P (Internet)** - salas de 6 caracteres por WebRTC, compatible PC?PC y PC?APK. **LAN (IP:puerto) NO funciona en el navegador** (los navegadores no exponen sockets TCP crudos; en la web el bot�n aparece como �Solo en .exe�) y **Bluetooth no existe en la web** (el APK s� lo tiene). Para jugar en red local usa la [descarga de escritorio (.exe)](#descarga) de arriba o el [APK de Android](https://github.com/ElalChico/B-Chess) para Bluetooth.

## Qu� es

B-Chess es una aplicaci�n para jugar ajedrez principalmente **por P2P (Internet) y LAN (red local)**. Tambi�n puedes practicar contra la IA (Stockfish) como opci�n secundaria.

- **En l�nea P2P** - salas de 6 caracteres, conexi�n directa dispositivo?dispositivo v�a WebRTC, compatible con el APK m�vil (mismo protocolo `v:2`). **Funciona tambi�n en la versi�n web**.
- **LAN / Red local** - juega PC?PC y PC?APK por **TCP directo** (puerto 5891), sin Internet. El anfitri�n ve su IP local con un toque; el invitado solo introduce `IP:puerto`. **Solo en la app de escritorio (.exe), no en la versi�n web.**
- **VS IA** - motor **Stockfish** adaptado con fuerza ajustable (~400-3190 Elo, 10 niveles). Opci�n secundaria para practicar.
- **Torneos** - partidas individuales o por rondas con colores alternados y marcador.
- **Historial local** - PGN + miniaturas + estad�sticas gr�ficas (resumen, flujo, aperturas, progreso, resultados por color) con gr�ficos grandes en tarjetas iguales.
- **Premove** - encadena jugadas por adelantado como en Lichess. **Ilimitado** (sin l�mite de 4-5 jugadas), se cancela al hacer clic fuera del tablero y se cancela autom�ticamente si el rival te deja en jaque. Permite defensa sobre pieza propia.
- **Relojes** con autoridad del anfitri�n y sincronizaci�n por red.
- **Privacidad en l�nea** - eliges qu� compartes con el rival: foto, identidad (@handle/nombre), estad�sticas G/E/P e historial de partidas. Todo viene activado por defecto.
- **Actualizaciones autom�ticas** - como en el APK: la app comprueba cada release y se actualiza sola, **reemplazando la instalaci�n anterior** (sin copias viejas ocupando espacio).
- **Icono Stockfish** propio como avatar del rival vs IA; fotos y usernames en tablero y fin de partida.
- **Historial** con vistas Tarjetas / Compacta / Lista.
- **Importar historial** desde B-Chess Desktop / APK / PWA, **GM-3000** y **GM-2000** (JSON o PGN, con archivo, pegado o nuestro formato) y **duplicados detectados**.
- **Favoritos con nota** - marca partidas con alfiner y a�ade una nota propia desde un modal.
- **Conexi�n P2P con gato vectorial** - animaci�n SVG fluida (respira, parpadea, cola m�vil), sin p�xeles ni fondo, en verde/�mbar/rojo seg�n el estado. GIF del gatito Wi-Fi en conexi�n exitosa y gato con cable roto en conexi�n perdida (fondo negro).
- **Panel de movimientos colapsable** para dar todo el ancho al tablero.
- **Pantalla completa / Tablero completo**: el tablero mantiene siempre la perspectiva cuadrada (lado menor del contenedor), sin deformarse.
- **Perfil HUD** - redise�o serio tipo juego: avatar octogonal, estad�sticas estilo HUD.
- **Bot�n "Configurar IA"** - engranaje compacto que no tapa los otros botones del panel.
- **Reproducci�n autom�tica**: el bot�n play se convierte en pausa al reproducir.
- **Estilo de reloj**: nuevo modo "Relleno" en ajustes - el reloj se pinta de verde en tu turno y rojo al agotarse el tiempo, con letras negras (modo "Borde" cl�sico disponible).
- **Al finalizar la partida**, desaparecen los botones "Tablas" y "Rendirse" (no aplican al revisar historial).
- **Revisi�n de partidas**: mant�n pulsado "Siguiente" para avanzar el historial m�s r�pido; al salir de la revisi�n vuelves a la pesta�a del perfil que estabas viendo.
- **ELO B-Chess (Glicko-2) real en Perfil** - rating inicial 1200, sube/baja con partidas vs IA y P2P, no se pierde al cambiar nombre (id estable `local_player` + migraci�n autom�tica).
- **Top-bar 41px fijo** en todas las pantallas; en Inicio muestra avatar compacto 34px + username con fuente gaming (Orbitron) y glow ne�n.
- **Crear sala con QR** - nuevo bot�n que muestra QR 280px en pantalla de espera; el rival escanea y **se conecta autom�ticamente** (sin escribir c�digo).
- **C�digo autom�tico deshabilitado** - en "Crear sala", el switch "C�digo autom�tico" deshabilita el input (placeholder: "C�digo se genera al crear la sala").
- **Conexi�n: fondo negro total** - todos los estados (�xito, fallo, conectando) usan `#000` puro, inmersi�n total.
- **Estados de conexi�n app-style** - indicador circular pulsante (rojo/verde/�mbar) + sombras coloreadas + transiciones suaves.
- **QR solo en modo "Crear sala con QR"** - antes no aparece nada; evita que el invitado escanee sala inexistente.

## Instalaci�n

### Opci�n A - Instalador nativo para Windows (recomendada)

1. Descarga el instalador con el bot�n de arriba o desde **[Releases � B-Chess Desktop](https://github.com/ElalChico/B-Chess-Desktop/releases/latest)**.
2. Ejecuta `B-Chess-Desktop-Setup.exe`. Se crea en el men� Inicio con su icono.
3. **Actualizaciones autom�ticas:** al instalarse, la app comprueba autom�ticamente los releases de este repo; cuando se publica una versi�n nueva, la app la descarga e instala **sin desinstalar** - tu historial, avatar y ajustes se conservan. Las actualizaciones usan un `blockmap` (descarga solo lo que cambia).

> **Nota:** para partidas por LAN / PC?APK debes usar la Opci�n A (la PWA en el navegador no tiene acceso a sockets TCP). **Bluetooth no est� disponible en escritorio ni en la web** - el APK de Android s� incluye Bluetooth (SPP cl�sico). Para Bluetooth, usa el [APK de Android](https://github.com/ElalChico/B-Chess).

### Opci�n B - PWA en el navegador

1. Abre **https://elalchico.github.io/B-Chess-Desktop/** en Chrome o Edge.
2. Pulsa el icono **Instalar B-Chess Desktop** en la barra.
3. Se instala como una app propia y se actualiza sola al abrirla (service worker).

> **Qu� funciona en la versi�n web (Opci�n B):** **solo P2P (Internet)**. Los navegadores no pueden abrir sockets TCP crudos, as� que **LAN est� deshabilitada** en la versi�n web (el bot�n aparece atenuado como �Solo en .exe�). Bluetooth no existe. **Si quieres jugar en red local, usa la [Opci�n A - instalador .exe](https://github.com/ElalChico/B-Chess-Desktop/releases/latest).**

## Desarrollo

```bash
python -m http.server 8090   # abre http://127.0.0.1:8090/
npm install
npm start                    # abre la app Electron de escritorio
npm run build                # genera dist/B-Chess-Desktop-Setup.exe
npm run release              # build + publica release en GitHub (requiere GH_TOKEN)
```

## Conexi�n: modos disponibles

| Modo | Web (GitHub Pages) | .exe (Electron) | APK (Android) | Descripci�n |
|------|--------------------|-----------------|-------------|-------------|
| **P2P (Internet)** | ? Funciona | ? Funciona | ? Funciona | C�digo de 6 caracteres, WebRTC + Firebase signaling. Compatible PC?PC y PC?APK. |
| **LAN (IP Local)** | ? Deshabilitada | ? Funciona | ? Funciona | TCP directo puerto 5891. Compatible PC?PC y PC?APK. Requiere red local. |
| **Bluetooth** | ? No existe | ? No existe | ? S� (SPP cl�sico) | Web Bluetooth API solo soporta BLE (no SPP cl�sico). |

> El .exe conserva LAN; la versi�n web (GitHub Pages/PWA) solo ofrece P2P. LAN en la web est� **deshabilitada a prop�sito** (los navegadores no exponen sockets TCP).

## Licencia

MIT - Hecho por Elal Chico.
