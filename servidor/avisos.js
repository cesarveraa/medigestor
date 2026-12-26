import { transaccion } from './base.js';
import { esFecha, exigir, sumarDias, texto } from './comun.js';

/** Recordatorios y campañas. Los mensajes quedan listos en la bandeja: aquí no se envía nada. */
export function crearAvisos(db, reloj) {
  const mensaje = (paciente, texto, cita, campana) => db.prepare('INSERT OR IGNORE INTO mensajes (paciente, cita, campana, texto, creado) VALUES (?, ?, ?, ?, ?)')
    .run(paciente, cita, campana, texto, reloj().fecha).changes;
  const una = (id) => db.prepare('SELECT * FROM campanas WHERE id = ?').get(id);

  return {
    /** Prepara los recordatorios de mañana. Si se corre dos veces, no repite ninguno. */
    recordar: () => transaccion(db, () => {
      const manana = sumarDias(reloj().fecha, 1);
      const citas = db.prepare(`SELECT c.id, c.hora, c.paciente, p.nombre, m.nombre AS medico FROM citas c JOIN usuarios p ON p.id = c.paciente JOIN medicos m ON m.id = c.medico
        WHERE c.fecha = ? AND c.estado = 'programada' ORDER BY c.hora`).all(manana);
      const nuevos = citas.reduce((n, c) => n + mensaje(c.paciente, `Hola, ${c.nombre.split(' ')[0]}. Te esperamos mañana a las ${c.hora} con ${c.medico}. Si no puedes venir, cancela desde tu cuenta.`, c.id, null), 0);
      return { nuevos, citas: citas.length };
    }),

    campanas: (usuario) => (usuario.rol === 'clinica'
      ? db.prepare('SELECT c.*, e.nombre AS nombreEspecialidad, (SELECT count(*) FROM mensajes WHERE campana = c.id) AS mensajes FROM campanas c LEFT JOIN especialidades e ON e.id = c.especialidad ORDER BY c.id DESC').all()
      : db.prepare('SELECT id, titulo, texto, desde, hasta, especialidad FROM campanas WHERE publicada IS NOT NULL AND ? BETWEEN desde AND hasta ORDER BY id DESC').all(reloj().fecha)),

    crear({ titulo, texto: cuerpo, desde, hasta, especialidad }) {
      exigir(esFecha(desde) && esFecha(hasta) && desde <= hasta, 'Revisa las fechas de la campaña.');
      const dirigida = especialidad ? Number(especialidad) : null;
      exigir(!dirigida || db.prepare('SELECT 1 FROM especialidades WHERE id = ?').get(dirigida), 'Esa especialidad no existe.');
      const r = db.prepare('INSERT INTO campanas (titulo, texto, desde, hasta, especialidad) VALUES (?, ?, ?, ?, ?)').run(texto(titulo, 'Título', 80), texto(cuerpo, 'Texto', 400), desde, hasta, dirigida);
      return una(Number(r.lastInsertRowid));
    },

    /** Solo llega a quienes aceptaron recibir avisos y, si es de una especialidad, a quienes ya se atendieron ahí. */
    publicar: (id) => transaccion(db, () => {
      const c = una(id);
      exigir(c, 'No encontramos esa campaña.', 404);
      exigir(!c.publicada, 'Esta campaña ya se publicó.', 409);
      exigir(c.hasta >= reloj().fecha, 'Las fechas de esta campaña ya pasaron.', 409);
      const personas = db.prepare(`SELECT id, nombre FROM usuarios u WHERE rol = 'paciente' AND acepta_avisos = 1 AND (? IS NULL OR EXISTS
        (SELECT 1 FROM citas c JOIN medicos m ON m.id = c.medico WHERE c.paciente = u.id AND c.estado = 'atendida' AND m.especialidad = ?))`).all(c.especialidad, c.especialidad);
      for (const p of personas) mensaje(p.id, `Hola, ${p.nombre.split(' ')[0]}. ${c.titulo}: ${c.texto}`, null, id);
      db.prepare('UPDATE campanas SET publicada = ? WHERE id = ?').run(reloj().fecha, id);
      return { mensajes: personas.length };
    }),

    bandeja: () => db.prepare(`SELECT m.id, m.texto, m.creado, m.cita IS NOT NULL AS recordatorio, p.nombre, p.telefono FROM mensajes m JOIN usuarios p ON p.id = m.paciente ORDER BY m.id DESC LIMIT 200`).all(),
  };
}
