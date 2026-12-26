import { mkdirSync } from 'node:fs';
import { crearApp } from './app.js';
import { abrirBase } from './base.js';
import { enBolivia } from './comun.js';

const puerto = process.env.PUERTO ?? 3100;
const ruta = process.env.BASE ?? 'datos/medigestor.db';
if (ruta.startsWith('datos/')) mkdirSync('datos', { recursive: true });
crearApp(abrirBase(ruta, enBolivia().fecha), { seguro: process.env.HTTPS === '1' })
  .listen(puerto, () => console.log(`MediGestor en http://localhost:${puerto}`));
