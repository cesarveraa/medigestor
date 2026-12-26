import { useCallback, useEffect, useState } from 'react';

export interface Usuario { id: number; rol: 'clinica' | 'paciente'; nombre: string; correo: string }
export interface Especialidad { id: number; nombre: string; precio: number }
export interface Medico { id: number; nombre: string; especialidad: number; desde: string; hasta: string }
export interface Catalogo { fecha: string; hora: string; especialidades: Especialidad[]; medicos: Medico[] }
export interface Cita {
  id: number; fecha: string; hora: string; motivo: string; estado: 'programada' | 'atendida' | 'cancelada'; medico: number; nombreMedico: string;
  especialidad: number; nombreEspecialidad: string; paciente: number; nombrePaciente: string; telefono: string; seguro: string | null; factura: number | null; pagada: string | null;
}
export interface Agenda { fecha: string; hora: string; citas: Cita[]; semana: { fecha: string; citas: number }[] }
export interface Cuenta { precio: number; total: number; cubre: number; paga: number; cobertura: number; seguro: string | null }
export type Metodo = 'efectivo' | 'tarjeta' | 'transferencia';
export interface Factura {
  id: number; numero: number; cita: number; emitida: string; total: number; cubre: number; paciente_paga: number; metodo: Metodo | null; pagada: string | null; seguro_pagado: string | null;
  anulada: string | null; motivo_anulacion: string | null; fecha: string; hora: string; motivo: string; paciente: string; poliza: string | null; medico: string; especialidad: string; seguro: string | null;
}
export interface Convenio { especialidad: number; precio: number; cobertura: number }
export interface Aseguradora { id: number; nombre: string; correo: string; telefono: string; afiliados: number; debe: number; convenios: Convenio[] }
export interface Paciente { id: number; nombre: string; telefono: string; aseguradora: number | null; poliza: string | null }
export interface Campana { id: number; titulo: string; texto: string; desde: string; hasta: string; especialidad: number | null; nombreEspecialidad: string | null; publicada: string | null; mensajes: number }
export interface Mensaje { id: number; texto: string; creado: string; recordatorio: number; nombre: string; telefono: string }

export async function pedir<T>(ruta: string, metodo = 'GET', cuerpo?: object): Promise<T> {
  const r = await fetch(`/api${ruta}`, { method: metodo, headers: cuerpo ? { 'Content-Type': 'application/json' } : {}, body: cuerpo && JSON.stringify(cuerpo) })
    .catch(() => { throw new Error('No hay conexión con el servidor. Prueba otra vez.'); });
  const datos = await r.json().catch(() => ({}));
  if (r.status === 401 && !ruta.startsWith('/entrar')) window.dispatchEvent(new Event('sin-sesion'));
  if (!r.ok) throw new Error(datos.error ?? 'Algo falló. Prueba otra vez.');
  return datos as T;
}
export const enviar = <T = unknown>(ruta: string, cuerpo: object = {}) => pedir<T>(ruta, 'POST', cuerpo);

/** Trae datos y los vuelve a traer con `recargar`. Una respuesta vieja nunca pisa a una nueva. */
export function useDatos<T>(ruta: string | null) {
  const [estado, setEstado] = useState<{ ruta: string | null; datos?: T; error?: string }>({ ruta: null });
  const [vez, setVez] = useState(0);
  useEffect(() => {
    if (!ruta) return;
    let vigente = true;
    pedir<T>(ruta).then((datos) => vigente && setEstado({ ruta, datos }), (e: Error) => vigente && setEstado({ ruta, error: e.message }));
    return () => { vigente = false; };
  }, [ruta, vez]);
  const recargar = useCallback(() => setVez((v) => v + 1), []);
  return { datos: estado.ruta === ruta ? estado.datos : undefined, error: estado.ruta === ruta ? estado.error : undefined, recargar };
}

export const bs = (centavos: number) => `Bs ${(centavos / 100).toLocaleString('es-BO', { minimumFractionDigits: centavos % 100 ? 2 : 0 })}`;
export const dia = (f: string, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-BO', { timeZone: 'UTC', ...o });
export const sumarDias = (f: string, n: number) => new Date(Date.parse(f) + n * 864e5).toISOString().slice(0, 10);
export const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
