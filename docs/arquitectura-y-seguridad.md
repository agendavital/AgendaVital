# Arquitectura y seguridad de AgendaVital

**Estado del documento:** revisión del repositorio al 23 de noviembre de 2026. Distingue funciones implementadas de pendientes; no representa una certificación de seguridad ni sustituye una prueba completa de despliegue.

## 1. Propósito y alcance

AgendaVital es una aplicación web para gestionar procesos de salud ocupacional. El repositorio contiene un frontend React/Vite, una API NestJS, acceso a SQL Server mediante Prisma y una configuración de ejecución con Docker Compose.

El sistema implementa autenticación por contraseña y Google, permisos por rol y flujos de negocio para candidatos, procesos ocupacionales, solicitudes de examen, citas, clínicas y disponibilidad, personal médico, evaluación ocupacional, perfil del cargo, documentos, auditoría, notificaciones internas, reportes y portal del candidato. Los servicios de negocio usan Prisma para persistir en SQL Server. La compilación y las comprobaciones locales se documentan en la sección 8; no equivalen a validar cada flujo desde una sesión real.

## 2. Arquitectura actual

El sistema corresponde al modelo **cliente-servidor organizado en tres capas lógicas**:

| Capa | Parte de AgendaVital | Responsabilidad |
|---|---|---|
| Presentación (cliente) | React/Vite en el navegador; los archivos de producción se sirven con Nginx en Docker. | Mostrar la interfaz y enviar solicitudes HTTP/JSON a la API. |
| Aplicación y lógica de negocio (servidor) | API NestJS, organizada en controladores y servicios. | Recibir solicitudes `/api`, aplicar autenticación/autorización y ejecutar las operaciones de la aplicación. |
| Datos | SQL Server, accedido desde NestJS mediante Prisma Client y el adaptador MSSQL. | Guardar y consultar la información persistente. |

NestJS accede a SQL Server mediante `PrismaService`, que utiliza Prisma Client y el adaptador MSSQL. Los servicios de los módulos consumen el mismo servicio para leer y guardar los registros de negocio.

En Docker Compose, estas responsabilidades se despliegan principalmente como tres servicios: `frontend`, `backend` y `database`. El servicio puntual `database-init` prepara el esquema y los datos iniciales; no es una capa adicional de la aplicación.

```mermaid
flowchart LR
    subgraph C1["Presentación: cliente"]
      U[Usuario en navegador] --> F[Frontend React y Vite]
    end
    subgraph C2["Aplicación: servidor"]
      A[API NestJS] --> AU[Controladores y servicios]
      A --> DBM[PrismaService y Prisma Client]
    end
    subgraph C3[Datos]
      SQL[(SQL Server)]
    end
    F -->|HTTP /api, JSON y cookie HttpOnly| A
    DBM -->|Adaptador MSSQL| SQL
    AU --> G[Google Identity Services]
    AU --> RC[reCAPTCHA Enterprise]
      AU --> R[Resend Email API]
      AU --> SMTP[SMTP para recordatorios]
```

### Componentes principales

| Componente | Responsabilidad | Código de referencia |
|---|---|---|
| Frontend | Formularios de acceso y recuperación, navegación, estado de sesión y llamadas HTTP. | `frontend/src/pages/`, `frontend/src/services/`, `frontend/src/features/auth/` |
| API | Prefijo `/api`, configuración de CORS, validación de DTOs y módulos de aplicación. | `backend/src/main.ts`, `backend/src/app.module.ts` |
| Autenticación | Login local y Google, reCAPTCHA, recuperación de contraseña y creación de JWT. | `backend/src/auth/auth.controller.ts`, `backend/src/auth/auth.service.ts` |
| Módulos de negocio | Candidatos y procesos; solicitudes y citas; clínicas, horarios y médicos; evaluaciones; documentos; auditoría; reportes; notificaciones; portal del candidato y control de acceso. | `backend/src/modules/`, `frontend/src/pages/` |
| Persistencia | Prisma conecta los módulos de la API a SQL Server usando el adaptador MSSQL y las variables `DB_*`. | `backend/src/database/prisma/`, `backend/prisma/schema.prisma` |
| Ejecución Docker | SQL Server, inicialización/seed, API y frontend servido por Nginx. | `compose.yaml`, `backend/Dockerfile`, `frontend/Dockerfile` |

