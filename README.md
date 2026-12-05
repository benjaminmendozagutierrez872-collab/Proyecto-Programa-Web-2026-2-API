# Reserva UL · API

API REST de Reserva UL (reservas de espacios de la Universidad de Lima).
Express + Sequelize + PostgreSQL, con la misma estructura que la práctica 19 del profesor.
Proyecto del curso Programación Web · Universidad de Lima · 2026-2 · Grupo 4.
El aplicativo web (React + Vite) está en su propio repositorio.

## Cómo levantarlo en local (la primera vez)
1. En pgAdmin crea la base **reservauldb** (Databases → Create → Database).
2. En `src/config/database.js` pon la contraseña de TU PostgreSQL.
3. En esta carpeta:
   ```
   npm install
   npm run semilla  ← crea las tablas desde cero y carga los datos de prueba
   npm run dev      ← levanta el servidor (no borra datos)
   ```
   `npm run init` también recrea las tablas, pero las deja vacías.
   La semilla lee `src/data/datosIniciales/` y sus fechas son relativas al día en que se corre:
   si quieres que la bandeja de la HU-5 muestre "hoy", vuelve a correr `npm run semilla`.
4. Abre `src/tests/pruebas.http` (extensión REST Client) y prueba `GET http://localhost:3005/` → `HEALTHY`.

## Estructura
```
index.js                       sync + listen 3005 (importa relaciones.js para registrar los modelos)
app.js                         express, bodyParser, cors y un app.use por router
src/config/database.js         conexión a PostgreSQL
src/models/*.js                un sequelize.define por tabla (14 tablas)
src/models/relaciones.js       hasMany / belongsTo: aquí nacen las claves foráneas (…Id)
src/repositories/RepositoryBase.js   CRUD genérico del profesor. NO se modifica
src/repositories, services, controllers, routes   ← cada HU agrega los suyos
src/data/semilla.js            datos de prueba (como migrate-juegos.js): npm run semilla
src/tests/pruebas.http         pruebas con REST Client
```

## Modelos por HU
| HU | Modelos |
|---|---|
| HU-1 | sede, usuario, tokenRecuperacion |
| HU-2 | espacio, fotoEspacio, equipamiento, horarioAtencion |
| HU-4 | bloqueHorario, reserva, invitado, eventoReserva |
| HU-5 | bloqueo, bloqueoBloque + columnas de llegada y cancelación de reserva |
| HU-6 | incidencia, comentarioIncidencia |

El detalle de cada tabla, las relaciones y el reparto por HU están en [`ESQUEMA_BD.md`](ESQUEMA_BD.md).

## Endpoints disponibles
Cada HU agrega aquí los suyos. Las pruebas de cada HU van en su propio archivo `src/tests/<entidad>.http`.

