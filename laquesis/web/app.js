'use strict';
// Prototipo navegable de Láquesis (E3). Todos los datos son de demostración.
// Estados forzables por URL: ?estado=vacio | sin-conexion | emparejar | permiso | permiso-alto

const params = new URLSearchParams(location.search);
const ESTADO = params.get('estado') || '';
const SVG = 'http://www.w3.org/2000/svg';
if (params.has('quieto')) document.documentElement.classList.add('quieto');

const demo = {
  pc: { cpu: 34, ram: 61, gpu: 12, red: 2.1 },
  discos: [['C', 80], ['P', 41], ['E', 12]],
  // W3 / W5 (widgets-v1): datos de demostración con la misma forma que la API
  historial: Array.from({ length: 300 }, (_, i) => ({ ts: i, cpu: 30 + 18 * Math.sin(i / 17) + (i % 7), ram: 58 + 4 * Math.sin(i / 60), gpu: 10 + 8 * Math.sin(i / 9), red: 1.5 + Math.sin(i / 5) })),
  clima: { ciudad: 'Buenos Aires', temperatura: 27.4, descripcion: 'Parcialmente nublado', maxima: 30.1, minima: 19.8, ts: Date.now() },
  multimedia: { app: 'Spotify', titulo: 'Clair de Lune', artista: 'Claude Debussy', estado: 'reproduciendo', pos: 132, fin: 301, tapa: null, ts: Date.now() },
  procesos: { cpu: [
    { pid: 8124, nombre: 'chrome', cpu: 18.4, ramMb: 612, cerrable: true }, { pid: 4410, nombre: 'Code', cpu: 9.1, ramMb: 980, cerrable: true },
    { pid: 1204, nombre: 'svchost', cpu: 4.2, ramMb: 88, cerrable: false }, { pid: 9930, nombre: 'Obsidian', cpu: 2.7, ramMb: 410, cerrable: true },
    { pid: 21320, nombre: 'node', cpu: 1.1, ramMb: 95, cerrable: false } ], ram: [
    { pid: 4410, nombre: 'Code', cpu: 9.1, ramMb: 980, cerrable: true }, { pid: 8124, nombre: 'chrome', cpu: 18.4, ramMb: 612, cerrable: true },
    { pid: 9930, nombre: 'Obsidian', cpu: 2.7, ramMb: 410, cerrable: true }, { pid: 7712, nombre: 'ollama', cpu: 0.4, ramMb: 360, cerrable: true },
    { pid: 3300, nombre: 'MsMpEng', cpu: 0.9, ramMb: 240, cerrable: false } ], ts: Date.now() },
  // Tanda 10d: forma real vista en esta PC (2026-12-10)
  sitios: { sitios: [
    { nombre: 'StorScrap', tipo: 'local', puerto: 3000, estado: 'caido' }, { nombre: 'Portfolio', tipo: 'local', puerto: 5400, estado: 'arriba' },
    { nombre: 'LasMoiras', tipo: 'local', puerto: 5399, estado: 'caido' },
    { nombre: 'Portfolio publicado', tipo: 'web', host: 'maxitorrez.github.io', estado: 'arriba', codigo: 200, ms: 391 } ], ts: Date.now() },
  github: { repos: [
    { id: 'Margen360', repo: 'maxitorrez/Margen360', commit: { hash: '15e938d', asunto: 'docs(resumen): push del 1.8 tramo C hecho con el motor Docker en la notebook', fecha: '2026-11-29T19:01:07-03:00' }, sinSubir: 1, ci: { estado: 'ok', flujo: 'CI', fecha: '2026-11-29T22:00:54Z' } },
    { id: 'Portfolio', repo: 'maxitorrez/maxitorrez.github.io', commit: { hash: 'de31012', asunto: 'Experiencia: Shalion Data Service', fecha: '2026-11-26T17:53:48-03:00' }, sinSubir: 0, ci: { estado: 'fallo', flujo: 'pages-build-deployment', fecha: '2026-11-26T20:55:42Z' } },
    { id: 'StorScrap', repo: 'maxitorrez/StorScrap', commit: { hash: 'cf13ac6', asunto: 'Resumen: enlace al repositorio en GitHub', fecha: '2026-11-10T20:56:58-03:00' }, sinSubir: 0, ci: { estado: 'sin-ci' } } ], ts: Date.now() },
  pendientes: { proyectos: [
    { id: 'LasMoiras', pendientes: ['Widgets tanda 10d (W7 sitios, W8 GitHub y CI, W10 pendientes)', 'Actualizar la APK del moto e22'] },
    { id: 'Margen360', pendientes: ['Certificado de homologación de ARCA para el spike 0.4.'] },
    { id: 'StorScrap', pendientes: ['Regresión CompraGamer / Sodimac (método red)', 'Pago y cuentas'] } ], ts: Date.now() },
  cuotas: { cinco: { usado: 42, reinicia: Date.now() + 2.5 * 3600_000 }, siete: { usado: 18, reinicia: Date.now() + 4 * 86400_000 }, ts: Date.now() },
  sesiones: [
    { id: 's1', proyecto: 'LasMoiras', estado: 'espera', detalle: 'te espera', tiempo: '0:12', subagentes: [
      { tipo: 'general', estado: 'hecho', tarea: 'Preparar la rama para subir', resumen: 'Rama lista: 3 commits nuevos', t: '1:30' } ] },
    { id: 's2', proyecto: 'Hefesto', estado: 'trabajando', detalle: 'trabajando', tiempo: '4:05', subagentes: [
      { tipo: 'Explore', estado: 'hecho', tarea: 'Buscar dónde se arma el guardián', resumen: 'Encontré 3 archivos: guardian.py, presencia.ts y aplicar.ps1', t: '0:48' },
      { tipo: 'general', estado: 'corriendo', tarea: 'Revisar las pruebas de presencia', resumen: '', t: '1:12' },
      { tipo: 'Plan', estado: 'corriendo', tarea: 'Plan para G5', resumen: '', t: '0:20' } ] },
    { id: 's3', proyecto: 'Margen360', estado: 'termino', detalle: 'terminó', tiempo: '25:10', subagentes: [
      { tipo: 'general', estado: 'hecho', tarea: 'Correr el pre-push', resumen: '728 pruebas en verde', t: '3:02' } ] },
    { id: 's4', proyecto: 'ProyectoHades', estado: 'fallo', detalle: 'falló', tiempo: '9:40', subagentes: [
      { tipo: 'Explore', estado: 'mal', tarea: 'Medir la voz', resumen: 'Se cortó: tiempo agotado', t: '0:05' } ] },
    { id: 's5', proyecto: 'PanelAres', estado: 'trabajando', detalle: 'trabajando', tiempo: '0:40', subagentes: [] }
  ],
  acciones: [
    { id: 'media.play', etiqueta: 'Play/pausa', icono: 'i-play' },
    { id: 'media.sig', etiqueta: 'Siguiente', icono: 'i-sig' },
    { id: 'vol.menos', etiqueta: 'Volumen −', icono: 'i-vol-menos' },
    { id: 'vol.mas', etiqueta: 'Volumen +', icono: 'i-vol-mas' },
    { id: 'mic', etiqueta: 'Silenciar mic', icono: 'i-mic', alterna: true },
    { id: 'web', etiqueta: 'Navegador', icono: 'i-web', falla: true }
  ],
  atajos: [
    { id: 'vscode', etiqueta: 'VS Code', icono: 'i-code' }, { id: 'claude', etiqueta: 'Claude Code', icono: 'i-claude' },
    { id: 'powershell', etiqueta: 'PowerShell', icono: 'i-terminal' }, { id: 'obsidian', etiqueta: 'Obsidian', icono: 'i-nota' },
    { id: 'ollama', etiqueta: 'Ollama', icono: 'i-modelo' }, { id: 'chrome', etiqueta: 'Chrome', icono: 'i-web' }
  ],
  panel: ['vscode', 'claude', 'powershell', 'obsidian', 'ollama', 'chrome'],
  desarrollos: [
    { id: 'LasMoiras', estado: 'E3 · diseño', fecha: 'hoy', servidor: false },
    { id: 'Hefesto', estado: 'G4 · prueba del Señor', fecha: '30 nov', servidor: false },
    { id: 'PanelAres', estado: 'API de datos', fecha: '27 nov', servidor: 'localhost:5320' },
    { id: 'ProyectoHades', estado: 'fase 7 · voz', fecha: '18 nov', servidor: 'localhost:5180' }
  ],
  // Los permisos salen siempre de la sesión que te espera (hilo índigo)
  permisos: [
    { sesion: 's1', herramienta: 'Bash', que: 'Correr las pruebas', cmd: 'npm test', riesgo: null },
    { sesion: 's1', herramienta: 'Bash', que: 'Subir la rama main a GitHub', cmd: 'git push origin main', riesgo: 'publica cambios en GitHub' }
  ]
};
if (ESTADO === 'vacio') { demo.sesiones = []; demo.desarrollos = []; }
if (ESTADO === 'permiso-alto') demo.permisos = [demo.permisos[1]];

// Modo real (dentro de la app, con Cloto): sin datos inventados; lo que aún no existe se muestra vacío.
const REAL = !!(window.Moiras && window.Moiras.real);
if (REAL) {
  demo.pc = { cpu: null, ram: null, gpu: null, red: null }; demo.discos = [];
  demo.sesiones = []; demo.desarrollos = []; demo.acciones = []; demo.permisos = []; demo.atajos = []; demo.panel = [];
  document.querySelector('.demo-marca').hidden = true;
}

const $ = (s) => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const svgUse = (id, cls) => { const s = document.createElementNS(SVG, 'svg'); s.setAttribute('class', cls || 'ico'); s.setAttribute('aria-hidden', 'true'); const u = document.createElementNS(SVG, 'use'); u.setAttribute('href', '#' + id); s.append(u); return s; };
const icono = (id) => svgUse(id, 'ico');
const sesionPorId = (id) => demo.sesiones.find((s) => s.id === id);

