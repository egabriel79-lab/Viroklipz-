export interface LiveLevelMilestone {
  level: number;
  minXp: number;
  tierTitle: string;
  accentHex: string;
}

export interface LiveLevelProgress {
  level: number;
  xp: number;
  currentLevelMinXp: number;
  nextLevelMinXp: number | null;
  xpIntoLevel: number;
  xpNeededForNext: number;
  xpRemaining: number;
  progressPercent: number;
  tierTitle: string;
  accentHex: string;
}

export const MAX_LIVE_LEVEL = 50;

export function getMinXpForLiveLevel(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_LIVE_LEVEL, Math.floor(level)));
  if (clamped === 0) return 0;
  return Math.round(14 * clamped * clamped + 6 * clamped);
}

export function getLiveTierInfo(level: number): { tierTitle: string; accentHex: string } {
  if (level >= 50) {
    return { tierTitle: 'Leyenda ViroKlipz', accentHex: '#FFB84D' };
  }
  if (level >= 40) {
    return { tierTitle: 'Maestro del Directo', accentHex: '#FF9F43' };
  }
  if (level >= 30) {
    return { tierTitle: 'Ícono LIVE', accentHex: '#FF2E93' };
  }
  if (level >= 20) {
    return { tierTitle: 'Estrella en Vivo', accentHex: '#A855F7' };
  }
  if (level >= 10) {
    return { tierTitle: 'Streamer Activo', accentHex: '#00D2FF' };
  }
  if (level >= 1) {
    return { tierTitle: 'Creador Inicial', accentHex: '#00F0B5' };
  }
  return { tierTitle: 'Nuevo en LIVE', accentHex: '#A8AAC0' };
}

export function getLiveLevelFromXp(rawXp: number): LiveLevelProgress {
  const xp = Math.max(0, Math.floor(rawXp || 0));
  let level = 0;
  for (let l = MAX_LIVE_LEVEL; l >= 0; l--) {
    if (xp >= getMinXpForLiveLevel(l)) {
      level = l;
      break;
    }
  }

  const currentLevelMinXp = getMinXpForLiveLevel(level);
  const nextLevelMinXp = level < MAX_LIVE_LEVEL ? getMinXpForLiveLevel(level + 1) : null;
  const xpIntoLevel = xp - currentLevelMinXp;
  const xpNeededForNext =
    nextLevelMinXp !== null ? Math.max(1, nextLevelMinXp - currentLevelMinXp) : 1;
  const xpRemaining = nextLevelMinXp !== null ? Math.max(0, nextLevelMinXp - xp) : 0;
  const progressPercent =
    nextLevelMinXp === null
      ? 100
      : Math.max(0, Math.min(100, Math.round((xpIntoLevel / xpNeededForNext) * 100)));

  const { tierTitle, accentHex } = getLiveTierInfo(level);

  return {
    level,
    xp,
    currentLevelMinXp,
    nextLevelMinXp,
    xpIntoLevel,
    xpNeededForNext,
    xpRemaining,
    progressPercent,
    tierTitle,
    accentHex,
  };
}

export function getGiftXpValue(giftName: string, count = 1): number {
  const normalized = giftName.trim().toLowerCase();
  const safeCount = Math.max(1, Math.floor(count || 1));
  let unit = 25;
  if (normalized.includes('corona') || normalized.includes('vip')) {
    unit = 150;
  } else if (normalized.includes('rosa')) {
    unit = 50;
  }
  return unit * safeCount;
}

export function getAllLiveLevelMilestones(): LiveLevelMilestone[] {
  const list: LiveLevelMilestone[] = [];
  for (let level = 0; level <= MAX_LIVE_LEVEL; level++) {
    const { tierTitle, accentHex } = getLiveTierInfo(level);
    list.push({
      level,
      minXp: getMinXpForLiveLevel(level),
      tierTitle,
      accentHex,
    });
  }
  return list;
}
