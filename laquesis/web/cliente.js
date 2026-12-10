'use strict';
// Cliente de Láquesis: dentro de la app habla con Cloto a través del puente nativo `window.moiras`
// (la credencial queda en la parte nativa). En un navegador común, o con ?demo, no hay puente: modo demostración.
(function () {
  const real = typeof window.moiras !== 'undefined' && !new URLSearchParams(location.search).has('demo');
  let siguiente = 1;
  const pendientes = new Map();

  if (real) {
    window.moiras.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      const resolver = pendientes.get(m.id);
      if (resolver) { pendientes.delete(m.id); resolver(m); }
    };
  }

  function enviar(mensaje) {
    return new Promise((resolve) => {
      const id = siguiente++;
      pendientes.set(id, resolve);
      window.moiras.postMessage(JSON.stringify({ ...mensaje, id }));
      setTimeout(() => { if (pendientes.has(id)) { pendientes.delete(id); resolve({ id, status: 0, cuerpo: 'tiempo-agotado' }); } }, 8000);
    });
  }

  async function api(metodo, ruta, cuerpo) {
    const r = await enviar({ tipo: 'api', metodo, ruta, ...(cuerpo ? { cuerpo } : {}) });
    let datos = null; try { datos = JSON.parse(r.cuerpo); } catch { datos = null; }
    return { status: r.status, datos, verificada: r.verificada === true };
  }

  // La parte nativa calcula la prueba con el código y verifica la firma de la PC; acá no vuelve ninguna credencial.
  async function confirmar(emparejamiento, codigo) {
    const r = await enviar({ tipo: 'confirmar', emparejamiento, codigo });
    let datos = null; try { datos = JSON.parse(r.cuerpo); } catch { datos = null; }
    return { status: r.status, datos, aprobado: r.aprobado === true };
  }

  window.Moiras = {
    real,
    info: () => enviar({ tipo: 'info' }),
    olvidar: () => enviar({ tipo: 'olvidar' }),
    vibrar: (ms) => { if (real) window.moiras.postMessage(JSON.stringify({ tipo: 'vibrar', ms })); else if (navigator.vibrate) navigator.vibrate(ms); },
    // Aviso nativo: la interfaz solo dice «hay un permiso nuevo» / «ya no hay»; el nativo no recibe datos del permiso
    permisoNuevo: () => { if (real) window.moiras.postMessage(JSON.stringify({ tipo: 'permiso-nuevo' })); },
    permisoFin: () => { if (real) window.moiras.postMessage(JSON.stringify({ tipo: 'permiso-fin' })); },
    // Página de un servidor (desarrollos v1 §4): el nativo la abre en Chrome solo si Cloto informó ese puerto «listo»
    abrirPagina: async (puerto) => (real ? (await enviar({ tipo: 'abrir-pagina', puerto })).ok === true : false),
    // W9 (widgets v1): el nativo cuenta el tiempo y avisa al terminar; la interfaz solo manda los segundos
    temporizador: async (segundos) => (real ? (await enviar({ tipo: 'temporizador', segundos })).ok === true : true),
    cancelarTemporizador: () => { if (real) window.moiras.postMessage(JSON.stringify({ tipo: 'temporizador-cancelar' })); },
    api,
    confirmar
  };
})();