function avisar(texto) {
  const a = $('#aviso'); a.textContent = texto; a.hidden = false;
  clearTimeout(avisar.t); avisar.t = setTimeout(() => { a.hidden = true; }, 2200);
}
const hhmm = (d) => d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
function reloj() { $('#hora').textContent = hhmm(new Date()); }

// W3 (FR-013): línea de los últimos 10 min; sin dato no se dibuja (nunca se inventa un valor).
const SVG_NS = 'http://www.w3.org/2000/svg';
function traza(muestras, campo, tope) {
  const v = (muestras || []).map((x) => x[campo]);
  const validos = v.filter((x) => typeof x === 'number' && Number.isFinite(x));
  if (validos.length < 2) return null;
  const max = tope ?? Math.max(1, ...validos);
  const ancho = 100, alto = 14, n = v.length;
  const pts = [];
  v.forEach((x, i) => {
    if (typeof x !== 'number' || !Number.isFinite(x)) return;
    const px = (i / Math.max(1, n - 1)) * ancho, py = alto - (Math.min(x, max) / max) * alto;
    pts.push(px.toFixed(1) + ',' + py.toFixed(1));
  });
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('class', 'traza'); s.setAttribute('viewBox', `0 0 ${ancho} ${alto}`); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'polyline'); p.setAttribute('points', pts.join(' ')); s.append(p);
  return s;
}

// W5 (FR-015): clima junto a la hora; «viejo» si el dato pasa el doble de su intervalo (30 min)
const CLIMA_VIEJO_MS = 30 * 60_000;
function pintarClima() {
  const c = $('#clima'); const d = demo.clima; c.replaceChildren(); c.classList.remove('viejo');
  if (!d || d.sinDatos || typeof d.temperatura !== 'number') { c.textContent = 'sin datos del clima'; return; }
  c.append(el('b', null, Math.round(d.temperatura) + '°'), d.descripcion || '');
  const extremos = typeof d.maxima === 'number' ? ` · máx ${Math.round(d.maxima)}° mín ${Math.round(d.minima)}°` : '';
  c.setAttribute('aria-label', `Clima en ${d.ciudad || ''}: ${Math.round(d.temperatura)}°, ${d.descripcion || ''}${extremos}`);
  c.title = (d.ciudad || '') + extremos + ' · actualizado ' + hhmm(new Date(d.ts));
  if (Number.isFinite(d.ts) && Date.now() + desfase - d.ts > CLIMA_VIEJO_MS) c.classList.add('viejo');
}
async function pedirWidgets(conClima) {
  if (!REAL || document.hidden) return;
  if (!$('#vista-inicio').hidden) {
    const h = await Moiras.api('GET', '/api/v1/estado/historial');
    if (h.status === 200 && h.verificada && Array.isArray(h.datos?.muestras)) { demo.historial = h.datos.muestras; metricas(); }
    const m = await Moiras.api('GET', '/api/v1/multimedia');   // W6
    if (m.status === 200 && m.verificada && m.datos && typeof m.datos === 'object') { demo.multimedia = m.datos; pintarSonando(); }
  }
  if (conClima) {
    const c = await Moiras.api('GET', '/api/v1/clima');
    if (c.status === 200 && c.verificada && c.datos && typeof c.datos === 'object') { demo.clima = c.datos; pintarClima(); }
  }
  if (!$('#vista-claude').hidden && vueltasWidgets % 15 === 1) await pedirCuotas();   // W1: cada 30 s mientras se mira la pestaña Claude
  if (!$('#vista-tablero').hidden && vueltasWidgets % 3 === 1) await pedirProcesos();   // W4: cada 6 s mientras se mira el Tablero
  if (!$('#vista-tablero').hidden && vueltasWidgets % 5 === 2) await pedirTablero2();   // W7/W8/W10: cada 10 s (Cloto los junta cada 30 s / 5 min)
}

