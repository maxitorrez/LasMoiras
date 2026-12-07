# Las Moiras — muestreador de GPU y red. Proceso permanente: una línea JSON cada ~2 s.
# Usa clases CIM de rendimiento (nombres no traducidos, a diferencia de Get-Counter en Windows en español).
$ErrorActionPreference = 'SilentlyContinue'
# Si Cloto (el padre) muere de golpe, este proceso no debe quedar huérfano
$padre = [int]$env:MOIRAS_PADRE
while ($true) {
  if ($padre -gt 0 -and -not (Get-Process -Id $padre -ErrorAction SilentlyContinue)) { exit 0 }
  $gpu = (Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -Filter "Name LIKE '%engtype_3D%'" |
          Measure-Object UtilizationPercentage -Sum).Sum
  $red = Get-CimInstance Win32_PerfFormattedData_Tcpip_NetworkInterface
  $rx = ($red | Measure-Object BytesReceivedPersec -Sum).Sum
  $tx = ($red | Measure-Object BytesSentPersec -Sum).Sum
  if ($null -eq $gpu) { $gpu = -1 }
  if ($null -eq $rx) { $rx = -1 }
  if ($null -eq $tx) { $tx = -1 }
  [Console]::Out.WriteLine('{"gpu":' + [int]$gpu + ',"rx":' + [long]$rx + ',"tx":' + [long]$tx + '}')
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 1500
}
