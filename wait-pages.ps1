$esperado = "69A3AA8B20278F1D9FEFAB33105EFAA495E9C02B7BA24E8C6FFC6F3E223DC09A"
for ($i = 1; $i -le 12; $i++) {
    try {
        $c = (Invoke-WebRequest -Uri ("https://elalchico.github.io/B-Chess-Desktop/update.json?t=" + $i) -UseBasicParsing -TimeoutSec 20).Content
        if ($c -match [regex]::Escape($esperado)) {
            Write-Output ("manifiesto nuevo en Pages (intento " + $i + ")")
            break
        } else {
            Write-Output ("intento " + $i + ": manifiesto viejo")
        }
    } catch {
        Write-Output ("intento " + $i + ": error")
    }
    Start-Sleep -Seconds 20
}