# APK tablet (B-Chess Tablet) — receta de build

## Qué es

Un contenedor **Capacitor** (`appId: com.bchess.desktop`, `appName: B-Chess Tablet`)
que abre la web en vivo con `server.url`:

- `capacitor.config.json` → `server.url = https://elalchico.github.io/B-Chess-Desktop/`
- Al abrir la APK **siempre ves la última versión web** (sin reinstalar).
- `www/` solo es respaldo sin conexión; el contenido "real" viene de GitHub Pages.
- Firmada con la **clave debug estándar de Android**
  (`%USERPROFILE%\.android\debug.keystore`, alias `androiddebugkey`, tienda `android`).
  SHA-256 del certificado: `e031e62b88c7132390d2b277b54285ebb7f51a825c2249be79f1faae0a5340d4`.
  Como la firma no cambia, Android **actualiza in-place** sin desinstalar.
  ⚠️ Si esa clave se regenera, la huella cambia y habrá que desinstalar una vez.

## Dónde vive el proyecto

**Fuente versionada (esta carpeta del repo):**

```
tablet-apk\
├─ capacitor.config.json
├─ package.json / package-lock.json
├─ www\                 (se regenera sincronizando la web de la raíz del repo)
└─ android\
   ├─ app\build.gradle  (versionCode / versionName manuales)
   └─ (crear local.properties con sdk.dir antes de compilar; no se versiona)
```

El proyecto de trabajo original sigue en
`C:\Users\elalc\AppData\Local\Temp\opencode\bchess-cap\` (con `node_modules`, cachés
de Gradle y la apk compilada); esta copia en el repo es la fuente reproducible a
partir de la cual se reconstruye (ver pasos abajo).

JDK: `D:\archivos\elalc_backup_priority\android-tools\jdk\jdk17`.
SDK: `D:\archivos\elalc_backup_priority\android-tools\android-sdk`.

## Salida (ruta exacta)

```
android\app\build\outputs\apk\debug\app-debug.apk
```

**No** buscar en `apk/release/` ni en la raíz del proyecto (el build incremental puede
dejarla en la ruta `debug/`; tras un `clean`, regenerarla con `assembleDebug`).

## Pasos para reconstruir (2.5.5+)

```powershell
# 0) Prepara el proyecto versionado (node_modules no se versiona)
cd tablet-apk
npm install

# 1) Refrescar www/ desde la raíz de este repo (la web)
# copiar: index.html, js/, css/, assets/, web/, manifest.json, service-worker.js, skins-catalog.json → www\
# y crear android\local.properties con:
#   sdk.dir=D\:\\archivos\\elalc_backup_priority\\android-tools\\android-sdk

# 2) server.url (una sola vez; ya está en capacitor.config.json)
#    server.url = https://elalchico.github.io/B-Chess-Desktop/

# 3) Subir versión en android\app\build.gradle: versionCode +1, versionName = nueva (p. ej. 256 / "2.5.6")

# 4) Sincronizar y compilar
npx cap sync android
$env:JAVA_HOME = 'D:\archivos\elalc_backup_priority\android-tools\jdk\jdk17'
cd android
.\gradlew.bat assembleDebug
# → app\build\outputs\apk\debug\app-debug.apk —— verificar firma con apksigner antes de subir

# 5) Subir a la release (mismo byte en dos nombres)
gh release upload v<X.Y.Z> app-debug.apk#B-Chess-Desktop-Tablet.apk --clobber   # ojo: gh usa el nombre del fichero; copiar antes con el nombre destino
gh release upload v<X.Y.Z> B-Chess-Desktop-Tablet.apk B-Chess-Desktop-Tablet-<X.Y.Z>.apk --clobber
```

## Verificación obligatoria post-build

```powershell
# firma (debe coincidir con la huella de arriba)
& $env:JAVA_HOME\bin\java.exe -jar android-sdk\build-tools\34.0.0\lib\apksigner.jar verify --print-certs app-debug.apk
# versión y config embebida
& android-sdk\build-tools\34.0.0\aapt.exe dump badging app-debug.apk | Select-String package:
#     → versionCode nuevo, versionName = X.Y.Z
# abrir el APK y comprobar que assets/capacitor.config.json trae server.url
```

## Notas

- `versionCode` **siempre** creciente: Android rechaza instalar una APK con
  `versionCode` menor o igual a la instalada.
- La web que carga la APK es la de GitHub Pages (`main`): para que la tablet vea un
  cambio hay que **publicar en `main`** (push), no basta con subir la APK.
- El intent de "versión vieja en la pantalla de actualización" no aplica aquí: con
  `server.url`, `js/update.js` detecta carga remota y no muestra pantalla de "nueva versión".