El flujo de citas permite programar solicitudes con horarios futuros y cancelar citas futuras desde administración, RR. HH. o clínica. La cancelación registra fecha y motivo, cierra la solicitud vinculada, libera el horario y anula el recordatorio pendiente dentro de una transacción; el candidato recibe además una notificación interna. Desde la hora de inicio programada, una cuenta de clínica puede confirmar la asistencia, incluso si registra el dato después de terminar la cita; el servidor valida el rol y la clínica asociada, y evita confirmaciones duplicadas. La evaluación solo ofrece citas con asistencia confirmada. Para volver a solicitar un examen cancelado, se crea una solicitud nueva.

Los módulos no cubren todavía todas las tareas administrativas posibles. La administración de cuentas permite crear y consultar cuentas de RR. HH. y clínicas, y activar o desactivar esas cuentas. Candidatos y profesionales se aprovisionan desde sus flujos específicos; no existe un panel CRUD genérico para ellos.

## 3. Endpoints de autenticación

Todos los endpoints están bajo `/api`:

| Método y ruta | Uso | Control observado |
|---|---|---|
| `POST /api/auth/login` | Acceso con correo y contraseña. | Máximo 5 solicitudes por minuto; exige validación reCAPTCHA. |
| `POST /api/auth/google` | Acceso con credencial de Google. | Máximo 5 solicitudes por minuto. |
| `POST /api/auth/forgot-password` | Solicitar enlace de recuperación. | Máximo 3 solicitudes cada 15 minutos. |
| `POST /api/auth/reset-password` | Cambiar contraseña con token. | Máximo 5 solicitudes cada 15 minutos. |

Los límites están configurados con `@nestjs/throttler`. Su almacenamiento es local al proceso por defecto; en despliegues con varias instancias se necesitaría almacenamiento compartido para que el límite sea común.

## 4. Flujos de autenticación

### Correo y contraseña

1. El frontend obtiene un token de reCAPTCHA y lo envía junto al correo y la contraseña.
2. La API valida el token contra reCAPTCHA Enterprise y compara el hostname con la lista permitida.
3. La API busca una cuenta activa y compara la contraseña con el hash almacenado mediante `bcryptjs`.
4. Si la cuenta tiene un rol reconocido, se genera un JWT firmado con HS256 y duración de una hora.
5. La API entrega el JWT en una cookie `HttpOnly`, `SameSite=Lax` y con `Secure` en producción; el navegador la envía automáticamente. El frontend consulta `/api/auth/session` al iniciar para restaurar el usuario sin leer el JWT.
6. En solicitudes autenticadas que cambian datos, el frontend envía además `X-CSRF-Token`. El backend verifica que coincida con la cookie CSRF y que su firma esté vinculada al JWT de sesión.

### Google

1. Google Identity Services entrega una credencial al frontend.
2. La API verifica la firma y audiencia con `GOOGLE_CLIENT_ID`.
3. La API exige que el correo de Google esté verificado y corresponda a una cuenta existente y activa de AgendaVital.
4. La API crea la misma sesión JWT que usa el acceso local.

El flujo no crea usuarios ni roles automáticamente. El reCAPTCHA está conectado al login con correo y contraseña; el código revisado no lo aplica a Google ni a recuperación/restablecimiento.

### Recuperación de contraseña

1. La API responde con un mensaje genérico para no revelar si un correo está registrado.
2. Para una cuenta activa, genera un token aleatorio, almacena su hash SHA-256 y envía un enlace mediante la API de Resend. Este mismo flujo se usa para activar cuentas creadas por administración.
3. El token vence en 15 minutos y los anteriores pendientes del usuario se marcan como usados.
4. Al restablecer, la API verifica vigencia y uso, actualiza la contraseña con bcrypt y marca el token como usado dentro de una transacción.

Si el envío por Resend falla, la API registra el estado HTTP o un error de red sin exponer la clave API, invalida el token generado y conserva una respuesta genérica para el usuario.

## 5. Controles implementados

