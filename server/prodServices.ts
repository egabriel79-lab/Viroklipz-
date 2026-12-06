import { execFile } from 'child_process';
import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import nodemailer from 'nodemailer';
import path from 'path';
import { promisify } from 'util';
import * as webpush from 'web-push';

const execFileAsync = promisify(execFile);

let cachedFfmpegAvailable: boolean | null = null;

export async function isFfmpegAvailable(): Promise<boolean> {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 3000 });
    cachedFfmpegAvailable = true;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

export function verifyUploadedFileSignature(
  filePath: string,
  kind: 'image' | 'video'
): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;

    if (kind === 'image') {
      // JPEG: FF D8 FF
      if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
      // PNG: 89 50 4E 47
      if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
      // WebP: RIFF....WEBP
      if (
        bytesRead >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      ) {
        return true;
      }
      return false;
    }

    // Video magic signatures:
    // MP4 / MOV: 'ftyp' at offset 4
    if (bytesRead >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp') return true;
    // WebM / Matroska: 1A 45 DF A3
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true;
    // Ogg: OggS
    if (buf.subarray(0, 4).toString('ascii') === 'OggS') return true;
    // AVI: RIFF....AVI
    if (
      bytesRead >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 11).toString('ascii') === 'AVI'
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function optimizeUploadedVideo(
  inputPath: string
): Promise<{ finalPath: string; finalFilename: string; finalMimeType: string; transcoded: boolean }> {
  const available = await isFfmpegAvailable();
  const baseName = path.basename(inputPath, path.extname(inputPath));
  const dir = path.dirname(inputPath);
  if (!available) {
    return {
      finalPath: inputPath,
      finalFilename: path.basename(inputPath),
      finalMimeType: inputPath.endsWith('.mp4') ? 'video/mp4' : 'video/webm',
      transcoded: false,
    };
  }

  const outFilename = `${baseName}_opt.mp4`;
  const outPath = path.resolve(dir, outFilename);
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        inputPath,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '24',
        '-pix_fmt',
        'yuv420p',
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-movflags',
        '+faststart',
        outPath,
      ],
      { timeout: 30000 }
    );
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1024) {
      try {
        fs.unlinkSync(inputPath);
      } catch {
        // ignore cleanup error
      }
      return {
        finalPath: outPath,
        finalFilename: outFilename,
        finalMimeType: 'video/mp4',
        transcoded: true,
      };
    }
  } catch {
    if (fs.existsSync(outPath)) {
      try {
        fs.unlinkSync(outPath);
      } catch {
        // ignore
      }
    }
  }

  return {
    finalPath: inputPath,
    finalFilename: path.basename(inputPath),
    finalMimeType: inputPath.endsWith('.mp4') ? 'video/mp4' : 'video/webm',
    transcoded: false,
  };
}

export function isCloudStorageConfigured(): boolean {
  return (
    process.env.STORAGE_DRIVER === 's3' &&
    Boolean(
      process.env.S3_ENDPOINT &&
        process.env.S3_BUCKET &&
        process.env.S3_ACCESS_KEY_ID &&
        process.env.S3_SECRET_ACCESS_KEY
    )
  );
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

export async function uploadToS3IfConfigured(
  localPath: string,
  objectKey: string,
  contentType: string
): Promise<string | null> {
  if (!isCloudStorageConfigured()) return null;
  const endpointRaw = process.env.S3_ENDPOINT!.replace(/\/+$/, '');
  const bucket = process.env.S3_BUCKET!;
  const region = process.env.S3_REGION || 'auto';
  const accessKeyId = process.env.S3_ACCESS_KEY_ID!;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY!;

  const fileBuffer = fs.readFileSync(localPath);
  const payloadHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  const url = new URL(`${endpointRaw}/${bucket}/${objectKey.replace(/^\/+/, '')}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);

  const canonicalHeaders = `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `PUT\n${url.pathname}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${crypto
    .createHash('sha256')
    .update(canonicalRequest)
    .digest('hex')}`;

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(url.toString(), {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      Authorization: authorization,
    },
    body: fileBuffer,
  });

  if (!res.ok) {
    throw new Error(`Error al subir archivo a almacenamiento en la nube (${res.status}).`);
  }

  const cdnBase = process.env.CDN_BASE_URL?.replace(/\/+$/, '');
  return cdnBase
    ? `${cdnBase}/${objectKey.replace(/^\/+/, '')}`
    : url.toString();
}

// Email delivery (Resend or Standard SMTP)
export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

export function isEmailConfigured(): boolean {
  const hasResend = Boolean(
    process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 10
  );
  return hasResend || isSmtpConfigured();
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from =
    process.env.EMAIL_FROM?.trim() ||
    (process.env.SMTP_USER?.trim() ? `ViroKlipz <${process.env.SMTP_USER.trim()}>` : 'ViroKlipz <noreply@viroklipz.app>');

  if (apiKey && apiKey.length > 10) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [params.to],
          subject: params.subject,
          html: params.html,
        }),
      });
      if (res.ok) {
        return { sent: true };
      }
      if (!isSmtpConfigured()) {
        const txt = await res.text().catch(() => '');
        return { sent: false, error: txt || `HTTP ${res.status}` };
      }
    } catch (err) {
      if (!isSmtpConfigured()) {
        return { sent: false, error: err instanceof Error ? err.message : 'Error de red' };
      }
    }
  }

  if (isSmtpConfigured()) {
    try {
      const port = Number(process.env.SMTP_PORT) || 587;
      const secure =
        process.env.SMTP_SECURE === 'true' || port === 465;
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST!.trim(),
        port,
        secure,
        auth: {
          user: process.env.SMTP_USER!.trim(),
          pass: process.env.SMTP_PASS!.trim(),
        },
      });
      await transporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        html: params.html,
      });
      return { sent: true };
    } catch (err) {
      return {
        sent: false,
        error: err instanceof Error ? err.message : 'Error al enviar correo SMTP',
      };
    }
  }

  return { sent: false, error: 'Servicio de correo no configurado.' };
}

