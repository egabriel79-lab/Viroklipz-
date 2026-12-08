import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  BioStyleConfig,
  CommentItem,
  CommunityMessage,
  DailyRankingEntry,
  DirectChatMetadata,
  DirectMessage,
  LeaderboardRankSummary,
  LiveAudience,
  LiveBattleCandidate,
  LiveBattleInvite,
  LiveBattleState,
  LiveChatMessage,
  LiveResolution,
  LiveRoomSupporter,
  LiveSessionSummary,
  LiveSettings,
  LiveStreamItem,
  LiveStudioIngestCredentials,
  NotificationItem,
  PresenceStatus,
  StudioCountryMetric,
  StudioMetricsResponse,
  StudioVideoMetric,
  SupportTicketCategory,
  SupportTicketItem,
  SupportTicketMessage,
  UserPostCommentItem,
  UserPostItem,
  UserPublic,
  VideoAudience,
  VideoDistributionStage,
  VideoItem,
  WalletSummaryResponse,
  WalletTransaction,
  WithdrawalRequestItem,
} from './src/types.ts';
import { getChatId } from './src/lib/chatId.ts';
import { findCatalogGift } from './src/lib/giftCatalog.ts';
import { getGiftXpValue, getLiveLevelFromXp, getMinXpForLiveLevel } from './src/lib/liveLevels.ts';
import {
  computeVideoEngagementScore,
  evaluateDistributionFunnel,
  normalizeDistributionStage,
} from './src/lib/videoDistribution.ts';
import {
  createRateLimiter,
  createStripeCheckoutSession,
  getLiveIceConfig,
  getVapidConfig,
  isCloudStorageConfigured,
  isEmailConfigured,
  isFfmpegAvailable,
  isStripeConfigured,
  optimizeUploadedVideo,
  resolveLiveIceConfig,
  sendTransactionalEmail,
  sendWebPushNotification,
  uploadToS3IfConfigured,
  verifyStripeWebhookSignature,
  verifyUploadedFileSignature,
} from './server/prodServices.ts';
import { PlatformCertManager } from './server/certManager.ts';
import { ViroSqliteStore } from './server/sqliteStore.ts';

interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  handle: string;
  displayName: string;
  bio: string;
  countryFlag?: string | null;
  bioStyle?: BioStyleConfig | null;
  videoBorderColor?: string | null;
  avatarUrl: string | null;
  followersCount: number;
  followingCount: number;
  likesReceivedCount: number;
  isVerified?: boolean;
  presenceStatus?: PresenceStatus;
  websiteUrl?: string | null;
  coverUrl?: string | null;
  coverUrls?: string[];
  liveSettings?: LiveSettings;
  studioIngest?: LiveStudioIngestCredentials;
  liveXp?: number;
  creatorLevel?: number;
  currentXp?: number;
  nextLevelXp?: number;
  dailyCreatorPoints?: number;
  dailyCreatorPointsDate?: string;
  weeklyDonorPoints?: number;
  weeklyDonorPointsWeek?: string;
  liveTapsCount?: number;
  liveGiftsCount?: number;
  isMinorAccount?: boolean;
  guardianApproval?: {
    firstName: string;
    lastName: string;
    idNumber: string;
    consent: boolean;
    approvedAt: string;
  };
  coinsBalance?: number;
  walletBalanceUsd?: number;
  donationBalanceUsd?: number;
  donationCoinsReceived?: number;
  cryptoDepositAddresses?: Partial<Record<'usdt_trc20' | 'usdt_bep20', string>>;
  emailVerified?: boolean;
  isSuspended?: boolean;
  isAdmin?: boolean;
  guardianVerified?: boolean;
  certSerial?: string;
  certIssuedAt?: string;
  tokenVersion?: number;
  searchHistory?: string[];
  createdAt: string;
}

interface StoredVideo {
  id: string;
  creatorId: string;
  filename: string;
  remoteUrl?: string | null;
  muxPlaybackId?: string | null;
  mimeType: string;
  caption: string;
  audioTitle: string;
  category: string;
  durationSec: number;
  likesCount: number;
  commentsCount: number;
  viewsCount: number;
  replaysCount?: number;
  savesCount?: number;
  sharesCount?: number;
  downloadsCount?: number;
  engagementScore?: number;
  countryViews?: Record<string, number>;
  distributionStage?: VideoDistributionStage;
  manuallyStopped?: boolean;
  audience?: VideoAudience;
  allowDownload: boolean;
  createdAt: string;
}

interface StoredLiveStream {
  id: string;
  creatorId: string;
  title: string;
  playbackUrl?: string | null;
  category: string;
  gameCategory?: string | null;
  isActive: boolean;
  startedAt: string;
  endedAt?: string;
  likesCount?: number;
  peakViewers?: number;
  donorIds?: string[];
  donors?: LiveRoomSupporter[];
  favorites?: LiveRoomSupporter[];
  newFollowersCount?: number;
  chatMessages: LiveChatMessage[];
  audience?: LiveAudience;
  resolution?: LiveResolution;
  welcomeBanner?: string;
  audienceFavorites?: boolean;
  vipDonorAlert?: boolean;
  commentsDisabled?: boolean;
  giftsDisabled?: boolean;
  showAboutMe?: boolean;
  allowHighlights?: boolean;
  campaignTitle?: string;
  campaignTarget?: number;
  battleOpponentId?: string | null;
  battleOpponentHandle?: string | null;
  battleOpponentDisplayName?: string | null;
  battleId?: string | null;
  battleState?: LiveBattleState | null;
}

interface DatabaseSchema {
  users: StoredUser[];
  videos: StoredVideo[];
  follows: Array<{ followerId: string; followingId: string; createdAt: string }>;
  likes: Array<{ userId: string; videoId: string; createdAt: string }>;
  saves: Array<{ userId: string; videoId: string; createdAt: string }>;
  downloads: Array<{ userId: string; videoId: string; downloadedAt: string }>;
  comments: CommentItem[];
  liveStreams: StoredLiveStream[];
  notifications: NotificationItem[];
  communityMessages: CommunityMessage[];
  directMessages: DirectMessage[];
  directChats?: DirectChatMetadata[];
  walletTransactions: WalletTransaction[];
  withdrawals?: WithdrawalRequestItem[];
  battleInvites?: LiveBattleInvite[];
  liveReports?: Array<{
    id: string;
    streamId: string;
    userId: string;
    reason: string;
    status?: 'open' | 'resolved';
    createdAt: string;
  }>;
  supportTickets?: SupportTicketItem[];
  userPosts?: StoredUserPost[];
  dailyRankings?: Record<string, { scores: Record<string, number>; updatedAt: string }>;
  weeklyDonorRankings?: Record<string, { scores: Record<string, number>; updatedAt: string }>;
}

interface StoredUserPostComment {
  id: string;
  userId: string;
  body: string;
  createdAt: string;
}

interface StoredUserPost {
  id: string;
  userId: string;
  body: string;
  likes: string[];
  saves: string[];
  giftsCount: number;
  comments: StoredUserPostComment[];
  createdAt: string;
}

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(process.env.DATA_DIR?.trim() || path.resolve(ROOT_DIR, 'data'));
const DB_PATH = path.resolve(DATA_DIR, 'db.json');
const UPLOADS_DIR = path.resolve(
  process.env.UPLOADS_DIR?.trim() || path.resolve(ROOT_DIR, 'uploads')
);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const COOKIE_NAME = 'viroklipz_session';
const MIN_WITHDRAWAL_USD = 5.0;

const sqliteStore = new ViroSqliteStore(DATA_DIR);
const certManager = new PlatformCertManager(DATA_DIR, sqliteStore);
const vapidConfig = getVapidConfig(sqliteStore);
const SESSION_SECRET = certManager.sessionSecret;
const HAS_EXPLICIT_SESSION_SECRET = certManager.getSummary().persistentSessionSecret;

function emptyDbSchema(): DatabaseSchema {
  return {
    users: [],
    videos: [],
    follows: [],
    likes: [],
    saves: [],
    downloads: [],
    comments: [],
    liveStreams: [],
    notifications: [],
    communityMessages: [],
    directMessages: [],
    directChats: [],
    walletTransactions: [],
    withdrawals: [],
    battleInvites: [],
    liveReports: [],
    supportTickets: [],
    userPosts: [],
    dailyRankings: {},
    weeklyDonorRankings: {},
  };
}

function loadDb(): DatabaseSchema {
  return sqliteStore.loadSnapshot<DatabaseSchema>(DB_PATH, emptyDbSchema);
}

function roundUsd(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

const COIN_PACKAGES: Record<
  string,
  { id: string; coins: number; priceUsd: number; label: string }
> = {
  pack_welcome: {
    id: 'pack_welcome',
    coins: 5,
    priceUsd: 0.08,
    label: 'Oferta primera recarga (5 monedas)',
  },
  pack_100: { id: 'pack_100', coins: 100, priceUsd: 1.0, label: '100 monedas' },
  pack_500: { id: 'pack_500', coins: 500, priceUsd: 5.0, label: '500 monedas' },
  pack_1200: { id: 'pack_1200', coins: 1200, priceUsd: 10.0, label: '1,200 monedas' },
  pack_3500: { id: 'pack_3500', coins: 3500, priceUsd: 25.0, label: '3,500 monedas' },
  pack_7500: { id: 'pack_7500', coins: 7500, priceUsd: 50.0, label: '7,500 monedas' },
};

function getGiftEconomics(giftName: string, giftEmoji: string): { coins: number; usd: number } {
  const catalogMatch = findCatalogGift(giftName);
  if (catalogMatch) {
    return {
      coins: catalogMatch.cost,
      usd: roundUsd(catalogMatch.cost * 0.01),
    };
  }
  const lower = giftName.toLowerCase().trim();
  if (lower.includes('galaxia') || giftEmoji === '🌌') {
    return { coins: 1000, usd: 10.0 };
  }
  if (lower.includes('corona') || giftEmoji === '👑') {
    return { coins: 150, usd: 1.5 };
  }
  if (lower.includes('cohete') || giftEmoji === '🚀') {
    return { coins: 18000, usd: 180.0 };
  }
  if (lower.includes('happy weekend') || lower.includes('fin de semana')) {
    return { coins: 25, usd: 0.25 };
  }
  if (lower.includes('white rose') || lower.includes('rosa blanca') || giftEmoji === '🤍') {
    return { coins: 1, usd: 0.01 };
  }
  if (lower.includes('guiño') || lower.includes('quiéreme') || lower.includes('quiereme')) {
    return { coins: 10, usd: 0.1 };
  }
  if (lower.includes('vibras') || lower.includes('costa') || giftEmoji === '🌴') {
    return { coins: 5, usd: 0.05 };
  }
  if (
    lower.includes('te adoro') ||
    lower === 'rosa' ||
    lower.includes('increíble') ||
    lower.includes('increible') ||
    lower.includes('live fest') ||
    lower.includes('cafecito')
  ) {
    return { coins: 1, usd: 0.01 };
  }
  if (giftEmoji === '🌹') {
    return { coins: 1, usd: 0.01 };
  }
  return { coins: 10, usd: 0.1 };
}

function createBattleState(
  hostId: string,
  opponentId: string,
  durationSeconds = 180,
  status: 'PREPARING' | 'ACTIVE' = 'ACTIVE'
): LiveBattleState {
  const safeDuration = Math.max(60, Math.min(600, Math.round(durationSeconds || 180)));
  const nowMs = Date.now();
  return {
    battleId: crypto.randomUUID(),
    status,
    durationSeconds: safeDuration,
    startTime: status === 'ACTIVE' ? new Date(nowMs).toISOString() : null,
    endTime: status === 'ACTIVE' ? new Date(nowMs + safeDuration * 1000).toISOString() : null,
    winnerCreatorId: null,
    multiplier: 1,
    scores: {
      [hostId]: { totalPoints: 0 },
      [opponentId]: { totalPoints: 0 },
    },
  };
}

function resolveBattleWinnerId(battleState: LiveBattleState): string | null {
  const entries = Object.entries(battleState.scores || {});
  if (entries.length < 2) return null;
  const sorted = [...entries].sort((a, b) => (b[1]?.totalPoints || 0) - (a[1]?.totalPoints || 0));
  if ((sorted[0][1]?.totalPoints || 0) === (sorted[1][1]?.totalPoints || 0)) {
    return null;
  }
  return sorted[0][0];
}

function syncBattleExpiration(stream: StoredLiveStream): boolean {
  if (!stream.battleState || stream.battleState.status !== 'ACTIVE' || !stream.battleState.endTime) {
    return false;
  }
  const endMs = Date.parse(stream.battleState.endTime);
  if (Number.isFinite(endMs) && Date.now() >= endMs) {
    stream.battleState.status = 'ENDED';
    stream.battleState.winnerCreatorId = resolveBattleWinnerId(stream.battleState);
    return true;
  }
  return false;
}

function deriveCardLast4(userId: string, salt: string): string {
  const hash = crypto.createHash('sha256').update(`${salt}:${userId}`).digest();
  const num = ((hash[0] << 8) | hash[1]) % 9000 + 1000;
  return String(num);
}

function deriveCryptoDepositSuffix(userId: string): string {
  return crypto
    .createHash('sha256')
    .update(`vk-crypto:${userId}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function deriveUserCryptoAddress(
  userId: string,
  network: 'usdt_trc20' | 'usdt_bep20'
): string {
  const digest = crypto
    .createHash('sha256')
    .update(`viroklipz:${network}:${userId}`)
    .digest();
  if (network === 'usdt_bep20') {
    return `0x${digest.toString('hex').slice(0, 40)}`;
  }
  let out = 'T';
  for (let i = 0; i < 33; i++) {
    const byteVal = digest[i % digest.length] ^ (i * 17);
    out += BASE58_ALPHABET[byteVal % BASE58_ALPHABET.length];
  }
  return out;
}

function isVexpayConfigured(): boolean {
  return Boolean(
    process.env.VEXPAY_API_KEY?.trim() && process.env.VEXPAY_MERCHANT_ID?.trim()
  );
}

async function resolveOrCreateUserDepositAddress(
  user: StoredUser,
  network: 'usdt_trc20' | 'usdt_bep20'
): Promise<{ address: string; provider: 'vexpay' | 'viroklipz' }> {
  const existing = user.cryptoDepositAddresses?.[network];
  if (existing) {
    return {
      address: existing,
      provider: isVexpayConfigured() ? 'vexpay' : 'viroklipz',
    };
  }

  let assignedAddress: string | null = null;
  let provider: 'vexpay' | 'viroklipz' = 'viroklipz';

  const apiKey = process.env.VEXPAY_API_KEY?.trim();
  const merchantId = process.env.VEXPAY_MERCHANT_ID?.trim();
  const baseUrl = (process.env.VEXPAY_BASE_URL?.trim() || 'https://api.vexpay.io').replace(
    /\/+$/,
    ''
  );

  if (apiKey && merchantId) {
    try {
      const resp = await fetch(`${baseUrl}/v1/deposits/address`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          merchantId,
          userId: user.id,
          currency: 'USDT',
          network: network === 'usdt_bep20' ? 'BEP20' : 'TRC20',
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as { address?: string; data?: { address?: string } };
        const candidate = json.address || json.data?.address;
        if (typeof candidate === 'string' && candidate.trim().length >= 20) {
          assignedAddress = candidate.trim();
          provider = 'vexpay';
        }
      }
    } catch {
      // Fallback safely to deterministic per-user address when external VEXPay is unreachable
    }
  }

  if (!assignedAddress) {
    assignedAddress = deriveUserCryptoAddress(user.id, network);
  }

  if (!user.cryptoDepositAddresses) {
    user.cryptoDepositAddresses = {};
  }
  user.cryptoDepositAddresses[network] = assignedAddress;
  saveDb();

  return { address: assignedAddress, provider };
}

function buildWalletSummary(u: StoredUser): WalletSummaryResponse {
  const transactions = db.walletTransactions
    .filter((t) => t.userId === u.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 60);
  const withdrawals = (db.withdrawals || [])
    .filter((w) => w.userId === u.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30);
  const trc20Address =
    u.cryptoDepositAddresses?.usdt_trc20 || deriveUserCryptoAddress(u.id, 'usdt_trc20');
  const bep20Address =
    u.cryptoDepositAddresses?.usdt_bep20 || deriveUserCryptoAddress(u.id, 'usdt_bep20');
  return {
    coinsBalance: Number(u.coinsBalance ?? 0),
    walletBalanceUsd: roundUsd(u.walletBalanceUsd ?? 0),
    donationBalanceUsd: roundUsd(u.donationBalanceUsd ?? 0),
    donationCoinsReceived: Number(u.donationCoinsReceived ?? 0),
    cardLast4: deriveCardLast4(u.id, 'pay'),
    donationCardLast4: deriveCardLast4(u.id, 'creator'),
    cryptoWalletAddress: trc20Address,
    cryptoDepositAddresses: {
      usdt_trc20: trc20Address,
      usdt_bep20: bep20Address,
    },
    depositProvider: isVexpayConfigured() ? 'vexpay' : 'viroklipz',
    defaultCryptoAsset: 'usdt_trc20',
    paymentMode: 'crypto',
    minWithdrawalUsd: MIN_WITHDRAWAL_USD,
    withdrawals,
    transactions,
  };
}

const OFFICIAL_HANDLE = 'viroklipz';
const OFFICIAL_MIN_FOLLOWERS = 5000;
const OFFICIAL_MIN_LIKES = 4800;
const OFFICIAL_MIN_LIVE_XP = getMinXpForLiveLevel(50);

function isOfficialAccount(u: { handle: string }): boolean {
  return u.handle.trim().toLowerCase() === OFFICIAL_HANDLE;
}

function getUserCoverUrls(u: StoredUser): string[] {
  if (Array.isArray(u.coverUrls) && u.coverUrls.length > 0) {
    return u.coverUrls.filter((x) => typeof x === 'string' && x.trim().length > 0).slice(0, 3);
  }
  if (typeof u.coverUrl === 'string' && u.coverUrl.trim().length > 0) {
    return [u.coverUrl];
  }
  return [];
}

const db: DatabaseSchema = loadDb();

function saveDb() {
  sqliteStore.saveSnapshot(db);
}

function applyOfficialAccountDefaults(u: StoredUser): boolean {
  if (!isOfficialAccount(u)) return false;
  const realFollowers = db.follows.filter((f) => f.followingId === u.id).length;
  const realLikes = db.videos
    .filter((v) => v.creatorId === u.id)
    .reduce((acc, v) => acc + (v.likesCount || 0), 0);

  // Each real follow or real like replaces 1 seeded/fake count until real > baseline
  const targetFollowers = Math.max(OFFICIAL_MIN_FOLLOWERS, realFollowers);
  const targetLikes = Math.max(OFFICIAL_MIN_LIKES, realLikes);

  let changed = false;
  if (!u.isVerified) {
    u.isVerified = true;
    changed = true;
  }
  if (u.followersCount !== targetFollowers) {
    u.followersCount = targetFollowers;
    changed = true;
  }
  if (u.likesReceivedCount !== targetLikes) {
    u.likesReceivedCount = targetLikes;
    changed = true;
  }
  if ((u.liveXp || 0) < OFFICIAL_MIN_LIVE_XP) {
    u.liveXp = OFFICIAL_MIN_LIVE_XP;
    changed = true;
  }
  return changed;
}

function ensureUserCredentialFields(u: StoredUser): boolean {
  let changed = false;
  if (!u.certSerial) {
    u.certSerial = crypto.randomBytes(16).toString('hex').toUpperCase();
    changed = true;
  }
  if (!u.certIssuedAt) {
    u.certIssuedAt = u.createdAt || new Date().toISOString();
    changed = true;
  }
  if (typeof u.tokenVersion !== 'number' || u.tokenVersion < 1) {
    u.tokenVersion = 1;
    changed = true;
  }
  if (typeof u.creatorLevel !== 'number' || u.creatorLevel < 1) {
    u.creatorLevel = 1;
    changed = true;
  }
  if (typeof u.currentXp !== 'number' || u.currentXp < 0) {
    u.currentXp = 0;
    changed = true;
  }
  if (typeof u.nextLevelXp !== 'number' || u.nextLevelXp < 100) {
    u.nextLevelXp = 100;
    changed = true;
  }
  const todayKey = getTodayRankingKey();
  if (u.dailyCreatorPointsDate !== todayKey) {
    u.dailyCreatorPoints = 0;
    u.dailyCreatorPointsDate = todayKey;
    changed = true;
  } else if (typeof u.dailyCreatorPoints !== 'number' || u.dailyCreatorPoints < 0) {
    u.dailyCreatorPoints = 0;
    changed = true;
  }
  const weekKey = getCurrentWeekRankingKey();
  if (u.weeklyDonorPointsWeek !== weekKey) {
    u.weeklyDonorPoints = 0;
    u.weeklyDonorPointsWeek = weekKey;
    changed = true;
  } else if (typeof u.weeklyDonorPoints !== 'number' || u.weeklyDonorPoints < 0) {
    u.weeklyDonorPoints = 0;
    changed = true;
  }
  return changed;
}

function getTodayRankingKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  );
  return next.toISOString();
}

function getCurrentWeekRankingKey(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function addCreatorXp(uid: string, xp: number): {
  creatorLevel: number;
  currentXp: number;
  nextLevelXp: number;
} | null {
  const user = db.users.find((u) => u.id === uid);
  if (!user) return null;
  const gain = Math.max(0, Math.round(xp || 0));
  let creatorLevel = Math.max(1, Number(user.creatorLevel ?? 1));
  let currentXp = Math.max(0, Number(user.currentXp ?? 0)) + gain;
  let nextLevelXp = Math.max(100, Number(user.nextLevelXp ?? 100));

  while (currentXp >= nextLevelXp) {
    currentXp -= nextLevelXp;
    creatorLevel += 1;
    nextLevelXp = Math.round(nextLevelXp * 1.5);
  }

  user.creatorLevel = creatorLevel;
  user.currentXp = currentXp;
  user.nextLevelXp = nextLevelXp;
  user.liveXp = Math.max(0, Number(user.liveXp ?? 0)) + gain;
  return { creatorLevel, currentXp, nextLevelXp };
}

function addDailyRankingPoints(uid: string, points: number, dateKey = getTodayRankingKey()): void {
  if (!db.dailyRankings || typeof db.dailyRankings !== 'object') {
    db.dailyRankings = {};
  }
  const existing = db.dailyRankings[dateKey] ?? {
    scores: {},
    updatedAt: new Date().toISOString(),
  };
  const safePoints = Math.max(0, Math.round(points || 0));
  const nextPoints = Math.max(0, Number(existing.scores[uid] ?? 0)) + safePoints;
  existing.scores[uid] = nextPoints;
  existing.updatedAt = new Date().toISOString();
  db.dailyRankings[dateKey] = existing;

  const user = db.users.find((u) => u.id === uid);
  if (user) {
    user.dailyCreatorPoints = nextPoints;
    user.dailyCreatorPointsDate = dateKey;
  }
}

function addWeeklyDonorPoints(
  uid: string,
  points: number,
  weekKey = getCurrentWeekRankingKey()
): void {
  if (!db.weeklyDonorRankings || typeof db.weeklyDonorRankings !== 'object') {
    db.weeklyDonorRankings = {};
  }
  const existing = db.weeklyDonorRankings[weekKey] ?? {
    scores: {},
    updatedAt: new Date().toISOString(),
  };
  const safePoints = Math.max(0, Math.round(points || 0));
  if (safePoints <= 0) return;
  const nextPoints = Math.max(0, Number(existing.scores[uid] ?? 0)) + safePoints;
  existing.scores[uid] = nextPoints;
  existing.updatedAt = new Date().toISOString();
  db.weeklyDonorRankings[weekKey] = existing;

  const user = db.users.find((u) => u.id === uid);
  if (user) {
    user.weeklyDonorPoints = nextPoints;
    user.weeklyDonorPointsWeek = weekKey;
  }
}

function getDailyRankingList(dateKey = getTodayRankingKey()): DailyRankingEntry[] {
  const bucket = db.dailyRankings?.[dateKey];
  const scoreMap = new Map<string, number>();
  if (bucket && bucket.scores) {
    for (const [uid, pts] of Object.entries(bucket.scores)) {
      scoreMap.set(uid, Math.max(0, Number(pts || 0)));
    }
  }
  for (const u of db.users) {
    if (
      !u.isSuspended &&
      u.dailyCreatorPointsDate === dateKey &&
      typeof u.dailyCreatorPoints === 'number' &&
      u.dailyCreatorPoints > 0
    ) {
      const prev = scoreMap.get(u.id) ?? 0;
      if (u.dailyCreatorPoints > prev) {
        scoreMap.set(u.id, u.dailyCreatorPoints);
      }
    }
  }
  const activeCreators = new Set(
    db.liveStreams.filter((s) => s.isActive).map((s) => s.creatorId)
  );
  const rows = Array.from(scoreMap.entries())
    .map(([userId, rawPts]) => {
      const u = db.users.find((usr) => usr.id === userId && !usr.isSuspended);
      if (!u) return null;
      return {
        userId: u.id,
        handle: u.handle,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        countryFlag: u.countryFlag || null,
        creatorLevel: Math.max(1, Number(u.creatorLevel ?? 1)),
        points: Math.max(0, Number(rawPts || 0)),
        isLiveNow: activeCreators.has(u.id),
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.creatorLevel !== a.creatorLevel) return b.creatorLevel - a.creatorLevel;
      return a.handle.localeCompare(b.handle);
    });

  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));
}

function getWeeklyDonorRankingList(weekKey = getCurrentWeekRankingKey()): DailyRankingEntry[] {
  const bucket = db.weeklyDonorRankings?.[weekKey];
  const scoreMap = new Map<string, number>();
  if (bucket && bucket.scores) {
    for (const [uid, pts] of Object.entries(bucket.scores)) {
      const val = Math.max(0, Number(pts || 0));
      if (val > 0) scoreMap.set(uid, val);
    }
  }
  for (const u of db.users) {
    if (
      !u.isSuspended &&
      u.weeklyDonorPointsWeek === weekKey &&
      typeof u.weeklyDonorPoints === 'number' &&
      u.weeklyDonorPoints > 0
    ) {
      const prev = scoreMap.get(u.id) ?? 0;
      if (u.weeklyDonorPoints > prev) {
        scoreMap.set(u.id, u.weeklyDonorPoints);
      }
    }
  }
  const activeCreators = new Set(
    db.liveStreams.filter((s) => s.isActive).map((s) => s.creatorId)
  );
  const rows = Array.from(scoreMap.entries())
    .map(([userId, rawPts]) => {
      const u = db.users.find((usr) => usr.id === userId && !usr.isSuspended);
      if (!u) return null;
      return {
        userId: u.id,
        handle: u.handle,
        displayName: u.displayName,
        avatarUrl: u.avatarUrl,
        countryFlag: u.countryFlag || null,
        creatorLevel: Math.max(1, Number(u.creatorLevel ?? 1)),
        points: Math.max(0, Number(rawPts || 0)),
        isLiveNow: activeCreators.has(u.id),
      };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.creatorLevel !== a.creatorLevel) return b.creatorLevel - a.creatorLevel;
      return a.handle.localeCompare(b.handle);
    });

  return rows.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));
}

function buildLeaderboardRankSummary(
  list: DailyRankingEntry[],
  uid: string
): LeaderboardRankSummary {
  const firstEntry = list[0];
  if (!uid) {
    const lastEntry = list[list.length - 1];
    return {
      rank: null,
      points: 0,
      totalRanked: list.length,
      pointsToNextRank: lastEntry ? Math.max(1, lastEntry.points) : 1,
      nextRankTarget: lastEntry ? lastEntry.points : null,
      pointsToFirstRank: firstEntry ? Math.max(1, firstEntry.points + 1) : 1,
    };
  }
  const idx = list.findIndex((item) => item.userId === uid);
  if (idx < 0) {
    const lastEntry = list[list.length - 1];
    return {
      rank: null,
      points: 0,
      totalRanked: list.length,
      pointsToNextRank: lastEntry ? Math.max(1, lastEntry.points) : 1,
      nextRankTarget: lastEntry ? lastEntry.points : null,
      pointsToFirstRank: firstEntry ? Math.max(1, firstEntry.points + 1) : 1,
    };
  }
  const me = list[idx];
  if (idx === 0) {
    return {
      rank: 1,
      points: me.points,
      totalRanked: list.length,
      pointsToNextRank: 0,
      nextRankTarget: me.points,
      pointsToFirstRank: 0,
    };
  }
  const above = list[idx - 1];
  const diff = above.points > me.points ? above.points - me.points : 1;
  const diffFirst = firstEntry.points > me.points ? firstEntry.points - me.points : 1;
  return {
    rank: me.rank,
    points: me.points,
    totalRanked: list.length,
    pointsToNextRank: diff,
    nextRankTarget: above.points,
    pointsToFirstRank: diffFirst,
  };
}

function getCreatorDailyRank(
  uid: string,
  dateKey = getTodayRankingKey()
): LeaderboardRankSummary {
  const list = getDailyRankingList(dateKey);
  return buildLeaderboardRankSummary(list, uid);
}

if (
  db.users.some((u) => {
    const a = applyOfficialAccountDefaults(u);
    const b = ensureUserCredentialFields(u);
    return a || b;
  })
) {
  saveDb();
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hashHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function signToken(userId: string, tokenVersion = 1): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      ver: tokenVersion,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 30,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { userId: string; tokenVersion: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      ver?: number;
      exp?: number;
    };
    if (!decoded.sub || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    const ver = typeof decoded.ver === 'number' && decoded.ver >= 1 ? decoded.ver : 1;
    return { userId: decoded.sub, tokenVersion: ver };
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      result[k] = decodeURIComponent(v);
    }
  }
  return result;
}

function toPublicUser(u: StoredUser, includeEmail = false): UserPublic {
  const official = isOfficialAccount(u);
  const followersCount = official
    ? Math.max(
        OFFICIAL_MIN_FOLLOWERS,
        db.follows.filter((f) => f.followingId === u.id).length
      )
    : u.followersCount;
  const likesReceivedCount = official
    ? Math.max(
        OFFICIAL_MIN_LIKES,
        db.videos
          .filter((v) => v.creatorId === u.id)
          .reduce((acc, v) => acc + (v.likesCount || 0), 0)
      )
    : u.likesReceivedCount;
  const coverUrls = getUserCoverUrls(u);
  const liveLevelInfo = getLiveLevelFromXp(u.liveXp || 0);

  return {
    id: u.id,
    ...(includeEmail
      ? {
          email: u.email,
          emailVerified: Boolean(u.emailVerified),
          isMinorAccount: Boolean(u.isMinorAccount),
          guardianVerified: Boolean(u.guardianVerified),
          isSuspended: Boolean(u.isSuspended),
          isAdmin: isUserAdmin(u),
          coinsBalance: Number(u.coinsBalance ?? 0),
          walletBalanceUsd: roundUsd(u.walletBalanceUsd ?? 0),
          donationBalanceUsd: roundUsd(u.donationBalanceUsd ?? 0),
          donationCoinsReceived: Number(u.donationCoinsReceived ?? 0),
          certSerial: u.certSerial,
          certIssuedAt: u.certIssuedAt,
        }
      : {}),
    handle: u.handle,
    displayName: u.displayName,
    bio: u.bio,
    countryFlag: u.countryFlag || null,
    bioStyle: u.bioStyle || null,
    videoBorderColor: u.videoBorderColor || null,
    avatarUrl: u.avatarUrl,
    followersCount,
    followingCount: u.followingCount,
    likesReceivedCount,
    isVerified: Boolean(u.isVerified || official),
    isCommunityFeatured: followersCount > 2000 || official,
    presenceStatus: u.presenceStatus || 'activo',
    websiteUrl: u.websiteUrl || null,
    coverUrl: coverUrls[0] || null,
    coverUrls,
    liveLevel: liveLevelInfo.level,
    liveXp: liveLevelInfo.xp,
    liveNextLevelXp: liveLevelInfo.nextLevelMinXp,
    creatorLevel: Math.max(1, Number(u.creatorLevel ?? 1)),
    currentXp: Math.max(0, Number(u.currentXp ?? 0)),
    nextLevelXp: Math.max(100, Number(u.nextLevelXp ?? 100)),
    dailyCreatorPoints:
      u.dailyCreatorPointsDate === getTodayRankingKey()
        ? Math.max(0, Number(u.dailyCreatorPoints ?? 0))
        : 0,
    weeklyDonorPoints:
      u.weeklyDonorPointsWeek === getCurrentWeekRankingKey()
        ? Math.max(0, Number(u.weeklyDonorPoints ?? 0))
        : 0,
    liveTapsCount: u.liveTapsCount || 0,
    liveGiftsCount: u.liveGiftsCount || 0,
    createdAt: u.createdAt,
  };
}

function getVideoEngagementScore(v: StoredVideo): number {
  return computeVideoEngagementScore({
    likes: v.likesCount || 0,
    saves: v.savesCount || 0,
    shares: (v.sharesCount || 0) + (v.downloadsCount || 0),
    replays: v.replaysCount || 0,
  });
}

function evaluateVideoDistribution(v: StoredVideo, nowMs = Date.now()): VideoDistributionStage {
  const result = evaluateDistributionFunnel({
    views: v.viewsCount || 0,
    likes: v.likesCount || 0,
    saves: v.savesCount || 0,
    shares: (v.sharesCount || 0) + (v.downloadsCount || 0),
    replays: v.replaysCount || 0,
    currentStage: v.distributionStage,
    createdAt: v.createdAt,
    manuallyStopped: Boolean(v.manuallyStopped),
    nowMs,
  });
  v.engagementScore = result.engagementScore;
  v.distributionStage = result.distributionStage;
  return result.distributionStage;
}

function viewerCanSeeVideo(v: StoredVideo, viewerId: string | null): boolean {
  const audience = v.audience || 'everyone';
  if (audience === 'everyone') return true;
  if (!viewerId) return false;
  if (v.creatorId === viewerId) return true;
  const isFollower = db.follows.some(
    (f) => f.followerId === viewerId && f.followingId === v.creatorId
  );
  if (audience === 'followers') return isFollower;
  // fans: followers or engaged fans of creator
  if (isFollower) return true;
  const creatorVideoIds = new Set(
    db.videos.filter((vid) => vid.creatorId === v.creatorId).map((vid) => vid.id)
  );
  return (
    db.likes.some((l) => l.userId === viewerId && creatorVideoIds.has(l.videoId)) ||
    db.comments.some((c) => c.userId === viewerId && creatorVideoIds.has(c.videoId))
  );
}

function enrichVideo(v: StoredVideo, viewerId: string | null): VideoItem | null {
  const creator = db.users.find((u) => u.id === v.creatorId);
  if (!creator) return null;
  const stage = normalizeDistributionStage(v.distributionStage);
  const engagementScore = getVideoEngagementScore(v);
  const videoUrl = v.remoteUrl ? v.remoteUrl : `/uploads/${encodeURIComponent(v.filename)}`;
  const detectedMuxMatch = videoUrl.match(/stream\.mux\.com\/([A-Za-z0-9_-]+)(?:\.m3u8|\/|$)/i);
  const muxPlaybackId = v.muxPlaybackId || (detectedMuxMatch ? detectedMuxMatch[1] : null);
  return {
    id: v.id,
    creatorId: v.creatorId,
    creator: toPublicUser(creator),
    videoUrl,
    muxPlaybackId,
    caption: v.caption,
    audioTitle: v.audioTitle,
    category: v.category,
    durationSec: v.durationSec,
    likesCount: v.likesCount,
    commentsCount: v.commentsCount,
    viewsCount: v.viewsCount,
    replaysCount: v.replaysCount || 0,
    savesCount: v.savesCount || 0,
    sharesCount: v.sharesCount || 0,
    downloadsCount: v.downloadsCount || 0,
    engagementScore,
    distributionStage: stage,
    audience: v.audience || 'everyone',
    allowDownload: v.allowDownload,
    isLiked: viewerId ? db.likes.some((l) => l.userId === viewerId && l.videoId === v.id) : false,
    isSaved: viewerId ? db.saves.some((s) => s.userId === viewerId && s.videoId === v.id) : false,
    isFollowing: viewerId
      ? db.follows.some((f) => f.followerId === viewerId && f.followingId === v.creatorId)
      : false,
    createdAt: v.createdAt,
  };
}

function setSessionCookie(res: Response, req: Request, token: string) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${60 * 60 * 24 * 30}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response, req: Request) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

interface AuthedRequest extends Request {
  userId?: string;
}

function extractUserIdFromReq(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = verifyToken(token);
    if (verified) {
      const user = db.users.find((u) => u.id === verified.userId);
      if (user && (user.tokenVersion ?? 1) === verified.tokenVersion) return user.id;
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[COOKIE_NAME];
  if (cookieToken) {
    // CSRF guard for cookie-authenticated mutations
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const requestedWith = req.headers['x-requested-with'];
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host && requestedWith !== 'ViroKlipz') {
            return null;
          }
        } catch {
          return null;
        }
      } else if (requestedWith !== 'ViroKlipz') {
        return null;
      }
    }
    const verified = verifyToken(cookieToken);
    if (verified) {
      const user = db.users.find((u) => u.id === verified.userId);
      if (user && (user.tokenVersion ?? 1) === verified.tokenVersion) return user.id;
    }
  }
  return null;
}

function isUserAdmin(u: StoredUser): boolean {
  if (u.isAdmin) return true;
  const adminEmails = (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return adminEmails.includes(u.email.toLowerCase());
}

function optionalAuth(req: AuthedRequest, _res: Response, next: NextFunction) {
  const uid = extractUserIdFromReq(req);
  if (uid) {
    const user = db.users.find((u) => u.id === uid);
    req.userId = user && !user.isSuspended ? uid : undefined;
  } else {
    req.userId = undefined;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const uid = extractUserIdFromReq(req);
  if (!uid) {
    res.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
    return;
  }
  const user = db.users.find((u) => u.id === uid);
  if (!user) {
    res.status(401).json({ error: 'Sesión inválida.' });
    return;
  }
  if (user.isSuspended) {
    res.status(403).json({
      error: 'Tu cuenta ha sido suspendida temporalmente por moderación.',
    });
    return;
  }
  req.userId = uid;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user || !isUserAdmin(user)) {
      res.status(403).json({ error: 'Acceso restringido a moderación y administración.' });
      return;
    }
    next();
  });
}

function generateUniqueHandle(sourceText: string): string {
  const rawPart = sourceText.includes('@') && !sourceText.startsWith('@')
    ? sourceText.split('@')[0]
    : sourceText;
  const base = rawPart
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 16) || 'creador';
  let candidate = base;
  let counter = 1;
  while (db.users.some((u) => u.handle.toLowerCase() === candidate.toLowerCase())) {
    candidate = `${base}${counter}`;
    counter++;
  }
  return candidate;
}

function getSortedSupporters(list?: LiveRoomSupporter[]): LiveRoomSupporter[] {
  if (!Array.isArray(list)) return [];
  return [...list]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.giftsCount !== a.giftsCount) return b.giftsCount - a.giftsCount;
      if (b.tapsCount !== a.tapsCount) return b.tapsCount - a.tapsCount;
      return b.updatedAt.localeCompare(a.updatedAt);
    })
    .slice(0, 15);
}

function upsertLiveSupporter(
  stream: StoredLiveStream,
  user: StoredUser,
  opts: {
    taps?: number;
    gifts?: number;
    scoreAdd?: number;
    giftName?: string;
    giftEmoji?: string;
  }
) {
  const now = new Date().toISOString();
  const tapsAdd = opts.taps || 0;
  const giftsAdd = opts.gifts || 0;
  const scoreAdd = opts.scoreAdd ?? tapsAdd + giftsAdd * 25;

  if (!Array.isArray(stream.favorites)) stream.favorites = [];
  const favIdx = stream.favorites.findIndex((f) => f.userId === user.id);
  if (favIdx >= 0) {
    const cur = stream.favorites[favIdx];
    stream.favorites[favIdx] = {
      ...cur,
      handle: user.handle,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      giftsCount: cur.giftsCount + giftsAdd,
      tapsCount: cur.tapsCount + tapsAdd,
      score: cur.score + scoreAdd,
      ...(opts.giftName ? { lastGiftName: opts.giftName } : {}),
      ...(opts.giftEmoji ? { lastGiftEmoji: opts.giftEmoji } : {}),
      updatedAt: now,
    };
  } else {
    stream.favorites.push({
      userId: user.id,
      handle: user.handle,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      giftsCount: giftsAdd,
      tapsCount: tapsAdd,
      score: Math.max(1, scoreAdd),
      ...(opts.giftName ? { lastGiftName: opts.giftName } : {}),
      ...(opts.giftEmoji ? { lastGiftEmoji: opts.giftEmoji } : {}),
      updatedAt: now,
    });
  }
  stream.favorites = getSortedSupporters(stream.favorites);

  if (giftsAdd > 0) {
    if (!Array.isArray(stream.donors)) stream.donors = [];
    const donorIdx = stream.donors.findIndex((d) => d.userId === user.id);
    if (donorIdx >= 0) {
      const cur = stream.donors[donorIdx];
      stream.donors[donorIdx] = {
        ...cur,
        handle: user.handle,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        giftsCount: cur.giftsCount + giftsAdd,
        tapsCount: cur.tapsCount + tapsAdd,
        score: cur.score + scoreAdd,
        ...(opts.giftName ? { lastGiftName: opts.giftName } : {}),
        ...(opts.giftEmoji ? { lastGiftEmoji: opts.giftEmoji } : {}),
        updatedAt: now,
      };
    } else {
      stream.donors.push({
        userId: user.id,
        handle: user.handle,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        giftsCount: giftsAdd,
        tapsCount: tapsAdd,
        score: Math.max(1, scoreAdd),
        ...(opts.giftName ? { lastGiftName: opts.giftName } : {}),
        ...(opts.giftEmoji ? { lastGiftEmoji: opts.giftEmoji } : {}),
        updatedAt: now,
      });
    }
    stream.donors = getSortedSupporters(stream.donors);
  }
}

const ALLOWED_VIDEO_EXTS = new Map<string, string>([
  ['video/mp4', '.mp4'],
  ['video/webm', '.webm'],
  ['video/quicktime', '.mov'],
  ['video/x-matroska', '.mkv'],
]);

const ALLOWED_IMAGE_EXTS = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const videoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_VIDEO_EXTS.get(file.mimetype) || '.webm';
      cb(null, `clip_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Formato de video no compatible.'));
    }
  },
});

const avatarUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const ext = ALLOWED_IMAGE_EXTS.get(file.mimetype) || '.jpg';
      cb(null, `avatar_${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_EXTS.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Imagen no compatible (usa JPG, PNG o WebP).'));
    }
  },
});

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  const configuredAdminOrigins = (process.env.ADMIN_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use((req, res, next) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
    const isAdminCorsPath =
      req.path.startsWith('/api/admin') ||
      req.path === '/api/auth/login' ||
      req.path === '/api/auth/me' ||
      req.path === '/api/health' ||
      req.path === '/api/security/certificates';

    if (originHeader && isAdminCorsPath) {
      const originAllowed =
        configuredAdminOrigins.length > 0
          ? configuredAdminOrigins.includes(originHeader)
          : true;
      if (originAllowed) {
        res.setHeader('Access-Control-Allow-Origin', originHeader);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With'
        );
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      }
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader(
      'Permissions-Policy',
      'camera=(self), microphone=(self), geolocation=(), clipboard-write=(self)'
    );
    res.setHeader(
      'Content-Security-Policy',
      "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com; object-src 'none'; base-uri 'self'"
    );
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader(
        'Strict-Transport-Security',
        'max-age=31536000; includeSubDomains; preload'
      );
    }
    next();
  });

  // Stripe Webhook (raw body required for HMAC signature verification)
  app.post(
    '/api/wallet/webhook/stripe',
    express.raw({ type: 'application/json' }),
    (req, res) => {
      const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
      const sigHeader = req.headers['stripe-signature'] as string | undefined;
      if (!verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret)) {
        res.status(400).json({ error: 'Firma de webhook inválida.' });
        return;
      }
      try {
        const event = JSON.parse(rawBody.toString('utf8')) as {
          type?: string;
          data?: {
            object?: {
              id?: string;
              payment_status?: string;
              metadata?: Record<string, string>;
            };
          };
        };
        if (event.type === 'checkout.session.completed') {
          const session = event.data?.object;
          const userId = session?.metadata?.userId;
          const packageId = session?.metadata?.packageId;
          const pkg = packageId ? COIN_PACKAGES[packageId] : null;
          if (userId && pkg && session?.payment_status === 'paid') {
            const alreadyCredited = db.walletTransactions.some(
              (t) => t.userId === userId && t.description.includes(session.id || '')
            );
            const user = db.users.find((u) => u.id === userId);
            if (user && !alreadyCredited) {
              user.coinsBalance = Number(user.coinsBalance ?? 0) + pkg.coins;
              user.walletBalanceUsd = roundUsd(Number(user.walletBalanceUsd ?? 0) + pkg.priceUsd);
              db.walletTransactions.unshift({
                id: crypto.randomUUID(),
                userId: user.id,
                kind: 'coin_purchase',
                title: `Recarga Stripe: ${pkg.label}`,
                description: `Pago confirmado (${session.id})`,
                coinsDelta: pkg.coins,
                amountUsd: pkg.priceUsd,
                createdAt: new Date().toISOString(),
              });
              saveDb();
              const wallet = buildWalletSummary(user);
              const raw = JSON.stringify({ type: 'wallet:updated', userId: user.id, wallet });
              for (const c of clients) {
                if (c.userId === user.id && c.ws.readyState === WebSocket.OPEN) c.ws.send(raw);
              }
            }
          }
        }
        res.json({ received: true });
      } catch {
        res.status(400).json({ error: 'Payload de Stripe inválido.' });
      }
    }
  );

  // VEXPay Crypto Deposit Webhook (HMAC-SHA256 verified)
  app.post(
    '/api/wallet/webhook/vexpay',
    express.raw({ type: 'application/json' }),
    (req, res) => {
      const secret = process.env.VEXPAY_WEBHOOK_SECRET?.trim();
      if (!secret) {
        res.status(503).json({ error: 'Webhook VEXPay no configurado.' });
        return;
      }
      const rawBody = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(JSON.stringify(req.body || {}));
      const providedSig = String(req.headers['x-vexpay-signature'] || '').trim();
      const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex');
      const sigMatches =
        providedSig.length === expectedSig.length &&
        crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expectedSig));
      if (!sigMatches) {
        res.status(400).json({ error: 'Firma VEXPay inválida.' });
        return;
      }

      try {
        const payload = JSON.parse(rawBody.toString('utf8')) as {
          event?: string;
          status?: string;
          userId?: string;
          txHash?: string;
          amountUsdt?: number;
          network?: string;
          depositAddress?: string;
        };
        const isConfirmed =
          payload.status === 'confirmed' ||
          payload.status === 'completed' ||
          payload.event === 'deposit.confirmed';
        const amountUsdt = roundUsd(Number(payload.amountUsdt));
        const txHash = typeof payload.txHash === 'string' ? payload.txHash.trim() : '';

        if (isConfirmed && amountUsdt > 0 && txHash) {
          const user =
            db.users.find((u) => u.id === payload.userId) ||
            db.users.find(
              (u) =>
                payload.depositAddress &&
                (u.cryptoDepositAddresses?.usdt_trc20 === payload.depositAddress ||
                  u.cryptoDepositAddresses?.usdt_bep20 === payload.depositAddress)
            );
          if (user) {
            const netLabel =
              payload.network?.toUpperCase().includes('BEP')
                ? 'USDT (BEP-20)'
                : 'USDT (TRC-20)';
            creditCryptoDeposit(user, {
              amountUsdt,
              txHash,
              networkLabel: netLabel,
            });
          }
        }
        res.json({ received: true });
      } catch {
        res.status(400).json({ error: 'Payload VEXPay inválido.' });
      }
    }
  );

  app.post(
    '/api/live/mux-webhook',
    express.raw({ type: 'application/json', limit: '512kb' }),
    (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body
          : Buffer.from(JSON.stringify(req.body || {}));
        const muxSecret = process.env.MUX_WEBHOOK_SECRET?.trim() || '';
        if (muxSecret) {
          const sigHeader = req.get('mux-signature') || '';
          const parts = Object.fromEntries(
            sigHeader.split(',').map((kv) => {
              const [k, ...rest] = kv.trim().split('=');
              return [k, rest.join('=')];
            })
          );
          const timestamp = parts['t'] || '';
          const signature = parts['v1'] || '';
          if (!timestamp || !signature) {
            res.status(400).json({ error: 'Firma Mux faltante.' });
            return;
          }
          const expected = crypto
            .createHmac('sha256', muxSecret)
            .update(`${timestamp}.${rawBody.toString('utf8')}`)
            .digest('hex');
          const sigBuf = Buffer.from(signature, 'utf8');
          const expBuf = Buffer.from(expected, 'utf8');
          if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
            res.status(400).json({ error: 'Firma Mux inválida.' });
            return;
          }
        }

        const payload = JSON.parse(rawBody.toString('utf8')) as {
          type?: string;
          data?: {
            id?: string;
            stream_key?: string;
            playback_ids?: Array<{ id?: string; policy?: string }>;
          };
        };

        const eventType = payload.type || '';
        const muxId = payload.data?.id || '';
        const streamKey = payload.data?.stream_key || '';
        const playbackId = payload.data?.playback_ids?.[0]?.id || '';

        const creator = db.users.find(
          (u) =>
            u.studioIngest &&
            ((muxId && u.studioIngest.muxLiveStreamId === muxId) ||
              (streamKey && u.studioIngest.streamKey === streamKey))
        );

        if (creator && creator.studioIngest) {
          const resolvedPlaybackId = playbackId || creator.studioIngest.playbackId || '';
          const resolvedPlaybackUrl = resolvedPlaybackId
            ? `https://stream.mux.com/${resolvedPlaybackId}.m3u8`
            : creator.studioIngest.playbackUrl || null;
          const nowIso = new Date().toISOString();

          if (
            eventType === 'video.live_stream.active' ||
            eventType === 'video.live_stream.connected'
          ) {
            let activeStream = db.liveStreams.find(
              (s) => s.creatorId === creator.id && s.isActive
            );
            if (!activeStream && creator.followersCount >= MIN_LIVE_FOLLOWERS) {
              const savedDefaults = sanitizeLiveSettings(
                creator.liveSettings,
                DEFAULT_LIVE_SETTINGS
              );
              activeStream = {
                id: crypto.randomUUID(),
                creatorId: creator.id,
                title: '',
                playbackUrl: resolvedPlaybackUrl,
                category: 'LIVE Studio',
                isActive: true,
                startedAt: nowIso,
                peakViewers: 0,
                donorIds: [],
                newFollowersCount: 0,
                chatMessages: [],
                ...savedDefaults,
              };
              db.liveStreams.unshift(activeStream);
              const item = formatLiveStreamItem(activeStream, creator);
              item.viewerCount = 0;
              broadcastAll({ type: 'live:started', stream: item });
            } else if (activeStream && resolvedPlaybackUrl) {
              activeStream.playbackUrl = resolvedPlaybackUrl;
            }

            creator.studioIngest = {
              ...creator.studioIngest,
              ...(resolvedPlaybackId ? { playbackId: resolvedPlaybackId } : {}),
              playbackUrl: resolvedPlaybackUrl,
              status: 'active',
              activeStreamId: activeStream?.id ?? creator.studioIngest.activeStreamId ?? null,
              updatedAt: nowIso,
            };
            saveDb();
            pushToUser(creator.id, {
              type: 'studio:status',
              status: 'active',
              streamId: activeStream?.id ?? null,
              playbackUrl: resolvedPlaybackUrl,
            });
          } else if (
            eventType === 'video.live_stream.idle' ||
            eventType === 'video.live_stream.disconnected'
          ) {
            creator.studioIngest = {
              ...creator.studioIngest,
              status: 'waiting',
              updatedAt: nowIso,
            };
            saveDb();
            pushToUser(creator.id, {
              type: 'studio:status',
              status: 'waiting',
              streamId: creator.studioIngest.activeStreamId ?? null,
              playbackUrl: resolvedPlaybackUrl,
            });
          }
        }

        res.json({ received: true });
      } catch {
        res.status(400).json({ error: 'Payload Mux inválido.' });
      }
    }
  );

  app.use(express.json({ limit: '2mb' }));

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: 25,
    message: 'Demasiados intentos de acceso. Espera unos minutos e inténtalo de nuevo.',
  });
  const uploadLimiter = createRateLimiter({
    windowMs: 60 * 60_000,
    max: 20,
    keyFn: (req) => (req as AuthedRequest).userId || req.ip || 'anon',
    message: 'Alcanzaste el límite de subidas por hora. Inténtalo más tarde.',
  });
  const messageLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 35,
    keyFn: (req) => (req as AuthedRequest).userId || req.ip || 'anon',
    message: 'Estás enviando mensajes muy rápido. Espera unos segundos.',
  });

  // Serve uploaded videos & avatars safely with Range & cache headers
  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      fallthrough: false,
      maxAge: '365d',
      acceptRanges: true,
      setHeaders: (res) => {
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      },
    })
  );

  // WebSocket setup (noServer so Vite HMR upgrades on other paths are never aborted)
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = request.url ? new URL(request.url, 'http://localhost').pathname : '';
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  interface WsClientMeta {
    clientId: string;
    ws: WebSocket;
    userId: string | null;
    streamId: string | null;
    isBroadcaster: boolean;
    isAlive: boolean;
    lastChatAt?: number;
    lastGiftAt?: number;
  }

  const clients = new Set<WsClientMeta>();

  const wsHeartbeat = setInterval(() => {
    for (const c of clients) {
      if (!c.isAlive) {
        c.ws.terminate();
        continue;
      }
      c.isAlive = false;
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.ping();
      }
    }
  }, 30000);

  wss.on('close', () => {
    clearInterval(wsHeartbeat);
  });

  const streamUniqueViewerKeys = new Map<string, Set<string>>();

  interface LiveInteractiveRoomState {
    filterId: string;
    enhanceEnabled: boolean;
    backdropId: string;
    sticker: string | null;
    musicTrackId: string;
    musicVolume: number;
    voiceEffect: string;
    isPaused: boolean;
    activePoll: {
      id: string;
      question: string;
      options: [string, string];
      votes: [number, number];
      voters: Set<string>;
    } | null;
    activeChest: {
      id: string;
      coins: number;
      expiresAt: number;
      claimedBy: Set<string>;
    } | null;
    activeGiftGoal: { label: string; target: number } | null;
    activeDrawing: { hint: string; dataUrl: string } | null;
  }

  const roomInteractiveStates = new Map<string, LiveInteractiveRoomState>();

  function getOrCreateInteractiveState(streamId: string): LiveInteractiveRoomState {
    let st = roomInteractiveStates.get(streamId);
    if (!st) {
      st = {
        filterId: 'normal',
        enhanceEnabled: false,
        backdropId: 'none',
        sticker: null,
        musicTrackId: 'none',
        musicVolume: 0.5,
        voiceEffect: 'none',
        isPaused: false,
        activePoll: null,
        activeChest: null,
        activeGiftGoal: null,
        activeDrawing: null,
      };
      roomInteractiveStates.set(streamId, st);
    }
    if (st.activeChest && st.activeChest.expiresAt <= Date.now()) {
      st.activeChest = null;
    }
    return st;
  }

  function serializeInteractiveState(st: LiveInteractiveRoomState) {
    return {
      filterId: st.filterId,
      enhanceEnabled: st.enhanceEnabled,
      backdropId: st.backdropId,
      sticker: st.sticker,
      musicTrackId: st.musicTrackId,
      musicVolume: st.musicVolume,
      voiceEffect: st.voiceEffect,
      isPaused: st.isPaused,
      activePoll: st.activePoll
        ? {
            id: st.activePoll.id,
            question: st.activePoll.question,
            options: st.activePoll.options,
            votes: st.activePoll.votes,
          }
        : null,
      activeChest:
        st.activeChest && st.activeChest.expiresAt > Date.now()
          ? {
              id: st.activeChest.id,
              coins: st.activeChest.coins,
              expiresAt: st.activeChest.expiresAt,
            }
          : null,
      activeGiftGoal: st.activeGiftGoal,
      activeDrawing: st.activeDrawing,
    };
  }

  const streamGuestRequests = new Map<
    string,
    Array<{
      userId: string;
      handle: string;
      displayName: string;
      avatarUrl: string | null;
      requestedAt: string;
    }>
  >();

  function getStreamGuestRequests(streamId: string) {
    return streamGuestRequests.get(streamId) ?? [];
  }

  function getStreamViewerCount(streamId: string): number {
    let count = 0;
    for (const c of clients) {
      if (c.streamId === streamId && !c.isBroadcaster && c.ws.readyState === WebSocket.OPEN) {
        count++;
      }
    }
    return count;
  }

  function findStreamBroadcaster(streamId: string): WsClientMeta | null {
    for (const c of clients) {
      if (c.streamId === streamId && c.isBroadcaster && c.ws.readyState === WebSocket.OPEN) {
        return c;
      }
    }
    return null;
  }

  function findClientInStream(streamId: string, clientId: string): WsClientMeta | null {
    for (const c of clients) {
      if (c.streamId === streamId && c.clientId === clientId && c.ws.readyState === WebSocket.OPEN) {
        return c;
      }
    }
    return null;
  }

  function broadcastToStream(streamId: string, payload: unknown) {
    const raw = JSON.stringify(payload);
    for (const c of clients) {
      if (c.streamId === streamId && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(raw);
      }
    }
  }

  function broadcastAll(payload: unknown) {
    const raw = JSON.stringify(payload);
    for (const c of clients) {
      if (c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(raw);
      }
    }
  }

  function runDistributionCronJob(notifyFeed = true) {
    const nowMs = Date.now();
    let updated = 0;
    for (const video of db.videos) {
      const prevStage = video.distributionStage;
      const prevScore = video.engagementScore;
      const nextStage = evaluateVideoDistribution(video, nowMs);
      if (nextStage !== prevStage || video.engagementScore !== prevScore) {
        updated += 1;
      }
    }
    if (updated > 0) {
      saveDb();
      if (notifyFeed) {
        broadcastAll({ type: 'feed:new' });
      }
    }
  }

  runDistributionCronJob(false);
  const distributionCronTimer = setInterval(() => {
    runDistributionCronJob(true);
  }, 15 * 60 * 1000);

  function pushToUser(userId: string, payload: unknown) {
    const raw = JSON.stringify(payload);
    for (const c of clients) {
      if (c.userId === userId && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(raw);
      }
    }
  }

  function pushNotificationToUser(notif: NotificationItem) {
    db.notifications.unshift(notif);
    saveDb();
    pushToUser(notif.userId, { type: 'notification:new', notification: notif });
    const subs = sqliteStore.getPushSubscriptionsForUser(notif.userId);
    if (subs.length > 0) {
      for (const sub of subs) {
        sendWebPushNotification(sub, {
          title: notif.title,
          body: notif.body,
          url: '/',
          tag: `vk-${notif.type}-${notif.id}`,
        })
          .then((status) => {
            if (status === 'expired') {
              sqliteStore.deletePushSubscriptionByEndpoint(sub.endpoint);
            }
          })
          .catch(() => {});
      }
    }
  }

  function creditCryptoDeposit(
    user: StoredUser,
    opts: { amountUsdt: number; txHash: string; networkLabel: string }
  ): boolean {
    const cleanTx = opts.txHash.trim();
    const amountUsdt = roundUsd(opts.amountUsdt);
    if (!cleanTx || !Number.isFinite(amountUsdt) || amountUsdt <= 0) {
      return false;
    }
    const alreadyCredited = db.walletTransactions.some(
      (t) =>
        t.description.includes(cleanTx) ||
        t.description.includes(`Tx ${cleanTx.slice(0, 18)}`)
    );
    if (alreadyCredited) {
      return false;
    }

    const coinsToCredit = Math.max(1, Math.round(amountUsdt * 100));
    const nowIso = new Date().toISOString();
    user.coinsBalance = Number(user.coinsBalance ?? 0) + coinsToCredit;
    user.walletBalanceUsd = roundUsd(Number(user.walletBalanceUsd ?? 0) + amountUsdt);

    db.walletTransactions.unshift({
      id: crypto.randomUUID(),
      userId: user.id,
      kind: 'coin_purchase',
      title: `Depósito automático (${opts.networkLabel})`,
      description: `${coinsToCredit.toLocaleString('es-ES')} monedas · Tx ${cleanTx}`,
      coinsDelta: coinsToCredit,
      amountUsd: amountUsdt,
      cryptoAsset: opts.networkLabel,
      createdAt: nowIso,
    });
    if (db.walletTransactions.length > 5000) {
      db.walletTransactions = db.walletTransactions.slice(0, 5000);
    }
    saveDb();

    pushNotificationToUser({
      id: crypto.randomUUID(),
      userId: user.id,
      type: 'system',
      title: 'Depósito automático acreditado',
      body: `Se acreditaron +${coinsToCredit.toLocaleString('es-ES')} monedas (${amountUsdt.toFixed(2)} ${opts.networkLabel}) en tu billetera.`,
      isRead: false,
      createdAt: nowIso,
    });

    const wallet = buildWalletSummary(user);
    pushToUser(user.id, { type: 'wallet:updated', userId: user.id, wallet });
    return true;
  }

  wss.on('connection', (ws, request) => {
    let cookieUid: string | null = null;
    const cookies = parseCookies(request.headers.cookie);
    if (cookies[COOKIE_NAME]) {
      const verified = verifyToken(cookies[COOKIE_NAME]);
      if (verified) {
        const u = db.users.find((usr) => usr.id === verified.userId);
        if (u && !u.isSuspended && (u.tokenVersion ?? 1) === verified.tokenVersion) {
          cookieUid = u.id;
        }
      }
    }

    const meta: WsClientMeta = {
      clientId: crypto.randomUUID(),
      ws,
      userId: cookieUid,
      streamId: null,
      isBroadcaster: false,
      isAlive: true,
    };
    clients.add(meta);

    ws.on('pong', () => {
      meta.isAlive = true;
    });

    ws.on('error', () => {
      // Prevent unhandled socket errors from crashing the process
    });

    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ws:welcome', clientId: meta.clientId }));
    }

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString()) as {
          type?: string;
          token?: string;
          streamId?: string;
          body?: string;
          giftName?: string;
          giftEmoji?: string;
          emoji?: string;
          targetCreatorId?: string;
          asBroadcaster?: boolean;
          targetId?: string;
          sdp?: unknown;
          candidate?: unknown;
          dataUrl?: string;
          kind?: string;
          payload?: unknown;
          targetUserId?: string;
          action?: string;
        };

        if (msg.type === 'auth' && typeof msg.token === 'string') {
          const verified = verifyToken(msg.token);
          if (verified) {
            const u = db.users.find((usr) => usr.id === verified.userId);
            if (u && !u.isSuspended && (u.tokenVersion ?? 1) === verified.tokenVersion) {
              meta.userId = u.id;
            }
          }
          return;
        }

        if (msg.type === 'live:join' && typeof msg.streamId === 'string') {
          const prevStream = meta.streamId;
          const wasBroadcaster = meta.isBroadcaster;
          meta.streamId = msg.streamId;
          const stream = db.liveStreams.find((s) => s.id === msg.streamId && s.isActive);
          const isAllowedBroadcaster = Boolean(
            msg.asBroadcaster && stream && meta.userId && stream.creatorId === meta.userId
          );
          meta.isBroadcaster = isAllowedBroadcaster;

          if (prevStream && prevStream !== msg.streamId) {
            if (wasBroadcaster) {
              broadcastToStream(prevStream, {
                type: 'rtc:broadcaster-left',
                streamId: prevStream,
              });
            }
            broadcastToStream(prevStream, {
              type: 'live:viewers',
              streamId: prevStream,
              viewerCount: getStreamViewerCount(prevStream),
            });
          }

          const count = getStreamViewerCount(msg.streamId);
          if (stream && !isAllowedBroadcaster) {
            let viewerKeys = streamUniqueViewerKeys.get(stream.id);
            if (!viewerKeys) {
              viewerKeys = new Set<string>();
              streamUniqueViewerKeys.set(stream.id, viewerKeys);
            }
            viewerKeys.add(meta.userId || meta.clientId);
            const nextPeak = Math.max(stream.peakViewers || 0, viewerKeys.size, count);
            if (nextPeak !== (stream.peakViewers || 0)) {
              stream.peakViewers = nextPeak;
              saveDb();
            }
          }
          const creatorForSync = stream
            ? db.users.find((u) => u.id === stream.creatorId)
            : undefined;
          if (stream && syncBattleExpiration(stream)) {
            saveDb();
          }
          const syncLevelInfo = getLiveLevelFromXp(creatorForSync?.liveXp || 0);
          const syncDailyRank = stream
            ? getCreatorDailyRank(stream.creatorId)
            : { rank: null, points: 0, totalRanked: 0 };
          const roomFx = stream ? serializeInteractiveState(getOrCreateInteractiveState(stream.id)) : null;
          ws.send(
            JSON.stringify({
              type: 'live:sync',
              streamId: msg.streamId,
              viewerCount: count,
              likesCount: stream?.likesCount || 0,
              chatMessages: stream ? stream.chatMessages.slice(-50) : [],
              donors: stream ? getSortedSupporters(stream.donors) : [],
              favorites: stream ? getSortedSupporters(stream.favorites) : [],
              audienceFavorites: Boolean(stream?.audienceFavorites),
              vipDonorAlert: Boolean(stream?.vipDonorAlert),
              title: stream?.title || '',
              liveTitle: stream?.title || '',
              welcomeBanner: stream?.welcomeBanner || '',
              commentsDisabled: Boolean(stream?.commentsDisabled),
              giftsDisabled: Boolean(stream?.giftsDisabled),
              showAboutMe: stream ? stream.showAboutMe !== false : true,
              allowHighlights: Boolean(stream?.allowHighlights),
              campaignTitle: stream?.campaignTitle || '',
              campaignTarget: stream?.campaignTarget || 0,
              battleId: stream?.battleId ?? null,
              battleState: stream?.battleState ?? null,
              interactiveState: roomFx,
              guestRequests: getStreamGuestRequests(msg.streamId),
              creatorLiveXp: syncLevelInfo.xp,
              creatorLiveLevel: syncLevelInfo.level,
              creatorLevel: Math.max(1, Number(creatorForSync?.creatorLevel ?? 1)),
              currentXp: Math.max(0, Number(creatorForSync?.currentXp ?? 0)),
              nextLevelXp: Math.max(100, Number(creatorForSync?.nextLevelXp ?? 100)),
              creatorDailyRank: syncDailyRank.rank,
              creatorDailyPoints: syncDailyRank.points,
              creatorLiveTapsCount: creatorForSync?.liveTapsCount || 0,
              creatorLiveGiftsCount: creatorForSync?.liveGiftsCount || 0,
            })
          );
          if (stream && !isAllowedBroadcaster && meta.userId) {
            const joiningUser = db.users.find((u) => u.id === meta.userId);
            if (joiningUser) {
              broadcastToStream(msg.streamId, {
                type: 'live:member-joined',
                streamId: msg.streamId,
                userId: joiningUser.id,
                handle: joiningUser.handle,
                displayName: joiningUser.displayName,
              });
            }
          }
          broadcastToStream(msg.streamId, {
            type: 'live:viewers',
            streamId: msg.streamId,
            viewerCount: count,
          });

          if (isAllowedBroadcaster) {
            // Notify all connected viewers in this room that broadcaster is ready
            for (const c of clients) {
              if (
                c.streamId === msg.streamId &&
                c.clientId !== meta.clientId &&
                c.ws.readyState === WebSocket.OPEN
              ) {
                c.ws.send(
                  JSON.stringify({
                    type: 'rtc:broadcaster-ready',
                    streamId: msg.streamId,
                    broadcasterId: meta.clientId,
                  })
                );
                ws.send(
                  JSON.stringify({
                    type: 'rtc:viewer-joined',
                    streamId: msg.streamId,
                    viewerId: c.clientId,
                  })
                );
              }
            }
          } else {
            const broadcaster = findStreamBroadcaster(msg.streamId);
            if (broadcaster && broadcaster.clientId !== meta.clientId) {
              ws.send(
                JSON.stringify({
                  type: 'rtc:broadcaster-ready',
                  streamId: msg.streamId,
                  broadcasterId: broadcaster.clientId,
                })
              );
              broadcaster.ws.send(
                JSON.stringify({
                  type: 'rtc:viewer-joined',
                  streamId: msg.streamId,
                  viewerId: meta.clientId,
                })
              );
            }
          }
          return;
        }

        if (msg.type === 'live:leave') {
          const prevStream = meta.streamId;
          const wasBroadcaster = meta.isBroadcaster;
          meta.streamId = null;
          meta.isBroadcaster = false;
          if (prevStream) {
            if (wasBroadcaster) {
              broadcastToStream(prevStream, {
                type: 'rtc:broadcaster-left',
                streamId: prevStream,
              });
            }
            broadcastToStream(prevStream, {
              type: 'live:viewers',
              streamId: prevStream,
              viewerCount: getStreamViewerCount(prevStream),
            });
          }
          return;
        }

        if (
          (msg.type === 'rtc:offer' || msg.type === 'rtc:answer' || msg.type === 'rtc:ice') &&
          typeof msg.streamId === 'string' &&
          typeof msg.targetId === 'string' &&
          meta.streamId === msg.streamId
        ) {
          const target = findClientInStream(msg.streamId, msg.targetId);
          if (target) {
            target.ws.send(
              JSON.stringify({
                type: msg.type,
                streamId: msg.streamId,
                fromId: meta.clientId,
                ...(msg.sdp !== undefined ? { sdp: msg.sdp } : {}),
                ...(msg.candidate !== undefined ? { candidate: msg.candidate } : {}),
              })
            );
          }
          return;
        }

        if (msg.type === 'rtc:request-fallback' && typeof msg.streamId === 'string') {
          const broadcaster = findStreamBroadcaster(msg.streamId);
          if (broadcaster && meta.streamId === msg.streamId) {
            broadcaster.ws.send(
              JSON.stringify({
                type: 'rtc:request-fallback',
                streamId: msg.streamId,
                viewerId: meta.clientId,
              })
            );
          }
          return;
        }

        if (
          msg.type === 'rtc:frame' &&
          typeof msg.streamId === 'string' &&
          typeof msg.dataUrl === 'string' &&
          meta.isBroadcaster &&
          meta.streamId === msg.streamId &&
          msg.dataUrl.startsWith('data:image/') &&
          msg.dataUrl.length < 180_000
        ) {
          const payload = JSON.stringify({
            type: 'rtc:frame',
            streamId: msg.streamId,
            dataUrl: msg.dataUrl,
          });
          for (const c of clients) {
            if (
              c.streamId === msg.streamId &&
              c.clientId !== meta.clientId &&
              c.ws.readyState === WebSocket.OPEN
            ) {
              c.ws.send(payload);
            }
          }
          return;
        }

        if (
          msg.type === 'live:chat' &&
          typeof msg.streamId === 'string' &&
          typeof msg.body === 'string'
        ) {
          if (!meta.userId) return;
          const nowMs = Date.now();
          if (meta.lastChatAt && nowMs - meta.lastChatAt < 450) return;
          meta.lastChatAt = nowMs;
          const user = db.users.find((u) => u.id === meta.userId && !u.isSuspended);
          const stream = db.liveStreams.find((s) => s.id === msg.streamId && s.isActive);
          const trimmed = msg.body.trim().slice(0, 300);
          if (!user || !stream || !trimmed) return;
          if (stream.commentsDisabled && user.id !== stream.creatorId) return;

          const authorLevel = Math.max(
            1,
            Number(user.creatorLevel ?? 1),
            getLiveLevelFromXp(user.liveXp || 0).level
          );
          const isAuthorVip = Boolean(
            stream.donors?.[0]?.userId === user.id ||
              user.isVerified ||
              Number(user.weeklyDonorPoints ?? 0) >= 5000
          );

          const chatMsg: LiveChatMessage = {
            id: crypto.randomUUID(),
            streamId: stream.id,
            userId: user.id,
            handle: user.handle,
            displayName: user.displayName,
            authorAvatarUrl: user.avatarUrl,
            authorLevel,
            isAuthorVip,
            body: trimmed,
            createdAt: new Date().toISOString(),
          };
          stream.chatMessages.push(chatMsg);
          if (stream.chatMessages.length > 200) {
            stream.chatMessages = stream.chatMessages.slice(-200);
          }
          if (user.id !== stream.creatorId) {
            upsertLiveSupporter(stream, user, { scoreAdd: 1 });
          }
          saveDb();
          broadcastToStream(stream.id, {
            type: 'live:chat',
            streamId: stream.id,
            message: chatMsg,
            favorites: getSortedSupporters(stream.favorites),
          });
          return;
        }

        if (msg.type === 'live:like' && typeof msg.streamId === 'string') {
          const stream = db.liveStreams.find((s) => s.id === msg.streamId && s.isActive);
          if (!stream) return;
          stream.likesCount = (stream.likesCount || 0) + 1;
          const creator = db.users.find((u) => u.id === stream.creatorId);
          if (creator) {
            creator.liveTapsCount = (creator.liveTapsCount || 0) + 1;
            addCreatorXp(creator.id, 1);
          }
          let senderHandle: string | undefined;
          let senderDisplayName: string | undefined;
          if (meta.userId) {
            const tapper = db.users.find((u) => u.id === meta.userId);
            if (tapper) {
              senderHandle = tapper.handle;
              senderDisplayName = tapper.displayName;
              if (tapper.id !== stream.creatorId) {
                upsertLiveSupporter(stream, tapper, { taps: 1, scoreAdd: 1 });
              }
            }
          }
          const levelInfo = getLiveLevelFromXp(creator?.liveXp || 0);
          saveDb();
          broadcastToStream(stream.id, {
            type: 'live:like',
            streamId: stream.id,
            likesCount: stream.likesCount,
            senderHandle,
            senderDisplayName,
            favorites: getSortedSupporters(stream.favorites),
            creatorLiveXp: levelInfo.xp,
            creatorLiveLevel: levelInfo.level,
            creatorLevel: Math.max(1, Number(creator?.creatorLevel ?? 1)),
            currentXp: Math.max(0, Number(creator?.currentXp ?? 0)),
            nextLevelXp: Math.max(100, Number(creator?.nextLevelXp ?? 100)),
            creatorLiveTapsCount: creator?.liveTapsCount || 0,
            creatorLiveGiftsCount: creator?.liveGiftsCount || 0,
          });
          return;
        }

        if (
          msg.type === 'live:reaction' &&
          typeof msg.streamId === 'string' &&
          typeof msg.emoji === 'string'
        ) {
          const stream = db.liveStreams.find((s) => s.id === msg.streamId && s.isActive);
          if (!stream) return;
          const emoji = msg.emoji.trim().slice(0, 8);
          if (!emoji) return;
          const sender = meta.userId ? db.users.find((u) => u.id === meta.userId) : undefined;
          broadcastToStream(stream.id, {
            type: 'live:reaction',
            streamId: stream.id,
            emoji,
            senderHandle: sender?.handle,
            senderDisplayName: sender?.displayName,
          });
          return;
        }

        if (
          msg.type === 'live:interactive' &&
          typeof msg.streamId === 'string' &&
          typeof msg.kind === 'string'
        ) {
          const stream = db.liveStreams.find((s) => s.id === msg.streamId && s.isActive);
          if (!stream) return;
          const hostOnlyKinds = new Set([
            'poll',
            'poll-clear',
            'chest',
            'gift-goal',
            'gift-goal-clear',
            'sticker',
            'drawing',
            'drawing-clear',
            'backdrop',
            'filter',
            'enhance',
            'music',
            'voice',
            'sfx',
            'pause',
            'campaign',
          ]);
          if (hostOnlyKinds.has(msg.kind) && stream.creatorId !== meta.userId) {
            return;
          }

          const state = getOrCreateInteractiveState(stream.id);
          const p = (msg.payload && typeof msg.payload === 'object' ? msg.payload : {}) as Record<
            string,
            unknown
          >;

          if (msg.kind === 'filter' && typeof p.filterId === 'string') {
            state.filterId = p.filterId;
          } else if (msg.kind === 'enhance') {
            state.enhanceEnabled = Boolean(p.enabled);
          } else if (msg.kind === 'backdrop' && typeof p.backdrop === 'string') {
            state.backdropId = p.backdrop;
          } else if (msg.kind === 'sticker') {
            state.sticker = typeof p.emoji === 'string' ? p.emoji : null;
          } else if (msg.kind === 'music') {
            if (typeof p.trackId === 'string') state.musicTrackId = p.trackId;
            if (typeof p.volume === 'number') state.musicVolume = p.volume;
          } else if (msg.kind === 'voice' && typeof p.voiceEffect === 'string') {
            state.voiceEffect = p.voiceEffect;
          } else if (msg.kind === 'pause') {
            state.isPaused = Boolean(p.paused);
          } else if (msg.kind === 'poll' && typeof p.question === 'string' && Array.isArray(p.options)) {
            state.activePoll = {
              id: typeof p.id === 'string' ? p.id : String(Date.now()),
              question: p.question.slice(0, 100),
              options: [
                String(p.options[0] || 'Opción 1').slice(0, 40),
                String(p.options[1] || 'Opción 2').slice(0, 40),
              ],
              votes: [0, 0],
              voters: new Set<string>(),
            };
          } else if (msg.kind === 'poll-clear') {
            state.activePoll = null;
          } else if (msg.kind === 'poll-vote') {
            const pollId = typeof p.pollId === 'string' ? p.pollId : '';
            const optIdx = p.optionIndex === 0 || p.optionIndex === 1 ? p.optionIndex : null;
            const voterKey = meta.userId || meta.clientId;
            if (!state.activePoll || state.activePoll.id !== pollId || optIdx === null) return;
            if (state.activePoll.voters.has(voterKey)) return;
            state.activePoll.voters.add(voterKey);
            state.activePoll.votes[optIdx] += 1;
          } else if (msg.kind === 'chest' && typeof p.coins === 'number') {
            const coins = Math.max(5, Math.min(500, Math.round(p.coins)));
            state.activeChest = {
              id: typeof p.id === 'string' ? p.id : String(Date.now()),
              coins,
              expiresAt: typeof p.expiresAt === 'number' ? p.expiresAt : Date.now() + 30000,
              claimedBy: new Set<string>(),
            };
          } else if (msg.kind === 'chest-claim') {
            const chestId = typeof p.chestId === 'string' ? p.chestId : '';
            const claimerKey = meta.userId || meta.clientId;
            if (
              !state.activeChest ||
              state.activeChest.id !== chestId ||
              state.activeChest.expiresAt <= Date.now()
            ) {
              return;
            }
            if (state.activeChest.claimedBy.has(claimerKey)) return;
            state.activeChest.claimedBy.add(claimerKey);
            if (meta.userId && meta.userId !== stream.creatorId) {
              const claimer = db.users.find((u) => u.id === meta.userId);
              if (claimer) {
                const coinsAward = state.activeChest.coins;
                const usdAward = roundUsd(coinsAward * 0.01);
                claimer.coinsBalance = Number(claimer.coinsBalance ?? 0) + coinsAward;
                claimer.walletBalanceUsd = roundUsd((claimer.walletBalanceUsd ?? 0) + usdAward);
                db.walletTransactions.unshift({
                  id: crypto.randomUUID(),
                  userId: claimer.id,
                  kind: 'coin_purchase',
                  title: `Cofre del tesoro LIVE (+${coinsAward} monedas)`,
                  description: `Premio reclamado en directo de @${db.users.find((u) => u.id === stream.creatorId)?.handle || 'creador'}`,
                  coinsDelta: coinsAward,
                  amountUsd: usdAward,
                  createdAt: new Date().toISOString(),
                });
                saveDb();
                pushToUser(claimer.id, {
                  type: 'wallet:updated',
                  userId: claimer.id,
                  wallet: buildWalletSummary(claimer),
                });
              }
            }
          } else if (msg.kind === 'gift-goal' && typeof p.label === 'string') {
            state.activeGiftGoal = {
              label: p.label.slice(0, 50),
              target: typeof p.target === 'number' ? p.target : 10,
            };
          } else if (msg.kind === 'gift-goal-clear') {
            state.activeGiftGoal = null;
          } else if (msg.kind === 'drawing' && typeof p.dataUrl === 'string') {
            state.activeDrawing = {
              hint: typeof p.hint === 'string' ? p.hint.slice(0, 60) : '¡Adivina qué dibujé!',
              dataUrl: p.dataUrl,
            };
          } else if (msg.kind === 'drawing-clear') {
            state.activeDrawing = null;
          }

          broadcastToStream(stream.id, {
            type: 'live:interactive',
            streamId: stream.id,
            kind: msg.kind,
            payload: msg.payload ?? null,
            fromUserId: meta.userId ?? null,
          });
          return;
        }

        if (msg.type === 'live:gift' && typeof msg.streamId === 'string') {
          if (!meta.userId) return;
          const nowGiftMs = Date.now();
          if (meta.lastGiftAt && nowGiftMs - meta.lastGiftAt < 300) return;
          meta.lastGiftAt = nowGiftMs;

          const user = db.users.find((u) => u.id === meta.userId && !u.isSuspended);
          const stream = db.liveStreams.find((s) => s.id === msg.streamId && s.isActive);
          if (!user || !stream) return;
          if (stream.giftsDisabled && user.id !== stream.creatorId) return;
          const giftName =
            typeof msg.giftName === 'string' && msg.giftName.trim()
              ? msg.giftName.trim().slice(0, 40)
              : 'Guiño guiño';
          const giftEmoji =
            typeof msg.giftEmoji === 'string' && msg.giftEmoji.trim()
              ? msg.giftEmoji.trim().slice(0, 8)
              : '💖';

          const hostCreator = db.users.find((u) => u.id === stream.creatorId);
          const requestedTargetId =
            typeof msg.targetCreatorId === 'string' ? msg.targetCreatorId.trim() : '';
          const targetCreatorId =
            requestedTargetId &&
            stream.battleOpponentId &&
            requestedTargetId === stream.battleOpponentId
              ? stream.battleOpponentId
              : stream.creatorId;
          const recipient =
            db.users.find((u) => u.id === targetCreatorId) ?? hostCreator;

          const catalogGift = findCatalogGift(giftName);
          const giftEcon = getGiftEconomics(giftName, giftEmoji);
          syncBattleExpiration(stream);
          const activeMultiplier =
            stream.battleState?.status === 'ACTIVE' && stream.battleState.multiplier === 3 ? 3 : 1;
          const battlePoints = Math.max(10, giftEcon.coins * 10) * activeMultiplier;

          if (!recipient || recipient.id === user.id || user.id === stream.creatorId) {
            ws.send(
              JSON.stringify({
                type: 'live:gift-error',
                streamId: stream.id,
                error: 'No puedes enviarte regalos a ti mismo.',
              })
            );
            return;
          }

          // Strict server-side coin balance enforcement for viewers sending gifts
          if (Number(user.coinsBalance ?? 0) < giftEcon.coins) {
            ws.send(
              JSON.stringify({
                type: 'live:gift-error',
                streamId: stream.id,
                requiredCoins: giftEcon.coins,
                currentCoins: Number(user.coinsBalance ?? 0),
                error: `Saldo insuficiente (${Number(user.coinsBalance ?? 0)}/${giftEcon.coins} monedas). Recarga en Mi saldo.`,
              })
            );
            return;
          }

          const gift = {
            id: crypto.randomUUID(),
            streamId: stream.id,
            userId: user.id,
            handle: user.handle,
            displayName: user.displayName,
            avatarUrl: user.avatarUrl,
            giftName,
            giftEmoji: catalogGift?.emoji || giftEmoji,
            giftImageUrl: catalogGift?.imageUrl ?? null,
            count: 1,
            points: battlePoints,
            targetCreatorId,
            createdAt: new Date().toISOString(),
          };
          if (!Array.isArray(stream.donorIds)) {
            stream.donorIds = [];
          }
          if (!stream.donorIds.includes(user.id)) {
            stream.donorIds.push(user.id);
          }
          const xpGain = Math.max(
            getGiftXpValue(giftName, 1),
            Math.min(5000, Math.round(giftEcon.coins * 1.5))
          );
          upsertLiveSupporter(stream, user, {
            gifts: 1,
            scoreAdd: Math.max(25, xpGain),
            giftName,
            giftEmoji,
          });
          const nowIso = gift.createdAt;
          let senderWalletUpdated = false;

          if (recipient && recipient.id !== user.id) {
            user.coinsBalance = Math.max(0, Number(user.coinsBalance ?? 0) - giftEcon.coins);
            user.walletBalanceUsd = roundUsd(Math.max(0, (user.walletBalanceUsd ?? 0) - giftEcon.usd));
            db.walletTransactions.unshift({
              id: crypto.randomUUID(),
              userId: user.id,
              kind: 'gift_sent',
              title: `Regalo ${giftEmoji} ${giftName} a @${recipient.handle}`,
              description: `Donación en transmisión LIVE "${stream.title}"`,
              coinsDelta: -giftEcon.coins,
              amountUsd: giftEcon.usd,
              counterpartyHandle: recipient.handle,
              counterpartyDisplayName: recipient.displayName,
              counterpartyAvatarUrl: recipient.avatarUrl,
              createdAt: nowIso,
            });
            senderWalletUpdated = true;
          }

          if (recipient && recipient.id !== user.id) {
            recipient.liveGiftsCount = (recipient.liveGiftsCount || 0) + 1;
            addCreatorXp(recipient.id, xpGain);
            addDailyRankingPoints(recipient.id, battlePoints);
            addWeeklyDonorPoints(user.id, battlePoints);
            recipient.donationCoinsReceived =
              Number(recipient.donationCoinsReceived ?? 0) + giftEcon.coins;
            recipient.donationBalanceUsd = roundUsd(
              Number(recipient.donationBalanceUsd ?? 0) + giftEcon.usd
            );
            db.walletTransactions.unshift({
              id: crypto.randomUUID(),
              userId: recipient.id,
              kind: 'donation_received',
              title: `Donación de @${user.handle} (${giftEmoji} ${giftName})`,
              description: `Recibida en tu LIVE "${stream.title}"`,
              coinsDelta: giftEcon.coins,
              amountUsd: giftEcon.usd,
              counterpartyHandle: user.handle,
              counterpartyDisplayName: user.displayName,
              counterpartyAvatarUrl: user.avatarUrl,
              createdAt: nowIso,
            });
            if (db.walletTransactions.length > 5000) {
              db.walletTransactions = db.walletTransactions.slice(0, 5000);
            }
          } else if (recipient) {
            addCreatorXp(recipient.id, xpGain);
            addDailyRankingPoints(recipient.id, battlePoints);
          }

          // Atomic PK battle point increment (mirrors FieldValue.increment(amount))
          const addBattlePoints = (
            battleId: string | null | undefined,
            creatorUid: string,
            amount: number
          ): LiveBattleState | null => {
            if (!battleId || amount <= 0) return null;
            const targetStream = db.liveStreams.find(
              (s) => s.isActive && (s.battleId === battleId || s.battleState?.battleId === battleId)
            );
            if (!targetStream || !targetStream.battleState) return null;
            syncBattleExpiration(targetStream);
            if (targetStream.battleState.status !== 'ACTIVE') return targetStream.battleState;
            const currentEntry = targetStream.battleState.scores[creatorUid] ?? { totalPoints: 0 };
            targetStream.battleState.scores[creatorUid] = {
              totalPoints: Math.max(0, Number(currentEntry.totalPoints || 0)) + Math.round(amount),
            };
            return targetStream.battleState;
          };

          syncBattleExpiration(stream);
          if (stream.battleId && stream.battleState?.status === 'ACTIVE') {
            addBattlePoints(stream.battleId, targetCreatorId, battlePoints);
          }

          const levelInfo = getLiveLevelFromXp(hostCreator?.liveXp || 0);
          const hostDailyRank = getCreatorDailyRank(stream.creatorId);
          saveDb();

          if (recipient && recipient.id !== user.id) {
            pushNotificationToUser({
              id: crypto.randomUUID(),
              userId: recipient.id,
              type: 'donation',
              actorHandle: user.handle,
              actorDisplayName: user.displayName,
              actorAvatarUrl: user.avatarUrl,
              title: `@${user.handle} te envió ${giftEmoji} ${giftName}`,
              body: `+$${giftEcon.usd.toFixed(2)} USD (${giftEcon.coins} monedas · +${battlePoints} pts PK)`,
              isRead: false,
              createdAt: nowIso,
            });
            const recipientWalletRaw = JSON.stringify({
              type: 'wallet:updated',
              userId: recipient.id,
              wallet: buildWalletSummary(recipient),
            });
            for (const c of clients) {
              if (c.userId === recipient.id && c.ws.readyState === WebSocket.OPEN) {
                c.ws.send(recipientWalletRaw);
              }
            }
          }

          if (senderWalletUpdated) {
            const senderWalletRaw = JSON.stringify({
              type: 'wallet:updated',
              userId: user.id,
              wallet: buildWalletSummary(user),
            });
            for (const c of clients) {
              if (c.userId === user.id && c.ws.readyState === WebSocket.OPEN) {
                c.ws.send(senderWalletRaw);
              }
            }
          }

          broadcastToStream(stream.id, {
            type: 'live:gift',
            streamId: stream.id,
            gift,
            battleId: stream.battleId ?? null,
            battleState: stream.battleState ?? null,
            donors: getSortedSupporters(stream.donors),
            favorites: getSortedSupporters(stream.favorites),
            creatorLiveXp: levelInfo.xp,
            creatorLiveLevel: levelInfo.level,
            creatorLevel: Math.max(1, Number(hostCreator?.creatorLevel ?? 1)),
            currentXp: Math.max(0, Number(hostCreator?.currentXp ?? 0)),
            nextLevelXp: Math.max(100, Number(hostCreator?.nextLevelXp ?? 100)),
            creatorDailyRank: hostDailyRank.rank,
            creatorDailyPoints: hostDailyRank.points,
            creatorLiveTapsCount: hostCreator?.liveTapsCount || 0,
            creatorLiveGiftsCount: hostCreator?.liveGiftsCount || 0,
          });
          return;
        }

        if (msg.type === 'live:guest-request' && typeof msg.streamId === 'string') {
          if (!meta.userId) return;
          const user = db.users.find((u) => u.id === meta.userId && !u.isSuspended);
          const stream = db.liveStreams.find((s) => s.id === msg.streamId && s.isActive);
          if (!user || !stream || user.id === stream.creatorId) return;
          const list = streamGuestRequests.get(stream.id) ?? [];
          if (!list.some((r) => r.userId === user.id)) {
            list.push({
              userId: user.id,
              handle: user.handle,
              displayName: user.displayName,
              avatarUrl: user.avatarUrl,
              requestedAt: new Date().toISOString(),
            });
            streamGuestRequests.set(stream.id, list);
          }
          broadcastToStream(stream.id, {
            type: 'live:guest-requests',
            streamId: stream.id,
            guestRequests: list,
          });
          return;
        }

        if (msg.type === 'live:guest-cancel' && typeof msg.streamId === 'string') {
          if (!meta.userId) return;
          const list = (streamGuestRequests.get(msg.streamId) ?? []).filter(
            (r) => r.userId !== meta.userId
          );
          streamGuestRequests.set(msg.streamId, list);
          broadcastToStream(msg.streamId, {
            type: 'live:guest-requests',
            streamId: msg.streamId,
            guestRequests: list,
          });
          return;
        }

        if (
          msg.type === 'live:guest-respond' &&
          typeof msg.streamId === 'string' &&
          typeof msg.targetUserId === 'string'
        ) {
          if (!meta.userId) return;
          const stream = db.liveStreams.find((s) => s.id === msg.streamId && s.isActive);
          if (!stream || stream.creatorId !== meta.userId) return;
          const list = streamGuestRequests.get(stream.id) ?? [];
          const reqEntry = list.find((r) => r.userId === msg.targetUserId);
          const remaining = list.filter((r) => r.userId !== msg.targetUserId);
          streamGuestRequests.set(stream.id, remaining);
          broadcastToStream(stream.id, {
            type: 'live:guest-requests',
            streamId: stream.id,
            guestRequests: remaining,
          });
          if (msg.action === 'accept' && reqEntry) {
            const nextBattle = createBattleState(stream.creatorId, reqEntry.userId, 180, 'ACTIVE');
            stream.battleOpponentId = reqEntry.userId;
            stream.battleOpponentHandle = reqEntry.handle;
            stream.battleOpponentDisplayName = reqEntry.displayName;
            stream.battleId = nextBattle.battleId;
            stream.battleState = nextBattle;
            saveDb();
            broadcastToStream(stream.id, {
              type: 'live:guest-accepted',
              streamId: stream.id,
              guest: reqEntry,
              battleId: stream.battleId,
              battleState: stream.battleState,
            });
            broadcastAll({
              type: 'live:battle-updated',
              streamId: stream.id,
              battleOpponentId: stream.battleOpponentId,
              battleOpponentHandle: stream.battleOpponentHandle,
              battleOpponentDisplayName: stream.battleOpponentDisplayName,
              battleId: stream.battleId,
              battleState: stream.battleState,
            });
          }
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      const prevStream = meta.streamId;
      const wasBroadcaster = meta.isBroadcaster;
      clients.delete(meta);
      if (prevStream) {
        if (wasBroadcaster) {
          broadcastToStream(prevStream, {
            type: 'rtc:broadcaster-left',
            streamId: prevStream,
          });
        }
        broadcastToStream(prevStream, {
          type: 'live:viewers',
          streamId: prevStream,
          viewerCount: getStreamViewerCount(prevStream),
        });
      }
    });
  });

  // Standard Security Contact & Public Certificates
  app.get('/.well-known/security.txt', (_req, res) => {
    const summary = certManager.getSummary();
    res.type('text/plain; charset=utf-8').send(
      [
        'Contact: mailto:soporte@viroklipz.app',
        'Preferred-Languages: es, en',
        'Canonical: https://viroklipz.app/.well-known/security.txt',
        `Encryption: https://viroklipz.app/api/security/certificates`,
        `X-ViroKlipz-TLS-SHA256: ${summary.serverTls.fingerprintSha256}`,
      ].join('\n')
    );
  });

  app.get('/api/security/certificates', (_req, res) => {
    const summary = certManager.getSummary();
    res.json({
      ...summary,
      vapidPublicKey: vapidConfig.publicKey,
      vapidPersistent: vapidConfig.persistent,
    });
  });

  // Health
  app.get('/api/health', async (_req, res) => {
    const ffmpegAvailable = await isFfmpegAvailable();
    const certSummary = certManager.getSummary();
    res.json({
      ok: true,
      sqliteWal: sqliteStore.isWalEnabled(),
      ffmpegAvailable,
      stripeConfigured: isStripeConfigured(),
      emailConfigured: isEmailConfigured(),
      turnConfigured: getLiveIceConfig().turnConfigured,
      webPushConfigured: Boolean(vapidConfig.publicKey && vapidConfig.persistent),
      cloudStorageConfigured: isCloudStorageConfigured(),
      persistentSessionSecret: certSummary.persistentSessionSecret,
      tlsCertificateReady: certSummary.tlsReady,
      ecdsaSigningReady: certSummary.ecdsaSigningReady,
    });
  });

  // Auth routes (individual account registration + minor guardian support + email verification + password reset)
  app.post('/api/auth/register', authLimiter, (req, res) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const displayNameRaw =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 40) : '';
    const handleRaw =
      typeof req.body?.handle === 'string' ? req.body.handle.trim() : '';
    const isMinor = Boolean(req.body?.isMinor);
    const guardianRaw = req.body?.guardian && typeof req.body.guardian === 'object' ? req.body.guardian : null;

    if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      res.status(400).json({
        code: 'auth/invalid-email',
        error: 'Ingresa un correo electrónico válido.',
      });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({
        code: 'auth/weak-password',
        error: 'La contraseña debe tener al menos 8 caracteres.',
      });
      return;
    }
    if (db.users.some((u) => u.email === emailRaw)) {
      res.status(409).json({
        code: 'auth/email-already-in-use',
        error: 'Este correo ya tiene una cuenta. Inicia sesión.',
      });
      return;
    }

    let guardianApproval: StoredUser['guardianApproval'];
    if (isMinor) {
      const gFirst =
        typeof guardianRaw?.firstName === 'string' ? guardianRaw.firstName.trim().slice(0, 50) : '';
      const gLast =
        typeof guardianRaw?.lastName === 'string' ? guardianRaw.lastName.trim().slice(0, 50) : '';
      const gId =
        typeof guardianRaw?.idNumber === 'string' ? guardianRaw.idNumber.trim().slice(0, 30) : '';
      const gConsent = Boolean(guardianRaw?.consent);

      if (gFirst.length < 2 || gLast.length < 2) {
        res.status(400).json({
          error:
            'Para menores de 18 años, ingresa el nombre y apellido de tu padre, madre o representante legal.',
        });
        return;
      }
      if (gId.length < 5) {
        res.status(400).json({
          error:
            'Ingresa la cédula válida de tu padre, madre o representante legal.',
        });
        return;
      }
      if (!gConsent) {
        res.status(400).json({
          error:
            'Se requiere el consentimiento expreso del padre, madre o representante legal.',
        });
        return;
      }

      guardianApproval = {
        firstName: gFirst,
        lastName: gLast,
        idNumber: gId,
        consent: true,
        approvedAt: new Date().toISOString(),
      };
    }

    const handle = generateUniqueHandle(handleRaw || displayNameRaw || emailRaw);
    const nowIso = new Date().toISOString();
    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      email: emailRaw,
      passwordHash: hashPassword(password),
      handle,
      displayName: displayNameRaw || handle,
      bio: '',
      avatarUrl: null,
      followersCount: 0,
      followingCount: 0,
      likesReceivedCount: 0,
      certSerial: crypto.randomBytes(16).toString('hex').toUpperCase(),
      certIssuedAt: nowIso,
      tokenVersion: 1,
      ...(isMinor
        ? {
            isMinorAccount: true,
            guardianApproval,
          }
        : {}),
      createdAt: nowIso,
    };
    applyOfficialAccountDefaults(newUser);
    db.users.push(newUser);
    saveDb();

    const token = signToken(newUser.id, newUser.tokenVersion ?? 1);
    setSessionCookie(res, req, token);
    res.status(201).json({ user: toPublicUser(newUser, true), token });
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!emailRaw || !password) {
      res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
      return;
    }
    const user = db.users.find((u) => u.email === emailRaw);
    if (!user) {
      res.status(401).json({
        code: 'auth/user-not-found',
        error: 'El correo no está registrado.',
      });
      return;
    }
    if (!verifyPassword(password, user.passwordHash)) {
      res.status(401).json({
        code: 'auth/wrong-password',
        error: 'Contraseña incorrecta.',
      });
      return;
    }
    if (user.isSuspended) {
      res.status(403).json({
        code: 'auth/user-disabled',
        error: 'Tu cuenta ha sido suspendida temporalmente por moderación.',
      });
      return;
    }
    if (ensureUserCredentialFields(user)) {
      saveDb();
    }

    const token = signToken(user.id, user.tokenVersion ?? 1);
    setSessionCookie(res, req, token);
    res.json({ user: toPublicUser(user, true), token });
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', optionalAuth, (req: AuthedRequest, res) => {
    if (!req.userId) {
      res.json({ user: null });
      return;
    }
    const user = db.users.find((u) => u.id === req.userId);
    res.json({ user: user ? toPublicUser(user, true) : null });
  });

  app.post('/api/auth/verify-email/request', requireAuth, authLimiter, async (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (user.emailVerified) {
      res.json({ ok: true, alreadyVerified: true });
      return;
    }
    if (!isEmailConfigured()) {
      res.status(503).json({
        error: 'El envío de correos aún no está configurado en el servidor (Resend o SMTP).',
      });
      return;
    }
    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    sqliteStore.createOtpToken({
      id: crypto.randomUUID(),
      userId: user.id,
      email: user.email,
      purpose: 'verify_email',
      codeHash,
      attempts: 0,
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      createdAt: new Date().toISOString(),
    });
    const sent = await sendTransactionalEmail({
      to: user.email,
      subject: 'Código de verificación — ViroKlipz',
      html: `<p>Hola <strong>${user.displayName}</strong>,</p><p>Tu código de verificación en ViroKlipz es:</p><h2 style="letter-spacing:4px;">${code}</h2><p>Expira en 15 minutos.</p>`,
    });
    if (!sent.sent) {
      res.status(502).json({ error: 'No pudimos enviar el correo de verificación.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/verify-email/confirm', requireAuth, authLimiter, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const record = sqliteStore.getLatestOtpToken(user.email, 'verify_email');
    if (!record || new Date(record.expiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: 'Código expirado o inexistente. Solicita uno nuevo.' });
      return;
    }
    if (record.attempts >= 5) {
      sqliteStore.deleteOtpToken(record.id);
      res.status(429).json({ error: 'Demasiados intentos incorrectos. Solicita un nuevo código.' });
      return;
    }
    const inputHash = crypto.createHash('sha256').update(code).digest('hex');
    if (
      inputHash.length !== record.codeHash.length ||
      !crypto.timingSafeEqual(Buffer.from(inputHash), Buffer.from(record.codeHash))
    ) {
      sqliteStore.incrementOtpAttempts(record.id);
      res.status(400).json({ error: 'Código de verificación incorrecto.' });
      return;
    }
    sqliteStore.deleteOtpToken(record.id);
    user.emailVerified = true;
    saveDb();
    res.json({ ok: true, user: toPublicUser(user, true) });
  });

  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      return;
    }
    if (!isEmailConfigured()) {
      res.status(503).json({
        error: 'El servicio de correo para recuperación no está configurado (Resend o SMTP).',
      });
      return;
    }
    const user = db.users.find((u) => u.email === emailRaw);
    if (user && !user.isSuspended) {
      const code = String(crypto.randomInt(100000, 999999));
      const codeHash = crypto.createHash('sha256').update(code).digest('hex');
      sqliteStore.createOtpToken({
        id: crypto.randomUUID(),
        userId: user.id,
        email: user.email,
        purpose: 'reset_password',
        codeHash,
        attempts: 0,
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        createdAt: new Date().toISOString(),
      });
      await sendTransactionalEmail({
        to: user.email,
        subject: 'Recuperar contraseña — ViroKlipz',
        html: `<p>Hola <strong>${user.displayName}</strong>,</p><p>Usa este código para restablecer tu contraseña:</p><h2 style="letter-spacing:4px;">${code}</h2><p>Expira en 15 minutos.</p>`,
      });
    }
    res.json({
      ok: true,
      message: 'Si el correo está registrado, enviamos un código de recuperación.',
    });
  });

  app.post('/api/auth/reset-password', authLimiter, (req, res) => {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!emailRaw || !code || newPassword.length < 8) {
      res.status(400).json({
        error: 'Ingresa correo, código válido y una contraseña nueva de al menos 8 caracteres.',
      });
      return;
    }
    const record = sqliteStore.getLatestOtpToken(emailRaw, 'reset_password');
    if (!record || new Date(record.expiresAt).getTime() < Date.now()) {
      res.status(400).json({ error: 'El código expiró o es inválido.' });
      return;
    }
    if (record.attempts >= 5) {
      sqliteStore.deleteOtpToken(record.id);
      res.status(429).json({ error: 'Demasiados intentos incorrectos. Solicita un nuevo código.' });
      return;
    }
    const inputHash = crypto.createHash('sha256').update(code).digest('hex');
    if (
      inputHash.length !== record.codeHash.length ||
      !crypto.timingSafeEqual(Buffer.from(inputHash), Buffer.from(record.codeHash))
    ) {
      sqliteStore.incrementOtpAttempts(record.id);
      res.status(400).json({ error: 'Código incorrecto.' });
      return;
    }
    const user = db.users.find((u) => u.email === emailRaw);
    if (!user) {
      res.status(404).json({ error: 'Cuenta no encontrada.' });
      return;
    }
    sqliteStore.deleteOtpToken(record.id);
    user.passwordHash = hashPassword(newPassword);
    user.emailVerified = true;
    user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    saveDb();
    res.json({ ok: true });
  });

  app.post('/api/auth/change-password', requireAuth, authLimiter, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!verifyPassword(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'La contraseña actual no es correcta.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'La nueva contraseña debe tener al menos 8 caracteres.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    saveDb();
    const token = signToken(user.id, user.tokenVersion);
    setSessionCookie(res, req, token);
    res.json({ ok: true, token });
  });

  app.get('/api/auth/certificate', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (ensureUserCredentialFields(user)) {
      saveDb();
    }
    const certificate = certManager.issueUserCertificate({
      userId: user.id,
      email: user.email,
      handle: user.handle,
      serialNumber: user.certSerial!,
      issuedAt: user.certIssuedAt!,
      tokenVersion: user.tokenVersion ?? 1,
    });
    res.json({ certificate });
  });

  app.post('/api/auth/certificate/rotate', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    user.certSerial = crypto.randomBytes(16).toString('hex').toUpperCase();
    user.certIssuedAt = new Date().toISOString();
    user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    saveDb();

    const token = signToken(user.id, user.tokenVersion);
    setSessionCookie(res, req, token);
    const certificate = certManager.issueUserCertificate({
      userId: user.id,
      email: user.email,
      handle: user.handle,
      serialNumber: user.certSerial,
      issuedAt: user.certIssuedAt,
      tokenVersion: user.tokenVersion,
    });
    res.json({ certificate, token, user: toPublicUser(user, true) });
  });

  // Profile update
  app.patch('/api/users/me', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }

    if (typeof req.body?.displayName === 'string') {
      const dn = req.body.displayName.trim().slice(0, 40);
      if (dn.length > 0) user.displayName = dn;
    }
    if (typeof req.body?.bio === 'string') {
      user.bio = req.body.bio.trim().slice(0, 160);
    }
    if (typeof req.body?.websiteUrl === 'string') {
      user.websiteUrl = req.body.websiteUrl.trim().slice(0, 120) || null;
    }
    if (typeof req.body?.presenceStatus === 'string') {
      const allowed: PresenceStatus[] = ['activo', 'ocupado', 'invisible'];
      if (allowed.includes(req.body.presenceStatus as PresenceStatus)) {
        user.presenceStatus = req.body.presenceStatus as PresenceStatus;
      }
    }
    if (req.body?.countryFlag === null) {
      user.countryFlag = null;
    } else if (typeof req.body?.countryFlag === 'string') {
      const cf = req.body.countryFlag.trim().slice(0, 16);
      user.countryFlag = cf || null;
    }
    if (req.body?.videoBorderColor === null) {
      user.videoBorderColor = null;
    } else if (typeof req.body?.videoBorderColor === 'string') {
      const col = req.body.videoBorderColor.trim();
      user.videoBorderColor = /^#[0-9a-fA-F]{6}$/.test(col) ? col : null;
    }
    if (req.body?.bioStyle === null) {
      user.bioStyle = null;
    } else if (req.body?.bioStyle && typeof req.body.bioStyle === 'object') {
      const rawStyle = req.body.bioStyle as BioStyleConfig;
      const mode: 'all' | 'words' = rawStyle.mode === 'words' ? 'words' : 'all';
      const globalColor =
        typeof rawStyle.globalColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(rawStyle.globalColor.trim())
          ? rawStyle.globalColor.trim()
          : null;
      const cleanWordColors: Record<string, string> = {};
      if (rawStyle.wordColors && typeof rawStyle.wordColors === 'object') {
        for (const [k, v] of Object.entries(rawStyle.wordColors)) {
          if (/^\d{1,3}$/.test(k) && typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim())) {
            cleanWordColors[k] = v.trim();
          }
        }
      }
      user.bioStyle = { mode, globalColor, wordColors: cleanWordColors };
    }
    if (typeof req.body?.handle === 'string') {
      const cleanHandle = req.body.handle
        .trim()
        .replace(/^@/, '')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 24);
      if (cleanHandle.length < 3) {
        res.status(400).json({ error: 'El usuario debe tener al menos 3 caracteres alfanuméricos.' });
        return;
      }
      const taken = db.users.some(
        (u) => u.id !== user.id && u.handle.toLowerCase() === cleanHandle
      );
      if (taken) {
        res.status(409).json({ error: 'Ese nombre de usuario ya está en uso.' });
        return;
      }
      user.handle = cleanHandle;
    }

    applyOfficialAccountDefaults(user);
    saveDb();
    res.json({ user: toPublicUser(user, true) });
  });

  app.post('/api/users/me/avatar', requireAuth, avatarUpload.single('avatar'), async (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user || !req.file) {
      res.status(400).json({ error: 'No se recibió una imagen válida.' });
      return;
    }
    if (!verifyUploadedFileSignature(req.file.path, 'image')) {
      try {
        fs.unlinkSync(req.file.path);
      } catch {
        // ignore
      }
      res.status(400).json({ error: 'El archivo no es una imagen JPG, PNG o WebP válida.' });
      return;
    }
    let nextAvatarUrl = `/uploads/${encodeURIComponent(req.file.filename)}`;
    if (isCloudStorageConfigured()) {
      try {
        const remote = await uploadToS3IfConfigured(
          req.file.path,
          `avatars/${req.file.filename}`,
          req.file.mimetype || 'image/jpeg'
        );
        if (remote) {
          nextAvatarUrl = remote;
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // ignore
          }
        }
      } catch {
        // Keep local file fallback if S3 upload fails
      }
    }
    user.avatarUrl = nextAvatarUrl;
    saveDb();
    res.json({ user: toPublicUser(user, true) });
  });

  app.post('/api/users/me/cover', requireAuth, avatarUpload.array('cover', 3), async (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
    if (!user || files.length === 0) {
      res.status(400).json({ error: 'No se recibió una imagen de portada válida.' });
      return;
    }
    for (const f of files) {
      if (!verifyUploadedFileSignature(f.path, 'image')) {
        for (const cleanup of files) {
          try {
            fs.unlinkSync(cleanup.path);
          } catch {
            // ignore
          }
        }
        res.status(400).json({ error: 'Una de las imágenes de portada no es válida.' });
        return;
      }
    }

    const uploadedUrls: string[] = [];
    for (const f of files) {
      let url = `/uploads/${encodeURIComponent(f.filename)}`;
      if (isCloudStorageConfigured()) {
        try {
          const remote = await uploadToS3IfConfigured(
            f.path,
            `covers/${f.filename}`,
            f.mimetype || 'image/jpeg'
          );
          if (remote) {
            url = remote;
            try {
              fs.unlinkSync(f.path);
            } catch {
              // ignore
            }
          }
        } catch {
          // Keep local file fallback if S3 upload fails
        }
      }
      uploadedUrls.push(url);
    }
    const existing = getUserCoverUrls(user);
    const slotRaw = req.body?.slotIndex;
    const slotIdx =
      slotRaw !== undefined && slotRaw !== '' && Number.isInteger(Number(slotRaw))
        ? Number(slotRaw)
        : null;

    let next: string[];
    if (slotIdx !== null && slotIdx >= 0 && slotIdx < 3 && uploadedUrls.length === 1) {
      next = [...existing];
      if (slotIdx < next.length) {
        next[slotIdx] = uploadedUrls[0];
      } else {
        next.push(uploadedUrls[0]);
      }
    } else if (uploadedUrls.length > 1) {
      const combined = [...existing, ...uploadedUrls];
      next = combined.slice(0, 3);
    } else {
      next = existing.length < 3 ? [...existing, uploadedUrls[0]] : [...existing.slice(0, 2), uploadedUrls[0]];
    }

    user.coverUrls = next.slice(0, 3);
    user.coverUrl = user.coverUrls[0] || null;
    saveDb();
    res.json({ user: toPublicUser(user, true) });
  });

  app.delete('/api/users/me/cover/:index', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const idx = Number(req.params.index);
    const current = getUserCoverUrls(user);
    if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) {
      res.status(400).json({ error: 'Índice de portada inválido.' });
      return;
    }
    const next = current.filter((_, i) => i !== idx);
    user.coverUrls = next;
    user.coverUrl = next[0] || null;
    saveDb();
    res.json({ user: toPublicUser(user, true) });
  });

  // Delete own account permanently
  app.delete('/api/users/me', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.userId!;
    const userIdx = db.users.findIndex((u) => u.id === uid);
    if (userIdx < 0) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }

    // Delete creator's uploaded videos and files
    const userVideos = db.videos.filter((v) => v.creatorId === uid);
    const userVideoIds = new Set(userVideos.map((v) => v.id));
    for (const v of userVideos) {
      const filePath = path.resolve(UPLOADS_DIR, v.filename);
      if (filePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    db.videos = db.videos.filter((v) => v.creatorId !== uid);

    // Adjust follow counts on other users
    for (const f of db.follows) {
      if (f.followerId === uid) {
        const target = db.users.find((u) => u.id === f.followingId);
        if (target) {
          const minFollowers = isOfficialAccount(target) ? OFFICIAL_MIN_FOLLOWERS : 0;
          target.followersCount = Math.max(minFollowers, target.followersCount - 1);
        }
      }
      if (f.followingId === uid) {
        const follower = db.users.find((u) => u.id === f.followerId);
        if (follower) follower.followingCount = Math.max(0, follower.followingCount - 1);
      }
    }
    db.follows = db.follows.filter((f) => f.followerId !== uid && f.followingId !== uid);

    // Adjust likes counts on other creators' videos
    for (const l of db.likes) {
      if (l.userId === uid && !userVideoIds.has(l.videoId)) {
        const vid = db.videos.find((v) => v.id === l.videoId);
        if (vid) {
          vid.likesCount = Math.max(0, vid.likesCount - 1);
          const owner = db.users.find((u) => u.id === vid.creatorId);
          if (owner) {
            const minLikes = isOfficialAccount(owner) ? OFFICIAL_MIN_LIKES : 0;
            owner.likesReceivedCount = Math.max(minLikes, owner.likesReceivedCount - 1);
          }
        }
      }
    }
    db.likes = db.likes.filter((l) => l.userId !== uid && !userVideoIds.has(l.videoId));

    // Adjust saves counts on other creators' videos
    for (const s of db.saves) {
      if (s.userId === uid && !userVideoIds.has(s.videoId)) {
        const vid = db.videos.find((v) => v.id === s.videoId);
        if (vid) vid.savesCount = Math.max(0, (vid.savesCount || 0) - 1);
      }
    }
    db.saves = db.saves.filter((s) => s.userId !== uid && !userVideoIds.has(s.videoId));
    db.downloads = db.downloads.filter((d) => d.userId !== uid && !userVideoIds.has(d.videoId));

    // Clean comments made by or on user's videos
    for (const c of db.comments) {
      if (c.userId === uid && !userVideoIds.has(c.videoId)) {
        const vid = db.videos.find((v) => v.id === c.videoId);
        if (vid) vid.commentsCount = Math.max(0, vid.commentsCount - 1);
      }
    }
    db.comments = db.comments.filter((c) => c.userId !== uid && !userVideoIds.has(c.videoId));

    db.notifications = db.notifications.filter((n) => n.userId !== uid);
    db.communityMessages = db.communityMessages.filter((m) => m.userId !== uid);
    db.directMessages = db.directMessages.filter((m) => m.senderId !== uid && m.recipientId !== uid);
    db.liveStreams = db.liveStreams.filter((s) => s.creatorId !== uid);
    db.walletTransactions = db.walletTransactions.filter((t) => t.userId !== uid);
    db.users.splice(userIdx, 1);
    db.users.forEach((u) => applyOfficialAccountDefaults(u));

    saveDb();
    clearSessionCookie(res, req);
    res.json({ ok: true });
  });

  // Creator Studio Metrics (likes, comments, saves, downloads, fans, super fans)
  app.get('/api/studio/metrics', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.userId!;
    const creator = db.users.find((u) => u.id === uid);
    if (!creator) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }

    const myVideos = db.videos
      .filter((v) => v.creatorId === uid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const myVideoIds = new Set(myVideos.map((v) => v.id));

    const videos: StudioVideoMetric[] = myVideos.map((v) => ({
      id: v.id,
      caption: v.caption,
      videoUrl: v.remoteUrl ? v.remoteUrl : `/uploads/${encodeURIComponent(v.filename)}`,
      category: v.category,
      viewsCount: v.viewsCount || 0,
      likesCount: v.likesCount || 0,
      commentsCount: v.commentsCount || 0,
      savesCount: v.savesCount || 0,
      sharesCount: v.sharesCount || 0,
      downloadsCount: v.downloadsCount || 0,
      replaysCount: v.replaysCount || 0,
      engagementScore: getVideoEngagementScore(v),
      distributionStage: v.manuallyStopped
        ? 'dead'
        : normalizeDistributionStage(v.distributionStage),
      manuallyStopped: Boolean(v.manuallyStopped),
      createdAt: v.createdAt,
    }));

    const totalViews = videos.reduce((acc, v) => acc + v.viewsCount, 0);
    const totalLikes = videos.reduce((acc, v) => acc + v.likesCount, 0);
    const totalComments = videos.reduce((acc, v) => acc + v.commentsCount, 0);
    const totalSaves = videos.reduce((acc, v) => acc + v.savesCount, 0);
    const totalShares = videos.reduce((acc, v) => acc + v.sharesCount, 0);
    const totalDownloads = videos.reduce((acc, v) => acc + v.downloadsCount, 0);

    // Fans & Super Fans calculation from real followers + interactions
    const followerIds = new Set(
      db.follows.filter((f) => f.followingId === uid).map((f) => f.followerId)
    );
    const interactionCountByUser = new Map<string, number>();
    const bump = (actorId: string) => {
      if (!actorId || actorId === uid) return;
      interactionCountByUser.set(actorId, (interactionCountByUser.get(actorId) || 0) + 1);
    };

    db.likes.filter((l) => myVideoIds.has(l.videoId)).forEach((l) => bump(l.userId));
    db.comments.filter((c) => myVideoIds.has(c.videoId)).forEach((c) => bump(c.userId));
    db.saves.filter((s) => myVideoIds.has(s.videoId)).forEach((s) => bump(s.userId));
    db.downloads.filter((d) => myVideoIds.has(d.videoId)).forEach((d) => bump(d.userId));

    const fanIds = new Set<string>(followerIds);
    for (const [actorId] of interactionCountByUser) {
      fanIds.add(actorId);
    }

    let superFansCount = 0;
    for (const actorId of fanIds) {
      const interactions = interactionCountByUser.get(actorId) || 0;
      const isFollower = followerIds.has(actorId);
      if ((isFollower && interactions >= 2) || interactions >= 3) {
        superFansCount++;
      }
    }

    const COUNTRY_META: Record<string, { name: string; flag: string; color: string }> = {
      VE: { name: 'Venezuela', flag: '🇻🇪', color: '#6366F1' },
      MX: { name: 'México', flag: '🇲🇽', color: '#00C875' },
      CO: { name: 'Colombia', flag: '🇨🇴', color: '#F59E0B' },
      ES: { name: 'España', flag: '🇪🇸', color: '#06B6D4' },
      AR: { name: 'Argentina', flag: '🇦🇷', color: '#A78BFA' },
      US: { name: 'Estados Unidos', flag: '🇺🇸', color: '#3B82F6' },
      CL: { name: 'Chile', flag: '🇨🇱', color: '#EC4899' },
      PE: { name: 'Perú', flag: '🇵🇪', color: '#EF4444' },
    };

    const aggregatedCountries = new Map<string, number>();
    for (const v of myVideos) {
      if (v.countryViews) {
        for (const [code, cnt] of Object.entries(v.countryViews)) {
          const upper = code.toUpperCase();
          if (cnt > 0) {
            aggregatedCountries.set(upper, (aggregatedCountries.get(upper) || 0) + cnt);
          }
        }
      }
    }

    let topCountries: StudioCountryMetric[];
    const totalCountryHits = Array.from(aggregatedCountries.values()).reduce((a, b) => a + b, 0);
    if (totalCountryHits > 0) {
      const sorted = Array.from(aggregatedCountries.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
      const subsetTotal = sorted.reduce((a, [, c]) => a + c, 0);
      let remaining = 100;
      topCountries = sorted.map(([code, cnt], idx) => {
        const meta = COUNTRY_META[code] || { name: code, flag: '🌎', color: '#6366F1' };
        const pct =
          idx === sorted.length - 1
            ? Math.max(1, remaining)
            : Math.max(1, Math.round((cnt / subsetTotal) * 100));
        remaining -= pct;
        return { code, name: meta.name, flag: meta.flag, percent: pct, color: meta.color };
      });
    } else {
      topCountries = [
        { code: 'VE', name: 'Venezuela', flag: '🇻🇪', percent: 42, color: '#6366F1' },
        { code: 'MX', name: 'México', flag: '🇲🇽', percent: 24, color: '#00C875' },
        { code: 'CO', name: 'Colombia', flag: '🇨🇴', percent: 16, color: '#F59E0B' },
        { code: 'ES', name: 'España', flag: '🇪🇸', percent: 11, color: '#06B6D4' },
        { code: 'AR', name: 'Argentina', flag: '🇦🇷', percent: 7, color: '#A78BFA' },
      ];
    }

    const payload: StudioMetricsResponse = {
      summary: {
        totalVideos: videos.length,
        totalViews,
        totalLikes: Math.max(totalLikes, creator.likesReceivedCount || 0),
        totalComments,
        totalSaves,
        totalShares,
        totalDownloads,
        fansCount: Math.max(fanIds.size, creator.followersCount || 0),
        superFansCount,
      },
      videos,
      topCountries,
    };

    res.json(payload);
  });

  // Public profile & tabs
  app.get('/api/users/:handle', optionalAuth, (req: AuthedRequest, res) => {
    const targetHandle = String(req.params.handle || '').replace(/^@/, '').toLowerCase();
    const user = db.users.find((u) => u.handle.toLowerCase() === targetHandle);
    if (!user) {
      res.status(404).json({ error: 'Perfil no encontrado.' });
      return;
    }
    const viewerId = req.userId ?? null;
    const isSelf = viewerId === user.id;
    const isFollowing = viewerId
      ? db.follows.some((f) => f.followerId === viewerId && f.followingId === user.id)
      : false;

    const videos = db.videos
      .filter((v) => v.creatorId === user.id && viewerCanSeeVideo(v, viewerId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((v) => enrichVideo(v, viewerId))
      .filter((v): v is VideoItem => v !== null);

    const likedIds = new Set(db.likes.filter((l) => l.userId === user.id).map((l) => l.videoId));
    const likedVideos = db.videos
      .filter((v) => likedIds.has(v.id) && viewerCanSeeVideo(v, viewerId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((v) => enrichVideo(v, viewerId))
      .filter((v): v is VideoItem => v !== null);

    const savedIds = db.saves
      .filter((s) => s.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => s.videoId);
    const savedVideos = savedIds
      .map((vid) => db.videos.find((v) => v.id === vid))
      .filter((v): v is StoredVideo => Boolean(v))
      .filter((v) => viewerCanSeeVideo(v, viewerId))
      .map((v) => enrichVideo(v, viewerId))
      .filter((v): v is VideoItem => v !== null);

    const downloadedIds = isSelf
      ? db.downloads
          .filter((d) => d.userId === user.id)
          .sort((a, b) => b.downloadedAt.localeCompare(a.downloadedAt))
          .map((d) => d.videoId)
      : [];
    const downloadedVideos = downloadedIds
      .map((vid) => db.videos.find((v) => v.id === vid))
      .filter((v): v is StoredVideo => Boolean(v))
      .map((v) => enrichVideo(v, viewerId))
      .filter((v): v is VideoItem => v !== null);

    res.json({
      profile: toPublicUser(user, isSelf),
      isFollowing,
      videos,
      likedVideos,
      savedVideos,
      downloadedVideos,
    });
  });

  // Followers & Following lists
  app.get('/api/users/:handle/followers', optionalAuth, (req: AuthedRequest, res) => {
    const targetHandle = String(req.params.handle || '').replace(/^@/, '').toLowerCase();
    const targetUser = db.users.find((u) => u.handle.toLowerCase() === targetHandle);
    if (!targetUser) {
      res.status(404).json({ error: 'Perfil no encontrado.' });
      return;
    }
    const viewerId = req.userId ?? null;
    const followerIds = db.follows
      .filter((f) => f.followingId === targetUser.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((f) => f.followerId);

    const users = followerIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => ({
        user: toPublicUser(u, false),
        isFollowing: viewerId
          ? db.follows.some((f) => f.followerId === viewerId && f.followingId === u.id)
          : false,
      }));

    res.json({ users });
  });

  app.get('/api/users/:handle/following', optionalAuth, (req: AuthedRequest, res) => {
    const targetHandle = String(req.params.handle || '').replace(/^@/, '').toLowerCase();
    const targetUser = db.users.find((u) => u.handle.toLowerCase() === targetHandle);
    if (!targetUser) {
      res.status(404).json({ error: 'Perfil no encontrado.' });
      return;
    }
    const viewerId = req.userId ?? null;
    const followingIds = db.follows
      .filter((f) => f.followerId === targetUser.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((f) => f.followingId);

    const users = followingIds
      .map((id) => db.users.find((u) => u.id === id))
      .filter((u): u is StoredUser => Boolean(u))
      .map((u) => ({
        user: toPublicUser(u, false),
        isFollowing: viewerId
          ? db.follows.some((f) => f.followerId === viewerId && f.followingId === u.id)
          : false,
      }));

    res.json({ users });
  });

  // Follow toggle
  app.post('/api/users/:id/follow', requireAuth, (req: AuthedRequest, res) => {
    const targetId = String(req.params.id || '');
    const actor = db.users.find((u) => u.id === req.userId);
    const target = db.users.find((u) => u.id === targetId);
    if (!actor || !target) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (actor.id === target.id) {
      res.status(400).json({ error: 'No puedes seguirte a ti mismo.' });
      return;
    }

    const existingIdx = db.follows.findIndex(
      (f) => f.followerId === actor.id && f.followingId === target.id
    );
    let isFollowing = false;

    if (existingIdx >= 0) {
      db.follows.splice(existingIdx, 1);
      if (isOfficialAccount(target)) {
        applyOfficialAccountDefaults(target);
      } else {
        target.followersCount = Math.max(0, target.followersCount - 1);
      }
      actor.followingCount = Math.max(0, actor.followingCount - 1);
      isFollowing = false;

      const activeTargetStream = db.liveStreams.find(
        (s) => s.creatorId === target.id && s.isActive
      );
      if (activeTargetStream && (activeTargetStream.newFollowersCount || 0) > 0) {
        activeTargetStream.newFollowersCount = Math.max(
          0,
          (activeTargetStream.newFollowersCount || 0) - 1
        );
      }
    } else {
      db.follows.push({
        followerId: actor.id,
        followingId: target.id,
        createdAt: new Date().toISOString(),
      });
      if (isOfficialAccount(target)) {
        applyOfficialAccountDefaults(target);
      } else {
        target.followersCount += 1;
      }
      actor.followingCount += 1;
      isFollowing = true;

      const activeTargetStream = db.liveStreams.find(
        (s) => s.creatorId === target.id && s.isActive
      );
      if (activeTargetStream) {
        activeTargetStream.newFollowersCount =
          (activeTargetStream.newFollowersCount || 0) + 1;
      }

      pushNotificationToUser({
        id: crypto.randomUUID(),
        userId: target.id,
        type: 'new_follower',
        actorHandle: actor.handle,
        actorDisplayName: actor.displayName,
        actorAvatarUrl: actor.avatarUrl,
        title: `@${actor.handle} comenzó a seguirte`,
        body: 'Tienes un nuevo seguidor en ViroKlipz.',
        isRead: false,
        createdAt: new Date().toISOString(),
      });

      if (target.followersCount === 2000) {
        pushNotificationToUser({
          id: crypto.randomUUID(),
          userId: target.id,
          type: 'system',
          title: 'Meta de Comunidad alcanzada (+2,000 seguidores)',
          body: 'Tus videos destacados ahora son elegibles para la pestaña Comunidad.',
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
    }

    saveDb();
    res.json({
      isFollowing,
      followersCount: target.followersCount,
      followingCount: actor.followingCount,
    });
  });

  // Global Search (users & videos) + Persistent Search History per user
  app.get('/api/search', optionalAuth, (req: AuthedRequest, res) => {
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const q = rawQ.toLowerCase();
    const viewerId = req.userId ?? null;
    const currentUser = viewerId ? db.users.find((u) => u.id === viewerId) : null;
    const history = Array.isArray(currentUser?.searchHistory) ? currentUser!.searchHistory : [];

    if (!q) {
      res.json({ users: [], videos: [], history });
      return;
    }

    const qHandle = q.replace(/^@/, '');
    const users = db.users
      .filter((u) => {
        if (u.isSuspended) return false;
        return (
          u.handle.toLowerCase().includes(qHandle) ||
          u.displayName.toLowerCase().includes(q) ||
          (u.bio || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 25)
      .map((u) => toPublicUser(u, false));

    const videos = db.videos
      .filter((v) => {
        if (evaluateVideoDistribution(v) === 'dead' || !viewerCanSeeVideo(v, viewerId)) {
          return false;
        }
        const creator = db.users.find((u) => u.id === v.creatorId);
        if (creator?.isSuspended) return false;
        return (
          (v.caption || '').toLowerCase().includes(q) ||
          (v.category || '').toLowerCase().includes(q) ||
          (v.audioTitle || '').toLowerCase().includes(q) ||
          (creator?.handle.toLowerCase().includes(qHandle) ?? false) ||
          (creator?.displayName.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
      .slice(0, 40)
      .map((v) => enrichVideo(v, viewerId))
      .filter((v): v is VideoItem => v !== null);

    res.json({ users, videos, history });
  });

  app.post('/api/search/history', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 80) : '';
    if (!query) {
      res.json({ history: Array.isArray(user.searchHistory) ? user.searchHistory : [] });
      return;
    }
    const prev = Array.isArray(user.searchHistory) ? user.searchHistory : [];
    const next = [
      query,
      ...prev.filter((item) => item.toLowerCase() !== query.toLowerCase()),
    ].slice(0, 25);
    user.searchHistory = next;
    saveDb();
    res.json({ history: next });
  });

  app.delete('/api/search/history', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const targetQuery = typeof req.query.query === 'string' ? req.query.query.trim() : '';
    if (targetQuery) {
      const prev = Array.isArray(user.searchHistory) ? user.searchHistory : [];
      user.searchHistory = prev.filter(
        (item) => item.toLowerCase() !== targetQuery.toLowerCase()
      );
    } else {
      user.searchHistory = [];
    }
    saveDb();
    res.json({ history: user.searchHistory });
  });

  // Feed: Para ti (distributionStage != 'dead', ordered by engagementScore desc then createdAt desc)
  //       Siguiendo (only clips from followed creators, distributionStage != 'dead', newest first)
  app.get('/api/feed', optionalAuth, (req: AuthedRequest, res) => {
    const tab = req.query.tab === 'siguiendo' ? 'siguiendo' : 'para-ti';
    const viewerId = req.userId ?? null;

    let list: StoredVideo[];

    if (tab === 'siguiendo') {
      if (!viewerId) {
        res.json({ videos: [] });
        return;
      }
      const followingIds = new Set(
        db.follows.filter((f) => f.followerId === viewerId).map((f) => f.followingId)
      );
      list = db.videos.filter(
        (v) =>
          followingIds.has(v.creatorId) &&
          evaluateVideoDistribution(v) !== 'dead' &&
          viewerCanSeeVideo(v, viewerId)
      );
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } else {
      list = db.videos.filter(
        (v) => evaluateVideoDistribution(v) !== 'dead' && viewerCanSeeVideo(v, viewerId)
      );
      list.sort((a, b) => {
        const scoreA = getVideoEngagementScore(a);
        const scoreB = getVideoEngagementScore(b);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return b.createdAt.localeCompare(a.createdAt);
      });
    }

    const enriched = list
      .map((v) => enrichVideo(v, viewerId))
      .filter((v): v is VideoItem => v !== null);

    res.json({ videos: enriched });
  });

  // Upload / Publish video (signature check + FFmpeg faststart optimization + optional S3 CDN upload)
  app.post('/api/videos', requireAuth, uploadLimiter, videoUpload.single('video'), async (req: AuthedRequest, res) => {
    const creator = db.users.find((u) => u.id === req.userId);
    if (!creator) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Adjunta o graba un archivo de video válido.' });
      return;
    }
    if (!verifyUploadedFileSignature(req.file.path, 'video')) {
      try {
        fs.unlinkSync(req.file.path);
      } catch {
        // ignore
      }
      res.status(400).json({ error: 'El archivo no corresponde a un formato de video válido.' });
      return;
    }

    const optimized = await optimizeUploadedVideo(req.file.path);
    let remoteUrl: string | null = null;
    if (isCloudStorageConfigured()) {
      try {
        remoteUrl = await uploadToS3IfConfigured(
          optimized.finalPath,
          `videos/${optimized.finalFilename}`,
          optimized.finalMimeType
        );
        if (remoteUrl) {
          try {
            fs.unlinkSync(optimized.finalPath);
          } catch {
            // ignore
          }
        }
      } catch {
        remoteUrl = null;
      }
    }

    const caption =
      typeof req.body?.caption === 'string' && req.body.caption.trim()
        ? req.body.caption.trim().slice(0, 220)
        : 'Nuevo clip en ViroKlipz';
    const audioTitle =
      typeof req.body?.audioTitle === 'string' && req.body.audioTitle.trim()
        ? req.body.audioTitle.trim().slice(0, 80)
        : `Sonido original — @${creator.handle}`;
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim().slice(0, 30)
        : 'Urbano';
    const audienceRaw = req.body?.audience;
    const audience: VideoAudience =
      audienceRaw === 'followers' || audienceRaw === 'fans' ? audienceRaw : 'everyone';
    const durationRaw = Number(req.body?.durationSec);
    const durationSec = Number.isFinite(durationRaw) && durationRaw > 0 ? Math.min(60, Math.round(durationRaw)) : 15;

    const newVideo: StoredVideo = {
      id: crypto.randomUUID(),
      creatorId: creator.id,
      filename: optimized.finalFilename,
      remoteUrl,
      mimeType: optimized.finalMimeType,
      caption,
      audioTitle,
      category,
      durationSec,
      likesCount: 0,
      commentsCount: 0,
      viewsCount: 0,
      replaysCount: 0,
      savesCount: 0,
      sharesCount: 0,
      downloadsCount: 0,
      engagementScore: 0,
      distributionStage: 'testing_20',
      audience,
      allowDownload: true,
      createdAt: new Date().toISOString(),
    };
    db.videos.unshift(newVideo);
    saveDb();

    const enriched = enrichVideo(newVideo, creator.id);
    broadcastAll({ type: 'feed:new', video: enriched });
    res.status(201).json({ video: enriched });
  });

  // Toggle video visibility in feed ("Deja de mostrarlo" / "Mostrar en feed" from Viroklipz Studio)
  app.patch('/api/videos/:id/visibility', requireAuth, (req: AuthedRequest, res) => {
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }
    if (video.creatorId !== req.userId) {
      res.status(403).json({ error: 'Solo el creador puede modificar la visibilidad de este video.' });
      return;
    }
    const visible = Boolean(req.body?.visible);
    video.manuallyStopped = !visible;
    video.distributionStage = visible ? 'testing_20' : 'dead';
    if (visible) {
      evaluateVideoDistribution(video);
    } else {
      video.engagementScore = getVideoEngagementScore(video);
    }
    saveDb();
    res.json({
      ok: true,
      distributionStage: video.distributionStage,
      manuallyStopped: Boolean(video.manuallyStopped),
    });
  });

  // Delete own video
  app.delete('/api/videos/:id', requireAuth, (req: AuthedRequest, res) => {
    const idx = db.videos.findIndex((v) => v.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }
    const video = db.videos[idx];
    if (video.creatorId !== req.userId) {
      res.status(403).json({ error: 'No tienes permiso para eliminar este video.' });
      return;
    }
    const creator = db.users.find((u) => u.id === video.creatorId);
    if (creator) {
      const minLikes = isOfficialAccount(creator) ? OFFICIAL_MIN_LIKES : 0;
      creator.likesReceivedCount = Math.max(minLikes, creator.likesReceivedCount - (video.likesCount || 0));
    }
    db.videos.splice(idx, 1);
    db.comments = db.comments.filter((c) => c.videoId !== video.id);
    db.likes = db.likes.filter((l) => l.videoId !== video.id);
    db.saves = db.saves.filter((s) => s.videoId !== video.id);
    db.downloads = db.downloads.filter((d) => d.videoId !== video.id);
    saveDb();

    const filePath = path.resolve(UPLOADS_DIR, video.filename);
    if (filePath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    res.json({ ok: true, likesReceivedCount: creator?.likesReceivedCount ?? 0 });
  });

  // Toggle Like
  app.post('/api/videos/:id/like', requireAuth, (req: AuthedRequest, res) => {
    const video = db.videos.find((v) => v.id === req.params.id);
    const actor = db.users.find((u) => u.id === req.userId);
    if (!video || !actor) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }
    const creator = db.users.find((u) => u.id === video.creatorId);
    const existingIdx = db.likes.findIndex(
      (l) => l.userId === actor.id && l.videoId === video.id
    );

    let isLiked = false;
    if (existingIdx >= 0) {
      db.likes.splice(existingIdx, 1);
      video.likesCount = Math.max(0, video.likesCount - 1);
      if (creator) {
        if (isOfficialAccount(creator)) {
          applyOfficialAccountDefaults(creator);
        } else {
          creator.likesReceivedCount = Math.max(0, creator.likesReceivedCount - 1);
        }
      }
      isLiked = false;
    } else {
      db.likes.push({
        userId: actor.id,
        videoId: video.id,
        createdAt: new Date().toISOString(),
      });
      video.likesCount += 1;
      if (creator) {
        if (isOfficialAccount(creator)) {
          applyOfficialAccountDefaults(creator);
        } else {
          creator.likesReceivedCount += 1;
        }
      }
      isLiked = true;

      if (creator && creator.id !== actor.id) {
        pushNotificationToUser({
          id: crypto.randomUUID(),
          userId: creator.id,
          type: 'like',
          actorHandle: actor.handle,
          actorDisplayName: actor.displayName,
          actorAvatarUrl: actor.avatarUrl,
          videoId: video.id,
          title: `A @${actor.handle} le gustó tu video`,
          body: video.caption,
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const stage = evaluateVideoDistribution(video);
    saveDb();
    res.json({
      isLiked,
      likesCount: video.likesCount,
      creatorLikesReceivedCount: creator?.likesReceivedCount ?? 0,
      engagementScore: video.engagementScore || 0,
      distributionStage: stage,
    });
  });

  // Toggle Save (Bookmark)
  app.post('/api/videos/:id/save', requireAuth, (req: AuthedRequest, res) => {
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }
    const uid = req.userId!;
    const existingIdx = db.saves.findIndex((s) => s.userId === uid && s.videoId === video.id);
    let isSaved = false;
    if (existingIdx >= 0) {
      db.saves.splice(existingIdx, 1);
      video.savesCount = Math.max(0, (video.savesCount || 0) - 1);
      isSaved = false;
    } else {
      db.saves.push({
        userId: uid,
        videoId: video.id,
        createdAt: new Date().toISOString(),
      });
      video.savesCount = (video.savesCount || 0) + 1;
      isSaved = true;
    }
    const stage = evaluateVideoDistribution(video);
    saveDb();
    pushToUser(uid, { type: 'user:saved-videos', videoId: video.id, isSaved });
    res.json({
      isSaved,
      savesCount: video.savesCount || 0,
      engagementScore: video.engagementScore || 0,
      distributionStage: stage,
    });
  });

  // Increment Share counter & evaluate distribution funnel
  app.post('/api/videos/:id/share', optionalAuth, (req, res) => {
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }
    video.sharesCount = (video.sharesCount || 0) + 1;
    const stage = evaluateVideoDistribution(video);
    saveDb();
    res.json({
      sharesCount: video.sharesCount,
      engagementScore: video.engagementScore || 0,
      distributionStage: stage,
    });
  });

  // Record view or replay for Reels distribution logic
  app.post('/api/videos/:id/view', optionalAuth, (req, res) => {
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }
    const isReplay = Boolean(req.body?.replay);
    if (isReplay) {
      video.replaysCount = (video.replaysCount || 0) + 1;
    } else {
      video.viewsCount = (video.viewsCount || 0) + 1;
      const rawCountry =
        (typeof req.body?.country === 'string' && req.body.country) ||
        (req.headers['cf-ipcountry'] as string | undefined) ||
        (req.headers['x-vercel-ip-country'] as string | undefined) ||
        (req.headers['x-appengine-country'] as string | undefined) ||
        '';
      let countryCode = rawCountry.trim().toUpperCase().slice(0, 2);
      if (!/^[A-Z]{2}$/.test(countryCode)) {
        const lang = String(req.headers['accept-language'] || '').split(',')[0] || '';
        const match = lang.match(/[-_]([A-Za-z]{2})\b/);
        countryCode = match ? match[1].toUpperCase() : '';
      }
      if (/^[A-Z]{2}$/.test(countryCode) && countryCode !== 'ZZ') {
        if (!video.countryViews) video.countryViews = {};
        video.countryViews[countryCode] = (video.countryViews[countryCode] || 0) + 1;
      }
    }
    const stage = evaluateVideoDistribution(video);
    saveDb();
    res.json({
      viewsCount: video.viewsCount,
      replaysCount: video.replaysCount || 0,
      savesCount: video.savesCount || 0,
      sharesCount: video.sharesCount || 0,
      engagementScore: video.engagementScore || 0,
      distributionStage: stage,
    });
  });

  // Comments
  app.get('/api/videos/:id/comments', (req, res) => {
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }
    const comments = db.comments
      .filter((c) => c.videoId === video.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json({ comments });
  });

  app.post('/api/videos/:id/comments', requireAuth, (req: AuthedRequest, res) => {
    const video = db.videos.find((v) => v.id === req.params.id);
    const actor = db.users.find((u) => u.id === req.userId);
    if (!video || !actor) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 300) : '';
    if (!body) {
      res.status(400).json({ error: 'Escribe un comentario antes de enviar.' });
      return;
    }

    const comment: CommentItem = {
      id: crypto.randomUUID(),
      videoId: video.id,
      userId: actor.id,
      authorHandle: actor.handle,
      authorDisplayName: actor.displayName,
      authorAvatarUrl: actor.avatarUrl,
      body,
      createdAt: new Date().toISOString(),
    };
    db.comments.unshift(comment);
    video.commentsCount += 1;
    evaluateVideoDistribution(video);

    if (video.creatorId !== actor.id) {
      pushNotificationToUser({
        id: crypto.randomUUID(),
        userId: video.creatorId,
        type: 'comment',
        actorHandle: actor.handle,
        actorDisplayName: actor.displayName,
        actorAvatarUrl: actor.avatarUrl,
        videoId: video.id,
        title: `@${actor.handle} comentó en tu clip`,
        body,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    } else {
      saveDb();
    }

    res.status(201).json({ comment, commentsCount: video.commentsCount });
  });

  // Direct download endpoint (supports Mux Static Renditions high.mp4 + local UPLOADS_DIR MP4)
  app.get('/api/videos/:id/download', optionalAuth, (req: AuthedRequest, res) => {
    const video = db.videos.find((v) => v.id === req.params.id);
    if (!video) {
      res.status(404).json({ error: 'Video no encontrado.' });
      return;
    }

    const detectedMuxMatch = (video.remoteUrl || '').match(
      /stream\.mux\.com\/([A-Za-z0-9_-]+)(?:\.m3u8|\/|$)/i
    );
    const muxPlaybackId = video.muxPlaybackId || (detectedMuxMatch ? detectedMuxMatch[1] : null);
    const muxStaticUrl = muxPlaybackId
      ? `https://stream.mux.com/${encodeURIComponent(muxPlaybackId)}/high.mp4`
      : null;

    const recordOnly = req.query.recordOnly === '1';
    const resolved = path.resolve(UPLOADS_DIR, video.filename);
    const hasLocalFile = resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved);

    if (!recordOnly && !muxStaticUrl && !hasLocalFile) {
      res.status(404).json({ error: 'Archivo de video no disponible.' });
      return;
    }

    video.downloadsCount = (video.downloadsCount || 0) + 1;
    evaluateVideoDistribution(video);
    if (req.userId) {
      const exists = db.downloads.some(
        (d) => d.userId === req.userId && d.videoId === video.id
      );
      if (!exists) {
        db.downloads.unshift({
          userId: req.userId,
          videoId: video.id,
          downloadedAt: new Date().toISOString(),
        });
      }
    }
    saveDb();

    if (recordOnly) {
      res.json({
        ok: true,
        downloadsCount: video.downloadsCount,
        downloadUrl: muxStaticUrl || `/api/videos/${encodeURIComponent(video.id)}/download`,
      });
      return;
    }

    if (muxStaticUrl) {
      res.redirect(302, muxStaticUrl);
      return;
    }

    const ext = path.extname(video.filename) || '.mp4';
    res.download(resolved, `viroklipz-${video.id.slice(0, 8)}${ext}`);
  });

  // Community (Explore: grouped hashtag sections + all Para ti clips; Elite: > 2,000 followers)
  app.get('/api/comunidad/destacados', optionalAuth, (req: AuthedRequest, res) => {
    const tab = req.query.tab === 'elite' ? 'elite' : 'explore';
    const rawTagFilter = typeof req.query.tag === 'string' ? req.query.tag.trim().toLowerCase() : '';
    const tagFilter = rawTagFilter
      ? rawTagFilter.startsWith('#')
        ? rawTagFilter
        : `#${rawTagFilter}`
      : '';
    const viewerId = req.userId ?? null;

    const extractTags = (caption: string): string[] => {
      const matches = caption.match(/#[a-zA-Z0-9_áéíóúñÁÉÍÓÚÑ]+/g) || [];
      return Array.from(new Set(matches.map((t) => t.toLowerCase())));
    };

    let list = db.videos.filter(
      (v) => evaluateVideoDistribution(v) !== 'dead' && viewerCanSeeVideo(v, viewerId)
    );
    if (tab === 'elite') {
      const eliteCreatorIds = new Set(
        db.users.filter((u) => u.followersCount > 2000).map((u) => u.id)
      );
      list = list.filter((v) => eliteCreatorIds.has(v.creatorId));
      list.sort((a, b) => b.likesCount - a.likesCount || b.createdAt.localeCompare(a.createdAt));
      const videos = list
        .map((v) => enrichVideo(v, viewerId))
        .filter((v): v is VideoItem => v !== null);
      return res.json({ videos });
    }

    list.sort((a, b) => {
      const scoreA = getVideoEngagementScore(a);
      const scoreB = getVideoEngagementScore(b);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.createdAt.localeCompare(a.createdAt);
    });

    const enrichedAll = list
      .map((v) => enrichVideo(v, viewerId))
      .filter((v): v is VideoItem => v !== null);

    if (tagFilter) {
      const directMatches = enrichedAll.filter((v) =>
        extractTags(v.caption).includes(tagFilter)
      );
      let tagVideos = directMatches;
      if (tagVideos.length === 0) {
        if (tagFilter === '#parati') {
          tagVideos = enrichedAll;
        } else if (tagFilter === '#viral') {
          tagVideos = [...enrichedAll].sort(
            (a, b) =>
              b.viewsCount +
              b.likesCount * 3 +
              b.commentsCount * 2 -
              (a.viewsCount + a.likesCount * 3 + a.commentsCount * 2)
          );
        } else if (tagFilter === '#viroklipz') {
          tagVideos = [...enrichedAll].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        } else if (tagFilter === '#sigueme') {
          tagVideos = [...enrichedAll].sort(
            (a, b) => a.creator.followersCount - b.creator.followersCount || b.createdAt.localeCompare(a.createdAt)
          );
        }
      }
      return res.json({ videos: tagVideos });
    }

    const coreTags = ['#parati', '#viral', '#viroklipz', '#sigueme'];
    const tagBuckets = new Map<string, VideoItem[]>();
    for (const v of enrichedAll) {
      for (const t of extractTags(v.caption)) {
        const arr = tagBuckets.get(t) || [];
        arr.push(v);
        tagBuckets.set(t, arr);
      }
    }

    const buildSection = (tag: string, fallbackList: VideoItem[]) => {
      const explicit = tagBuckets.get(tag) || [];
      const seen = new Set(explicit.map((v) => v.id));
      const merged = [...explicit];
      for (const candidate of fallbackList) {
        if (!seen.has(candidate.id)) {
          seen.add(candidate.id);
          merged.push(candidate);
        }
      }
      return {
        tag,
        totalCount: explicit.length > 0 ? explicit.length : fallbackList.length,
        videos: merged.slice(0, 9),
      };
    };

    const byViralScore = [...enrichedAll].sort(
      (a, b) =>
        b.viewsCount +
        b.likesCount * 3 +
        b.commentsCount * 2 -
        (a.viewsCount + a.likesCount * 3 + a.commentsCount * 2)
    );
    const byNewest = [...enrichedAll].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const byCommunityGrowth = [...enrichedAll].sort(
      (a, b) => a.creator.followersCount - b.creator.followersCount || b.createdAt.localeCompare(a.createdAt)
    );

    const sections = [
      buildSection('#parati', enrichedAll),
      buildSection('#viral', byViralScore),
      buildSection('#viroklipz', byNewest),
      buildSection('#sigueme', byCommunityGrowth),
    ];

    const extraTags = Array.from(tagBuckets.entries())
      .filter(([tag]) => !coreTags.includes(tag))
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 6);

    for (const [tag, tagVideos] of extraTags) {
      sections.push({
        tag,
        totalCount: tagVideos.length,
        videos: tagVideos.slice(0, 9),
      });
    }

    res.json({ videos: enrichedAll, sections });
  });

  const MIN_LIVE_FOLLOWERS = 1000;

  const DEFAULT_LIVE_SETTINGS: LiveSettings = {
    audience: 'everyone',
    resolution: '720',
    welcomeBanner: '',
    audienceFavorites: false,
    vipDonorAlert: false,
    battleOpponentId: null,
    battleOpponentHandle: null,
    battleOpponentDisplayName: null,
  };

  function sanitizeLiveSettings(
    raw: Partial<LiveSettings> | undefined,
    fallback: LiveSettings = DEFAULT_LIVE_SETTINGS
  ): LiveSettings {
    const audience: LiveAudience =
      raw?.audience === 'followers' || raw?.audience === 'followers_superfan'
        ? raw.audience
        : raw?.audience === 'everyone'
        ? 'everyone'
        : fallback.audience;

    const resolution: LiveResolution =
      raw?.resolution === '1080'
        ? '1080'
        : raw?.resolution === '720'
        ? '720'
        : fallback.resolution;

    const welcomeBanner =
      typeof raw?.welcomeBanner === 'string'
        ? raw.welcomeBanner.trim().slice(0, 200)
        : fallback.welcomeBanner;

    const audienceFavorites =
      typeof raw?.audienceFavorites === 'boolean'
        ? raw.audienceFavorites
        : fallback.audienceFavorites;

    const vipDonorAlert =
      typeof raw?.vipDonorAlert === 'boolean'
        ? raw.vipDonorAlert
        : fallback.vipDonorAlert;

    let battleOpponentId: string | null = fallback.battleOpponentId;
    let battleOpponentHandle: string | null = fallback.battleOpponentHandle;
    let battleOpponentDisplayName: string | null = fallback.battleOpponentDisplayName;

    if (raw && 'battleOpponentId' in raw) {
      if (typeof raw.battleOpponentId === 'string' && raw.battleOpponentId.trim()) {
        const opponent = db.users.find((u) => u.id === raw.battleOpponentId);
        if (opponent) {
          battleOpponentId = opponent.id;
          battleOpponentHandle = opponent.handle;
          battleOpponentDisplayName = opponent.displayName;
        } else {
          battleOpponentId = null;
          battleOpponentHandle = null;
          battleOpponentDisplayName = null;
        }
      } else {
        battleOpponentId = null;
        battleOpponentHandle = null;
        battleOpponentDisplayName = null;
      }
    }

    const fanClubTitle =
      typeof raw?.fanClubTitle === 'string'
        ? raw.fanClubTitle.trim().slice(0, 40)
        : fallback.fanClubTitle ?? '';

    const fanClubPerk =
      typeof raw?.fanClubPerk === 'string'
        ? raw.fanClubPerk.trim().slice(0, 120)
        : fallback.fanClubPerk ?? '';

    return {
      audience,
      resolution,
      welcomeBanner,
      audienceFavorites,
      vipDonorAlert,
      ...(fanClubTitle ? { fanClubTitle } : {}),
      ...(fanClubPerk ? { fanClubPerk } : {}),
      battleOpponentId,
      battleOpponentHandle,
      battleOpponentDisplayName,
    };
  }

  function viewerCanSeeStream(s: StoredLiveStream, viewerId: string | null): boolean {
    const audience = s.audience || 'everyone';
    if (audience === 'everyone') return true;
    if (!viewerId) return false;
    if (s.creatorId === viewerId) return true;
    const isFollower = db.follows.some(
      (f) => f.followerId === viewerId && f.followingId === s.creatorId
    );
    if (audience === 'followers') return isFollower;
    // followers_superfan: followers or superfans (engaged with creator's videos)
    if (isFollower) return true;
    const creatorVideoIds = new Set(
      db.videos.filter((v) => v.creatorId === s.creatorId).map((v) => v.id)
    );
    return (
      db.likes.some((l) => l.userId === viewerId && creatorVideoIds.has(l.videoId)) ||
      db.comments.some((c) => c.userId === viewerId && creatorVideoIds.has(c.videoId))
    );
  }

  function formatLiveStreamItem(
    s: StoredLiveStream,
    creator: StoredUser,
    viewerId?: string | null
  ): LiveStreamItem {
    return {
      id: s.id,
      creatorId: s.creatorId,
      creator: toPublicUser(creator),
      title: s.title || '',
      liveTitle: s.title || '',
      playbackUrl: s.playbackUrl ?? null,
      category: s.category,
      gameCategory: s.gameCategory ?? null,
      viewerCount: getStreamViewerCount(s.id),
      likesCount: s.likesCount || 0,
      isActive: s.isActive,
      startedAt: s.startedAt,
      chatMessages: s.chatMessages.slice(-40),
      donors: getSortedSupporters(s.donors),
      favorites: getSortedSupporters(s.favorites),
      audience: s.audience || 'everyone',
      resolution: s.resolution || '720',
      welcomeBanner: s.welcomeBanner || '',
      audienceFavorites: Boolean(s.audienceFavorites),
      vipDonorAlert: Boolean(s.vipDonorAlert),
      commentsDisabled: Boolean(s.commentsDisabled),
      giftsDisabled: Boolean(s.giftsDisabled),
      showAboutMe: s.showAboutMe !== false,
      allowHighlights: Boolean(s.allowHighlights),
      campaignTitle: s.campaignTitle || '',
      campaignTarget: s.campaignTarget || 0,
      isFollowing: viewerId
        ? db.follows.some((f) => f.followerId === viewerId && f.followingId === s.creatorId)
        : false,
      battleOpponentId: s.battleOpponentId ?? null,
      battleOpponentHandle: s.battleOpponentHandle ?? null,
      battleOpponentDisplayName: s.battleOpponentDisplayName ?? null,
      battleId: s.battleId ?? null,
      battleState: s.battleState ?? null,
      creatorDailyRank: getCreatorDailyRank(s.creatorId).rank,
      creatorDailyPoints: getCreatorDailyRank(s.creatorId).points,
    };
  }

  // Live Streams
  app.get('/api/live/daily-rankings', optionalAuth, (req: AuthedRequest, res) => {
    const date = getTodayRankingKey();
    const week = getCurrentWeekRankingKey();
    const nextResetAt = getNextUtcMidnightIso();
    const fullCreatorRankings = getDailyRankingList(date);
    const fullDonorRankings = getWeeklyDonorRankingList(week);
    const targetCreatorId =
      typeof req.query.creatorId === 'string' && req.query.creatorId.trim()
        ? req.query.creatorId.trim()
        : req.userId ?? '';
    const creatorRank = targetCreatorId
      ? buildLeaderboardRankSummary(fullCreatorRankings, targetCreatorId)
      : null;
    const viewerDonorRank = req.userId
      ? buildLeaderboardRankSummary(fullDonorRankings, req.userId)
      : buildLeaderboardRankSummary(fullDonorRankings, '');
    res.json({
      date,
      week,
      nextResetAt,
      rankings: fullCreatorRankings.slice(0, 10),
      donorRankings: fullDonorRankings.slice(0, 10),
      creatorRank,
      viewerDonorRank,
    });
  });

  app.get('/api/live/active', optionalAuth, (req: AuthedRequest, res) => {
    const viewerId = req.userId ?? null;
    const active: LiveStreamItem[] = db.liveStreams
      .filter((s) => s.isActive && viewerCanSeeStream(s, viewerId))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .map((s) => {
        const creator = db.users.find((u) => u.id === s.creatorId);
        if (!creator) return null;
        return formatLiveStreamItem(s, creator, viewerId);
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);

    res.json({ streams: active });
  });

  app.get('/api/live/settings', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const settings = sanitizeLiveSettings(user.liveSettings, DEFAULT_LIVE_SETTINGS);
    res.json({ settings });
  });

  app.put('/api/live/settings', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    if (user.followersCount < MIN_LIVE_FOLLOWERS) {
      res.status(403).json({
        error: `Necesitas al menos ${MIN_LIVE_FOLLOWERS.toLocaleString('es-ES')} seguidores para configurar y hacer transmisiones en vivo.`,
      });
      return;
    }
    const current = sanitizeLiveSettings(user.liveSettings, DEFAULT_LIVE_SETTINGS);
    const updated = sanitizeLiveSettings(req.body as Partial<LiveSettings>, current);
    user.liveSettings = updated;
    saveDb();
    res.json({ settings: updated });
  });

  app.get('/api/live/battle-users', requireAuth, (req: AuthedRequest, res) => {
    const query =
      typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const activeStreamByCreator = new Map<string, StoredLiveStream>();
    for (const s of db.liveStreams) {
      if (s.isActive) {
        activeStreamByCreator.set(s.creatorId, s);
      }
    }
    const followingSet = new Set(
      db.follows.filter((f) => f.followerId === req.userId).map((f) => f.followingId)
    );

    const allMatched: LiveBattleCandidate[] = db.users
      .filter((u) => u.id !== req.userId)
      .filter((u) => {
        if (!query) return true;
        return (
          u.handle.toLowerCase().includes(query) ||
          u.displayName.toLowerCase().includes(query)
        );
      })
      .map((u) => {
        const activeStream = activeStreamByCreator.get(u.id);
        const levelInfo = getLiveLevelFromXp(u.liveXp || 0);
        return {
          id: u.id,
          handle: u.handle,
          displayName: u.displayName,
          avatarUrl: u.avatarUrl,
          followersCount: u.followersCount,
          isLiveNow: Boolean(activeStream),
          isFollowing: followingSet.has(u.id),
          liveLevel: levelInfo.level,
          liveTitle: activeStream ? activeStream.title : null,
          liveViewersCount: activeStream ? getStreamViewerCount(activeStream.id) : 0,
          streamId: activeStream ? activeStream.id : null,
        };
      })
      .sort((a, b) => {
        const aLive = a.isLiveNow ? 1 : 0;
        const bLive = b.isLiveNow ? 1 : 0;
        if (bLive !== aLive) return bLive - aLive;
        const aFol = a.isFollowing ? 1 : 0;
        const bFol = b.isFollowing ? 1 : 0;
        if (bFol !== aFol) return bFol - aFol;
        if ((b.liveLevel || 0) !== (a.liveLevel || 0)) {
          return (b.liveLevel || 0) - (a.liveLevel || 0);
        }
        return b.followersCount - a.followersCount;
      });

    const liveUsers = allMatched.filter((u) => u.isLiveNow).slice(0, 50);
    const followingUsers = allMatched.filter((u) => u.isFollowing).slice(0, 100);

    const users = query
      ? allMatched.slice(0, 40)
      : allMatched.filter((u) => u.isLiveNow || u.isFollowing).slice(0, 60);

    res.json({ users, liveUsers, followingUsers });
  });

  app.post('/api/live/start', requireAuth, (req: AuthedRequest, res) => {
    const creator = db.users.find((u) => u.id === req.userId);
    if (!creator) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }

    if (creator.followersCount < MIN_LIVE_FOLLOWERS) {
      res.status(403).json({
        error: `Necesitas al menos ${MIN_LIVE_FOLLOWERS.toLocaleString('es-ES')} seguidores para iniciar una transmisión en vivo.`,
      });
      return;
    }

    // End any previous active stream by this creator
    for (const s of db.liveStreams) {
      if (s.creatorId === creator.id && s.isActive) {
        s.isActive = false;
        s.endedAt = new Date().toISOString();
        broadcastToStream(s.id, { type: 'live:ended', streamId: s.id });
      }
    }

    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim().slice(0, 60)
        : typeof req.body?.liveTitle === 'string' && req.body.liveTitle.trim()
        ? req.body.liveTitle.trim().slice(0, 60)
        : '';
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim().slice(0, 30)
        : 'Música';

    const rawGameCategory =
      typeof req.body?.gameCategory === 'string' && req.body.gameCategory.trim()
        ? req.body.gameCategory.trim().slice(0, 40)
        : null;

    const rawPlaybackUrl =
      typeof req.body?.playbackUrl === 'string' && req.body.playbackUrl.trim()
        ? req.body.playbackUrl.trim().slice(0, 500)
        : typeof req.body?.muxPlaybackId === 'string' && req.body.muxPlaybackId.trim()
        ? `https://stream.mux.com/${req.body.muxPlaybackId.trim()}.m3u8`
        : creator.studioIngest?.playbackUrl || null;

    const savedDefaults = sanitizeLiveSettings(creator.liveSettings, DEFAULT_LIVE_SETTINGS);
    const liveSettings = sanitizeLiveSettings(req.body as Partial<LiveSettings>, savedDefaults);
    creator.liveSettings = liveSettings;

    const stream: StoredLiveStream = {
      id: crypto.randomUUID(),
      creatorId: creator.id,
      title,
      playbackUrl: rawPlaybackUrl,
      category: rawGameCategory || category,
      ...(rawGameCategory ? { gameCategory: rawGameCategory } : {}),
      isActive: true,
      startedAt: new Date().toISOString(),
      peakViewers: 0,
      donorIds: [],
      newFollowersCount: 0,
      chatMessages: [],
      ...liveSettings,
    };
    db.liveStreams.unshift(stream);
    if (creator.studioIngest) {
      creator.studioIngest = {
        ...creator.studioIngest,
        activeStreamId: stream.id,
        updatedAt: new Date().toISOString(),
      };
    }
    addDailyRankingPoints(creator.id, 0);
    saveDb();

    const item = formatLiveStreamItem(stream, creator);
    item.viewerCount = 0;

    broadcastAll({ type: 'live:started', stream: item });

    // Notify followers via Web Push & in-app notifications
    const followerIds = db.follows
      .filter((f) => f.followingId === creator.id)
      .map((f) => f.followerId)
      .slice(0, 150);
    for (const fid of followerIds) {
      pushNotificationToUser({
        id: crypto.randomUUID(),
        userId: fid,
        type: 'system',
        actorHandle: creator.handle,
        actorDisplayName: creator.displayName,
        actorAvatarUrl: creator.avatarUrl,
        title: `🔴 ${creator.displayName} inició un LIVE`,
        body: stream.title || '¡Entra ahora a ver la transmisión!',
        isRead: false,
        createdAt: stream.startedAt,
      });
    }

    res.status(201).json({ stream: item });
  });

  // LIVE Studio (PC / OBS / Mux) RTMP URL + Stream Key Provisioning & Status
  app.post('/api/live/studio/keys', requireAuth, async (req: AuthedRequest, res) => {
    const creator = db.users.find((u) => u.id === req.userId);
    if (!creator) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }

    const regenerate = Boolean(req.body?.regenerate);
    const muxTokenId = process.env.MUX_TOKEN_ID?.trim() || '';
    const muxTokenSecret = process.env.MUX_TOKEN_SECRET?.trim() || '';
    const muxConfigured = Boolean(muxTokenId && muxTokenSecret);
    const nowIso = new Date().toISOString();

    if (creator.studioIngest && !regenerate) {
      const activeStream = db.liveStreams.find(
        (s) => s.creatorId === creator.id && s.isActive
      );
      res.json({
        credentials: {
          ...creator.studioIngest,
          muxConfigured,
          activeStreamId: activeStream?.id ?? creator.studioIngest.activeStreamId ?? null,
        },
      });
      return;
    }

    if (muxConfigured) {
      try {
        const basicAuth = Buffer.from(`${muxTokenId}:${muxTokenSecret}`).toString('base64');
        const muxRes = await fetch('https://api.mux.com/video/v1/live-streams', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            playback_policy: ['public'],
            new_asset_settings: { playback_policy: ['public'] },
            reconnect_window: 60,
            latency_mode: 'low',
          }),
        });
        if (muxRes.ok) {
          const muxJson = (await muxRes.json()) as {
            data?: {
              id?: string;
              stream_key?: string;
              status?: string;
              playback_ids?: Array<{ id?: string }>;
            };
          };
          const muxData = muxJson.data;
          if (muxData?.id && muxData?.stream_key) {
            const playbackId = muxData.playback_ids?.[0]?.id || null;
            const playbackUrl = playbackId
              ? `https://stream.mux.com/${playbackId}.m3u8`
              : null;
            const creds: LiveStudioIngestCredentials = {
              rtmpUrl: 'rtmps://global-live.mux.com:443/app',
              streamKey: muxData.stream_key,
              muxLiveStreamId: muxData.id,
              playbackId,
              playbackUrl,
              status: muxData.status === 'active' ? 'active' : 'waiting',
              muxConfigured: true,
              activeStreamId: null,
              updatedAt: nowIso,
            };
            creator.studioIngest = creds;
            saveDb();
            res.json({ credentials: creds });
            return;
          }
        }
      } catch {
        // Fallback cleanly to generated local RTMP ingest credentials below
      }
    }

    const safeHandle = creator.handle.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 14) || 'creator';
    const creds: LiveStudioIngestCredentials = {
      rtmpUrl: 'rtmps://live.viroklipz.app:443/live',
      streamKey: `vk_live_${safeHandle}_${crypto.randomBytes(10).toString('hex')}`,
      muxLiveStreamId: null,
      playbackId: null,
      playbackUrl: null,
      status: 'waiting',
      muxConfigured,
      activeStreamId: null,
      updatedAt: nowIso,
    };
    creator.studioIngest = creds;
    saveDb();
    res.json({ credentials: creds });
  });

  app.get('/api/live/studio/status', requireAuth, async (req: AuthedRequest, res) => {
    const creator = db.users.find((u) => u.id === req.userId);
    if (!creator) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }

    const muxTokenId = process.env.MUX_TOKEN_ID?.trim() || '';
    const muxTokenSecret = process.env.MUX_TOKEN_SECRET?.trim() || '';
    if (creator.studioIngest?.muxLiveStreamId && muxTokenId && muxTokenSecret) {
      try {
        const basicAuth = Buffer.from(`${muxTokenId}:${muxTokenSecret}`).toString('base64');
        const muxRes = await fetch(
          `https://api.mux.com/video/v1/live-streams/${encodeURIComponent(
            creator.studioIngest.muxLiveStreamId
          )}`,
          {
            headers: { Authorization: `Basic ${basicAuth}` },
          }
        );
        if (muxRes.ok) {
          const muxJson = (await muxRes.json()) as {
            data?: { status?: string; playback_ids?: Array<{ id?: string }> };
          };
          const nextStatus: 'waiting' | 'active' =
            muxJson.data?.status === 'active' ? 'active' : 'waiting';
          const pbId = muxJson.data?.playback_ids?.[0]?.id || creator.studioIngest.playbackId;
          const pbUrl = pbId ? `https://stream.mux.com/${pbId}.m3u8` : null;
          if (creator.studioIngest.status !== nextStatus) {
            creator.studioIngest = {
              ...creator.studioIngest,
              status: nextStatus,
              ...(pbId ? { playbackId: pbId } : {}),
              playbackUrl: pbUrl,
              updatedAt: new Date().toISOString(),
            };
            saveDb();
          }
        }
      } catch {
        // ignore transient network check
      }
    }

    const activeStream = db.liveStreams.find((s) => s.creatorId === creator.id && s.isActive);
    res.json({
      status: creator.studioIngest?.status === 'active' || activeStream ? 'active' : 'waiting',
      activeStreamId: activeStream?.id ?? creator.studioIngest?.activeStreamId ?? null,
      playbackUrl: creator.studioIngest?.playbackUrl ?? activeStream?.playbackUrl ?? null,
      updatedAt: creator.studioIngest?.updatedAt ?? null,
    });
  });

  // WebRTC ICE/TURN configuration for mobile NAT traversal
  app.get('/api/live/ice-config', async (_req, res) => {
    res.json(await resolveLiveIceConfig());
  });

  app.patch('/api/live/:id/battle', requireAuth, (req: AuthedRequest, res) => {
    const stream = db.liveStreams.find((s) => s.id === req.params.id && s.isActive);
    if (!stream) {
      res.status(404).json({ error: 'Transmisión no encontrada.' });
      return;
    }
    if (stream.creatorId !== req.userId) {
      res.status(403).json({ error: 'Solo el anfitrión puede invitar a co-transmitir.' });
      return;
    }
    const opponentId =
      typeof req.body?.opponentId === 'string' && req.body.opponentId.trim()
        ? req.body.opponentId.trim()
        : null;
    if (!opponentId) {
      stream.battleOpponentId = null;
      stream.battleOpponentHandle = null;
      stream.battleOpponentDisplayName = null;
      stream.battleId = null;
      stream.battleState = null;
    } else {
      const opponent = db.users.find((u) => u.id === opponentId && u.id !== req.userId);
      if (!opponent) {
        res.status(404).json({ error: 'Creador invitado no encontrado.' });
        return;
      }
      const durationSec =
        Number(req.body?.durationSeconds) === 300 ? 300 : 180;
      const nextBattle = createBattleState(stream.creatorId, opponent.id, durationSec, 'ACTIVE');
      stream.battleOpponentId = opponent.id;
      stream.battleOpponentHandle = opponent.handle;
      stream.battleOpponentDisplayName = opponent.displayName;
      stream.battleId = nextBattle.battleId;
      stream.battleState = nextBattle;
    }
    saveDb();
    const creator = db.users.find((u) => u.id === stream.creatorId);
    const updatedItem = creator ? formatLiveStreamItem(stream, creator) : null;
    broadcastAll({
      type: 'live:battle-updated',
      streamId: stream.id,
      battleOpponentId: stream.battleOpponentId ?? null,
      battleOpponentHandle: stream.battleOpponentHandle ?? null,
      battleOpponentDisplayName: stream.battleOpponentDisplayName ?? null,
      battleId: stream.battleId ?? null,
      battleState: stream.battleState ?? null,
    });
    res.json({ ok: true, stream: updatedItem });
  });

  app.post('/api/live/:id/battle/start', requireAuth, (req: AuthedRequest, res) => {
    const stream = db.liveStreams.find((s) => s.id === req.params.id && s.isActive);
    if (!stream) {
      res.status(404).json({ error: 'Transmisión no encontrada.' });
      return;
    }
    if (stream.creatorId !== req.userId) {
      res.status(403).json({ error: 'Solo el anfitrión puede iniciar la batalla PK.' });
      return;
    }
    if (!stream.battleOpponentId) {
      res.status(400).json({ error: 'Invita primero a un creador para iniciar una batalla PK.' });
      return;
    }
    const rawDuration = Number(req.body?.durationSeconds);
    const durationSeconds = rawDuration === 300 ? 300 : 180;
    const nextBattle = createBattleState(
      stream.creatorId,
      stream.battleOpponentId,
      durationSeconds,
      'ACTIVE'
    );
    stream.battleId = nextBattle.battleId;
    stream.battleState = nextBattle;
    saveDb();
    const creator = db.users.find((u) => u.id === stream.creatorId);
    const updatedItem = creator ? formatLiveStreamItem(stream, creator) : null;
    broadcastAll({
      type: 'live:battle-state',
      streamId: stream.id,
      battleId: stream.battleId,
      battleState: stream.battleState,
    });
    res.json({ ok: true, stream: updatedItem, battleState: stream.battleState });
  });

  app.post('/api/live/:id/battle/end', requireAuth, (req: AuthedRequest, res) => {
    const stream = db.liveStreams.find((s) => s.id === req.params.id && s.isActive);
    if (!stream) {
      res.status(404).json({ error: 'Transmisión no encontrada.' });
      return;
    }
    if (stream.creatorId !== req.userId && stream.battleOpponentId !== req.userId) {
      res.status(403).json({ error: 'No autorizado para finalizar esta batalla.' });
      return;
    }
    if (stream.battleState) {
      stream.battleState.status = 'ENDED';
      stream.battleState.endTime = new Date().toISOString();
      stream.battleState.winnerCreatorId = resolveBattleWinnerId(stream.battleState);
      saveDb();
      broadcastAll({
        type: 'live:battle-state',
        streamId: stream.id,
        battleId: stream.battleId ?? stream.battleState.battleId,
        battleState: stream.battleState,
      });
    }
    const creator = db.users.find((u) => u.id === stream.creatorId);
    const updatedItem = creator ? formatLiveStreamItem(stream, creator) : null;
    res.json({ ok: true, stream: updatedItem, battleState: stream.battleState ?? null });
  });

  app.post('/api/live/:id/battle/multiplier', requireAuth, (req: AuthedRequest, res) => {
    const stream = db.liveStreams.find((s) => s.id === req.params.id && s.isActive);
    if (!stream) {
      res.status(404).json({ error: 'Transmisión no encontrada.' });
      return;
    }
    if (stream.creatorId !== req.userId && stream.battleOpponentId !== req.userId) {
      res.status(403).json({ error: 'Solo los participantes pueden cambiar el multiplicador PK.' });
      return;
    }
    if (!stream.battleState || stream.battleState.status !== 'ACTIVE') {
      res.status(400).json({ error: 'La batalla PK debe estar activa para activar x3 puntos.' });
      return;
    }
    const nextMult = Number(req.body?.multiplier) === 3 ? 3 : 1;
    stream.battleState.multiplier = nextMult;
    saveDb();
    broadcastAll({
      type: 'live:battle-state',
      streamId: stream.id,
      battleId: stream.battleId ?? stream.battleState.battleId,
      battleState: stream.battleState,
    });
    res.json({ ok: true, battleState: stream.battleState });
  });

  app.get('/api/live/battle-invites', requireAuth, (req: AuthedRequest, res) => {
    if (!Array.isArray(db.battleInvites)) db.battleInvites = [];
    const incoming = db.battleInvites
      .filter((inv) => inv.toUserId === req.userId && inv.status === 'pending')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const outgoing = db.battleInvites
      .filter((inv) => inv.fromUserId === req.userId)
      .slice(0, 30);
    res.json({ incoming, outgoing });
  });

  app.post('/api/live/battle-invites', requireAuth, (req: AuthedRequest, res) => {
    const sender = db.users.find((u) => u.id === req.userId);
    if (!sender) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const targetUserId =
      typeof req.body?.targetUserId === 'string' ? req.body.targetUserId.trim() : '';
    const target = db.users.find((u) => u.id === targetUserId && u.id !== sender.id);
    if (!target) {
      res.status(404).json({ error: 'Usuario destinatario no encontrado.' });
      return;
    }

    if (!Array.isArray(db.battleInvites)) db.battleInvites = [];
    // Mark any prior pending invite between same pair as replaced/declined
    for (const old of db.battleInvites) {
      if (old.fromUserId === sender.id && old.toUserId === target.id && old.status === 'pending') {
        old.status = 'declined';
        old.respondedAt = new Date().toISOString();
      }
    }

    const senderActiveStream = db.liveStreams.find((s) => s.creatorId === sender.id && s.isActive);
    const targetActiveStream = db.liveStreams.find((s) => s.creatorId === target.id && s.isActive);
    const message =
      typeof req.body?.message === 'string' && req.body.message.trim()
        ? req.body.message.trim().slice(0, 180)
        : `¿Deseas hacer una batalla en LIVE con @${sender.handle}?`;

    const invite: LiveBattleInvite = {
      id: crypto.randomUUID(),
      fromUserId: sender.id,
      fromHandle: sender.handle,
      fromDisplayName: sender.displayName,
      fromAvatarUrl: sender.avatarUrl,
      fromStreamId: senderActiveStream?.id ?? null,
      toUserId: target.id,
      toHandle: target.handle,
      toDisplayName: target.displayName,
      toStreamId:
        (typeof req.body?.streamId === 'string' && req.body.streamId.trim()) ||
        targetActiveStream?.id ||
        null,
      message,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };

    db.battleInvites.unshift(invite);
    if (db.battleInvites.length > 200) {
      db.battleInvites = db.battleInvites.slice(0, 200);
    }

    const dm: DirectMessage = {
      id: crypto.randomUUID(),
      senderId: sender.id,
      recipientId: target.id,
      senderHandle: sender.handle,
      senderDisplayName: sender.displayName,
      body: `⚔️ Solicitud de batalla LIVE: ${message}`,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    db.directMessages.push(dm);
    if (db.directMessages.length > 2000) {
      db.directMessages = db.directMessages.slice(-2000);
    }

    saveDb();

    pushToUser(sender.id, { type: 'dm:message', message: dm });
    pushToUser(target.id, { type: 'dm:message', message: dm });
    pushNotificationToUser({
      id: crypto.randomUUID(),
      userId: target.id,
      type: 'system',
      actorHandle: sender.handle,
      actorDisplayName: sender.displayName,
      actorAvatarUrl: sender.avatarUrl,
      title: 'Solicitud de batalla LIVE',
      body: message,
      isRead: false,
      createdAt: new Date().toISOString(),
    });
    pushToUser(target.id, { type: 'live:battle-invite', invite });

    res.status(201).json({ invite });
  });

  app.post('/api/live/battle-invites/:id/respond', requireAuth, (req: AuthedRequest, res) => {
    if (!Array.isArray(db.battleInvites)) db.battleInvites = [];
    const invite = db.battleInvites.find((inv) => inv.id === req.params.id);
    if (!invite) {
      res.status(404).json({ error: 'Solicitud de batalla no encontrada.' });
      return;
    }
    if (invite.toUserId !== req.userId) {
      res.status(403).json({ error: 'No autorizado para responder esta solicitud.' });
      return;
    }

    const action = req.body?.action === 'accept' ? 'accept' : req.body?.action === 'decline' ? 'decline' : null;
    if (!action) {
      res.status(400).json({ error: 'Acción inválida (usa accept o decline).' });
      return;
    }

    invite.status = action === 'accept' ? 'accepted' : 'declined';
    invite.respondedAt = new Date().toISOString();

    const sender = db.users.find((u) => u.id === invite.fromUserId);
    const receiver = db.users.find((u) => u.id === invite.toUserId);

    if (action === 'accept' && sender && receiver) {
      const senderSettings = sanitizeLiveSettings(sender.liveSettings, DEFAULT_LIVE_SETTINGS);
      sender.liveSettings = {
        ...senderSettings,
        battleOpponentId: receiver.id,
        battleOpponentHandle: receiver.handle,
        battleOpponentDisplayName: receiver.displayName,
      };
      const receiverSettings = sanitizeLiveSettings(receiver.liveSettings, DEFAULT_LIVE_SETTINGS);
      receiver.liveSettings = {
        ...receiverSettings,
        battleOpponentId: sender.id,
        battleOpponentHandle: sender.handle,
        battleOpponentDisplayName: sender.displayName,
      };

      const senderStream = db.liveStreams.find((s) => s.creatorId === sender.id && s.isActive);
      if (senderStream) {
        const senderBattle = createBattleState(sender.id, receiver.id, 180, 'ACTIVE');
        senderStream.battleOpponentId = receiver.id;
        senderStream.battleOpponentHandle = receiver.handle;
        senderStream.battleOpponentDisplayName = receiver.displayName;
        senderStream.battleId = senderBattle.battleId;
        senderStream.battleState = senderBattle;
        broadcastAll({
          type: 'live:battle-updated',
          streamId: senderStream.id,
          battleOpponentId: receiver.id,
          battleOpponentHandle: receiver.handle,
          battleOpponentDisplayName: receiver.displayName,
          battleId: senderStream.battleId,
          battleState: senderStream.battleState,
        });
      }

      const receiverStream = db.liveStreams.find((s) => s.creatorId === receiver.id && s.isActive);
      if (receiverStream) {
        const receiverBattle = createBattleState(receiver.id, sender.id, 180, 'ACTIVE');
        receiverStream.battleOpponentId = sender.id;
        receiverStream.battleOpponentHandle = sender.handle;
        receiverStream.battleOpponentDisplayName = sender.displayName;
        receiverStream.battleId = receiverBattle.battleId;
        receiverStream.battleState = receiverBattle;
        broadcastAll({
          type: 'live:battle-updated',
          streamId: receiverStream.id,
          battleOpponentId: sender.id,
          battleOpponentHandle: sender.handle,
          battleOpponentDisplayName: sender.displayName,
          battleId: receiverStream.battleId,
          battleState: receiverStream.battleState,
        });
      }
    }

    if (sender && receiver) {
      const replyDm: DirectMessage = {
        id: crypto.randomUUID(),
        senderId: receiver.id,
        recipientId: sender.id,
        senderHandle: receiver.handle,
        senderDisplayName: receiver.displayName,
        body:
          action === 'accept'
            ? `⚔️ ¡Acepté hacer batalla en LIVE contigo, @${sender.handle}!`
            : `Por ahora no puedo hacer batalla en LIVE, @${sender.handle}.`,
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      db.directMessages.push(replyDm);
      if (db.directMessages.length > 2000) {
        db.directMessages = db.directMessages.slice(-2000);
      }
      pushToUser(sender.id, { type: 'dm:message', message: replyDm });
      pushToUser(receiver.id, { type: 'dm:message', message: replyDm });
      pushNotificationToUser({
        id: crypto.randomUUID(),
        userId: sender.id,
        type: 'system',
        actorHandle: receiver.handle,
        actorDisplayName: receiver.displayName,
        actorAvatarUrl: receiver.avatarUrl,
        title: action === 'accept' ? 'Batalla LIVE aceptada' : 'Batalla LIVE rechazada',
        body:
          action === 'accept'
            ? `@${receiver.handle} aceptó hacer batalla en LIVE contigo.`
            : `@${receiver.handle} rechazó la solicitud de batalla.`,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }

    saveDb();

    pushToUser(invite.fromUserId, {
      type: 'live:battle-response',
      invite,
      action,
    });
    pushToUser(invite.toUserId, {
      type: 'live:battle-response',
      invite,
      action,
    });

    res.json({ ok: true, invite, action });
  });

  app.patch('/api/live/:id/settings', requireAuth, (req: AuthedRequest, res) => {
    const stream = db.liveStreams.find((s) => s.id === req.params.id && s.isActive);
    if (!stream) {
      res.status(404).json({ error: 'Transmisión no encontrada.' });
      return;
    }
    if (stream.creatorId !== req.userId) {
      res.status(403).json({ error: 'Solo el anfitrión puede cambiar los ajustes del LIVE.' });
      return;
    }
    const creator = db.users.find((u) => u.id === stream.creatorId);
    const currentSettings = sanitizeLiveSettings(
      {
        audience: stream.audience,
        resolution: stream.resolution,
        welcomeBanner: stream.welcomeBanner,
        audienceFavorites: stream.audienceFavorites,
        vipDonorAlert: stream.vipDonorAlert,
        battleOpponentId: stream.battleOpponentId,
        battleOpponentHandle: stream.battleOpponentHandle,
        battleOpponentDisplayName: stream.battleOpponentDisplayName,
      },
      DEFAULT_LIVE_SETTINGS
    );
    const body = req.body as Partial<LiveSettings> & {
      title?: unknown;
      liveTitle?: unknown;
      commentsDisabled?: unknown;
      giftsDisabled?: unknown;
      showAboutMe?: unknown;
      allowHighlights?: unknown;
      campaignTitle?: unknown;
      campaignTarget?: unknown;
    };
    const nextSettings = sanitizeLiveSettings(body, currentSettings);
    stream.audience = nextSettings.audience;
    stream.resolution = nextSettings.resolution;
    stream.welcomeBanner = nextSettings.welcomeBanner;
    stream.audienceFavorites = nextSettings.audienceFavorites;
    stream.vipDonorAlert = nextSettings.vipDonorAlert;
    const rawTitleUpdate =
      typeof body.liveTitle === 'string'
        ? body.liveTitle
        : typeof body.title === 'string'
        ? body.title
        : null;
    if (rawTitleUpdate !== null) {
      stream.title = rawTitleUpdate.trim().slice(0, 60);
    }
    if (typeof body.commentsDisabled === 'boolean') {
      stream.commentsDisabled = body.commentsDisabled;
    }
    if (typeof body.giftsDisabled === 'boolean') {
      stream.giftsDisabled = body.giftsDisabled;
    }
    if (typeof body.showAboutMe === 'boolean') {
      stream.showAboutMe = body.showAboutMe;
    }
    if (typeof body.allowHighlights === 'boolean') {
      stream.allowHighlights = body.allowHighlights;
    }
    if (typeof body.campaignTitle === 'string') {
      stream.campaignTitle = body.campaignTitle.trim().slice(0, 80);
    }
    if (typeof body.campaignTarget === 'number' && Number.isFinite(body.campaignTarget)) {
      stream.campaignTarget = Math.max(0, Math.min(100000, Math.round(body.campaignTarget)));
    }
    if (creator) {
      creator.liveSettings = nextSettings;
    }
    saveDb();
    const updatedItem = creator ? formatLiveStreamItem(stream, creator) : null;
    broadcastAll({
      type: 'live:settings-updated',
      streamId: stream.id,
      title: stream.title,
      liveTitle: stream.title,
      audience: stream.audience,
      resolution: stream.resolution,
      welcomeBanner: stream.welcomeBanner,
      audienceFavorites: Boolean(stream.audienceFavorites),
      vipDonorAlert: Boolean(stream.vipDonorAlert),
      commentsDisabled: Boolean(stream.commentsDisabled),
      giftsDisabled: Boolean(stream.giftsDisabled),
      showAboutMe: stream.showAboutMe !== false,
      allowHighlights: Boolean(stream.allowHighlights),
      campaignTitle: stream.campaignTitle || '',
      campaignTarget: stream.campaignTarget || 0,
    });
    res.json({ ok: true, stream: updatedItem });
  });

  app.post('/api/live/:id/report', requireAuth, (req: AuthedRequest, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 400) : '';
    if (!reason) {
      res.status(400).json({ error: 'Describe brevemente el problema.' });
      return;
    }
    if (!Array.isArray(db.liveReports)) db.liveReports = [];
    db.liveReports.unshift({
      id: crypto.randomUUID(),
      streamId: req.params.id,
      userId: req.userId!,
      reason,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
    if (db.liveReports.length > 200) db.liveReports = db.liveReports.slice(0, 200);
    saveDb();
    res.status(201).json({ ok: true });
  });

  app.post('/api/live/:id/end', requireAuth, (req: AuthedRequest, res) => {
    const stream = db.liveStreams.find((s) => s.id === req.params.id);
    if (!stream) {
      res.status(404).json({ error: 'Transmisión no encontrada.' });
      return;
    }
    if (stream.creatorId !== req.userId) {
      res.status(403).json({ error: 'Solo el creador puede finalizar esta transmisión.' });
      return;
    }
    const endedAt = new Date().toISOString();
    stream.isActive = false;
    stream.endedAt = endedAt;

    const uniqueViewers = streamUniqueViewerKeys.get(stream.id)?.size || 0;
    const viewersCount = Math.max(
      stream.peakViewers || 0,
      uniqueViewers,
      getStreamViewerCount(stream.id)
    );
    const donorsCount = Array.isArray(stream.donorIds) ? stream.donorIds.length : 0;
    const newFollowersCount = stream.newFollowersCount || 0;
    const likesCount = stream.likesCount || 0;
    const durationSec = Math.max(
      1,
      Math.round((new Date(endedAt).getTime() - new Date(stream.startedAt).getTime()) / 1000)
    );

    streamUniqueViewerKeys.delete(stream.id);
    saveDb();

    const creator = db.users.find((u) => u.id === stream.creatorId);
    const levelInfo = getLiveLevelFromXp(creator?.liveXp || 0);

    const summary: LiveSessionSummary = {
      streamId: stream.id,
      title: stream.title,
      category: stream.category,
      startedAt: stream.startedAt,
      endedAt,
      durationSec,
      viewersCount,
      donorsCount,
      newFollowersCount,
      likesCount,
      liveLevel: levelInfo.level,
      liveXp: levelInfo.xp,
      liveTapsCount: creator?.liveTapsCount || 0,
      liveGiftsCount: creator?.liveGiftsCount || 0,
    };

    broadcastToStream(stream.id, { type: 'live:ended', streamId: stream.id });
    broadcastAll({ type: 'live:ended', streamId: stream.id });
    res.json({ ok: true, summary });
  });

  // Notifications & Web Push Subscriptions
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const all = db.notifications
      .filter((n) => n.userId === req.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const unreadCount = all.filter((n) => !n.isRead).length;
    res.json({ notifications: all, unreadCount });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    for (const n of db.notifications) {
      if (n.userId === req.userId) {
        n.isRead = true;
      }
    }
    saveDb();
    res.json({ ok: true, unreadCount: 0 });
  });

  app.get('/api/push/vapid-key', requireAuth, (_req, res) => {
    const cfg = getVapidConfig(sqliteStore);
    res.json({ publicKey: cfg.publicKey, persistent: cfg.persistent });
  });

  app.post('/api/push/subscribe', requireAuth, (req: AuthedRequest, res) => {
    const sub = req.body?.subscription;
    const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint.trim() : '';
    const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
    const authKey = typeof sub?.keys?.auth === 'string' ? sub.keys.auth.trim() : '';
    if (!endpoint || !endpoint.startsWith('https://') || !p256dh || !authKey) {
      res.status(400).json({ error: 'Suscripción Push inválida.' });
      return;
    }
    sqliteStore.upsertPushSubscription(
      req.userId!,
      endpoint,
      JSON.stringify({ p256dh, auth: authKey })
    );
    res.status(201).json({ ok: true });
  });

  app.delete('/api/push/subscribe', requireAuth, (req: AuthedRequest, res) => {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : undefined;
    sqliteStore.deletePushSubscription(req.userId!, endpoint);
    res.json({ ok: true });
  });

  // Wallet, Stripe Checkout, Sandbox Topup & Creator Withdrawals
  app.get('/api/wallet', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    res.json(buildWalletSummary(user));
  });

  app.get('/api/wallet/deposit-address', requireAuth, async (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const rawNetwork = typeof req.query.network === 'string' ? req.query.network.trim() : '';
    const network: 'usdt_trc20' | 'usdt_bep20' =
      rawNetwork === 'usdt_bep20' ? 'usdt_bep20' : 'usdt_trc20';
    const { address, provider } = await resolveOrCreateUserDepositAddress(user, network);
    const networkTag = network === 'usdt_bep20' ? 'BEP-20' : 'TRC-20';
    res.json({
      network,
      address,
      provider,
      warning: `Envía solo USDT (${networkTag}) a esta dirección. Enviar otra moneda o red resultará en la pérdida permanente de los fondos.`,
    });
  });

  app.post('/api/wallet/deposits/sync', requireAuth, async (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    let creditedCount = 0;
    if (isVexpayConfigured()) {
      const apiKey = process.env.VEXPAY_API_KEY!.trim();
      const merchantId = process.env.VEXPAY_MERCHANT_ID!.trim();
      const baseUrl = (
        process.env.VEXPAY_BASE_URL?.trim() || 'https://api.vexpay.io'
      ).replace(/\/+$/, '');
      try {
        const resp = await fetch(
          `${baseUrl}/v1/deposits/status?userId=${encodeURIComponent(user.id)}&merchantId=${encodeURIComponent(merchantId)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${apiKey}`,
            },
          }
        );
        if (resp.ok) {
          const json = (await resp.json()) as {
            deposits?: Array<Record<string, unknown>>;
            data?: Array<Record<string, unknown>>;
          };
          const rows = Array.isArray(json.deposits)
            ? json.deposits
            : Array.isArray(json.data)
            ? json.data
            : Array.isArray(json)
            ? (json as unknown as Array<Record<string, unknown>>)
            : [];
          for (const item of rows) {
            const st = String(item.status || '').toLowerCase();
            if (st !== 'confirmed' && st !== 'completed') continue;
            const amountUsdt = roundUsd(Number(item.amountUsdt ?? item.amount));
            const txHash = typeof item.txHash === 'string' ? item.txHash.trim() : '';
            if (!txHash || amountUsdt <= 0) continue;
            const netLabel = String(item.network || '').toUpperCase().includes('BEP')
              ? 'USDT (BEP-20)'
              : 'USDT (TRC-20)';
            if (creditCryptoDeposit(user, { amountUsdt, txHash, networkLabel: netLabel })) {
              creditedCount += 1;
            }
          }
        }
      } catch {
        // Non-fatal: return latest local wallet snapshot
      }
    }
    res.json({ wallet: buildWalletSummary(user), creditedCount });
  });

  app.post('/api/wallet/checkout-session', requireAuth, async (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const packageId = typeof req.body?.packageId === 'string' ? req.body.packageId.trim() : '';
    const pkg = COIN_PACKAGES[packageId];
    if (!pkg) {
      res.status(400).json({ error: 'Paquete de monedas inválido.' });
      return;
    }
    if (!isStripeConfigured()) {
      res.json({ mode: 'sandbox' });
      return;
    }
    const baseUrl =
      process.env.APP_URL?.replace(/\/+$/, '') ||
      `${req.protocol}://${req.get('host')}`;
    try {
      const session = await createStripeCheckoutSession({
        userId: user.id,
        email: user.email,
        packageId: pkg.id,
        label: pkg.label,
        coins: pkg.coins,
        priceUsd: pkg.priceUsd,
        successUrl: `${baseUrl}/?checkout=success`,
        cancelUrl: `${baseUrl}/?checkout=cancel`,
      });
      res.json({ mode: 'stripe', sessionId: session.id, url: session.url });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Error al iniciar cobro en Stripe.',
      });
    }
  });

  app.post('/api/wallet/topup', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const rawCustomCoins = Number(req.body?.customCoins);
    const hasCustomCoins = Number.isFinite(rawCustomCoins) && rawCustomCoins > 0;
    const packageId = typeof req.body?.packageId === 'string' ? req.body.packageId.trim() : '';
    const pkg = packageId ? COIN_PACKAGES[packageId] : undefined;

    if (!hasCustomCoins && !pkg) {
      res.status(400).json({ error: 'Ingresa una cantidad válida de monedas a comprar.' });
      return;
    }

    const rawQty = Number(req.body?.quantity ?? 1);
    const quantity = Number.isFinite(rawQty) ? Math.min(20, Math.max(1, Math.floor(rawQty))) : 1;

    const totalCoins = hasCustomCoins
      ? Math.min(1_000_000, Math.max(1, Math.round(rawCustomCoins)))
      : pkg!.coins * quantity;
    const totalUsd = hasCustomCoins
      ? roundUsd(totalCoins / 100)
      : roundUsd(pkg!.priceUsd * quantity);

    const cryptoAssetRaw =
      typeof req.body?.cryptoAsset === 'string' ? req.body.cryptoAsset.trim().slice(0, 32) : '';
    const cryptoLabel = cryptoAssetRaw || 'USDT (TRC-20)';
    const rawWalletAddr =
      typeof req.body?.walletAddress === 'string'
        ? req.body.walletAddress.trim().slice(0, 90)
        : '';
    const walletSuffix = rawWalletAddr
      ? rawWalletAddr.slice(-6)
      : deriveCryptoDepositSuffix(user.id).slice(-6);

    user.coinsBalance = Number(user.coinsBalance ?? 0) + totalCoins;
    user.walletBalanceUsd = roundUsd(Number(user.walletBalanceUsd ?? 0) + totalUsd);

    const tx: WalletTransaction = {
      id: crypto.randomUUID(),
      userId: user.id,
      kind: 'coin_purchase',
      title: `Recarga cripto (${cryptoLabel})`,
      description: `${totalCoins.toLocaleString('es-ES')} monedas · Red ${cryptoLabel} ••••${walletSuffix}`,
      coinsDelta: totalCoins,
      amountUsd: totalUsd,
      cryptoAsset: cryptoLabel,
      createdAt: new Date().toISOString(),
    };
    db.walletTransactions.unshift(tx);
    if (db.walletTransactions.length > 5000) {
      db.walletTransactions = db.walletTransactions.slice(0, 5000);
    }
    saveDb();

    const wallet = buildWalletSummary(user);
    const walletRaw = JSON.stringify({
      type: 'wallet:updated',
      userId: user.id,
      wallet,
    });
    for (const c of clients) {
      if (c.userId === user.id && c.ws.readyState === WebSocket.OPEN) {
        c.ws.send(walletRaw);
      }
    }

    res.status(201).json({ wallet, user: toPublicUser(user, true) });
  });

  app.post('/api/wallet/withdraw', requireAuth, async (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const amountUsd = roundUsd(Number(req.body?.amountUsd));
    const methodRaw = typeof req.body?.method === 'string' ? req.body.method.trim() : '';
    const allowedMethods = new Set<WithdrawalRequestItem['method']>([
      'usdt_trc20',
      'usdt_bep20',
      'btc',
      'eth',
      'sol',
      'ton',
      'paypal',
      'bank_transfer',
      'pago_movil',
    ]);
    const method: WithdrawalRequestItem['method'] = allowedMethods.has(
      methodRaw as WithdrawalRequestItem['method']
    )
      ? (methodRaw as WithdrawalRequestItem['method'])
      : 'usdt_trc20';
    const destination =
      typeof req.body?.destination === 'string' ? req.body.destination.trim().slice(0, 140) : '';
    const accountHolderName =
      typeof req.body?.accountHolderName === 'string'
        ? req.body.accountHolderName.trim().slice(0, 80)
        : '';

    if (!Number.isFinite(amountUsd) || amountUsd < MIN_WITHDRAWAL_USD) {
      res.status(400).json({
        error: `El monto mínimo de retiro es de $${MIN_WITHDRAWAL_USD.toFixed(2)} USD.`,
      });
      return;
    }
    const available = roundUsd(user.donationBalanceUsd ?? 0);
    if (amountUsd > available) {
      res.status(400).json({
        error: `Saldo por donaciones insuficiente ($${available.toFixed(2)} USD disponibles).`,
      });
      return;
    }
    if (destination.length < 6 || accountHolderName.length < 2) {
      res.status(400).json({
        error: 'Ingresa la dirección de tu billetera cripto y tu alias o titular.',
      });
      return;
    }
    if (method === 'usdt_trc20' && !/^T[1-9A-HJ-NP-Za-km-z]{25,35}$/.test(destination)) {
      res.status(400).json({
        error:
          'Dirección USDT TRC-20 inválida (debe iniciar con T y tener entre 26 y 36 caracteres Base58).',
      });
      return;
    }
    if (method === 'usdt_bep20' && !/^0x[a-fA-F0-9]{40}$/.test(destination)) {
      res.status(400).json({
        error:
          'Dirección USDT BEP-20 inválida (debe iniciar con 0x seguido de 40 caracteres hexadecimales).',
      });
      return;
    }

    const withdrawalId = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    user.donationBalanceUsd = roundUsd(available - amountUsd);

    let payoutTxHash = `vk_${crypto.randomBytes(12).toString('hex')}`;
    let payoutProviderLabel = 'ViroKlipz AutoPay';

    if (isVexpayConfigured()) {
      const apiKey = process.env.VEXPAY_API_KEY!.trim();
      const merchantId = process.env.VEXPAY_MERCHANT_ID!.trim();
      const baseUrl = (
        process.env.VEXPAY_BASE_URL?.trim() || 'https://api.vexpay.io'
      ).replace(/\/+$/, '');
      try {
        const resp = await fetch(`${baseUrl}/v1/payouts`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            merchantId,
            withdrawalId,
            userId: user.id,
            currency: 'USDT',
            network: method === 'usdt_bep20' ? 'BEP20' : 'TRC20',
            amountUsdt: amountUsd,
            destinationAddress: destination,
            recipientName: accountHolderName,
          }),
        });
        const payload = (await resp.json().catch(() => ({}))) as {
          error?: string;
          message?: string;
          txHash?: string;
          id?: string;
          data?: { txHash?: string; id?: string };
        };
        if (!resp.ok) {
          user.donationBalanceUsd = available;
          res.status(502).json({
            error:
              payload.error ||
              payload.message ||
              'El proveedor automático de pagos no pudo procesar el retiro. Tu saldo no fue descontado.',
          });
          return;
        }
        payoutTxHash = String(
          payload.txHash || payload.data?.txHash || payload.id || payload.data?.id || withdrawalId
        ).slice(0, 80);
        payoutProviderLabel = 'VEXPay Auto';
      } catch {
        user.donationBalanceUsd = available;
        res.status(502).json({
          error:
            'No se pudo conectar con el proveedor automático de retiros. Tu saldo no fue descontado.',
        });
        return;
      }
    }

    const methodLabels: Record<WithdrawalRequestItem['method'], string> = {
      usdt_trc20: 'USDT (TRC-20)',
      usdt_bep20: 'USDT (BEP-20)',
      btc: 'Bitcoin (BTC)',
      eth: 'Ethereum (ERC-20)',
      sol: 'Solana (SOL)',
      ton: 'Toncoin (TON)',
      paypal: 'PayPal',
      bank_transfer: 'Transferencia bancaria',
      pago_movil: 'Pago móvil',
    };
    const methodLabel = methodLabels[method] || 'Criptomoneda';

    const withdrawal: WithdrawalRequestItem = {
      id: withdrawalId,
      userId: user.id,
      userHandle: user.handle,
      userDisplayName: user.displayName,
      amountUsd,
      method,
      destination,
      accountHolderName,
      status: 'paid',
      adminNote: `Enviado automáticamente (${payoutProviderLabel}) · Tx ${payoutTxHash}`,
      createdAt: nowIso,
      processedAt: nowIso,
    };
    if (!Array.isArray(db.withdrawals)) db.withdrawals = [];
    db.withdrawals.unshift(withdrawal);

    db.walletTransactions.unshift({
      id: crypto.randomUUID(),
      userId: user.id,
      kind: 'withdrawal_request',
      title: `Retiro automático (${methodLabel})`,
      description: `Enviado automáticamente a ${destination} • Tx ${payoutTxHash}`,
      coinsDelta: 0,
      amountUsd,
      cryptoAsset: methodLabel,
      createdAt: nowIso,
    });
    if (db.walletTransactions.length > 5000) {
      db.walletTransactions = db.walletTransactions.slice(0, 5000);
    }
    saveDb();

    pushNotificationToUser({
      id: crypto.randomUUID(),
      userId: user.id,
      type: 'system',
      title: 'Retiro automático enviado',
      body: `Se enviaron $${amountUsd.toFixed(2)} ${methodLabel} automáticamente a tu billetera (Tx ${payoutTxHash.slice(0, 14)}).`,
      isRead: false,
      createdAt: nowIso,
    });

    const wallet = buildWalletSummary(user);
    pushToUser(user.id, { type: 'wallet:updated', userId: user.id, wallet });
    res.status(201).json({ withdrawal, wallet, user: toPublicUser(user, true) });
  });

  // Admin & Moderation Endpoints (with env passcode OR atomic first-run bootstrap)
  app.get('/api/admin/status', requireAuth, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId)!;
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const savedHash = sqliteStore.getMeta('admin_passcode_hash');
    const anyAdmin = db.users.some((u) => isUserAdmin(u));
    res.json({
      isAdmin: isUserAdmin(user),
      hasPasscodeConfigured: Boolean(envPass || savedHash),
      bootstrapAvailable: !envPass && !savedHash && !anyAdmin,
    });
  });

  app.post('/api/admin/bootstrap', requireAuth, authLimiter, (req: AuthedRequest, res) => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const savedHash = sqliteStore.getMeta('admin_passcode_hash');
    const anyAdmin = db.users.some((u) => isUserAdmin(u));
    if (envPass || savedHash || anyAdmin) {
      res.status(409).json({
        error: 'La clave maestra de administración ya fue reclamada.',
      });
      return;
    }
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8) {
      res.status(400).json({ error: 'La clave maestra debe tener al menos 8 caracteres.' });
      return;
    }
    sqliteStore.setMeta('admin_passcode_hash', hashPassword(passcode));
    const user = db.users.find((u) => u.id === req.userId)!;
    user.isAdmin = true;
    saveDb();
    res.json({ ok: true, user: toPublicUser(user, true) });
  });

  app.post('/api/admin/unlock', requireAuth, authLimiter, (req: AuthedRequest, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const savedHash = sqliteStore.getMeta('admin_passcode_hash');
    let valid = false;
    if (envPass) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPass);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else if (savedHash) {
      valid = verifyPassword(passcode, savedHash);
    }
    if (!valid) {
      res.status(403).json({ error: 'Clave maestra de moderación incorrecta.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.userId)!;
    user.isAdmin = true;
    saveDb();
    res.json({ ok: true, user: toPublicUser(user, true) });
  });

  app.get('/api/admin/overview', requireAdmin, async (_req: AuthedRequest, res) => {
    const reports = (db.liveReports || []).map((r) => {
      const stream = db.liveStreams.find((s) => s.id === r.streamId);
      const creator = stream ? db.users.find((u) => u.id === stream.creatorId) : null;
      const reporter = db.users.find((u) => u.id === r.userId);
      return {
        id: r.id,
        streamId: r.streamId,
        streamTitle: stream?.title || 'Transmisión finalizada',
        streamIsActive: Boolean(stream?.isActive),
        creatorId: creator?.id || '',
        creatorHandle: creator?.handle || 'desconocido',
        creatorDisplayName: creator?.displayName || 'Creador',
        creatorSuspended: Boolean(creator?.isSuspended),
        reporterId: r.userId,
        reporterHandle: reporter?.handle || 'usuario',
        reason: r.reason,
        status: r.status || 'open',
        createdAt: r.createdAt,
      };
    });

    const minors = db.users
      .filter((u) => u.isMinorAccount)
      .map((u) => ({
        id: u.id,
        handle: u.handle,
        displayName: u.displayName,
        email: u.email,
        isSuspended: Boolean(u.isSuspended),
        guardianVerified: Boolean(u.guardianVerified),
        guardianApproval: u.guardianApproval || null,
        createdAt: u.createdAt,
      }));

    const withdrawals = (db.withdrawals || []).slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const certSummary = certManager.getSummary();
    const productionHealth = {
      sqliteWal: sqliteStore.isWalEnabled(),
      ffmpegAvailable: await isFfmpegAvailable(),
      stripeConfigured: isStripeConfigured(),
      emailConfigured: isEmailConfigured(),
      turnConfigured: getLiveIceConfig().turnConfigured,
      webPushConfigured: Boolean(vapidConfig.publicKey && vapidConfig.persistent),
      cloudStorageConfigured: isCloudStorageConfigured(),
      persistentSessionSecret: HAS_EXPLICIT_SESSION_SECRET,
      tlsCertificateReady: certSummary.tlsReady,
      ecdsaSigningReady: certSummary.ecdsaSigningReady,
    };

    const supportTickets = (db.supportTickets || [])
      .slice()
      .sort((a, b) => {
        if (a.unreadByAdmin !== b.unreadByAdmin) return a.unreadByAdmin ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });

    res.json({ reports, minors, withdrawals, supportTickets, productionHealth });
  });

  app.post('/api/admin/reports/:id/resolve', requireAdmin, (req, res) => {
    const report = (db.liveReports || []).find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Reporte no encontrado.' });
      return;
    }
    report.status = 'resolved';
    saveDb();
    res.json({ ok: true });
  });

  app.post('/api/admin/streams/:id/end', requireAdmin, (req, res) => {
    const stream = db.liveStreams.find((s) => s.id === req.params.id);
    if (!stream) {
      res.status(404).json({ error: 'Transmisión no encontrada.' });
      return;
    }
    stream.isActive = false;
    stream.endedAt = new Date().toISOString();
    saveDb();
    broadcastToStream(stream.id, { type: 'live:ended', streamId: stream.id });
    broadcastAll({ type: 'live:ended', streamId: stream.id });
    res.json({ ok: true });
  });

  app.post('/api/admin/users/:id/suspend', requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (isUserAdmin(target)) {
      res.status(400).json({ error: 'No puedes suspender una cuenta de administración.' });
      return;
    }
    target.isSuspended = Boolean(req.body?.suspended);
    if (target.isSuspended) {
      for (const s of db.liveStreams) {
        if (s.creatorId === target.id && s.isActive) {
          s.isActive = false;
          s.endedAt = new Date().toISOString();
          broadcastToStream(s.id, { type: 'live:ended', streamId: s.id });
          broadcastAll({ type: 'live:ended', streamId: s.id });
        }
      }
    }
    saveDb();
    res.json({ ok: true, isSuspended: target.isSuspended });
  });

  app.post('/api/admin/minors/:id/verify', requireAdmin, (req, res) => {
    const target = db.users.find((u) => u.id === req.params.id && u.isMinorAccount);
    if (!target) {
      res.status(404).json({ error: 'Cuenta de menor no encontrada.' });
      return;
    }
    target.guardianVerified = Boolean(req.body?.verified);
    saveDb();
    pushNotificationToUser({
      id: crypto.randomUUID(),
      userId: target.id,
      type: 'system',
      title: target.guardianVerified
        ? 'Representante legal verificado'
        : 'Verificación de representante pendiente',
      body: target.guardianVerified
        ? 'Tu autorización de representante legal fue validada por moderación.'
        : 'Moderación marcó tu autorización como pendiente de revisión.',
      isRead: false,
      createdAt: new Date().toISOString(),
    });
    res.json({ ok: true, guardianVerified: target.guardianVerified });
  });

  app.post('/api/admin/withdrawals/:id/resolve', requireAdmin, (req, res) => {
    const withdrawal = (db.withdrawals || []).find((w) => w.id === req.params.id);
    if (!withdrawal) {
      res.status(404).json({ error: 'Solicitud de retiro no encontrada.' });
      return;
    }
    if (withdrawal.status !== 'pending') {
      res.status(400).json({ error: 'Esta solicitud ya fue procesada.' });
      return;
    }
    const action = req.body?.action === 'reject' ? 'rejected' : 'paid';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 160) : '';
    withdrawal.status = action;
    withdrawal.adminNote = note || undefined;
    withdrawal.processedAt = new Date().toISOString();

    const creator = db.users.find((u) => u.id === withdrawal.userId);
    if (creator && action === 'rejected') {
      creator.donationBalanceUsd = roundUsd((creator.donationBalanceUsd ?? 0) + withdrawal.amountUsd);
    }
    saveDb();

    if (creator) {
      pushNotificationToUser({
        id: crypto.randomUUID(),
        userId: creator.id,
        type: 'system',
        title: action === 'paid' ? 'Retiro enviado' : 'Retiro rechazado y devuelto',
        body:
          action === 'paid'
            ? `Tu retiro de $${withdrawal.amountUsd.toFixed(2)} USD ha sido marcado como pagado.`
            : `Tu retiro de $${withdrawal.amountUsd.toFixed(2)} USD fue devuelto a tu saldo por donaciones.`,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
      pushToUser(creator.id, {
        type: 'wallet:updated',
        userId: creator.id,
        wallet: buildWalletSummary(creator),
      });
    }
    res.json({ ok: true, withdrawal });
  });

  // Support / Direct Communication with ViroKlipz Administration
  const ALLOWED_SUPPORT_CATEGORIES = new Set<SupportTicketCategory>([
    'general',
    'account',
    'wallet',
    'live',
    'report',
  ]);

  app.get('/api/support/tickets', requireAuth, (req: AuthedRequest, res) => {
    const tickets = (db.supportTickets || [])
      .filter((t) => t.userId === req.userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const unreadCount = tickets.filter((t) => t.unreadByUser).length;
    res.json({ tickets, unreadCount });
  });

  app.post('/api/support/tickets', requireAuth, messageLimiter, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const categoryRaw = typeof req.body?.category === 'string' ? req.body.category.trim() : 'general';
    const category: SupportTicketCategory = ALLOWED_SUPPORT_CATEGORIES.has(
      categoryRaw as SupportTicketCategory
    )
      ? (categoryRaw as SupportTicketCategory)
      : 'general';
    const subject =
      typeof req.body?.subject === 'string' ? req.body.subject.trim().slice(0, 100) : '';
    const body =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1200) : '';

    if (subject.length < 3) {
      res.status(400).json({ error: 'Escribe un asunto de al menos 3 caracteres.' });
      return;
    }
    if (body.length < 4) {
      res.status(400).json({ error: 'Escribe tu mensaje para Administración (mínimo 4 caracteres).' });
      return;
    }

    const nowIso = new Date().toISOString();
    const firstMessage: SupportTicketMessage = {
      id: crypto.randomUUID(),
      senderRole: 'user',
      senderId: user.id,
      senderName: user.displayName,
      body,
      createdAt: nowIso,
    };
    const ticket: SupportTicketItem = {
      id: crypto.randomUUID(),
      userId: user.id,
      userHandle: user.handle,
      userDisplayName: user.displayName,
      userEmail: user.email,
      category,
      subject,
      status: 'open',
      unreadByUser: false,
      unreadByAdmin: true,
      messages: [firstMessage],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    if (!Array.isArray(db.supportTickets)) db.supportTickets = [];
    db.supportTickets.unshift(ticket);
    if (db.supportTickets.length > 1000) {
      db.supportTickets = db.supportTickets.slice(0, 1000);
    }
    saveDb();

    for (const adminUser of db.users) {
      if (!isUserAdmin(adminUser) || adminUser.id === user.id) continue;
      pushNotificationToUser({
        id: crypto.randomUUID(),
        userId: adminUser.id,
        type: 'system',
        title: `Mensaje a Administración · @${user.handle}`,
        body: `${subject}: ${body.slice(0, 90)}`,
        actorHandle: user.handle,
        actorDisplayName: user.displayName,
        actorAvatarUrl: user.avatarUrl,
        isRead: false,
        createdAt: nowIso,
      });
      pushToUser(adminUser.id, { type: 'support:updated', ticketId: ticket.id });
    }

    res.status(201).json({ ticket });
  });

  app.post('/api/support/tickets/:id/reply', requireAuth, messageLimiter, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const ticket = (db.supportTickets || []).find(
      (t) => t.id === req.params.id && t.userId === user.id
    );
    if (!ticket) {
      res.status(404).json({ error: 'Conversación con Administración no encontrada.' });
      return;
    }
    const body =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1200) : '';
    if (body.length < 2) {
      res.status(400).json({ error: 'Escribe un mensaje antes de enviar.' });
      return;
    }
    const nowIso = new Date().toISOString();
    ticket.messages.push({
      id: crypto.randomUUID(),
      senderRole: 'user',
      senderId: user.id,
      senderName: user.displayName,
      body,
      createdAt: nowIso,
    });
    ticket.status = 'open';
    ticket.unreadByAdmin = true;
    ticket.unreadByUser = false;
    ticket.updatedAt = nowIso;
    saveDb();

    for (const adminUser of db.users) {
      if (!isUserAdmin(adminUser) || adminUser.id === user.id) continue;
      pushToUser(adminUser.id, { type: 'support:updated', ticketId: ticket.id });
    }
    res.json({ ticket });
  });

  app.post('/api/support/tickets/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const ticket = (db.supportTickets || []).find(
      (t) => t.id === req.params.id && t.userId === req.userId
    );
    if (!ticket) {
      res.status(404).json({ error: 'Conversación no encontrada.' });
      return;
    }
    if (ticket.unreadByUser) {
      ticket.unreadByUser = false;
      saveDb();
    }
    res.json({ ticket });
  });

  app.post('/api/admin/support/:id/reply', requireAdmin, (req: AuthedRequest, res) => {
    const admin = db.users.find((u) => u.id === req.userId);
    const ticket = (db.supportTickets || []).find((t) => t.id === req.params.id);
    if (!admin || !ticket) {
      res.status(404).json({ error: 'Consulta no encontrada.' });
      return;
    }
    const body =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 1200) : '';
    if (body.length < 2) {
      res.status(400).json({ error: 'Escribe una respuesta para el usuario.' });
      return;
    }
    const nowIso = new Date().toISOString();
    ticket.messages.push({
      id: crypto.randomUUID(),
      senderRole: 'admin',
      senderId: admin.id,
      senderName: 'Administración ViroKlipz',
      body,
      createdAt: nowIso,
    });
    ticket.status = req.body?.close ? 'closed' : 'answered';
    ticket.unreadByUser = true;
    ticket.unreadByAdmin = false;
    ticket.updatedAt = nowIso;
    saveDb();

    pushNotificationToUser({
      id: crypto.randomUUID(),
      userId: ticket.userId,
      type: 'system',
      title: 'Respuesta de Administración ViroKlipz',
      body: `${ticket.subject}: ${body.slice(0, 100)}`,
      isRead: false,
      createdAt: nowIso,
    });
    pushToUser(ticket.userId, { type: 'support:updated', ticketId: ticket.id });

    res.json({ ok: true, ticket });
  });

  app.patch('/api/admin/support/:id/status', requireAdmin, (req, res) => {
    const ticket = (db.supportTickets || []).find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Consulta no encontrada.' });
      return;
    }
    const statusRaw = req.body?.status;
    if (statusRaw !== 'open' && statusRaw !== 'answered' && statusRaw !== 'closed') {
      res.status(400).json({ error: 'Estado inválido.' });
      return;
    }
    ticket.status = statusRaw;
    ticket.unreadByAdmin = false;
    ticket.updatedAt = new Date().toISOString();
    saveDb();
    pushToUser(ticket.userId, { type: 'support:updated', ticketId: ticket.id });
    res.json({ ok: true, ticket });
  });

  // Community Room Chat
  app.get('/api/messages/community', (_req, res) => {
    res.json({ messages: db.communityMessages.slice(-100) });
  });

  app.post('/api/messages/community', requireAuth, messageLimiter, (req: AuthedRequest, res) => {
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 500) : '';
    if (!body) {
      res.status(400).json({ error: 'Escribe un mensaje antes de enviar.' });
      return;
    }
    const message: CommunityMessage = {
      id: crypto.randomUUID(),
      userId: user.id,
      handle: user.handle,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      body,
      createdAt: new Date().toISOString(),
    };
    db.communityMessages.push(message);
    if (db.communityMessages.length > 300) {
      db.communityMessages = db.communityMessages.slice(-300);
    }
    saveDb();
    broadcastAll({ type: 'community:message', message });
    res.status(201).json({ message });
  });

  // Direct Messages between Users (with deterministic chatId & latest uploaded video shortcuts)
  app.get('/api/messages/users', requireAuth, (req: AuthedRequest, res) => {
    const meId = req.userId!;
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const qHandle = rawQ.replace(/^@/, '');
    const activeCreatorIds = new Set(
      db.liveStreams.filter((s) => s.isActive).map((s) => s.creatorId)
    );

    const findLatestVideoForCreator = (creatorId: string): VideoItem | null => {
      const latest = db.videos
        .filter(
          (v) =>
            v.creatorId === creatorId &&
            evaluateVideoDistribution(v) !== 'dead' &&
            viewerCanSeeVideo(v, meId)
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return latest ? enrichVideo(latest, meId) : null;
    };

    const myLatestVideo = findLatestVideoForCreator(meId);

    const peers = db.users
      .filter((u) => {
        if (u.id === meId || u.isSuspended) return false;
        if (!rawQ) return true;
        return (
          u.handle.toLowerCase().includes(qHandle) ||
          u.displayName.toLowerCase().includes(rawQ)
        );
      })
      .map((u) => {
        const chatId = getChatId(meId, u.id);
        const convo = db.directMessages.filter(
          (m) =>
            m.chatId === chatId ||
            (m.senderId === meId && m.recipientId === u.id) ||
            (m.senderId === u.id && m.recipientId === meId)
        );
        const lastMessage = convo.length > 0 ? convo[convo.length - 1] : null;
        const unreadCount = convo.filter((m) => m.senderId === u.id && !m.isRead).length;
        const latestVideo = findLatestVideoForCreator(u.id);
        return {
          chatId,
          user: toPublicUser(u, false),
          lastMessage,
          unreadCount,
          latestVideo,
          isLiveNow: activeCreatorIds.has(u.id),
        };
      })
      .sort((a, b) => {
        const aTime = a.lastMessage?.createdAt || a.latestVideo?.createdAt || '';
        const bTime = b.lastMessage?.createdAt || b.latestVideo?.createdAt || '';
        if (aTime !== bTime) return bTime.localeCompare(aTime);
        return a.user.handle.localeCompare(b.user.handle);
      });

    res.json({ peers, myLatestVideo });
  });

  app.get('/api/messages/direct/:userId', requireAuth, (req: AuthedRequest, res) => {
    const meId = req.userId!;
    const peer = db.users.find((u) => u.id === req.params.userId);
    if (!peer || peer.isSuspended) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    const chatId = getChatId(meId, peer.id);
    let changed = false;
    const messages = db.directMessages
      .filter((m) => {
        const match =
          m.chatId === chatId ||
          (m.senderId === meId && m.recipientId === peer.id) ||
          (m.senderId === peer.id && m.recipientId === meId);
        if (match && !m.chatId) {
          m.chatId = chatId;
          changed = true;
        }
        if (match && m.senderId === peer.id && !m.isRead) {
          m.isRead = true;
          changed = true;
        }
        return match;
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (changed) saveDb();
    res.json({ chatId, peer: toPublicUser(peer, false), messages });
  });

  app.post('/api/messages/direct/:userId', requireAuth, messageLimiter, (req: AuthedRequest, res) => {
    const sender = db.users.find((u) => u.id === req.userId);
    const recipient = db.users.find((u) => u.id === req.params.userId);
    if (!sender || !recipient || recipient.isSuspended) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (sender.id === recipient.id) {
      res.status(400).json({ error: 'No puedes enviarte mensajes a ti mismo.' });
      return;
    }
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 600) : '';
    if (!body) {
      res.status(400).json({ error: 'Escribe un mensaje antes de enviar.' });
      return;
    }
    const chatId = getChatId(sender.id, recipient.id);
    const now = new Date().toISOString();
    const message: DirectMessage = {
      id: crypto.randomUUID(),
      chatId,
      senderId: sender.id,
      recipientId: recipient.id,
      senderHandle: sender.handle,
      senderDisplayName: sender.displayName,
      body,
      isRead: false,
      createdAt: now,
    };
    db.directMessages.push(message);
    if (db.directMessages.length > 2000) {
      db.directMessages = db.directMessages.slice(-2000);
    }

    if (!Array.isArray(db.directChats)) db.directChats = [];
    const participants = [sender.id, recipient.id].sort() as [string, string];
    const chatIdx = db.directChats.findIndex((c) => c.id === chatId);
    const chatDoc: DirectChatMetadata = {
      id: chatId,
      participants,
      lastMessageText: body,
      lastSenderId: sender.id,
      updatedAt: now,
    };
    if (chatIdx >= 0) {
      db.directChats[chatIdx] = chatDoc;
    } else {
      db.directChats.unshift(chatDoc);
    }
    saveDb();

    const payload = JSON.stringify({ type: 'dm:message', chatId, message });
    for (const c of clients) {
      if (
        (c.userId === sender.id || c.userId === recipient.id) &&
        c.ws.readyState === WebSocket.OPEN
      ) {
        c.ws.send(payload);
      }
    }

    res.status(201).json({ chatId, message });
  });

  function enrichUserPost(post: StoredUserPost, viewerId: string | null): UserPostItem | null {
    const author = db.users.find((u) => u.id === post.userId);
    if (!author || author.isSuspended) return null;
    const isFollowing = Boolean(
      viewerId &&
        db.follows.some((f) => f.followerId === viewerId && f.followingId === author.id)
    );
    const enrichedComments: UserPostCommentItem[] = (post.comments || [])
      .map((c) => {
        const cUser = db.users.find((u) => u.id === c.userId);
        if (!cUser || cUser.isSuspended) return null;
        return {
          id: c.id,
          userId: c.userId,
          user: toPublicUser(cUser, false),
          body: c.body,
          createdAt: c.createdAt,
        };
      })
      .filter((c): c is UserPostCommentItem => c !== null);

    return {
      id: post.id,
      userId: post.userId,
      user: toPublicUser(author, isFollowing),
      body: post.body,
      likesCount: (post.likes || []).length,
      commentsCount: enrichedComments.length,
      savesCount: (post.saves || []).length,
      giftsCount: post.giftsCount || 0,
      isLiked: Boolean(viewerId && (post.likes || []).includes(viewerId)),
      isSaved: Boolean(viewerId && (post.saves || []).includes(viewerId)),
      comments: enrichedComments,
      createdAt: post.createdAt,
    };
  }

  app.get('/api/user-posts', optionalAuth, (req: AuthedRequest, res) => {
    const filter =
      req.query.filter === 'siguiendo' || req.query.filter === 'cerca'
        ? req.query.filter
        : 'descubrir';
    const viewerId = req.userId ?? null;
    const viewer = viewerId ? db.users.find((u) => u.id === viewerId) : null;
    const list = Array.isArray(db.userPosts) ? db.userPosts : [];

    const followingSet = new Set(
      viewerId
        ? db.follows.filter((f) => f.followerId === viewerId).map((f) => f.followingId)
        : []
    );

    let filtered = [...list];
    if (filter === 'siguiendo' && viewerId) {
      filtered = filtered.filter(
        (p) => p.userId === viewerId || followingSet.has(p.userId)
      );
    } else if (filter === 'cerca' && viewer?.countryFlag) {
      filtered = filtered.filter((p) => {
        const author = db.users.find((u) => u.id === p.userId);
        return author?.countryFlag === viewer.countryFlag;
      });
    }

    filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const posts = filtered
      .map((p) => enrichUserPost(p, viewerId))
      .filter((p): p is UserPostItem => p !== null);

    res.json({ posts });
  });

  app.post('/api/user-posts', requireAuth, messageLimiter, (req: AuthedRequest, res) => {
    const author = db.users.find((u) => u.id === req.userId);
    if (!author) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 500) : '';
    if (!body) {
      res.status(400).json({ error: 'Escribe un mensaje antes de publicar.' });
      return;
    }
    if (!Array.isArray(db.userPosts)) db.userPosts = [];
    const post: StoredUserPost = {
      id: crypto.randomUUID(),
      userId: author.id,
      body,
      likes: [],
      saves: [],
      giftsCount: 0,
      comments: [],
      createdAt: new Date().toISOString(),
    };
    db.userPosts.unshift(post);
    if (db.userPosts.length > 500) {
      db.userPosts = db.userPosts.slice(0, 500);
    }
    saveDb();
    const enriched = enrichUserPost(post, author.id)!;
    broadcastAll({ type: 'user_post:new', post: enriched });
    res.status(201).json({ post: enriched });
  });

  app.post('/api/user-posts/:id/like', requireAuth, (req: AuthedRequest, res) => {
    const post = (db.userPosts || []).find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Mensaje no encontrado.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    if (!Array.isArray(post.likes)) post.likes = [];
    const idx = post.likes.indexOf(user.id);
    let isLiked = false;
    if (idx >= 0) {
      post.likes.splice(idx, 1);
    } else {
      post.likes.push(user.id);
      isLiked = true;
      if (post.userId !== user.id) {
        pushNotificationToUser({
          id: crypto.randomUUID(),
          userId: post.userId,
          type: 'like',
          actorHandle: user.handle,
          actorDisplayName: user.displayName,
          actorAvatarUrl: user.avatarUrl,
          title: 'Nuevo me gusta',
          body: `A @${user.handle} le gustó tu mensaje: "${post.body.slice(0, 60)}"`,
          isRead: false,
          createdAt: new Date().toISOString(),
        });
      }
    }
    saveDb();
    res.json({ isLiked, likesCount: post.likes.length });
  });

  app.post('/api/user-posts/:id/save', requireAuth, (req: AuthedRequest, res) => {
    const post = (db.userPosts || []).find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Mensaje no encontrado.' });
      return;
    }
    const uid = req.userId!;
    if (!Array.isArray(post.saves)) post.saves = [];
    const idx = post.saves.indexOf(uid);
    let isSaved = false;
    if (idx >= 0) {
      post.saves.splice(idx, 1);
    } else {
      post.saves.push(uid);
      isSaved = true;
    }
    saveDb();
    res.json({ isSaved, savesCount: post.saves.length });
  });

  app.post('/api/user-posts/:id/comments', requireAuth, messageLimiter, (req: AuthedRequest, res) => {
    const post = (db.userPosts || []).find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Mensaje no encontrado.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión inválida.' });
      return;
    }
    const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 300) : '';
    if (!body) {
      res.status(400).json({ error: 'Escribe un comentario.' });
      return;
    }
    if (!Array.isArray(post.comments)) post.comments = [];
    post.comments.push({
      id: crypto.randomUUID(),
      userId: user.id,
      body,
      createdAt: new Date().toISOString(),
    });
    if (post.userId !== user.id) {
      pushNotificationToUser({
        id: crypto.randomUUID(),
        userId: post.userId,
        type: 'comment',
        actorHandle: user.handle,
        actorDisplayName: user.displayName,
        actorAvatarUrl: user.avatarUrl,
        title: 'Nuevo comentario',
        body: `@${user.handle} respondió: "${body.slice(0, 70)}"`,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    }
    saveDb();
    const enriched = enrichUserPost(post, user.id);
    res.status(201).json({ post: enriched });
  });

  app.post('/api/user-posts/:id/gift', requireAuth, (req: AuthedRequest, res) => {
    const post = (db.userPosts || []).find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Mensaje no encontrado.' });
      return;
    }
    const sender = db.users.find((u) => u.id === req.userId);
    const author = db.users.find((u) => u.id === post.userId);
    if (!sender || !author) {
      res.status(404).json({ error: 'Usuario no encontrado.' });
      return;
    }
    if (sender.id === author.id) {
      res.status(400).json({ error: 'No puedes enviarte un regalo a ti mismo.' });
      return;
    }
    const GIFT_COINS = 10;
    const GIFT_USD = 0.05;
    if ((sender.coinsBalance || 0) < GIFT_COINS) {
      res.status(400).json({
        error: 'Necesitas al menos 10 monedas para enviar un regalo. Recarga en tu Billetera.',
      });
      return;
    }
    sender.coinsBalance = (sender.coinsBalance || 0) - GIFT_COINS;
    author.donationCoinsReceived = (author.donationCoinsReceived || 0) + GIFT_COINS;
    author.donationBalanceUsd = Number(((author.donationBalanceUsd || 0) + GIFT_USD).toFixed(2));
    post.giftsCount = (post.giftsCount || 0) + 1;

    const now = new Date().toISOString();
    db.walletTransactions.unshift(
      {
        id: crypto.randomUUID(),
        userId: sender.id,
        kind: 'gift_sent',
        title: `Regalo en mensaje para @${author.handle}`,
        description: `Enviaste un regalo (10 monedas) al mensaje de @${author.handle}`,
        coinsDelta: -GIFT_COINS,
        amountUsd: GIFT_USD,
        counterpartyHandle: author.handle,
        counterpartyDisplayName: author.displayName,
        counterpartyAvatarUrl: author.avatarUrl,
        createdAt: now,
      },
      {
        id: crypto.randomUUID(),
        userId: author.id,
        kind: 'donation_received',
        title: `Regalo recibido de @${sender.handle}`,
        description: `@${sender.handle} te envió un regalo en tu mensaje`,
        coinsDelta: GIFT_COINS,
        amountUsd: GIFT_USD,
        counterpartyHandle: sender.handle,
        counterpartyDisplayName: sender.displayName,
        counterpartyAvatarUrl: sender.avatarUrl,
        createdAt: now,
      }
    );

    pushNotificationToUser({
      id: crypto.randomUUID(),
      userId: author.id,
      type: 'donation',
      actorHandle: sender.handle,
      actorDisplayName: sender.displayName,
      actorAvatarUrl: sender.avatarUrl,
      title: '¡Recibiste un regalo!',
      body: `@${sender.handle} te envió un regalo en tu mensaje.`,
      isRead: false,
      createdAt: now,
    });
    saveDb();
    res.json({ giftsCount: post.giftsCount, coinsBalance: sender.coinsBalance });
  });

  app.delete('/api/user-posts/:id', requireAuth, (req: AuthedRequest, res) => {
    const idx = (db.userPosts || []).findIndex((p) => p.id === req.params.id);
    if (idx < 0) {
      res.status(404).json({ error: 'Mensaje no encontrado.' });
      return;
    }
    const post = db.userPosts![idx];
    if (post.userId !== req.userId) {
      res.status(403).json({ error: 'No tienes permiso para eliminar este mensaje.' });
      return;
    }
    db.userPosts!.splice(idx, 1);
    saveDb();
    res.json({ ok: true });
  });

  // Ensure unknown API routes always return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Ruta de API no encontrada.' });
  });

  // Centralized error handler for upload limits and unexpected API errors
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'El archivo supera el tamaño máximo permitido.' });
        return;
      }
      res.status(400).json({ error: 'No se pudo procesar el archivo subido.' });
      return;
    }
    if (err instanceof Error) {
      const status = (err as { status?: number }).status || 400;
      res.status(status >= 400 && status < 600 ? status : 400).json({
        error: status >= 500 ? 'Error interno del servidor.' : err.message,
      });
      return;
    }
    res.status(500).json({ error: 'Error inesperado en el servidor.' });
  });

  // Vite middleware in dev, static dist in prod
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server },
        hmr: !hmrDisabled,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ViroKlipz server running on http://0.0.0.0:${PORT}`);
  });

  const gracefulShutdown = () => {
    try {
      saveDb();
      sqliteStore.close();
    } catch {
      // ignore flush error during shutdown
    }
    clearInterval(wsHeartbeat);
    clearInterval(distributionCronTimer);
    wss.close();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
}

startServer();
