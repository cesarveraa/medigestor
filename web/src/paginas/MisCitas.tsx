import { useState } from 'react';
import { Link } from 'react-router-dom';
import { dia, enviar, useDatos, type Campana, type Cita } from '../api';
import { Especialidad, Estado, Panel, useClinica } from '../piezas';

export function MisCitas() {
  const { usuario, catalogo, avisar } = useClinica();
  const { datos, error, recargar } = useDatos<Cita[]>('/citas');
  const campanas = useDatos<Campana[]>('/campanas');
  const [cancelar, setCancelar] = useState<Cita>();
  if (error) return <Estado error={error} recargar={recargar} />;
  if (!datos) return <Estado />;
  const proximas = datos.filter((c) => c.estado === 'programada' && (c.fecha > catalogo.fecha || (c.fecha === catalogo.fecha && c.hora > catalogo.hora))).reverse();
  const [siguiente, ...resto] = proximas;
  const pasadas = datos.filter((c) => !proximas.includes(c));
  const falta = siguiente && (Date.parse(siguiente.fecha) - Date.parse(catalogo.fecha)) / 864e5;

  return (
    <div className="estrecho">
      <title>Mis citas | MediGestor</title>
      {siguiente ? (
        <section className={`proxima e${siguiente.especialidad}`}>
          <Especialidad id={siguiente.especialidad} tamano={44} />
          <p>Hola, {usuario.nombre.split(' ')[0]}. Tu próxima cita es {falta === 0 ? 'hoy' : falta === 1 ? 'mañana' : `en ${falta} días`}</p>
          <h1>{dia(siguiente.fecha)}, {siguiente.hora}</h1>
          <p>{siguiente.nombreMedico}, {siguiente.nombreEspecialidad.toLowerCase()}. {siguiente.motivo}.</p>
          <div className="acciones"><Link className="boton blanco" to="/reservar">Reservar otra</Link><button className="boton claro" onClick={() => setCancelar(siguiente)}>Cancelar esta cita</button></div>
        </section>
      ) : (
        <section className="proxima e1"><h1>Hola, {usuario.nombre.split(' ')[0]}. No tienes citas próximas.</h1><div className="acciones"><Link className="boton blanco" to="/reservar">Reservar una cita</Link></div></section>
      )}

      {campanas.datos?.map((c) => <section key={c.id} className="campana"><h2>{c.titulo}</h2><p>{c.texto} Hasta el {dia(c.hasta, { day: 'numeric', month: 'long' })}.</p></section>)}

      {[['Después', resto], ['Historial', pasadas]].map(([t, lista]) => (lista as Cita[]).length > 0 && (
        <section key={t as string} className="bloque"><h2>{t as string}</h2><ul className="filas">
          {(lista as Cita[]).map((c) => (
            <li key={c.id} className={c.estado}><Especialidad id={c.especialidad} />
              <div><strong>{dia(c.fecha, { weekday: 'short', day: 'numeric', month: 'long' })}, {c.hora}</strong><span>{c.nombreMedico}. {c.motivo}</span></div>
              {c.estado === 'cancelada' ? <span>Cancelada</span> : c.factura ? <Link className="boton suave" to={`/facturas/${c.factura}`}>Factura</Link> : t === 'Después' ? <button className="boton suave" onClick={() => setCancelar(c)}>Cancelar</button> : null}
            </li>
          ))}
        </ul></section>
      ))}

      {cancelar && (
        <Panel titulo="¿Cancelar tu cita?" alCerrar={() => setCancelar(undefined)}>
          <p>{dia(cancelar.fecha)} a las {cancelar.hora} con {cancelar.nombreMedico}. El turno quedará libre para otra persona.</p>
          <button className="boton rojo" onClick={() => enviar(`/citas/${cancelar.id}/cancelar`).then(() => { avisar('Cita cancelada.'); setCancelar(undefined); recargar(); }, (e: Error) => avisar(e.message, true))}>Cancelar la cita</button>
        </Panel>
      )}
    </div>
  );
}
