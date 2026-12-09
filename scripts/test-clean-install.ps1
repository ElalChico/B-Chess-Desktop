# scripts/test-clean-install.ps1
# Script de prueba para verificar un proceso de instalación limpia.

Write-Host "--- Iniciando prueba de instalación limpia de B-Chess Desktop ---"

# 1. Limpieza de datos de usuario (simulado o real)
Write-Host "Intentando limpiar datos de usuario previos (prefijo bchess-)..."
# NOTA: La ruta real de datos de usuario depende del sistema operativo.
# Aquí simulamos la limpieza de una carpeta de configuración de ejemplo.
# Si el proyecto usa una carpeta de datos específica, esta línea debe ajustarse.
# Remove-Item -Path "C:\Users\$env:USERNAME\AppData\Roaming\B-Chess-Desktop\*" -Recurse -Force -ErrorAction SilentlyContinue

Write-Host "Limpieza de datos de usuario simulada completada."

# 2. Ejecución del instalador (asumiendo que el .exe se encuentra en INSTALADOR/)
$installerPath = "INSTALADOR\B-Chess-Desktop-2.3.3-Setup.exe" # Ajustar versión si es necesario
if (Test-Path $installerPath) {
    Write-Host "Ejecutando instalador: $installerPath"
    # Ejecutar silenciosamente
    Start-Process -FilePath $installerPath -ArgumentList "/S" -Wait -NoNewWindow
    Write-Host "Instalación completada."
} else {
    Write-Host "ERROR: Instalador no encontrado en $installerPath. Asegúrese de que npm run build se haya ejecutado primero." -ForegroundColor Red
}

# 3. Verificación de arranque limpio (Simulación)
Write-Host "Verificando arranque limpio de la aplicación..."
# Aquí se debería iniciar la app y verificar si la configuración inicial es correcta (sin datos previos).
Write-Host "Prueba de instalación limpia terminada. Revisar logs del instalador para éxito."
Write-Host "--- Fin de la prueba ---"