// Stripe Checkout + Signed Webhook Verification
export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim().startsWith('sk_'));
}

export async function createStripeCheckoutSession(params: {
  userId: string;
  email: string;
  packageId: string;
  label: string;
  coins: number;
  priceUsd: number;
  successUrl: string;
  cancelUrl: string;
}): Promise<{ id: string; url: string }> {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error('Stripe no está configurado en el servidor.');
  }
  const body = new URLSearchParams();
  body.set('mode', 'payment');
  body.set('success_url', params.successUrl);
  body.set('cancel_url', params.cancelUrl);
  body.set('customer_email', params.email);
  body.set('line_items[0][price_data][currency]', 'usd');
  body.set('line_items[0][price_data][product_data][name]', `ViroKlipz - ${params.label}`);
  body.set('line_items[0][price_data][unit_amount]', String(Math.round(params.priceUsd * 100)));
  body.set('line_items[0][quantity]', '1');
  body.set('metadata[userId]', params.userId);
  body.set('metadata[packageId]', params.packageId);
  body.set('metadata[coins]', String(params.coins));
  body.set('metadata[priceUsd]', String(params.priceUsd));

  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    url?: string;
    error?: { message?: string };
  };
  if (!res.ok || !data.id || !data.url) {
    throw new Error(data.error?.message || 'No se pudo iniciar la sesión de pago en Stripe.');
  }
  return { id: data.id, url: data.url };
}

export function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => {
      const idx = kv.indexOf('=');
      return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : [kv, ''];
    })
  );
  const timestamp = parts.t;
  const sig = parts.v1;
  if (!timestamp || !sig) return false;

  const ageSec = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(ageSec) || ageSec > 300) return false;

  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const sigBuf = Buffer.from(sig, 'hex');
  if (expectedBuf.length !== sigBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, sigBuf);
}

// WebRTC ICE/TURN Config (Static TURN or Metered.ca Dynamic TURN)
type IceServerEntry = { urls: string | string[]; username?: string; credential?: string };

let cachedMeteredIce: { servers: IceServerEntry[]; expiresAt: number } | null = null;

export function getLiveIceConfig(): {
  iceServers: IceServerEntry[];
  turnConfigured: boolean;
  sfuConfigured: boolean;
} {
  const iceServers: IceServerEntry[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  const turnUrlsRaw = process.env.TURN_URLS?.trim();
  const turnUsername = process.env.TURN_USERNAME?.trim();
  const turnCredential = process.env.TURN_CREDENTIAL?.trim();
  let turnConfigured = false;
  if (turnUrlsRaw) {
    const urls = turnUrlsRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        ...(turnUsername ? { username: turnUsername } : {}),
        ...(turnCredential ? { credential: turnCredential } : {}),
      });
      turnConfigured = true;
    }
  }
  const meteredDomain = process.env.METERED_TURN_DOMAIN?.trim();
  const meteredApiKey = process.env.METERED_TURN_API_KEY?.trim();
  if (meteredDomain && meteredApiKey) {
    turnConfigured = true;
  }
  const sfuConfigured = Boolean(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY);
  return { iceServers, turnConfigured, sfuConfigured };
}

