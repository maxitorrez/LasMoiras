# Las Moiras - registro de caidas de Cloto para el vigilante (arrancar.ps1).
# Start-Process trunca cloto.err.log en cada arranque: antes de relanzar, el vigilante copia el error
# y el codigo de salida del proceso anterior a un historial que solo crece (con rotacion por tope).
# Archivo solo ASCII a proposito: PowerShell 5.1 lee los .ps1 sin BOM como ANSI.

$script:o = [char]0x00F3   # o con tilde, para "codigo" en el texto que se escribe

function Get-FinProceso($Proceso) {
    if ($null -eq $Proceso) { return 'sin proceso previo' }
    if (-not $Proceso.HasExited) { return "pid $($Proceso.Id), sigue vivo" }
    $c = $Proceso.ExitCode
    if ($null -eq $c) { return "pid $($Proceso.Id), c$($script:o)digo desconocido" }
    $hex = '0x{0:X8}' -f ([int64]$c -band 0xFFFFFFFF)
    return "pid $($Proceso.Id), c$($script:o)digo $c ($hex)"
}

function Add-HistorialError {
    param(
        [Parameter(Mandatory)] [string]$ErrLog,
        [Parameter(Mandatory)] [string]$Historial,
        [Parameter(Mandatory)] [string]$Encabezado,
        [int64]$TopeBytes = 5MB
    )
    if ((Test-Path -LiteralPath $Historial) -and (Get-Item -LiteralPath $Historial).Length -gt $TopeBytes) {
        Move-Item -LiteralPath $Historial -Destination "$Historial.1" -Force
    }
    $texto = $null
    if (Test-Path -LiteralPath $ErrLog) { $texto = Get-Content -LiteralPath $ErrLog -Raw -Encoding UTF8 -ErrorAction SilentlyContinue }
    if ([string]::IsNullOrWhiteSpace($texto)) { $texto = '(sin salida de error)' }
    $bloque = "=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $Encabezado ===`r`n$($texto.TrimEnd())`r`n"
    $bloque | Out-File -LiteralPath $Historial -Append -Encoding utf8
}
