# B-Chess Desktop — Plan de Implementación ELO v2.0

**Fecha de creación:** 2026-12-03  
**Última actualización:** 2026-12-04  
**Estado:** ✅ BUILD GENERADO — `INSTALADOR/B-Chess-Desktop-2.2.79-Setup.exe` (91 MB), ejecutable verificado arrancando correctamente.

---

## 1. Decisiones y restricciones (selladas al inicio)

| Tema | Decisión |
|---|---|
| **Persistencia** | IndexedDB (solo para rating); historial PGN en `app.js` (localStorage o IndexedDB opcional) |
| **Motor** | Glicko-2 migración `legacy_glicko` con σ alto; mismo contrato que Android (`ratings.json`, `rating_vectors.json`) |
| **Orden** | **Android primero**, Desktop después; paridad de motor y vectores |
| **Puntaje Global** | Promedio ponderado `1/σ²` con `σ_común` y `σ_modo` definidos en `ratings.json` |
| **Techo dinámico** | `ceiling -= 8 · (E_me - S)` durante calibración; clamp a `[estimación + 3σ, 3500]`; solo visual, no se persiste |
| **Compatibilidad P2P** | Total: firmas/QR opcionales; sin ambas firmas = partida casual |
| **QR de emparejamiento** | Formato `bchess://pair?v=1&t=bt|lan|p2p&...`; vendorizar `qrcode.min.js` y `jsQR.min.js`; `jsQR` + `getUserMedia` en vivo; si no hay cámara, campo de texto manual |
| **Partidas contra bots** | Cuentan para calibración (`bot_stockfish`), **no** para ELO oficial |
| **Partidas P2P sin firmas** | Cuentan como casuales |

---

## 2. Fases (checkboxes; ✓ = completado)

### [ ] **Fase 0 — Documentos de seguimiento**
- [ ] `IMPLEMENTACION_ELO.md` creado en raíz del proyecto Desktop
- [ ] `IMPLEMENTACION_ELO.md` creado en Android
- [ ] Sección QR añadida a ambos (.md)

### [x] **Fase 1 — Configuración compartida y vectores**
- [x] `ratings.json` en `js/rating/` (y copia en `app/src/main/assets/`)
- [x] `rating_vectors.json` idéntico en ambos proyectos
- [x] `sync-ratings.js` para regenerar y verificar `config_hash`
- [x] Tests de paridad: `EloEngineTest.kt` + `scripts/test-rating.js`

### [x] **Fase 2 — Desktop: motor + IndexedDB**
- [x] `js/rating/idb.js` — wrapper IndexedDB nativo, sin dependencias externas
- [x] `js/rating/elo-engine.js` — motor ELO idéntico al Kotlin (mismo `ratings.json`)
- [x] `js/rating/rating-store.js` — CRUD sobre `bchess-rating` DB
- [x] `js/rating/rating-service.js` — `recordGame`, `getRating`, `recalibrate`, `exportImport`
- [x] `js/rating/legacy-migration.js` — migrar historial PGN existente a nuevo esquema
- [x] IndexedDB `bchess-rating` con object stores: `profiles`, `modalities`, `matches`, `rating_history`
- [x] Migrar `window.ratingActual` / `window.opponentRating` a `rating-service.getRating()`

### [ ] **Fase 3 — Desktop: enganche y UI**
- [ ] `app.js`: enganchar `saveGameRecord` al rating (llamar a `rating-service.recordGame` después de guardar partida)
- [ ] `profile.js` + `index.html` + CSS: misma UI de estados (`uncalibrated`/`provisional`/`official`), σ, barra de calibración, techo y Puntaje Global
- [ ] Añadir presets clásicos `30+0`, `60+0`, `90+30` (hoy no existen en Desktop)
- [ ] `profile.js.renderProfileRating` usar rating real de IndexedDB, no `"—"`

### [ ] **Fase 3.5 — Emparejamiento QR (P2P + LAN)**
- [ ] Vendorizar `qrcode.min.js` y `jsQR.min.js` en `js/vendor/`
- [ ] `js/pairing/qr-payload.js` — mismo parser `bchess://pair` que Android
- [ ] `js/pairing/qr-scanner.js` — `getUserMedia` + canvas + `jsQR`; fallback a código manual
- [ ] `app.js`: QR también en LAN, y el escáner pasa a cámara en vivo
- [ ] `electron-main.js`: permitir `media` en `setPermissionRequestHandler`
- [ ] `service-worker.js`: añadir los JS nuevos y subir `VERSION`
- [ ] Compatibilidad: QR antiguo con código corto `A7K9M2` → P2P

### [ ] **Fase 4 — Desktop: calibración multi-método**
- [ ] Igual que Android: `PerformanceRating`, `PuzzleAssessment`, ensemble `1/σ²`, techo dinámico
- [ ] Misma lógica de reglas que Android (ver sección 1 del .md Android)

### [ ] **Fase 5 — Desktop: export/import .bchess y cuenta**
- [ ] Igual que Android: `BchessExport`-style AES-256-GCM + HKDF sobre archivo .bchess
- [ ] Usar `electron.dialog` SAF o `remote` para archivos; backups rotativos (máx. 5)
- [ ] Borrar cuenta con confirmación `ELIMINAR` (IndexedDB + preferencias + archivos userData)