// Tanda 10d (widgets-v1 §5c): página 2 del Tablero
const VIEJO_10D = { sitios: 60_000, github: 10 * 60_000, pendientes: 60_000 };
async function pedirTablero2() {
  for (const [clave, ruta] of [['sitios', '/api/v1/sitios'], ['github', '/api/v1/github'], ['pendientes', '/api/v1/pendientes']]) {
    const r = await Moiras.api('GET', ruta);
    if (r.status === 200 && r.verificada && r.datos && typeof r.datos === 'object') demo[clave] = r.datos;
  }
  pintarTablero2();
}
const marcarViejo = (clave) => { const d = demo[clave]; $('#' + clave + '-titulo').classList.toggle('viejo', !!(d && Number.isFinite(d.ts) && Date.now() + desfase - d.ts > VIEJO_10D[clave])); };
const diaMes = (iso) => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : ''; };
function fila(titulo, marca, datos) {
  const li = el('li', 'fila'); const t = el('p', 'fila-titulo');
  if (marca) { const m = el('i', 'marca-estado ' + marca); m.setAttribute('aria-hidden', 'true'); t.append(m); }
  t.append(el('span', null, titulo)); li.append(t);
  for (const [texto, cls] of datos) li.append(el('p', 'fila-dato' + (cls ? ' ' + cls : ''), texto));
  return li;
}
function pintarTablero2() {
  // W7
  const s = demo.sitios; const ls = $('#sitios-lista'); ls.replaceChildren();
  const sitios = s && Array.isArray(s.sitios) ? s.sitios.filter((x) => x && typeof x.nombre === 'string') : [];
  $('#sitios-vacio').hidden = sitios.length > 0;
  for (const x of sitios) {
    const donde = x.tipo === 'web' ? (typeof x.host === 'string' ? x.host : 'web') : 'puerto ' + x.puerto;
    const estado = x.estado === 'arriba' ? 'arriba' + (Number.isFinite(x.ms) ? ` · ${x.ms} ms` : '') : 'caído' + (Number.isFinite(x.codigo) ? ` · ${x.codigo}` : '');
    const li = fila(x.nombre, x.estado === 'arriba' ? 'arriba' : 'caido', [[donde + ' · ' + estado, x.estado === 'arriba' ? '' : 'fallo']]);
    li.setAttribute('aria-label', `${x.nombre}, ${donde}: ${x.estado === 'arriba' ? 'arriba' : 'caído'}`);
    ls.append(li);
  }
  marcarViejo('sitios');
  // W8
  const g = demo.github; const lg = $('#github-lista'); lg.replaceChildren();
  const repos = g && Array.isArray(g.repos) ? g.repos.filter((x) => x && typeof x.id === 'string') : [];
  $('#github-vacio').hidden = repos.length > 0;
  const CI = { ok: 'CI ok', fallo: 'CI falló', 'en-curso': 'CI en curso', 'sin-ci': 'sin CI', 'sin-datos': 'CI sin datos' };
  for (const x of repos) {
    const ci = x.ci?.estado ?? 'sin-datos';
    const datos = [];
    if (x.commit) datos.push([x.commit.asunto + ' · ' + diaMes(x.commit.fecha)]);
    const extra = [CI[ci] ?? 'CI sin datos'];
    if (x.ci?.fecha) extra.push(diaMes(x.ci.fecha));
    if (Number.isInteger(x.sinSubir) && x.sinSubir > 0) extra.push(x.sinSubir === 1 ? '1 sin subir' : x.sinSubir + ' sin subir');
    datos.push([extra.join(' · '), ci === 'fallo' ? 'fallo' : '']);
    const li = fila(x.id, ['ok', 'fallo', 'en-curso'].includes(ci) ? ci : '', datos);
    li.setAttribute('aria-label', `${x.id}: ${CI[ci] ?? 'CI sin datos'}${x.commit ? ', último commit ' + x.commit.asunto : ''}`);
    lg.append(li);
  }
  marcarViejo('github');
  // W10
  const p = demo.pendientes; const lp = $('#pendientes-lista'); lp.replaceChildren();
  const proyectos = p && Array.isArray(p.proyectos) ? p.proyectos.filter((x) => x && typeof x.id === 'string' && Array.isArray(x.pendientes) && x.pendientes.length) : [];
  $('#pendientes-vacio').hidden = proyectos.length > 0;
  for (const x of proyectos) {
    lp.append(el('p', 'pend-proyecto', x.id));
    for (const t of x.pendientes) if (typeof t === 'string') lp.append(el('p', 'pend-item', t));
  }
  marcarViejo('pendientes');
}
// Marcas de página del Tablero: siguen al desplazamiento y lo mueven al tocarlas
$('#tablero-paginas').addEventListener('scroll', () => {
  const c = $('#tablero-paginas'); const i = Math.round(c.scrollLeft / Math.max(1, c.clientWidth));
  document.querySelectorAll('.tablero-marca').forEach((m) => m.setAttribute('aria-current', String(Number(m.dataset.pagina) === i)));
}, { passive: true });
document.querySelectorAll('.tablero-marca').forEach((m) => m.addEventListener('click', () => {
  const c = $('#tablero-paginas'); c.scrollTo({ left: Number(m.dataset.pagina) * c.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}));

// W4 (FR-014): procesos que más usan. Cerrar = doble toque con token de 5 s; el teléfono solo manda el pid.
const procesosVista = { por: 'cpu', conf: new Map() };   // pid → { token, hasta, t }
const PROCESOS_VIEJO_MS = 15_000;
async function pedirProcesos() {
  const r = await Moiras.api('GET', '/api/v1/procesos');
  if (r.status === 200 && r.verificada && r.datos && typeof r.datos === 'object') { demo.procesos = r.datos; pintarProcesos(); }
}
const valorProceso = (p) => (procesosVista.por === 'cpu'
  ? p.cpu.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'
  : (p.ramMb >= 1024 ? (p.ramMb / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' GB' : p.ramMb + ' MB'));
function pintarProcesos() {
  const d = demo.procesos; const lista = $('#procesos-lista'); lista.replaceChildren();
  const filas = d && !d.sinDatos && Array.isArray(d[procesosVista.por]) ? d[procesosVista.por].filter((p) => p && Number.isInteger(p.pid) && typeof p.nombre === 'string' && Number.isFinite(p.cpu) && Number.isFinite(p.ramMb)) : [];
  $('#procesos-vacio').hidden = filas.length > 0;
  $('#procesos-titulo').classList.toggle('viejo', !!(d && Number.isFinite(d.ts) && Date.now() + desfase - d.ts > PROCESOS_VIEJO_MS));
  for (const p of filas) lista.append(filaProceso(p, valorProceso(p)));
}
const procesoValido = (p) => p && Number.isInteger(p.pid) && typeof p.nombre === 'string' && Number.isFinite(p.cpu) && Number.isFinite(p.ramMb);
const textoRam = (mb) => (mb >= 1024 ? (mb / 1024).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' GB' : mb + ' MB');
function filaProceso(p, valor, cls = 'proceso') {
  const li = el('li', cls);
  li.append(el('span', 'proceso-nombre', p.nombre), el('span', 'proceso-valor', valor));
  if (p.cerrable === true) {
    const b = el('button', 'proceso-cerrar', 'Cerrar');
    b.setAttribute('aria-label', 'Cerrar ' + p.nombre);
    const c = procesosVista.conf.get(p.pid);
    if (c && Date.now() < c.hasta) { b.classList.add('confirmar'); b.textContent = '¿Seguro?'; b.title = 'Cerrar ' + p.nombre; b.setAttribute('aria-label', 'Tocá de nuevo para cerrar ' + p.nombre); }
    b.addEventListener('click', () => cerrarProceso(p, b));
    li.append(b);
  } else {
    const f = el('span', 'proceso-fijo', 'sistema'); f.title = 'Protegido: no se cierra desde el teléfono'; li.append(f);
  }
  return li;
}
// «Ver todos»: a pedido (al abrir, con «Actualizar» y tras cerrar uno); grupos por nombre, de más a menos RAM
const todosVista = { datos: null, abiertos: new Set() };
async function pedirTodos() {
  if (!REAL) { todosVista.datos = demoTodos(); return pintarTodos(); }
  $('#todos-vacio').hidden = false; $('#todos-vacio').textContent = 'cargando…';
  const r = await Moiras.api('GET', '/api/v1/procesos/todos');
  if (r.status === 200 && r.verificada && r.datos && Array.isArray(r.datos.grupos)) { todosVista.datos = r.datos; pintarTodos(); }
  else { $('#todos-vacio').textContent = 'la PC no respondió'; }
}
function demoTodos() {
  const vistos = new Map();
  for (const p of [...demo.procesos.cpu, ...demo.procesos.ram, { pid: 26544, nombre: 'Notepad', cpu: 0, ramMb: 65, cerrable: true }, { pid: 8125, nombre: 'chrome', cpu: 0.3, ramMb: 140, cerrable: true }]) vistos.set(p.pid, p);
  const grupos = new Map();
  for (const p of vistos.values()) { const g = grupos.get(p.nombre) ?? { nombre: p.nombre, ramMb: 0, cpu: 0, procesos: [] }; g.ramMb += p.ramMb; g.cpu += p.cpu; g.procesos.push(p); grupos.set(p.nombre, g); }
  return { grupos: [...grupos.values()].sort((a, b) => b.ramMb - a.ramMb), ts: Date.now() };
}
function pintarTodos() {
  const lista = $('#todos-lista'); lista.replaceChildren();
  const grupos = (todosVista.datos?.grupos ?? []).filter((g) => g && typeof g.nombre === 'string' && Array.isArray(g.procesos));
  $('#todos-vacio').hidden = grupos.length > 0; if (!grupos.length) $('#todos-vacio').textContent = 'sin datos de procesos';
  for (const g of grupos) {
    const procs = g.procesos.filter(procesoValido);
    if (procs.length === 1) { lista.append(filaProceso(procs[0], textoRam(procs[0].ramMb))); continue; }
    const abierto = todosVista.abiertos.has(g.nombre);
    const li = el('li'); const b = el('button', 'grupo');
    const nombre = el('span', 'grupo-nombre', g.nombre); nombre.append(el('span', 'grupo-cuantos', '×' + procs.length));
    b.append(nombre, el('span', 'proceso-valor', textoRam(g.ramMb)), el('span', 'grupo-abrir', abierto ? 'ocultar' : 'ver'));
    b.setAttribute('aria-expanded', String(abierto));
    b.addEventListener('click', () => { if (abierto) todosVista.abiertos.delete(g.nombre); else todosVista.abiertos.add(g.nombre); pintarTodos(); });
    li.append(b); lista.append(li);
    if (abierto) for (const p of procs) lista.append(filaProceso(p, textoRam(p.ramMb), 'proceso hijo'));
  }
}
function repintarProcesos() { pintarProcesos(); if (!$('#todos').hidden) pintarTodos(); }
$('#procesos-todos').addEventListener('click', () => { $('#todos').hidden = false; pedirTodos(); });
$('#todos-volver').addEventListener('click', () => { $('#todos').hidden = true; });
$('#todos-actualizar').addEventListener('click', pedirTodos);
async function cerrarProceso(p, b) {
  if (b.disabled) return;
  Moiras.vibrar(20);
  const c = procesosVista.conf.get(p.pid);
  const token = c && Date.now() < c.hasta ? c.token : null;
  if (!REAL) {   // prototipo: misma secuencia sin PC
    if (!token) { procesosVista.conf.set(p.pid, { token: 'demo', hasta: Date.now() + 5000, t: setTimeout(() => { procesosVista.conf.delete(p.pid); repintarProcesos(); }, 5000) }); return repintarProcesos(); }
    clearTimeout(c.t); procesosVista.conf.delete(p.pid); avisar('Cerrado: ' + p.nombre);
    for (const k of ['cpu', 'ram']) demo.procesos[k] = demo.procesos[k].filter((x) => x.pid !== p.pid);
    if (todosVista.datos) for (const g of todosVista.datos.grupos) g.procesos = g.procesos.filter((x) => x.pid !== p.pid);
    if (todosVista.datos) todosVista.datos.grupos = todosVista.datos.grupos.filter((g) => g.procesos.length);
    return repintarProcesos();
  }
  // R10-3: el 1.er toque lleva el ref de la lista (pid + inicio); sin ref no se pide nada
  if (!token && (typeof p.ref !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(p.ref))) { avisar('No se pudo: actualizá la lista'); return; }
  b.disabled = true;
  const r = await Moiras.api('POST', '/api/v1/procesos/' + p.pid + '/cerrar', token ? { confirmacion: token } : { ref: p.ref });
  b.disabled = false;
  if (c) { clearTimeout(c.t); procesosVista.conf.delete(p.pid); }
  const d = r.datos || {};
  if (r.status === 0 || !r.verificada) { avisar('No se pudo: la PC no respondió'); return repintarProcesos(); }
  if (r.status === 200 && d.resultado === 'requiere-confirmacion' && typeof d.confirmacion === 'string') {
    // La PC dice qué proceso es ese pid ahora; si no es el de la lista, no se ofrece confirmar
    if (d.nombre !== p.nombre) { avisar('No se pudo cerrar ' + p.nombre + ': ese proceso cambió'); pedirProcesos(); return; }
    procesosVista.conf.set(p.pid, { token: d.confirmacion, hasta: Date.now() + 5000, t: setTimeout(() => { procesosVista.conf.delete(p.pid); repintarProcesos(); }, 5000) });
    return repintarProcesos();
  }
  if (r.status === 200 && d.resultado === 'hecho') { Moiras.vibrar(15); avisar('Cerrado: ' + p.nombre); pedirProcesos(); if (!$('#todos').hidden) pedirTodos(); return; }
  const motivo = r.status === 200 && d.resultado === 'fallo' ? (d.detalle || 'falló')
    : r.status === 409 && d.error === 'cambio' ? 'ese proceso cambió; actualizá la lista'
    : { 403: 'ese proceso está protegido', 404: 'ese proceso ya no existe', 409: 'la confirmación venció; tocá de nuevo', 429: 'demasiados toques seguidos' }[r.status] ?? 'respuesta inesperada (' + r.status + ')';
  avisar('No se pudo cerrar ' + p.nombre + ': ' + motivo);
  repintarProcesos();
}
document.querySelectorAll('.procesos-por[data-por]').forEach((b) => b.addEventListener('click', () => {
  procesosVista.por = b.dataset.por;
  document.querySelectorAll('.procesos-por[data-por]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  pintarProcesos();
}));

// W6 (FR-016): lo que suena en la PC, sobre la botonera (play/pausa y siguiente ya están en la botonera)
const minSeg = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function pintarSonando() {
  const caja = $('#sonando'); const d = demo.multimedia; caja.replaceChildren();
  const hay = !!(d && !d.sinDatos && typeof d.titulo === 'string' && d.titulo);
  caja.hidden = !hay; $('#vista-inicio').classList.toggle('con-sonando', hay);
  if (!hay) return;
  const icono = { reproduciendo: '▶', pausa: '❚❚', detenido: '■' }[d.estado] ?? '■';
  // Dos líneas para no empujar la botonera: «▶ título · artista» y «barra  tiempo  app»
  const l1 = el('p', 'sonando-titulo'); l1.append(el('span', 'sonando-estado', icono), d.titulo);
  if (d.artista) l1.append(el('span', 'sonando-artista', ' · ' + d.artista));
  const l2 = el('p', 'sonando-tiempo');
  if (Number.isFinite(d.pos) && Number.isFinite(d.fin) && d.fin > 0) {
    const barra = el('span', 'sonando-barra'); const i = el('i'); i.style.width = Math.min(100, (d.pos / d.fin) * 100) + '%'; barra.append(i);
    l2.append(barra, el('small', null, `${minSeg(d.pos)} / ${minSeg(d.fin)}`));
  }
  l2.append(el('small', 'sonando-app', d.app || 'Multimedia'));
  caja.append(l1, l2);
  const estadoTxt = { reproduciendo: 'sonando', pausa: 'en pausa', detenido: 'detenido' }[d.estado] ?? '';
  caja.setAttribute('aria-label', `En la PC ${estadoTxt}: ${d.titulo}${d.artista ? ', de ' + d.artista : ''}, en ${d.app || 'una app'}`);
}

// W1 (FR-011): cuotas de 5 h y 7 días que Claude Code da a la línea de estado; sin datos, el widget no aparece
function faltaPara(ms) {
  const m = Math.max(0, Math.round((ms - Date.now() - desfase) / 60_000));
  if (m >= 1440) return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
  return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`;
}
function pintarCuotas() {
  const caja = $('#cuotas'); const d = demo.cuotas; caja.replaceChildren();
  const filas = [['5 horas', d?.cinco], ['7 días', d?.siete]].filter(([, v]) => v && Number.isFinite(v.usado) && Number.isFinite(v.reinicia));
  caja.hidden = !filas.length;
  for (const [nombre, v] of filas) {
    const pct = Math.max(0, Math.min(100, Math.round(v.usado)));
    const f = el('div', 'cuota' + (pct >= 90 ? ' alta' : pct >= 70 ? ' media' : ''));
    const barra = el('span', 'barra'); const lleno = el('i'); lleno.style.width = pct + '%'; barra.append(lleno);
    f.append(el('b', null, nombre), barra, el('span', 'pct', pct + '%'), el('small', null, 'se renueva en ' + faltaPara(v.reinicia)));
    f.setAttribute('aria-label', `Cuota de ${nombre}: ${pct}% usado, se renueva en ${faltaPara(v.reinicia)}`);
    caja.append(f);
  }
}
let vueltasWidgets = 0;
setInterval(() => { pedirWidgets(vueltasWidgets++ % 30 === 0); }, 2000);   // historial cada 2 s; clima cada minuto
setInterval(pintarClima, 60_000);   // vuelve a evaluar «viejo» aunque no llegue dato nuevo

function metricas() {
  const m = demo.pc; const dl = $('#metricas'); dl.replaceChildren();
  const fmt = (v) => (v == null ? '–' : (Math.round(v * 10) / 10).toLocaleString('es-AR', { maximumFractionDigits: v >= 10 ? 0 : 1 }));
  [['CPU', fmt(m.cpu), '%', 'cpu'], ['RAM', fmt(m.ram), '%', 'ram'], ['GPU', fmt(m.gpu), '%', 'gpu'], ['RED', fmt(m.red), 'MB/s', 'red']].forEach(([k, v, u, campo]) => {
    const d = el('div'); d.append(el('dt', null, k)); const dd = el('dd'); dd.append(String(v)); dd.append(el('small', null, u)); d.append(dd);
    const t = traza(demo.historial, campo, campo === 'red' ? null : 100); if (t) d.append(t);
    dl.append(d);
  });
  const p = $('#discos'); p.hidden = !demo.discos.length; p.replaceChildren('DISCOS ');
  demo.discos.forEach(([u, v], i) => { p.append(el('b', null, u + ' ' + v + '%')); if (i < demo.discos.length - 1) p.append(' · '); });
}

// Botonera real (acciones-v1 §7): el toque manda solo el id; la PC decide qué se ejecuta.
const ICONOS = new Set(['i-play', 'i-sig', 'i-vol-menos', 'i-vol-mas', 'i-mic', 'i-web', 'i-claude', 'i-code', 'i-server', 'i-terminal', 'i-nota', 'i-modelo']);
const esMic = (a) => a.tipo === 'audio';
function marcarMic(b, a) {
  const on = a.activo === true;
  b.classList.toggle('activa', on); b.setAttribute('aria-pressed', String(on));
  b.lastChild.textContent = on ? 'Mic silenciado' : a.etiqueta;
}
// Marca discreta: el atajo es nuevo o cambió y el primer toque pide confirmarlo en la PC (integridad-v1 §4)
function marcarSinConfirmar(b, a) {
  if (!a.sinConfirmar) return;
  b.classList.add('sin-confirmar'); b.title = 'Nuevo o cambiado: se confirma en la PC';
}
function fallaBoton(b, texto) {
  b.classList.add('error'); avisar('No se pudo: ' + texto);
  setTimeout(() => b.classList.remove('error'), 2000);
}
function finConfirmar(b, a) {
  clearTimeout(b._conf?.t); b._conf = null; b.classList.remove('confirmar');
  if (esMic(a)) marcarMic(b, a); else b.lastChild.textContent = a.etiqueta;
}
async function tocarAccion(a, b) {
  if (b._ocupado) return;
  Moiras.vibrar(20);
  const conf = b._conf && Date.now() < b._conf.hasta ? b._conf.token : null;
  b._ocupado = true;
  const r = await Moiras.api('POST', '/api/v1/acciones/' + a.id, conf ? { confirmacion: conf } : {});
  b._ocupado = false;
  if (conf) finConfirmar(b, a);
  const d = r.datos || {};
  if (r.status === 0 || !r.verificada) return fallaBoton(b, 'la PC no respondió');
  if (r.status === 200 && d.resultado === 'hecho') {
    Moiras.vibrar(15);
    if (esMic(a)) { a.activo = d.detalle === 'silenciado'; marcarMic(b, a); avisar(a.activo ? 'Micrófono silenciado' : 'Micrófono activo'); }
    else avisar(a.etiqueta + ': hecho');
    return;
  }
  if (r.status === 200 && d.resultado === 'requiere-confirmacion' && typeof d.confirmacion === 'string') {
    b._conf = { token: d.confirmacion, hasta: Date.now() + 5000, t: setTimeout(() => finConfirmar(b, a), 5000) };
    b.classList.add('confirmar'); b.lastChild.textContent = 'Tocá de nuevo';
    return;
  }
  if (r.status === 200 && d.resultado === 'confirmar-en-pc') {   // M-1: atajo nuevo o cambiado (integridad-v1 §4)
    Moiras.vibrar(15);
    return avisar('Confirmá «' + a.etiqueta + '» en la PC y tocalo de nuevo');
  }
  if (r.status === 200 && d.resultado === 'fallo') return fallaBoton(b, d.detalle || 'la acción falló');
  if (r.status === 409) return fallaBoton(b, 'la confirmación venció; tocá de nuevo');
  if (r.status === 429) return fallaBoton(b, 'demasiados toques seguidos');
  if (r.status === 404) return fallaBoton(b, 'la PC ya no tiene esa acción');
  fallaBoton(b, 'respuesta inesperada (' + r.status + ')');
}
let firmaAcciones = '';
function ponerAcciones(lista, panel) {
  const limpias = lista.filter((a) => a && typeof a.id === 'string' && typeof a.etiqueta === 'string')
    .map((a) => ({ id: a.id, etiqueta: a.etiqueta, icono: ICONOS.has(a.icono) ? a.icono : 'i-code', tipo: a.tipo, riesgo: a.riesgo, activo: a.activo, grupo: a.grupo === 'panel' ? 'panel' : 'botonera', sinConfirmar: a.confirmada === false }));
  const visibles = Array.isArray(panel) ? panel.filter((x) => typeof x === 'string') : null;
  const firma = JSON.stringify([limpias, visibles]);
  if (firma === firmaAcciones) return;   // sin cambios: no se rearman los botones (perderían el «Tocá de nuevo»)
  firmaAcciones = firma;
  demo.acciones = limpias.filter((a) => a.grupo === 'botonera');
  demo.atajos = limpias.filter((a) => a.grupo === 'panel');
  demo.panel = visibles ?? demo.atajos.map((a) => a.id);
  acciones(); pintarPanel();
  pedirLogos();   // el catálogo cambió: los logos pueden ser otros
}

// Logos a color (panel-v1 §5): la PC los extrae de cada programa; solo PNG en data URI (nunca SVG ni URL).
const LOGO_OK = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/;
let logos = {};
function logoDe(a, cls) {
  const uri = logos[a.id];
  if (!uri) return null;
  const img = el('img', cls); img.src = uri; img.alt = ''; img.draggable = false;
  return img;
}
async function pedirLogos() {
  if (!REAL) return;
  const r = await Moiras.api('GET', '/api/v1/logos');
  const l = r.status === 200 && r.verificada && r.datos ? r.datos.logos : null;
  if (!l || typeof l !== 'object') return;   // sin logos: se sigue con icono + nombre
  const nuevos = {};
  for (const [id, uri] of Object.entries(l)) if (typeof uri === 'string' && uri.length <= 400000 && LOGO_OK.test(uri)) nuevos[id] = uri;
  logos = nuevos;
  pintarPanel(); if (editandoPanel) pintarEdicion();
}

// Panel (FR-010, panel-v1 §4): atajos elegidos y ordenados por el Señor; los programas se registran en la PC.
let editandoPanel = null;   // borrador: [{ id, ver }] en el orden de la lista
function pintarPanel() {
  const c = $('#panel-atajos');
  if (editandoPanel) return;   // el sondeo no pisa la edición en curso
  c.replaceChildren();
  const porId = new Map(demo.atajos.map((a) => [a.id, a]));
  const visibles = demo.panel.map((id) => porId.get(id)).filter(Boolean);
  $('#panel-editar').hidden = !demo.atajos.length;
  if (!visibles.length) {
    c.append(el('p', 'acciones-vacio', demo.atajos.length ? 'Panel vacío: tocá «Editar» para elegir atajos.' : 'Sin atajos: se registran en acciones.json de la PC.'));
    return;
  }
  visibles.forEach((a) => {
    const logo = logoDe(a, 'atajo-logo');
    const b = el('button', 'accion atajo' + (logo ? ' con-logo' : ''));
    // Con logo, el nombre queda para lectores de pantalla y para «Tocá de nuevo» (finConfirmar usa lastChild).
    if (logo) { b.setAttribute('aria-label', a.etiqueta); b.append(logo, el('span', 'atajo-nombre', a.etiqueta)); }
    else b.append(icono(a.icono), el('span', null, a.etiqueta));
    marcarSinConfirmar(b, a);
    b.addEventListener('click', () => (REAL ? tocarAccion(a, b) : avisar(a.etiqueta + ': hecho')));
    c.append(b);
  });
}
function pintarEdicion() {
  const ol = $('#panel-lista'); ol.replaceChildren();
  const porId = new Map(demo.atajos.map((a) => [a.id, a]));
  editandoPanel.forEach((x, i) => {
    const a = porId.get(x.id); if (!a) return;
    const li = el('li', 'panel-fila' + (x.ver ? '' : ' oculto'));
    const nombre = el('span', 'panel-nombre'); nombre.append(logoDe(a, 'fila-logo') ?? icono(a.icono), el('span', null, a.etiqueta));
    const ver = el('button', 'boton', x.ver ? 'Ver' : 'Oculto');
    ver.setAttribute('aria-pressed', String(x.ver)); ver.setAttribute('aria-label', `${a.etiqueta}: ${x.ver ? 'se ve' : 'oculto'}`);
    ver.addEventListener('click', () => { x.ver = !x.ver; pintarEdicion(); });
    const sube = el('button', 'boton', '↑'); sube.setAttribute('aria-label', 'Subir ' + a.etiqueta); sube.disabled = i === 0;
    sube.addEventListener('click', () => { [editandoPanel[i - 1], editandoPanel[i]] = [editandoPanel[i], editandoPanel[i - 1]]; pintarEdicion(); });
    const baja = el('button', 'boton', '↓'); baja.setAttribute('aria-label', 'Bajar ' + a.etiqueta); baja.disabled = i === editandoPanel.length - 1;
    baja.addEventListener('click', () => { [editandoPanel[i + 1], editandoPanel[i]] = [editandoPanel[i], editandoPanel[i + 1]]; pintarEdicion(); });
    li.append(nombre, ver, sube, baja); ol.append(li);
  });
}
function modoEdicion(si) {
  $('#panel-edicion').hidden = !si; $('#panel-atajos').hidden = si; $('#panel-editar').hidden = si;
  if (!si) { editandoPanel = null; pintarPanel(); }
}
$('#panel-editar').addEventListener('click', () => {
  const vis = demo.panel.filter((id) => demo.atajos.some((a) => a.id === id));
  editandoPanel = [...vis.map((id) => ({ id, ver: true })), ...demo.atajos.filter((a) => !vis.includes(a.id)).map((a) => ({ id: a.id, ver: false }))];
  modoEdicion(true); pintarEdicion();
});
$('#panel-cancelar').addEventListener('click', () => modoEdicion(false));
$('#panel-guardar').addEventListener('click', async () => {
  const visibles = editandoPanel.filter((x) => x.ver).map((x) => x.id);
  if (!REAL) { demo.panel = visibles; modoEdicion(false); avisar('Panel guardado'); return; }
  const g = $('#panel-guardar'); g.disabled = true;
  const r = await Moiras.api('POST', '/api/v1/panel', { visibles });
  g.disabled = false;
  if (r.status === 200 && r.verificada && r.datos && Array.isArray(r.datos.visibles)) {
    demo.panel = r.datos.visibles; firmaAcciones = ''; modoEdicion(false); avisar('Panel guardado'); Moiras.vibrar(15);
  } else avisar(r.status === 0 || !r.verificada ? 'No se pudo: la PC no respondió' : 'No se pudo guardar el panel');
});

function acciones() {
  const c = $('#acciones'); c.replaceChildren();
  if (REAL && !demo.acciones.length) { c.append(el('p', 'acciones-vacio', 'Sin acciones: editá acciones.json en la PC')); return; }
  demo.acciones.forEach((a) => {
    const b = el('button', 'accion'); b.append(icono(a.icono), el('span', null, a.etiqueta));
    if (REAL) {
      if (esMic(a)) marcarMic(b, a);
      marcarSinConfirmar(b, a);
      b.addEventListener('click', () => tocarAccion(a, b));
      c.append(b); return;
    }
    b.addEventListener('click', () => {
      if (navigator.vibrate) navigator.vibrate(20);
      if (a.falla) { b.classList.add('error'); avisar('No se pudo: el navegador no respondió'); setTimeout(() => b.classList.remove('error'), 2000); return; }
      if (a.alterna) { const on = b.classList.toggle('activa'); b.lastChild.textContent = on ? 'Mic silenciado' : 'Silenciar mic'; b.setAttribute('aria-pressed', on); return; }
      avisar(a.etiqueta + ': hecho');
    });
    c.append(b);
  });
}

// Una pasada de trama: la hebra entra por debajo de la urdimbre y sale por encima
function trama(sa, i) {
  const t = el('span', 'trama' + (sa.estado === 'hecho' ? ' hecha' : sa.estado === 'mal' ? ' mal' : ''));
  t.style.top = (16 + i * 30) + 'px'; t.style.animationDelay = (i * 120) + 'ms';
  // 60 px de hebra horizontal: la mitad izquierda pasa por debajo (se corta antes del hilo, que se ve encima)
  // y la derecha arranca antes del hilo y lo cruza por encima.
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 60 14'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path class="bajo" d="M1 9 C12 9 18 8 26 7.5" fill="none" stroke-width="3" stroke-linecap="round"/>' +
                '<path class="sobre" d="M27 7 C36 6.5 46 5 59 5" fill="none" stroke-width="3.5" stroke-linecap="round"/>';
  t.append(s, el('span', null, sa.tipo));
  return t;
}

// Punto índigo en la pestaña Claude: alguna sesión te espera
function puntoEspera() { $('.punto').hidden = !demo.sesiones.some((s) => s.estado === 'espera'); }

function hilos(contenedor, max) {
  contenedor.replaceChildren();
  puntoEspera();
  if (!demo.sesiones.length) {
    const v = el('div', 'telar-vacio'); const n = el('div', 'nudos'); for (let i = 0; i < 4; i++) n.append(el('span'));
    v.append(n, el('p', null, 'Claude en reposo: no hay sesiones abiertas. Cuando abras una, su hilo cuelga de acá.'));
    contenedor.append(v); return;
  }
  demo.sesiones.slice(0, max).forEach((s) => {
    const h = el('button', 'hilo ' + s.estado); h.setAttribute('aria-label', `${s.proyecto}: ${s.detalle}, ${s.tiempo}`);
    h.dataset.id = s.id;
    const u = el('span', 'urdimbre'); u.append(el('span', 'tramo'));
    // terminó: la pesa cuelga del nudo de remate; falló: la pesa cayó y descansa en el suelo del telar
    let pesaAbajo = el('span', 'pesa');
    if (s.estado === 'termino') { u.append(svgUse('nudo', 'remate'), el('span', 'pesa')); pesaAbajo = el('span', 'pesa hueco'); }
    if (s.estado === 'fallo') { u.append(svgUse('hebras', 'remate')); pesaAbajo.classList.add('caida'); }
    s.subagentes.slice(0, 4).forEach((sa, i) => u.append(trama(sa, i)));
    h.append(u, pesaAbajo, el('h3', null, s.proyecto), el('span', 'estado', `${s.detalle} · ${s.tiempo}`));
    h.addEventListener('click', () => sesion(s));
    contenedor.append(h);
  });
}

function listaSubagentes(s) {
  const lista = el('div', 'lista');
  if (!s.subagentes.length) lista.append(el('p', 'vacio', 'Esta sesión no lanzó subagentes.'));
  s.subagentes.forEach((sa) => {
    const f = el('div', 'sub');
    const st = { hecho: 'terminó', corriendo: 'corriendo', mal: 'falló' }[sa.estado];
    f.append(el('b', null, sa.tipo), el('span', 'st ' + sa.estado, st), el('p', null, sa.resumen || sa.tarea), el('span', 't', sa.t));
    lista.append(f);
  });
  return lista;
}

function sesion(s) {
  const v = $('#vista-sesion'); v.replaceChildren();
  const cab = el('div', 'cabeza');
  const vol = el('button', 'volver'); vol.append(icono('i-volver'), 'Volver'); vol.addEventListener('click', () => mostrar(ultimaPestana));
  cab.append(vol, el('h2', null, s.proyecto), el('p', 'estado', `${s.detalle} · ${s.tiempo}`));
  const det = el('p', 'detalle-sesion', REAL ? 'Leyendo modelo y tokens…' : 'claude-opus-5-5 · contexto 326 k tokens · última respuesta 648 tokens');
  cab.append(det);
  v.append(cab, listaSubagentes(s)); mostrar('sesion');
  if (REAL) pedirDetalle(s.id, det);
}

// W2 (FR-012): modelo y tokens del último mensaje; Cloto nunca manda texto de la conversación (T-24)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const miles = (n) => (n >= 1000 ? Math.round(n / 1000).toLocaleString('es-AR') + ' k' : String(n));
async function pedirDetalle(id, p) {
  if (!UUID.test(id)) { p.textContent = 'Sin detalle para esta sesión'; return; }
  const r = await Moiras.api('GET', `/api/v1/sesiones/${id}/detalle`);
  const d = r.datos;
  if (r.status === 200 && r.verificada && d && typeof d.modelo === 'string' && Number.isInteger(d.contexto) && Number.isInteger(d.salida)) {
    p.textContent = `${d.modelo} · contexto ${miles(d.contexto)} tokens · última respuesta ${miles(d.salida)} tokens`;
  } else p.textContent = 'Sin detalle para esta sesión';
}

// Notebook: al lado del telar, la sesión que te espera (o la primera que trabaja)
function panelSesion() {
  const p = $('#panel-sesion'); p.replaceChildren();
  const s = demo.sesiones.find((x) => x.estado === 'espera') || demo.sesiones.find((x) => x.estado === 'trabajando');
  if (s) p.append(el('h2', null, s.proyecto), el('p', 'estado', `${s.detalle} · ${s.tiempo}`), listaSubagentes(s));
  else p.append(el('p', 'vacio', 'Ninguna sesión te espera.'));
  // Debajo: todas las sesiones, de un vistazo
  const todas = el('div', 'todas'); todas.append(el('h3', null, 'Todas las sesiones'));
  const ul = el('ul');
  demo.sesiones.forEach((x) => {
    const li = el('li', x.estado); li.append(el('span', 'nom', x.proyecto), el('span', 'st', x.detalle), el('span', 't', x.tiempo));
    li.addEventListener('click', () => sesion(x)); ul.append(li);
  });
  todas.append(ul); p.append(todas);
}

// Desarrollos en curso (FR-008, desarrollos-v1 §4): la PC lista y resuelve carpetas, programas y servidores;
// el teléfono solo manda id + acción. La página de un servidor se abre en Chrome (nunca en este WebView).
const abiertosDes = new Set();   // proyectos desplegados: el sondeo no los cierra
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fechaCorta(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return '';
  const hoy = new Date(); const esHoy = +m[1] === hoy.getFullYear() && +m[2] === hoy.getMonth() + 1 && +m[3] === hoy.getDate();
  return esHoy ? 'hoy' : `${+m[3]} ${MESES[+m[2] - 1]}`;
}
let firmaDes = '';
async function pedirDesarrollos() {
  if (!REAL) return null;
  const r = await Moiras.api('GET', '/api/v1/desarrollos');
  if (r.status !== 200 || !r.verificada || !r.datos || !Array.isArray(r.datos.desarrollos)) return null;
  const lista = r.datos.desarrollos.filter((d) => d && typeof d.id === 'string').map((d) => ({
    id: d.id, estado: typeof d.estado === 'string' ? d.estado : '', fecha: fechaCorta(d.actualizado),
    servidor: d.servidor && typeof d.servidor === 'object' ? { estado: String(d.servidor.estado), puerto: d.servidor.puerto, detalle: d.servidor.detalle } : null
  }));
  const firma = JSON.stringify(lista);
  if (firma !== firmaDes) { firmaDes = firma; demo.desarrollos = lista; desarrollos(); }
  return lista;
}
setInterval(() => { if (REAL && !document.hidden && !$('#vista-desarrollos').hidden) pedirDesarrollos(); }, 2000);

async function abrirServidor(id) {
  const l = await pedirDesarrollos();   // el nativo solo abre puertos de una lista verificada con «listo»
  const s = l && l.find((d) => d.id === id)?.servidor;
  if (!s || s.estado !== 'listo') return avisar('El servidor no está listo');
  if (await Moiras.abrirPagina(s.puerto)) avisar('Abriendo la página en Chrome'); else avisar('No se pudo abrir la página');
}
async function esperarServidor(id) {
  const hasta = Date.now() + 35000;
  while (Date.now() < hasta) {
    await new Promise((r) => setTimeout(r, 1000));
    const s = (await pedirDesarrollos())?.find((d) => d.id === id)?.servidor;
    if (s?.estado === 'listo') return abrirServidor(id);
    if (s?.estado === 'fallo') return avisar('No se pudo: ' + (s.detalle || 'El servidor no arrancó'));
  }
  avisar('No se pudo: El servidor no arrancó');
}
const NOMBRE_ACCION = { claude: 'Claude Code', vscode: 'VS Code', servidor: 'Servidor' };
async function tocarDes(d, accion, b) {
  if (!REAL) { avisar('Abriendo en la PC…'); setTimeout(() => avisar('Listo: ' + NOMBRE_ACCION[accion] + ' abierto'), 1200); return; }
  if (b._ocupado) return;
  b._ocupado = true; Moiras.vibrar(20);
  const r = await Moiras.api('POST', `/api/v1/desarrollos/${d.id}/${accion}`, {});
  b._ocupado = false;
  const x = r.datos || {};
  if (r.status === 0 || !r.verificada) return fallaBoton(b, 'la PC no respondió');
  if (r.status === 404) return fallaBoton(b, 'la PC ya no tiene ese desarrollo');
  if (r.status === 429) return fallaBoton(b, 'demasiados toques seguidos');
  if (r.status !== 200) return fallaBoton(b, 'respuesta inesperada (' + r.status + ')');
  if (x.resultado === 'hecho') { Moiras.vibrar(15); return avisar('Listo: ' + NOMBRE_ACCION[accion] + ' abierto en la PC'); }
  if (x.resultado === 'confirmar-en-pc') return avisar('Confirmá el servidor en la PC y tocá «Servidor» de nuevo');
  if (x.resultado === 'listo') return abrirServidor(d.id);
  if (x.resultado === 'arrancando') { avisar('Arrancando el servidor…'); return esperarServidor(d.id); }
  fallaBoton(b, x.detalle || 'no se pudo abrir');
}

function desarrollos() {
  const ul = $('#lista-des'); ul.replaceChildren();
  if (!demo.desarrollos.length) { ul.append(el('li', 'vacio', 'No hay desarrollos en curso en P:\\Desarrollos. Un proyecto aparece cuando tiene resumen/RESUMEN.md.')); return; }
  demo.desarrollos.forEach((d) => {
    const li = el('li', 'des'); const b = el('button');
    const abierto = abiertosDes.has(d.id); b.setAttribute('aria-expanded', String(abierto));
    const izq = el('span'); izq.append(el('span', 'nom', d.id), el('br'), el('span', 'info', d.estado)); b.append(izq, el('span', 'info', d.fecha));
    const bot = el('div', 'botones'); bot.hidden = !abierto;
    const accionDes = (accion, ic) => {
      const x = el('button', 'boton'); x.append(logoDe({ id: accion }, 'fila-logo') ?? icono(ic), el('span', null, NOMBRE_ACCION[accion]));
      x.addEventListener('click', () => tocarDes(d, accion, x)); return x;
    };
    bot.append(accionDes('claude', 'i-claude'), accionDes('vscode', 'i-code'));
    if (d.servidor) {   // AC-020: sin servidor registrado en la PC, no hay botón
      const s = accionDes('servidor', 'i-server');
      if (d.servidor.estado === 'listo') s.lastChild.textContent = 'Servidor · ver página';
      else if (d.servidor.estado === 'arrancando') s.lastChild.textContent = 'Servidor · arrancando…';
      bot.append(s);
    }
    b.addEventListener('click', () => {
      const abrir = bot.hidden; bot.hidden = !abrir; b.setAttribute('aria-expanded', String(abrir));
      if (abrir) abiertosDes.add(d.id); else abiertosDes.delete(d.id);
    });
    li.append(b, bot); ul.append(li);
  });
}

let ultimaPestana = 'inicio';
function mostrar(vista) {
  document.querySelectorAll('.vista').forEach((v) => { v.hidden = v.id !== 'vista-' + vista; });
  document.querySelectorAll('[role=tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.vista === vista)));
  if (vista !== 'sesion') ultimaPestana = vista;
  if (vista === 'desarrollos') pedirDesarrollos();
  if (vista === 'claude') pedirCuotas();
  if (vista === 'tablero' && REAL) { pedirProcesos(); pedirTablero2(); }
}
async function pedirCuotas() {
  if (!REAL) return pintarCuotas();
  const q = await Moiras.api('GET', '/api/v1/claude/cuotas');
  if (q.status === 200 && q.verificada && q.datos && typeof q.datos === 'object') demo.cuotas = q.datos;
  pintarCuotas();
}
document.querySelectorAll('[role=tab]').forEach((t) => t.addEventListener('click', () => mostrar(t.dataset.vista)));

// Átropos: cola de permisos, doble toque en riesgo alto, vencimiento a 120 s (BR-004, BR-005)
// En modo real la tarjeta sale de `permisos` de /estado y las decisiones las toma Cloto (atropos-v1 §4, §5);
// en demostración, de datos locales y el doble toque es local.
let cola = [], restante = 0, tic = null, confirmando = null;
let enviando = false, tokenConfirmacion = null, msjPie = '', msjPieHasta = 0, desfase = 0;
const descartados = new Set(), vistos = new Set();
const ID_PERMISO = /^[A-Za-z0-9_-]{22}$/;

function abrirPermisos(lista) {
  // Demostración: cada permiso vence 120 s después de mostrarse
  cola = lista.map((p) => ({ ...p, vence: Date.now() + 120000 })); if (cola.length) pintarPermiso();
}
function textoRiesgo(p) { return REAL ? (p.alto ? 'Riesgo alto: ' + (p.motivos.join(', ') || 'no se puede analizar') : '') : (p.riesgo ? 'Riesgo alto: ' + p.riesgo : ''); }
function esAlto(p) { return REAL ? p.alto : !!p.riesgo; }
function pintarPermiso() {
  const p = cola[0]; const d = $('#atropos');
  $('#at-cola').textContent = cola.length > 1 ? `1 de ${cola.length}` : '';
  const donde = $('#at-donde');
  if (REAL) { donde.replaceChildren(p.proyecto + ' ', el('span', null, `· ${p.herramienta}`)); $('#at-que').hidden = true; }
  else { const s = sesionPorId(p.sesion); donde.replaceChildren(s.proyecto + ' ', el('span', null, `· ${p.herramienta} · el hilo que te espera`)); $('#at-que').hidden = false; $('#at-que').textContent = p.que; }
  const cmd = $('#at-cmd'); cmd.textContent = REAL ? p.detalle : p.cmd; cmd.scrollTop = 0;
  const riesgo = textoRiesgo(p);
  $('#at-riesgo').hidden = !riesgo; $('#at-riesgo-txt').textContent = riesgo;
  tokenConfirmacion = null; enviando = false; msjPie = ''; botones();
  restaurarAprobar();
  clearInterval(tic); tic = setInterval(tictac, 1000); tictac();
  if (!d.open) d.showModal();
  $('#at-titulo').focus();
  // En modo real el aviso (sonido, vibración, pantalla) es nativo; acá solo en demostración
  if (!REAL && navigator.vibrate) navigator.vibrate([60, 40, 60]);
}
function restaurarAprobar() {
  clearTimeout(confirmando); tokenConfirmacion = null;
  const ap = $('#at-aprobar'); ap.textContent = 'Aprobar'; ap.classList.remove('confirmar');
}
function botones() { $('#at-aprobar').disabled = enviando; $('#at-denegar').disabled = enviando; }
function tictac() {
  const p = cola[0]; if (!p) return;
  // La cuenta sale de `vence` (hora de la PC); `desfase` corrige el reloj del teléfono si Cloto informa su hora.
  restante = Math.max(0, Math.ceil((p.vence - (Date.now() + desfase)) / 1000));
  if (p.creado) restante = Math.min(restante, Math.ceil((p.vence - p.creado) / 1000));
  if (restante <= 0) { cerrarPermiso('Decidí en la terminal'); return; }
  pie();
}
function pie() {
  const m = Math.floor(restante / 60), s = String(restante % 60).padStart(2, '0');
  $('#at-pie').textContent = Date.now() < msjPieHasta ? msjPie : `Si no respondés, decide la terminal (${m}:${s})`;
}
function mensajePie(texto) { msjPie = texto; msjPieHasta = Date.now() + 4000; pie(); }
function cerrarPermiso(msj) {
  clearInterval(tic); clearTimeout(confirmando);
  const p = cola.shift(); if (REAL && p) descartados.add(p.id);
  avisar(msj);
  if (cola.length) pintarPermiso(); else { $('#atropos').close(); if (REAL) Moiras.permisoFin(); }
}

// Modo real: normaliza lo que llega de Cloto (nada de lo que no venga se inventa) y lo pone en la cola.
function aPermiso(x) {
  const t = (v) => (typeof v === 'string' ? v : '');
  const n = (v) => (Number.isFinite(v) ? v : 0);
  return {
    id: t(x.id), sesion: t(x.sesion), proyecto: t(x.proyecto), herramienta: t(x.herramienta), detalle: t(x.detalle),
    alto: x.riesgo !== 'normal', // ante la duda, alto (solo informativo: quien exige el doble toque es Cloto)
    motivos: (Array.isArray(x.motivos) ? x.motivos : []).filter((m) => typeof m === 'string' && m),
    creado: n(x.creado), vence: n(x.vence)
  };
}
function ponerPermisos(lista, ahoraPc) {
  if (Number.isFinite(ahoraPc)) desfase = ahoraPc - Date.now();
  const crudos = lista.filter((x) => x && ID_PERMISO.test(x.id));
  const ids = new Set(crudos.map((x) => x.id));
  for (const i of descartados) if (!ids.has(i)) descartados.delete(i);
  for (const i of vistos) if (!ids.has(i)) vistos.delete(i);
  const nuevos = crudos.filter((x) => !descartados.has(x.id)).map(aPermiso);
  const hayNuevo = nuevos.some((p) => !vistos.has(p.id));
  nuevos.forEach((p) => vistos.add(p.id));
  if (hayNuevo) Moiras.permisoNuevo();
  const abierto = cola.length ? cola[0].id : null;
  cola = nuevos;
  if (!cola.length) {
    if (abierto) { clearInterval(tic); clearTimeout(confirmando); avisar('Decidí en la terminal'); $('#atropos').close(); Moiras.permisoFin(); }
    return;
  }
  if (cola[0].id !== abierto) { if (abierto) avisar('Decidí en la terminal'); pintarPermiso(); }
  else { $('#at-cola').textContent = cola.length > 1 ? `1 de ${cola.length}` : ''; tictac(); }
}
async function decidir(decision, confirmacion) {
  const p = cola[0]; if (!p || enviando) return;
  enviando = true; botones();
  const cuerpo = confirmacion ? { decision, confirmacion } : { decision };
  const r = await Moiras.api('POST', `/api/v1/permisos/${p.id}/decision`, cuerpo);
  enviando = false;
  if (!cola.length || cola[0].id !== p.id) return; // mientras tanto lo cerró el sondeo
  botones();
  const res = r.datos && r.datos.resultado, err = r.datos && r.datos.error;
  if (r.status !== 0 && !r.verificada) { mensajePie('No pude verificar la respuesta de la PC. Probá de nuevo.'); restaurarAprobar(); return; }
  if (r.status === 200 && res === 'aplicado') cerrarPermiso(decision === 'aprobar' ? 'Aprobado' : 'Denegado');
  else if (r.status === 200 && res === 'ya-respondido') cerrarPermiso('Ya respondido');
  else if (r.status === 200 && res === 'requiere-confirmacion' && decision === 'aprobar' && !confirmacion && typeof r.datos.confirmacion === 'string') {
    // Cloto exige el segundo toque: el botón pasa a «Confirmar» durante 5 s
    tokenConfirmacion = r.datos.confirmacion;
    const b = $('#at-aprobar'); b.classList.add('confirmar'); b.textContent = 'Confirmar (5 s)';
    confirmando = setTimeout(restaurarAprobar, 5000);
  }
  else if (r.status === 404 || (r.status === 409 && err === 'vencido')) cerrarPermiso('Decidí en la terminal');
  else if (r.status === 409 && err === 'confirmacion-invalida') { restaurarAprobar(); mensajePie('La confirmación venció: tocá Aprobar de nuevo.'); }
  else if (r.status === 0) { restaurarAprobar(); mensajePie('No llegó a la PC. Probá de nuevo.'); }
  else { restaurarAprobar(); mensajePie('La PC rechazó la decisión.'); }
}
$('#at-denegar').addEventListener('click', () => { if (REAL) decidir('denegar'); else cerrarPermiso('Denegado'); });
$('#at-aprobar').addEventListener('click', (e) => {
  const b = e.currentTarget; const p = cola[0];
  if (REAL) { if (tokenConfirmacion) decidir('aprobar', tokenConfirmacion); else decidir('aprobar'); return; }
  if (p.riesgo && !b.classList.contains('confirmar')) {
    b.classList.add('confirmar'); b.textContent = 'Confirmar (5 s)';
    confirmando = setTimeout(() => { b.classList.remove('confirmar'); b.textContent = 'Aprobar'; }, 5000); return;
  }
  cerrarPermiso('Aprobado');
});
$('#atropos').addEventListener('cancel', (e) => e.preventDefault());

// Emparejar (SCR-001) — demostración
if (!REAL) $('#emp-boton').addEventListener('click', () => {
  $('#emp-codigo').hidden = false; $('#emp-codigo').textContent = '482 913';
  $('#emp-texto').textContent = 'Confirmá este código en la ventana que se abrió en la PC.';
  $('#emp-boton').disabled = true;
  setTimeout(() => {
    document.querySelector('.pestanas').hidden = false; $('#conexion').textContent = 'PC conectada'; $('#conexion').classList.remove('caida');
    mostrar('inicio'); avisar('Emparejado: moto e22');
  }, 2500);
});

// W9 (FR-019): temporizador. La cuenta en pantalla sale de la hora de fin; el aviso lo dispara el nativo
// (vibración, sonido y pantalla encendida aunque esté atenuada, AC-030), así no depende de que el WebView siga despierto.
const temp = { min: 25, modo: 'Foco', fin: null, tic: null };
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
function pintarTemporizador() {
  const total = temp.min * 60;
  const resta = temp.fin ? Math.max(0, Math.ceil((temp.fin - Date.now()) / 1000)) : total;
  $('#temp-cuenta').textContent = mmss(resta);
  $('#temp-modo').textContent = temp.modo;
  $('#temp-avance').setAttribute('stroke-dashoffset', String(100 - (resta / total) * 100));
  $('.temporizador').classList.toggle('quieto', !temp.fin);
  $('#temp-iniciar').disabled = !!temp.fin; $('#temp-cancelar').disabled = !temp.fin;
  document.querySelectorAll('.temp-preset').forEach((b) => { b.disabled = !!temp.fin; b.setAttribute('aria-pressed', String(Number(b.dataset.min) === temp.min && b.dataset.modo === temp.modo)); });
  $('#punto-temporizador').hidden = !temp.fin;
  if (temp.fin && resta === 0) terminarTemporizador(false);
}
function terminarTemporizador(cancelado) {
  clearInterval(temp.tic); temp.tic = null; temp.fin = null;
  if (cancelado) Moiras.cancelarTemporizador();
  if (!cancelado) { avisar(temp.modo + ': terminó'); if (!REAL && navigator.vibrate) navigator.vibrate([300, 150, 300]); }
  pintarTemporizador();
}
async function iniciarTemporizador() {
  const segundos = temp.min * 60;
  if (REAL && !(await Moiras.temporizador(segundos))) return avisar('No se pudo iniciar el temporizador');
  Moiras.vibrar(20);
  temp.fin = Date.now() + segundos * 1000;
  temp.tic = setInterval(pintarTemporizador, 1000);
  pintarTemporizador();
}
document.querySelectorAll('.temp-preset').forEach((b) => b.addEventListener('click', () => { temp.min = Number(b.dataset.min); temp.modo = b.dataset.modo; pintarTemporizador(); }));
$('#temp-iniciar').addEventListener('click', iniciarTemporizador);
$('#temp-cancelar').addEventListener('click', () => terminarTemporizador(true));
document.addEventListener('visibilitychange', () => { if (!document.hidden) pintarTemporizador(); });

reloj(); setInterval(reloj, 15000); pintarTemporizador(); pintarClima();
if (REAL) { demo.cuotas = null; demo.multimedia = null; demo.procesos = null; demo.sitios = null; demo.github = null; demo.pendientes = null; }   // en modo real nunca se muestran datos de demostración
pintarCuotas(); pintarSonando(); pintarProcesos(); pintarTablero2();
metricas(); acciones(); pintarPanel(); hilos($('#telar-inicio'), 5); hilos($('#telar-claude'), 6); desarrollos(); panelSesion();
if (ESTADO === 'emparejar') {
  mostrar('emparejar'); document.querySelector('.pestanas').hidden = true;
  $('#conexion').textContent = 'Sin emparejar'; $('#conexion').classList.add('caida');
}
if (ESTADO === 'sin-conexion') {
  document.body.classList.add('sin-conexion'); $('#franja').hidden = false;
  $('#ultimo').textContent = hhmm(new Date(Date.now() - 3 * 60000));
  $('#conexion').textContent = 'Sin conexión'; $('#conexion').classList.add('caida');
}
if (ESTADO === 'permiso' || ESTADO === 'permiso-alto') setTimeout(() => abrirPermisos(demo.permisos), 300);

// ---- Modo real: sesiones de Claude Code desde /estado (FR-003, FR-004) ----
// «inactiva» y «cerrada» se dibujan como hilo en reposo (forma de «terminó»); el texto conserva el detalle real.
const FORMA_HILO = { espera: 'espera', trabajando: 'trabajando', termino: 'termino', fallo: 'fallo', inactiva: 'termino', cerrada: 'termino' };
const SUB_ESTADOS = ['corriendo', 'hecho', 'mal'];
function aSesion(x) {
  const t = (v) => (typeof v === 'string' ? v : '');
  return {
    id: t(x.id), proyecto: t(x.proyecto), estado: FORMA_HILO[x.estado] || 'termino', detalle: t(x.detalle), tiempo: t(x.tiempo),
    subagentes: (Array.isArray(x.subagentes) ? x.subagentes : []).map((sa) => ({
      tipo: t(sa.tipo), estado: SUB_ESTADOS.includes(sa.estado) ? sa.estado : 'corriendo', tarea: t(sa.tarea), resumen: t(sa.resumen), t: t(sa.t)
    }))
  };
}
let firmaSesiones = '';
function pintarSesiones(lista) {
  demo.sesiones = lista.map(aSesion);
  // Los hilos solo se redibujan si cambia su forma (no reinicia las animaciones); el tiempo se actualiza en el sitio.
  const firma = JSON.stringify(demo.sesiones.map((s) => [s.id, s.proyecto, s.estado, s.detalle, s.subagentes.map((a) => [a.tipo, a.estado])]));
  if (firma !== firmaSesiones) {
    firmaSesiones = firma;
    hilos($('#telar-inicio'), 5); hilos($('#telar-claude'), 6);
  } else {
    document.querySelectorAll('.hilo[data-id]').forEach((h) => {
      const s = sesionPorId(h.dataset.id); const e = h.querySelector('.estado');
      if (s && e) e.textContent = `${s.detalle} · ${s.tiempo}`;
    });
  }
  panelSesion();
}

// ---- Modo real: emparejar con Cloto y vigilar la conexión (FR-001, FR-009, BR-009) ----
let ultimoDato = 0, vigilando = false;
function conexion(ok) {
  const c = $('#conexion');
  if (ok) {
    ultimoDato = Date.now(); c.textContent = 'PC conectada'; c.classList.remove('caida');
    $('#franja').hidden = true; document.body.classList.remove('sin-conexion');
  } else if (Date.now() - ultimoDato > 10000) {
    c.textContent = 'Sin conexión'; c.classList.add('caida'); $('#franja').hidden = false;
    $('#ultimo').textContent = ultimoDato ? hhmm(new Date(ultimoDato)) : '--:--';
    document.body.classList.add('sin-conexion');
  }
}
function noVerificada() {
  const c = $('#conexion');
  c.textContent = 'PC no verificada'; c.classList.add('caida');
  $('#franja').hidden = true; document.body.classList.remove('sin-conexion');
}
function vigilar() {
  if (vigilando) return; vigilando = true;
  const vuelta = async () => {
    const r = await Moiras.api('GET', '/api/v1/estado');
    if (r.status !== 0 && !r.verificada) {
      // Respuesta sin firma válida (protocolo v1 §3): no se usa y no se borra nada.
      noVerificada();
    } else if (r.status === 200) {
      conexion(true);
      const pc = r.datos && r.datos.pc;
      if (pc) {
        demo.pc = { cpu: pc.cpu, ram: pc.ram, gpu: pc.gpu, red: pc.red };
        demo.discos = (pc.discos || []).map((d) => [d.unidad, Math.round(d.porcentaje)]);
        metricas();
      }
      if (r.datos && Array.isArray(r.datos.sesiones)) pintarSesiones(r.datos.sesiones);
      if (r.datos && Array.isArray(r.datos.permisos)) ponerPermisos(r.datos.permisos, r.datos.ahora);
      if (r.datos && Array.isArray(r.datos.acciones)) ponerAcciones(r.datos.acciones, r.datos.panel);
    }
    else if (r.status === 401) { vigilando = false; await Moiras.olvidar(); pantallaEmparejar(); avisar('Este teléfono ya no está autorizado'); return; }
    else conexion(false);
    // ≤ 1 s: con un permiso pendiente la decisión no espera (atropos-v1 §5) y el aviso llega en ≤ 2 s (AC-010)
    setTimeout(vuelta, 1000);
  };
  vuelta();
}
let modelo = 'Teléfono';
function pantallaEmparejar() {
  mostrar('emparejar'); document.querySelector('.pestanas').hidden = true;
  $('#conexion').textContent = 'Sin emparejar'; $('#conexion').classList.add('caida');
  $('#emp-codigo').hidden = true; $('#emp-form').hidden = true; $('#emp-boton').hidden = false;
  $('#emp-boton').disabled = false; $('#emp-boton').textContent = 'Emparejar';
  $('#emp-texto').textContent = 'Tocá «Emparejar»: la PC mostrará un código de 6 dígitos para escribir acá.';
}
function empReintentar(texto) {
  $('#emp-form').hidden = true; $('#emp-boton').hidden = false;
  $('#emp-texto').textContent = texto;
  $('#emp-boton').disabled = false; $('#emp-boton').textContent = 'Reintentar';
}
async function emparejar() {
  $('#emp-boton').disabled = true; $('#emp-texto').textContent = 'Pidiendo a la PC…';
  const r = await Moiras.api('POST', '/api/v1/emparejamientos', { nombre: modelo.slice(0, 40) });
  if (r.status !== 201) {
    $('#emp-texto').textContent = r.status === 0 ? 'No encuentro la PC: revisá el cable y que Cloto esté abierto.'
      : r.status === 429 ? 'Ya hay un emparejamiento en curso: esperá un momento y reintentá.' : 'La PC rechazó el pedido.';
    $('#emp-boton').disabled = false; $('#emp-boton').textContent = 'Reintentar'; return;
  }
  // El código ya no viaja: está en la pantalla de la PC y se escribe acá (protocolo v1 §4).
  idEmparejamiento = r.datos.id;
  $('#emp-boton').hidden = true; $('#emp-form').hidden = false;
  $('#emp-texto').textContent = 'Mirá la pantalla de la PC y escribí el código acá.';
  $('#emp-error').textContent = ''; $('#emp-entrada').value = ''; $('#emp-entrada').focus();
}
let idEmparejamiento = null, enviandoCodigo = false;
async function confirmarCodigo(ev) {
  ev.preventDefault();
  if (enviandoCodigo || !idEmparejamiento) return;
  const codigo = $('#emp-entrada').value.trim();
  if (!/^[0-9]{6}$/.test(codigo)) { $('#emp-error').textContent = 'El código tiene 6 dígitos.'; return; }
  enviandoCodigo = true; $('#emp-confirmar').disabled = true; $('#emp-error').textContent = '';
  const r = await Moiras.confirmar(idEmparejamiento, codigo);
  enviandoCodigo = false; $('#emp-confirmar').disabled = false;
  if (r.aprobado) {
    idEmparejamiento = null;
    document.querySelector('.pestanas').hidden = false; mostrar('inicio'); conexion(true);
    avisar('Emparejado: ' + modelo); Moiras.vibrar(60); vigilar(); return;
  }
  const estado = r.datos && r.datos.estado;
  if (r.status === 403 && estado === 'codigo-incorrecto') {
    const n = Number(r.datos.intentos);
    $('#emp-error').textContent = 'Código incorrecto, te quedan ' + n + (n === 1 ? ' intento' : ' intentos');
    $('#emp-entrada').value = ''; $('#emp-entrada').focus();
  } else if (r.status === 409) {
    idEmparejamiento = null;
    empReintentar('Se canceló o venció el emparejamiento: reintentá.');
  } else if (r.status === 0) {
    $('#emp-error').textContent = 'No encuentro la PC: revisá el cable y que Cloto esté abierto.';
  } else {
    $('#emp-error').textContent = 'No pude verificar la respuesta de la PC. Probá de nuevo.';
  }
}
if (REAL) {
  $('#emp-boton').addEventListener('click', emparejar);
  $('#emp-form').addEventListener('submit', confirmarCodigo);
  Moiras.info().then((info) => {
    modelo = info.modelo || modelo;
    if (info.emparejado) { mostrar('inicio'); vigilar(); } else pantallaEmparejar();
  });
}
