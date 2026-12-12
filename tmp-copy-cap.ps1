$src = 'C:\Users\elalc\AppData\Local\Temp\opencode\bchess-cap'
$dst = 'D:\archivos\elalc_backup_priority\B-Chess-Desktop\tablet-apk'
Write-Host "origen: $src"
Write-Host "destino: $dst"
robocopy $src $dst /E /XF *.log /XD node_modules .gradle build app\build android-old android-bak-254 www | Out-Null
Write-Host "robocopy exit: $LASTEXITCODE (0/1 = ok)"
New-Item -ItemType Directory -Force -Path (Join-Path $dst 'www') | Out-Null
Set-Content -Path (Join-Path $dst 'www\README.txt') -Value 'La carpeta www/ se regenera sincronizando la web del repo Desktop (ver docs/tablet-apk.md). En tiempo de ejecucion la APK carga la web en vivo via server.url.' -Encoding UTF8
Write-Host "estructura:"
Get-ChildItem $dst | Select-Object -ExpandProperty Name
