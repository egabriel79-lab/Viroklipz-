# Especificación Backend & PWA — ViroKlipz

Guía técnica lista para implementar el servidor, la base de datos, el streaming en vivo y la configuración PWA de **ViroKlipz** a partir de las pantallas diseñadas.

---

## 1. Arquitectura recomendada para producción

| Capa | Tecnología sugerida | Responsabilidad |
| :--- | :--- | :--- |
| **API & Auth** | Node.js (Fastify/Express) o Next.js API | Autenticación por correo/contraseña, JWT en cookies `HttpOnly`, feed y perfil |
| **Base de datos** | PostgreSQL 16 | Usuarios, videos, seguidores, likes, comentarios y notificaciones |
| **Caché & Tiempo real** | Redis + WebSockets | Contadores en vivo, chat de transmisiones y cola de notificaciones |
| **Almacenamiento & CDN** | Cloudflare R2 / AWS S3 + CloudFront | Videos MP4/HLS verticales (`9:16`), miniaturas y avatares |
| **Streaming En vivo** | LiveKit / Mux / AWS IVS (WebRTC → HLS) | Ingesta desde el botón `+` (`HacerLive`) y reproducción en `En vivo` |

---

## 2. Esquema de base de datos (PostgreSQL)

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  handle TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  bio TEXT DEFAULT '',
  avatar_url TEXT,
  followers_count INT NOT NULL DEFAULT 0,
  following_count INT NOT NULL DEFAULT 0,
  likes_received_count INT NOT NULL DEFAULT 0,
  is_community_featured BOOLEAN GENERATED ALWAYS AS (followers_count >= 2000) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_url TEXT NOT NULL,
  thumbnail_url TEXT NOT NULL,
  caption TEXT NOT NULL,
  audio_title TEXT NOT NULL,
  category TEXT DEFAULT 'Urbano',
  likes_count INT NOT NULL DEFAULT 0,
  comments_count INT NOT NULL DEFAULT 0,
  views_count INT NOT NULL DEFAULT 0,
  allow_download BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE follows (
  follower_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  following_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id)
);

CREATE TABLE likes (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, video_id)
);

CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  video_id UUID NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  likes_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE live_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'Música',
  stream_key TEXT UNIQUE NOT NULL,
  playback_url TEXT NOT NULL,
  viewer_count INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('new_follower', 'like', 'comment', 'system')),
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  video_id UUID REFERENCES videos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

> **Regla de Comunidad (+2,000 seguidores):** La columna `is_community_featured` se actualiza automáticamente cuando `followers_count >= 2000` y dispara una notificación `system` ("Meta de Comunidad alcanzada").

---

## 3. Contratos de API REST & WebSocket

### Autenticación (solo correo electrónico y contraseña)
- `POST /api/auth/register` — `{ email, password }` (hash con Argon2id, mínimo 8 caracteres; genera cookie `HttpOnly`).
- `POST /api/auth/login` — `{ email, password }`.
- `POST /api/auth/logout` — invalida sesión.

### Feed de Inicio (`Para ti` y `Siguiendo`)
- `GET /api/feed?tab=para-ti|siguiendo&cursor=...` — devuelve clips `9:16` con datos del creador, estado `is_following` y `is_liked`.
- `POST /api/videos/:id/like` — alterna me gusta y actualiza `likes_count`.
- `GET /api/videos/:id/comments` — lista comentarios paginados.
- `POST /api/videos/:id/comments` — publica comentario `{ body }`.
- `GET /api/videos/:id/download` — entrega URL firmada con cabecera `Content-Disposition: attachment` para descarga directa.

### Comunidad (+2,000 seguidores)
- `GET /api/comunidad/destacados?category=Todos|Urbano|Cocina|Arte` — consulta `videos` donde el creador tiene `is_community_featured = true`, ordenados por vistas recientes.

### En vivo (`+` y pestaña `En vivo`)
- `GET /api/live/active` — lista transmisiones activas (`is_active = true`).
- `POST /api/live/start` — `{ title, category }` crea registro en `live_streams` y devuelve `ingest_url` + `stream_key`.
- `POST /api/live/:id/end` — cierra transmisión (`is_active = false`).
- `WS /ws/live/:id/chat` — canal WebSocket para mensajes en vivo y conteo de espectadores en tiempo real.

### Mensajes, Actividad y Perfil
- `GET /api/notifications?filter=todo|seguidores|sistema` — devuelve nuevos seguidores, likes/comentarios y avisos del sistema.
- `POST /api/notifications/read-all` — marca todo como leído.
- `GET /api/users/:handle` — perfil público con métricas y cuadrícula de videos.
- `POST /api/users/:id/follow` — alterna seguimiento y actualiza `followers_count`.

---

## 4. Configuración PWA lista para producción

### `manifest.webmanifest`
```json
{
  "name": "ViroKlipz",
  "short_name": "ViroKlipz",
  "description": "Crea videos cortos y transmite en vivo.",
  "start_url": "/inicio",
  "display": "standalone",
  "orientation": "portrait",
  "background_color": "#1F0F0F",
  "theme_color": "#BA0033",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

### Checklist de despliegue
1. **HTTPS obligatorio** (requerido para Service Worker, instalación PWA y acceso a cámara/micrófono en `HacerLive`).
2. **Service Worker (Workbox):** estrategia *Cache-First* para fuentes, íconos y shell de la app; *Network-Only* para `/api/*` y segmentos de video HLS/MP4.
3. **Variables de entorno:** `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `LIVE_INGEST_KEY`.
