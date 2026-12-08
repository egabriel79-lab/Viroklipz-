export type PresenceStatus = 'activo' | 'ocupado' | 'invisible';

export interface BioStyleConfig {
  mode: 'all' | 'words';
  globalColor?: string | null;
  wordColors?: Record<string, string>;
}

export interface UserPublic {
  id: string;
  email?: string;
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
  isCommunityFeatured: boolean;
  presenceStatus?: PresenceStatus;
  websiteUrl?: string | null;
  coverUrl?: string | null;
  coverUrls?: string[];
  liveLevel?: number;
  liveXp?: number;
  liveNextLevelXp?: number | null;
  creatorLevel?: number;
  currentXp?: number;
  nextLevelXp?: number;
  dailyCreatorPoints?: number;
  weeklyDonorPoints?: number;
  liveTapsCount?: number;
  liveGiftsCount?: number;
  isMinorAccount?: boolean;
  coinsBalance?: number;
  walletBalanceUsd?: number;
  donationBalanceUsd?: number;
  donationCoinsReceived?: number;
  emailVerified?: boolean;
  isSuspended?: boolean;
  isAdmin?: boolean;
  guardianVerified?: boolean;
  certSerial?: string;
  certIssuedAt?: string;
  createdAt: string;
}

export type VideoDistributionStage =
  | 'testing_20'
  | 'testing_20_2'
  | 'testing_30'
  | 'testing_10'
  | 'explore_page'
  | 'dead';

export type VideoAudience = 'everyone' | 'followers' | 'fans';

export interface VideoItem {
  id: string;
  creatorId: string;
  creator: UserPublic;
  videoUrl: string;
  muxPlaybackId?: string | null;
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
  distributionStage?: VideoDistributionStage;
  audience?: VideoAudience;
  allowDownload: boolean;
  isLiked: boolean;
  isSaved?: boolean;
  isFollowing: boolean;
  createdAt: string;
}

export interface CommentItem {
  id: string;
  videoId: string;
  userId: string;
  authorHandle: string;
  authorDisplayName: string;
  authorAvatarUrl: string | null;
  body: string;
  createdAt: string;
}

export interface LiveChatMessage {
  id: string;
  streamId: string;
  userId: string;
  handle: string;
  displayName: string;
  authorAvatarUrl?: string | null;
  authorLevel?: number;
  isAuthorVip?: boolean;
  isSystem?: boolean;
  body: string;
  createdAt: string;
}

export interface LiveGiftEvent {
  id: string;
  streamId: string;
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl?: string | null;
  giftName: string;
  giftEmoji: string;
  giftImageUrl?: string | null;
  count: number;
  points?: number;
  targetCreatorId?: string;
  createdAt: string;
}

export interface LiveRoomSupporter {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  giftsCount: number;
  tapsCount: number;
  score: number;
  lastGiftName?: string;
  lastGiftEmoji?: string;
  updatedAt: string;
}

export type LiveAudience = 'everyone' | 'followers' | 'followers_superfan';
export type LiveResolution = '720' | '1080';

export interface LiveSettings {
  audience: LiveAudience;
  resolution: LiveResolution;
  welcomeBanner: string;
  audienceFavorites: boolean;
  vipDonorAlert: boolean;
  fanClubTitle?: string;
  fanClubPerk?: string;
  battleOpponentId: string | null;
  battleOpponentHandle: string | null;
  battleOpponentDisplayName: string | null;
}

export interface LiveStudioIngestCredentials {
  rtmpUrl: string;
  streamKey: string;
  muxLiveStreamId?: string | null;
  playbackId?: string | null;
  playbackUrl?: string | null;
  status: 'waiting' | 'active';
  muxConfigured: boolean;
  activeStreamId?: string | null;
  updatedAt: string;
}

export interface LiveBattleCandidate {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  followersCount: number;
  isLiveNow: boolean;
  isFollowing?: boolean;
  liveLevel?: number;
  liveTitle?: string | null;
  liveViewersCount?: number;
  streamId?: string | null;
}

export interface LiveBattleInvite {
  id: string;
  fromUserId: string;
  fromHandle: string;
  fromDisplayName: string;
  fromAvatarUrl: string | null;
  fromStreamId: string | null;
  toUserId: string;
  toHandle: string;
  toDisplayName: string;
  toStreamId: string | null;
  message: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  respondedAt?: string;
}

export type LiveBattleStatus = 'PREPARING' | 'ACTIVE' | 'ENDED';

