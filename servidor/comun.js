/** Un error que se le puede mostrar a la persona. */
export class Aviso extends Error {
  constructor(estado, mensaje) { super(mensaje); this.estado = estado; }
}

export const exigir = (condicion, mensaje, estado = 400) => { if (!condicion) throw new Aviso(estado, mensaje); };

export function texto(valor, nombre, max = 200) {
  exigir(typeof valor === 'string' && valor.trim(), `Falta completar: ${nombre}.`);
  exigir(valor.trim().length <= max, `${nombre}: máximo ${max} letras.`);
  return valor.trim();
}

export function esFecha(f) {
  return typeof f === 'string' && /^\d{4}-\d\d-\d\d$/.test(f) && !Number.isNaN(Date.parse(f)) && new Date(f).toISOString().slice(0, 10) === f;
}

export const sumarDias = (fecha, n) => new Date(Date.parse(fecha) + n * 864e5).toISOString().slice(0, 10);
export const diaSemana = (fecha) => new Date(fecha).getUTCDay();

/** Fecha y hora de Bolivia (UTC-4 todo el año), sin depender de la zona del servidor. */
export function enBolivia(ahora = new Date()) {
  const [fecha, resto] = new Date(ahora.getTime() - 4 * 36e5).toISOString().split('T');
  return { fecha, hora: resto.slice(0, 5) };
}
