import { Baby, Bone, Eye, HeartPulse, Stethoscope, type LucideIcon } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import type { Catalogo, Usuario } from './api';

export const Contexto = createContext<{ usuario: Usuario; catalogo: Catalogo; avisar: (texto: string, mal?: boolean) => void }>(null!);
export const useClinica = () => useContext(Contexto);

const ICONOS: LucideIcon[] = [Stethoscope, HeartPulse, Baby, Eye, Bone];
/** Cada especialidad tiene su ícono y su color en toda la página. */
export function Especialidad({ id, tamano = 22 }: { id: number; tamano?: number }) {
  const Icono = ICONOS[(id - 1) % ICONOS.length];
  return <span className={`esp e${id}`} aria-hidden="true"><Icono size={tamano} strokeWidth={2.2} /></span>;
}

export function Estado({ error, recargar, children }: { error?: string; recargar?: () => void; children?: ReactNode }) {
  if (error) return <div className="vacio" role="alert"><p>{error}</p>{recargar && <button className="boton suave" onClick={recargar}>Probar otra vez</button>}</div>;
  return <div className="vacio cargando" role="status">{children ?? 'Cargando…'}</div>;
}

/** Panel que entra por el costado; en el celular sube desde abajo. */
export function Panel({ titulo, alCerrar, children }: { titulo: string; alCerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="panel" aria-label={titulo} onClose={alCerrar} onClick={(e) => e.target === ref.current && ref.current?.close()}>
      <div><h2>{titulo}</h2>{children}<button type="button" className="boton suave cerrar" onClick={() => ref.current?.close()}>Cerrar</button></div>
    </dialog>
  );
}
