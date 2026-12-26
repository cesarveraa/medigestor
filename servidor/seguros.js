import { transaccion } from './base.js';
import { exigir, texto } from './comun.js';

export function crearSeguros(db) {
  const lista = () => db.prepare(`SELECT a.*, (SELECT count(*) FROM usuarios WHERE aseguradora = a.id) AS afiliados,
    (SELECT coalesce(sum(cubre), 0) FROM facturas WHERE aseguradora = a.id AND anulada IS NULL AND seguro_pagado IS NULL) AS debe FROM aseguradoras a ORDER BY nombre`).all()
    .map((a) => ({ ...a, convenios: db.prepare('SELECT especialidad, precio, cobertura FROM convenios WHERE aseguradora = ?').all(a.id) }));

  return {
    lista,

    /** Crea o cambia una aseguradora con sus convenios. Las facturas ya emitidas conservan sus montos. */
    guardar: (id, { nombre, correo, telefono, convenios }) => transaccion(db, () => {
      const datos = [texto(nombre, 'Nombre', 80), texto(correo, 'Correo', 120), texto(telefono, 'Teléfono', 20)];
      exigir(Array.isArray(convenios), 'Faltan los convenios.');
      exigir(!db.prepare('SELECT 1 FROM aseguradoras WHERE nombre = ? AND id IS NOT ?').get(datos[0], id), 'Ya hay una aseguradora con ese nombre.', 409);
      if (id) exigir(db.prepare('UPDATE aseguradoras SET nombre = ?, correo = ?, telefono = ? WHERE id = ?').run(...datos, id).changes, 'No encontramos esa aseguradora.', 404);
      else id = Number(db.prepare('INSERT INTO aseguradoras (nombre, correo, telefono) VALUES (?, ?, ?)').run(...datos).lastInsertRowid);
      db.prepare('DELETE FROM convenios WHERE aseguradora = ?').run(id);
      const vistas = new Set();
      for (const c of convenios) {
        exigir(db.prepare('SELECT 1 FROM especialidades WHERE id = ?').get(Number(c?.especialidad)) && !vistas.has(c.especialidad), 'Hay una especialidad que no existe o está repetida.');
        exigir(Number.isSafeInteger(c.precio) && c.precio > 0, 'El precio acordado debe ser mayor a cero.');
        exigir(Number.isInteger(c.cobertura) && c.cobertura >= 0 && c.cobertura <= 100, 'La cobertura va de 0 a 100 %.');
        vistas.add(c.especialidad);
        db.prepare('INSERT INTO convenios VALUES (?, ?, ?, ?)').run(id, c.especialidad, c.precio, c.cobertura);
      }
      return lista().find((a) => a.id === id);
    }),

    pacientes: () => db.prepare("SELECT u.id, u.nombre, u.telefono, u.aseguradora, u.poliza FROM usuarios u WHERE rol = 'paciente' ORDER BY nombre").all(),

    afiliar(paciente, { aseguradora, poliza }) {
      const seguro = aseguradora ? Number(aseguradora) : null;
      exigir(!seguro || db.prepare('SELECT 1 FROM aseguradoras WHERE id = ?').get(seguro), 'Esa aseguradora no existe.');
      const r = db.prepare("UPDATE usuarios SET aseguradora = ?, poliza = ? WHERE id = ? AND rol = 'paciente'").run(seguro, seguro ? texto(poliza, 'Número de póliza', 40) : null, paciente);
      exigir(r.changes, 'No encontramos a ese paciente.', 404);
    },
  };
}
