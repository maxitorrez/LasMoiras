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
$props = 'ProcessId', 'ParentProcessId', 'Name', 'SessionId', 'CommandLine', 'ExecutablePath', 'CreationDate'
function Uno([int]$id) { Get-CimInstance Win32_Process -Filter "ProcessId=$id" -Property $props }

# R10-1 / R10-4 (revision T-27): una foto de todos los procesos para conocer padre e hijos directos, y los
# duenos de los puertos del ecosistema (HADES 5190, PanelAres 5320, Cloto 5330, Headroom 8787).
function Foto {
  $f = @{ porPid = @{}; hijos = @{}; escucha = @{} }
  foreach ($w in @(Get-CimInstance Win32_Process -Property $props)) {
    $f.porPid[[int]$w.ProcessId] = $w
    $pp = [int]$w.ParentProcessId
    if (-not $f.hijos.ContainsKey($pp)) { $f.hijos[$pp] = New-Object System.Collections.ArrayList }
    [void]$f.hijos[$pp].Add($w)
  }
  try { foreach ($c in @(Get-NetTCPConnection -State Listen -LocalPort 5190, 5320, 5330, 8787 -ErrorAction Stop)) { $f.escucha[[int]$c.OwningProcess] = $true } } catch { }
  $f
}
function Ligero($w, $foto) {
  [ordered]@{ pid = [int]$w.ProcessId; nombre = [string]$w.Name; sesion = [int]$w.SessionId; cmd = $w.CommandLine; ruta = $w.ExecutablePath; escucha = [bool]$foto.escucha[[int]$w.ProcessId] }
}
function Datos($w, $foto) {
  $d = Ligero $w $foto
  $d.inicio = (Inicio $w)
  # Padre e hijos directos; un pid de padre reutilizado (padre mas nuevo que el hijo) no cuenta
  $fam = @()
  $padre = $foto.porPid[[int]$w.ParentProcessId]
  if ($null -ne $padre -and [int]$padre.ProcessId -ne [int]$w.ProcessId -and $null -ne $padre.CreationDate -and $null -ne $w.CreationDate -and $padre.CreationDate -le $w.CreationDate) { $fam += [pscustomobject](Ligero $padre $foto) }
  $hs = $foto.hijos[[int]$w.ProcessId]
  if ($null -ne $hs) { foreach ($h in $hs) { if ([int]$h.ProcessId -ne [int]$w.ProcessId -and $null -ne $h.CreationDate -and $null -ne $w.CreationDate -and $h.CreationDate -ge $w.CreationDate) { $fam += [pscustomobject](Ligero $h $foto) } } }
  $d.familia = @($fam)
  $d
}

function Lista {
  $perf = @(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property Name, IDProcess, PercentProcessorTime, WorkingSetPrivate |
    Where-Object { $_.IDProcess -gt 0 -and $_.Name -ne '_Total' -and $_.Name -ne 'Idle' })
  $sel = @($perf | Sort-Object PercentProcessorTime -Descending | Select-Object -First 5) + @($perf | Sort-Object WorkingSetPrivate -Descending | Select-Object -First 5)
  $porId = @{}
  foreach ($p in $sel) { $porId[[int]$p.IDProcess] = $p }
  $foto = Foto
  $lista = @()
  foreach ($id in $porId.Keys) {
    $w = $foto.porPid[$id]; if ($null -eq $w) { continue }   # termino entre las dos lecturas
    $p = $porId[$id]
    $d = Datos $w $foto
    $d.cpu = [math]::Round([double]$p.PercentProcessorTime / $cpus, 1)
    $d.ram = [long]$p.WorkingSetPrivate
    $lista += [pscustomobject]$d
  }
  ConvertTo-Json -Compress -Depth 5 -InputObject ([ordered]@{ ok = $true; lista = @($lista) })
}

# Ver todos: los procesos de las sesiones de usuario (la sesion 0, servicios y sistema, no se lista)
function Todos {
  $perf = @{}
  foreach ($p in @(Get-CimInstance Win32_PerfFormattedData_PerfProc_Process -Property Name, IDProcess, PercentProcessorTime, WorkingSetPrivate)) {
    if ($p.IDProcess -gt 0 -and $p.Name -ne '_Total') { $perf[[int]$p.IDProcess] = $p }
  }
  $lista = @()
  $foto = Foto
  foreach ($w in @($foto.porPid.Values | Where-Object { $_.SessionId -ne 0 })) {
    $p = $perf[[int]$w.ProcessId]; if ($null -eq $p) { continue }
    $d = Datos $w $foto
    $d.cpu = [math]::Round([double]$p.PercentProcessorTime / $cpus, 1)
    $d.ram = [long]$p.WorkingSetPrivate
    $lista += [pscustomobject]$d
  }
  ConvertTo-Json -Compress -Depth 5 -InputObject ([ordered]@{ ok = $true; lista = @($lista) })
}

while ($null -ne ($linea = [Console]::In.ReadLine())) {
  try {
    if ($linea -eq 'procesos') {
      Responder (Lista)
    } elseif ($linea -eq 'todos') {
      Responder (Todos)
    } elseif ($linea -match '^info (\d{1,7})$') {
      $id = [int]$Matches[1]
      $foto = Foto
      $w = $foto.porPid[$id]
      if ($null -eq $w) { Responder '{"ok":true,"existe":false}' }
      else { $d = Datos $w $foto; $d.ok = $true; $d.existe = $true; Responder (ConvertTo-Json -Compress -Depth 4 -InputObject $d) }
    } elseif ($linea -match '^cerrar (\d{1,7}) (\d{1,20})$') {
      $id = [int]$Matches[1]; $inicio = $Matches[2]
      # R10-6: se abre el handle ANTES de comprobar el inicio y se cierra por ese mismo handle: mientras el
      # handle esta abierto Windows no reutiliza el pid.
      $p = $null
      try { $p = Get-Process -Id $id -ErrorAction Stop } catch { }
      if ($null -eq $p) { Responder '{"ok":false,"error":"no-existe"}' }
      else {
        try {
          $null = $p.Handle
          $w = Uno $id
          if ($null -eq $w) { Responder '{"ok":false,"error":"no-existe"}' }
          elseif ((Inicio $w) -ne $inicio) { Responder '{"ok":false,"error":"cambio"}' }
          else { $p.Kill(); Responder '{"ok":true}' }
        } catch {
          $e = $_.Exception
          while ($null -ne $e -and -not ($e -is [System.ComponentModel.Win32Exception])) { $e = $e.InnerException }
          if ($null -ne $e) { Responder '{"ok":false,"error":"sin-permiso"}' } else { Responder '{"ok":false,"error":"fallo-pc"}' }
        } finally { $p.Dispose() }
      }
    } else {
      Responder '{"ok":false,"error":"orden desconocida"}'
    }
  } catch {
    # Codigo fijo (ASCII); nunca el texto de la excepcion: podria romper el JSON.
    Responder '{"ok":false,"error":"fallo-pc"}'
  }
}
