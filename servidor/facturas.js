import { exigir, texto } from './comun.js';
import { transaccion } from './base.js';

const METODOS = ['efectivo', 'tarjeta', 'transferencia'];
const VISTA = `SELECT f.*, f.total - f.cubre AS paciente_paga, c.fecha, c.hora, c.motivo, c.paciente AS idPaciente, p.nombre AS paciente, p.poliza,
  m.nombre AS medico, e.nombre AS especialidad, a.nombre AS seguro
  FROM facturas f JOIN citas c ON c.id = f.cita JOIN usuarios p ON p.id = c.paciente JOIN medicos m ON m.id = c.medico
  JOIN especialidades e ON e.id = m.especialidad LEFT JOIN aseguradoras a ON a.id = f.aseguradora`;

/** Con convenio vale el precio acordado. Los centavos que sobran los paga el seguro, no la persona. */
export function repartir(precio, convenio) {
  const total = convenio?.precio ?? precio;
  const cubre = convenio ? Math.ceil((total * convenio.cobertura) / 100) : 0;
  return { total, cubre, paga: total - cubre };
}

export function crearFacturas(db, reloj) {
  const una = (id) => db.prepare(`${VISTA} WHERE f.id = ?`).get(id);

  function cuenta(cita) {
    const c = db.prepare(`SELECT c.id, c.estado, e.precio, e.id AS especialidad, p.aseguradora, a.nombre AS seguro FROM citas c JOIN medicos m ON m.id = c.medico
      JOIN especialidades e ON e.id = m.especialidad JOIN usuarios p ON p.id = c.paciente LEFT JOIN aseguradoras a ON a.id = p.aseguradora WHERE c.id = ?`).get(cita);
    exigir(c, 'No encontramos esa cita.', 404);
    const convenio = c.aseguradora && db.prepare('SELECT * FROM convenios WHERE aseguradora = ? AND especialidad = ?').get(c.aseguradora, c.especialidad);
    return { ...repartir(c.precio, convenio), precio: c.precio, cobertura: convenio?.cobertura ?? 0, seguro: c.seguro, aseguradora: convenio ? c.aseguradora : null, estado: c.estado };
  }

  function vigente(id) {
    const f = una(id);
    exigir(f, 'No encontramos esa factura.', 404);
    exigir(!f.anulada, 'Esta factura está anulada.', 409);
    return f;
  }

  return {
    cuenta,

    emitir: (cita, metodo = null) => transaccion(db, () => {
      exigir(metodo === null || METODOS.includes(metodo), 'Elige cómo paga.');
      const c = cuenta(cita);
      exigir(c.estado === 'atendida', 'Primero marca la cita como atendida.', 409);
      exigir(!db.prepare('SELECT 1 FROM facturas WHERE cita = ? AND anulada IS NULL').get(cita), 'Esta cita ya tiene factura.', 409);
      const { fecha } = reloj();
      const numero = db.prepare('SELECT coalesce(max(numero), 1000) + 1 AS n FROM facturas').get().n;
      // Si el seguro cubre todo, no hay nada que cobrarle a la persona.
      const forma = c.paga === 0 ? 'transferencia' : metodo;
      const r = db.prepare('INSERT INTO facturas (numero, cita, emitida, aseguradora, total, cubre, metodo, pagada) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(numero, cita, fecha, c.aseguradora, c.total, c.cubre, forma, forma && fecha);
      return una(Number(r.lastInsertRowid));
    }),

    pagar(id, metodo) {
      exigir(METODOS.includes(metodo), 'Elige cómo paga.');
      exigir(!vigente(id).pagada, 'Esta factura ya está pagada.', 409);
      db.prepare('UPDATE facturas SET metodo = ?, pagada = ? WHERE id = ?').run(metodo, reloj().fecha, id);
      return una(id);
    },

    cobrarSeguro(id) {
      const f = vigente(id);
      exigir(f.cubre > 0, 'Esta factura no tiene parte de un seguro.', 409);
      exigir(!f.seguro_pagado, 'El seguro ya pagó esta factura.', 409);
      db.prepare('UPDATE facturas SET seguro_pagado = ? WHERE id = ?').run(reloj().fecha, id);
      return una(id);
    },

    anular(id, motivo) {
      vigente(id);
      db.prepare('UPDATE facturas SET anulada = ?, motivo_anulacion = ? WHERE id = ?').run(reloj().fecha, texto(motivo, 'Motivo', 200), id);
      return una(id);
    },

    ver(usuario, id) {
      const f = una(id);
      exigir(f && (usuario.rol === 'clinica' || f.idPaciente === usuario.id), 'No encontramos esa factura.', 404);
      return f;
    },

    lista: (usuario) => (usuario.rol === 'clinica' ? db.prepare(`${VISTA} ORDER BY f.numero DESC LIMIT 300`).all() : db.prepare(`${VISTA} WHERE c.paciente = ? ORDER BY f.numero DESC`).all(usuario.id)),

    caja: () => db.prepare(`SELECT coalesce(sum(CASE WHEN pagada = ? THEN total - cubre END), 0) AS hoy, coalesce(sum(CASE WHEN pagada IS NULL THEN total - cubre END), 0) AS pacientes,
      coalesce(sum(CASE WHEN seguro_pagado IS NULL THEN cubre END), 0) AS seguros FROM facturas WHERE anulada IS NULL`).get(reloj().fecha),
  };
}
