# ViroKlipz Admin Dashboard

Panel independiente de administración para ViroKlipz, listo para subir a su propio repositorio de GitHub y desplegar por separado (Vercel, Netlify, Cloudflare Pages, Railway o Docker).

## Funciones incluidas
- **Inicio de sesión de administrador** con correo, contraseña y clave maestra (o configuración inicial en el primer uso).
- **Mensajes de usuarios (Soporte)**: bandeja en tiempo real para leer consultas enviadas desde el botón *Administración* de la app y responder directamente.
- **Reportes LIVE**: resolución de reportes, cierre inmediato de transmisiones activas y suspensión/reactivación de cuentas.
- **Verificación de menores**: revisión y aprobación de representantes legales.
- **Retiros USDT**: historial de retiros automáticos y aprobación/rechazo de solicitudes pendientes.
- **Estado de producción y certificados**: monitoreo de SQLite WAL, FFmpeg, almacenamiento S3/R2, correo, TURN, VAPID, X.509 SSL/TLS y ECDSA P-256.

## Cómo subir esta carpeta a su propio repositorio de GitHub

```bash
cd admin-panel
git init
git add .
git commit -m "ViroKlipz Admin Dashboard"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/viroklipz-admin.git
git push -u origin main
```

## Variables de entorno

Crea un `.env` basado en `.env.example`:

```env
VITE_VIROKLIPZ_API_URL="https://tu-api-viroklipz.com"
```

En el servidor principal de ViroKlipz, agrega el dominio donde despliegues este panel en `ADMIN_ORIGINS`:

```env
ADMIN_ORIGINS="https://admin.viroklipz.com"
```

## Desarrollo local

```bash
npm install
npm run dev
```
