import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { bs, dia, enviar, useDatos, type Factura, type Metodo } from '../api';
import { Estado, Panel, useClinica } from '../piezas';
import { Cobrar, Reparto } from './Agenda';

const corta = (f: string) => dia(f, { day: 'numeric', month: 'short' });
const FILTROS = { todas: 'Todas', cobrar: 'Por cobrar', seguro: 'Debe el seguro', anuladas: 'Anuladas' };
const pasa = (f: Factura, filtro: string) => (filtro === 'cobrar' ? !f.anulada && !f.pagada : filtro === 'seguro' ? !f.anulada && f.cubre > 0 && !f.seguro_pagado : filtro === 'anuladas' ? Boolean(f.anulada) : true);

function situacion(f: Factura): [string, string] {
  if (f.anulada) return ['Anulada', 'gris'];
  if (!f.pagada) return ['Por cobrar', 'ambar'];
  if (f.cubre && !f.seguro_pagado) return ['Debe el seguro', 'violeta'];
  return ['Pagada', 'verde'];
}

export function Facturas() {
  const { usuario } = useClinica();
  const clinica = usuario.rol === 'clinica';
  const { datos, error, recargar } = useDatos<Factura[]>('/facturas');
  const caja = useDatos<{ hoy: number; pacientes: number; seguros: number }>(clinica ? '/caja' : null).datos;
  const [filtro, setFiltro] = useState('todas');
  if (error) return <Estado error={error} recargar={recargar} />;
  if (!datos) return <Estado />;
  const lista = datos.filter((f) => pasa(f, filtro));
  return (
    <>
      <title>Facturas | MediGestor</title>
      <div className="titulo"><h1>Facturas</h1></div>
      {caja && <dl className="caja"><div><dt>Cobrado hoy</dt><dd>{bs(caja.hoy)}</dd></div><div><dt>Deben los pacientes</dt><dd>{bs(caja.pacientes)}</dd></div><div><dt>Deben los seguros</dt><dd>{bs(caja.seguros)}</dd></div></dl>}
      {clinica && <fieldset className="opciones filtro"><legend className="oculto">Ver</legend>{Object.entries(FILTROS).map(([k, t]) => <label key={k}><input type="radio" name="filtro" checked={filtro === k} onChange={() => setFiltro(k)} /><span>{t}</span></label>)}</fieldset>}
      {lista.length === 0 ? <div className="vacio"><p>{datos.length ? 'No hay facturas así.' : 'Aún no hay facturas. Aparecen aquí después de cada consulta.'}</p></div> : (
        <ul className="filas facturas">
          {lista.map((f) => { const [t, color] = situacion(f); return (
            <li key={f.id} className={f.anulada ? 'cancelada' : ''}><Link to={`/facturas/${f.id}`}>
              <b>{f.numero}</b><div><strong>{clinica ? f.paciente : f.especialidad}</strong><span>{f.medico}, {corta(f.fecha)}</span></div>
              <div className="montos"><strong>{bs(clinica ? f.total : f.paciente_paga)}</strong>{f.cubre > 0 && <span>{clinica ? `seguro ${bs(f.cubre)}` : `de ${bs(f.total)}`}</span>}</div><em className={color}>{!clinica && color === 'violeta' ? 'Pagada' : !clinica && color === 'ambar' ? 'Por pagar' : t}</em>
            </Link></li>
          ); })}
        </ul>
      )}
    </>
  );
}

export function FacturaSuelta() {
  const { id } = useParams();
  const { usuario, avisar } = useClinica();
  const { datos: f, error, recargar } = useDatos<Factura>(`/facturas/${id}`);
  const [ocupado, setOcupado] = useState(false);
  const [anular, setAnular] = useState(false);
  if (error) return <Estado error={error} recargar={recargar} />;
  if (!f) return <Estado />;
  const hacer = (accion: string, cuerpo: object, bien: string) => {
    setOcupado(true);
    enviar(`/facturas/${f.id}/${accion}`, cuerpo).then(() => { avisar(bien); setAnular(false); recargar(); }, (e: Error) => avisar(e.message, true)).finally(() => setOcupado(false));
  };
  const alAnular = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); hacer('anular', { motivo: new FormData(e.currentTarget).get('motivo') }, 'Factura anulada. Puedes emitir otra desde la cita.'); };
  return (
    <div className="factura-pagina">
      <title>{`Factura ${f.numero} | MediGestor`}</title>
      <article className={`factura ${f.anulada ? 'anulada' : ''}`}>
        <header><p className="marca"><img src="/icono.svg" alt="" width="36" height="36" />MediGestor</p><div><h1>Factura {f.numero}</h1><p>{dia(f.emitida, { day: 'numeric', month: 'long', year: 'numeric' })}</p></div></header>
        {f.anulada && <p className="sello">Anulada el {corta(f.anulada)}: {f.motivo_anulacion}</p>}
        <dl>
          <div><dt>Paciente</dt><dd>{f.paciente}</dd></div>
          <div><dt>Consulta</dt><dd>{f.especialidad} con {f.medico}, {dia(f.fecha, { day: 'numeric', month: 'long' })} a las {f.hora}</dd></div>
          {f.seguro && <div><dt>Seguro</dt><dd>{f.seguro}, póliza {f.poliza}</dd></div>}
          <div><dt>Pago</dt><dd>{f.paciente_paga === 0 ? 'Lo cubre todo el seguro' : f.pagada ? `${f.metodo![0].toUpperCase()}${f.metodo!.slice(1)}, ${corta(f.pagada)}` : 'Pendiente'}</dd></div>
        </dl>
        <Reparto total={f.total} cubre={f.cubre} paga={f.paciente_paga} />
        <p className="nota">Documento de demostración, sin valor fiscal.</p>
      </article>
      <aside>
        {usuario.rol === 'clinica' && !f.anulada && (
          <>
            {!f.pagada && <Cobrar monto={f.paciente_paga} ocupado={ocupado} alElegir={(metodo: Metodo | null) => (metodo ? hacer('pagar', { metodo }, 'Pago registrado.') : avisar('Queda pendiente de pago.'))} />}
            {f.cubre > 0 && !f.seguro_pagado && <button className="boton" disabled={ocupado} onClick={() => hacer('seguro', {}, 'Pago del seguro registrado.')}>El seguro pagó {bs(f.cubre)}</button>}
          </>
        )}
        <button className="boton suave" onClick={() => window.print()}>Imprimir o guardar en PDF</button>
        {usuario.rol === 'clinica' && !f.anulada && <button className="boton suave" onClick={() => setAnular(true)}>Anular</button>}
        <Link className="boton suave" to="/facturas">Todas las facturas</Link>
      </aside>
      {anular && <Panel titulo={`¿Anular la factura ${f.numero}?`} alCerrar={() => setAnular(false)}><form onSubmit={alAnular}><p>No se borra: queda en la lista con su motivo y su número no se vuelve a usar.</p><label>Motivo<input name="motivo" required maxLength={200} /></label><button className="boton rojo" disabled={ocupado}>Anular factura</button></form></Panel>}
    </div>
  );
}
