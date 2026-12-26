import { useState, type FormEvent } from 'react';
import { enviar, type Usuario } from '../api';

export function Entrar({ alEntrar }: { alEntrar: (u: Usuario) => void }) {
  const [nueva, setNueva] = useState(false);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const mandar = (ruta: string, datos: object) => {
    setOcupado(true); setError('');
    enviar<Usuario>(ruta, datos).then(alEntrar, (e: Error) => { setError(e.message); setOcupado(false); });
  };
  const alEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    mandar(nueva ? '/registro' : '/entrar', { ...d, avisos: Boolean(d.avisos) });
  };
  return (
    <div className="entrada">
      <section>
        <p className="marca"><img src="/icono.svg" alt="" width="52" height="52" />MediGestor</p>
        <h1>La agenda de tu clínica, en una sola línea.</h1>
        {/* El pulso avanza por las horas del día. */}
        <svg viewBox="0 0 640 170" aria-hidden="true" className="pulso"><path d="M0 100h110l18-34 26 74 34-130 34 120 16-30h118l16-28 22 52 28-96 30 88 14-16h174" /></svg>
        <p>Citas sin choques de horario, facturas que ya descuentan el seguro y avisos para tus pacientes.</p>
      </section>
      <form onSubmit={alEnviar}>
        <h2>{nueva ? 'Crea tu cuenta de paciente' : 'Entra a tu cuenta'}</h2>
        {nueva && <label>Nombre<input name="nombre" required maxLength={80} autoComplete="name" /></label>}
        <label>Correo<input name="correo" type="email" required maxLength={120} autoComplete="email" /></label>
        {nueva && <label>Teléfono<input name="telefono" type="tel" required maxLength={20} autoComplete="tel" /></label>}
        <label>Contraseña<input name="clave" type="password" required minLength={nueva ? 8 : 1} maxLength={200} autoComplete={nueva ? 'new-password' : 'current-password'} /></label>
        {nueva && <label className="casilla"><input type="checkbox" name="avisos" />Quiero recibir campañas de la clínica</label>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="boton" disabled={ocupado}>{nueva ? 'Crear cuenta' : 'Entrar'}</button>
        <button type="button" className="enlace" onClick={() => { setNueva(!nueva); setError(''); }}>{nueva ? 'Ya tengo cuenta' : 'Soy paciente y no tengo cuenta'}</button>
        <div className="prueba">
          <p>Es una demostración con datos inventados. Entra directo:</p>
          <button type="button" className="boton suave" disabled={ocupado} onClick={() => mandar('/entrar', { correo: 'recepcion@medigestor.example', clave: 'demo1234' })}>Como clínica</button>
          <button type="button" className="boton suave" disabled={ocupado} onClick={() => mandar('/entrar', { correo: 'marina@medigestor.example', clave: 'demo1234' })}>Como paciente</button>
        </div>
      </form>
    </div>
  );
}