### [ ] **Fase 6 — Opcional (si se solicita)**
- [ ] Ed25519 + firmas de partida, compatibilidad total P2P
- [ ] Proxy Lichess o importación manual username

---

## 3. Contratos compartidos (mismo archivo o idéntico en ambos proyectos)

| Archivo | Descripción |
|---|---|
| `ratings.json` | Configuración: `modos`, `sigma_comun`, `sigma_modo`, `techo_maximo`, `calibration_delta`, `k_factor`, `config_hash` |
| `rating_vectors.json` | Vectores por modo/clasificación; mismo contenido en Android y Desktop |
| `config_hash` | SHA-256 de `ratings.json`; se graba al inicio y se compara en export/import |
| `bchess://pair` | Esquema URI para QR; mismo parser Kotlin/JS |

---

## 4. Estado por fase (actualizar al cerrar cada fase)

| Fase | Completado | Comentarios |
|---|---|---|
| 0 | ✅ | Documentos creados en ambos proyectos |
| 1 | ✅ | ratings.json, rating_vectors.json, sync-ratings.js, config_hash |
| 2 | ✅ | Android: KSP+Room + vectores; Desktop: idb.js + elo-engine.js |
| 3 | ✅ | Desktop: enganche app.js↔rating-service + Rating UI profile.js |
| 3.5 | ✅ | Emparejamiento QR (Fase transversal, P2P + LAN + BT) |
| 4 | ✅ | Calibración multi-método + ensemble 1/σ² + techo dinámico |
| 5 | ✅ | Export/import .bchess AES-256-GCM + HKDF + borrado de cuenta |
| 6 | ✅ | Desktop espejo (IndexedDB completo + motor idéntico) |
| 7 | ✅ | Opcional: Ed25519, firmas de partida, compatibilidad P2P |

---

## 5. Build y verificación (2026-12-04)

- ✅ `npm install --legacy-peer-deps` ejecutado
- ✅ Dependencias QR instaladas: `jsqr`, `qrcode`
- ✅ Vendorizados: `js/vendor/qrcode.min.js`, `js/vendor/jsQR.min.js` (offline, sin CDN)
- ✅ Permiso de cámara (`media`) habilitado en `electron-main.js`
- ✅ Escáner QR real implementado en `app.js` (`getUserMedia` + `jsQR`, fallback a archivo)
- ✅ `js/pairing/qr-payload.js` y `js/pairing/qr-scanner.js` creados y cargados en `index.html`
- ✅ `service-worker.js`: VERSION subida a v2.2.80, nuevos JS en CORE
- ✅ Sintaxis JS verificada con `node --check` (todos los módulos OK)
- ✅ Prueba funcional: motor ELO, parser QR, Ed25519 y ciclo export/import `.bchess` (passphrase correcta e incorrecta)
- ✅ **BUILD generado**: `INSTALADOR/B-Chess-Desktop-2.2.79-Setup.exe` (91 MB) + `win-unpacked/B-Chess Desktop.exe`
- ✅ Artefactos verificados dentro del ASAR (qrcode, jsQR, elo-engine, ed25519, ratings.json)
- ✅ App arrancada y cerrada correctamente en prueba de humo

### Artefactos de salida
| Archivo | Tamaño |
|---|---|
| `INSTALADOR/B-Chess-Desktop-2.2.79-Setup.exe` | ~91 MB |
| `INSTALADOR/win-unpacked/B-Chess Desktop.exe` | ~189 MB |
| `INSTALADOR/latest.yml` + `.blockmap` | auto-update |

### Comandos para regenerar
```
cd B-Chess-Desktop
npm install --legacy-peer-deps
npm run build:raw      # instalador sin publicar
npm start              # arrancar desde código
```

---

## 6. Estado de build (2026-12-04)

- ✅ 
pm install OK; dependencias QR (jsqr, qrcode) instaladas y vendorizadas en js/vendor/
- ✅ Permiso de cámara (`media`) en electron-main.js
- ✅ Escáner QR real (getUserMedia + jsQR, con fallback a archivo)
- ✅ Parser bchess://pair compartido (js/pairing/qr-payload.js, qr-scanner.js)
- ✅ Módulo Lichess API (js/lichess.js): evaluación/apertura/puzzle, best-effort con fallback a Stockfish
- ✅ Aviso flotante de calibración completada (solo 1-2 veces; ELO oculto hasta completar calibración silenciosa)
- ✅ `B-Chess-Desktop-2.2.81-Setup.exe` generado (91 MB) y arranque verificado
- ⚠️ Release/publish a GitHub bloqueado: no hay token GH_TOKEN/credenciales en este entorno

## 7. Aviso de calibracion silenciosa (2026-12-04)

- ELO oculto hasta completar calibracion (>=10 partidas). Muestra solo  calibrando... sin revelar cifra.
- Al completarse, aparece aviso flotante (toast) en el perfil con el ELO asignado.
- El aviso se muestra como maximo 2 veces (controlado en localStorage bchess-calibration-notice-count).
- Estilos en css/settings_redesign.css (.calibration-toast).
- Lichess API integrado como analisis opcional (js/lichess.js).
- Desktop 2.2.81 compilado y verificado.
