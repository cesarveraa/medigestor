# MediGestor

Sistema para una clínica: agenda de citas, facturas que descuentan el seguro, convenios con aseguradoras y avisos a los pacientes.

![Agenda del día, con una línea de tiempo por médico](docs/agenda.png)

## Qué hace

**La clínica**

- Ve el día completo en una línea de tiempo por médico y cambia de día o de semana.
- Reserva citas, las marca como atendidas y las cobra desde el mismo lugar.
- Emite facturas: calcula cuánto paga el seguro y cuánto la persona, registra los pagos y permite anular con un motivo.
- Guarda aseguradoras con su precio y su cobertura para cada especialidad.
- Prepara los recordatorios de las citas de mañana y publica campañas.

**El paciente**

- Reserva eligiendo especialidad, médico, día y hora libre.
- Ve su próxima cita, su historial y sus facturas, y cancela si no puede ir.

| Cobrar con seguro | Facturas | Paciente, en el celular |
| :---: | :---: | :---: |
| ![Cobro de una consulta](docs/cobrar.png) | ![Lista de facturas](docs/facturas.png) | <img src="docs/paciente.png" alt="Próxima cita del paciente" width="200"> |

## Probarlo

Con Node.js 22.13 o más nuevo:

```bash
git clone https://github.com/cesarveraa/medigestor.git
cd medigestor
npm install
npm start
```

Abre `http://localhost:3100`. La primera vez se crea una clínica inventada, con citas alrededor de la fecha de hoy. En la entrada hay dos botones para probar como clínica o como paciente.

| Cuenta de prueba | Correo | Contraseña |
| --- | --- | --- |
| Clínica | `recepcion@medigestor.example` | `demo1234` |
| Paciente | `marina@medigestor.example` | `demo1234` |

Para empezar de nuevo, detén el servidor y borra la carpeta `datos/`. El puerto se cambia con `PUERTO=8000 npm start`.

## Cómo está hecho

| Parte | Hecha con | Qué hace |
| --- | --- | --- |
| Página | React y TypeScript | Las pantallas de la clínica y del paciente |
| Servidor | Express | API REST con sesión en cookie: citas, facturas, seguros y avisos |
| Datos | SQLite | Guarda todo en un archivo |

Las reglas que importan no dependen solo de la pantalla:

- **Un turno, una persona.** La base de datos impide dos citas en el mismo turno, aunque dos personas reserven a la vez.
- **Una factura vigente por cita.** Anular no borra: la factura queda con su motivo, y la siguiente lleva un número nuevo.
- **Los montos no cambian después.** Cada factura guarda lo que cubrió el seguro ese día. Si cambia el convenio, las anteriores quedan igual.
- **Dinero en centavos enteros**, para que la parte del seguro y la de la persona siempre sumen el total.
- **Cada quien ve lo suyo.** El servidor revisa el permiso en cada pedido.

| Carpeta | Contenido |
| --- | --- |
| [`servidor/`](servidor/) | API, reglas y datos de ejemplo |
| [`web/`](web/) | Interfaz |
| [`pruebas/`](pruebas/) | Pruebas de la API de punta a punta |

`npm test` corre las pruebas: reservas simultáneas, permisos, cobros, anulaciones, convenios y avisos.

## Historia

MediGestor nació en septiembre de 2024 como proyecto de la universidad, hecho en equipo con MongoDB, Express, React y Node. En esa versión trabajé en la facturación, los pagos, las aseguradoras y las campañas.

Esta es una versión nueva, con las mismas funciones principales. Se agregó la línea de tiempo, el reparto entre seguro y paciente, la anulación de facturas, un diseño propio y las pruebas. Usa SQLite para que arranque sin instalar una base de datos.

## Límites

- Los mensajes se preparan, pero no se envían por correo ni WhatsApp.
- Las facturas no tienen valor fiscal ni conexión con Impuestos Nacionales.
- No guarda historias clínicas.
- Los médicos, las especialidades y sus horarios vienen en los datos de ejemplo; aún no se editan desde la página.
- No está preparado para datos reales de pacientes: antes haría falta cambiar las cuentas de prueba, publicar con HTTPS y tener copias de seguridad.
- Se probó en Chrome, en tamaño de escritorio y de celular.

## Equipo

- Cesar Vera
- Christian Mendoza
- Ignacio Garcia

La tipografía es [Lexend](https://www.lexend.com/) y los íconos son de [Lucide](https://lucide.dev/).

## Contacto

Cesar Vera: [LinkedIn](https://www.linkedin.com/in/cesar-mateo-vera) o [cesar.vera.andrade@gmail.com](mailto:cesar.vera.andrade@gmail.com).
