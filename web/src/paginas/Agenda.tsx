import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { bs, dia, enviar, minutos, sumarDias, useDatos, type Agenda as Datos, type Cita, type Cuenta, type Factura, type Metodo } from '../api';
import { Especialidad, Estado, Panel, useClinica } from '../piezas';
import { ElegirTurno } from './Reservar';

const [ABRE, CIERRA] = [8 * 60, 18 * 60];
const lugar = (hora: string) => ((minutos(hora) - ABRE) / (CIERRA - ABRE)) * 100;
const HORAS = Array.from({ length: 10 }, (_, i) => `${String(i + 8).padStart(2, '0')}:00`);

export function Agenda() {
  const { catalogo } = useClinica();
  const [fecha, setFecha] = useState(catalogo.fecha);
  const [abierta, setAbierta] = useState<number>();
  const [nueva, setNueva] = useState(false);
  const { datos, error, recargar } = useDatos<Datos>(`/agenda?fecha=${fecha}`);
  // Mientras llega el otro día se deja el anterior, para que la tira no parpadee.
  const ultimo = useRef<Datos>(undefined);
  if (datos) ultimo.current = datos;
  const vista = datos ?? ultimo.current;
  const linea = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(recargar, 60_000); return () => clearInterval(t); }, [recargar]);
  const lista = Boolean(vista);
  useEffect(() => { const l = linea.current; if (l) l.scrollLeft = ((lugar(catalogo.hora) / 100) * (l.scrollWidth - 180)) - l.clientWidth / 3; }, [lista, catalogo.hora]);

  if (error) return <Estado error={error} recargar={recargar} />;
  if (!vista) return <Estado />;
  const hoy = vista.fecha === fecha;
  const ahora = hoy && minutos(vista.hora) >= ABRE && minutos(vista.hora) < CIERRA ? lugar(vista.hora) : null;
  const cita = vista.citas.find((c) => c.id === abierta);
  const atendidas = vista.citas.filter((c) => c.estado === 'atendida').length;

  return (
    <>
      <title>Agenda | MediGestor</title>
      <div className="titulo">
        <div><h1>{dia(fecha)}</h1><p>{vista.citas.length === 0 ? 'Sin citas este día' : `${vista.citas.length} citas, ${atendidas} atendidas`}</p></div>
        <button className="boton" onClick={() => setNueva(true)}>Nueva cita</button>
      </div>

      <div className="semana">
        <button aria-label="Semana anterior" onClick={() => setFecha(sumarDias(fecha, -7))}><ChevronLeft /></button>
        {vista.semana.map((d) => (
          <button key={d.fecha} aria-pressed={d.fecha === fecha} className={d.fecha === vista.fecha ? 'hoy' : ''} onClick={() => setFecha(d.fecha)}>
            <span>{dia(d.fecha, { weekday: 'short' })}</span><strong>{Number(d.fecha.slice(8))}</strong><small>{d.citas === 1 ? '1 cita' : `${d.citas} citas`}</small>
          </button>
        ))}
        <button aria-label="Semana siguiente" onClick={() => setFecha(sumarDias(fecha, 7))}><ChevronRight /></button>
      </div>

      <div className="linea" ref={linea} tabIndex={0} role="region" aria-label="Agenda por médico">
        <div className="horas" aria-hidden="true"><span />{HORAS.map((h) => <b key={h}>{h}</b>)}</div>
        {catalogo.medicos.map((m) => (
          <section key={m.id} className={`e${m.especialidad}`}>
            <h2><Especialidad id={m.especialidad} /><span>{m.nombre}<small>{catalogo.especialidades.find((e) => e.id === m.especialidad)?.nombre}</small></span></h2>
            <div className="carril">
              <i className="turno" style={{ left: `${lugar(m.desde)}%`, width: `${lugar(m.hasta) - lugar(m.desde)}%` }} />
              {vista.citas.filter((c) => c.medico === m.id).map((c) => (
                <button key={c.id} className={`cita ${c.estado} ${ahora !== null && c.estado === 'programada' && lugar(c.hora) + 5 < ahora ? 'tarde' : ''}`} style={{ '--x': `${lugar(c.hora)}%` } as CSSProperties} onClick={() => setAbierta(c.id)}
                  aria-label={`${c.hora}, ${c.nombrePaciente}, ${c.motivo}, ${c.estado}`} title={`${c.hora} ${c.nombrePaciente}`}>
                  <b>{c.nombrePaciente.split(' ')[0]}</b><small>{c.hora}</small>
                </button>
              ))}
            </div>
          </section>
        ))}
        {ahora !== null && <div className="ahora" style={{ '--x': ahora / 100 } as CSSProperties}><span>{vista.hora}</span></div>}
      </div>
      <p className="leyenda"><span className="programada">Por atender</span><span className="atendida">Atendida</span></p>

      {cita && <DetalleCita cita={cita} hoy={vista.fecha} alCerrar={() => setAbierta(undefined)} alCambiar={recargar} />}
      {nueva && <Panel titulo="Nueva cita" alCerrar={() => setNueva(false)}><ElegirTurno alReservar={(c) => { setNueva(false); setFecha(c.fecha); recargar(); }} /></Panel>}
    </>
  );
}