- Verificación del JWT de cookie en `JwtAuthGuard`: valida formato, firma HMAC en tiempo constante, algoritmo, campos requeridos, rol, fechas y expiración.
- Cookie de sesión `HttpOnly`, `SameSite=Lax`, `Path=/api` y `Secure` en producción; logout elimina las cookies.
- Defensa CSRF para solicitudes autenticadas que cambian datos, con token firmado ligado al JWT y comprobación de origen permitido para métodos no seguros.
- Autorización por rol en `RolesGuard`; el endpoint de diagnóstico `GET /api/prueba-db` exige el rol `ADMIN`.
- Hash de contraseñas con `bcryptjs`; el restablecimiento usa un costo de 12.
- Límites de solicitudes distintos para login, Google, solicitud de recuperación y cambio de contraseña.
- reCAPTCHA Enterprise validado desde el backend, incluyendo validez del token y hostname permitido.
- Helmet 8.3 aplicado como middleware global en `main.ts` antes de configurar CORS y las rutas; agrega cabeceras como `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` y `Strict-Transport-Security`.
- Recuperación con token aleatorio, hash guardado en base de datos, caducidad y uso único.
- CORS restringido a los orígenes indicados en `FRONTEND_URL`.
- Credenciales leídas desde variables de entorno; los archivos de ejemplo deben contener únicamente valores ficticios.
- Validación global de solicitudes con `ValidationPipe` (`transform`, `whitelist` y `forbidNonWhitelisted`) y DTOs para login, recuperación, restablecimiento de contraseña y acceso con Google.

## 6. Pendientes y límites conocidos

Estos puntos no deben describirse como funciones ya completadas:

- **Renovación de sesión:** el JWT dura una hora y no se encontró un flujo de refresh token.
- **Límites distribuidos:** el throttler usa el almacenamiento predeterminado del proceso, no un contador compartido entre réplicas.
- **Administración de cuentas:** el panel de permisos permite crear, consultar, activar y desactivar cuentas de RR. HH. vinculadas a empresas y cuentas de clínica vinculadas a clínicas. Candidatos y médicos se crean desde sus flujos específicos; no hay edición general de nombre, correo u organización.
- **Revocación de sesión:** cada solicitud autenticada vuelve a comprobar en SQL Server que la cuenta siga activa; desactivar la cuenta bloquea de inmediato las sesiones existentes. Esto agrega una consulta de usuario a cada solicitud protegida.
- **Recordatorios automáticos por correo:** al agendar se crea un recordatorio para el candidato, programado 24 horas antes o inmediatamente si la cita ocurre antes. Un trabajador del backend procesa la cola, registra intentos y reintenta hasta tres veces. Requiere SMTP válido y `ENABLE_APPOINTMENT_EMAIL_REMINDERS=true`; la entrega real no se verificó en esta revisión.
- **Activación por correo:** el alta de candidatos, profesionales y cuentas administradas intenta enviar un enlace para definir contraseña. El resultado informa si falla el envío; requiere `RESEND_API_KEY`, un remitente autorizado en `RESEND_FROM` y conexión saliente a Resend.
- **Proveedores externos:** Compose transmite la configuración de reCAPTCHA, Resend y SMTP al backend, y las claves públicas de reCAPTCHA y Google al build del frontend. El archivo de ejemplo contiene marcadores; se necesitan credenciales válidas. SMTP sigue siendo el proveedor de recordatorios de citas. La entrega de correo requiere configuración real y no se confirma con solo compilar.
- **Pruebas autenticadas de extremo a extremo:** no se completó en esta revisión un recorrido con sesión real por cada rol y sus operaciones de creación, aprobación, programación y evaluación.
- **IA y lista inferida de medicamentos:** fuera del alcance acordado para esta versión; no se usa IA para emitir indicaciones médicas.
- **Ejemplos de entorno:** los archivos `.env.example` contienen nombres y marcadores ficticios, no credenciales listas para usar. Cada entorno debe configurar sus valores privados localmente.

## 7. Variables de entorno

Los nombres se listan para orientar la configuración; no se escriben aquí valores reales.

