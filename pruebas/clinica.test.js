import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { crearApp } from '../servidor/app.js';
import { abrirBase } from '../servidor/base.js';
import { enBolivia, esFecha } from '../servidor/comun.js';
import { repartir } from '../servidor/facturas.js';

// Un miércoles a las 10:15.
let ahora = { fecha: '2026-12-02', hora: '10:15' };
let servidor, base, db;
before(async () => {
  db = abrirBase(':memory:', ahora.fecha);
  await new Promise((r) => { servidor = crearApp(db, { reloj: () => ahora }).listen(0, r); });
  base = `http://127.0.0.1:${servidor.address().port}/api`;
});
after(() => servidor.close());

async function entrar(correo, clave = 'demo1234') {
  const r = await fetch(`${base}/entrar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ correo, clave }) });
  const galleta = r.headers.get('set-cookie')?.split(';')[0];
  const pedir = async (metodo, ruta, cuerpo) => {
    const x = await fetch(base + ruta, { method: metodo, headers: { Cookie: galleta ?? '', 'Content-Type': 'application/json' }, body: cuerpo && JSON.stringify(cuerpo) });
    return { estado: x.status, datos: await x.json() };
  };
  return { estado: r.status, galleta: r.headers.get('set-cookie'), get: (u) => pedir('GET', u), post: (u, c = {}) => pedir('POST', u, c), put: (u, c) => pedir('PUT', u, c) };
}
const clinica = () => entrar('recepcion@medigestor.example');
const marina = () => entrar('marina@medigestor.example');
const cita = (mas) => ({ medico: 1, fecha: '2026-12-08', hora: '09:00', motivo: 'Control', ...mas });

test('cada quien ve lo suyo', async () => {
  const nadie = await entrar('marina@medigestor.example', 'otra');
  assert.equal(nadie.estado, 401);
  assert.equal((await nadie.get('/citas')).estado, 401);
  const p = await marina();
  assert.match(p.galleta, /HttpOnly; SameSite=Strict/);
  for (const r of ['/agenda', '/caja', '/pacientes', '/aseguradoras', '/mensajes', '/citas/1/cuenta']) assert.equal((await p.get(r)).estado, 403, r);
  for (const r of ['/recordatorios', '/citas/1/atender', '/facturas/1/anular', '/campanas']) assert.equal((await p.post(r)).estado, 403, r);
  const mias = (await p.get('/facturas')).datos;
  assert.ok(mias.length && mias.every((f) => f.paciente === 'Marina Choque'));
  const ajena = (await (await clinica()).get('/facturas')).datos.find((f) => f.paciente !== 'Marina Choque');
  assert.equal((await p.get(`/facturas/${ajena.id}`)).estado, 404);
  assert.ok(!JSON.stringify((await (await clinica()).get('/pacientes')).datos).includes('clave'));
});

test('dos personas no se quedan con el mismo turno', async () => {
  const [a, b] = [await marina(), await entrar('paciente2@medigestor.example')];
  const r = await Promise.all([a, b, a, b].map((x) => x.post('/citas', cita())));
  assert.deepEqual(r.map((x) => x.estado).sort(), [200, 409, 409, 409]);
  assert.ok(!(await a.get('/horas?medico=1&fecha=2026-12-08')).datos.includes('09:00'));
  // La base también lo impide, aunque alguien se salte la revisión.
  assert.throws(() => db.prepare("INSERT INTO citas (medico, paciente, fecha, hora, motivo) VALUES (1, 5, '2026-12-08', '09:00', 'x')").run(), /UNIQUE/);
});

test('los turnos respetan el horario, el domingo y la hora actual', async () => {
  const p = await marina();
  const horas = async (f, m = 1) => (await p.get(`/horas?medico=${m}&fecha=${f}`)).datos;
  assert.deepEqual((await horas('2026-12-09')).at(-1), '13:30');
  assert.deepEqual(await horas('2026-12-06'), []);
  assert.deepEqual(await horas('2026-12-01'), []);
  assert.deepEqual(await horas('2027-06-01'), []);
  assert.ok((await horas(ahora.fecha)).every((h) => h > '10:15'));
  assert.equal((await p.get('/horas?medico=1&fecha=2026-02-31')).estado, 400);
  assert.equal((await p.post('/citas', cita({ hora: '09:10' }))).estado, 409);
  assert.equal((await p.post('/citas', cita({ fecha: '2026-12-10', motivo: ' ' }))).estado, 400);
});

test('una persona no puede estar en dos consultorios a la vez', async () => {
  const p = await marina();
  assert.equal((await p.post('/citas', cita({ fecha: '2026-12-11' }))).estado, 200);
  const r = await p.post('/citas', cita({ fecha: '2026-12-11', medico: 3 }));
  assert.equal(r.estado, 409);
  assert.match(r.datos.error, /misma hora/);
});

test('cancelar libera el turno y solo lo hace su dueño', async () => {
  const [a, b] = [await marina(), await entrar('paciente3@medigestor.example')];
  const { datos: c } = await a.post('/citas', cita({ fecha: '2026-12-14' }));
  assert.equal((await b.post(`/citas/${c.id}/cancelar`)).estado, 404);
  assert.equal((await a.post(`/citas/${c.id}/cancelar`)).datos.estado, 'cancelada');
  assert.equal((await a.post(`/citas/${c.id}/cancelar`)).estado, 409);
  assert.equal((await b.post('/citas', cita({ fecha: '2026-12-14' }))).estado, 200);
});

test('el seguro y la persona suman siempre el total', () => {
  assert.deepEqual(repartir(15000), { total: 15000, cubre: 0, paga: 15000 });
  assert.deepEqual(repartir(15000, { precio: 12000, cobertura: 80 }), { total: 12000, cubre: 9600, paga: 2400 });
  for (let total = 1; total < 400; total++) for (const cobertura of [0, 33, 50, 67, 100]) {
    const r = repartir(9, { precio: total, cobertura });
    assert.equal(r.cubre + r.paga, total);
    assert.ok(r.paga >= 0 && Number.isInteger(r.cubre));
  }
});

test('de la consulta a la factura', async () => {
  const r = await clinica();
  const { citas } = (await r.get('/agenda')).datos;
  const c = citas.find((x) => x.nombrePaciente === 'Marina Choque');
  assert.equal((await r.post(`/citas/${c.id}/factura`, { metodo: 'efectivo' })).estado, 409);
  assert.equal((await r.post(`/citas/${c.id}/atender`)).datos.estado, 'atendida');
  assert.equal((await r.post(`/citas/${c.id}/cancelar`)).estado, 409);
  const cuenta = (await r.get(`/citas/${c.id}/cuenta`)).datos;
  assert.deepEqual([cuenta.total, cuenta.cubre, cuenta.paga, cuenta.seguro], [26000, 18200, 7800, 'Seguros Illampu']);
  assert.equal((await r.post(`/citas/${c.id}/factura`, { metodo: 'fiado' })).estado, 400);

  const antes = (await r.get('/caja')).datos;
  const intentos = await Promise.all([1, 2, 3].map(() => r.post(`/citas/${c.id}/factura`)));
  assert.deepEqual(intentos.map((x) => x.estado).sort(), [200, 409, 409]);
  const f = intentos.find((x) => x.estado === 200).datos;
  assert.equal(f.pagada, null);
  assert.equal((await r.post(`/facturas/${f.id}/pagar`, { metodo: 'tarjeta' })).datos.pagada, ahora.fecha);
  assert.equal((await r.post(`/facturas/${f.id}/pagar`, { metodo: 'tarjeta' })).estado, 409);
  let caja = (await r.get('/caja')).datos;
  assert.deepEqual([caja.hoy - antes.hoy, caja.seguros - antes.seguros], [7800, 18200]);
  assert.equal((await r.post(`/facturas/${f.id}/seguro`)).estado, 200);

  // Anular no borra: conserva el número y permite emitir otra.
  assert.equal((await r.post(`/facturas/${f.id}/anular`, { motivo: '' })).estado, 400);
  assert.equal((await r.post(`/facturas/${f.id}/anular`, { motivo: 'Datos equivocados' })).datos.motivo_anulacion, 'Datos equivocados');
  caja = (await r.get('/caja')).datos;
  assert.equal(caja.hoy, antes.hoy);
  const otra = (await r.post(`/citas/${c.id}/factura`, { metodo: 'efectivo' })).datos;
  assert.equal(otra.numero, f.numero + 1);
});

test('cambiar un convenio no cambia las facturas ya emitidas', async () => {
  const r = await clinica();
  const a = (await r.get('/aseguradoras')).datos.find((x) => x.nombre === 'Seguros Illampu');
  const antes = (await r.get('/facturas')).datos.map((f) => [f.id, f.total, f.cubre]);
  const convenios = [{ especialidad: 2, precio: 30000, cobertura: 90 }];
  assert.deepEqual((await r.put(`/aseguradoras/${a.id}`, { ...a, convenios })).datos.convenios, convenios);
  assert.deepEqual((await r.get('/facturas')).datos.map((f) => [f.id, f.total, f.cubre]), antes);
  // Un convenio inválido no deja nada a medias.
  assert.equal((await r.put(`/aseguradoras/${a.id}`, { ...a, convenios: [{ especialidad: 1, precio: 100, cobertura: 50 }, { especialidad: 1, precio: 100, cobertura: 150 }] })).estado, 400);
  assert.deepEqual((await r.get('/aseguradoras')).datos.find((x) => x.id === a.id).convenios, convenios);
  assert.equal((await r.post('/aseguradoras', { ...a, convenios: [] })).estado, 409);
});

test('los recordatorios no se repiten', async () => {
  const r = await clinica();
  const uno = (await r.post('/recordatorios')).datos;
  assert.ok(uno.nuevos > 0 && uno.nuevos === uno.citas);
  assert.equal((await r.post('/recordatorios')).datos.nuevos, 0);
  assert.match((await r.get('/mensajes')).datos[0].texto, /mañana a las/);
});

test('una campaña llega solo a quien aceptó y ya se atendió ahí', async () => {
  const r = await clinica();
  const { datos: c } = await r.post('/campanas', { titulo: 'Rodillas', texto: 'Charla gratis', desde: '2026-12-01', hasta: '2026-12-20', especialidad: 5 });
  const p = await marina();
  assert.ok(!(await p.get('/campanas')).datos.some((x) => x.id === c.id));
  const { mensajes } = (await r.post(`/campanas/${c.id}/publicar`)).datos;
  const esperados = db.prepare("SELECT count(DISTINCT u.id) AS n FROM usuarios u JOIN citas c ON c.paciente = u.id JOIN medicos m ON m.id = c.medico WHERE acepta_avisos = 1 AND m.especialidad = 5 AND c.estado = 'atendida'").get().n;
  assert.ok(mensajes > 0);
  assert.equal(mensajes, esperados);
  assert.equal((await r.post(`/campanas/${c.id}/publicar`)).estado, 409);
  assert.ok((await p.get('/campanas')).datos.some((x) => x.id === c.id));
  assert.equal((await r.post('/campanas', { titulo: 'x', texto: 'y', desde: '2026-12-09', hasta: '2026-12-01' })).estado, 400);
});

test('registrarse y entrar', async () => {
  const pedir = (c) => fetch(`${base}/registro`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre: 'Ana Prueba', correo: 'Ana@Prueba.example', telefono: '7000 0099', clave: 'segura-123', rol: 'clinica', ...c }) });
  const r = await pedir();
  assert.equal((await r.json()).rol, 'paciente');
  assert.equal((await pedir({ correo: 'ana@prueba.example' })).status, 409);
  assert.equal((await pedir({ correo: 'b@prueba.example', clave: 'corta' })).status, 400);
  assert.equal((await entrar('ANA@prueba.example', 'segura-123')).estado, 200);
  for (let i = 0; i < 8; i++) await entrar('ana@prueba.example', 'mal');
  assert.equal((await entrar('ana@prueba.example', 'segura-123')).estado, 429);
  assert.equal((await fetch(`${base}/entrar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{mal' })).status, 400);
});

test('la fecha es la de Bolivia', () => {
  assert.deepEqual(enBolivia(new Date('2026-12-03T02:30:00Z')), { fecha: '2026-12-02', hora: '22:30' });
  assert.ok(esFecha('2028-02-29') && !esFecha('2027-02-29') && !esFecha('hoy'));
});
