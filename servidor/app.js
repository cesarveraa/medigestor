import express from 'express';
import { fileURLToPath } from 'node:url';
import { crearAvisos } from './avisos.js';
import { crearCitas } from './citas.js';
import { Aviso, enBolivia, exigir } from './comun.js';
import { crearCuentas } from './cuentas.js';
import { crearFacturas } from './facturas.js';
import { crearSeguros } from './seguros.js';

const WEB = fileURLToPath(new URL('../web/dist', import.meta.url));

export function crearApp(db, { reloj = enBolivia, seguro = false } = {}) {
  const cuentas = crearCuentas(db);
  const citas = crearCitas(db, reloj);
  const facturas = crearFacturas(db, reloj);
  const seguros = crearSeguros(db);
  const avisos = crearAvisos(db, reloj);

  const app = express();
  app.disable('x-powered-by');
  app.use((_, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'" });
    next();
  });
  app.use(express.json({ limit: '50kb' }));

  const ficha = (req) => /(?:^|; )sesion=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
  const conSesion = (res, f) => { res.cookie('sesion', f, { httpOnly: true, sameSite: 'strict', secure: seguro, maxAge: 7 * 864e5 }); return cuentas.quien(f); };
  // Quién puede usar cada ruta: cualquiera, con cuenta o solo la clínica.
  const ruta = (permiso, hacer) => (req, res) => {
    req.usuario = cuentas.quien(ficha(req));
    exigir(permiso === 'todos' || req.usuario, 'Entra a tu cuenta para seguir.', 401);
    exigir(permiso !== 'clinica' || req.usuario.rol === 'clinica', 'Esto es solo para la clínica.', 403);
    const r = hacer(req, res, req.body ?? {}, Number(req.params.id));
    if (!res.headersSent) res.set('Cache-Control', 'no-store').json(r ?? { listo: true });
  };

  const api = express.Router();
  api.get('/yo', ruta('todos', (req) => ({ usuario: req.usuario ?? null })));
  api.post('/entrar', ruta('todos', (_, res, d) => conSesion(res, cuentas.entrar(d))));
  api.post('/registro', ruta('todos', (_, res, d) => conSesion(res, cuentas.registrar(d))));
  api.post('/salir', ruta('todos', (req, res) => { cuentas.salir(ficha(req)); res.clearCookie('sesion'); }));

  api.get('/catalogo', ruta('cuenta', () => ({
    ...reloj(),
    especialidades: db.prepare('SELECT * FROM especialidades ORDER BY id').all(),
    medicos: db.prepare('SELECT * FROM medicos ORDER BY especialidad, id').all(),
  })));
  api.get('/horas', ruta('cuenta', (req) => citas.libres(req.query.medico, req.query.fecha)));
  api.get('/citas', ruta('cuenta', (req) => citas.mias(req.usuario)));
  api.post('/citas', ruta('cuenta', (req, _, d) => citas.reservar(req.usuario, d)));
  api.post('/citas/:id/cancelar', ruta('cuenta', (req, _, __, id) => citas.cancelar(req.usuario, id)));
  api.post('/citas/:id/atender', ruta('clinica', (_, __, ___, id) => citas.atender(id)));
  api.get('/citas/:id/cuenta', ruta('clinica', (_, __, ___, id) => facturas.cuenta(id)));
  api.post('/citas/:id/factura', ruta('clinica', (_, __, d, id) => facturas.emitir(id, d.metodo)));
  api.get('/agenda', ruta('clinica', (req) => citas.agenda(req.query.fecha ?? reloj().fecha)));

  api.get('/facturas', ruta('cuenta', (req) => facturas.lista(req.usuario)));
  api.get('/facturas/:id', ruta('cuenta', (req, _, __, id) => facturas.ver(req.usuario, id)));
  api.post('/facturas/:id/pagar', ruta('clinica', (_, __, d, id) => facturas.pagar(id, d.metodo)));
  api.post('/facturas/:id/seguro', ruta('clinica', (_, __, ___, id) => facturas.cobrarSeguro(id)));
  api.post('/facturas/:id/anular', ruta('clinica', (_, __, d, id) => facturas.anular(id, d.motivo)));
  api.get('/caja', ruta('clinica', () => facturas.caja()));

  api.get('/aseguradoras', ruta('clinica', () => seguros.lista()));
  api.post('/aseguradoras', ruta('clinica', (_, __, d) => seguros.guardar(null, d)));
  api.put('/aseguradoras/:id', ruta('clinica', (_, __, d, id) => seguros.guardar(id, d)));
  api.get('/pacientes', ruta('clinica', () => seguros.pacientes()));
  api.put('/pacientes/:id/seguro', ruta('clinica', (_, __, d, id) => seguros.afiliar(id, d)));

  api.get('/campanas', ruta('cuenta', (req) => avisos.campanas(req.usuario)));
  api.post('/campanas', ruta('clinica', (_, __, d) => avisos.crear(d)));
  api.post('/campanas/:id/publicar', ruta('clinica', (_, __, ___, id) => avisos.publicar(id)));
  api.get('/mensajes', ruta('clinica', () => avisos.bandeja()));
  api.post('/recordatorios', ruta('clinica', () => avisos.recordar()));
  api.use(() => { throw new Aviso(404, 'Esa dirección no existe.'); });

  app.use('/api', api);
  app.use(express.static(WEB));
  app.get('/{*ruta}', (_, res) => res.sendFile('index.html', { root: WEB }));
  app.use((e, _req, res, _next) => {
    const estado = e instanceof Aviso ? e.estado : e.status ?? 500;
    if (estado >= 500) console.error(e);
    res.status(estado).json({ error: e instanceof Aviso ? e.message : estado < 500 ? 'No se entiende el pedido.' : 'Algo falló de nuestro lado. Prueba otra vez.' });
  });
  return app;
}
