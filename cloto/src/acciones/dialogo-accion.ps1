# Las Moiras — VEN-003: el Señor confirma en la PC un atajo nuevo o cambiado (integridad-v1 §4, M-1).
# No ejecuta nada: imprime "permitir", "cancelar" (botón, Esc, Enter o cerrar) o "vencido" (se agotó el plazo).
# Los datos llegan por variables de entorno (nunca por la línea de comando ni interpolados en código).
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$etiqueta = $env:MOIRAS_ETIQUETA
$tipo     = $env:MOIRAS_TIPO
$logo     = $env:MOIRAS_LOGO
$partes   = @()
try { $partes = @($env:MOIRAS_COMANDO | ConvertFrom-Json) } catch { 'cancelar'; exit }
$plazo = [int]$env:MOIRAS_PLAZO
if ($plazo -le 0) { $plazo = 120 }
# Cada parte entre comillas si tiene espacios: el Señor ve el comando completo, sin truncar.
$comando = ($partes | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '

$lana = [System.Drawing.ColorTranslator]::FromHtml('#E8DCC4')
$fondo = [System.Drawing.ColorTranslator]::FromHtml('#1B1714')
$tenue = [System.Drawing.ColorTranslator]::FromHtml('#B3A58F')
$caja = [System.Drawing.ColorTranslator]::FromHtml('#2A241F')

$f = New-Object System.Windows.Forms.Form
$f.Text = 'Las Moiras — permitir un atajo'
$f.StartPosition = 'CenterScreen'; $f.TopMost = $true
$f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false; $f.MinimizeBox = $false
$f.ClientSize = New-Object System.Drawing.Size(560, 380)
$f.BackColor = $fondo; $f.ForeColor = $lana
$f.Font = New-Object System.Drawing.Font('Segoe UI', 10)

function Etiqueta($texto, $y, $tam, $color, $negrita) {
  $l = New-Object System.Windows.Forms.Label
  $l.Text = $texto; $l.AutoSize = $false; $l.Left = 20; $l.Top = $y; $l.Width = 520; $l.Height = [int]($tam * 2.4)
  $estilo = if ($negrita) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
  $l.Font = New-Object System.Drawing.Font('Segoe UI', $tam, $estilo); $l.ForeColor = $color
  $l.UseMnemonic = $false   # un "&" en un nombre no se vuelve atajo
  $f.Controls.Add($l); return $l
}

$que = if ($tipo -eq 'url') { 'abrir esta dirección' } else { 'ejecutar este programa' }
Etiqueta ('El atajo «' + $etiqueta + '» es nuevo o cambió: quiere ' + $que + '.') 16 11 $lana $true | Out-Null
$textoLogo = if ($logo) { 'Logo tomado de: ' + $logo } else { 'Logo: el del programa (o ninguno)' }
Etiqueta $textoLogo 58 9 $tenue $false | Out-Null
$rotulo = if ($tipo -eq 'url') { 'Dirección que se va a abrir (revisala completa):' } else { 'Comando que se va a ejecutar (revisalo completo):' }
Etiqueta $rotulo 106 10 $tenue $false | Out-Null

$texto = New-Object System.Windows.Forms.TextBox
$texto.Multiline = $true; $texto.ReadOnly = $true; $texto.ScrollBars = 'Vertical'; $texto.WordWrap = $true
$texto.Left = 20; $texto.Top = 132; $texto.Width = 520; $texto.Height = 110
$texto.BackColor = $caja; $texto.ForeColor = $lana; $texto.Font = New-Object System.Drawing.Font('Consolas', 10)
$texto.Text = $comando; $texto.TabStop = $false
$f.Controls.Add($texto)

Etiqueta 'Solo se guarda tu permiso: el atajo corre cuando lo vuelvas a tocar.' 250 9 $tenue $false | Out-Null
$cuenta = Etiqueta '' 274 9 $tenue $false

function Boton($texto, $x) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = $texto; $b.Left = $x; $b.Top = 312; $b.Width = 200; $b.Height = 44
  $b.FlatStyle = 'Flat'; $b.ForeColor = $lana
  $f.Controls.Add($b); return $b
}
$permitir = Boton 'Permitir' 60
$cancelar = Boton 'Cancelar' 300
$cancelar.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
$f.AcceptButton = $cancelar; $f.CancelButton = $cancelar   # Enter y Esc cancelan: permitir exige un clic a propósito
$f.ActiveControl = $cancelar

$script:resultado = 'cancelar'
$permitir.Add_Click({ $script:resultado = 'permitir'; $f.Close() })

$restante = $plazo
$reloj = New-Object System.Windows.Forms.Timer; $reloj.Interval = 1000
$cuenta.Text = "Se cierra sola en $restante s (sin permiso)."
$reloj.Add_Tick({ $script:restante--; $cuenta.Text = "Se cierra sola en $script:restante s (sin permiso)."; if ($script:restante -le 0) { $script:resultado = 'vencido'; $f.Close() } })
$reloj.Start()

[void]$f.ShowDialog()
$reloj.Stop()
$script:resultado