function DetalleCita({ cita: c, hoy, alCerrar, alCambiar }: { cita: Cita; hoy: string; alCerrar: () => void; alCambiar: () => void }) {
  const { avisar } = useClinica();
  const navegar = useNavigate();
  const [ocupado, setOcupado] = useState(false);
  const cobrar = c.estado === 'atendida' && !c.factura;
  const { datos: cuenta } = useDatos<Cuenta>(c.factura ? null : `/citas/${c.id}/cuenta`);
  const hacer = (accion: string, cuerpo: object, bien: string) => {
    setOcupado(true);
    enviar<Factura>(`/citas/${c.id}/${accion}`, cuerpo).then((r) => { avisar(accion === 'factura' ? `Factura ${r.numero} emitida.` : bien); alCambiar(); if (accion === 'cancelar') alCerrar(); }, (e: Error) => avisar(e.message, true)).finally(() => setOcupado(false));
  };
  return (
    <Panel titulo={c.nombrePaciente} alCerrar={alCerrar}>
      <p className="con-icono"><Especialidad id={c.especialidad} />{c.nombreMedico}, {dia(c.fecha, { weekday: 'short', day: 'numeric', month: 'short' })} a las {c.hora}</p>
      <dl><div><dt>Motivo</dt><dd>{c.motivo}</dd></div><div><dt>Teléfono</dt><dd>{c.telefono}</dd></div><div><dt>Seguro</dt><dd>{c.seguro ?? 'Sin seguro'}</dd></div></dl>
      {cuenta && (
        <div className="cuenta">
          <Reparto {...cuenta} />
          <p>{cuenta.cubre ? `${cuenta.seguro} cubre el ${cuenta.cobertura} % del precio acordado.` : cuenta.seguro ? `${cuenta.seguro} no tiene convenio para esta especialidad.` : 'Paga el precio normal de la consulta.'}</p>
        </div>
      )}
      {c.estado === 'programada' && (
        <div className="acciones">
          {c.fecha <= hoy && <button className="boton" disabled={ocupado} onClick={() => hacer('atender', {}, 'Cita atendida. Ya puedes cobrarla.')}>Marcar como atendida</button>}
          <button className="boton rojo" disabled={ocupado} onClick={() => hacer('cancelar', {}, 'Cita cancelada. El turno quedó libre.')}>Cancelar la cita</button>
        </div>
      )}
      {cobrar && cuenta && (cuenta.paga === 0
        ? <button className="boton" disabled={ocupado} onClick={() => hacer('factura', {}, '')}>Emitir factura al seguro</button>
        : <Cobrar monto={cuenta.paga} ocupado={ocupado} alElegir={(metodo) => hacer('factura', { metodo }, '')} />)}
      {c.factura && <button className="boton" onClick={() => navegar(`/facturas/${c.factura}`)}>Ver la factura</button>}
    </Panel>
  );
}

/** El total partido entre el seguro y la persona. */
export function Reparto({ total, cubre, paga }: { total: number; cubre: number; paga: number }) {
  return (
    <div className="reparto">
      <p><span>Total</span><strong>{bs(total)}</strong></p>
      {cubre > 0 && <div aria-hidden="true"><i style={{ flexGrow: cubre }} /><i style={{ flexGrow: paga }} /></div>}
      {cubre > 0 && <p><span className="seguro">Seguro {bs(cubre)}</span><span className="persona">Paciente {bs(paga)}</span></p>}
    </div>
  );
}

export function Cobrar({ monto, ocupado, alElegir }: { monto: number; ocupado: boolean; alElegir: (m: Metodo | null) => void }) {
  return (
    <fieldset className="cobrar"><legend>¿Cómo paga {bs(monto)}?</legend>
      {(['efectivo', 'tarjeta', 'transferencia'] as Metodo[]).map((m) => <button type="button" key={m} className="boton" disabled={ocupado} onClick={() => alElegir(m)}>{m[0].toUpperCase() + m.slice(1)}</button>)}
      <button type="button" className="boton suave" disabled={ocupado} onClick={() => alElegir(null)}>Paga después</button>
    </fieldset>
  );
}
