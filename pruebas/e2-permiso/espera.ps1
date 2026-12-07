# Prueba E2: ¿la terminal muestra el permiso mientras el hook PermissionRequest espera?
# El hook anota la hora de inicio, espera 20 s sin decidir y anota la hora de fin.
$log = Join-Path $PSScriptRoot 'espera.log'
$entrada = [Console]::In.ReadToEnd()
Add-Content -Path $log -Value ("{0:HH:mm:ss.fff} inicio" -f (Get-Date)) -Encoding utf8
Start-Sleep -Seconds 20
Add-Content -Path $log -Value ("{0:HH:mm:ss.fff} fin (sin decisión)" -f (Get-Date)) -Encoding utf8
