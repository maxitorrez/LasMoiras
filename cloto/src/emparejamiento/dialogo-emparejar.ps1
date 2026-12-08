# Las Moiras — VEN-001: muestra el código para escribirlo en el teléfono (protocolo v1). No aprueba nada.
# Imprime "cancelar" (botón o cerrar) o "vencido" (se agotó el plazo). Node la cierra sola al confirmarse.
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
$f.ClientSize = New-Object System.Drawing.Size(460, 300)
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
Etiqueta 'Escribilo en el teléfono:' 96 10 $tenue $false | Out-Null
$grande = Etiqueta ($codigo.Substring(0,3) + ' ' + $codigo.Substring(3)) 122 36 $lana $true
$grande.Height = 70
$cuenta = Etiqueta '' 200 9 $tenue $false

$cancelar = New-Object System.Windows.Forms.Button
$cancelar.Text = 'Cancelar'; $cancelar.Left = 120; $cancelar.Top = 236; $cancelar.Width = 220; $cancelar.Height = 44
$cancelar.FlatStyle = 'Flat'; $cancelar.ForeColor = $lana
$cancelar.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
$f.Controls.Add($cancelar)
$f.AcceptButton = $cancelar; $f.CancelButton = $cancelar   # Enter y Esc cancelan
$f.ActiveControl = $cancelar

$script:vencido = $false
$restante = $plazo
$reloj = New-Object System.Windows.Forms.Timer; $reloj.Interval = 1000
$cuenta.Text = "Se cierra sola en $restante s."
$reloj.Add_Tick({ $script:restante--; $cuenta.Text = "Se cierra sola en $script:restante s."; if ($script:restante -le 0) { $script:vencido = $true; $f.DialogResult = [System.Windows.Forms.DialogResult]::Cancel; $f.Close() } })
$reloj.Start()

[void]$f.ShowDialog()
$reloj.Stop()
if ($script:vencido) { 'vencido' } else { 'cancelar' }
