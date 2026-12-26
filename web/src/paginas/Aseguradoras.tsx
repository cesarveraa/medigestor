import { useState, type FormEvent } from 'react';
import { bs, pedir, useDatos, type Aseguradora, type Paciente } from '../api';
import { Especialidad, Estado, Panel, useClinica } from '../piezas';

export function Aseguradoras() {
  const { catalogo } = useClinica();
  const { datos, error, recargar } = useDatos<Aseguradora[]>('/aseguradoras');
  const [editar, setEditar] = useState<Aseguradora | 'nueva'>();
  const [afiliar, setAfiliar] = useState(false);
  if (error) return <Estado error={error} recargar={recargar} />;
  if (!datos) return <Estado />;
  const listo = () => { setEditar(undefined); setAfiliar(false); recargar(); };
  return (
    <>
      <title>Aseguradoras | MediGestor</title>
      <div className="titulo"><h1>Aseguradoras</h1><div className="acciones"><button className="boton suave" onClick={() => setAfiliar(true)}>Seguro de un paciente</button><button className="boton" onClick={() => setEditar('nueva')}>Nueva aseguradora</button></div></div>
      <div className="convenios" tabIndex={0} role="region" aria-label="Convenios"><table>
        <thead><tr><th scope="col">Consulta</th><th scope="col">Sin seguro</th>{datos.map((a) => <th scope="col" key={a.id}><strong>{a.nombre}</strong><small>{a.afiliados === 1 ? '1 paciente' : `${a.afiliados} pacientes`}, debe {bs(a.debe)}</small><button className="boton suave" onClick={() => setEditar(a)}>Cambiar</button></th>)}</tr></thead>
        <tbody>{catalogo.especialidades.map((e) => (
          <tr key={e.id}><th scope="row"><Especialidad id={e.id} />{e.nombre}</th><td>{bs(e.precio)}</td>
            {datos.map((a) => { const c = a.convenios.find((x) => x.especialidad === e.id); return <td key={a.id}>{c ? <><meter min={0} max={100} value={c.cobertura} aria-label={`Cubre ${c.cobertura} %`} /><strong>{c.cobertura} %</strong> de {bs(c.precio)}</> : 'Sin convenio'}</td>; })}
          </tr>
        ))}</tbody>
      </table></div>
      {editar && <Editar aseguradora={editar === 'nueva' ? undefined : editar} alCerrar={() => setEditar(undefined)} alGuardar={listo} />}
      {afiliar && <Afiliar aseguradoras={datos} alCerrar={() => setAfiliar(false)} alGuardar={listo} />}
    </>
  );
}

function Editar({ aseguradora: a, alCerrar, alGuardar }: { aseguradora?: Aseguradora; alCerrar: () => void; alGuardar: () => void }) {
  const { catalogo, avisar } = useClinica();
  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const convenios = catalogo.especialidades.filter((x) => d.get(`p${x.id}`)).map((x) => ({ especialidad: x.id, precio: Math.round(Number(d.get(`p${x.id}`)) * 100), cobertura: Number(d.get(`c${x.id}`)) }));
    pedir(a ? `/aseguradoras/${a.id}` : '/aseguradoras', a ? 'PUT' : 'POST', { nombre: d.get('nombre'), correo: d.get('correo'), telefono: d.get('telefono'), convenios }).then(() => { avisar('Convenios guardados.'); alGuardar(); }, (x: Error) => avisar(x.message, true));
  }
  return (
    <Panel titulo={a?.nombre ?? 'Nueva aseguradora'} alCerrar={alCerrar}><form onSubmit={alEnviar}>
      <label>Nombre<input name="nombre" required maxLength={80} defaultValue={a?.nombre} /></label>
      <label>Correo<input name="correo" type="email" required maxLength={120} defaultValue={a?.correo} /></label>
      <label>Teléfono<input name="telefono" required maxLength={20} defaultValue={a?.telefono} /></label>
      <fieldset className="tarifas"><legend>Convenios. Deja vacío el precio si no hay.</legend>
        {catalogo.especialidades.map((e) => { const c = a?.convenios.find((x) => x.especialidad === e.id); return (
          <div key={e.id}><span>{e.nombre}</span><label>Precio en Bs<input name={`p${e.id}`} type="number" min="0.01" step="0.01" defaultValue={c && c.precio / 100} /></label><label>Cubre %<input name={`c${e.id}`} type="number" min="0" max="100" required defaultValue={c?.cobertura ?? 0} /></label></div>
        ); })}
      </fieldset>
      <p className="nota">Las facturas ya emitidas no cambian.</p>
      <button className="boton">Guardar</button>
    </form></Panel>
  );
}

function Afiliar({ aseguradoras, alCerrar, alGuardar }: { aseguradoras: Aseguradora[]; alCerrar: () => void; alGuardar: () => void }) {
  const { avisar } = useClinica();
  const { datos, error, recargar } = useDatos<Paciente[]>('/pacientes');
  const [id, setId] = useState(0);
  const p = datos?.find((x) => x.id === id);
  function alEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    pedir(`/pacientes/${id}/seguro`, 'PUT', { aseguradora: Number(d.aseguradora) || null, poliza: d.poliza }).then(() => { avisar('Seguro guardado.'); alGuardar(); }, (x: Error) => avisar(x.message, true));
  }
  return (
    <Panel titulo="Seguro de un paciente" alCerrar={alCerrar}>{error ? <Estado error={error} recargar={recargar} /> : !datos ? <Estado /> : <form onSubmit={alEnviar}>
      <label>Paciente<select value={id} onChange={(e) => setId(Number(e.target.value))}><option value={0} disabled>Elige</option>{datos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
      {p && <><label key={`a${id}`}>Aseguradora<select name="aseguradora" defaultValue={p.aseguradora ?? ''}><option value="">Sin seguro</option>{aseguradoras.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select></label>
        <label key={`p${id}`}>Número de póliza<input name="poliza" maxLength={40} defaultValue={p.poliza ?? ''} /></label><button className="boton">Guardar</button></>}
    </form>}</Panel>
  );
}
