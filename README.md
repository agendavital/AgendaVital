# AgendaVital

Plataforma web para apoyar la gestión de candidatos, empresas, clínicas, profesionales, documentos, citas y procesos de salud ocupacional.

## Organización del proyecto

- `frontend/`: aplicación web construida con React y Vite.
- `backend/`: API REST construida con NestJS y TypeScript.
- `backend/prisma/`: esquema de datos y configuración de Prisma para SQL Server.
- `compose.yaml`: servicios para ejecutar la base de datos, su inicialización, la API y el frontend con Docker Compose.
- `docs/arquitectura-y-seguridad.md`: arquitectura, flujos de autenticación, controles existentes y pendientes conocidos.

Consulta los README de `frontend/` y `backend/` para instrucciones propias de cada aplicación. Usa los archivos `.env.example` como referencia; no publiques archivos `.env` ni credenciales reales.

## Ejecutar el proyecto con Docker

1. Copia `.env.docker.example` como `.env.docker` y configura `MSSQL_SA_PASSWORD`, `ADMIN_PASSWORD` y `JWT_SECRET`. Para iniciar sesión con contraseña también debes completar las cuatro variables `RECAPTCHA_*` con credenciales válidas de Google reCAPTCHA Enterprise. `GOOGLE_CLIENT_ID` habilita el acceso con Google. `RESEND_API_KEY` y `RESEND_FROM` configuran los enlaces de activación y recuperación de cuenta. SMTP (`SMTP_*`) se usa para recordatorios de citas cuando `ENABLE_APPOINTMENT_EMAIL_REMINDERS=true`. Puedes definir `ADMIN_EMAIL`; si no, Compose usa el correo de demostración indicado en su configuración.
2. Desde la raíz del repositorio, ejecuta:

   ```bash
   docker compose --env-file .env.docker up -d
   ```

3. Abre `http://localhost:8080`. La API se publica en `http://localhost:3000/api`.

`.env.docker` está excluido de Git. No lo subas ni compartas sus valores.

Compose pasa las credenciales de reCAPTCHA, Resend y SMTP al backend, y las claves públicas de reCAPTCHA y Google al frontend. Esos proveedores siguen necesitando credenciales reales; las cadenas de ejemplo de `.env.docker.example` no sirven para autenticar usuarios ni enviar correo.
