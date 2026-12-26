import { DatabaseSync } from 'node:sqlite';
import { sembrar } from './ejemplo.js';

// Dinero en centavos enteros. Fechas como AAAA-MM-DD y horas como HH:MM, en hora de Bolivia.
const ESQUEMA = `
CREATE TABLE usuarios (
  id INTEGER PRIMARY KEY, rol TEXT NOT NULL CHECK (rol IN ('clinica','paciente')), nombre TEXT NOT NULL,
  correo TEXT NOT NULL UNIQUE COLLATE NOCASE, telefono TEXT NOT NULL, clave TEXT NOT NULL,
  acepta_avisos INTEGER NOT NULL DEFAULT 0, aseguradora INTEGER REFERENCES aseguradoras, poliza TEXT
) STRICT;
CREATE TABLE sesiones (ficha TEXT PRIMARY KEY, usuario INTEGER NOT NULL REFERENCES usuarios, vence INTEGER NOT NULL) STRICT;
CREATE TABLE especialidades (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL UNIQUE, precio INTEGER NOT NULL CHECK (precio > 0)) STRICT;
CREATE TABLE medicos (
  id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, especialidad INTEGER NOT NULL REFERENCES especialidades,
  desde TEXT NOT NULL, hasta TEXT NOT NULL
) STRICT;
CREATE TABLE aseguradoras (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL UNIQUE, correo TEXT NOT NULL, telefono TEXT NOT NULL) STRICT;
CREATE TABLE convenios (
  aseguradora INTEGER NOT NULL REFERENCES aseguradoras, especialidad INTEGER NOT NULL REFERENCES especialidades,
  precio INTEGER NOT NULL CHECK (precio > 0), cobertura INTEGER NOT NULL CHECK (cobertura BETWEEN 0 AND 100),
  PRIMARY KEY (aseguradora, especialidad)
) STRICT;
CREATE TABLE citas (
  id INTEGER PRIMARY KEY, medico INTEGER NOT NULL REFERENCES medicos, paciente INTEGER NOT NULL REFERENCES usuarios,
  fecha TEXT NOT NULL, hora TEXT NOT NULL, motivo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'programada' CHECK (estado IN ('programada','atendida','cancelada'))
) STRICT;
-- Dos personas no pueden quedarse con el mismo turno, aunque reserven a la vez.
CREATE UNIQUE INDEX turno_medico ON citas (medico, fecha, hora) WHERE estado <> 'cancelada';
CREATE UNIQUE INDEX turno_paciente ON citas (paciente, fecha, hora) WHERE estado <> 'cancelada';
CREATE TABLE facturas (
  id INTEGER PRIMARY KEY, numero INTEGER NOT NULL UNIQUE, cita INTEGER NOT NULL REFERENCES citas, emitida TEXT NOT NULL,
  aseguradora INTEGER REFERENCES aseguradoras, total INTEGER NOT NULL, cubre INTEGER NOT NULL,
  metodo TEXT CHECK (metodo IN ('efectivo','tarjeta','transferencia')), pagada TEXT, seguro_pagado TEXT,
  anulada TEXT, motivo_anulacion TEXT,
  CHECK (cubre BETWEEN 0 AND total), CHECK ((metodo IS NULL) = (pagada IS NULL))
) STRICT;
-- Una sola factura vigente por cita. Anularla permite emitir otra, con número nuevo.
CREATE UNIQUE INDEX factura_vigente ON facturas (cita) WHERE anulada IS NULL;
CREATE TABLE campanas (
  id INTEGER PRIMARY KEY, titulo TEXT NOT NULL, texto TEXT NOT NULL, desde TEXT NOT NULL, hasta TEXT NOT NULL,
  especialidad INTEGER REFERENCES especialidades, publicada TEXT, CHECK (hasta >= desde)
) STRICT;
CREATE TABLE mensajes (
  id INTEGER PRIMARY KEY, paciente INTEGER NOT NULL REFERENCES usuarios, cita INTEGER REFERENCES citas,
  campana INTEGER REFERENCES campanas, texto TEXT NOT NULL, creado TEXT NOT NULL,
  UNIQUE (cita), UNIQUE (campana, paciente), CHECK ((cita IS NULL) <> (campana IS NULL))
) STRICT;
`;

export function abrirBase(ruta = ':memory:', hoy) {
  const db = new DatabaseSync(ruta);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000');
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'usuarios'").get()) {
    transaccion(db, () => { db.exec(ESQUEMA); sembrar(db, hoy); });
  }
  return db;
}

export function transaccion(db, hacer) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = hacer();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
