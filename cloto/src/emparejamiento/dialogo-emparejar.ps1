# Las Moiras — VEN-001: confirmar un dispositivo nuevo. Imprime "permitir" o "rechazar".
# Los datos llegan por variables de entorno (nunca por la línea de comando ni interpolados en código).
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$nombre = $env:MOIRAS_NOMBRE
$codigo = $env:MOIRAS_CODIGO
$series = @($env:MOIRAS_SERIES -split ',' | Where-Object { $_ })
$plazo  = [int]$env:MOIRAS_PLAZO
if ($plazo -le 0) { $plazo = 120 }

$lana = [System.Drawing.ColorTranslator]::FromHtml('#E8DCC4')
$fondo = [System.Drawing.ColorTranslator]::FromHtml('#1B1714')
$tenue = [System.Drawing.ColorTranslator]::FromHtml('#B3A58F')
$alerta = [System.Drawing.ColorTranslator]::FromHtml('#E8836C')

$f = New-Object System.Windows.Forms.Form
$f.Text = 'Las Moiras — emparejar dispositivo'
$f.StartPosition = 'CenterScreen'; $f.TopMost = $true
$f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false; $f.MinimizeBox = $false
$f.ClientSize = New-Object System.Drawing.Size(460, 290)
$f.BackColor = $fondo; $f.ForeColor = $lana
$f.Font = New-Object System.Drawing.Font('Segoe UI', 10)

function Etiqueta($texto, $y, $tam, $color, $negrita) {
  $l = New-Object System.Windows.Forms.Label
  $l.Text = $texto; $l.AutoSize = $false; $l.Left = 20; $l.Top = $y; $l.Width = 420; $l.Height = [int]($tam * 2.2)
  $estilo = if ($negrita) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
  $l.Font = New-Object System.Drawing.Font('Segoe UI', $tam, $estilo); $l.ForeColor = $color
  $f.Controls.Add($l); return $l
}

# UseMnemonic=false: un "&" en el nombre no se vuelve atajo
$t = Etiqueta ('"' + $nombre + '" quiere controlar esta PC.') 18 11 $lana $true; $t.UseMnemonic = $false
if ($series.Count -gt 0) {
  Etiqueta ('Teléfono conectado por USB: ' + ($series -join ', ')) 52 10 $tenue $false | Out-Null
} else {
  Etiqueta 'Atención: no hay ningún teléfono conectado por USB. Este pedido puede no venir de tu teléfono.' 52 10 $alerta $true | Out-Null
}
Etiqueta '¿El código coincide con el que muestra el teléfono?' 96 10 $tenue $false | Out-Null
Etiqueta ($codigo.Substring(0,3) + ' ' + $codigo.Substring(3)) 122 26 $lana $true | Out-Null
$cuenta = Etiqueta '' 186 9 $tenue $false

$rechazar = New-Object System.Windows.Forms.Button
$rechazar.Text = 'Rechazar'; $rechazar.Left = 20; $rechazar.Top = 228; $rechazar.Width = 200; $rechazar.Height = 44
$rechazar.FlatStyle = 'Flat'; $rechazar.ForeColor = $lana
$rechazar.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
$permitir = New-Object System.Windows.Forms.Button
$permitir.Text = 'Permitir'; $permitir.Left = 240; $permitir.Top = 228; $permitir.Width = 200; $permitir.Height = 44
$permitir.FlatStyle = 'Flat'; $permitir.BackColor = $lana; $permitir.ForeColor = $fondo
$permitir.DialogResult = [System.Windows.Forms.DialogResult]::OK
$f.Controls.AddRange(@($rechazar, $permitir))
$f.AcceptButton = $rechazar; $f.CancelButton = $rechazar   # Enter y Esc rechazan
$f.ActiveControl = $rechazar

$restante = $plazo
$reloj = New-Object System.Windows.Forms.Timer; $reloj.Interval = 1000
$cuenta.Text = "Se rechaza solo en $restante s."
$reloj.Add_Tick({ $script:restante--; $cuenta.Text = "Se rechaza solo en $script:restante s."; if ($script:restante -le 0) { $f.DialogResult = [System.Windows.Forms.DialogResult]::Cancel; $f.Close() } })
$reloj.Start()

$r = $f.ShowDialog()
$reloj.Stop()
if ($r -eq [System.Windows.Forms.DialogResult]::OK) { 'permitir' } else { 'rechazar' }
