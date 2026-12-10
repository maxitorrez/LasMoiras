// W3 (FR-013, widgets-v1): historial de las métricas de la PC en un anillo (300 muestras = 10 min a 2 s).
const porcentaje = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : null);
const positivo = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

export function crearHistorial({ capacidad = 300 } = {}) {
  const anillo = [];
  return {
    agregar({ ts, cpu, ram, gpu, red }) {
      anillo.push({ ts, cpu: porcentaje(cpu), ram: porcentaje(ram), gpu: porcentaje(gpu), red: positivo(red) });
      if (anillo.length > capacidad) anillo.splice(0, anillo.length - capacidad);
    },
    lista: () => anillo.map((m) => ({ ...m }))
  };
}
