import type {
  AdminMinorAccountItem,
  AdminReportItem,
  BioStyleConfig,
  CommentItem,
  CommunityMessage,
  CryptoMethodId,
  DailyRankingEntry,
  DepositAddressResponse,
  DirectMessage,
  DirectPeerSummary,
  FollowUserSummary,
  LeaderboardRankSummary,
  LiveBattleCandidate,
  LiveBattleInvite,
  LiveSessionSummary,
  LiveSettings,
  LiveStreamItem,
  LiveStudioIngestCredentials,
  NotificationItem,
  PlatformCertificatesSummary,
  PresenceStatus,
  ProductionHealthStatus,
  StudioMetricsResponse,
  SupportTicketCategory,
  SupportTicketItem,
  SupportTicketStatus,
  UserCertificateBundle,
  UserPostItem,
  UserPublic,
  VideoDistributionStage,
  VideoItem,
  WalletSummaryResponse,
  WithdrawalRequestItem,
} from '../types';

let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'ViroKlipz');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const parsed = data as { error?: string; code?: string };
    const err = new Error(parsed.error || 'Error de conexión con el servidor.') as Error & {
      code?: string;
    };
    if (parsed.code) err.code = parsed.code;
    throw err;
  }
  return data as T;
}

export interface RegisterPayload {
  email: string;
  password: string;
  displayName?: string;
  handle?: string;
  isMinor?: boolean;
  guardian?: {
    firstName: string;
    lastName: string;
    idNumber: string;
    consent: boolean;
  };
}

