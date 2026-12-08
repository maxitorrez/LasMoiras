# Las Moiras — crea (o quita con -Quitar) el acceso «LasMoiras.lnk» en el Inicio de Windows.
# El acceso abre arrancar.ps1 sin ventana. No toca ningún otro acceso del Inicio.
param([switch]$Quitar)

$inicio = [Environment]::GetFolderPath('Startup')
$lnk = Join-Path $inicio 'LasMoiras.lnk'

if ($Quitar) {
    if (Test-Path $lnk) { Remove-Item $lnk; "Quitado: $lnk" } else { "No estaba: $lnk" }
    exit
}

$script = Join-Path $PSScriptRoot 'arrancar.ps1'
$ws = New-Object -ComObject WScript.Shell
$a = $ws.CreateShortcut($lnk)
$a.TargetPath = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$a.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$a.WorkingDirectory = $PSScriptRoot
$a.WindowStyle = 7
$a.Description = 'Las Moiras: arranca y vigila Cloto (127.0.0.1:5330)'
$a.Save()
"Creado: $lnk"
