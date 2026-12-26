import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { exigir, texto } from './comun.js';

const DIAS = 7;
const INTENTOS = 8;
const ESPERA = 15 * 60e3;

export function cifrar(clave) {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${scryptSync(clave, sal, 32).toString('hex')}`;
}
const coincide = (clave, guardada) => {
  const [sal, hash] = guardada.split(':').map((x) => Buffer.from(x, 'hex'));
  return timingSafeEqual(scryptSync(clave, sal, 32), hash);
};
// Se compara contra esto si el correo no existe, para que tarde lo mismo.
const NADIE = cifrar(randomBytes(8).toString('hex'));

export function crearCuentas(db) {
  const fallos = new Map();

  function abrirSesion(id) {
    const ficha = randomBytes(24).toString('base64url');
    db.prepare('DELETE FROM sesiones WHERE vence < ?').run(Date.now());
    db.prepare('INSERT INTO sesiones VALUES (?, ?, ?)').run(ficha, id, Date.now() + DIAS * 864e5);
    return ficha;
  }

  return {
    entrar({ correo, clave }) {
      exigir(typeof correo === 'string' && typeof clave === 'string', 'Escribe tu correo y tu contraseña.');
      const llave = correo.trim().toLowerCase();
      const f = fallos.get(llave);
      if (f && f.hasta < Date.now()) fallos.delete(llave);
      exigir(!fallos.has(llave) || fallos.get(llave).veces < INTENTOS, 'Demasiados intentos. Prueba otra vez en 15 minutos.', 429);
      const u = db.prepare('SELECT id, clave FROM usuarios WHERE correo = ?').get(llave);
      const bien = coincide(clave.slice(0, 200), u?.clave ?? NADIE) && u;
      if (!bien) {
        if (fallos.size > 5000) fallos.clear();
        fallos.set(llave, { veces: (fallos.get(llave)?.veces ?? 0) + 1, hasta: Date.now() + ESPERA });
      }
      exigir(bien, 'El correo o la contraseña no coinciden.', 401);
      fallos.delete(llave);
      return abrirSesion(u.id);
    },

    registrar({ nombre, correo, telefono, clave, avisos }) {
      const datos = [texto(nombre, 'Nombre', 80), texto(correo, 'Correo', 120).toLowerCase(), texto(telefono, 'Teléfono', 20)];
      exigir(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos[1]), 'Ese correo no parece válido.');
      exigir(/^[\d +-]{7,}$/.test(datos[2]), 'Ese teléfono no parece válido.');
      exigir(typeof clave === 'string' && clave.length >= 8 && clave.length <= 200, 'La contraseña necesita al menos 8 letras o números.');
      exigir(!db.prepare('SELECT 1 FROM usuarios WHERE correo = ?').get(datos[1]), 'Ya hay una cuenta con ese correo.', 409);
      const { lastInsertRowid } = db.prepare("INSERT INTO usuarios (rol, nombre, correo, telefono, clave, acepta_avisos) VALUES ('paciente', ?, ?, ?, ?, ?)")
        .run(...datos, cifrar(clave), avisos ? 1 : 0);
      return abrirSesion(Number(lastInsertRowid));
    },

    quien(ficha) {
      return ficha && db.prepare('SELECT u.id, u.rol, u.nombre, u.correo FROM sesiones s JOIN usuarios u ON u.id = s.usuario WHERE s.ficha = ? AND s.vence > ?').get(ficha, Date.now());
    },
    salir(ficha) { db.prepare('DELETE FROM sesiones WHERE ficha = ?').run(ficha ?? ''); },
  };
}