export interface LiveBattleState {
  battleId: string;
  status: LiveBattleStatus;
  durationSeconds: number;
  startTime: string | null;
  endTime: string | null;
  winnerCreatorId?: string | null;
  multiplier?: number;
  scores: Record<string, { totalPoints: number }>;
}

export interface LiveStreamItem {
  id: string;
  creatorId: string;
  creator: UserPublic;
  title: string;
  liveTitle?: string;
  playbackUrl?: string | null;
  category: string;
  gameCategory?: string | null;
  viewerCount: number;
  likesCount?: number;
  isActive: boolean;
  startedAt: string;
  chatMessages?: LiveChatMessage[];
  donors?: LiveRoomSupporter[];
  favorites?: LiveRoomSupporter[];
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
  isFollowing?: boolean;
  battleOpponentId?: string | null;
  battleOpponentHandle?: string | null;
  battleOpponentDisplayName?: string | null;
  battleId?: string | null;
  battleState?: LiveBattleState | null;
  creatorDailyRank?: number | null;
  creatorDailyPoints?: number;
}

export interface DailyRankingEntry {
  rank: number;
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  countryFlag?: string | null;
  creatorLevel: number;
  points: number;
  isLiveNow: boolean;
}

export interface LeaderboardRankSummary {
  rank: number | null;
  points: number;
  totalRanked: number;
  pointsToNextRank: number | null;
  nextRankTarget?: number | null;
  pointsToFirstRank?: number | null;
}