| Variable | Uso | Dónde se consume |
|---|---|---|
| `DB_SERVER`, `DB_PORT`, `DB_DATABASE`, `DB_USER`, `DB_PASSWORD` | Conexión de Prisma a SQL Server. | `backend/src/database/prisma/prisma.service.ts` |
| `JWT_SECRET` | Firma y validación de JWT. | `backend/src/auth/auth.service.ts`, `backend/src/auth/JwtAuthGuard.ts` |
| `FRONTEND_URL` | Orígenes CORS y enlace del correo de recuperación. | `backend/src/main.ts`, `backend/src/auth/auth.service.ts` |
| `GOOGLE_CLIENT_ID` | Audiencia esperada de credenciales Google. | `backend/src/auth/auth.service.ts` |
| `RECAPTCHA_PROJECT_ID`, `RECAPTCHA_SITE_KEY`, `RECAPTCHA_API_KEY`, `RECAPTCHA_ALLOWED_HOSTNAMES` | Validación de reCAPTCHA Enterprise. | `backend/src/auth/auth.service.ts` |
| `VITE_RECAPTCHA_SITE_KEY` | Renderizado del checkbox en el frontend. | `frontend/src/components/forms/RecatchaCheckbox.jsx` |
| `VITE_GOOGLE_CLIENT_ID` | Inicialización de Google Identity Services. | `frontend/src/pages/LoginPage.jsx` |
| `VITE_API_BASE_URL` | Dirección base de la API. | `frontend/src/services/apiClient.js` |
| `RESEND_API_KEY`, `RESEND_FROM` | Enlaces para activar cuentas y restablecer contraseñas. | `backend/src/common/resend-config.ts`, `backend/src/auth/auth.service.ts` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE` | Recordatorios automáticos de citas; se conserva `SMIP_*` como alias heredado. | `backend/src/common/smtp-config.ts`, `backend/src/modules/notificaciones/services/notificaciones.service.ts` |
| `ENABLE_APPOINTMENT_EMAIL_REMINDERS` | Activa el trabajador que procesa los recordatorios de cita por correo. | `backend/src/modules/notificaciones/services/notificaciones.service.ts` |

`compose.yaml` transmite las variables requeridas al servicio que las consume. Los valores locales de `backend/.env` no se copian automáticamente a Docker: para ese modo de ejecución se configura `.env.docker` a partir de `.env.docker.example`.

## 8. Evidencia y verificación

En la revisión del 23 de noviembre de 2026, compilaron correctamente backend y frontend; ESLint pasó en el frontend y en los archivos de backend revisados. `docker compose config --quiet` validó el Compose y `FRONTEND_URL` resolvió tanto el valor local como un dominio externo de prueba. Las diez suites unitarias del backend pasaron (37 pruebas), incluidas reglas de evaluación, confirmación de asistencia, permisos por rol, aislamiento de documentos, alcance de reportes, cancelación transaccional de citas y lectura de configuración SMTP estándar/heredada. El seed idempotente de tipos y estados de documentos se ejecutó correctamente contra SQL Server local; el catálogo local también contiene los estados CANCELADA para citas y solicitudes. El frontend y la ruta base de la API respondieron HTTP 200; una ruta protegida sin cookie respondió HTTP 401. Llamadas de solo lectura a los servicios compilados con Prisma confirmaron en SQL Server local: 1 proceso, 2 solicitudes, 1 cita, 3 tipos de examen, 3 tipos de documento, 3 conceptos y 1 solicitud pendiente de programación. La lista de evaluación ahora excluye citas cuya asistencia no ha confirmado la clínica. No hay perfil del cargo confirmado ni evaluación registrada; tampoco hay documentos cargados ni clínicas con horarios futuros disponibles. La cancelación y la confirmación de asistencia se validaron con pruebas unitarias; la confirmación también se puede hacer desde el inicio programado en citas históricas para evitar que un olvido operativo impida su evaluación. El resumen de reportes devolvió métricas para esa base. SMTP pasó `transporter.verify()` (conexión y autenticación); no se envió correo. Las variables de proveedores están presentes en los `.env` locales y la clave pública de reCAPTCHA coincide entre backend y frontend. `.env.docker` aún no tiene configuradas las credenciales de proveedores.

No se completó un recorrido autenticado desde la interfaz por cada rol. Google y reCAPTCHA no se probaron con credenciales/tokens reales; la entrega de correos y los recordatorios tampoco se probaron enviando mensajes. La automatización de Edge no estuvo disponible en esta revisión.

La plantilla `.env.docker.example` usa marcadores explícitos para la contraseña de SQL Server, el secreto JWT y la cuenta inicial; no se deben reutilizar como credenciales. `FRONTEND_URL` es configurable: se validó en Compose tanto el valor local predeterminado como una URL externa de ejemplo, sin iniciar ni modificar contenedores.

Para una entrega verificable, adjuntar evidencia separada de:

1. Respuesta `401` al solicitar una ruta protegida sin cookie de sesión y respuesta permitida con una sesión válida del rol autorizado.
2. Respuesta `403` al enviar una solicitud autenticada que cambia datos sin el token CSRF correcto.
3. Respuestas `429` al superar los límites de autenticación configurados.
4. Token reCAPTCHA aceptado/rechazado por el backend y hostname configurado.
5. Correo de recuperación recibido, enlace vencido/reutilizado rechazado y contraseña nueva aceptada en login.
6. Inicio de los servicios y conexión real a SQL Server en el modo de ejecución que se presente.

No incluir en capturas o documentación contraseñas, tokens, secretos JWT, claves API, secretos OAuth ni archivos `.env` reales.
