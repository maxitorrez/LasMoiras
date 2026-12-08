# Las Moiras — crea el token de los hooks (variable de usuario LASMOIRAS_HOOK_TOKEN) si no existe.
# Nunca lo muestra. -Rotar genera uno nuevo. -Quitar lo borra. -Estado dice si existe.
param([switch]$Rotar, [switch]$Quitar, [switch]$Estado)
$nombre = 'LASMOIRAS_HOOK_TOKEN'
$actual = [Environment]::GetEnvironmentVariable($nombre, 'User')

if ($Estado) { if ($actual) { "Token: definido ($($actual.Length) caracteres)" } else { 'Token: no definido' }; exit }
if ($Quitar) { [Environment]::SetEnvironmentVariable($nombre, $null, 'User'); 'Token quitado.'; exit }
if ($actual -and -not $Rotar) { 'Token ya definido; no se cambió.'; exit }

$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
$token = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
[Environment]::SetEnvironmentVariable($nombre, $token, 'User')
"Token creado ($($token.Length) caracteres). Lo leen las sesiones nuevas de Claude Code y Cloto al reiniciarse."
