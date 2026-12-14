# Las Moiras — arranque y vigilancia de Cloto en la PC (paso 4b de E6).
# Mantiene vivo Cloto (127.0.0.1:5330) sin ventanas; revisa cada 10 s con /api/v1/salud y lo relanza si falta.
# Lo abre el acceso «LasMoiras.lnk» del Inicio de Windows (crearlo con instalar-inicio.ps1).
# Uso:  powershell -File arrancar.ps1             (vigila; una sola instancia)
#       powershell -File arrancar.ps1 -Detener    (apaga Cloto y el vigilante)
#       powershell -File arrancar.ps1 -Estado     (muestra si están vivos)
param([switch]$Detener, [switch]$Estado)

$cloto    = Split-Path -Parent $PSScriptRoot | Join-Path -ChildPath 'cloto'
$main     = Join-Path $cloto 'src\main.js'
$datos    = Join-Path $env:LOCALAPPDATA 'LasMoiras'
$registro = Join-Path $datos 'arranque.log'
$errLog   = Join-Path $datos 'cloto.err.log'
$historial = Join-Path $datos 'cloto.err.historial.log'
New-Item -ItemType Directory -Force $datos | Out-Null
. (Join-Path $PSScriptRoot 'caidas.ps1')

function Write-Registro([string]$texto) {
    "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $texto" | Out-File -FilePath $registro -Append -Encoding utf8
}
# Solo procesos de Las Moiras, reconocidos por su línea de comandos completa (nunca «node» a secas:
# en esta PC también corren HADES y PanelAres).
function Get-Cloto {
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine -like "*$main*" }
}
function Get-Vigilante {
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" |
        Where-Object { $_.CommandLine -and $_.CommandLine -like '*LasMoiras*pc*arrancar.ps1*' -and $_.CommandLine -notlike '*-Detener*' -and $_.CommandLine -notlike '*-Estado*' -and $_.ProcessId -ne $PID }
}
function Test-Salud {
    try {
        $r = Invoke-WebRequest -Uri 'http://127.0.0.1:5330/api/v1/salud' -UseBasicParsing -TimeoutSec 3
        return $r.StatusCode -eq 200 -and $r.Content -like '*"ok":true*'
    } catch { return $false }
}

if ($Estado) {
    "Vigilante: " + $(if (Get-Vigilante) { 'vivo' } else { 'apagado' })
    "Cloto:     " + $(if (Test-Salud) { 'responde en 127.0.0.1:5330' } elseif (Get-Cloto) { 'proceso vivo pero no responde' } else { 'apagado' })
    exit
}

if ($Detener) {
    $mios = @(Get-Vigilante) + @(Get-Cloto)
    # /T: con Cloto cae también su muestreador de PowerShell
    foreach ($m in $mios) { & taskkill /PID $m.ProcessId /T /F 2>$null | Out-Null }
    Write-Registro "detenido ($($mios.Count) procesos)"
    "Detenido: $($mios.Count) procesos."
    exit
}

# Una sola instancia del vigilante.
$mutex = New-Object System.Threading.Mutex($false, 'Local\LasMoirasArranque')
if (-not $mutex.WaitOne(0)) { exit }
Write-Registro "vigilante iniciado (pid $PID)"

$fallos = 0
$p = $null        # el Cloto que lanzó este vigilante (con su manija, para leer el código de salida)
while ($true) {
    if (Test-Salud) {
        $fallos = 0
    } else {
        $fallos++
        # Proceso vivo pero sin responder 3 vueltas seguidas (30 s): colgado, se reinicia.
        $vivo = @(Get-Cloto)
        $motivo = ''
        if ($vivo.Count -gt 0 -and $fallos -ge 3) {
            foreach ($m in $vivo) { & taskkill /PID $m.ProcessId /T /F 2>$null | Out-Null }
            Write-Registro "Cloto no respondía: reiniciado"
            $motivo = 'matado por el vigilante (no respondía); '
            $vivo = @()
        }
        if ($vivo.Count -eq 0) {
            # Antes de relanzar: Start-Process trunca cloto.err.log, así que se guarda la causa de la caída.
            $hayError = (Test-Path $errLog) -and (Get-Item $errLog).Length -gt 0
            if ($p -or $hayError) {
                if ($p) { $p.WaitForExit(2000) | Out-Null }
                $fin = $motivo + (Get-FinProceso $p)
                Write-Registro "Cloto terminó: $fin"
                try { Add-HistorialError -ErrLog $errLog -Historial $historial -Encabezado $fin } catch { Write-Registro "no se pudo guardar el historial: $_" }
            }
            # Token de los hooks desde la variable de usuario (el vigilante pudo arrancar antes de crearla)
            $env:LASMOIRAS_HOOK_TOKEN = [Environment]::GetEnvironmentVariable('LASMOIRAS_HOOK_TOKEN', 'User')
            $p = Start-Process node -ArgumentList "`"$main`"" -WorkingDirectory $cloto -WindowStyle Hidden -PassThru `
                -RedirectStandardOutput (Join-Path $datos 'cloto.log') -RedirectStandardError $errLog
            $null = $p.Handle   # sin esto, ExitCode queda vacío al terminar
            Write-Registro "Cloto iniciado (pid $($p.Id))"
            $fallos = 0
        }
    }
    Start-Sleep -Seconds 10
}
