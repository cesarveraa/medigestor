import { useState, type FormEvent } from 'react';
import { dia, enviar, sumarDias, useDatos, type Campana, type Mensaje } from '../api';
import { Estado, Panel, useClinica } from '../piezas';

const corta = (f: string) => dia(f, { day: 'numeric', month: 'short' });

export function Avisos() {
  const { catalogo, avisar } = useClinica();
  const campanas = useDatos<Campana[]>('/campanas');
  const bandeja = useDatos<Mensaje[]>('/mensajes');
  const [nueva, setNueva] = useState(false);
  const recargar = () => { campanas.recargar(); bandeja.recargar(); };
  const mal = (e: Error) => avisar(e.message, true);
  if (campanas.error || bandeja.error) return <Estado error={campanas.error ?? bandeja.error} recargar={recargar} />;
  if (!campanas.datos || !bandeja.datos) return <Estado />;

  function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    enviar('/campanas', Object.fromEntries(new FormData(e.currentTarget))).then(() => { avisar('Campaña guardada. Falta publicarla.'); setNueva(false); recargar(); }, mal);
  }
  return (
    <>
      <title>Avisos | MediGestor</title>
      <div className="titulo"><h1>Avisos</h1><div className="acciones">
        <button className="boton suave" onClick={() => enviar<{ nuevos: number; citas: number }>('/recordatorios').then((r) => { avisar(r.nuevos ? `${r.nuevos} recordatorios listos.` : r.citas ? 'Los recordatorios de mañana ya estaban listos.' : 'Mañana no hay citas.'); recargar(); }, mal)}>Recordar las citas de mañana</button>
        <button className="boton" onClick={() => setNueva(true)}>Nueva campaña</button>
      </div></div>
      <div className="dos">
        <section><h2>Campañas</h2>
          {campanas.datos.map((c) => (
            <article key={c.id} className={`campana ${c.publicada ? '' : 'borrador'}`}><h3>{c.titulo}</h3><p>{c.texto}</p>
              <p className="nota">Del {corta(c.desde)} al {corta(c.hasta)}, para {c.nombreEspecialidad ? `quienes se atendieron en ${c.nombreEspecialidad.toLowerCase()}` : 'todos'}.</p>
              {c.publicada ? <p className="nota">Publicada el {corta(c.publicada)}{c.mensajes > 0 && `, ${c.mensajes} mensajes`}.</p> : <button className="boton" onClick={() => enviar<{ mensajes: number }>(`/campanas/${c.id}/publicar`).then((r) => { avisar(`Campaña publicada para ${r.mensajes} pacientes.`); recargar(); }, mal)}>Publicar</button>}
            </article>
          ))}
        </section>
        <section><h2>Mensajes listos</h2><p className="nota">Quedan preparados aquí. Esta versión no los envía por correo ni WhatsApp.</p>
          {bandeja.datos.length === 0 ? <div className="vacio"><p>Aún no hay mensajes. Prepara los recordatorios de mañana o publica una campaña.</p></div>
            : <ul className="mensajes">{bandeja.datos.map((m) => <li key={m.id}><strong>{m.nombre}</strong><span>{m.telefono}</span><p>{m.texto}</p></li>)}</ul>}
        </section>
      </div>
      {nueva && <Panel titulo="Nueva campaña" alCerrar={() => setNueva(false)}><form onSubmit={crear}>
        <label>Título<input name="titulo" required maxLength={80} /></label><label>Texto<textarea name="texto" required rows={4} maxLength={400} /></label>
        <label>Desde<input name="desde" type="date" required defaultValue={catalogo.fecha} /></label><label>Hasta<input name="hasta" type="date" required min={catalogo.fecha} defaultValue={sumarDias(catalogo.fecha, 14)} /></label>
        <label>Para quién<select name="especialidad"><option value="">Todos los pacientes</option>{catalogo.especialidades.map((e) => <option key={e.id} value={e.id}>Quienes se atendieron en {e.nombre.toLowerCase()}</option>)}</select></label>
        <p className="nota">Solo llega a quienes aceptaron recibir campañas.</p><button className="boton">Guardar</button>
      </form></Panel>}
    </>
  );
}
