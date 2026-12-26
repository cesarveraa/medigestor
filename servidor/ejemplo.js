import { cifrar } from './cuentas.js';
import { diaSemana, sumarDias } from './comun.js';

/** Una clínica inventada. Las citas se arman alrededor de hoy para que la agenda no envejezca. */
export function sembrar(db, hoy) {
  const clave = cifrar('demo1234');
  const varios = (sql, filas) => { const s = db.prepare(sql); for (const f of filas) s.run(...f); };
  varios('INSERT INTO especialidades (nombre, precio) VALUES (?, ?)', [['Medicina general', 15000], ['Cardiología', 32000], ['Pediatría', 20000], ['Oftalmología', 24000], ['Traumatología', 28000]]);
  varios('INSERT INTO medicos (nombre, especialidad, desde, hasta) VALUES (?, ?, ?, ?)', [
    ['Dra. Elena Prado', 1, '08:00', '14:00'], ['Dr. Tomás Iriarte', 1, '12:00', '18:00'], ['Dra. Lucía Arce', 2, '09:00', '15:00'],
    ['Dr. Pablo Rengel', 3, '08:30', '16:00'], ['Dra. Noemí Salas', 4, '10:00', '17:00'], ['Dr. Hugo Ledezma', 5, '08:00', '13:00'],
  ]);
  varios('INSERT INTO aseguradoras (nombre, correo, telefono) VALUES (?, ?, ?)', [['Seguros Illampu', 'convenios@illampu.example', '2 200 1100'], ['Andina Salud', 'clinicas@andinasalud.example', '2 200 2200']]);
  varios('INSERT INTO convenios VALUES (?, ?, ?, ?)', [[1, 1, 12000, 80], [1, 2, 26000, 70], [1, 3, 16000, 80], [1, 5, 23000, 60], [2, 1, 13000, 100], [2, 4, 20000, 50]]);
  const personas = ['Marina Choque', 'Andrés Peñaranda', 'Julia Quiroga', 'Bruno Salinas', 'Carla Montaño', 'Diego Vargas', 'Rosa Mamani', 'Iván Cortez', 'Paola Rivero', 'Mateo Loza', 'Silvia Aguirre', 'Omar Tejada'];
  varios('INSERT INTO usuarios (rol, nombre, correo, telefono, clave, acepta_avisos, aseguradora, poliza) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    ['clinica', 'Recepción', 'recepcion@medigestor.example', '2 200 0000', clave, 0, null, null],
    ...personas.map((n, i) => ['paciente', n, i ? `paciente${i + 1}@medigestor.example` : 'marina@medigestor.example', `7000 00${String(i + 10)}`, clave, i % 3 ? 1 : 0, [1, null, 2, 1, null, 2][i % 6], [1, null, 2, 1, null, 2][i % 6] && `P-${2040 + i}`]),
  ]);

  const habil = (n) => { let f = sumarDias(hoy, n); if (diaSemana(f) === 0) f = sumarDias(f, n < 0 ? -1 : 1); return f; };
  const motivos = ['Control', 'Dolor de cabeza', 'Revisión de análisis', 'Chequeo anual', 'Dolor de rodilla', 'Fiebre', 'Presión alta', 'Receta', 'Vista borrosa', 'Vacuna'];
  // [día, médico, hora, paciente]
  const plan = [
    [-6, 1, '09:00', 0], [-6, 3, '10:00', 1], [-6, 4, '11:00', 2], [-4, 1, '08:30', 3], [-4, 5, '12:00', 4], [-4, 6, '09:30', 5], [-3, 2, '13:00', 6], [-3, 3, '09:30', 0], [-3, 4, '14:00', 7],
    [-2, 1, '10:00', 8], [-2, 5, '15:00', 2], [-2, 6, '08:30', 9], [-1, 1, '11:00', 10], [-1, 3, '12:30', 3], [-1, 4, '09:00', 11],
    [0, 1, '08:00', 1], [0, 1, '08:30', 5], [0, 1, '10:00', 8], [0, 1, '11:30', 10], [0, 1, '13:00', 4], [0, 2, '12:30', 6], [0, 2, '13:00', 9], [0, 2, '15:00', 2], [0, 2, '16:30', 11],
    [0, 3, '09:00', 3], [0, 3, '09:30', 7], [0, 3, '11:00', 0], [0, 3, '14:00', 10], [0, 4, '08:30', 4], [0, 4, '10:30', 11], [0, 4, '12:00', 1], [0, 4, '15:00', 5],
    [0, 5, '10:00', 9], [0, 5, '11:30', 6], [0, 5, '14:30', 8], [0, 6, '08:00', 2], [0, 6, '09:00', 10], [0, 6, '11:00', 7], [0, 6, '12:30', 3],
    [1, 1, '09:00', 6], [1, 1, '10:30', 0], [1, 3, '10:00', 4], [1, 4, '09:30', 8], [1, 5, '13:00', 11], [2, 2, '14:00', 3], [2, 3, '11:30', 5], [2, 6, '08:30', 1], [3, 1, '12:00', 2], [3, 4, '10:00', 7], [4, 5, '16:00', 10],
  ];
  const cita = db.prepare('INSERT OR IGNORE INTO citas (medico, paciente, fecha, hora, motivo, estado) VALUES (?, ?, ?, ?, ?, ?)');
  plan.forEach(([d, medico, hora, p], i) => cita.run(medico, p + 2, d ? habil(d) : hoy, hora, motivos[i % motivos.length], d < 0 ? 'atendida' : 'programada'));

  // Casi todo lo de días anteriores ya se facturó.
  const pasadas = db.prepare(`SELECT c.id, c.fecha, e.precio, k.precio AS acordado, k.cobertura, k.aseguradora FROM citas c JOIN medicos m ON m.id = c.medico JOIN especialidades e ON e.id = m.especialidad
    JOIN usuarios p ON p.id = c.paciente LEFT JOIN convenios k ON k.aseguradora = p.aseguradora AND k.especialidad = e.id WHERE c.estado = 'atendida' ORDER BY c.fecha, c.hora`).all();
  pasadas.slice(0, -2).forEach((c, i) => {
    const total = c.acordado ?? c.precio;
    const cubre = c.acordado ? Math.ceil((total * c.cobertura) / 100) : 0;
    const paga = i % 5 !== 3 || cubre === total;
    db.prepare('INSERT INTO facturas (numero, cita, emitida, aseguradora, total, cubre, metodo, pagada, seguro_pagado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(1001 + i, c.id, c.fecha, c.aseguradora, total, cubre, paga ? ['efectivo', 'tarjeta', 'transferencia'][i % 3] : null, paga ? c.fecha : null, cubre && i < 5 ? c.fecha : null);
  });

  varios('INSERT INTO campanas (titulo, texto, desde, hasta, especialidad, publicada) VALUES (?, ?, ?, ?, ?, ?)', [
    ['Mes del corazón', 'Control de presión y electrocardiograma con tu consulta de cardiología, sin costo extra.', sumarDias(hoy, -5), sumarDias(hoy, 20), 2, sumarDias(hoy, -5)],
    ['Vuelta al cole con buena vista', 'Examen de la vista para niños y niñas antes de empezar las clases.', sumarDias(hoy, 3), sumarDias(hoy, 40), 4, null],
  ]);
}