| HU | Método y ruta | Qué hace |
|---|---|---|
| HU-1 | `GET /usuarios/sedes` | Lista las sedes activas para el registro de encargados |
| HU-1 | `POST /usuarios/login` | Inicia sesión, valida credenciales, controla bloqueo por intentos y devuelve `id` y `sedeAsignadaId` numéricos |
| HU-1 | `POST /usuarios` | Registra un nuevo estudiante o encargado con contraseña cifrada (`crypto.scrypt`) |
| HU-1 | `GET /usuarios/:id` | Obtiene los datos limpios del perfil o sesión actual del usuario |
| HU-1 | `PUT /usuarios/:id` | Actualiza nombres, apellidos, carrera o ciclo del usuario |
| HU-1 | `PUT /usuarios/:id/contrasena` | Cambia la contraseña validando previamente la contraseña actual |
| HU-1 | `POST /usuarios/recuperacion` | Genera un token temporal (1 h) de recuperación de contraseña |
| HU-1 | `GET /usuarios/recuperacion/:token` | Verifica si un token de recuperación existe y sigue vigente |
| HU-1 | `PUT /usuarios/recuperacion/:token` | Restablece la contraseña con un token válido y limpia bloqueos previos |
| HU-3 | `GET /disponibilidad/opciones` | Valores del panel de filtros: sedes, tipos, equipamiento y órdenes |
| HU-3 | `GET /disponibilidad/espacios?sedeId&tipo&aforo&equipo&dia&desde&hasta&orden&usuarioId` | Búsqueda: espacios con al menos un bloque libre ese día y en esa franja (`tipo` y `equipo` se pueden repetir) |
| HU-3 | `GET /disponibilidad/espacios/:id/semana?semana&desde&hasta&usuarioId` | Calendario de lunes a sábado: estado de cada bloque (libre, ocupado, propia, no disponible) y resumen |
| HU-3 | `GET /disponibilidad/espacios/:id/similares?semana&desde&hasta&limite` | Espacios parecidos con bloques libres esa semana (para los mockups 3.5 y 3.6) |
| HU-5 | `GET /bloqueos?sedeId=1` | Bloqueos vigentes (terminan hoy o después), con espacio, bloques y reservas canceladas |
| HU-5 | `GET /bloqueos/preview?espacioId&desde&hasta&bloqueIds=4,5` | Reservas confirmadas que el bloqueo cancelaría |
| HU-5 | `GET /bloqueos/:id` | Un bloqueo |
| HU-5 | `POST /bloqueos` | Crea el bloqueo y cancela las reservas afectadas en una transacción |
| HU-5 | `DELETE /bloqueos/:id?encargadoId=2` | Elimina el bloqueo (las reservas canceladas no se reactivan) |
| HU-5 | `GET /operacion/bandeja?sedeId=1&fecha=2026-11-25` | Bandeja del día: contadores, reservas agrupadas por espacio e historial de la operación |
| HU-5 | `PUT /operacion/reservas/:id/llegada` | Registra la llegada (body: `encargadoId`) |
| HU-5 | `PUT /operacion/reservas/:id/inasistencia` | Marca la inasistencia, vencida la tolerancia de 15 min |
| HU-5 | `PUT /operacion/reservas/:id/cancelar` | Cancela como encargado (body: `encargadoId`, `motivo`, `detalle`) |
| HU-5 | `GET /operacion/reservas?sedeId=1&texto=&espacioId=&estado=` | Búsqueda por código, estudiante, correo o código de alumno |
| HU-5 | `GET /operacion/espacios?sedeId=1` | Espacios de la sede para el filtro de la búsqueda |
| HU-5 | `GET /operacion/encargados?correo=…` | **Puente temporal**: id numérico del encargado mientras el login (HU-1) siga en localStorage |
| HU-6 | `GET /incidencias/usuario/:id` | Lista las incidencias reportadas por un estudiante |
| HU-6 | `GET /incidencias?encargadoId=2&espacioId&tipo&estado` | Lista incidencias para el encargado con filtros opcionales |
| HU-6 | `POST /incidencias` | Registra una incidencia y su comentario inicial de reporte |
| HU-6 | `POST /incidencias/:id/comentarios` | Agrega un comentario de seguimiento |
| HU-6 | `PUT /incidencias/:id/estado` | Actualiza el estado y registra la solución al resolver |
| HU-6 | `GET /incidencias/estudiantes/por-correo?correo=…` | **Puente temporal**: resuelve el id numérico del estudiante mientras el login siga en localStorage |
| HU-6 | `GET /incidencias/espacios` | Devuelve el catálogo de espacios para el formulario de incidencias |
| HU-2 | `GET /espacios?sedeId&tipo&estado&texto` | Catálogo con equipamiento, horario, sede y `reservasVigentes` |
| HU-2 | `GET /espacios/:id` | Ficha de un espacio |
| HU-2 | `POST /espacios` | Registra un espacio (valida campos y código único). Acepta `fotos: [{ nombre, url }]` (hasta 5) |
| HU-2 | `PUT /espacios/:id` | Edita los datos generales. Si manda `fotos`, reemplaza la lista de fotografías; si no, no las toca |
| HU-2 | `PUT /espacios/:id/equipamiento` | Reemplaza la lista de equipamiento (body: `encargadoId`, `equipamiento`) |
| HU-2 | `PUT /espacios/:id/horario` | Guarda el horario de atención y la duración del bloque |
| HU-2 | `PUT /espacios/:id/estado` | Cambia a disponible, mantenimiento o baja; si no es disponible cancela las reservas futuras en una transacción |
| HU-2 | `DELETE /espacios/:id` | **Baja lógica**: pasa a estado `baja` (con motivo) y cancela las reservas futuras. No borra la fila, para conservar el historial |
| HU-4 | `GET /bloques-horarios` | Bloques horarios ordenados por hora (lectura; la usa HU-5) |
| HU-4 | `GET /reservas?usuarioId=1&estado&desde&hasta&texto` | Mis reservas: próximas e históricas, con filtros |
| HU-4 | `GET /reservas/validacion?usuarioId&espacioId&bloqueId&fecha` | ¿Se puede reservar ese bloque? Devuelve el impedimento (tope, solapamiento…), el resumen y el uso semanal |
| HU-4 | `GET /reservas/uso-semanal?usuarioId=1&fecha` | Horas usadas en la semana, inasistencias y bloqueo |
| HU-4 | `GET /reservas/:id?usuarioId=1` | Detalle por id o por código (solo su dueño) |
| HU-4 | `POST /reservas` | Crea la reserva con invitados e historial en una transacción |
| HU-4 | `PATCH /reservas/:id` | Cancela como estudiante (body: `estado: 'cancelada'`, `usuarioId`, `motivo`); con menos de 2 h queda como tardía |


