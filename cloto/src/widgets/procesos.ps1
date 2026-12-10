# Las Moiras - ayudante de procesos (W4, widgets-v1 5b). Proceso permanente: una orden por linea en stdin,
# una linea JSON ASCII por respuesta. Solo ordenes fijas:
#   procesos                -> los 5 que mas CPU y los 5 que mas RAM usan (union, hasta 10)
#   info <pid>              -> datos de un proceso para decidir si se puede cerrar
#   cerrar <pid> <inicio>   -> lo cierra solo si ese pid sigue teniendo ese instante de inicio (pid no reutilizado)
# Al cerrarse stdin (Cloto murio) ReadLine devuelve null y el proceso termina: no queda huerfano.
$ErrorActionPreference = 'Stop'
$cpus = [Environment]::ProcessorCount

function Responder([string]$json) {
  $a = [regex]::Replace($json, '[^\x20-\x7E]', { param($m) '\u{0:x4}' -f [int][char]$m.Value })
  [Console]::Out.WriteLine($a); [Console]::Out.Flush()
}
function Inicio($w) { if ($null -eq $w.CreationDate) { return $null }; [string]$w.CreationDate.ToUniversalTime().Ticks }
function Datos($w) {
  [ordered]@{ pid = [int]$w.ProcessId; nombre = [string]$w.Name; sesion = [int]$w.SessionId; inicio = (Inicio $w); cmd = $w.CommandLine; ruta = $w.ExecutablePath }
}
function Uno([int]$id) { Get-CimInstance Win32_Process -Filter "ProcessId=$id" -Property ProcessId, Name, SessionId, CommandLine, ExecutablePath, CreationDate }

function Lista {
  $perf = @(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property Name, IDProcess, PercentProcessorTime, WorkingSetPrivate |
    Where-Object { $_.IDProcess -gt 0 -and $_.Name -ne '_Total' -and $_.Name -ne 'Idle' })
  $sel = @($perf | Sort-Object PercentProcessorTime -Descending | Select-Object -First 5) + @($perf | Sort-Object WorkingSetPrivate -Descending | Select-Object -First 5)
  $porId = @{}
  foreach ($p in $sel) { $porId[[int]$p.IDProcess] = $p }
  $filtro = ($porId.Keys | ForEach-Object { "ProcessId=$_" }) -join ' OR '
  $wmi = @{}
  if ($filtro) { foreach ($w in @(Get-CimInstance Win32_Process -Filter $filtro -Property ProcessId, Name, SessionId, CommandLine, ExecutablePath, CreationDate)) { $wmi[[int]$w.ProcessId] = $w } }
  $lista = @()
  foreach ($id in $porId.Keys) {
    $w = $wmi[$id]; if ($null -eq $w) { continue }   # termino entre las dos lecturas
    $p = $porId[$id]
    $d = Datos $w
    $d.cpu = [math]::Round([double]$p.PercentProcessorTime / $cpus, 1)
    $d.ram = [long]$p.WorkingSetPrivate
    $lista += [pscustomobject]$d
  }
  ConvertTo-Json -Compress -Depth 3 -InputObject ([ordered]@{ ok = $true; lista = @($lista) })
}

# Ver todos: los procesos de las sesiones de usuario (la sesion 0, servicios y sistema, no se lista)
function Todos {
  $perf = @{}
  foreach ($p in @(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property Name, IDProcess, PercentProcessorTime, WorkingSetPrivate)) {
    if ($p.IDProcess -gt 0 -and $p.Name -ne '_Total') { $perf[[int]$p.IDProcess] = $p }
  }
  $lista = @()
  foreach ($w in @(Get-CimInstance Win32_Process -Filter 'SessionId<>0' -Property ProcessId, Name, SessionId, CommandLine, ExecutablePath, CreationDate)) {
    $p = $perf[[int]$w.ProcessId]; if ($null -eq $p) { continue }
    $d = Datos $w
    $d.cpu = [math]::Round([double]$p.PercentProcessorTime / $cpus, 1)
    $d.ram = [long]$p.WorkingSetPrivate
    $lista += [pscustomobject]$d
  }
  ConvertTo-Json -Compress -Depth 3 -InputObject ([ordered]@{ ok = $true; lista = @($lista) })
}

while ($null -ne ($linea = [Console]::In.ReadLine())) {
  try {
    if ($linea -eq 'procesos') {
      Responder (Lista)
    } elseif ($linea -eq 'todos') {
      Responder (Todos)
    } elseif ($linea -match '^info (\d{1,7})$') {
      $w = Uno ([int]$Matches[1])
      if ($null -eq $w) { Responder '{"ok":true,"existe":false}' }
      else { $d = Datos $w; $d.ok = $true; $d.existe = $true; Responder (ConvertTo-Json -Compress -InputObject $d) }
    } elseif ($linea -match '^cerrar (\d{1,7}) (\d{1,20})$') {
      $id = [int]$Matches[1]; $inicio = $Matches[2]
      $w = Uno $id
      if ($null -eq $w) { Responder '{"ok":false,"error":"no-existe"}' }
      elseif ((Inicio $w) -ne $inicio) { Responder '{"ok":false,"error":"cambio"}' }
      else {
        try { Stop-Process -Id $id -Force; Responder '{"ok":true}' }
        catch {
          if ($_.Exception.InnerException -is [System.ComponentModel.Win32Exception]) { Responder '{"ok":false,"error":"sin-permiso"}' }
          else { Responder '{"ok":false,"error":"fallo-pc"}' }
        }
      }
    } else {
      Responder '{"ok":false,"error":"orden desconocida"}'
    }
  } catch {
    # Codigo fijo (ASCII); nunca el texto de la excepcion: podria romper el JSON.
    Responder '{"ok":false,"error":"fallo-pc"}'
  }
}
