import type { VideoDistributionStage } from '../types';

export interface VideoEngagementMetrics {
  views?: number;
  likes?: number;
  saves?: number;
  shares?: number;
  replays?: number;
}

export const DISTRIBUTION_THRESHOLDS = {
  TESTING_20_2: 50,
  TESTING_30: 120,
  TESTING_10: 220,
  EXPLORE_PAGE: 350,
  DEAD_MIN_VIEWS_WITH_AGE: 25,
  DEAD_MIN_AGE_HOURS: 2,
  DEAD_HARD_VIEWS_ZERO_SCORE: 100,
} as const;

export const STAGE_PRIORITY: Record<VideoDistributionStage, number> = {
  explore_page: 5,
  testing_10: 4,
  testing_30: 3,
  testing_20_2: 2,
  testing_20: 1,
  dead: 0,
};

export function normalizeDistributionStage(raw?: string | null): VideoDistributionStage {
  switch (raw) {
    case 'testing_20':
    case 'testing_20_2':
    case 'testing_30':
    case 'testing_10':
    case 'explore_page':
    case 'dead':
      return raw;
    case 'followers_plus_20':
      return 'testing_20_2';
    case 'suggested_plus_30':
      return 'testing_30';
    case 'followers_plus_10_suggested':
      return 'testing_10';
    case 'stopped':
      return 'dead';
    case 'initial_20_suggested':
    default:
      return 'testing_20';
  }
}

/**
 * Formula ponderada oficial de ViroKlipz:
 * Score = (Likes * 2) + (Saves * 3) + (Shares * 4) + (Replays * 1.5)
 */
export function computeVideoEngagementScore(metrics: VideoEngagementMetrics): number {
  const likes = Math.max(0, Number(metrics.likes ?? 0));
  const saves = Math.max(0, Number(metrics.saves ?? 0));
  const shares = Math.max(0, Number(metrics.shares ?? 0));
  const replays = Math.max(0, Number(metrics.replays ?? 0));
  const raw = likes * 2 + saves * 3 + shares * 4 + replays * 1.5;
  return Math.round(raw * 10) / 10;
}

export function evaluateDistributionFunnel(params: {
  views: number;
  likes: number;
  saves: number;
  shares: number;
  replays: number;
  currentStage?: string | null;
  createdAt?: string;
  manuallyStopped?: boolean;
  nowMs?: number;
}): { engagementScore: number; distributionStage: VideoDistributionStage } {
  const engagementScore = computeVideoEngagementScore({
    likes: params.likes,
    saves: params.saves,
    shares: params.shares,
    replays: params.replays,
  });

  if (params.manuallyStopped) {
    return { engagementScore, distributionStage: 'dead' };
  }

  let stage = normalizeDistributionStage(params.currentStage);
  const views = Math.max(0, Number(params.views ?? 0));
  const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
  const createdMs = params.createdAt ? Date.parse(params.createdAt) : NaN;
  const ageHours = Number.isFinite(createdMs) ? Math.max(0, (nowMs - createdMs) / 3_600_000) : 0;

  // Recuperación automática si un clip detenido por algoritmo recibe nuevas interacciones reales
  if (stage === 'dead' && engagementScore > 0) {
    stage = 'testing_20';
  }

  // Caída a "dead" cuando tiene muchas visualizaciones pero 0 interacciones tras ciertas horas
  if (
    engagementScore === 0 &&
    ((views >= DISTRIBUTION_THRESHOLDS.DEAD_MIN_VIEWS_WITH_AGE &&
      ageHours >= DISTRIBUTION_THRESHOLDS.DEAD_MIN_AGE_HOURS) ||
      views >= DISTRIBUTION_THRESHOLDS.DEAD_HARD_VIEWS_ZERO_SCORE)
  ) {
    return { engagementScore, distributionStage: 'dead' };
  }

  // Avance progresivo por el embudo: 20% -> 20% (fase 2) -> 30% -> 10% -> Explore Page
  if (stage === 'testing_20' && engagementScore > DISTRIBUTION_THRESHOLDS.TESTING_20_2) {
    stage = 'testing_20_2';
  }
  if (stage === 'testing_20_2' && engagementScore > DISTRIBUTION_THRESHOLDS.TESTING_30) {
    stage = 'testing_30';
  }
  if (stage === 'testing_30' && engagementScore > DISTRIBUTION_THRESHOLDS.TESTING_10) {
    stage = 'testing_10';
  }
  if (stage === 'testing_10' && engagementScore > DISTRIBUTION_THRESHOLDS.EXPLORE_PAGE) {
    stage = 'explore_page';
  }

  return { engagementScore, distributionStage: stage };
}

export function getDistributionStageMeta(stage?: string | null): {
  stage: VideoDistributionStage;
  label: string;
  cls: string;
} {
  const normalized = normalizeDistributionStage(stage);
  switch (normalized) {
    case 'dead':
      return { stage: normalized, label: 'Detenido (Dead)', cls: 'bg-slate-100 text-slate-600' };
    case 'explore_page':
      return { stage: normalized, label: 'Explore Page', cls: 'bg-emerald-50 text-emerald-700' };
    case 'testing_10':
      return { stage: normalized, label: 'Embudo 10%', cls: 'bg-cyan-50 text-cyan-700' };
    case 'testing_30':
      return { stage: normalized, label: 'Embudo 30%', cls: 'bg-indigo-50 text-indigo-700' };
    case 'testing_20_2':
      return { stage: normalized, label: 'Prueba 20% · Fase 2', cls: 'bg-amber-50 text-amber-700' };
    case 'testing_20':
    default:
      return { stage: normalized, label: 'Prueba 20%', cls: 'bg-slate-100 text-slate-600' };
  }
}

export function extractMuxPlaybackId(url?: string | null): string | null {
  if (!url) return null;
  const match = url.match(/stream\.mux\.com\/([A-Za-z0-9_-]+)(?:\.m3u8|\/|$)/i);
  return match ? match[1] : null;
}

export function resolveVideoDownloadUrl(video: {
  id: string;
  videoUrl?: string | null;
  muxPlaybackId?: string | null;
}): { url: string; filename: string; isMuxStatic: boolean } {
  const playbackId =
    (typeof video.muxPlaybackId === 'string' && video.muxPlaybackId.trim()) ||
    extractMuxPlaybackId(video.videoUrl);
  const filename = `viroklipz-${video.id.slice(0, 8)}.mp4`;
  if (playbackId) {
    return {
      url: `https://stream.mux.com/${encodeURIComponent(playbackId)}/high.mp4`,
      filename,
      isMuxStatic: true,
    };
  }
  return {
    url: `/api/videos/${encodeURIComponent(video.id)}/download`,
    filename,
    isMuxStatic: false,
  };
}

