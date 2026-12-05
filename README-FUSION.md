================================================================================
 B-CHESS DESKTOP ELO v2.0 — NUEVAS IMPLEMENTACIONES
================================================================================
CARPETA: B-Chess-Desktop-ELO-v2
FECHA: 2026-12-04
ESTADO: EXE v2.2.84 compilado (INSTALADOR\B-Chess-Desktop-2.2.84-Setup.exe)

================================================================================
1. ¿QUÉ SE AGREGÓ?
================================================================================

El sistema ELO B-Chess v2.0 para Desktop (Electron/JS). Todas las nuevas carpetas y archivos:

├── js/rating/ratings.json               → Configuración ELO (idéntica a Android)
├── js/rating/rating_vectors.json        → Vectores iniciales (idéntica a Android)
├── js/rating/idb.js                     → Wrapper IndexedDB nativo (sin dependencias)
├── js/rating/elo-engine.js              → Motor ELO idéntico al Kotlin (Glicko-2)
├── js/rating/rating-store.js            → CRUD sobre IndexedDB (bchess-rating)
├── js/rating/rating-service.js          → API recordGame, getRating, recalibrate
├── js/rating/export-rating.js           → Export/import .bchess AES-256-GCM + HKDF
├── js/rating/legacy-migration.js        → Migrar historial PGN existente
├── js/pairing/qr-payload.js             → Parser bchess://pair (mismo que Android)
├── js/pairing/qr-scanner.js             → Escáner getUserMedia + jsQR en vivo
├── js/signing/ed25519.js                → Firmas Ed25519 opcionales P2P
├── js/lichess.js                        → API Lichess (eval, opening, daily puzzle)
├── IMPLEMENTACION_ELO.md                → Documento de seguimiento Desktop
└── scripts/sync-ratings.js              → Generar y verificar config_hash

================================================================================
2. ARCHIVOS MODIFICADOS (no nuevos)
================================================================================

• electron-main.js        → setPermissionRequestHandler para permiso de cámara (media)
• index.html              → Vendorizar qrcode.min.js + jsQR.min.js (offline); cargar js/pairing/* y js/rating/*
• js/app.js
   └─ saveGameRecord() → llama a rating-service.recordGame
   └─ QR de emparejamiento: QR solo al crear sala, código corto no editable,
      código completo Firebase oculto, escáner conecta automáticamente
   └─ Exposición global: window.connectNet, window.savePublicHandle
• service-worker.js         → VERSION v2.2.84, incluir JS nuevos en CORE
• package.json              → Dependencias jsqr, qrcode instaladas

================================================================================
3. REGLAS DE EMPAREJAMIENTO QR (CORREGIDAS v2.2.82)
================================================================================

• El QR solo se muestra DESPUÉS de presionar "Crear sala" (host).
• El QR contiene el código COMPLETO de la sala P2P (no el corto).
• El código corto se muestra solo como texto plano, NO es editable.
• Al escanear QR con cámara → conecta automáticamente (connectNet).
• Al escanear archivo de imagen → conecta automáticamente.
• No se muestra el "código completo Firebase" en la UI.
• Al invitado se le pide el código del anfitrión si no hay cámara.

================================================================================
4. REGLAS ELO v2.0 — RESUMEN (idéntico a Android)
================================================================================

• ELO Clásico es el único oficial.
• Calibración multi-método con promedio ponderado 1/σ².
• Techo dinámico anti-inflación: ceiling -= 8 · (E_me - S).
• Estados: uncalibrated → provisional → official → stable → elite.
• Calibración silenciosa: ELO oculto hasta completar ≥ 10 partidas.
• Al completar calibración: aviso flotante (toast) con el ELO asignado (máx. 2 veces).
• Partidas contra bots: cuentan para calibración, NO para ELO oficial.
• Partidas P2P sin ambas firmas: cuentan como casuales.
• Puntaje Global = promedio ponderado 1/σ² de todos los modos.
• Firma "ELO B-Chess v1.0" con config_hash de ratings.json.

================================================================================
5. CÓMO FUSIONAR CON LA OTRA VERSIÓN DE DESKTOP
================================================================================

Si tienes otra copia del proyecto Desktop con cambios importantes:

PASO 1 — Copiar las carpetas nuevas:
  cp js/rating/ratings.json           [otra]/js/rating/
  cp js/rating/rating_vectors.json    [otra]/js/rating/
  cp js/rating/idb.js                 [otra]/js/rating/
  cp js/rating/elo-engine.js          [otra]/js/rating/
  cp js/rating/rating-store.js        [otra]/js/rating/
  cp js/rating/rating-service.js      [otra]/js/rating/
  cp js/rating/export-rating.js       [otra]/js/rating/
  cp js/rating/legacy-migration.js    [otra]/js/rating/
  cp js/pairing/qr-payload.js         [otra]/js/pairing/
  cp js/pairing/qr-scanner.js         [otra]/js/pairing/
  cp js/signing/ed25519.js            [otra]/js/signing/
  cp js/lichess.js                    [otra]/js/

PASO 2 — Fusionar electron-main.js (agregar permiso cámara)

PASO 3 — Fusionar index.html:
  - Agregar <script src="js/vendor/qrcode.min.js"></script>
  - Agregar <script src="js/vendor/jsQR.min.js"></script>
  - Agregar <script src="js/pairing/qr-payload.js"></script>
  - Agregar <script src="js/pairing/qr-scanner.js"></script>
  - Agregar <script src="js/rating/elo-engine.js"></script>
  - Agregar <script src="js/rating/idb.js"></script>
  - Agregar <script src="js/rating/rating-store.js"></script>
  - Agregar <script src="js/rating/export-rating.js"></script>
  - Agregar <script src="js/signing/ed25519.js"></script>
  - Agregar <script src="js/lichess.js"></script>
  - Vendorizar qrcode.min.js y jsQR.min.js en js/vendor/

PASO 4 — Fusionar js/app.js:
  - Enganchar saveGameRecord() a rating-service.recordGame()
  - Agregar lógica QR (solo al crear, código completo en QR, escáner conecta)
  - Agregar window.connectNet y window.savePublicHandle

PASO 5 — Fusionar service-worker.js (VERSION + nuevos JS en CORE)

PASO 6 — Ejecutar npm install jsqr qrcode (o usar node_modules existentes)

================================================================================
5. NOTAS
================================================================================
• B-Chess-Desktop NO es repositorio git en la carpeta local.
• El repo remoto es: https://github.com/ElalChico/B-Chess-Desktop
• El EXE v2.2.84 está compilado en INSTALADOR\B-Chess-Desktop-2.2.84-Setup.exe
• La versión portable está en INSTALADOR\win-unpacked\B-Chess Desktop.exe
• Este README se ELIMINA una vez fusionado todo con la otra versión.
================================================================================