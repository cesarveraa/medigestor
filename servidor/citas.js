import { Aviso, diaSemana, esFecha, exigir, sumarDias, texto } from './comun.js';

export const MINUTOS = 30;
const DIAS_ADELANTE = 60;

const VISTA = `SELECT c.id, c.fecha, c.hora, c.motivo, c.estado, c.medico, m.nombre AS nombreMedico, e.id AS especialidad, e.nombre AS nombreEspecialidad,
  p.id AS paciente, p.nombre AS nombrePaciente, p.telefono, a.nombre AS seguro,
  f.id AS factura, f.pagada
  FROM citas c JOIN medicos m ON m.id = c.medico JOIN especialidades e ON e.id = m.especialidad JOIN usuarios p ON p.id = c.paciente
  LEFT JOIN aseguradoras a ON a.id = p.aseguradora LEFT JOIN facturas f ON f.cita = c.id AND f.anulada IS NULL`;

export function turnos({ desde, hasta }) {
  const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
  const lista = [];
  for (let t = min(desde); t + MINUTOS <= min(hasta); t += MINUTOS) lista.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
  return lista;
}

export function crearCitas(db, reloj) {
  const una = (id) => db.prepare(`${VISTA} WHERE c.id = ?`).get(id);

  function libres(medico, fecha) {
    const m = db.prepare('SELECT * FROM medicos WHERE id = ?').get(Number(medico));
    exigir(m, 'Ese médico no existe.', 404);
    exigir(esFecha(fecha), 'La fecha no es válida.');
    const ahora = reloj();
    if (fecha < ahora.fecha || fecha > sumarDias(ahora.fecha, DIAS_ADELANTE) || diaSemana(fecha) === 0) return [];
    const ocupadas = new Set(db.prepare("SELECT hora FROM citas WHERE medico = ? AND fecha = ? AND estado <> 'cancelada'").all(m.id, fecha).map((c) => c.hora));
    return turnos(m).filter((h) => !ocupadas.has(h) && (fecha > ahora.fecha || h > ahora.hora));
  }

  return {
    una,
    libres,

    reservar(usuario, { medico, fecha, hora, motivo, paciente }) {
      const quien = usuario.rol === 'clinica' ? Number(paciente) : usuario.id;
      exigir(db.prepare("SELECT 1 FROM usuarios WHERE id = ? AND rol = 'paciente'").get(quien), 'Elige al paciente.');
      const razon = texto(motivo, 'Motivo', 200);
      exigir(libres(medico, fecha).includes(hora), 'Ese turno ya no está libre. Elige otro.', 409);
      try {
        const r = db.prepare('INSERT INTO citas (medico, paciente, fecha, hora, motivo) VALUES (?, ?, ?, ?, ?)').run(Number(medico), quien, fecha, hora, razon);
        return una(Number(r.lastInsertRowid));
      } catch (e) {
        if (/UNIQUE.*paciente/.test(e.message)) throw new Aviso(409, 'Ya hay una cita a esa misma hora.');
        if (/UNIQUE/.test(e.message)) throw new Aviso(409, 'Ese turno ya no está libre. Elige otro.');
        throw e;
      }
    },

    cancelar(usuario, id) {
      const c = una(id);
      exigir(c && (usuario.rol === 'clinica' || c.paciente === usuario.id), 'No encontramos esa cita.', 404);
      exigir(c.estado === 'programada', 'Solo se cancelan citas que todavía no pasaron.', 409);
      const { fecha, hora } = reloj();
      exigir(usuario.rol === 'clinica' || c.fecha > fecha || (c.fecha === fecha && c.hora > hora), 'La hora de esta cita ya pasó.', 409);
      db.prepare("UPDATE citas SET estado = 'cancelada' WHERE id = ?").run(id);
      return una(id);
    },

    atender(id) {
      const c = una(id);
      exigir(c, 'No encontramos esa cita.', 404);
      exigir(c.estado === 'programada', 'Esta cita ya fue atendida o cancelada.', 409);
      exigir(c.fecha <= reloj().fecha, 'Esta cita es de otro día.', 409);
      db.prepare("UPDATE citas SET estado = 'atendida' WHERE id = ?").run(id);
      return una(id);
    },

    agenda(fecha) {
      exigir(esFecha(fecha), 'La fecha no es válida.');
      const lunes = sumarDias(fecha, -((diaSemana(fecha) + 6) % 7));
      const cuenta = db.prepare("SELECT count(*) AS n FROM citas WHERE fecha = ? AND estado <> 'cancelada'");
      return {
        citas: db.prepare(`${VISTA} WHERE c.fecha = ? AND c.estado <> 'cancelada' ORDER BY c.hora`).all(fecha),
        semana: Array.from({ length: 6 }, (_, i) => { const f = sumarDias(lunes, i); return { fecha: f, citas: cuenta.get(f).n }; }),
        ...reloj(),
      };
    },

    mias: (usuario) => db.prepare(`${VISTA} WHERE c.paciente = ? ORDER BY c.fecha DESC, c.hora DESC`).all(usuario.id),
  };
}