export const api = {
  getMe: () => request<{ user: UserPublic | null }>('/api/auth/me'),
  register: (payload: RegisterPayload) =>
    request<{ user: UserPublic; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (email: string, password: string) =>
    request<{ user: UserPublic; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  requestEmailVerification: () =>
    request<{ ok: boolean; alreadyVerified?: boolean }>('/api/auth/verify-email/request', {
      method: 'POST',
    }),
  confirmEmailVerification: (code: string) =>
    request<{ ok: boolean; user: UserPublic }>('/api/auth/verify-email/confirm', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { email: string; code: string; newPassword: string }) =>
    request<{ ok: boolean }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ ok: boolean; token?: string }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMyCertificate: () =>
    request<{ certificate: UserCertificateBundle }>('/api/auth/certificate'),

  rotateMyCertificate: () =>
    request<{
      certificate: UserCertificateBundle;
      token: string;
      user: UserPublic;
    }>('/api/auth/certificate/rotate', {
      method: 'POST',
    }),

  getPlatformCertificates: () =>
    request<PlatformCertificatesSummary>('/api/security/certificates'),

  updateProfile: (payload: {
    displayName?: string;
    handle?: string;
    bio?: string;
    websiteUrl?: string;
    presenceStatus?: PresenceStatus;
    countryFlag?: string | null;
    bioStyle?: BioStyleConfig | null;
    videoBorderColor?: string | null;
  }) =>
    request<{ user: UserPublic }>('/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  uploadAvatar: (file: File) => {
    const fd = new FormData();
    fd.append('avatar', file);
    return request<{ user: UserPublic }>('/api/users/me/avatar', {
      method: 'POST',
      body: fd,
    });
  },
  uploadCover: (files: File | File[], slotIndex?: number) => {
    const fd = new FormData();
    const list = Array.isArray(files) ? files : [files];
    list.slice(0, 3).forEach((file) => fd.append('cover', file));
    if (typeof slotIndex === 'number') {
      fd.append('slotIndex', String(slotIndex));
    }
    return request<{ user: UserPublic }>('/api/users/me/cover', {
      method: 'POST',
      body: fd,
    });
  },
  deleteCover: (index: number) =>
    request<{ user: UserPublic }>(`/api/users/me/cover/${encodeURIComponent(String(index))}`, {
      method: 'DELETE',
    }),
  getProfile: (handle: string) =>
    request<{
      profile: UserPublic;
      isFollowing: boolean;
      videos: VideoItem[];
      likedVideos: VideoItem[];
      savedVideos: VideoItem[];
      downloadedVideos: VideoItem[];
    }>(`/api/users/${encodeURIComponent(handle)}`),

  getFollowers: (handle: string) =>
    request<{ users: FollowUserSummary[] }>(`/api/users/${encodeURIComponent(handle)}/followers`),

  getFollowing: (handle: string) =>
    request<{ users: FollowUserSummary[] }>(`/api/users/${encodeURIComponent(handle)}/following`),

  deleteAccount: () =>
    request<{ ok: boolean }>('/api/users/me', {
      method: 'DELETE',
    }),

  getStudioMetrics: () =>
    request<StudioMetricsResponse>('/api/studio/metrics'),

  toggleFollow: (userId: string) =>
    request<{ isFollowing: boolean; followersCount: number; followingCount: number }>(
      `/api/users/${encodeURIComponent(userId)}/follow`,
      { method: 'POST' }
    ),

  getFeed: (tab: 'para-ti' | 'siguiendo') =>
    request<{ videos: VideoItem[] }>(`/api/feed?tab=${tab}`),

  uploadVideo: (formData: FormData) =>
    request<{ video: VideoItem }>('/api/videos', {
      method: 'POST',
      body: formData,
    }),

  deleteVideo: (videoId: string) =>
    request<{ ok: boolean; likesReceivedCount?: number }>(
      `/api/videos/${encodeURIComponent(videoId)}`,
      {
        method: 'DELETE',
      }
    ),

  setVideoVisibility: (videoId: string, visible: boolean) =>
    request<{ ok: boolean; distributionStage: VideoDistributionStage; manuallyStopped: boolean }>(
      `/api/videos/${encodeURIComponent(videoId)}/visibility`,
      {
        method: 'PATCH',
        body: JSON.stringify({ visible }),
      }
    ),

  toggleLike: (videoId: string) =>
    request<{
      isLiked: boolean;
      likesCount: number;
      creatorLikesReceivedCount?: number;
      engagementScore: number;
      distributionStage: VideoDistributionStage;
    }>(`/api/videos/${encodeURIComponent(videoId)}/like`, { method: 'POST' }),

  toggleSave: (videoId: string) =>
    request<{
      isSaved: boolean;
      savesCount: number;
      engagementScore: number;
      distributionStage: VideoDistributionStage;
    }>(`/api/videos/${encodeURIComponent(videoId)}/save`, { method: 'POST' }),

  shareVideo: (videoId: string) =>
    request<{
      sharesCount: number;
      engagementScore: number;
      distributionStage: VideoDistributionStage;
    }>(`/api/videos/${encodeURIComponent(videoId)}/share`, { method: 'POST' }),

  getComments: (videoId: string) =>
    request<{ comments: CommentItem[] }>(`/api/videos/${encodeURIComponent(videoId)}/comments`),

  postComment: (videoId: string, body: string) =>
    request<{ comment: CommentItem; commentsCount: number }>(
      `/api/videos/${encodeURIComponent(videoId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    ),

  recordVideoView: (videoId: string, replay = false) =>
    request<{
      viewsCount: number;
      replaysCount: number;
      savesCount: number;
      sharesCount: number;
      engagementScore: number;
      distributionStage: VideoDistributionStage;
    }>(`/api/videos/${encodeURIComponent(videoId)}/view`, {
      method: 'POST',
      body: JSON.stringify({ replay }),
    }),

  getCommunityFeatured: (tab: 'explore' | 'elite', tag?: string) =>
    request<{
      videos: VideoItem[];
      sections?: Array<{ tag: string; totalCount: number; videos: VideoItem[] }>;
    }>(
      `/api/comunidad/destacados?tab=${encodeURIComponent(tab)}${
        tag ? `&tag=${encodeURIComponent(tag)}` : ''
      }`
    ),

  searchPlatform: (q: string) =>
    request<{ users: UserPublic[]; videos: VideoItem[]; history: string[] }>(
      `/api/search?q=${encodeURIComponent(q)}`
    ),

  saveSearchHistory: (query: string) =>
    request<{ history: string[] }>('/api/search/history', {
      method: 'POST',
      body: JSON.stringify({ query }),
    }),

  deleteSearchHistory: (query?: string) =>
    request<{ history: string[] }>(
      query
        ? `/api/search/history?query=${encodeURIComponent(query)}`
        : '/api/search/history',
      { method: 'DELETE' }
    ),

  getActiveLiveStreams: () => request<{ streams: LiveStreamItem[] }>('/api/live/active'),

  getLiveSettings: () => request<{ settings: LiveSettings }>('/api/live/settings'),

  saveLiveSettings: (settings: LiveSettings) =>
    request<{ settings: LiveSettings }>('/api/live/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  searchBattleUsers: (query: string) =>
    request<{
      users: LiveBattleCandidate[];
      liveUsers?: LiveBattleCandidate[];
      followingUsers?: LiveBattleCandidate[];
    }>(`/api/live/battle-users?q=${encodeURIComponent(query)}`),

  startLive: (
    title: string,
    category: string,
    settings?: Partial<LiveSettings> & { gameCategory?: string | null; liveTitle?: string }
  ) =>
    request<{ stream: LiveStreamItem }>('/api/live/start', {
      method: 'POST',
      body: JSON.stringify({
        title,
        liveTitle: settings?.liveTitle ?? title,
        category,
        ...(settings?.gameCategory ? { gameCategory: settings.gameCategory } : {}),
        ...settings,
      }),
    }),

  getOrCreateStudioKeys: (regenerate = false) =>
    request<{ credentials: LiveStudioIngestCredentials }>('/api/live/studio/keys', {
      method: 'POST',
      body: JSON.stringify({ regenerate }),
    }),

  getStudioStatus: () =>
    request<{
      status: 'waiting' | 'active';
      activeStreamId?: string | null;
      playbackUrl?: string | null;
      updatedAt?: string | null;
    }>('/api/live/studio/status'),

  updateLiveBattle: (streamId: string, opponentId: string | null) =>
    request<{ ok: boolean; stream: LiveStreamItem | null }>(
      `/api/live/${encodeURIComponent(streamId)}/battle`,
      {
        method: 'PATCH',
        body: JSON.stringify({ opponentId }),
      }
    ),

  startLiveBattle: (streamId: string, durationSeconds: 180 | 300 = 180) =>
    request<{ ok: boolean; stream: LiveStreamItem | null; battleState: LiveStreamItem['battleState'] }>(
      `/api/live/${encodeURIComponent(streamId)}/battle/start`,
      {
        method: 'POST',
        body: JSON.stringify({ durationSeconds }),
      }
    ),

  endLiveBattle: (streamId: string) =>
    request<{ ok: boolean; stream: LiveStreamItem | null; battleState: LiveStreamItem['battleState'] }>(
      `/api/live/${encodeURIComponent(streamId)}/battle/end`,
      {
        method: 'POST',
      }
    ),

  setLiveBattleMultiplier: (streamId: string, multiplier: 1 | 3) =>
    request<{ ok: boolean; battleState: LiveStreamItem['battleState'] }>(
      `/api/live/${encodeURIComponent(streamId)}/battle/multiplier`,
      {
        method: 'POST',
        body: JSON.stringify({ multiplier }),
      }
    ),

  getDailyRankings: (creatorId?: string) =>
    request<{
      date: string;
      week: string;
      nextResetAt: string;
      rankings: DailyRankingEntry[];
      donorRankings: DailyRankingEntry[];
      creatorRank: LeaderboardRankSummary | null;
      viewerDonorRank: LeaderboardRankSummary | null;
    }>(
      creatorId
        ? `/api/live/daily-rankings?creatorId=${encodeURIComponent(creatorId)}`
        : '/api/live/daily-rankings'
    ),

  getBattleInvites: () =>
    request<{ incoming: LiveBattleInvite[]; outgoing: LiveBattleInvite[] }>(
      '/api/live/battle-invites'
    ),

  sendBattleInvite: (payload: {
    targetUserId: string;
    streamId?: string | null;
    message?: string;
  }) =>
    request<{ invite: LiveBattleInvite }>('/api/live/battle-invites', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  respondBattleInvite: (inviteId: string, action: 'accept' | 'decline') =>
    request<{ ok: boolean; invite: LiveBattleInvite; action: 'accept' | 'decline' }>(
      `/api/live/battle-invites/${encodeURIComponent(inviteId)}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({ action }),
      }
    ),

  updateLiveRoomSettings: (
    streamId: string,
    payload: Partial<LiveSettings> & {
      title?: string;
      commentsDisabled?: boolean;
      giftsDisabled?: boolean;
      showAboutMe?: boolean;
      allowHighlights?: boolean;
      campaignTitle?: string;
      campaignTarget?: number;
    }
  ) =>
    request<{ ok: boolean; stream: LiveStreamItem | null }>(
      `/api/live/${encodeURIComponent(streamId)}/settings`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  reportLiveProblem: (streamId: string, reason: string) =>
    request<{ ok: boolean }>(`/api/live/${encodeURIComponent(streamId)}/report`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  endLive: (streamId: string) =>
    request<{ ok: boolean; summary: LiveSessionSummary }>(
      `/api/live/${encodeURIComponent(streamId)}/end`,
      {
        method: 'POST',
      }
    ),

  getNotifications: () =>
    request<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),

  markAllNotificationsRead: () =>
    request<{ ok: boolean; unreadCount: number }>('/api/notifications/read-all', {
      method: 'POST',
    }),

  getCommunityMessages: () =>
    request<{ messages: CommunityMessage[] }>('/api/messages/community'),

  postCommunityMessage: (body: string) =>
    request<{ message: CommunityMessage }>('/api/messages/community', {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),

  getMessagePeers: (q?: string) =>
    request<{ peers: DirectPeerSummary[]; myLatestVideo?: VideoItem | null }>(
      q && q.trim()
        ? `/api/messages/users?q=${encodeURIComponent(q.trim())}`
        : '/api/messages/users'
    ),

  getDirectMessages: (userId: string) =>
    request<{ chatId?: string; peer: UserPublic; messages: DirectMessage[] }>(
      `/api/messages/direct/${encodeURIComponent(userId)}`
    ),

  sendDirectMessage: (userId: string, body: string) =>
    request<{ chatId?: string; message: DirectMessage }>(
      `/api/messages/direct/${encodeURIComponent(userId)}`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    ),

  getUserPosts: (filter: 'descubrir' | 'siguiendo' | 'cerca' = 'descubrir') =>
    request<{ posts: UserPostItem[] }>(`/api/user-posts?filter=${encodeURIComponent(filter)}`),

  createUserPost: (body: string) =>
    request<{ post: UserPostItem }>('/api/user-posts', {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),

  toggleUserPostLike: (postId: string) =>
    request<{ isLiked: boolean; likesCount: number }>(
      `/api/user-posts/${encodeURIComponent(postId)}/like`,
      { method: 'POST' }
    ),

  toggleUserPostSave: (postId: string) =>
    request<{ isSaved: boolean; savesCount: number }>(
      `/api/user-posts/${encodeURIComponent(postId)}/save`,
      { method: 'POST' }
    ),

  commentUserPost: (postId: string, body: string) =>
    request<{ post: UserPostItem }>(
      `/api/user-posts/${encodeURIComponent(postId)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    ),

  giftUserPost: (postId: string) =>
    request<{ giftsCount: number; coinsBalance: number }>(
      `/api/user-posts/${encodeURIComponent(postId)}/gift`,
      { method: 'POST' }
    ),

  deleteUserPost: (postId: string) =>
    request<{ ok: boolean }>(`/api/user-posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    }),

  getWallet: () => request<WalletSummaryResponse>('/api/wallet'),

  getDepositAddress: (network: CryptoMethodId = 'usdt_trc20') =>
    request<DepositAddressResponse>(
      `/api/wallet/deposit-address?network=${encodeURIComponent(network)}`
    ),

  syncDeposits: () =>
    request<{ wallet: WalletSummaryResponse; creditedCount: number }>(
      '/api/wallet/deposits/sync',
      { method: 'POST' }
    ),

  createStripeCheckout: (packageId: string) =>
    request<{ mode: 'stripe' | 'sandbox'; sessionId?: string; url?: string }>(
      '/api/wallet/checkout-session',
      {
        method: 'POST',
        body: JSON.stringify({ packageId }),
      }
    ),

  purchaseCoins: (payload: {
    packageId?: string;
    quantity?: number;
    customCoins?: number;
    cryptoAsset?: string;
    walletAddress?: string;
    cardLast4?: string;
  }) =>
    request<{ wallet: WalletSummaryResponse; user: UserPublic }>('/api/wallet/topup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  requestWithdrawal: (payload: {
    amountUsd: number;
    method: WithdrawalRequestItem['method'];
    destination: string;
    accountHolderName: string;
  }) =>
    request<{
      withdrawal: WithdrawalRequestItem;
      wallet: WalletSummaryResponse;
      user: UserPublic;
    }>('/api/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLiveIceConfig: () =>
    request<{
      iceServers: RTCIceServer[];
      turnConfigured: boolean;
      sfuConfigured: boolean;
    }>('/api/live/ice-config'),

  getPushVapidKey: () =>
    request<{ publicKey: string; persistent: boolean }>('/api/push/vapid-key'),

  subscribePush: (subscription: PushSubscriptionJSON) =>
    request<{ ok: boolean }>('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({ subscription }),
    }),

  unsubscribePush: (endpoint?: string) =>
    request<{ ok: boolean }>('/api/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    }),

  getAdminStatus: () =>
    request<{
      isAdmin: boolean;
      hasPasscodeConfigured: boolean;
      bootstrapAvailable: boolean;
    }>('/api/admin/status'),

  bootstrapAdmin: (passcode: string) =>
    request<{ ok: boolean; user: UserPublic }>('/api/admin/bootstrap', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  unlockAdmin: (passcode: string) =>
    request<{ ok: boolean; user: UserPublic }>('/api/admin/unlock', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  getAdminOverview: () =>
    request<{
      reports: AdminReportItem[];
      minors: AdminMinorAccountItem[];
      withdrawals: WithdrawalRequestItem[];
      supportTickets: SupportTicketItem[];
      productionHealth: ProductionHealthStatus;
    }>('/api/admin/overview'),

  resolveAdminReport: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/reports/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
    }),

  endAdminStream: (streamId: string) =>
    request<{ ok: boolean }>(`/api/admin/streams/${encodeURIComponent(streamId)}/end`, {
      method: 'POST',
    }),

  suspendAdminUser: (userId: string, suspended: boolean) =>
    request<{ ok: boolean; isSuspended: boolean }>(
      `/api/admin/users/${encodeURIComponent(userId)}/suspend`,
      {
        method: 'POST',
        body: JSON.stringify({ suspended }),
      }
    ),

  verifyAdminMinor: (userId: string, verified: boolean) =>
    request<{ ok: boolean; guardianVerified: boolean }>(
      `/api/admin/minors/${encodeURIComponent(userId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({ verified }),
      }
    ),

  resolveAdminWithdrawal: (
    id: string,
    action: 'paid' | 'reject',
    note?: string
  ) =>
    request<{ ok: boolean; withdrawal: WithdrawalRequestItem }>(
      `/api/admin/withdrawals/${encodeURIComponent(id)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({ action, note }),
      }
    ),

  getSupportTickets: () =>
    request<{ tickets: SupportTicketItem[]; unreadCount: number }>('/api/support/tickets'),

  createSupportTicket: (data: {
    category: SupportTicketCategory;
    subject: string;
    message: string;
  }) =>
    request<{ ticket: SupportTicketItem }>('/api/support/tickets', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  replySupportTicket: (id: string, message: string) =>
    request<{ ticket: SupportTicketItem }>(
      `/api/support/tickets/${encodeURIComponent(id)}/reply`,
      {
        method: 'POST',
        body: JSON.stringify({ message }),
      }
    ),

  markSupportTicketRead: (id: string) =>
    request<{ ticket: SupportTicketItem }>(
      `/api/support/tickets/${encodeURIComponent(id)}/read`,
      { method: 'POST' }
    ),

  replyAdminSupportTicket: (id: string, message: string, close = false) =>
    request<{ ok: boolean; ticket: SupportTicketItem }>(
      `/api/admin/support/${encodeURIComponent(id)}/reply`,
      {
        method: 'POST',
        body: JSON.stringify({ message, close }),
      }
    ),

  updateAdminSupportStatus: (id: string, status: SupportTicketStatus) =>
    request<{ ok: boolean; ticket: SupportTicketItem }>(
      `/api/admin/support/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),
};
