/*
 * B-Chess Desktop · construye el instalador con el logo incrustado en el .exe
 * Pasos:
 *   1. Limpia dist/ e INSTALADOR/ (sin versiones viejas acumuladas)
 *   2. electron-builder --dir        → genera dist/win-unpacked (sin firmar ni winCodeSign)
 *   3. rcedit sobre el .exe          → icono del logo + metadatos (producto, versión)
 *   4. electron-builder --prepackaged → empaqueta el instalador NSIS ya con el exe editado
 *   5. Copia el instalador a INSTALADOR/ (única versión, sin residuos)
 * El paso 3 es necesario porque signAndEditExecutable:false evita el winCodeSign
 * (falla en PCs sin privilegios de symlink) pero además congela el icono de Electron.
 */
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { rcedit } = require('rcedit');

const pkg = require(path.join('..', 'package.json'));
const version = pkg.version;
const vParts = version.split('.');
while (vParts.length < 4) vParts.push('0');
const fileVersion = vParts.slice(0, 4).join('.');

function run(cmd) {
  console.log('> ' + cmd);
  execSync(cmd, { stdio: 'inherit' });
}

// Firma de codigo OPCIONAL. No se incluye ninguna clave/certificado en el repo.
// Si WIN_CSC_LINK (o CSC_LINK) apunta a un .pfx, electron-builder firma;
// contrasena por WIN_CSC_KEY_PASSWORD (o CSC_KEY_PASSWORD).
// Un certificado self-signed no da confianza publica; hace falta una CA confiable.
const hasCodeSigningCertificate = Boolean(process.env.WIN_CSC_LINK || process.env.CSC_LINK);
const signingArgs = hasCodeSigningCertificate
  ? ' --config.win.signAndEditExecutable=true --config.win.signExecutable=true'
  : '';
if (hasCodeSigningCertificate) {
  console.log('> firma de codigo: certificado detectado por entorno; se activa electron-builder signing');
} else {
  console.log('> firma de codigo: no hay WIN_CSC_LINK/CSC_LINK; build sin firmar');
}

(async function main() {
  console.log('> limpiando INSTALADOR/ (sin acumulación)');
  if (fs.existsSync('INSTALADOR')) try { fs.rmSync('INSTALADOR', { recursive: true, force: true }); } catch (e) { console.log('> INSTALADOR bloqueado, se mantiene'); }
  fs.mkdirSync('INSTALADOR', { recursive: true });

  run('npx electron-builder --win --x64 --dir --publish never' + signingArgs);

  // electron-updater NECESITA este archivo en resources/ con, al menos, el
  // nombre del caché de actualizaciones; si falta, toda descarga falla en silencio.
  var resourcesDir = path.join('INSTALADOR', 'win-unpacked', 'resources');
  var appUpdateYml = path.join(resourcesDir, 'app-update.yml');
  var appUpdateContent = 'provider: github\nowner: ElalChico\nrepo: B-Chess-Desktop\ncurrentVersion: ' + version + '\nupdaterCacheDirName: b-chess-desktop-updater\n';
  try {
    if (!fs.existsSync(resourcesDir)) fs.mkdirSync(resourcesDir, { recursive: true });
    fs.writeFileSync(appUpdateYml, appUpdateContent, 'utf8');
    console.log('> app-update.yml escrito en', appUpdateYml);
  } catch (e) {
    console.error('> NO se pudo escribir app-update.yml:', (e && e.message) || e);
    process.exit(1);
  }

  const exe = path.join('INSTALADOR', 'win-unpacked', 'B-Chess Desktop.exe');
  await rcedit(exe, {
    icon: path.join('icono.ico'),
    'file-version': fileVersion,
    'product-version': version,
    'version-string': {
      ProductName: 'B-Chess Desktop',
      FileDescription: 'B-Chess Desktop',
      CompanyName: 'Elal Chico',
      LegalCopyright: 'MIT',
      InternalName: 'b-chess-desktop',
      OriginalFilename: 'B-Chess Desktop.exe',
      ProductVersion: version
    }
  });
  console.log('> icono y metadatos incrustados en', exe);

  run('npx electron-builder --prepackaged "' + path.join('INSTALADOR', 'win-unpacked') + '" --win nsis --x64 --publish never' + signingArgs);

  // El nombre del instalador lleva la versión: B-Chess-Desktop-2.2.25-Setup.exe
  var installerName = 'B-Chess-Desktop-' + version + '-Setup.exe';
  // Los artefactos necesarios en INSTALADOR/
  const artifacts = [installerName, 'latest.yml'];
  for (var i = 0; i < artifacts.length; i++) {
    var src = path.join('INSTALADOR', artifacts[i]);
    if (!fs.existsSync(src)) {
      console.error('> ERROR: no se encontró', src, '— el instalador no está en INSTALADOR/');
      process.exit(1);
    }
    console.log('> artefacto encontrado:', artifacts[i]);
  }
  // .blockmap se genera pero NO se sube al release (solo para delta updates locales)
  if (fs.existsSync(path.join('INSTALADOR', installerName + '.blockmap'))) {
    console.log('> blockmap generado (no se publica):', installerName + '.blockmap');
  }
  console.log('> instalador ya en INSTALADOR/ (limpio y único)');

  // Alias de nombre fijo: el badge y el botón "Descarga directa" del README
  // apuntan a /releases/latest/download/B-Chess-Desktop-Setup.exe, un nombre
  // SIN versión. Sin este alias esos enlaces devuelven 404 en cada release
  // nueva, porque el artefacto real se llama B-Chess-Desktop-<version>-Setup.exe.
  var aliasName = 'B-Chess-Desktop-Setup.exe';
  var aliasSrc = path.join('INSTALADOR', installerName);
  var aliasDst = path.join('INSTALADOR', aliasName);
  try {
    fs.copyFileSync(aliasSrc, aliasDst);
    var aliasSize = fs.statSync(aliasDst).size;
    var srcSize = fs.statSync(aliasSrc).size;
    if (aliasSize !== srcSize) {
      console.error('> ERROR: el alias no coincide con el instalador original');
      process.exit(1);
    }
    console.log('> alias de nombre fijo creado:', aliasName, '(' + Math.round(aliasSize / 1048576) + ' MB)');
  } catch (e) {
    console.error('> NO se pudo crear el alias', aliasName + ':', (e && e.message) || e);
    process.exit(1);
  }

  // Recordatorio: el .blockmap SÍ debe subirse a la release (lo consume
  // electron-updater para las actualizaciones delta).
  console.log('> recuerda subir a la release: ' + installerName + ', ' + aliasName + ', latest.yml y ' + installerName + '.blockmap');

  // Verificación final: app-update.yml debe estar también en el win-unpacked empaquetado
  if (!fs.existsSync(path.join('INSTALADOR', 'win-unpacked', 'resources', 'app-update.yml'))) {
    console.error('> ERROR: falta resources/app-update.yml en win-unpacked; el auto-update no funcionaría');
    process.exit(1);
  }
  console.log('> verificación: resources/app-update.yml presente');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});




