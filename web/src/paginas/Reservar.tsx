import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { bs, dia, enviar, sumarDias, useDatos, type Cita, type Paciente } from '../api';
import { Especialidad, Estado, useClinica } from '../piezas';

export function Reservar() {
  const navegar = useNavigate();
  return (
    <div className="estrecho">
      <title>Reservar | MediGestor</title>
      <div className="titulo"><h1>Reserva tu cita</h1></div>
      <ElegirTurno alReservar={() => navegar('/')} />
    </div>
  );
}

/** Especialidad, médico, día y hora. La clínica además elige al paciente. */
export function ElegirTurno({ alReservar }: { alReservar: (c: Cita) => void }) {
  const { usuario, catalogo, avisar } = useClinica();
  const clinica = usuario.rol === 'clinica';
  const [especialidad, setEspecialidad] = useState(1);
  const medicos = catalogo.medicos.filter((m) => m.especialidad === especialidad);
  const [elegido, setElegido] = useState<number>();
  const medico = medicos.find((m) => m.id === elegido) ?? medicos[0];
  const dias = Array.from({ length: 14 }, (_, i) => sumarDias(catalogo.fecha, i)).filter((f) => new Date(f).getUTCDay() !== 0);
  const [fecha, setFecha] = useState(dias[1]);
  const [hora, setHora] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const horas = useDatos<string[]>(`/horas?medico=${medico.id}&fecha=${fecha}`);
  const pacientes = useDatos<Paciente[]>(clinica ? '/pacientes' : null);

  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    setOcupado(true);
    enviar<Cita>('/citas', { medico: medico.id, fecha, hora, motivo: d.get('motivo'), paciente: Number(d.get('paciente')) || undefined })
      .then((c) => { avisar(`Cita reservada: ${dia(c.fecha)} a las ${c.hora}.`); alReservar(c); }, (x: Error) => { avisar(x.message, true); setHora(''); horas.recargar(); })
      .finally(() => setOcupado(false));
  }

  return (
    <form className="reserva" onSubmit={alEnviar}>
      {clinica && <label>Paciente<select name="paciente" required defaultValue=""><option value="" disabled>Elige</option>{pacientes.datos?.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>}
      <fieldset><legend>Especialidad</legend><div className="opciones grandes">
        {catalogo.especialidades.map((e) => <label key={e.id} className={`e${e.id}`}><input type="radio" name="especialidad" checked={especialidad === e.id} onChange={() => { setEspecialidad(e.id); setHora(''); }} /><span><Especialidad id={e.id} />{e.nombre}<small>{bs(e.precio)}</small></span></label>)}
      </div></fieldset>
      {medicos.length > 1 && <fieldset><legend>Médico</legend><div className="opciones">{medicos.map((m) => <label key={m.id}><input type="radio" name="medico" checked={medico.id === m.id} onChange={() => { setElegido(m.id); setHora(''); }} /><span>{m.nombre}</span></label>)}</div></fieldset>}
      <fieldset><legend>Día{medicos.length === 1 && ` con ${medico.nombre}`}</legend><div className="opciones dias">
        {dias.map((f) => <label key={f}><input type="radio" name="fecha" checked={fecha === f} onChange={() => { setFecha(f); setHora(''); }} /><span><small>{dia(f, { weekday: 'short' })}</small>{dia(f, { day: 'numeric', month: 'short' })}</span></label>)}
      </div></fieldset>
      <fieldset><legend>Hora</legend>
        {horas.error ? <Estado error={horas.error} recargar={horas.recargar} /> : !horas.datos ? <Estado>Buscando turnos…</Estado> : horas.datos.length === 0 ? <p>No quedan turnos ese día. Prueba con otro.</p>
          : <div className="opciones">{horas.datos.map((h) => <label key={h}><input type="radio" name="hora" required checked={hora === h} onChange={() => setHora(h)} /><span>{h}</span></label>)}</div>}
      </fieldset>
      <label>Motivo<textarea name="motivo" required rows={2} maxLength={200} placeholder={clinica ? 'Por qué viene' : 'Cuéntale al médico por qué vas'} /></label>
      <button className="boton grande" disabled={!hora || ocupado}>{hora ? `Reservar ${dia(fecha, { weekday: 'long', day: 'numeric' })} a las ${hora}` : 'Elige una hora'}</button>
    </form>
  );
}