export interface LiveSessionSummary {
  streamId: string;
  title: string;
  category: string;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  viewersCount: number;
  donorsCount: number;
  newFollowersCount: number;
  likesCount: number;
  liveLevel?: number;
  liveXp?: number;
  liveTapsCount?: number;
  liveGiftsCount?: number;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'new_follower' | 'like' | 'comment' | 'donation' | 'system';
  actorHandle?: string;
  actorDisplayName?: string;
  actorAvatarUrl?: string | null;
  videoId?: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface LiveGuestRequest {
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  requestedAt: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  kind: 'coin_purchase' | 'donation_received' | 'gift_sent' | 'withdrawal_request';
  title: string;
  description: string;
  coinsDelta: number;
  amountUsd: number;
  counterpartyHandle?: string;
  counterpartyDisplayName?: string;
  counterpartyAvatarUrl?: string | null;
  cardLast4?: string;
  cryptoAsset?: string;
  createdAt: string;
}

export type CryptoMethodId =
  | 'usdt_trc20'
  | 'usdt_bep20'
  | 'btc'
  | 'eth'
  | 'sol'
  | 'ton';

export interface WithdrawalRequestItem {
  id: string;
  userId: string;
  userHandle?: string;
  userDisplayName?: string;
  amountUsd: number;
  method:
    | CryptoMethodId
    | 'paypal'
    | 'bank_transfer'
    | 'pago_movil';
  destination: string;
  accountHolderName: string;
  status: 'pending' | 'paid' | 'rejected';
  adminNote?: string;
  createdAt: string;
  processedAt?: string;
}

export interface WalletSummaryResponse {
  coinsBalance: number;
  walletBalanceUsd: number;
  donationBalanceUsd: number;
  donationCoinsReceived: number;
  cardLast4: string;
  donationCardLast4: string;
  cryptoWalletAddress?: string;
  cryptoDepositAddresses?: Partial<Record<CryptoMethodId, string>>;
  depositProvider?: 'vexpay' | 'viroklipz';
  defaultCryptoAsset?: CryptoMethodId;
  paymentMode?: 'crypto' | 'stripe' | 'sandbox';
  minWithdrawalUsd?: number;
  withdrawals?: WithdrawalRequestItem[];
  transactions: WalletTransaction[];
}

export interface DepositAddressResponse {
  network: CryptoMethodId;
  address: string;
  provider: 'vexpay' | 'viroklipz';
  warning: string;
}

export interface AdminReportItem {
  id: string;
  streamId: string;
  streamTitle: string;
  streamIsActive: boolean;
  creatorId: string;
  creatorHandle: string;
  creatorDisplayName: string;
  creatorSuspended: boolean;
  reporterId: string;
  reporterHandle: string;
  reason: string;
  status: 'open' | 'resolved';
  createdAt: string;
}

export interface AdminMinorAccountItem {
  id: string;
  handle: string;
  displayName: string;
  email: string;
  isSuspended: boolean;
  guardianVerified: boolean;
  guardianApproval: {
    firstName: string;
    lastName: string;
    idNumber: string;
    consent: boolean;
    approvedAt: string;
  } | null;
  createdAt: string;
}

export interface ProductionHealthStatus {
  sqliteWal: boolean;
  ffmpegAvailable: boolean;
  stripeConfigured: boolean;
  emailConfigured: boolean;
  turnConfigured: boolean;
  webPushConfigured: boolean;
  cloudStorageConfigured: boolean;
  persistentSessionSecret: boolean;
  tlsCertificateReady?: boolean;
  ecdsaSigningReady?: boolean;
}

export interface UserCertificateBundle {
  serialNumber: string;
  userId: string;
  email: string;
  handle: string;
  issuer: string;
  algorithm: 'ECDSA-P256-SHA256';
  issuedAt: string;
  expiresAt: string;
  tokenVersion: number;
  signature: string;
  signatureValid: boolean;
  fingerprintSha256: string;
  publicKeyPem: string;
  rootCaFingerprintSha256: string;
  tlsFingerprintSha256: string;
}

export interface PlatformCertificatesSummary {
  tlsReady: boolean;
  ecdsaSigningReady: boolean;
  persistentSessionSecret: boolean;
  vapidPublicKey?: string;
  vapidPersistent?: boolean;
  rootCa: {
    subject: string;
    serialNumber: string;
    fingerprintSha256: string;
    validFrom: string;
    validTo: string;
  };
  serverTls: {
    subject: string;
    issuer: string;
    serialNumber: string;
    fingerprintSha256: string;
    validFrom: string;
    validTo: string;
    certificatePem: string;
  };
  signingAuthority: {
    algorithm: 'ECDSA-P256-SHA256';
    publicKeyPem: string;
    keyFingerprintSha256: string;
  };
}

export interface CommunityMessage {
  id: string;
  userId: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  body: string;
  createdAt: string;
}

export interface DirectMessage {
  id: string;
  chatId?: string;
  senderId: string;
  recipientId: string;
  senderHandle: string;
  senderDisplayName: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface DirectChatMetadata {
  id: string;
  participants: [string, string];
  lastMessageText: string;
  lastSenderId: string;
  updatedAt: string;
}

export interface DirectPeerSummary {
  chatId?: string;
  user: UserPublic;
  lastMessage: DirectMessage | null;
  unreadCount: number;
  latestVideo?: VideoItem | null;
  isLiveNow?: boolean;
}

export interface FollowUserSummary {
  user: UserPublic;
  isFollowing: boolean;
}

export interface StudioVideoMetric {
  id: string;
  caption: string;
  videoUrl: string;
  category: string;
  viewsCount: number;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  sharesCount: number;
  downloadsCount: number;
  replaysCount?: number;
  engagementScore: number;
  distributionStage: VideoDistributionStage;
  manuallyStopped?: boolean;
  createdAt: string;
}

export interface StudioCountryMetric {
  code: string;
  name: string;
  flag: string;
  percent: number;
  color: string;
}

export interface StudioMetricsResponse {
  summary: {
    totalVideos: number;
    totalViews: number;
    totalLikes: number;
    totalComments: number;
    totalSaves: number;
    totalShares?: number;
    totalDownloads: number;
    fansCount: number;
    superFansCount: number;
  };
  videos: StudioVideoMetric[];
  topCountries?: StudioCountryMetric[];
}

export type SupportTicketCategory = 'general' | 'account' | 'wallet' | 'live' | 'report';
export type SupportTicketStatus = 'open' | 'answered' | 'closed';

export interface SupportTicketMessage {
  id: string;
  senderRole: 'user' | 'admin';
  senderId: string;
  senderName: string;
  body: string;
  createdAt: string;
}

export interface SupportTicketItem {
  id: string;
  userId: string;
  userHandle: string;
  userDisplayName: string;
  userEmail: string;
  category: SupportTicketCategory;
  subject: string;
  status: SupportTicketStatus;
  unreadByUser: boolean;
  unreadByAdmin: boolean;
  messages: SupportTicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ExploreHashtagSection {
  tag: string;
  totalCount: number;
  videos: VideoItem[];
}

export interface UserPostCommentItem {
  id: string;
  userId: string;
  user: UserPublic;
  body: string;
  createdAt: string;
}

export interface UserPostItem {
  id: string;
  userId: string;
  user: UserPublic;
  body: string;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  giftsCount: number;
  isLiked: boolean;
  isSaved: boolean;
  comments: UserPostCommentItem[];
  createdAt: string;
}


