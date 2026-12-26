import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { enviar, pedir, type Catalogo, type Usuario } from './api';
import { Agenda } from './paginas/Agenda';
import { Aseguradoras } from './paginas/Aseguradoras';
import { Avisos } from './paginas/Avisos';
import { Entrar } from './paginas/Entrar';
import { FacturaSuelta, Facturas } from './paginas/Facturas';
import { MisCitas } from './paginas/MisCitas';
import { Reservar } from './paginas/Reservar';
import { Contexto, Estado } from './piezas';

export function App() {
  const [usuario, setUsuario] = useState<Usuario | null>();
  const [catalogo, setCatalogo] = useState<Catalogo>();
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean }>();
  const reloj = useRef(0);
  const globo = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  const cargar = useCallback(() => { setError(''); pedir<{ usuario: Usuario | null }>('/yo').then((r) => setUsuario(r.usuario), (e: Error) => setError(e.message)); }, []);
  useEffect(() => {
    cargar();
    const fuera = () => setUsuario(null);
    window.addEventListener('sin-sesion', fuera);
    return () => window.removeEventListener('sin-sesion', fuera);
  }, [cargar]);
  useEffect(() => { setCatalogo(undefined); if (usuario) pedir<Catalogo>('/catalogo').then(setCatalogo, (e: Error) => setError(e.message)); }, [usuario]);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  const avisar = useCallback((texto: string, mal = false) => {
    clearTimeout(reloj.current);
    setAviso({ texto, mal });
    reloj.current = window.setTimeout(() => setAviso(undefined), 6000);
  }, []);

  // Se vuelve a mostrar cada vez para quedar encima de un panel abierto.
  useEffect(() => { globo.current?.hidePopover(); if (aviso) globo.current?.showPopover(); }, [aviso]);

  if (error) return <Estado error={error} recargar={cargar} />;
  if (usuario === undefined) return <Estado />;
  if (!usuario) return <Entrar alEntrar={setUsuario} />;
  if (!catalogo) return <Estado />;

  const clinica = usuario.rol === 'clinica';
  const enlaces = clinica ? [['/', 'Agenda'], ['/facturas', 'Facturas'], ['/aseguradoras', 'Aseguradoras'], ['/avisos', 'Avisos']] : [['/', 'Mis citas'], ['/reservar', 'Reservar'], ['/facturas', 'Facturas']];
  return (
    <Contexto value={{ usuario, catalogo, avisar }}>
      <header className="barra">
        <NavLink to="/" className="marca"><img src="/icono.svg" alt="" width="40" height="40" />MediGestor</NavLink>
        <nav aria-label="Principal">{enlaces.map(([a, t]) => <NavLink key={a} to={a} end={a === '/'}>{t}</NavLink>)}</nav>
        <div className="quien"><span>{usuario.nombre}</span><button className="boton claro" onClick={() => enviar('/salir').then(() => setUsuario(null), (e: Error) => avisar(e.message, true))}>Salir</button></div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={clinica ? <Agenda /> : <MisCitas />} />
          <Route path="/facturas" element={<Facturas />} />
          <Route path="/facturas/:id" element={<FacturaSuelta />} />
          {clinica ? <><Route path="/aseguradoras" element={<Aseguradoras />} /><Route path="/avisos" element={<Avisos />} /></> : <Route path="/reservar" element={<Reservar />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <div className="avisito" role="status" popover="manual" ref={globo}>{aviso && <p className={aviso.mal ? 'mal' : ''}>{aviso.texto}</p>}</div>
    </Contexto>
  );
}
