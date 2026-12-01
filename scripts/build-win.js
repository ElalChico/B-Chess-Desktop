/*
 * B-Chess Desktop Â· construye el instalador con el logo incrustado en el .exe
 * Pasos:
 *   1. Limpia dist/ e INSTALADOR/ (sin versiones viejas acumuladas)
 *   2. electron-builder --dir        â†’ genera dist/win-unpacked (sin firmar ni winCodeSign)
 *   3. rcedit sobre el .exe          â†’ icono del logo + metadatos (producto, versiÃ³n)
 *   4. electron-builder --prepackaged â†’ empaqueta el instalador NSIS ya con el exe editado
 *   5. Copia el instalador a INSTALADOR/ (Ãºnica versiÃ³n, sin residuos)
 * El paso 3 es necesario porque signAndEditExecutable:false evita el winCodeSign
 * (falla en PCs sin privilegios de symlink) pero ademÃ¡s congela el icono de Electron.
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

(async function main() {
  console.log('> limpiando INSTALADOR/ (sin acumulaciÃ³n)');
  if (fs.existsSync('INSTALADOR')) try { fs.rmSync('INSTALADOR', { recursive: true, force: true }); } catch (e) { console.log('> INSTALADOR bloqueado, se mantiene'); }
  fs.mkdirSync('INSTALADOR', { recursive: true });

  run('npx electron-builder --win --x64 --dir --publish never');

  // electron-updater NECESITA este archivo en resources/ con, al menos, el
  // nombre del cachÃ© de actualizaciones; si falta, toda descarga falla en silencio.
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

  run('npx electron-builder --prepackaged "' + path.join('INSTALADOR', 'win-unpacked') + '" --win nsis --x64 --publish never');

  // El nombre del instalador lleva la versiÃ³n: B-Chess-Desktop-2.2.25-Setup.exe
  var installerName = 'B-Chess-Desktop-' + version + '-Setup.exe';
  // Los artefactos se generan en INSTALADOR/ (output directory)
  const artifacts = [installerName, installerName + '.blockmap', 'latest.yml'];
  for (var i = 0; i < artifacts.length; i++) {
    var src = path.join('INSTALADOR', artifacts[i]);
    if (!fs.existsSync(src)) {
      console.error('> ERROR: no se encontrÃ³', src, 'â€” el instalador no estÃ¡ en INSTALADOR/');
      process.exit(1);
    }
    // Files are already in INSTALADOR/, no copy needed
    console.log('> artefacto encontrado:', artifacts[i]);
  }
  console.log('> instalador ya en INSTALADOR/ (limpio y Ãºnico)');

  // VerificaciÃ³n final: app-update.yml debe estar tambiÃ©n en el win-unpacked empaquetado
  if (!fs.existsSync(path.join('INSTALADOR', 'win-unpacked', 'resources', 'app-update.yml'))) {
    console.error('> ERROR: falta resources/app-update.yml en win-unpacked; el auto-update no funcionarÃ­a');
    process.exit(1);
  }
  console.log('> verificaciÃ³n: resources/app-update.yml presente');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});