export async function resolveLiveIceConfig(): Promise<{
  iceServers: IceServerEntry[];
  turnConfigured: boolean;
  sfuConfigured: boolean;
}> {
  const base = getLiveIceConfig();
  const meteredDomain = process.env.METERED_TURN_DOMAIN?.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const meteredApiKey = process.env.METERED_TURN_API_KEY?.trim();
  if (!meteredDomain || !meteredApiKey) {
    return base;
  }

  if (cachedMeteredIce && cachedMeteredIce.expiresAt > Date.now()) {
    return {
      iceServers: [...base.iceServers, ...cachedMeteredIce.servers],
      turnConfigured: true,
      sfuConfigured: base.sfuConfigured,
    };
  }

  try {
    const resp = await fetch(
      `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredApiKey)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (resp.ok) {
      const rows = (await resp.json()) as IceServerEntry[];
      if (Array.isArray(rows) && rows.length > 0) {
        const filtered = rows.filter((entry) => entry && entry.urls);
        if (filtered.length > 0) {
          cachedMeteredIce = {
            servers: filtered,
            expiresAt: Date.now() + 10 * 60_000,
          };
          return {
            iceServers: [...base.iceServers, ...filtered],
            turnConfigured: true,
            sfuConfigured: base.sfuConfigured,
          };
        }
      }
    }
  } catch {
    // Fallback to base STUN/static TURN if Metered API is unreachable
  }
  return base;
}

// Web Push VAPID Management
let runtimeVapidKeys: { publicKey: string; privateKey: string; persistent: boolean } | null = null;

export function getVapidConfig(store?: {
  getMeta: (key: string) => string | null;
  setMeta: (key: string, value: string) => void;
}): {
  publicKey: string;
  privateKey: string;
  persistent: boolean;
} {
  if (runtimeVapidKeys) return runtimeVapidKeys;
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:soporte@viroklipz.app';
  if (envPub && envPriv) {
    webpush.setVapidDetails(subject, envPub, envPriv);
    runtimeVapidKeys = { publicKey: envPub, privateKey: envPriv, persistent: true };
    return runtimeVapidKeys;
  }
  if (store) {
    const savedPub = store.getMeta('vapid_public_key');
    const savedPriv = store.getMeta('vapid_private_key');
    if (savedPub && savedPriv) {
      webpush.setVapidDetails(subject, savedPub, savedPriv);
      runtimeVapidKeys = { publicKey: savedPub, privateKey: savedPriv, persistent: true };
      return runtimeVapidKeys;
    }
    const generated = webpush.generateVAPIDKeys();
    store.setMeta('vapid_public_key', generated.publicKey);
    store.setMeta('vapid_private_key', generated.privateKey);
    webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
    runtimeVapidKeys = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
      persistent: true,
    };
    return runtimeVapidKeys;
  }
  const generated = webpush.generateVAPIDKeys();
  webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
  runtimeVapidKeys = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey,
    persistent: false,
  };
  return runtimeVapidKeys;
}

export async function sendWebPushNotification(
  subscription: { endpoint: string; keysJson: string },
  payload: { title: string; body: string; url?: string; tag?: string }
): Promise<'ok' | 'expired' | 'error'> {
  try {
    getVapidConfig();
    const keys = JSON.parse(subscription.keysJson) as { p256dh: string; auth: string };
    await webpush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys,
      },
      JSON.stringify(payload),
      { TTL: 3600 }
    );
    return 'ok';
  } catch (err) {
    const statusCode = (err as { statusCode?: number })?.statusCode;
    if (statusCode === 404 || statusCode === 410) {
      return 'expired';
    }
    return 'error';
  }
}

// Sliding-Window In-Memory Rate Limiter
export function createRateLimiter(opts: {
  windowMs: number;
  max: number;
  keyFn?: (req: Request) => string;
  message?: string;
}) {
  const hits = new Map<string, number[]>();
  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - opts.windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, fresh);
      }
    }
  }, Math.max(30_000, opts.windowMs));
  cleanupInterval.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = opts.keyFn
      ? opts.keyFn(req)
      : `${req.ip || req.socket.remoteAddress || 'unknown'}:${req.path}`;
    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const recent = (hits.get(key) || []).filter((t) => t > cutoff);
    if (recent.length >= opts.max) {
      const retrySec = Math.max(1, Math.ceil((recent[0] + opts.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({
        error:
          opts.message ||
          `Demasiadas solicitudes. Intenta nuevamente en ${retrySec} segundos.`,
      });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, opts.max - recent.length)));
    next();
  };
}