En los `PUT` de `/operacion` se puede mandar `"hora": "10:05"` para simular la hora actual al probar
(como `?hora=10:08` en la bandeja del frontend).

## Zona horaria
`src/config/zonaHoraria.js` fija `process.env.TZ = 'America/Lima'` y se importa primero en `app.js` y en la semilla.
Vercel corre en UTC: sin esto, "hoy" y las horas (tolerancia, disponibilidad) se correrían 5 horas.

## Capas y errores
`routes` → `controllers` (recibe y responde) → `services` (reglas de negocio) → `repositories` (Sequelize).
Para una entidad con solo CRUD basta el patrón del profesor (controller + RepositoryBase).

Cuando una regla falla, el servicio lanza `crearError(status, mensaje, { code, campos })` (`src/utils/errores.js`)
y el controlador responde con `responderError`. El frontend recibe siempre la misma forma:
```json
{ "success": false, "message": "Revisa los campos marcados.", "code": "VALIDACION", "campos": { "motivo": "…" } }
```
400 datos inválidos · 403 sin permiso · 404 no existe · 409 choca con otro registro · 500 error interno.

## Despliegue en Vercel
1. **Base de datos:** en Vercel → Storage → Create Database → **Neon** (Postgres). Conéctala al proyecto de la API:
   Vercel agrega sola la variable `DATABASE_URL` y `src/config/database.js` la usa.
2. **Cargar los datos en la nube:** copia `.env.example` como `.env`, pega la `DATABASE_URL` de Neon y corre
   `npm run semilla:nube`. (`.env` no se sube a GitHub.)
3. **API:** en Vercel → Add New → Project → importa este repositorio. Vercel detecta Express por `app.js`
   (que hace `export default app`); no hay que configurar build ni puerto.
4. Prueba la API desplegada con `src/tests/despliegue.http` (solo lecturas).
   URL: https://proyecto-programa-web-2026-2-api.vercel.app (la de **Domains**, no la de Deployment).
5. En Vercel, `index.js` no llama a `listen`: Vercel usa la app exportada (`export default app`).
