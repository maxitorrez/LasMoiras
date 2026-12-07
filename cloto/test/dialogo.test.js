// Ventana de confirmación en Windows (T-03): los datos viajan por variables de entorno, nunca dentro del script.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { argumentosDialogo } from '../src/emparejamiento/dialogo-pc.js';

test('powershell sin shell, script fijo del repo y datos solo por entorno', () => {
  const a = argumentosDialogo({ nombre: "moto'; Remove-Item C:\\ -Recurse #", codigo: '482913', series: ['ZE223DXZ46'], plazoS: 120 });
  assert.equal(a.comando, 'powershell.exe');
  assert.ok(a.argumentos.includes('-NoProfile'));
  assert.ok(a.argumentos.includes('-File'));
  assert.match(a.argumentos[a.argumentos.indexOf('-File') + 1], /dialogo-emparejar\.ps1$/);
  assert.ok(!a.argumentos.some((x) => x.includes('Remove-Item')), 'el nombre nunca entra en la línea de comando');
  assert.equal(a.opciones.shell, false);
  assert.equal(a.opciones.env.MOIRAS_NOMBRE, "moto'; Remove-Item C:\\ -Recurse #");
  assert.equal(a.opciones.env.MOIRAS_CODIGO, '482913');
  assert.equal(a.opciones.env.MOIRAS_SERIES, 'ZE223DXZ46');
  assert.equal(a.opciones.env.MOIRAS_PLAZO, '120');
});
