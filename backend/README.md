# Backend de AgendaVital

API REST construida con NestJS y TypeScript. Usa Prisma para acceder a SQL Server. La API aplica el prefijo `/api`.

## Requisitos

- Node.js compatible con la versión usada por el proyecto.
- SQL Server accesible en la dirección configurada en `DB_SERVER` y `DB_PORT`.
- Variables de entorno configuradas en `backend/.env`.

Para crear `backend/.env`, copia `backend/.env.example` y reemplaza los marcadores por los valores locales. No compartas ni subas el archivo `.env`.

La base de datos de desarrollo puede levantarse desde la raíz del repositorio con Docker Compose. Sigue el inicio rápido del README principal. Para iniciar solamente la base de datos y su inicialización, ejecuta `docker compose --env-file .env.docker up -d database database-init`.

Para una base local ya creada, prepara los tipos y estados de documentos con `npm run seed:documents` desde `backend/`. El comando requiere las variables `DB_*` de `.env` y es idempotente. En desarrollo local, los archivos se almacenan fuera de `src/` en `backend/storage/documents`; en Docker, el servicio `backend` usa el volumen persistente `document_storage` en `/app/storage/documents`. La API solo admite PDF, PNG y JPG de hasta 10 MB, y aplica autorización por proceso al descargar.

## Variables de entorno

`backend/.env.example` muestra nombres y marcadores ficticios. La aplicación actualmente consume:

- `DB_SERVER`, `DB_PORT`, `DB_DATABASE`, `DB_USER`, `DB_PASSWORD`: conexión a SQL Server.
- `JWT_SECRET`: secreto privado para firmar y verificar sesiones JWT.
- `PORT`: puerto de la API; si no está definido, NestJS usa `3000`.
- `FRONTEND_URL`: orígenes permitidos por CORS y base del enlace de recuperación.
- `GOOGLE_CLIENT_ID`: Client ID OAuth esperado al verificar el login de Google.
- `RECAPTCHA_PROJECT_ID`, `RECAPTCHA_SITE_KEY`, `RECAPTCHA_API_KEY`, `RECAPTCHA_ALLOWED_HOSTNAMES`: verificación de reCAPTCHA Enterprise.
- `RESEND_API_KEY` y `RESEND_FROM`: credenciales existentes de Resend para activación, recuperación y recordatorios por HTTPS.
- `ENABLE_APPOINTMENT_EMAIL_REMINDERS`: define `true` para activar recordatorios de citas por correo. El trabajador revisa la cola cada minuto, registra intentos y termina tras tres fallos.

Para iniciar sesión con contraseña, configura valores reales de reCAPTCHA tanto en frontend como en backend. Los recordatorios se mantienen desactivados hasta que `ENABLE_APPOINTMENT_EMAIL_REMINDERS=true`.

### Activación de recordatorios en Render

1. Despliega el cambio sin activar el trabajador. Confirma un remitente verificado en Resend y una `FRONTEND_URL` que apunte a AgendaVital.
2. En un entorno de prueba, agenda una cita ficticia para un buzón autorizado. Verifica el aviso del portal, la recepción del correo, el identificador del proveedor y que los reintentos no dupliquen el mensaje. El correo no contiene nombre, clínica ni detalles de la cita.
3. Antes de activar el trabajador en producción, revisa los recordatorios acumulados: al arrancar puede enviar los vencidos de citas futuras. Durante la validación no se debe habilitar el envío a destinatarios reales.
4. Render Free suspende el proceso por inactividad. Resend elimina la dependencia de SMTP pero no sustituye al trabajador ni garantiza que este se ejecute a tiempo; para esa garantía se necesita un plan de ejecución independiente. El panel de notificaciones no depende de la entrega de correo.


## Instalar y ejecutar en desarrollo

Desde esta carpeta:

```bash
npm install
npm run start:dev
```

La API queda disponible en `http://localhost:3000/api`, salvo que configures otro `PORT`. Si ejecutas el backend local y Docker intenta publicar el mismo puerto, detén uno de los dos procesos o configura un puerto distinto.

## Comandos disponibles

```bash
npm run build
npm run lint
npm run test
npm run test:e2e
```

`npm run lint` ejecuta ESLint con `--fix` y puede modificar archivos. Las pruebas y compilaciones deben ejecutarse para validar cambios; esta guía no afirma que se hayan ejecutado recientemente.

## Estructura relevante

- `src/auth/`: endpoints y lógica de autenticación, roles y recuperación.
- `src/database/prisma/`: módulo y servicio Prisma.
- `prisma/schema.prisma`: modelos de SQL Server usados por Prisma.
- `docker/`: inicialización y seed usados por Docker Compose.
