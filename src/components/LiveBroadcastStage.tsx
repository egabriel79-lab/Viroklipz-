import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart2,
  Camera,
  Check,
  ChevronRight,
  Crown,
  Eye,
  Flame,
  Gem,
  Gift,
  Heart,
  Home,
  Link2,
  ListChecks,
  Lock,
  Megaphone,
  MessageSquarePlus,
  MoreHorizontal,
  Package,
  Pause,
  PenTool,
  Play,
  Plus,
  Power,
  Search,
  Send,
  Share2,
  Sparkles,
  SwitchCamera,
  Swords,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  attachStreamToVideo,
  listVideoInputDevices,
  pickVideoDeviceForFacing,
  requestCameraStream,
} from '../lib/camera';
import {
  applyMicNoiseSuppression,
  getActiveBroadcastAudioTrack,
  playSoundEffect,
  setAmbientMusicVolume,
  setupBroadcastAudioPipeline,
  startAmbientMusic,
  stopAmbientMusic,
  teardownBroadcastAudioPipeline,
  type LiveMusicTrackId,
  type LiveSoundEffectId,
  type LiveVoiceEffectId,
} from '../lib/liveAudioFx';
import {
  getAllLiveLevelMilestones,
  getLiveLevelFromXp,
  MAX_LIVE_LEVEL,
} from '../lib/liveLevels';
import type {
  DailyRankingEntry,
  LeaderboardRankSummary,
  LiveAudience,
  LiveBattleCandidate,
  LiveBattleState,
  LiveChatMessage,
  LiveGiftEvent,
  LiveGuestRequest,
  LiveResolution,
  LiveRoomSupporter,
  LiveStreamItem,
  UserPublic,
} from '../types';
import { LiveLeaderboardSheet, type LeaderboardTab } from './LiveLeaderboardSheet';
import {
  LIVE_BACKDROPS,
  LIVE_FILTERS,
  LiveEffectsSheet,
  LiveInteractSheet,
  LiveMoreControlsSheet,
  LiveShareSheet,
  type LiveBackdropId,
} from './LiveHostSheets';
import {
  LiveCryptoRechargeSheet,
  LiveGiftGridSheet,
  LiveGuestRequestSheet,
} from './LiveCommerceSheets';
import { VerifiedBadge } from './VerifiedBadge';

const SFX_LABELS: Record<LiveSoundEffectId, string> = {
  laugh: '😂 ¡Risas en el LIVE!',
  applause: '👏 ¡Aplausos!',
  fanfare: '🎺 ¡Fanfarria!',
  bell: '🔔 ¡Campana!',
  drum: '🥁 ¡Redoble!',
  wow: '🤩 ¡Wow!',
};

export interface WsSignalEvent {
  type?: string;
  streamId?: string;
  fromId?: string;
  viewerId?: string;
  broadcasterId?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  dataUrl?: string;
  message?: unknown;
  likesCount?: number;
  viewerCount?: number;
  chatMessages?: LiveChatMessage[];
  gift?: LiveGiftEvent;
  donors?: LiveRoomSupporter[];
  favorites?: LiveRoomSupporter[];
  title?: string;
  liveTitle?: string;
  welcomeBanner?: string;
  audience?: LiveAudience;
  resolution?: LiveResolution;
  audienceFavorites?: boolean;
  vipDonorAlert?: boolean;
  commentsDisabled?: boolean;
  giftsDisabled?: boolean;
  showAboutMe?: boolean;
  allowHighlights?: boolean;
  campaignTitle?: string;
  campaignTarget?: number;
  battleId?: string | null;
  battleState?: LiveBattleState | null;
  interactiveState?: {
    filterId?: string;
    enhanceEnabled?: boolean;
    backdropId?: string;
    sticker?: string | null;
    musicTrackId?: string;
    musicVolume?: number;
    voiceEffect?: string;
    isPaused?: boolean;
    activePoll?: {
      id: string;
      question: string;
      options: [string, string];
      votes: [number, number];
    } | null;
    activeChest?: {
      id: string;
      coins: number;
      expiresAt: number;
    } | null;
    activeGiftGoal?: { label: string; target: number } | null;
    activeDrawing?: { hint: string; dataUrl: string } | null;
  } | null;
  kind?: string;
  payload?: unknown;
  fromUserId?: string | null;
  battleOpponentId?: string | null;
  battleOpponentHandle?: string | null;
  battleOpponentDisplayName?: string | null;
  creatorLiveXp?: number;
  creatorLiveLevel?: number;
  creatorLevel?: number;
  currentXp?: number;
  nextLevelXp?: number;
  creatorDailyRank?: number | null;
  creatorDailyPoints?: number;
  creatorLiveTapsCount?: number;
  creatorLiveGiftsCount?: number;
  userId?: string;
  wallet?: unknown;
  invite?: unknown;
  action?: 'accept' | 'decline';
  error?: string;
  guestRequests?: LiveGuestRequest[];
  guest?: LiveGuestRequest;
  requiredCoins?: number;
  currentCoins?: number;
  handle?: string;
  displayName?: string;
  status?: string;
  playbackUrl?: string | null;
}

interface LiveBroadcastStageProps {
  stream: LiveStreamItem;
  currentUser?: UserPublic | null;
  isBroadcaster: boolean;
  viewerCount: number;
  initialMediaStream: MediaStream | null;
  initialFacingMode: 'user' | 'environment';
  sendWs: (payload: unknown) => void;
  subscribeWs: (handler: (msg: WsSignalEvent) => void) => () => void;
  onEndLiveStream: (streamId: string) => void;
  onStreamStopped?: () => void;
  topTabs?: React.ReactNode;
  previewMode?: boolean;
  onEnterLive?: () => void;
  onExitLive?: () => void;
  chatMessages?: LiveChatMessage[];
  onSendLiveChat?: (streamId: string, body: string) => void;
  isFollowingCreator?: boolean;
  onToggleFollowCreator?: () => void;
  onOpenProfile?: (handle: string) => void;
  onRequireAuth?: () => void;
  onNotifyToast?: (msg: string) => void;
  onBattleUpdated?: (stream: LiveStreamItem) => void;
  onSyncCurrentUser?: (updater: (prev: UserPublic) => UserPublic) => void;
}

const DEFAULT_RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const QUICK_GIFTS = [
  { name: 'Guiño guiño', emoji: '💖', cost: 10 },
  { name: 'Rosa', emoji: '🌹', cost: 50 },
  { name: 'Corona VIP', emoji: '👑', cost: 150 },
];

function formatCompact(n: number): string {
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(n);
}

function normalizeLiveTitle(raw?: string | null): string {
  const t = (raw ?? '').trim();
  if (!t || t === 'Charlando en vivo con la comunidad') return '';
  return t.slice(0, 60);
}

export const LiveBroadcastStage: React.FC<LiveBroadcastStageProps> = ({
  stream,
  currentUser,
  isBroadcaster: isBroadcasterProp,
  viewerCount,
  initialMediaStream,
  initialFacingMode,
  sendWs,
  subscribeWs,
  onEndLiveStream,
  onStreamStopped,
  topTabs,
  previewMode = false,
  onEnterLive,
  onExitLive,
  chatMessages = [],
  onSendLiveChat,
  isFollowingCreator = false,
  onToggleFollowCreator,
  onOpenProfile,
  onRequireAuth,
  onNotifyToast,
  onBattleUpdated,
  onSyncCurrentUser,
}) => {
  // Strict verification: only the stream owner can ever enter Host mode or trigger camera capture
  const isBroadcaster = Boolean(
    isBroadcasterProp && currentUser?.id && currentUser.id === stream.creatorId
  );

  // Broadcaster state
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(initialFacingMode);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [hasLocalVideo, setHasLocalVideo] = useState(false);
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [containFit, setContainFit] = useState(false);
  const [enhanceEnabled, setEnhanceEnabled] = useState(false);
  const [fallbackActive, setFallbackActive] = useState(false);

  // Broadcaster UI sheets & studio controls
  const [showHostWelcomeHint, setShowHostWelcomeHint] = useState(true);
  const [hostChatOpen, setHostChatOpen] = useState(false);
  const [hostSheet, setHostSheet] = useState<'none' | 'interact' | 'share' | 'effects' | 'more'>('none');
  const [hostGuestsOpen, setHostGuestsOpen] = useState(false);
  const [coHostSheetOpen, setCoHostSheetOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [endingStream, setEndingStream] = useState(false);
  const [isMirrored, setIsMirrored] = useState(false);
  const [isLivePaused, setIsLivePaused] = useState(false);
  const [activeFilterId, setActiveFilterId] = useState('normal');
  const [activeBackdrop, setActiveBackdrop] = useState<LiveBackdropId>('none');
  const [activeSticker, setActiveSticker] = useState<string | null>(null);
  const [activeMusic, setActiveMusic] = useState<LiveMusicTrackId>('none');
  const [musicVolume, setMusicVolume] = useState(0.5);
  const [voiceEffect, setVoiceEffect] = useState<LiveVoiceEffectId>('none');
  const [noiseReduction, setNoiseReduction] = useState(false);
  const [streamTitle, setStreamTitle] = useState(() =>
    normalizeLiveTitle(stream.liveTitle ?? stream.title)
  );
  const [titleDialogOpen, setTitleDialogOpen] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);
  const [streamResolution, setStreamResolution] = useState<LiveResolution>(
    stream.resolution || '720'
  );
  const [welcomeBanner, setWelcomeBanner] = useState(stream.welcomeBanner || '');
  const [commentsDisabled, setCommentsDisabled] = useState(Boolean(stream.commentsDisabled));
  const [giftsDisabled, setGiftsDisabled] = useState(Boolean(stream.giftsDisabled));
  const [showAboutMe, setShowAboutMe] = useState(stream.showAboutMe !== false);
  const [allowHighlights, setAllowHighlights] = useState(Boolean(stream.allowHighlights));
  const [campaignTitle, setCampaignTitle] = useState(stream.campaignTitle || '');
  const [campaignTarget, setCampaignTarget] = useState(stream.campaignTarget || 0);
  const [coHostQuery, setCoHostQuery] = useState('');
  const [coHostFilter, setCoHostFilter] = useState<'all' | 'live' | 'following'>('all');
  const [coHostCandidates, setCoHostCandidates] = useState<LiveBattleCandidate[]>([]);
  const [coHostLiveUsers, setCoHostLiveUsers] = useState<LiveBattleCandidate[]>([]);
  const [coHostFollowingUsers, setCoHostFollowingUsers] = useState<LiveBattleCandidate[]>([]);
  const [coHostLoading, setCoHostLoading] = useState(false);
  const [levelSheetOpen, setLevelSheetOpen] = useState(false);
  const [dailyRankingOpen, setDailyRankingOpen] = useState(false);
  const [dailyRankingTab, setDailyRankingTab] = useState<LeaderboardTab>('creators');
  const [dailyRankings, setDailyRankings] = useState<DailyRankingEntry[]>([]);
  const [donorRankings, setDonorRankings] = useState<DailyRankingEntry[]>([]);
  const [nextRankingResetAt, setNextRankingResetAt] = useState<string>('');
  const [creatorRankSummary, setCreatorRankSummary] = useState<LeaderboardRankSummary | null>(null);
  const [viewerDonorRankSummary, setViewerDonorRankSummary] =
    useState<LeaderboardRankSummary | null>(null);
  const [dailyRankingsLoading, setDailyRankingsLoading] = useState(false);
  const [creatorLevel, setCreatorLevel] = useState<number>(
    () => Math.max(1, stream.creator.creatorLevel ?? 1)
  );
  const [creatorCurrentXp, setCreatorCurrentXp] = useState<number>(
    () => Math.max(0, stream.creator.currentXp ?? 0)
  );
  const [creatorNextLevelXp, setCreatorNextLevelXp] = useState<number>(
    () => Math.max(100, stream.creator.nextLevelXp ?? 100)
  );
  const [creatorDailyRank, setCreatorDailyRank] = useState<number | null>(
    () => stream.creatorDailyRank ?? null
  );
  const [creatorDailyPoints, setCreatorDailyPoints] = useState<number>(
    () => stream.creatorDailyPoints ?? 0
  );
  const [creatorLiveXp, setCreatorLiveXp] = useState<number>(stream.creator.liveXp ?? 0);
  const [creatorLiveTapsCount, setCreatorLiveTapsCount] = useState<number>(
    stream.creator.liveTapsCount ?? 0
  );
  const [creatorLiveGiftsCount, setCreatorLiveGiftsCount] = useState<number>(
    stream.creator.liveGiftsCount ?? 0
  );
  const [audienceFavoritesEnabled, setAudienceFavoritesEnabled] = useState<boolean>(
    Boolean(stream.audienceFavorites)
  );
  const [vipDonorAlertEnabled, setVipDonorAlertEnabled] = useState<boolean>(
    Boolean(stream.vipDonorAlert)
  );
  const [roomDonors, setRoomDonors] = useState<LiveRoomSupporter[]>(() => stream.donors ?? []);
  const [roomFavorites, setRoomFavorites] = useState<LiveRoomSupporter[]>(
    () => stream.favorites ?? []
  );

  // Interactive LIVE overlays synced between host and viewers
  const [livePoll, setLivePoll] = useState<{
    id: string;
    question: string;
    options: [string, string];
    votes: [number, number];
    votedOption?: number;
  } | null>(null);
  const [liveChest, setLiveChest] = useState<{
    id: string;
    coins: number;
    expiresAt: number;
    claimed?: boolean;
  } | null>(null);
  const [chestSecondsLeft, setChestSecondsLeft] = useState(0);
  const [liveDrawing, setLiveDrawing] = useState<{ hint: string; dataUrl: string } | null>(null);
  const [giftGoal, setGiftGoal] = useState<{ label: string; target: number } | null>(null);

  // Viewer & interactive room state
  const [muted, setMuted] = useState(true);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [fallbackFrame, setFallbackFrame] = useState<string | null>(null);
  const [broadcasterOffline, setBroadcasterOffline] = useState(false);

  const [liveLikesCount, setLiveLikesCount] = useState<number>(stream.likesCount ?? 0);
  const [chatDraft, setChatDraft] = useState('');
  const [giftPickerOpen, setGiftPickerOpen] = useState(false);
  const [guestRequests, setGuestRequests] = useState<LiveGuestRequest[]>([]);
  const [guestSheetOpen, setGuestSheetOpen] = useState(false);
  const [cryptoRechargeOpen, setCryptoRechargeOpen] = useState(false);
  const [cryptoRechargePackId, setCryptoRechargePackId] = useState<string>('pack_welcome');
  const [memberJoinNotice, setMemberJoinNotice] = useState<string | null>(null);
  const [activeGift, setActiveGift] = useState<LiveGiftEvent | null>(null);
  const [highValueGift, setHighValueGift] = useState<{
    id: string;
    senderHandle: string;
    senderAvatarUrl?: string | null;
    targetHandle: string;
    giftName: string;
    giftEmoji: string;
    giftImageUrl?: string | null;
    points: number;
  } | null>(null);
  const [battleState, setBattleState] = useState<LiveBattleState | null>(
    () => stream.battleState ?? null
  );
  const [battleRemainingSec, setBattleRemainingSec] = useState<number>(0);
  const [battleActionBusy, setBattleActionBusy] = useState<boolean>(false);
  const [giftTargetCreatorId, setGiftTargetCreatorId] = useState<string | undefined>(undefined);
  const [activeSfxToast, setActiveSfxToast] = useState<string | null>(null);
  const [floatingHearts, setFloatingHearts] = useState<number[]>([]);
  const [tapBursts, setTapBursts] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const prevLevelRef = useRef<number>(getLiveLevelFromXp(stream.creator.liveXp ?? 0).level);
  const prevCreatorLevelRef = useRef<number>(Math.max(1, stream.creator.creatorLevel ?? 1));

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const viewerChatInputRef = useRef<HTMLInputElement | null>(null);
  const giftTimerRef = useRef<number | null>(null);
  const highValueGiftTimerRef = useRef<number | null>(null);
  const sfxTimerRef = useRef<number | null>(null);
  const memberJoinTimerRef = useRef<number | null>(null);

  // WebRTC PeerConnections + dynamic TURN/STUN config
  const rtcConfigRef = useRef<RTCConfiguration>(DEFAULT_RTC_CONFIG);
  const broadcasterPcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const pendingViewerIceRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingBroadcasterIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  useEffect(() => {
    let active = true;
    api
      .getLiveIceConfig()
      .then((cfg) => {
        if (active && Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
          rtcConfigRef.current = { iceServers: cfg.iceServers };
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setLiveLikesCount(stream.likesCount ?? 0);
  }, [stream.id, stream.likesCount]);

  useEffect(() => {
    if (!isBroadcaster || previewMode) return;
    setShowHostWelcomeHint(true);
    const timer = window.setTimeout(() => setShowHostWelcomeHint(false), 5000);
    return () => window.clearTimeout(timer);
  }, [isBroadcaster, previewMode, stream.id]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages.length]);

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setHasLocalVideo(false);
    setHasAudioTrack(false);
  }, []);

  const replaceTracksInPeers = useCallback(
    (media: MediaStream, overrideVoiceEffect?: LiveVoiceEffectId) => {
      const newVideoTrack = media.getVideoTracks()[0] || null;
      const mixedAudioTrack =
        setupBroadcastAudioPipeline(media, overrideVoiceEffect ?? voiceEffect) ||
        media.getAudioTracks()[0] ||
        null;
      broadcasterPcsRef.current.forEach((pc) => {
        pc.getSenders().forEach((sender) => {
          if (sender.track?.kind === 'video' && newVideoTrack) {
            sender.replaceTrack(newVideoTrack).catch(() => {});
          } else if (sender.track?.kind === 'audio' && mixedAudioTrack) {
            sender.replaceTrack(mixedAudioTrack).catch(() => {});
          }
        });
      });
    },
    [voiceEffect]
  );

  const startOrSwitchCamera = useCallback(
    async (
      targetFacing: 'user' | 'environment',
      explicitDeviceId?: string,
      stopExistingFirst = false
    ): Promise<boolean> => {
      setCameraError(null);
      if (stopExistingFirst && localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }

      const res = await requestCameraStream(targetFacing, {
        audio: true,
        deviceId: explicitDeviceId,
        resolution: stream.resolution || '720',
      });
      if (!res.stream) {
        setCameraError(res.errorMessage || 'No se pudo activar la cámara.');
        setHasLocalVideo(false);
        return false;
      }

      if (localStreamRef.current && localStreamRef.current !== res.stream) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      localStreamRef.current = res.stream;
      setFacingMode(res.resolvedFacing || targetFacing);
      setHasLocalVideo(res.stream.getVideoTracks().length > 0);
      setHasAudioTrack(res.hasAudio);
      setCamEnabled(true);
      setMicEnabled(res.hasAudio);
      attachStreamToVideo(localVideoRef.current, res.stream, true);
      replaceTracksInPeers(res.stream);

      const mixedAudio = getActiveBroadcastAudioTrack(res.stream);
      for (const [viewerId, pc] of broadcasterPcsRef.current.entries()) {
        if (pc.getSenders().length === 0) {
          res.stream.getVideoTracks().forEach((t) => pc.addTrack(t, res.stream!));
          if (mixedAudio) pc.addTrack(mixedAudio, res.stream);
          pc.createOffer()
            .then(async (offer) => {
              await pc.setLocalDescription(offer);
              sendWs({
                type: 'rtc:offer',
                streamId: stream.id,
                targetId: viewerId,
                sdp: pc.localDescription,
              });
            })
            .catch(() => {});
        }
      }
      return true;
    },
    [replaceTracksInPeers, sendWs, stream.id, stream.resolution]
  );

  // Broadcaster camera bootstrap (NEVER runs for viewers, and never triggers getUserMedia in preview)
  useEffect(() => {
    if (!isBroadcaster) return;

    const handoffLive =
      initialMediaStream &&
      initialMediaStream.getVideoTracks().some((t) => t.readyState === 'live');

    if (handoffLive && initialMediaStream) {
      localStreamRef.current = initialMediaStream;
      setCameraError(null);
      setHasLocalVideo(true);
      setHasAudioTrack(initialMediaStream.getAudioTracks().length > 0);
      setCamEnabled(true);
      setMicEnabled(initialMediaStream.getAudioTracks().length > 0);
      attachStreamToVideo(localVideoRef.current, initialMediaStream, true);
      if (!previewMode) {
        setupBroadcastAudioPipeline(initialMediaStream, voiceEffect);
      }

      const vTrack = initialMediaStream.getVideoTracks()[0];
      if (vTrack) {
        const settings = vTrack.getSettings() as MediaTrackSettings & { displaySurface?: string };
        const isScreenCapture =
          Boolean(settings.displaySurface) ||
          /screen|window|monitor|tab|display/i.test(vTrack.label || '');
        if (isScreenCapture) {
          setContainFit(true);
        }
        vTrack.onended = () => {
          setCamEnabled(false);
          onNotifyToast?.('La captura de pantalla finalizó.');
        };
      }
    } else if (!previewMode) {
      startOrSwitchCamera(facingMode);
    }

    if (previewMode) {
      return;
    }

    return () => {
      broadcasterPcsRef.current.forEach((pc) => pc.close());
      broadcasterPcsRef.current.clear();
      pendingBroadcasterIceRef.current.clear();
      teardownBroadcastAudioPipeline();
      stopLocalMedia();
      onStreamStopped?.();
    };
  }, [isBroadcaster, previewMode, stream.id]);

  useEffect(() => {
    if (isBroadcaster && localStreamRef.current && localVideoRef.current) {
      attachStreamToVideo(localVideoRef.current, localStreamRef.current, true);
    }
  }, [isBroadcaster, hasLocalVideo]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = muted;
      if (!muted) {
        remoteVideoRef.current.play().catch(() => {});
      }
    }
    if (!isBroadcaster) {
      if (muted || hasRemoteVideo) {
        stopAmbientMusic();
      } else if (activeMusic !== 'none') {
        startAmbientMusic(activeMusic, musicVolume);
      }
    }
  }, [muted, isBroadcaster, hasRemoteVideo, activeMusic, musicVolume]);

  const handleFlipCamera = async () => {
    const prevFacing = facingMode;
    const nextFacing = prevFacing === 'user' ? 'environment' : 'user';
    const currentDeviceId = localStreamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId;
    const devices = await listVideoInputDevices();
    let targetDeviceId = pickVideoDeviceForFacing(nextFacing, devices, currentDeviceId);

    if (!targetDeviceId && devices.length > 1) {
      // Let exact facingMode run first when labels aren't descriptive; only pass fallback deviceId if needed
      targetDeviceId = undefined;
    }

    setFacingMode(nextFacing);
    let ok = await startOrSwitchCamera(nextFacing, targetDeviceId, true);

    if (!ok && devices.length > 1) {
      const altDevice = devices.find((d) => d.deviceId && d.deviceId !== currentDeviceId);
      if (altDevice?.deviceId) {
        ok = await startOrSwitchCamera(nextFacing, altDevice.deviceId, true);
      }
    }

    if (ok) {
      onNotifyToast?.(
        nextFacing === 'environment' ? 'Cámara trasera activada.' : 'Cámara frontal activada.'
      );
    } else {
      setFacingMode(prevFacing);
      await startOrSwitchCamera(prevFacing, currentDeviceId, true);
      onNotifyToast?.('No se pudo cambiar de cámara en este dispositivo.');
    }
  };

  const handleToggleMic = () => {
    const media = localStreamRef.current;
    if (!media) return;
    const next = !micEnabled;
    media.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setMicEnabled(next);
  };

  const handleToggleCam = () => {
    const next = !camEnabled;
    const media = localStreamRef.current;
    if (media) {
      media.getVideoTracks().forEach((t) => {
        t.enabled = next;
      });
    }
    setCamEnabled(next);
  };

  const handleTogglePause = () => {
    const nextPaused = !isLivePaused;
    setIsLivePaused(nextPaused);
    const media = localStreamRef.current;
    if (media) {
      media.getVideoTracks().forEach((t) => {
        t.enabled = !nextPaused;
      });
      if (nextPaused) {
        media.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      } else {
        media.getAudioTracks().forEach((t) => {
          t.enabled = micEnabled;
        });
      }
    }
    setCamEnabled(!nextPaused);
    sendWs({
      type: 'live:interactive',
      streamId: stream.id,
      kind: 'pause',
      payload: { paused: nextPaused },
    });
    onNotifyToast?.(nextPaused ? 'Transmisión en pausa.' : 'Transmisión reanudada.');
  };

  const handleToggleNoiseReduction = async () => {
    const next = !noiseReduction;
    setNoiseReduction(next);
    const applied = await applyMicNoiseSuppression(localStreamRef.current, next);
    onNotifyToast?.(
      next
        ? applied
          ? 'Reducción de ruido de fondo activada.'
          : 'Modo de filtro de voz activado.'
        : 'Reducción de ruido desactivada.'
    );
  };

  const handleSelectVoiceEffect = (nextVoice: LiveVoiceEffectId) => {
    setVoiceEffect(nextVoice);
    if (localStreamRef.current) {
      replaceTracksInPeers(localStreamRef.current, nextVoice);
    } else {
      setupBroadcastAudioPipeline(null, nextVoice);
    }
    sendWs({
      type: 'live:interactive',
      streamId: stream.id,
      kind: 'voice',
      payload: { voiceEffect: nextVoice },
    });
  };

  const triggerSfxToast = (effectId: LiveSoundEffectId) => {
    const label = SFX_LABELS[effectId];
    if (!label) return;
    setActiveSfxToast(label);
    if (sfxTimerRef.current) window.clearTimeout(sfxTimerRef.current);
    sfxTimerRef.current = window.setTimeout(() => {
      setActiveSfxToast(null);
    }, 2400);
  };

  const handlePlayHostSoundEffect = (effectId: LiveSoundEffectId) => {
    playSoundEffect(effectId);
    triggerSfxToast(effectId);
    sendWs({
      type: 'live:interactive',
      streamId: stream.id,
      kind: 'sfx',
      payload: { effectId },
    });
  };

  const applyAdaptiveVideoBitrate = useCallback(
    async (pc: RTCPeerConnection) => {
      const baseMax = streamResolution === '1080' ? 2_200_000 : 1_250_000;
      const peerCount = Math.max(1, broadcasterPcsRef.current.size);
      const scaledMax =
        peerCount > 3
          ? Math.max(450_000, Math.round(baseMax / Math.sqrt(peerCount / 2)))
          : baseMax;
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind !== 'video') continue;
        try {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = scaledMax;
          await sender.setParameters(params);
        } catch {
          // ignore if browser blocks setParameters
        }
      }
    },
    [streamResolution]
  );

  const createOfferForViewer = useCallback(
    async (viewerId: string) => {
      const existing = broadcasterPcsRef.current.get(viewerId);
      if (existing) {
        existing.close();
        broadcasterPcsRef.current.delete(viewerId);
      }

      const pc = new RTCPeerConnection(rtcConfigRef.current);
      broadcasterPcsRef.current.set(viewerId, pc);

      const media = localStreamRef.current;
      if (media) {
        media.getVideoTracks().forEach((track) => {
          pc.addTrack(track, media);
        });
        const mixedAudio = getActiveBroadcastAudioTrack(media);
        if (mixedAudio) {
          pc.addTrack(mixedAudio, media);
        } else {
          media.getAudioTracks().forEach((track) => pc.addTrack(track, media));
        }
        void applyAdaptiveVideoBitrate(pc);
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          sendWs({
            type: 'rtc:ice',
            streamId: stream.id,
            targetId: viewerId,
            candidate: e.candidate.toJSON(),
          });
        }
      };

      let broadcasterIceRestarted = false;
      pc.oniceconnectionstatechange = () => {
        if (pc.iceConnectionState === 'disconnected' && !broadcasterIceRestarted) {
          broadcasterIceRestarted = true;
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          pc.close();
          if (broadcasterPcsRef.current.get(viewerId) === pc) {
            broadcasterPcsRef.current.delete(viewerId);
          }
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'rtc:offer',
          streamId: stream.id,
          targetId: viewerId,
          sdp: pc.localDescription,
        });
      } catch {
        pc.close();
        broadcasterPcsRef.current.delete(viewerId);
      }
    },
    [applyAdaptiveVideoBitrate, sendWs, stream.id]
  );

  // Broadcaster WebSocket signaling
  useEffect(() => {
    if (!isBroadcaster) return;
    return subscribeWs(async (msg) => {
      if (msg.streamId && msg.streamId !== stream.id) return;

      if (msg.type === 'rtc:viewer-joined' && msg.viewerId) {
        await createOfferForViewer(msg.viewerId);
        return;
      }

      if (msg.type === 'rtc:answer' && msg.fromId && msg.sdp) {
        const pc = broadcasterPcsRef.current.get(msg.fromId);
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          const queued = pendingBroadcasterIceRef.current.get(msg.fromId) || [];
          pendingBroadcasterIceRef.current.delete(msg.fromId);
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
        } catch {
          // ignore
        }
        return;
      }

      if (msg.type === 'rtc:ice' && msg.fromId && msg.candidate) {
        const pc = broadcasterPcsRef.current.get(msg.fromId);
        if (!pc) return;
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        } else {
          const list = pendingBroadcasterIceRef.current.get(msg.fromId) || [];
          list.push(msg.candidate);
          pendingBroadcasterIceRef.current.set(msg.fromId, list);
        }
        return;
      }

      if (msg.type === 'rtc:request-fallback') {
        setFallbackActive(true);
      }
    });
  }, [isBroadcaster, stream.id, subscribeWs, createOfferForViewer]);

  // Live likes, gifts, donors, favorites, settings & interactive overlays
  useEffect(() => {
    setCreatorLiveXp(stream.creator.liveXp ?? 0);
    setCreatorLiveTapsCount(stream.creator.liveTapsCount ?? 0);
    setCreatorLiveGiftsCount(stream.creator.liveGiftsCount ?? 0);
    setAudienceFavoritesEnabled(Boolean(stream.audienceFavorites));
    setVipDonorAlertEnabled(Boolean(stream.vipDonorAlert));
    setStreamTitle(normalizeLiveTitle(stream.liveTitle ?? stream.title));
    setStreamResolution(stream.resolution || '720');
    setWelcomeBanner(stream.welcomeBanner || '');
    setCommentsDisabled(Boolean(stream.commentsDisabled));
    setGiftsDisabled(Boolean(stream.giftsDisabled));
    setShowAboutMe(stream.showAboutMe !== false);
    setAllowHighlights(Boolean(stream.allowHighlights));
    setCampaignTitle(stream.campaignTitle || '');
    setCampaignTarget(stream.campaignTarget || 0);
    setRoomDonors(stream.donors ?? []);
    setRoomFavorites(stream.favorites ?? []);
    setBattleState(stream.battleState ?? null);
    setCreatorLevel(Math.max(1, stream.creator.creatorLevel ?? 1));
    setCreatorCurrentXp(Math.max(0, stream.creator.currentXp ?? 0));
    setCreatorNextLevelXp(Math.max(100, stream.creator.nextLevelXp ?? 100));
    setCreatorDailyRank(stream.creatorDailyRank ?? null);
    setCreatorDailyPoints(stream.creatorDailyPoints ?? 0);
    prevLevelRef.current = getLiveLevelFromXp(stream.creator.liveXp ?? 0).level;
    prevCreatorLevelRef.current = Math.max(1, stream.creator.creatorLevel ?? 1);
  }, [
    stream.id,
    stream.title,
    stream.liveTitle,
    stream.resolution,
    stream.welcomeBanner,
    stream.commentsDisabled,
    stream.giftsDisabled,
    stream.showAboutMe,
    stream.allowHighlights,
    stream.campaignTitle,
    stream.campaignTarget,
    stream.creator.liveXp,
    stream.creator.creatorLevel,
    stream.creator.currentXp,
    stream.creator.nextLevelXp,
    stream.creator.liveTapsCount,
    stream.creator.liveGiftsCount,
    stream.audienceFavorites,
    stream.vipDonorAlert,
    stream.donors,
    stream.favorites,
    stream.battleState,
    stream.creatorDailyRank,
    stream.creatorDailyPoints,
  ]);

  const loadDailyRankings = useCallback(async (showSpinner = false) => {
    if (showSpinner) setDailyRankingsLoading(true);
    try {
      const res = await api.getDailyRankings(stream.creatorId);
      setNextRankingResetAt(res.nextResetAt || '');
      setDailyRankings(res.rankings || []);
      setDonorRankings(res.donorRankings || []);
      if (res.creatorRank) {
        setCreatorRankSummary(res.creatorRank);
        setCreatorDailyRank(res.creatorRank.rank);
        setCreatorDailyPoints(res.creatorRank.points);
      }
      setViewerDonorRankSummary(res.viewerDonorRank ?? null);
    } catch {
      // ignore transient error
    } finally {
      if (showSpinner) setDailyRankingsLoading(false);
    }
  }, [stream.creatorId]);

  const showLeaderboardModal = useCallback((initialTab: LeaderboardTab = 'creators') => {
    setDailyRankingTab(initialTab);
    setDailyRankingOpen(true);
  }, []);

  useEffect(() => {
    void loadDailyRankings(false);
  }, [loadDailyRankings]);

  useEffect(() => {
    if (dailyRankingOpen) {
      void loadDailyRankings(true);
    }
  }, [dailyRankingOpen, loadDailyRankings]);

  // Real-time PK battle countdown timer (MM:SS)
  useEffect(() => {
    if (!battleState || battleState.status !== 'ACTIVE' || !battleState.endTime) {
      setBattleRemainingSec(battleState?.status === 'PREPARING' ? battleState.durationSeconds : 0);
      return;
    }
    const endMs = Date.parse(battleState.endTime);
    if (!Number.isFinite(endMs)) {
      setBattleRemainingSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((endMs - Date.now()) / 1000));
      setBattleRemainingSec(rem);
      if (rem <= 0) {
        setBattleState((prev) => {
          if (!prev || prev.status !== 'ACTIVE') return prev;
          const entries = Object.entries(prev.scores || {}).sort(
            (a, b) => (b[1]?.totalPoints || 0) - (a[1]?.totalPoints || 0)
          );
          const winnerId =
            entries.length >= 2 && (entries[0][1]?.totalPoints || 0) !== (entries[1][1]?.totalPoints || 0)
              ? entries[0][0]
              : null;
          return { ...prev, status: 'ENDED', winnerCreatorId: winnerId };
        });
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [battleState]);

  // Countdown timer for active Treasure Chest overlay
  useEffect(() => {
    if (!liveChest) {
      setChestSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((liveChest.expiresAt - Date.now()) / 1000));
      setChestSecondsLeft(rem);
      if (rem <= 0) {
        setLiveChest(null);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [liveChest]);

  useEffect(() => {
    return subscribeWs((msg) => {
      if (msg.streamId && msg.streamId !== stream.id) return;

      const syncXpFromMsg = () => {
        if (typeof msg.creatorLiveXp === 'number') {
          setCreatorLiveXp(msg.creatorLiveXp);
          const nextInfo = getLiveLevelFromXp(msg.creatorLiveXp);
          if (nextInfo.level > prevLevelRef.current) {
            prevLevelRef.current = nextInfo.level;
          }
        }
        if (typeof msg.creatorLevel === 'number') {
          const nextLvl = Math.max(1, msg.creatorLevel);
          if (nextLvl > prevCreatorLevelRef.current) {
            prevCreatorLevelRef.current = nextLvl;
            onNotifyToast?.(`🎉 ¡Creador subió al Nivel ${nextLvl}!`);
          }
          setCreatorLevel(nextLvl);
        }
        if (typeof msg.currentXp === 'number') {
          setCreatorCurrentXp(Math.max(0, msg.currentXp));
        }
        if (typeof msg.nextLevelXp === 'number') {
          setCreatorNextLevelXp(Math.max(100, msg.nextLevelXp));
        }
        if (msg.creatorDailyRank !== undefined) {
          setCreatorDailyRank(msg.creatorDailyRank ?? null);
        }
        if (typeof msg.creatorDailyPoints === 'number') {
          setCreatorDailyPoints(msg.creatorDailyPoints);
        }
        if (typeof msg.creatorLiveTapsCount === 'number') {
          setCreatorLiveTapsCount(msg.creatorLiveTapsCount);
        }
        if (typeof msg.creatorLiveGiftsCount === 'number') {
          setCreatorLiveGiftsCount(msg.creatorLiveGiftsCount);
        }
      };

      const applyRoomSettingsFromMsg = () => {
        if (typeof msg.liveTitle === 'string') {
          setStreamTitle(normalizeLiveTitle(msg.liveTitle));
        } else if (typeof msg.title === 'string') {
          setStreamTitle(normalizeLiveTitle(msg.title));
        }
        if (msg.resolution) {
          setStreamResolution(msg.resolution);
        }
        if (typeof msg.welcomeBanner === 'string') {
          setWelcomeBanner(msg.welcomeBanner);
        }
        if (typeof msg.audienceFavorites === 'boolean') {
          setAudienceFavoritesEnabled(msg.audienceFavorites);
        }
        if (typeof msg.vipDonorAlert === 'boolean') {
          setVipDonorAlertEnabled(msg.vipDonorAlert);
        }
        if (typeof msg.commentsDisabled === 'boolean') {
          setCommentsDisabled(msg.commentsDisabled);
        }
        if (typeof msg.giftsDisabled === 'boolean') {
          setGiftsDisabled(msg.giftsDisabled);
        }
        if (typeof msg.showAboutMe === 'boolean') {
          setShowAboutMe(msg.showAboutMe);
        }
        if (typeof msg.allowHighlights === 'boolean') {
          setAllowHighlights(msg.allowHighlights);
        }
        if (typeof msg.campaignTitle === 'string') {
          setCampaignTitle(msg.campaignTitle);
        }
        if (typeof msg.campaignTarget === 'number') {
          setCampaignTarget(msg.campaignTarget);
        }
      };

      if (msg.type === 'live:sync') {
        if (typeof msg.likesCount === 'number') setLiveLikesCount(msg.likesCount);
        if (Array.isArray(msg.donors)) setRoomDonors(msg.donors);
        if (Array.isArray(msg.favorites)) setRoomFavorites(msg.favorites);
        if (Array.isArray(msg.guestRequests)) setGuestRequests(msg.guestRequests);
        if (msg.battleState !== undefined) setBattleState(msg.battleState ?? null);
        applyRoomSettingsFromMsg();
        syncXpFromMsg();
        if (msg.interactiveState && !isBroadcaster) {
          const st = msg.interactiveState;
          if (st.filterId) setActiveFilterId(st.filterId);
          if (typeof st.enhanceEnabled === 'boolean') setEnhanceEnabled(st.enhanceEnabled);
          if (st.backdropId) setActiveBackdrop(st.backdropId as LiveBackdropId);
          if (st.sticker !== undefined) setActiveSticker(st.sticker);
          if (st.musicTrackId) setActiveMusic(st.musicTrackId as LiveMusicTrackId);
          if (typeof st.musicVolume === 'number') setMusicVolume(st.musicVolume);
          if (typeof st.isPaused === 'boolean') setIsLivePaused(st.isPaused);
          if (st.activePoll) {
            setLivePoll({ ...st.activePoll });
          } else {
            setLivePoll(null);
          }
          if (st.activeChest) {
            setLiveChest({ ...st.activeChest });
          }
          if (st.activeGiftGoal) {
            setGiftGoal(st.activeGiftGoal);
          }
          if (st.activeDrawing) {
            setLiveDrawing(st.activeDrawing);
          }
        }
      } else if (msg.type === 'live:settings-updated') {
        applyRoomSettingsFromMsg();
      } else if (msg.type === 'live:interactive' && msg.kind) {
        const p = (msg.payload || {}) as Record<string, unknown>;
        if (msg.kind === 'poll' && typeof p.question === 'string' && Array.isArray(p.options)) {
          setLivePoll({
            id: typeof p.id === 'string' ? p.id : String(Date.now()),
            question: p.question,
            options: [String(p.options[0] || 'Opción 1'), String(p.options[1] || 'Opción 2')],
            votes: [0, 0],
          });
        } else if (msg.kind === 'poll-clear') {
          setLivePoll(null);
        } else if (
          msg.kind === 'poll-vote' &&
          typeof p.pollId === 'string' &&
          (p.optionIndex === 0 || p.optionIndex === 1)
        ) {
          const optIdx = p.optionIndex;
          setLivePoll((prev) => {
            if (!prev || prev.id !== p.pollId) return prev;
            const nextVotes: [number, number] = [prev.votes[0], prev.votes[1]];
            nextVotes[optIdx] += 1;
            return { ...prev, votes: nextVotes };
          });
        } else if (msg.kind === 'chest' && typeof p.coins === 'number') {
          setLiveChest({
            id: typeof p.id === 'string' ? p.id : String(Date.now()),
            coins: p.coins,
            expiresAt: typeof p.expiresAt === 'number' ? p.expiresAt : Date.now() + 30000,
          });
        } else if (msg.kind === 'gift-goal' && typeof p.label === 'string') {
          setGiftGoal({
            label: p.label,
            target: typeof p.target === 'number' ? p.target : 10,
          });
        } else if (msg.kind === 'gift-goal-clear') {
          setGiftGoal(null);
        } else if (msg.kind === 'drawing' && typeof p.dataUrl === 'string') {
          setLiveDrawing({
            hint: typeof p.hint === 'string' ? p.hint : '¡Adivina qué dibujé!',
            dataUrl: p.dataUrl,
          });
        } else if (msg.kind === 'drawing-clear') {
          setLiveDrawing(null);
        } else if (msg.kind === 'sticker') {
          setActiveSticker(typeof p.emoji === 'string' ? p.emoji : null);
        } else if (msg.kind === 'backdrop' && typeof p.backdrop === 'string') {
          setActiveBackdrop(p.backdrop as LiveBackdropId);
        } else if (msg.kind === 'filter' && typeof p.filterId === 'string') {
          setActiveFilterId(p.filterId);
        } else if (msg.kind === 'enhance') {
          setEnhanceEnabled(Boolean(p.enabled));
        } else if (msg.kind === 'music') {
          if (typeof p.trackId === 'string') setActiveMusic(p.trackId as LiveMusicTrackId);
          if (typeof p.volume === 'number') {
            setMusicVolume(p.volume);
            setAmbientMusicVolume(p.volume);
          }
        } else if (msg.kind === 'sfx' && typeof p.effectId === 'string' && !isBroadcaster) {
          const effId = p.effectId as LiveSoundEffectId;
          triggerSfxToast(effId);
          if (!muted && !hasRemoteVideo) {
            playSoundEffect(effId);
          }
        } else if (msg.kind === 'pause') {
          setIsLivePaused(Boolean(p.paused));
        }
      } else if (msg.type === 'live:chat') {
        if (Array.isArray(msg.favorites)) setRoomFavorites(msg.favorites);
      } else if (msg.type === 'live:like') {
        if (typeof msg.likesCount === 'number') setLiveLikesCount(msg.likesCount);
        if (Array.isArray(msg.favorites)) setRoomFavorites(msg.favorites);
        syncXpFromMsg();
      } else if (msg.type === 'live:gift' && msg.gift) {
        const gift = msg.gift;
        setActiveGift(gift);
        if (msg.battleState) {
          setBattleState(msg.battleState);
        }
        if ((gift.points ?? 0) >= 1000) {
          const targetHandle =
            gift.targetCreatorId &&
            stream.battleOpponentId &&
            gift.targetCreatorId === stream.battleOpponentId &&
            stream.battleOpponentHandle
              ? stream.battleOpponentHandle
              : stream.creator.handle;
          setHighValueGift({
            id: gift.id,
            senderHandle: gift.handle,
            senderAvatarUrl: gift.avatarUrl ?? null,
            targetHandle,
            giftName: gift.giftName,
            giftEmoji: gift.giftEmoji,
            giftImageUrl: gift.giftImageUrl ?? null,
            points: gift.points ?? 1000,
          });
          if (highValueGiftTimerRef.current) window.clearTimeout(highValueGiftTimerRef.current);
          highValueGiftTimerRef.current = window.setTimeout(() => {
            setHighValueGift(null);
          }, 4500);
        }
        syncXpFromMsg();
        void loadDailyRankings(false);
        if (Array.isArray(msg.favorites)) {
          setRoomFavorites(msg.favorites);
        }
        if (Array.isArray(msg.donors)) {
          setRoomDonors(msg.donors);
        } else {
          setRoomDonors((prev) => {
            const idx = prev.findIndex((d) => d.userId === gift.userId);
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = {
                ...copy[idx],
                giftsCount: copy[idx].giftsCount + (gift.count || 1),
                score: copy[idx].score + 25 * (gift.count || 1),
                lastGiftName: gift.giftName,
                lastGiftEmoji: gift.giftEmoji,
                updatedAt: gift.createdAt,
              };
              return copy.sort((a, b) => b.score - a.score);
            }
            return [
              {
                userId: gift.userId,
                handle: gift.handle,
                displayName: gift.displayName,
                avatarUrl: gift.avatarUrl ?? null,
                giftsCount: gift.count || 1,
                tapsCount: 0,
                score: 25 * (gift.count || 1),
                lastGiftName: gift.giftName,
                lastGiftEmoji: gift.giftEmoji,
                updatedAt: gift.createdAt,
              },
              ...prev,
            ];
          });
        }
        if (giftTimerRef.current) window.clearTimeout(giftTimerRef.current);
        giftTimerRef.current = window.setTimeout(() => {
          setActiveGift(null);
        }, 4200);
      } else if (msg.type === 'live:gift-error' && typeof msg.error === 'string') {
        onNotifyToast?.(msg.error);
        setGiftPickerOpen(false);
        if (typeof msg.requiredCoins === 'number') {
          setCryptoRechargePackId('pack_welcome');
          setCryptoRechargeOpen(true);
        }
      } else if (msg.type === 'live:battle-state' || msg.type === 'live:battle-updated') {
        if (msg.battleState !== undefined) {
          setBattleState(msg.battleState ?? null);
        }
      } else if (msg.type === 'live:guest-requests' && Array.isArray(msg.guestRequests)) {
        setGuestRequests(msg.guestRequests);
      } else if (msg.type === 'live:guest-accepted' && msg.guest) {
        onNotifyToast?.(
          `${msg.guest.displayName || `@${msg.guest.handle}`} se unió como invitado/a.`
        );
        if (msg.battleState !== undefined) {
          setBattleState(msg.battleState ?? null);
        }
        if (onBattleUpdated) {
          onBattleUpdated({
            ...stream,
            battleOpponentId: msg.guest.userId,
            battleOpponentHandle: msg.guest.handle,
            battleOpponentDisplayName: msg.guest.displayName,
            battleId: msg.battleId ?? stream.battleId ?? null,
            battleState: msg.battleState ?? stream.battleState ?? null,
          });
        }
      } else if (msg.type === 'live:member-joined') {
        const who = msg.displayName || (msg.handle ? `@${msg.handle}` : 'Un espectador');
        setMemberJoinNotice(`${who} se unió`);
        if (memberJoinTimerRef.current) window.clearTimeout(memberJoinTimerRef.current);
        memberJoinTimerRef.current = window.setTimeout(() => {
          setMemberJoinNotice(null);
        }, 4200);
      } else if (msg.type === 'wallet:updated' && msg.wallet && onSyncCurrentUser) {
        const w = msg.wallet as {
          coinsBalance?: number;
          walletBalanceUsd?: number;
          donationBalanceUsd?: number;
          donationCoinsReceived?: number;
        };
        onSyncCurrentUser((prev) => ({
          ...prev,
          coinsBalance: w.coinsBalance ?? prev.coinsBalance,
          walletBalanceUsd: w.walletBalanceUsd ?? prev.walletBalanceUsd,
          donationBalanceUsd: w.donationBalanceUsd ?? prev.donationBalanceUsd,
          donationCoinsReceived: w.donationCoinsReceived ?? prev.donationCoinsReceived,
        }));
      }
    });
  }, [stream.id, subscribeWs, onNotifyToast, onBattleUpdated, onSyncCurrentUser]);

  useEffect(() => {
    return () => {
      if (giftTimerRef.current) window.clearTimeout(giftTimerRef.current);
      if (highValueGiftTimerRef.current) window.clearTimeout(highValueGiftTimerRef.current);
      if (sfxTimerRef.current) window.clearTimeout(sfxTimerRef.current);
      if (memberJoinTimerRef.current) window.clearTimeout(memberJoinTimerRef.current);
      if (!isBroadcaster) stopAmbientMusic();
    };
  }, [isBroadcaster]);

  // Broadcaster fallback frame relay
  useEffect(() => {
    if (!isBroadcaster || !fallbackActive || !hasLocalVideo) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const id = window.setInterval(() => {
      const video = localVideoRef.current;
      if (!video || !ctx || video.readyState < 2 || !camEnabled) return;
      const w = 320;
      const h = Math.max(180, Math.round((video.videoHeight / (video.videoWidth || 1)) * w)) || 568;
      canvas.width = w;
      canvas.height = h;
      const filterObj = LIVE_FILTERS.find((f) => f.id === activeFilterId);
      const parts: string[] = [];
      if (enhanceEnabled) parts.push('brightness(1.08) contrast(1.05) saturate(1.12)');
      if (filterObj && filterObj.css !== 'none') parts.push(filterObj.css);
      ctx.filter = parts.length > 0 ? parts.join(' ') : 'none';
      ctx.drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.52);
      if (dataUrl.length < 175_000) {
        sendWs({
          type: 'rtc:frame',
          streamId: stream.id,
          dataUrl,
        });
      }
    }, 180);

    return () => window.clearInterval(id);
  }, [
    isBroadcaster,
    fallbackActive,
    hasLocalVideo,
    camEnabled,
    activeFilterId,
    enhanceEnabled,
    sendWs,
    stream.id,
  ]);

  // Viewer WebRTC + fallback receiver
  useEffect(() => {
    if (isBroadcaster) return;
    setHasRemoteVideo(false);
    setFallbackFrame(null);
    setBroadcasterOffline(false);

    let gotVideo = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!gotVideo) {
        sendWs({ type: 'rtc:request-fallback', streamId: stream.id });
      }
    }, 4500);

    const closeViewerPc = () => {
      if (viewerPcRef.current) {
        viewerPcRef.current.close();
        viewerPcRef.current = null;
      }
      pendingViewerIceRef.current = [];
    };

    const unsubscribe = subscribeWs(async (msg) => {
      if (msg.streamId && msg.streamId !== stream.id) return;

      if (msg.type === 'rtc:broadcaster-ready') {
        setBroadcasterOffline(false);
        return;
      }

      if (msg.type === 'rtc:broadcaster-left') {
        gotVideo = false;
        setHasRemoteVideo(false);
        setFallbackFrame(null);
        setBroadcasterOffline(true);
        closeViewerPc();
        return;
      }

      if (msg.type === 'rtc:frame' && msg.dataUrl) {
        gotVideo = true;
        setBroadcasterOffline(false);
        setFallbackFrame(msg.dataUrl);
        return;
      }

      if (msg.type === 'rtc:offer' && msg.fromId && msg.sdp) {
        closeViewerPc();
        const pc = new RTCPeerConnection(rtcConfigRef.current);
        viewerPcRef.current = pc;

        pc.ontrack = (event) => {
          const [remoteStream] = event.streams;
          if (remoteStream) {
            gotVideo = true;
            setBroadcasterOffline(false);
            setHasRemoteVideo(true);
            attachStreamToVideo(remoteVideoRef.current, remoteStream, muted);
          }
        };

        pc.onicecandidate = (e) => {
          if (e.candidate && msg.fromId) {
            sendWs({
              type: 'rtc:ice',
              streamId: stream.id,
              targetId: msg.fromId,
              candidate: e.candidate.toJSON(),
            });
          }
        };

        let iceRestarted = false;
        pc.oniceconnectionstatechange = () => {
          if (pc.iceConnectionState === 'disconnected' && !iceRestarted) {
            iceRestarted = true;
            try {
              pc.restartIce();
            } catch {
              // ignore
            }
          } else if (pc.iceConnectionState === 'failed') {
            if (!iceRestarted) {
              iceRestarted = true;
              try {
                pc.restartIce();
                return;
              } catch {
                // fallback below
              }
            }
            sendWs({ type: 'rtc:request-fallback', streamId: stream.id });
          }
        };

        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          for (const cand of pendingViewerIceRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingViewerIceRef.current = [];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWs({
            type: 'rtc:answer',
            streamId: stream.id,
            targetId: msg.fromId,
            sdp: pc.localDescription,
          });
        } catch {
          sendWs({ type: 'rtc:request-fallback', streamId: stream.id });
        }
        return;
      }

      if (msg.type === 'rtc:ice' && msg.candidate) {
        const pc = viewerPcRef.current;
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {});
        } else {
          pendingViewerIceRef.current.push(msg.candidate);
        }
      }
    });

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
      closeViewerPc();
    };
  }, [isBroadcaster, stream.id, sendWs, subscribeWs]);

  const handleSendLike = () => {
    setLiveLikesCount((c) => c + 1);
    const stamp = Date.now() + Math.random();
    setFloatingHearts((prev) => [...prev.slice(-6), stamp]);
    window.setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((id) => id !== stamp));
    }, 1100);
    sendWs({ type: 'live:like', streamId: stream.id });
  };

  const handleSendGift = (gift: {
    name: string;
    emoji: string;
    imageUrl?: string;
    cost?: number;
    points?: number;
    targetCreatorId?: string;
  }) => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    const targetId = gift.targetCreatorId || stream.creatorId;
    if (currentUser.id === targetId) {
      onNotifyToast?.('No puedes enviarte regalos a ti mismo.');
      return;
    }
    sendWs({
      type: 'live:gift',
      streamId: stream.id,
      giftName: gift.name,
      giftEmoji: gift.emoji,
      ...(gift.imageUrl ? { giftImageUrl: gift.imageUrl } : {}),
      ...(gift.targetCreatorId ? { targetCreatorId: gift.targetCreatorId } : {}),
    });
    setGiftPickerOpen(false);
  };

  const handleRequestGuest = () => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    sendWs({ type: 'live:guest-request', streamId: stream.id });
    onNotifyToast?.('Solicitud de invitado enviada al anfitrión.');
  };

  const handleCancelGuest = () => {
    if (!currentUser) return;
    sendWs({ type: 'live:guest-cancel', streamId: stream.id });
    onNotifyToast?.('Solicitud de invitado cancelada.');
  };

  const handleRespondGuest = (targetUserId: string, action: 'accept' | 'decline') => {
    sendWs({
      type: 'live:guest-respond',
      streamId: stream.id,
      targetUserId,
      action,
    });
  };

  const handleChestAction = () => {
    if (liveChest && !liveChest.claimed) {
      sendWs({
        type: 'live:interactive',
        streamId: stream.id,
        kind: 'chest-claim',
        payload: { chestId: liveChest.id },
      });
      setLiveChest((prev) => (prev ? { ...prev, claimed: true } : prev));
      onNotifyToast?.(`¡Reclamaste el cofre de ${liveChest.coins} monedas!`);
      return;
    }
    onNotifyToast?.('Cuando el creador lance un Cofre del tesoro aparecerá aquí para abrirlo.');
  };

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    const body = chatDraft.trim();
    if (!body) return;
    onSendLiveChat?.(stream.id, body);
    setChatDraft('');
  };

  const handleShareLive = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${stream.creator.displayName || `@${stream.creator.handle}`} en vivo en ViroKlipz`,
          url,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard?.writeText(url).catch(() => {});
    onNotifyToast?.('Enlace del LIVE copiado.');
  };

  const handleScreenTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const burstId = Date.now() + Math.random();
    setTapBursts((prev) => [...prev.slice(-10), { id: burstId, x, y }]);
    window.setTimeout(() => {
      setTapBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 850);
    handleSendLike();
  };

  const loadCoHostCandidates = useCallback(async (query: string) => {
    setCoHostLoading(true);
    try {
      const res = await api.searchBattleUsers(query);
      setCoHostCandidates(res.users || []);
      setCoHostLiveUsers(res.liveUsers ?? (res.users || []).filter((u) => u.isLiveNow));
      setCoHostFollowingUsers(
        res.followingUsers ?? (res.users || []).filter((u) => u.isFollowing)
      );
    } catch {
      setCoHostCandidates([]);
      setCoHostLiveUsers([]);
      setCoHostFollowingUsers([]);
    } finally {
      setCoHostLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!coHostSheetOpen) return;
    loadCoHostCandidates(coHostQuery);
  }, [coHostSheetOpen, coHostQuery, loadCoHostCandidates]);

  const handleSelectCoHost = async (opponentId: string | null) => {
    try {
      const res = await api.updateLiveBattle(stream.id, opponentId);
      if (res.stream) {
        onBattleUpdated?.(res.stream);
      }
      setCoHostSheetOpen(false);
      onNotifyToast?.(
        opponentId
          ? 'Emisión LIVE conjunta activada.'
          : 'Emisión LIVE conjunta finalizada.'
      );
    } catch {
      onNotifyToast?.('No se pudo actualizar la invitación conjunta.');
    }
  };

  const handleOpenTitleDialog = () => {
    setTitleDraft(streamTitle);
    setTitleDialogOpen(true);
  };

  const handleSaveLiveTitle = async () => {
    if (savingTitle) return;
    const nextTitle = titleDraft.trim().slice(0, 60);
    setSavingTitle(true);
    try {
      const res = await api.updateLiveRoomSettings(stream.id, { title: nextTitle });
      setStreamTitle(nextTitle);
      if (res.stream && onBattleUpdated) {
        onBattleUpdated(res.stream);
      }
      setTitleDialogOpen(false);
      onNotifyToast?.(nextTitle ? 'Título del LIVE guardado.' : 'Título del LIVE eliminado.');
    } catch {
      onNotifyToast?.('No se pudo guardar el título del LIVE.');
    } finally {
      setSavingTitle(false);
    }
  };

  const handleConfirmEndLive = async () => {
    if (endingStream) return;
    setEndingStream(true);
    try {
      await onEndLiveStream(stream.id);
    } finally {
      setEndingStream(false);
      setEndConfirmOpen(false);
    }
  };

  const showCreatorPlaceholder = isBroadcaster
    ? !hasLocalVideo || !camEnabled
    : !hasRemoteVideo && !fallbackFrame;

  const isBattle = Boolean(stream.battleOpponentHandle);
  const isVerifiedCreator = Boolean(
    stream.creator.isVerified || stream.creator.handle.toLowerCase() === 'viroklipz'
  );
  const levelProgress = getLiveLevelFromXp(creatorLiveXp);
  const levelMilestones = getAllLiveLevelMilestones();

  const handleStartBattleRound = async (durationSeconds: 180 | 300) => {
    if (battleActionBusy) return;
    setBattleActionBusy(true);
    try {
      const res = await api.startLiveBattle(stream.id, durationSeconds);
      if (res.battleState) setBattleState(res.battleState);
      if (res.stream) onBattleUpdated?.(res.stream);
      onNotifyToast?.(`⚔️ Batalla PK iniciada (${durationSeconds === 300 ? '5:00' : '3:00'}).`);
    } catch {
      onNotifyToast?.('No se pudo iniciar la ronda PK.');
    } finally {
      setBattleActionBusy(false);
    }
  };

  const handleEndBattleRound = async () => {
    if (battleActionBusy) return;
    setBattleActionBusy(true);
    try {
      const res = await api.endLiveBattle(stream.id);
      if (res.battleState) setBattleState(res.battleState);
      if (res.stream) onBattleUpdated?.(res.stream);
    } catch {
      onNotifyToast?.('No se pudo finalizar la ronda PK.');
    } finally {
      setBattleActionBusy(false);
    }
  };

  const handleToggleBattleMultiplier = async () => {
    if (battleActionBusy || battleState?.status !== 'ACTIVE') return;
    const nextMult: 1 | 3 = battleState?.multiplier === 3 ? 1 : 3;
    setBattleActionBusy(true);
    try {
      const res = await api.setLiveBattleMultiplier(stream.id, nextMult);
      if (res.battleState) {
        setBattleState(res.battleState);
        onBattleUpdated?.({ ...stream, battleState: res.battleState });
      }
      onNotifyToast?.(
        nextMult === 3
          ? '⚡ Multiplicador x3 puntos activado en la Batalla PK.'
          : 'Multiplicador x3 desactivado.'
      );
    } catch {
      onNotifyToast?.('No se pudo actualizar el multiplicador PK.');
    } finally {
      setBattleActionBusy(false);
    }
  };

  const getBattleRankTier = (points: number, fallback: 'B3' | 'C1') => {
    if (points >= 25000) return 'S1';
    if (points >= 10000) return 'A2';
    if (points >= 2500) return 'B3';
    if (points > 0) return 'C1';
    return fallback;
  };

  const formatBattleTimer = (secs: number) => {
    const safe = Math.max(0, Math.floor(secs));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderBattleScoreboard = (isHostView: boolean) => {
    if (!isBattle) return null;
    const scoreA = battleState?.scores?.[stream.creatorId]?.totalPoints ?? 0;
    const scoreB =
      (stream.battleOpponentId ? battleState?.scores?.[stream.battleOpponentId]?.totalPoints : 0) ?? 0;
    const total = scoreA + scoreB;
    const pctA = total > 0 ? Math.max(8, Math.min(92, Math.round((scoreA / total) * 100))) : 50;
    const pctB = 100 - pctA;
    const status = battleState?.status ?? 'PREPARING';
    const isX3 = battleState?.multiplier === 3 && status === 'ACTIVE';
    const winnerLabel =
      status === 'ENDED'
        ? scoreA === scoreB
          ? 'Empate PK'
          : scoreA > scoreB
          ? `@${stream.creator.handle}`
          : `@${stream.battleOpponentHandle}`
        : null;

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-2xl bg-[#121212]/75 backdrop-blur-xl border border-white/15 p-2.5 flex flex-col gap-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.55)]"
      >
        {/* Top Scoreboard Row: Creator A (Magenta Gradient) | Dark Timer Pill | Creator B (Cyan Gradient) */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex flex-col items-start min-w-0">
            <span className="text-[10px] font-semibold text-white/75 truncate max-w-[96px]">
              @{stream.creator.handle}
            </span>
            <span className="text-lg sm:text-xl font-black leading-none tabular-nums bg-gradient-to-r from-[#E91E63] via-[#FF5A9D] to-[#FF94C2] bg-clip-text text-transparent drop-shadow-[0_2px_10px_rgba(233,30,99,0.45)]">
              {scoreA.toLocaleString('es-ES')}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#121212]/95 border border-white/20 shadow-inner shrink-0">
            <Swords className="w-3 h-3 text-[#00BCD4]" aria-hidden="true" />
            <span
              className={`font-mono text-xs font-extrabold tabular-nums ${
                status === 'ACTIVE' && battleRemainingSec <= 15
                  ? 'text-[#E91E63] animate-pulse'
                  : 'text-white'
              }`}
            >
              {status === 'ENDED' ? 'FIN' : formatBattleTimer(battleRemainingSec)}
            </span>
          </div>

          <div className="flex flex-col items-end min-w-0">
            <span className="text-[10px] font-semibold text-white/75 truncate max-w-[96px]">
              @{stream.battleOpponentHandle}
            </span>
            <span className="text-lg sm:text-xl font-black leading-none tabular-nums bg-gradient-to-r from-[#67E8F9] via-[#00BCD4] to-[#00ACC1] bg-clip-text text-transparent drop-shadow-[0_2px_10px_rgba(0,188,212,0.45)]">
              {scoreB.toLocaleString('es-ES')}
            </span>
          </div>
        </div>

        {/* Dual Proportional Progress Bars */}
        <div className="w-full h-2.5 rounded-full overflow-hidden bg-white/10 border border-white/10 flex">
          <div
            style={{ width: `${pctA}%` }}
            className="h-full bg-gradient-to-r from-[#E91E63] to-[#FF4081] transition-all duration-500 flex items-center pl-1.5"
          >
            {total > 0 && (
              <span className="text-[8px] font-black text-white leading-none tabular-nums">
                {pctA}%
              </span>
            )}
          </div>
          <div
            style={{ width: `${pctB}%` }}
            className="h-full bg-gradient-to-r from-[#00BCD4] to-[#26C6DA] transition-all duration-500 flex items-center justify-end pr-1.5"
          >
            {total > 0 && (
              <span className="text-[8px] font-black text-[#032126] leading-none tabular-nums">
                {pctB}%
              </span>
            )}
          </div>
        </div>

        {/* Winner / Round Controls Row */}
        {(winnerLabel || isHostView) && (
          <div className="flex items-center justify-between gap-2 pt-0.5">
            {winnerLabel ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFB84D]/20 border border-[#FFB84D]/50 text-[10px] font-extrabold text-[#FFD085]">
                <Trophy className="w-3 h-3" aria-hidden="true" />
                {scoreA === scoreB ? 'Empate PK' : `Ganador: ${winnerLabel}`}
              </span>
            ) : (
              <span className="text-[10px] font-semibold text-white/70">
                Batalla PK · {status === 'ACTIVE' ? 'En curso' : 'Preparando'}
              </span>
            )}

            {isHostView && (
              <div className="flex items-center gap-1.5 ml-auto">
                {status !== 'ACTIVE' ? (
                  <>
                    <button
                      type="button"
                      disabled={battleActionBusy}
                      onClick={() => handleStartBattleRound(180)}
                      className="px-2.5 py-0.5 rounded-full bg-[#E91E63] text-white text-[10px] font-extrabold hover:opacity-90 disabled:opacity-50"
                    >
                      {status === 'ENDED' ? 'Revancha 3m' : 'Iniciar 3m'}
                    </button>
                    <button
                      type="button"
                      disabled={battleActionBusy}
                      onClick={() => handleStartBattleRound(300)}
                      className="px-2.5 py-0.5 rounded-full bg-[#00BCD4] text-[#032126] text-[10px] font-extrabold hover:opacity-90 disabled:opacity-50"
                    >
                      5m
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={battleActionBusy}
                      onClick={handleToggleBattleMultiplier}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border transition-all disabled:opacity-50 ${
                        isX3
                          ? 'bg-[#E91E63] text-white border-[#FF80AB] shadow-[0_0_12px_rgba(233,30,99,0.65)]'
                          : 'bg-white/10 text-white/85 border-white/20 hover:border-[#E91E63]'
                      }`}
                    >
                      {isX3 ? 'x3 Activo' : 'Activar x3'}
                    </button>
                    <button
                      type="button"
                      disabled={battleActionBusy}
                      onClick={handleEndBattleRound}
                      className="px-2 py-0.5 rounded-full bg-white/15 text-white text-[10px] font-bold hover:bg-[#A70138] disabled:opacity-50"
                    >
                      Finalizar PK
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderBattleMultiplierBanner = () => {
    if (!isBattle || battleState?.status !== 'ACTIVE' || battleState?.multiplier !== 3) {
      return null;
    }
    return (
      <div className="flex justify-center pointer-events-none">
        <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-[#E91E63] via-[#FF2E93] to-[#E91E63] text-white text-xs font-black tracking-wide shadow-[0_0_24px_rgba(233,30,99,0.75)] border border-white/35 animate-pulse">
          <Flame className="w-3.5 h-3.5 text-[#FFE082]" aria-hidden="true" />
          <span>x3 puntos</span>
        </div>
      </div>
    );
  };

  const renderChatMessagesList = (isHostView: boolean) => {
    if (chatMessages.length === 0 && !isHostView) {
      return (
        <div className="w-fit max-w-[85%] px-3 py-1.5 rounded-full bg-[#121212]/60 backdrop-blur-md border border-white/10 text-xs text-white/85">
          Bienvenido al LIVE de @{stream.creator.handle}
          {streamTitle ? ` · ${streamTitle}` : ''}
        </div>
      );
    }

    return chatMessages.map((msg) => {
      const isHostMsg = msg.userId === stream.creatorId;
      const isHighLevel = (msg.authorLevel ?? (isHostMsg ? creatorLevel : 1)) >= 10;
      const isVip = Boolean(msg.isAuthorVip || roomDonors[0]?.userId === msg.userId);

      if (msg.isSystem) {
        return (
          <div
            key={msg.id}
            className="w-fit max-w-[90%] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#121212]/65 backdrop-blur-md border border-white/10 text-xs text-white/90"
          >
            <span aria-hidden="true">👋</span>
            <span className="font-medium break-words">{msg.body}</span>
          </div>
        );
      }

      return (
        <div
          key={msg.id}
          className="flex items-start gap-2 text-xs sm:text-[13px] leading-snug"
        >
          <div className="w-5 h-5 rounded-full bg-white/10 overflow-hidden flex items-center justify-center shrink-0 mt-0.5 border border-white/15">
            {msg.authorAvatarUrl ? (
              <img
                src={msg.authorAvatarUrl}
                alt={msg.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-3 h-3 text-white/80" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            <span className="inline-flex items-center gap-1 align-middle mr-1.5">
              {isVip && (
                <Crown
                  className="w-3.5 h-3.5 text-[#E91E63] shrink-0"
                  aria-label="Usuario VIP"
                />
              )}
              {isHighLevel && (
                <Gem
                  className="w-3.5 h-3.5 text-[#00BCD4] shrink-0"
                  aria-label="Nivel alto"
                />
              )}
              <span className="font-bold text-white/95">
                {msg.displayName || `@${msg.handle}`}
              </span>
              {isHostMsg && (
                <span className="px-1.5 py-0.2 rounded bg-white/15 text-[10px] font-semibold text-white/90">
                  Anfitrión
                </span>
              )}
            </span>
            <span className="text-white/90 font-normal break-words">{msg.body}</span>
          </div>
        </div>
      );
    });
  };

  const renderHighValueGiftOverlay = () =>
    highValueGift && (
      <div className="fixed inset-x-0 top-1/3 z-50 flex justify-center px-4 pointer-events-none">
        <div className="max-w-sm w-full rounded-3xl bg-gradient-to-r from-[#E91E63]/95 via-[#121212]/95 to-[#00BCD4]/90 backdrop-blur-xl border-2 border-[#FFD085] p-3.5 shadow-[0_0_40px_rgba(233,30,99,0.65)] flex items-center gap-3 animate-bounce">
          <div className="w-14 h-14 rounded-2xl bg-black/55 border border-[#FFD085]/60 flex items-center justify-center text-4xl shrink-0 overflow-hidden">
            {highValueGift.giftImageUrl ? (
              <img
                src={highValueGift.giftImageUrl}
                alt={highValueGift.giftName}
                className="w-12 h-12 object-contain"
              />
            ) : (
              highValueGift.giftEmoji
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full bg-[#FFD085] text-[#452300] text-[10px] font-black uppercase">
                MEGA REGALO
              </span>
              <span className="text-[11px] font-black text-[#00BCD4] tabular-nums">
                +{highValueGift.points.toLocaleString('es-ES')} PTS PK
              </span>
            </div>
            <p className="text-sm font-black text-white truncate mt-0.5">
              @{highValueGift.senderHandle} → @{highValueGift.targetHandle}
            </p>
            <p className="text-xs font-semibold text-white/90 truncate">
              Envió {highValueGift.giftName}
            </p>
          </div>
        </div>
      </div>
    );

  const safeNextLevelXp = Math.max(100, creatorNextLevelXp);
  const creatorLevelPercent = Math.min(
    100,
    Math.max(0, Math.round((creatorCurrentXp / safeNextLevelXp) * 100))
  );
  const creatorXpRemaining = Math.max(0, safeNextLevelXp - creatorCurrentXp);

  const renderCreatorProgressPills = (isHostView: boolean) => {
    if (isHostView) {
      return (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => showLeaderboardModal('creators')}
            aria-label={
              creatorDailyRank !== null
                ? `Clasificación diaria #${creatorDailyRank}`
                : 'Clasificación diaria'
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#121212]/60 backdrop-blur-xl border border-white/15 text-[11px] font-bold text-white tabular-nums hover:border-[#00BCD4]/60 transition-colors"
          >
            <Trophy
              className={`w-3.5 h-3.5 ${
                creatorDailyRank !== null ? 'text-[#00BCD4]' : 'text-white'
              }`}
              aria-hidden="true"
            />
            <span>{creatorDailyRank !== null ? `#${creatorDailyRank}` : '#—'}</span>
          </button>

          <button
            type="button"
            onClick={() => setLevelSheetOpen(true)}
            aria-label={`Nivel de creador ${creatorLevel}`}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#121212]/60 backdrop-blur-xl border border-white/15 text-[11px] font-bold text-white tabular-nums hover:border-[#E91E63]/60 transition-colors"
          >
            <Gem className="w-3.5 h-3.5 text-[#E91E63]" aria-hidden="true" />
            <span>Nv.{creatorLevel}</span>
          </button>
        </div>
      );
    }

    const ringRadius = 6;
    const ringCircumference = 2 * Math.PI * ringRadius;
    const ringDashOffset =
      ringCircumference - (creatorLevelPercent / 100) * ringCircumference;

    return (
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setLevelSheetOpen(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-sm border border-[#00F0B5]/50 text-[11px] font-bold text-white whitespace-nowrap shrink-0"
        >
          <svg className="w-4 h-4 -rotate-90 shrink-0" viewBox="0 0 16 16" aria-hidden="true">
            <circle
              cx="8"
              cy="8"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="2.2"
            />
            <circle
              cx="8"
              cy="8"
              r={ringRadius}
              fill="none"
              stroke="#00F0B5"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringDashOffset}
            />
          </svg>
          <span>
            Nv. {creatorLevel}{' '}
            <span className="text-[#00F0B5] tabular-nums">{creatorLevelPercent}%</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => showLeaderboardModal('creators')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm border border-[#FFB84D]/35 text-[11px] font-medium text-white whitespace-nowrap shrink-0 hover:bg-black/65"
        >
          <Flame className="w-3.5 h-3.5 text-[#FFB84D]" aria-hidden="true" />
          <span>Clasificación diaria</span>
          {creatorDailyRank !== null && (
            <span className="px-1.5 py-0.2 rounded-full bg-[#FFB84D]/20 text-[#FFD085] text-[10px] font-extrabold tabular-nums">
              #{creatorDailyRank} diario
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => showLeaderboardModal('donors')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm border border-[#FF2E93]/35 text-[11px] font-medium text-white whitespace-nowrap shrink-0 hover:bg-black/65"
        >
          <Trophy className="w-3 h-3 text-[#FF6DAF]" aria-hidden="true" />
          <span>Donadores</span>
        </button>

        <button
          type="button"
          onClick={() => setLevelSheetOpen(true)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm border border-white/15 text-[11px] font-medium text-white whitespace-nowrap shrink-0"
        >
          <Lock className="w-3 h-3 text-white/75" aria-hidden="true" />
          <span className="tabular-nums">
            Meta Nv. {creatorLevel + 1} · Faltan {creatorXpRemaining.toLocaleString('es-ES')} XP
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            onNotifyToast?.(
              [welcomeBanner.trim(), streamTitle.trim(), stream.category]
                .filter(Boolean)
                .join(' · ')
            )
          }
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/40 backdrop-blur-sm border border-white/10 text-[11px] font-medium text-white whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3 h-3 text-[#00F0B5]" aria-hidden="true" />
          <span>{`${stream.category} · ${stream.resolution || '720'}p`}</span>
        </button>
      </div>
    );
  };

  const renderDailyRankingsSheet = () => (
    <LiveLeaderboardSheet
      open={dailyRankingOpen}
      initialTab={dailyRankingTab}
      loading={dailyRankingsLoading}
      nextResetAt={nextRankingResetAt}
      creatorRankings={dailyRankings}
      donorRankings={donorRankings}
      creatorSummary={
        creatorRankSummary ?? {
          rank: creatorDailyRank,
          points: creatorDailyPoints,
          totalRanked: dailyRankings.length,
          pointsToNextRank: 1,
        }
      }
      donorSummary={viewerDonorRankSummary}
      streamCreator={stream.creator}
      currentUser={currentUser ?? null}
      onClose={() => setDailyRankingOpen(false)}
      onOpenProfile={onOpenProfile}
      onOpenGiftCatalog={() => {
        setDailyRankingOpen(false);
        if (giftsDisabled && !isBroadcaster) {
          onNotifyToast?.('Los regalos están desactivados en este LIVE.');
          return;
        }
        if (!currentUser) {
          onRequireAuth?.();
          return;
        }
        setGiftTargetCreatorId(undefined);
        setGiftPickerOpen(true);
      }}
    />
  );

  const renderLevelSheet = () =>
    levelSheetOpen && (
      <div
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
        onClick={() => setLevelSheetOpen(false)}
      >
        <div
          className="w-full max-w-md rounded-t-3xl bg-[#15182C] border-t border-white/10 p-5 pb-7 flex flex-col gap-4 max-h-[80vh]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
              <h3 className="text-base font-bold text-white">Nivel de Creador · {levelProgress.tierTitle}</h3>
            </div>
            <button
              type="button"
              onClick={() => setLevelSheetOpen(false)}
              className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Current Level Card (creatorLevel / currentXp / nextLevelXp) */}
          <div className="rounded-2xl bg-[#0B0E1E] border border-white/10 p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span
                  className="text-xs font-bold uppercase tracking-wide"
                  style={{ color: levelProgress.accentHex }}
                >
                  Progresión del Creador (×1.5 por nivel)
                </span>
                <p className="text-xl font-extrabold text-white tabular-nums">
                  Nv. {creatorLevel}{' '}
                  <span className="text-xs font-semibold text-[#00F0B5]">
                    {creatorLevelPercent}%
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold text-[#00F0B5] tabular-nums">
                  {creatorCurrentXp.toLocaleString('es-ES')} / {safeNextLevelXp.toLocaleString('es-ES')} XP
                </p>
                <p className="text-[11px] text-[#A8AAC0] tabular-nums">
                  Faltan {creatorXpRemaining.toLocaleString('es-ES')} XP para Nv. {creatorLevel + 1}
                </p>
              </div>
            </div>

            <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#00F0B5] to-[#FF2E93] transition-all duration-300"
                style={{ width: `${creatorLevelPercent}%` }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="rounded-xl bg-white/5 px-3 py-2 flex items-center justify-between">
                <span className="text-[#A8AAC0]">Tap-Tap pantalla</span>
                <span className="font-bold text-white tabular-nums">
                  {creatorLiveTapsCount.toLocaleString('es-ES')} (+1 XP)
                </span>
              </div>
              <div className="rounded-xl bg-white/5 px-3 py-2 flex items-center justify-between">
                <span className="text-[#A8AAC0]">Regalos</span>
                <span className="font-bold text-[#FFB84D] tabular-nums">
                  {creatorLiveGiftsCount.toLocaleString('es-ES')} (+25–150 XP)
                </span>
              </div>
            </div>
          </div>

          {/* All Levels 0 to 50 */}
          <div className="flex flex-col gap-1.5 overflow-y-auto pr-1">
            <p className="text-xs font-semibold text-[#A8AAC0] mb-1">
              Insignias de rango LIVE (0 al 50)
            </p>
            {levelMilestones.map((m) => {
              const unlocked = levelProgress.level >= m.level;
              const isCurrent = levelProgress.level === m.level;
              return (
                <div
                  key={m.level}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs ${
                    isCurrent
                      ? 'bg-[#00F0B5]/15 border-[#00F0B5] text-white'
                      : unlocked
                      ? 'bg-white/5 border-white/10 text-white/90'
                      : 'bg-black/25 border-white/5 text-white/50'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-14 font-bold tabular-nums shrink-0"
                      style={{ color: unlocked ? m.accentHex : undefined }}
                    >
                      Nv. {m.level}
                    </span>
                    <span className="truncate font-medium">{m.tierTitle}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[11px] tabular-nums">
                      {m.minXp.toLocaleString('es-ES')} XP
                    </span>
                    {unlocked && (
                      <Check className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );

  const activeFilterObj = LIVE_FILTERS.find((f) => f.id === activeFilterId) || LIVE_FILTERS[0];
  const activeBackdropObj =
    LIVE_BACKDROPS.find((b) => b.id === activeBackdrop) || LIVE_BACKDROPS[0];

  const renderInteractiveOverlays = (isHostView: boolean) => (
    <>
      {activeSfxToast && (
        <div className="pointer-events-none self-center px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#00F0B5]/90 to-[#FF2E93]/90 text-white text-xs font-extrabold shadow-xl animate-bounce">
          {activeSfxToast}
        </div>
      )}

      {activeSticker && (
        <div className="pointer-events-none self-end mt-1 px-3 py-1.5 rounded-2xl bg-black/55 backdrop-blur-md border border-[#00F0B5]/50 flex items-center gap-2 shadow-xl">
          <span className="text-4xl leading-none animate-bounce">{activeSticker}</span>
          {isHostView && (
            <button
              type="button"
              onClick={() => {
                setActiveSticker(null);
                sendWs({
                  type: 'live:interactive',
                  streamId: stream.id,
                  kind: 'sticker',
                  payload: { emoji: null },
                });
              }}
              aria-label="Quitar sticker"
              className="pointer-events-auto w-5 h-5 rounded-full bg-white/15 text-white flex items-center justify-center"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {showAboutMe && welcomeBanner.trim() && (
        <div className="w-fit max-w-[92%] px-3 py-1.5 rounded-xl bg-black/50 backdrop-blur-md border border-white/10 text-[11px] text-white/95 inline-flex items-center gap-1.5">
          <Megaphone className="w-3.5 h-3.5 text-[#00F0B5] shrink-0" aria-hidden="true" />
          <span className="truncate font-semibold">{welcomeBanner.trim()}</span>
        </div>
      )}

      {(giftGoal || (campaignTitle && campaignTarget > 0)) && (
        <div className="w-fit max-w-[92%] px-3 py-1.5 rounded-full bg-black/55 backdrop-blur-md border border-[#FFB84D]/50 text-[11px] font-bold text-white inline-flex items-center gap-2 shadow">
          <Award className="w-3.5 h-3.5 text-[#FFB84D] shrink-0" aria-hidden="true" />
          <span className="truncate">{giftGoal ? giftGoal.label : campaignTitle}</span>
          <span className="text-[#00F0B5] tabular-nums shrink-0">
            {giftGoal
              ? `${creatorLiveGiftsCount}/${giftGoal.target}`
              : `${liveLikesCount}/${campaignTarget}`}
          </span>
          {isHostView && giftGoal && (
            <button
              type="button"
              onClick={() => {
                setGiftGoal(null);
                sendWs({ type: 'live:interactive', streamId: stream.id, kind: 'gift-goal-clear' });
              }}
              aria-label="Ocultar meta"
              className="text-white/60 hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {liveChest && (
        <div className="w-fit max-w-[92%] px-3 py-2 rounded-2xl bg-gradient-to-r from-amber-500/85 to-orange-600/85 backdrop-blur-md border border-amber-200/60 text-white flex items-center gap-2.5 shadow-lg">
          <Package className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
          <div className="leading-tight">
            <p className="text-xs font-extrabold">Cofre del tesoro · {liveChest.coins} monedas</p>
            <p className="text-[10px] text-white/90 tabular-nums">
              Expira en {chestSecondsLeft}s
            </p>
          </div>
          {!isHostView && !liveChest.claimed && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLiveChest((c) => (c ? { ...c, claimed: true } : null));
                onNotifyToast?.(`¡Reclamaste ${liveChest.coins} monedas del Cofre LIVE!`);
                sendWs({
                  type: 'live:interactive',
                  streamId: stream.id,
                  kind: 'chest-claim',
                  payload: { chestId: liveChest.id },
                });
              }}
              className="px-2.5 py-1 rounded-full bg-white text-amber-900 text-[11px] font-extrabold shrink-0"
            >
              Abrir
            </button>
          )}
        </div>
      )}

      {livePoll && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[300px] rounded-2xl bg-black/70 backdrop-blur-md border border-white/15 p-3 flex flex-col gap-2 text-white shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#00F0B5] inline-flex items-center gap-1">
              <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
              Encuesta en vivo
            </span>
            {isHostView && (
              <button
                type="button"
                onClick={() => {
                  setLivePoll(null);
                  sendWs({ type: 'live:interactive', streamId: stream.id, kind: 'poll-clear' });
                }}
                aria-label="Cerrar encuesta"
                className="text-white/60 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <p className="text-xs font-bold leading-snug">{livePoll.question}</p>
          <div className="grid grid-cols-2 gap-1.5">
            {livePoll.options.map((opt, idx) => {
              const totalVotes = livePoll.votes[0] + livePoll.votes[1];
              const pct = totalVotes > 0 ? Math.round((livePoll.votes[idx] / totalVotes) * 100) : 0;
              const voted = livePoll.votedOption === idx;
              return (
                <button
                  key={`${livePoll.id}-${idx}`}
                  type="button"
                  disabled={typeof livePoll.votedOption === 'number'}
                  onClick={() => {
                    setLivePoll((prev) => (prev ? { ...prev, votedOption: idx } : prev));
                    sendWs({
                      type: 'live:interactive',
                      streamId: stream.id,
                      kind: 'poll-vote',
                      payload: { pollId: livePoll.id, optionIndex: idx },
                    });
                  }}
                  className={`relative overflow-hidden rounded-xl px-2.5 py-2 text-left border text-[11px] font-semibold transition-colors ${
                    voted
                      ? 'border-[#00F0B5] bg-[#00F0B5]/20 text-white'
                      : 'border-white/15 bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  <span className="block truncate">{opt}</span>
                  <span className="text-[10px] text-[#00F0B5] font-bold tabular-nums">
                    {livePoll.votes[idx]} votos ({pct}%)
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {liveDrawing && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-fit max-w-[220px] rounded-2xl bg-black/75 backdrop-blur-md border border-[#00F0B5]/50 p-2 flex flex-col gap-1.5 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[#00F0B5]">
            <span className="inline-flex items-center gap-1">
              <PenTool className="w-3 h-3" aria-hidden="true" />
              Dibuja y adivina
            </span>
            {isHostView && (
              <button
                type="button"
                onClick={() => {
                  setLiveDrawing(null);
                  sendWs({ type: 'live:interactive', streamId: stream.id, kind: 'drawing-clear' });
                }}
                aria-label="Quitar dibujo"
                className="text-white/70 hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <img
            src={liveDrawing.dataUrl}
            alt={liveDrawing.hint}
            className="w-40 h-24 rounded-xl bg-[#0B0E1E] object-contain border border-white/10"
          />
          <p className="text-[11px] text-white font-medium truncate">{liveDrawing.hint}</p>
        </div>
      )}
    </>
  );

  const renderVideoElement = (extraClass = '') => {
    const filterCssParts: string[] = [];
    if (enhanceEnabled) filterCssParts.push('brightness(1.08) contrast(1.05) saturate(1.12)');
    if (activeFilterObj.css !== 'none') filterCssParts.push(activeFilterObj.css);
    const combinedFilter = filterCssParts.length > 0 ? filterCssParts.join(' ') : undefined;
    const shouldMirror =
      facingMode === 'user' ? !isMirrored : isMirrored;

    return isBroadcaster ? (
      hasLocalVideo && (
        <video
          ref={localVideoRef}
          autoPlay
          muted
          playsInline
          style={combinedFilter ? { filter: combinedFilter } : undefined}
          className={`w-full h-full ${containFit ? 'object-contain' : 'object-cover'} ${
            shouldMirror ? 'scale-x-[-1]' : ''
          } ${camEnabled ? 'opacity-100' : 'opacity-0'} ${extraClass}`}
        />
      )
    ) : (
      <>
        <video
          ref={remoteVideoRef}
          src={!hasRemoteVideo && stream.playbackUrl ? stream.playbackUrl : undefined}
          autoPlay
          playsInline
          muted={muted}
          onCanPlay={() => setHasRemoteVideo(true)}
          style={combinedFilter ? { filter: combinedFilter } : undefined}
          className={`w-full h-full object-cover ${
            hasRemoteVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
          } ${extraClass}`}
        />
        {!hasRemoteVideo && fallbackFrame && (
          <img
            src={fallbackFrame}
            alt={`Transmisión en vivo de @${stream.creator.handle}`}
            style={combinedFilter ? { filter: combinedFilter } : undefined}
            className={`w-full h-full object-cover ${extraClass}`}
          />
        )}
      </>
    );
  };

  /* ------------------------------------------------------------------
   * SCREEN 1: PREVIEW CARD ("Pulsa para ver el LIVE" · Screenshot 1)
   * ------------------------------------------------------------------ */
  if (previewMode) {
    return (
      <div className="video-stage-dark relative w-full flex-1 h-full min-h-0 overflow-hidden bg-[#070916] flex flex-col justify-between px-3.5 pt-3 pb-4 sm:px-5 sm:pt-4 sm:pb-5">
        {/* Full-bleed Live Video Layer */}
        <div className="absolute inset-0 bg-[#070916]">{renderVideoElement('absolute inset-0')}</div>

        {/* Contrast Scrims */}
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/90 via-black/45 to-transparent pointer-events-none" />

        {/* Tap Stage to Enter Live */}
        <button
          type="button"
          onClick={onEnterLive}
          aria-label={`Pulsa para ver el LIVE de @${stream.creator.handle}`}
          className="absolute inset-0 z-10 w-full h-full cursor-pointer focus:outline-none"
        />

        {/* Top Bar (with Sound button on right) */}
        <div className="relative z-20 shrink-0 flex items-center justify-between gap-2">
          <div className="flex-1 min-w-0">{topTabs}</div>
          {!isBroadcaster && hasRemoteVideo && (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Activar sonido' : 'Silenciar'}
              className="w-9 h-9 rounded-full bg-black/55 border border-white/15 backdrop-blur-sm text-white flex items-center justify-center shrink-0"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* Center Fallback Avatar when camera video isn't flowing yet */}
        {showCreatorPlaceholder && (
          <div className="relative z-10 my-auto flex flex-col items-center text-center gap-2.5 pointer-events-none">
            <div className="w-20 h-20 rounded-full bg-[#1A1E34] border-2 border-[#FF2E93] overflow-hidden flex items-center justify-center shadow-lg">
              {stream.creator.avatarUrl ? (
                <img
                  src={stream.creator.avatarUrl}
                  alt={stream.creator.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-9 h-9 text-[#A8AAC0]" aria-hidden="true" />
              )}
            </div>
            <span className="text-xs font-medium text-white/80 drop-shadow">
              {broadcasterOffline ? 'Transmisión en pausa' : 'Conectando señal en vivo...'}
            </span>
          </div>
        )}

        {/* Bottom Preview Overlay matching Screenshot 1 */}
        <div className="relative z-20 flex flex-col gap-3 mt-auto pointer-events-none">
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onEnterLive}
              className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-full bg-black/45 border border-white/15 backdrop-blur-md text-sm font-semibold text-white shadow-lg hover:bg-black/65 transition-colors"
            >
              <BarChart2 className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
              <span>Pulsa para ver el LIVE</span>
            </button>
          </div>

          <div className="flex flex-col gap-1 pr-10">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#FF2E93] text-white text-[11px] font-bold tracking-wide">
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                LIVE ahora
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-white/85 drop-shadow">
                <Eye className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                {formatCompact(viewerCount)} viendo
              </span>
            </div>

            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-[Plus_Jakarta_Sans] text-lg font-bold text-white truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                {stream.creator.displayName || `@${stream.creator.handle}`}
              </span>
              {isVerifiedCreator && <VerifiedBadge size="sm" />}
            </div>

            <p className="text-xs sm:text-sm text-white/90 truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              {[
                stream.welcomeBanner?.trim() || streamTitle.trim(),
                stream.category,
                `${stream.resolution || '720'}p`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------
   * SCREEN 2A: FULL-SCREEN HOST / BROADCASTER LIVE ROOM (Screenshots 2 & 3)
   * ------------------------------------------------------------------ */
  if (isBroadcaster) {
    return (
      <div className="video-stage-dark fixed inset-0 z-40 w-full h-dvh overflow-hidden bg-[#070916] flex flex-col justify-between px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-5">
        {/* Live Video Layer (Single OR Battle Split-Screen) */}
        {isBattle ? (
          <div className="absolute inset-0 grid grid-cols-2 bg-[#121212]">
            <div className="relative h-full w-full overflow-hidden border-r border-[#E91E63]/65">
              {renderVideoElement('absolute inset-0')}
              <div className="absolute bottom-44 left-2.5 z-10 flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#121212]/80 backdrop-blur-md border border-[#E91E63]/60 text-[10px] font-extrabold text-white shadow">
                  <Gem className="w-3 h-3 text-[#E91E63]" aria-hidden="true" />
                  <span>
                    {getBattleRankTier(
                      battleState?.scores?.[stream.creatorId]?.totalPoints ?? 0,
                      'B3'
                    )}
                  </span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#121212]/70 backdrop-blur-md border border-white/10 text-[10px] font-semibold text-white/90 truncate max-w-[100px]">
                  @{stream.creator.handle}
                </span>
              </div>
            </div>
            <div className="relative h-full w-full bg-gradient-to-br from-[#181B26] via-[#121212] to-[#0B1418] flex flex-col items-center justify-center gap-2 px-3 text-center border-l border-[#00BCD4]/60">
              <div className="w-16 h-16 rounded-full bg-[#121212] border-2 border-[#00BCD4] flex items-center justify-center text-[#00BCD4] shadow-[0_0_24px_rgba(0,188,212,0.4)]">
                <Swords className="w-7 h-7" aria-hidden="true" />
              </div>
              <span className="text-xs sm:text-sm font-bold text-white truncate max-w-full">
                @{stream.battleOpponentHandle}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#00BCD4]/15 border border-[#00BCD4]/50 text-[10px] font-semibold text-[#67E8F9]">
                En Batalla PK
              </span>
              <div className="absolute bottom-44 right-2.5 z-10 flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#121212]/80 backdrop-blur-md border border-[#00BCD4]/60 text-[10px] font-extrabold text-white shadow">
                  <Gem className="w-3 h-3 text-[#00BCD4]" aria-hidden="true" />
                  <span>
                    {getBattleRankTier(
                      (stream.battleOpponentId
                        ? battleState?.scores?.[stream.battleOpponentId]?.totalPoints
                        : 0) ?? 0,
                      'C1'
                    )}
                  </span>
                </span>
              </div>
            </div>
            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-12 h-12 rounded-full bg-[#121212]/90 border-2 border-white/85 shadow-[0_0_24px_rgba(233,30,99,0.75),0_0_24px_rgba(0,188,212,0.55)] flex items-center justify-center font-black italic text-sm text-white tracking-wider">
              VS
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 bg-[#121212]">
            {renderVideoElement('absolute inset-0')}
          </div>
        )}

        {/* Active Studio Backdrop Glow */}
        {activeBackdropObj.gradient && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: activeBackdropObj.gradient,
              boxShadow: activeBackdropObj.ringColor
                ? `inset 0 0 80px ${activeBackdropObj.ringColor}`
                : undefined,
            }}
          />
        )}

        {/* Top & Bottom Scrims */}
        <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/75 via-black/30 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-80 bg-gradient-to-t from-black/95 via-black/60 to-transparent pointer-events-none" />

        {/* TOP HOST HEADER (Minimalist Dark Glassmorphism) */}
        <div className="relative z-20 flex flex-col gap-1.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            {/* Left: Avatar + Creator Name + Seguir */}
            <div className="inline-flex items-center gap-2 p-1 pr-1.5 rounded-full bg-[#121212]/60 backdrop-blur-xl border border-white/15 min-w-0 max-w-[64%] shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
              <button
                type="button"
                onClick={() => onOpenProfile?.(stream.creator.handle)}
                className="flex items-center gap-2 min-w-0 text-left"
              >
                <div className="w-8 h-8 rounded-full bg-[#181920] overflow-hidden flex items-center justify-center shrink-0 border border-white/25">
                  {stream.creator.avatarUrl ? (
                    <img
                      src={stream.creator.avatarUrl}
                      alt={stream.creator.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-white/80" aria-hidden="true" />
                  )}
                </div>
                <span className="text-xs sm:text-sm font-bold text-white truncate inline-flex items-center gap-1 pr-0.5">
                  <span className="truncate">
                    {stream.creator.displayName || stream.creator.handle}
                  </span>
                  {isVerifiedCreator && <VerifiedBadge size="xs" />}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onToggleFollowCreator) {
                    onToggleFollowCreator();
                  } else {
                    onNotifyToast?.('Perfil disponible para nuevos seguidores.');
                  }
                }}
                className={`h-7 px-3 rounded-full text-[11px] font-bold shrink-0 border transition-all ${
                  isFollowingCreator
                    ? 'bg-[#00BCD4]/20 border-[#00BCD4] text-[#00BCD4] shadow-[0_0_10px_rgba(0,188,212,0.35)]'
                    : 'bg-[#E91E63] border-[#E91E63] text-white shadow-[0_0_12px_rgba(233,30,99,0.45)] hover:opacity-95'
                }`}
              >
                {isFollowingCreator ? 'Siguiendo' : 'Seguir'}
              </button>
            </div>

            {/* Right: Consolidated Viewers + Hearts Glass Pill + Close (X) */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setHostGuestsOpen(true)}
                aria-label={`${viewerCount} espectadores y ${liveLikesCount} corazones`}
                className="min-h-[44px] px-3 rounded-full bg-[#121212]/60 backdrop-blur-xl border border-white/15 text-xs font-bold text-white inline-flex items-center gap-2.5 tabular-nums hover:border-[#00BCD4]/50 transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
              >
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                  <span>{formatCompact(viewerCount)}</span>
                </span>
                <span className="w-px h-3.5 bg-white/15" aria-hidden="true" />
                <span className="inline-flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                  <span>{formatCompact(liveLikesCount)}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setEndConfirmOpen(true)}
                aria-label="Finalizar transmisión en vivo"
                className="w-11 h-11 rounded-full bg-[#121212]/60 backdrop-blur-xl border border-white/15 text-white flex items-center justify-center hover:border-[#E91E63] hover:text-[#E91E63] transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Top-Left Compact Rank & Level Badges */}
          {renderCreatorProgressPills(true)}

          {/* Dynamic Creator LIVE Title Control */}
          <button
            type="button"
            onClick={handleOpenTitleDialog}
            aria-label={streamTitle ? `Editar título: ${streamTitle}` : 'Añadir título al LIVE'}
            className={`w-fit max-w-[85%] px-2.5 py-1 rounded-full backdrop-blur-md border text-xs transition-colors inline-flex items-center gap-1.5 ${
              streamTitle
                ? 'bg-[#121212]/55 border-white/15 font-semibold text-white hover:border-[#E91E63]/60'
                : 'bg-[#121212]/45 border-white/10 font-medium text-white/55 hover:text-white/85'
            }`}
          >
            <span className="truncate">{streamTitle || '＋ Añadir título'}</span>
          </button>

          {(vipDonorAlertEnabled || audienceFavoritesEnabled) && (
            <div className="flex flex-col gap-1.5">
              {vipDonorAlertEnabled && (
                roomDonors[0] ? (
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(roomDonors[0].handle)}
                    className="w-fit max-w-full inline-flex items-center gap-2 px-2 py-1 pr-3 rounded-full bg-black/60 backdrop-blur-md border border-[#00F0B5]/65 text-left shadow-lg hover:bg-black/75 transition-colors"
                  >
                    <div className="relative w-7 h-7 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0 border border-[#00F0B5]">
                      {roomDonors[0].avatarUrl ? (
                        <img
                          src={roomDonors[0].avatarUrl}
                          alt={roomDonors[0].displayName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 leading-tight">
                      <p className="text-[10px] font-extrabold text-[#00F0B5] inline-flex items-center gap-1 uppercase tracking-wide">
                        <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>VIP de este LIVE</span>
                      </p>
                      <p className="text-xs font-bold text-white truncate">
                        {roomDonors[0].displayName || `@${roomDonors[0].handle}`} ·{' '}
                        <span className="text-[#00F0B5]">
                          {roomDonors[0].lastGiftEmoji || '🎁'} {roomDonors[0].giftsCount}
                        </span>
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="w-fit inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm border border-[#00F0B5]/40 text-[11px] font-semibold text-white">
                    <Crown className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                    <span>VIP Donador activo · Esperando primer regalo</span>
                  </div>
                )
              )}

              {audienceFavoritesEnabled && (
                roomFavorites.length > 0 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/55 backdrop-blur-sm border border-[#FFB84D]/45 text-[10px] font-bold text-[#FFB84D] whitespace-nowrap shrink-0">
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>Favoritos del público</span>
                    </span>
                    {roomFavorites.slice(0, 3).map((fav, idx) => (
                      <button
                        key={fav.userId}
                        type="button"
                        onClick={() => onOpenProfile?.(fav.handle)}
                        className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-sm border border-white/15 text-[11px] font-semibold text-white whitespace-nowrap shrink-0 hover:border-[#00F0B5]"
                      >
                        <span className="w-5 h-5 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center border border-[#FFB84D]/70 shrink-0">
                          {fav.avatarUrl ? (
                            <img
                              src={fav.avatarUrl}
                              alt={fav.displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-3 h-3 text-[#FFB84D]" aria-hidden="true" />
                          )}
                        </span>
                        <span className="text-[#FFB84D] font-bold">#{idx + 1}</span>
                        <span className="truncate max-w-[110px]">
                          {fav.displayName || `@${fav.handle}`}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="w-fit inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm border border-[#FFB84D]/40 text-[11px] font-semibold text-white">
                    <Sparkles className="w-3.5 h-3.5 text-[#FFB84D]" aria-hidden="true" />
                    <span>Favoritos del público activo · Destacará al público con más apoyo</span>
                  </div>
                )
              )}
            </div>
          )}

          {renderBattleScoreboard(true)}

          {/* Interactive Stage Widgets (Poll, Chest, Drawing, Campaign, About Me, Sticker) */}
          {renderInteractiveOverlays(true)}
        </div>

        {/* Paused Overlay Curtain */}
        {isLivePaused && (
          <div className="relative z-20 my-auto mx-auto px-5 py-4 rounded-2xl bg-black/80 backdrop-blur-md border border-amber-400/50 flex flex-col items-center gap-2 text-center shadow-2xl">
            <Pause className="w-7 h-7 text-amber-400" aria-hidden="true" />
            <p className="text-sm font-bold text-white">Transmisión en pausa</p>
            <button
              type="button"
              onClick={handleTogglePause}
              className="px-4 py-1.5 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reanudar LIVE</span>
            </button>
          </div>
        )}

        {/* Center Camera Prompt when camera paused or unavailable (Host only) */}
        {showCreatorPlaceholder && !isBattle && (
          <div className="relative z-10 flex flex-col items-center text-center gap-3 my-auto px-5">
            <div className="w-20 h-20 rounded-full bg-[#1A1E34] border-2 border-[#00F0B5] overflow-hidden flex items-center justify-center shadow-xl">
              {stream.creator.avatarUrl ? (
                <img
                  src={stream.creator.avatarUrl}
                  alt={stream.creator.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-9 h-9 text-[#A8AAC0]" aria-hidden="true" />
              )}
            </div>
            {cameraError ? (
              <div className="max-w-xs w-full rounded-2xl bg-[#121212]/85 backdrop-blur-xl border border-[#E91E63]/55 p-4 flex flex-col items-center gap-3 shadow-2xl">
                <p className="text-xs sm:text-sm font-semibold text-white leading-relaxed">
                  {cameraError}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => startOrSwitchCamera(facingMode, undefined, true)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-[#E91E63] to-[#FF2E93] text-white text-xs font-bold shadow-[0_0_16px_rgba(233,30,99,0.45)] active:scale-95 transition-transform"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    <span>Reintentar cámara</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFlipCamera}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/20 text-white text-xs font-semibold hover:bg-white/20 active:scale-95 transition-transform"
                  >
                    <SwitchCamera className="w-4 h-4 text-[#00BCD4]" aria-hidden="true" />
                    <span>{facingMode === 'user' ? 'Usar trasera' : 'Usar frontal'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs sm:text-sm font-medium text-white/90 drop-shadow">
                {!camEnabled ? 'Cámara pausada por el anfitrión' : 'Activando cámara...'}
              </p>
            )}
          </div>
        )}

        {/* Floating Animated Hearts */}
        {floatingHearts.length > 0 && (
          <div className="absolute right-5 bottom-44 z-20 flex flex-col items-center gap-1 pointer-events-none">
            {floatingHearts.map((id) => (
              <Heart
                key={id}
                className="w-6 h-6 text-[#FF2E93] fill-current animate-bounce"
                aria-hidden="true"
              />
            ))}
          </div>
        )}

        {/* LOWER HOST CHAT + CO-BROADCAST BANNER + 6-ICON TOOLBAR */}
        <div className="relative z-20 flex flex-col gap-2.5 mt-auto">
          {renderBattleMultiplierBanner()}

          {activeGift && (
            <div className="w-fit max-w-[92%] flex items-center gap-2 px-2.5 py-1.5 pr-3 rounded-full bg-[#121212]/80 backdrop-blur-xl border border-[#E91E63]/55 shadow-[0_8px_24px_rgba(0,0,0,0.5)]">
              <div className="w-8 h-8 rounded-full bg-[#181920] overflow-hidden flex items-center justify-center shrink-0 border border-[#00BCD4]">
                {activeGift.avatarUrl ? (
                  <img
                    src={activeGift.avatarUrl}
                    alt={activeGift.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-white" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-bold text-white truncate inline-flex items-center gap-1.5">
                  <span className="truncate">
                    {activeGift.displayName || `@${activeGift.handle}`}
                  </span>
                  {vipDonorAlertEnabled && (
                    <span className="px-1.5 py-0.5 rounded bg-[#E91E63] text-white text-[9px] font-extrabold uppercase shrink-0">
                      VIP LIVE
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-white/85 truncate">envió {activeGift.giftName}</p>
              </div>
              {activeGift.giftImageUrl ? (
                <img
                  src={activeGift.giftImageUrl}
                  alt={activeGift.giftName}
                  className="w-9 h-9 object-contain ml-1 shrink-0"
                />
              ) : (
                <span className="text-xl leading-none ml-1">{activeGift.giftEmoji}</span>
              )}
              <span className="font-mono text-xs font-extrabold text-[#00BCD4] ml-0.5">
                ×{activeGift.count}
              </span>
            </div>
          )}

          {/* Clean ViroKlipz Live Chat Messages */}
          <div
            ref={chatScrollRef}
            className="max-h-[175px] sm:max-h-[210px] overflow-y-auto flex flex-col gap-1.5 pr-4"
          >
            {showHostWelcomeHint && (
              <p className="text-[11px] text-white/55 drop-shadow transition-opacity">
                Bienvenido a LIVE · Respeta las normas de ViroKlipz.
              </p>
            )}

            {renderChatMessagesList(true)}

            {memberJoinNotice && (
              <div className="w-fit max-w-[90%] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#121212]/60 backdrop-blur-md border border-white/10 text-xs text-white/95">
                <span aria-hidden="true">👋</span>
                <span className="font-medium">{memberJoinNotice}</span>
              </div>
            )}
          </div>

          {/* Expandable Host Chat Composer */}
          {hostChatOpen && (
            <form onSubmit={handleSubmitChat} className="flex items-center gap-2">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="Escribe un mensaje como anfitrión..."
                autoFocus
                aria-label="Escribir mensaje como anfitrión"
                className="flex-1 h-10 rounded-full bg-[#121212]/80 backdrop-blur-xl border border-[#00BCD4]/60 px-4 text-xs sm:text-sm text-white placeholder:text-white/55 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Enviar mensaje"
                className="w-10 h-10 rounded-full bg-[#00BCD4] text-[#05242B] flex items-center justify-center shrink-0 font-bold"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setHostChatOpen(false)}
                aria-label="Cerrar teclado de chat"
                className="w-9 h-9 rounded-full bg-[#121212]/70 border border-white/15 text-white flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          )}

          {/* Compact Floating Co-Broadcast Invite Action */}
          <div className="flex items-center gap-2">
            {isBattle ? (
              <button
                type="button"
                onClick={() => handleSelectCoHost(null)}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#121212]/60 backdrop-blur-xl border border-[#00BCD4]/55 text-xs font-semibold text-white hover:border-[#E91E63] transition-colors"
              >
                <Swords className="w-3.5 h-3.5 text-[#00BCD4]" aria-hidden="true" />
                <span>@{stream.battleOpponentHandle} · Desconectar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCoHostSheetOpen(true)}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#121212]/60 backdrop-blur-xl border border-white/15 text-xs font-semibold text-white hover:border-[#00BCD4]/60 transition-colors"
              >
                <Link2 className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                <span>Invitar</span>
              </button>
            )}
          </div>

          {/* Minimalist 3-Button Host Bottom Dock (Glassmorphism — Gifts hidden for Host) */}
          <div className="w-full grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-[#121212]/60 backdrop-blur-xl border border-white/15 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
            <button
              type="button"
              onClick={() => setCoHostSheetOpen(true)}
              aria-label="Invitar"
              className={`min-h-[44px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${
                isBattle || coHostSheetOpen
                  ? 'bg-[#00BCD4]/15 border-[#00BCD4]/60 text-[#00BCD4] shadow-[0_0_12px_rgba(0,188,212,0.3)]'
                  : 'bg-transparent border-transparent text-white hover:bg-white/5'
              }`}
            >
              <Link2
                className={`w-4 h-4 ${
                  isBattle || coHostSheetOpen
                    ? 'text-[#00BCD4] drop-shadow-[0_0_8px_rgba(0,188,212,0.85)]'
                    : 'text-white'
                }`}
                aria-hidden="true"
              />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                Invitar
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHostSheet('share')}
              aria-label="Compartir"
              className={`min-h-[44px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${
                hostSheet === 'share'
                  ? 'bg-[#00BCD4]/15 border-[#00BCD4]/60 text-[#00BCD4] shadow-[0_0_12px_rgba(0,188,212,0.3)]'
                  : 'bg-transparent border-transparent text-white hover:bg-white/5'
              }`}
            >
              <Share2
                className={`w-4 h-4 ${
                  hostSheet === 'share'
                    ? 'text-[#00BCD4] drop-shadow-[0_0_8px_rgba(0,188,212,0.85)]'
                    : 'text-white'
                }`}
                aria-hidden="true"
              />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                Compartir
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHostSheet('more')}
              aria-label="Más opciones"
              className={`relative min-h-[44px] py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-1 border transition-all ${
                hostSheet === 'more'
                  ? 'bg-[#E91E63]/15 border-[#E91E63]/60 text-[#E91E63] shadow-[0_0_12px_rgba(233,30,99,0.3)]'
                  : 'bg-transparent border-transparent text-white hover:bg-white/5'
              }`}
            >
              <MoreHorizontal
                className={`w-4 h-4 ${
                  hostSheet === 'more'
                    ? 'text-[#E91E63] drop-shadow-[0_0_8px_rgba(233,30,99,0.85)]'
                    : 'text-white'
                }`}
                aria-hidden="true"
              />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                Más opciones
              </span>
              {guestRequests.length > 0 && (
                <span
                  aria-label={`${guestRequests.length} solicitudes`}
                  className="absolute top-1.5 right-3 w-2 h-2 rounded-full bg-[#E91E63] shadow-[0_0_8px_rgba(233,30,99,0.9)]"
                />
              )}
            </button>
          </div>
        </div>

        {renderHighValueGiftOverlay()}

        {/* End LIVE Confirmation Modal */}
        {endConfirmOpen && (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5">
            <div className="w-full max-w-xs rounded-2xl bg-[#15182C] border border-white/10 p-5 flex flex-col gap-4 text-center shadow-2xl">
              <div className="mx-auto w-12 h-12 rounded-full bg-[#A70138]/25 text-[#FF6DAF] flex items-center justify-center">
                <Power className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-bold text-white">¿Finalizar transmisión LIVE?</h3>
                <p className="text-xs text-[#A8AAC0]">
                  Al finalizar verás tus métricas de espectadores, donadores y nuevos seguidores.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={endingStream}
                  onClick={handleConfirmEndLive}
                  className="w-full h-11 rounded-full bg-[#00F0B5] text-[#05291E] text-sm font-bold hover:opacity-90 disabled:opacity-60"
                >
                  {endingStream ? 'Finalizando...' : 'Finalizar LIVE'}
                </button>
                <button
                  type="button"
                  disabled={endingStream}
                  onClick={() => setEndConfirmOpen(false)}
                  className="w-full h-10 rounded-full bg-white/10 text-white text-xs font-semibold hover:bg-white/15"
                >
                  Seguir transmitiendo
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Live Title Edit AlertDialog (ViroKlipz Style) */}
        {titleDialogOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
            onClick={() => !savingTitle && setTitleDialogOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="live-title-dialog-heading"
              className="w-full max-w-xs rounded-3xl bg-[#121212]/95 backdrop-blur-2xl border border-white/15 p-5 flex flex-col gap-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="live-title-dialog-heading"
                  className="text-base font-extrabold text-white"
                >
                  Título del LIVE
                </h3>
                <span className="text-[11px] font-mono text-white/55 tabular-nums">
                  {titleDraft.length}/60
                </span>
              </div>

              <input
                type="text"
                maxLength={60}
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value.slice(0, 60))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSaveLiveTitle();
                  }
                }}
                placeholder="Ej. Música y charla en vivo..."
                aria-label="Escribe el título del LIVE"
                className="w-full min-h-[46px] rounded-2xl bg-[#181920] border border-white/15 px-3.5 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-[#E91E63]"
              />

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={savingTitle}
                  onClick={() => setTitleDialogOpen(false)}
                  className="min-h-[44px] rounded-full bg-white/10 border border-white/15 text-xs font-bold text-[#E91E63] hover:bg-white/15 transition-colors disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingTitle}
                  onClick={() => void handleSaveLiveTitle()}
                  className="min-h-[44px] rounded-full bg-gradient-to-r from-[#E91E63] to-[#FF2E93] text-xs font-extrabold text-white shadow-[0_0_16px_rgba(233,30,99,0.5)] hover:opacity-95 transition-opacity disabled:opacity-50"
                >
                  {savingTitle ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Host Integrated Sheets: Interactúa, Compartir, Efectos, Más controles */}
        {hostSheet === 'interact' && (
          <LiveInteractSheet
            onClose={() => setHostSheet('none')}
            audienceFavoritesEnabled={audienceFavoritesEnabled}
            onToggleAudienceFavorites={() => {
              const nextVal = !audienceFavoritesEnabled;
              setAudienceFavoritesEnabled(nextVal);
              void api.updateLiveRoomSettings(stream.id, { audienceFavorites: nextVal }).catch(() => {});
              onNotifyToast?.(
                nextVal
                  ? 'Favoritos del público visible en el LIVE.'
                  : 'Favoritos del público ocultado.'
              );
            }}
            activeBackdrop={activeBackdrop}
            onSelectBackdrop={(id) => {
              setActiveBackdrop(id);
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'backdrop',
                payload: { backdrop: id },
              });
              onNotifyToast?.(id === 'none' ? 'Fondo desactivado.' : 'Fondo aplicado en pantalla.');
            }}
            activeMusic={activeMusic}
            musicVolume={musicVolume}
            onSelectMusic={(trackId) => {
              setActiveMusic(trackId);
              if (trackId === 'none') {
                stopAmbientMusic();
                onNotifyToast?.('Música de LIVE pausada.');
              } else {
                startAmbientMusic(trackId, musicVolume);
                onNotifyToast?.('Música de fondo reproducida.');
              }
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'music',
                payload: { trackId, volume: musicVolume },
              });
            }}
            onChangeMusicVolume={(vol) => {
              setMusicVolume(vol);
              setAmbientMusicVolume(vol);
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'music',
                payload: { trackId: activeMusic, volume: vol },
              });
            }}
            onPublishPoll={(poll) => {
              const id = String(Date.now());
              setLivePoll({ id, question: poll.question, options: poll.options, votes: [0, 0] });
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'poll',
                payload: { id, question: poll.question, options: poll.options },
              });
              onNotifyToast?.('Encuesta publicada en el LIVE.');
            }}
            onPublishDrawing={(hint, dataUrl) => {
              setLiveDrawing({ hint, dataUrl });
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'drawing',
                payload: { hint, dataUrl },
              });
              onNotifyToast?.('Dibujo publicado en el LIVE.');
            }}
            onDropChest={(coins) => {
              const id = String(Date.now());
              const expiresAt = Date.now() + 30000;
              setLiveChest({ id, coins, expiresAt });
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'chest',
                payload: { id, coins, expiresAt },
              });
              onNotifyToast?.(`Cofre de ${coins} monedas lanzado por 30s.`);
            }}
            onSetGiftGoal={(label, target) => {
              setGiftGoal({ label, target });
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'gift-goal',
                payload: { label, target },
              });
              onNotifyToast?.(`Meta fijada: ${label} (${target}).`);
            }}
          />
        )}

        {hostSheet === 'share' && (
          <LiveShareSheet
            stream={stream}
            currentUser={currentUser ?? null}
            onClose={() => setHostSheet('none')}
            onOpenComments={() => setHostChatOpen(true)}
            onNotifyToast={onNotifyToast}
          />
        )}

        {hostSheet === 'effects' && (
          <LiveEffectsSheet
            onClose={() => setHostSheet('none')}
            enhanceEnabled={enhanceEnabled}
            onToggleEnhance={() => {
              const next = !enhanceEnabled;
              setEnhanceEnabled(next);
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'enhance',
                payload: { enabled: next },
              });
              onNotifyToast?.(next ? 'Mejora visual activada.' : 'Mejora visual desactivada.');
            }}
            activeFilterId={activeFilterId}
            onSelectFilter={(id) => {
              setActiveFilterId(id);
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'filter',
                payload: { filterId: id },
              });
            }}
            activeSticker={activeSticker}
            onSelectSticker={(emoji) => {
              setActiveSticker(emoji);
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'sticker',
                payload: { emoji },
              });
            }}
            activeMusic={activeMusic}
            musicVolume={musicVolume}
            onSelectMusic={(trackId) => {
              setActiveMusic(trackId);
              if (trackId === 'none') {
                stopAmbientMusic();
              } else {
                startAmbientMusic(trackId, musicVolume);
              }
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'music',
                payload: { trackId, volume: musicVolume },
              });
            }}
            onChangeMusicVolume={(vol) => {
              setMusicVolume(vol);
              setAmbientMusicVolume(vol);
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'music',
                payload: { trackId: activeMusic, volume: vol },
              });
            }}
            voiceEffect={voiceEffect}
            onSelectVoiceEffect={handleSelectVoiceEffect}
            onPlaySoundEffect={handlePlayHostSoundEffect}
            activeBackdrop={activeBackdrop}
            onSelectBackdrop={(id) => {
              setActiveBackdrop(id);
              sendWs({
                type: 'live:interactive',
                streamId: stream.id,
                kind: 'backdrop',
                payload: { backdrop: id },
              });
            }}
            welcomeBanner={welcomeBanner}
            onSaveWelcomeBanner={(banner) => {
              setWelcomeBanner(banner);
              void api.updateLiveRoomSettings(stream.id, { welcomeBanner: banner }).catch(() => {});
              onNotifyToast?.(banner ? 'Panel fijado en el LIVE.' : 'Panel retirado.');
            }}
            onNotifyToast={onNotifyToast}
          />
        )}

        {hostSheet === 'more' && (
          <LiveMoreControlsSheet
            streamId={stream.id}
            streamTitle={streamTitle}
            resolution={streamResolution}
            audience={stream.audience || 'everyone'}
            onClose={() => setHostSheet('none')}
            camEnabled={camEnabled}
            onToggleCam={handleToggleCam}
            onFlipCamera={handleFlipCamera}
            isMirrored={isMirrored}
            onToggleMirror={() => setIsMirrored((v) => !v)}
            micEnabled={micEnabled}
            hasAudioTrack={hasAudioTrack}
            onToggleMic={handleToggleMic}
            isPaused={isLivePaused}
            onTogglePause={handleTogglePause}
            hasActiveEffects={
              enhanceEnabled ||
              activeFilterId !== 'normal' ||
              activeMusic !== 'none' ||
              activeBackdrop !== 'none' ||
              Boolean(activeSticker) ||
              voiceEffect !== 'none'
            }
            onOpenEffects={() => setHostSheet('effects')}
            onOpenInteract={() => setHostSheet('interact')}
            guestRequestsCount={guestRequests.length}
            onOpenGuestRequests={() => setGuestSheetOpen(true)}
            giftsDisabled={giftsDisabled}
            onToggleGiftsDisabled={() => {
              const next = !giftsDisabled;
              setGiftsDisabled(next);
              void api.updateLiveRoomSettings(stream.id, { giftsDisabled: next }).catch(() => {});
              onNotifyToast?.(next ? 'Regalos desactivados en el LIVE.' : 'Regalos activados.');
            }}
            commentsDisabled={commentsDisabled}
            onOpenCommentComposer={() => setHostChatOpen(true)}
            onToggleCommentsDisabled={() => {
              const next = !commentsDisabled;
              setCommentsDisabled(next);
              void api.updateLiveRoomSettings(stream.id, { commentsDisabled: next }).catch(() => {});
              onNotifyToast?.(next ? 'Comentarios cerrados para espectadores.' : 'Comentarios abiertos.');
            }}
            showAboutMe={showAboutMe}
            onToggleAboutMe={() => {
              const next = !showAboutMe;
              setShowAboutMe(next);
              void api.updateLiveRoomSettings(stream.id, { showAboutMe: next }).catch(() => {});
            }}
            allowHighlights={allowHighlights}
            onToggleAllowHighlights={() => {
              const next = !allowHighlights;
              setAllowHighlights(next);
              void api.updateLiveRoomSettings(stream.id, { allowHighlights: next }).catch(() => {});
              onNotifyToast?.(
                next
                  ? 'Momentos destacados para fans permitidos.'
                  : 'Momentos destacados desactivados.'
              );
            }}
            onUpdateTitle={async (nextTitle) => {
              setStreamTitle(nextTitle);
              await api.updateLiveRoomSettings(stream.id, { title: nextTitle });
              onNotifyToast?.('Título del LIVE actualizado.');
            }}
            campaignTitle={campaignTitle}
            campaignTarget={campaignTarget}
            onSaveCampaign={async (title, target) => {
              setCampaignTitle(title);
              setCampaignTarget(target);
              await api.updateLiveRoomSettings(stream.id, {
                campaignTitle: title,
                campaignTarget: target,
              });
              onNotifyToast?.('Campaña activada en el LIVE.');
            }}
            noiseReduction={noiseReduction}
            onToggleNoiseReduction={() => void handleToggleNoiseReduction()}
            audienceFavoritesEnabled={audienceFavoritesEnabled}
            onToggleAudienceFavorites={() => {
              const nextVal = !audienceFavoritesEnabled;
              setAudienceFavoritesEnabled(nextVal);
              void api.updateLiveRoomSettings(stream.id, { audienceFavorites: nextVal }).catch(() => {});
              onNotifyToast?.(
                nextVal
                  ? 'Favoritos del público visible en el LIVE.'
                  : 'Favoritos del público ocultado.'
              );
            }}
            vipDonorAlertEnabled={vipDonorAlertEnabled}
            onToggleVipDonorAlert={() => {
              const nextVal = !vipDonorAlertEnabled;
              setVipDonorAlertEnabled(nextVal);
              void api.updateLiveRoomSettings(stream.id, { vipDonorAlert: nextVal }).catch(() => {});
              onNotifyToast?.(
                nextVal
                  ? 'Alerta VIP Donador visible en el LIVE.'
                  : 'Alerta VIP Donador ocultada.'
              );
            }}
            onChangeResolution={(res) => {
              setStreamResolution(res);
              void api.updateLiveRoomSettings(stream.id, { resolution: res }).catch(() => {});
              onNotifyToast?.(`Calidad ajustada a ${res}p.`);
            }}
            onRequestEndLive={() => setEndConfirmOpen(true)}
            onNotifyToast={onNotifyToast}
          />
        )}

        {/* Viewers & Donors Sheet */}
        {hostGuestsOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center"
            onClick={() => setHostGuestsOpen(false)}
          >
            <div
              className="w-full max-w-md rounded-t-3xl bg-[#15182C] border-t border-white/10 p-5 pb-7 flex flex-col gap-4 max-h-[70vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Actividad del LIVE</h3>
                <button
                  type="button"
                  onClick={() => setHostGuestsOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-lg font-bold text-white tabular-nums">{viewerCount}</p>
                  <p className="text-[11px] text-[#A8AAC0]">Espectadores</p>
                </div>
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-lg font-bold text-[#00F0B5] tabular-nums">
                    {roomDonors.length}
                  </p>
                  <p className="text-[11px] text-[#A8AAC0]">Donadores</p>
                </div>
                <div className="rounded-2xl bg-white/5 p-3">
                  <p className="text-lg font-bold text-[#FF6DAF] tabular-nums">{liveLikesCount}</p>
                  <p className="text-[11px] text-[#A8AAC0]">Me gusta</p>
                </div>
              </div>

              <div className="flex flex-col gap-3 overflow-y-auto">
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-semibold text-[#A8AAC0]">Donadores VIP en este directo</p>
                  {roomDonors.length === 0 ? (
                    <p className="text-xs text-white/60 py-2">
                      Aún no has recibido regalos en esta transmisión.
                    </p>
                  ) : (
                    roomDonors.map((d, idx) => (
                      <div
                        key={d.userId}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-white/5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0 border border-[#00F0B5]/40">
                            {d.avatarUrl ? (
                              <img
                                src={d.avatarUrl}
                                alt={d.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#A8AAC0]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate inline-flex items-center gap-1.5">
                              <span>{d.displayName || `@${d.handle}`}</span>
                              {idx === 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-[#00F0B5]/20 text-[#00F0B5] text-[9px] font-extrabold">
                                  VIP
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#A8AAC0] truncate">@{d.handle}</p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-[#00F0B5]/15 text-[#00F0B5] text-xs font-bold tabular-nums">
                          {d.lastGiftEmoji || '🎁'} {d.giftsCount} regalos
                        </span>
                      </div>
                    ))
                  )}
                </div>

                {roomFavorites.length > 0 && (
                  <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
                    <p className="text-xs font-semibold text-[#FFB84D]">Favoritos del público</p>
                    {roomFavorites.slice(0, 5).map((fav, idx) => (
                      <div
                        key={`fav-sheet-${fav.userId}`}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-white/5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-bold text-[#FFB84D] w-4">#{idx + 1}</span>
                          <div className="w-8 h-8 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0">
                            {fav.avatarUrl ? (
                              <img
                                src={fav.avatarUrl}
                                alt={fav.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#A8AAC0]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">
                              {fav.displayName || `@${fav.handle}`}
                            </p>
                            <p className="text-[11px] text-[#A8AAC0] truncate">@{fav.handle}</p>
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-[#E2E4FC] tabular-nums">
                          {fav.tapsCount} taps · {fav.giftsCount} reg.
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Co-Host Invite Sheet (LIVE & Following below search) */}
        {coHostSheetOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 flex items-end justify-center"
            onClick={() => setCoHostSheetOpen(false)}
          >
            <div
              className="w-full max-w-md rounded-t-3xl bg-[#15182C] border-t border-white/10 p-5 pb-7 flex flex-col gap-3 max-h-[80vh]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">Invitar a emisión conjunta</h3>
                <button
                  type="button"
                  onClick={() => setCoHostSheetOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-[#A8AAC0] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={coHostQuery}
                  onChange={(e) => setCoHostQuery(e.target.value)}
                  placeholder="Buscar creador por nombre o @usuario..."
                  className="w-full h-10 rounded-full bg-[#0B0E1E] border border-white/10 pl-10 pr-4 text-xs text-white placeholder:text-[#A8AAC0] focus:outline-none focus:border-[#00F0B5]"
                />
              </div>

              {/* Filter Chips: Todos / En LIVE / Siguiendo */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCoHostFilter('all')}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    coHostFilter === 'all'
                      ? 'bg-[#00F0B5] text-[#05291E]'
                      : 'bg-white/5 text-[#A8AAC0] hover:text-white'
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setCoHostFilter('live')}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                    coHostFilter === 'live'
                      ? 'bg-[#00F0B5] text-[#05291E]'
                      : 'bg-white/5 text-[#A8AAC0] hover:text-white'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      coHostFilter === 'live' ? 'bg-[#05291E]' : 'bg-[#FF2E93]'
                    }`}
                  />
                  <span>En LIVE ({coHostLiveUsers.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCoHostFilter('following')}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    coHostFilter === 'following'
                      ? 'bg-[#00F0B5] text-[#05291E]'
                      : 'bg-white/5 text-[#A8AAC0] hover:text-white'
                  }`}
                >
                  Siguiendo ({coHostFollowingUsers.length})
                </button>
              </div>

              <div className="flex flex-col gap-3 overflow-y-auto min-h-[180px] pr-0.5">
                {coHostLoading ? (
                  <p className="text-xs text-[#A8AAC0] py-6 text-center">Buscando creadores...</p>
                ) : (
                  <>
                    {/* Section 1: En LIVE ahora */}
                    {coHostFilter !== 'following' && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#00F0B5]">
                            En LIVE ahora
                          </span>
                          <span className="text-[11px] text-[#A8AAC0] tabular-nums">
                            {coHostLiveUsers.length}
                          </span>
                        </div>
                        {coHostLiveUsers.length === 0 ? (
                          <p className="text-xs text-white/55 px-3 py-2.5 rounded-xl bg-white/5">
                            Nadie más está haciendo LIVE en este momento.
                          </p>
                        ) : (
                          coHostLiveUsers.map((cand) => (
                            <div
                              key={`live-${cand.id}`}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/5 border border-[#00F0B5]/20"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="relative w-9 h-9 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0 border border-[#00F0B5]">
                                  {cand.avatarUrl ? (
                                    <img
                                      src={cand.avatarUrl}
                                      alt={cand.displayName}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <User className="w-4 h-4 text-[#A8AAC0]" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-bold text-white truncate">
                                      {cand.displayName || `@${cand.handle}`}
                                    </p>
                                    <span className="px-1.5 py-0.5 rounded bg-[#00F0B5]/20 text-[#00F0B5] text-[10px] font-bold shrink-0">
                                      Nv. {cand.liveLevel ?? 0}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-[#FF2E93] text-white text-[9px] font-bold shrink-0">
                                      LIVE
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-[#A8AAC0] truncate">
                                    @{cand.handle} · {cand.liveViewersCount ?? 0} viendo
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSelectCoHost(cand.id)}
                                className="px-3.5 py-1.5 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-bold shrink-0"
                              >
                                Invitar
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {/* Section 2: Siguiendo */}
                    {coHostFilter !== 'live' && (
                      <div className="flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#A8AAC0]">
                            Siguiendo
                          </span>
                          <span className="text-[11px] text-[#A8AAC0] tabular-nums">
                            {coHostFollowingUsers.length}
                          </span>
                        </div>
                        {coHostFollowingUsers.length === 0 ? (
                          <p className="text-xs text-white/55 px-3 py-2.5 rounded-xl bg-white/5">
                            Aún no sigues a otros creadores.
                          </p>
                        ) : (
                          coHostFollowingUsers.map((cand) => (
                            <div
                              key={`fol-${cand.id}`}
                              className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/5"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-9 h-9 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0">
                                  {cand.avatarUrl ? (
                                    <img
                                      src={cand.avatarUrl}
                                      alt={cand.displayName}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <User className="w-4 h-4 text-[#A8AAC0]" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-xs font-bold text-white truncate">
                                      {cand.displayName || `@${cand.handle}`}
                                    </p>
                                    <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#00F0B5] text-[10px] font-bold shrink-0">
                                      Nv. {cand.liveLevel ?? 0}
                                    </span>
                                    {cand.isLiveNow && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#FF2E93] text-white text-[9px] font-bold shrink-0">
                                        LIVE
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-[#A8AAC0] truncate">
                                    @{cand.handle} · {formatCompact(cand.followersCount)} seguidores
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSelectCoHost(cand.id)}
                                className="px-3.5 py-1.5 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-bold shrink-0"
                              >
                                Invitar
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {/* Search matches outside Live/Following when user types a query */}
                    {coHostQuery.trim() &&
                      coHostFilter === 'all' &&
                      coHostCandidates.some((c) => !c.isLiveNow && !c.isFollowing) && (
                        <div className="flex flex-col gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-[#A8AAC0]">
                            Otros creadores
                          </span>
                          {coHostCandidates
                            .filter((c) => !c.isLiveNow && !c.isFollowing)
                            .map((cand) => (
                              <div
                                key={`other-${cand.id}`}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/5"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-9 h-9 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0">
                                    {cand.avatarUrl ? (
                                      <img
                                        src={cand.avatarUrl}
                                        alt={cand.displayName}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <User className="w-4 h-4 text-[#A8AAC0]" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <p className="text-xs font-bold text-white truncate">
                                        {cand.displayName || `@${cand.handle}`}
                                      </p>
                                      <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#00F0B5] text-[10px] font-bold shrink-0">
                                        Nv. {cand.liveLevel ?? 0}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-[#A8AAC0] truncate">
                                      @{cand.handle} · {formatCompact(cand.followersCount)} seguidores
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleSelectCoHost(cand.id)}
                                  className="px-3.5 py-1.5 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-bold shrink-0"
                                >
                                  Invitar
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {guestSheetOpen && (
          <LiveGuestRequestSheet
            stream={stream}
            currentUser={currentUser ?? null}
            isBroadcaster={true}
            guestRequests={guestRequests}
            hasRequested={false}
            isAcceptedGuest={false}
            onClose={() => setGuestSheetOpen(false)}
            onRequestGuest={handleRequestGuest}
            onCancelGuest={handleCancelGuest}
            onAcceptGuest={(uid) => handleRespondGuest(uid, 'accept')}
            onDeclineGuest={(uid) => handleRespondGuest(uid, 'decline')}
            onNotifyToast={onNotifyToast}
          />
        )}

        {giftPickerOpen && (
          <LiveGiftGridSheet
            stream={stream}
            currentUser={currentUser ?? null}
            hasActiveChest={Boolean(liveChest && !liveChest.claimed)}
            defaultTargetCreatorId={giftTargetCreatorId}
            onClose={() => {
              setGiftPickerOpen(false);
              setGiftTargetCreatorId(undefined);
            }}
            onSendGift={handleSendGift}
            onChestAction={handleChestAction}
            onRequireAuth={onRequireAuth}
            onNotifyToast={onNotifyToast}
            onOpenRecharge={(pkgId) => {
              setGiftPickerOpen(false);
              setCryptoRechargePackId(pkgId || 'pack_welcome');
              setCryptoRechargeOpen(true);
            }}
          />
        )}

        {cryptoRechargeOpen && (
          <LiveCryptoRechargeSheet
            currentUser={currentUser ?? null}
            initialPackageId={cryptoRechargePackId}
            onClose={() => setCryptoRechargeOpen(false)}
            onRequireAuth={onRequireAuth}
            onNotifyToast={onNotifyToast}
            onUserUpdated={(updatedUser) => {
              onSyncCurrentUser?.(() => updatedUser);
            }}
          />
        )}

        {renderDailyRankingsSheet()}
        {renderLevelSheet()}
      </div>
    );
  }

  /* ------------------------------------------------------------------
   * SCREEN 2B: VIEWER / FOLLOWER LIVE ROOM (Screenshot 1)
   * ------------------------------------------------------------------ */
  return (
    <div className="video-stage-dark relative w-full flex-1 h-full min-h-0 overflow-hidden bg-[#121212] flex flex-col justify-between px-3 pt-3 pb-3 sm:px-5 sm:pt-4 sm:pb-4">
      {/* Live Video Layer (Single OR Battle Split-Screen) */}
      {isBattle ? (
        <div className="absolute inset-0 grid grid-cols-2 bg-[#121212]">
          <div className="relative h-full w-full overflow-hidden border-r border-[#E91E63]/65">
            {renderVideoElement('absolute inset-0')}
            <div className="absolute bottom-36 left-2.5 z-10 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#121212]/80 backdrop-blur-md border border-[#E91E63]/60 text-[10px] font-extrabold text-white shadow">
                <Gem className="w-3 h-3 text-[#E91E63]" aria-hidden="true" />
                <span>
                  {getBattleRankTier(
                    battleState?.scores?.[stream.creatorId]?.totalPoints ?? 0,
                    'B3'
                  )}
                </span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#121212]/70 backdrop-blur-md border border-white/10 text-[10px] font-semibold text-white/90 truncate max-w-[96px]">
                @{stream.creator.handle}
              </span>
            </div>
          </div>
          <div className="relative h-full w-full bg-gradient-to-br from-[#181B26] via-[#121212] to-[#0B1418] flex flex-col items-center justify-center gap-2 px-3 text-center border-l border-[#00BCD4]/60">
            <div className="w-16 h-16 rounded-full bg-[#121212] border-2 border-[#00BCD4] flex items-center justify-center text-[#00BCD4] shadow-[0_0_24px_rgba(0,188,212,0.4)]">
              <Swords className="w-7 h-7" aria-hidden="true" />
            </div>
            <span className="text-xs sm:text-sm font-bold text-white truncate max-w-full">
              @{stream.battleOpponentHandle}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#00BCD4]/15 border border-[#00BCD4]/50 text-[10px] font-semibold text-[#67E8F9]">
              En Batalla PK
            </span>
            <div className="absolute bottom-36 right-2.5 z-10 flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#121212]/80 backdrop-blur-md border border-[#00BCD4]/60 text-[10px] font-extrabold text-white shadow">
                <Gem className="w-3 h-3 text-[#00BCD4]" aria-hidden="true" />
                <span>
                  {getBattleRankTier(
                    (stream.battleOpponentId
                      ? battleState?.scores?.[stream.battleOpponentId]?.totalPoints
                      : 0) ?? 0,
                    'C1'
                  )}
                </span>
              </span>
            </div>
          </div>
          <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-12 h-12 rounded-full bg-[#121212]/90 border-2 border-white/85 shadow-[0_0_24px_rgba(233,30,99,0.75),0_0_24px_rgba(0,188,212,0.55)] flex items-center justify-center font-black italic text-sm text-white tracking-wider">
            VS
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 bg-[#121212]">{renderVideoElement('absolute inset-0')}</div>
      )}

      {/* Active Studio Backdrop Glow (Viewer) */}
      {activeBackdropObj.gradient && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: activeBackdropObj.gradient,
            boxShadow: activeBackdropObj.ringColor
              ? `inset 0 0 80px ${activeBackdropObj.ringColor}`
              : undefined,
          }}
        />
      )}

      {/* Contrast Scrims */}
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/30 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/90 via-black/50 to-transparent pointer-events-none" />

      {/* Tap-Tap anywhere on the LIVE screen to level up creator */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleScreenTap}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') handleSendLike();
        }}
        aria-label="Toca la pantalla para enviar tap-tap y subir de nivel"
        className="absolute inset-0 z-10 cursor-pointer focus:outline-none"
      >
        {tapBursts.map((b) => (
          <Heart
            key={b.id}
            style={{ left: b.x - 16, top: b.y - 16 }}
            className="absolute w-8 h-8 text-[#FF2E93] fill-current pointer-events-none animate-ping"
            aria-hidden="true"
          />
        ))}
      </div>

      {/* Top Overlay Header + Info Chips */}
      <div className="relative z-20 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          {/* Creator Capsule (Avatar + Name + Verified + Likes + Follow) */}
          <div className="inline-flex items-center gap-2 p-1 pr-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/10 min-w-0 max-w-[64%]">
            <button
              type="button"
              onClick={() => onOpenProfile?.(stream.creator.handle)}
              className="flex items-center gap-2 min-w-0 text-left"
            >
              <div className="w-8 h-8 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0 border border-white/20">
                {stream.creator.avatarUrl ? (
                  <img
                    src={stream.creator.avatarUrl}
                    alt={stream.creator.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
                )}
              </div>
              <div className="flex flex-col min-w-0 leading-tight">
                <span className="text-xs font-bold text-white truncate inline-flex items-center gap-1">
                  <span className="truncate">
                    {stream.creator.displayName || `@${stream.creator.handle}`}
                  </span>
                  {isVerifiedCreator && <VerifiedBadge size="xs" />}
                </span>
                <span className="text-[10px] font-semibold text-white/80 inline-flex items-center gap-1 tabular-nums">
                  <Heart className="w-2.5 h-2.5 text-[#FF2E93] fill-current" aria-hidden="true" />
                  {formatCompact(liveLikesCount)}
                </span>
              </div>
            </button>

            {onToggleFollowCreator && (
              <button
                type="button"
                onClick={() => {
                  onToggleFollowCreator();
                  if (!isFollowingCreator) {
                    onNotifyToast?.('¡Te uniste al club de fans del creador!');
                  }
                }}
                className={`h-7 px-2.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors ${
                  isFollowingCreator
                    ? 'bg-white/15 text-white'
                    : 'bg-white text-[#111322] hover:bg-white/90 shadow-sm'
                }`}
              >
                {isFollowingCreator ? (
                  <>
                    <Check className="w-3 h-3 text-[#00F0B5]" aria-hidden="true" />
                    <span>Unido</span>
                  </>
                ) : (
                  <>
                    <Heart className="w-3 h-3 text-[#FF7A45] fill-current" aria-hidden="true" />
                    <span>Unirse</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Right Controls: Viewer Count + Sound + Exit */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="h-8 px-2.5 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-xs font-bold text-white inline-flex items-center gap-1 tabular-nums">
              <Eye className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
              {formatCompact(viewerCount)}
            </span>

            {hasRemoteVideo && (
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                className="w-8 h-8 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center"
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#FF2E93]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#00F0B5]" />
                )}
              </button>
            )}
            {onExitLive && (
              <button
                type="button"
                onClick={onExitLive}
                aria-label="Salir del LIVE"
                className="w-8 h-8 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white flex items-center justify-center hover:bg-black/70"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Second Slim Pill Row */}
        {renderCreatorProgressPills(false)}

        {/* Viewer Dynamic LIVE Title (Hidden cleanly when empty) */}
        {streamTitle ? (
          <p className="w-fit max-w-[90%] px-2.5 py-0.5 rounded-full bg-[#121212]/50 backdrop-blur-md border border-white/10 text-xs sm:text-sm font-semibold text-white truncate drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
            {streamTitle}
          </p>
        ) : null}

        {/* Viewer LIVE VIP Donor & Audience Favorites Spotlight (Photos & Names) */}
        {(vipDonorAlertEnabled || audienceFavoritesEnabled) && (
          <div className="flex flex-col gap-1.5">
            {vipDonorAlertEnabled && (
              roomDonors[0] ? (
                <button
                  type="button"
                  onClick={() => onOpenProfile?.(roomDonors[0].handle)}
                  className="w-fit max-w-full inline-flex items-center gap-2 px-2 py-1 pr-3 rounded-full bg-black/60 backdrop-blur-md border border-[#00F0B5]/65 text-left shadow-lg hover:bg-black/75 transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0 border border-[#00F0B5]">
                    {roomDonors[0].avatarUrl ? (
                      <img
                        src={roomDonors[0].avatarUrl}
                        alt={roomDonors[0].displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 leading-tight">
                    <p className="text-[10px] font-extrabold text-[#00F0B5] inline-flex items-center gap-1 uppercase tracking-wide">
                      <Crown className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>VIP de este LIVE</span>
                    </p>
                    <p className="text-xs font-bold text-white truncate">
                      {roomDonors[0].displayName || `@${roomDonors[0].handle}`} ·{' '}
                      <span className="text-[#00F0B5]">
                        {roomDonors[0].lastGiftEmoji || '🎁'} {roomDonors[0].giftsCount}
                      </span>
                    </p>
                  </div>
                </button>
              ) : (
                <div className="w-fit inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm border border-[#00F0B5]/40 text-[11px] font-semibold text-white">
                  <Crown className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                  <span>VIP Donador activo · Envía un regalo para ser el VIP</span>
                </div>
              )
            )}

            {audienceFavoritesEnabled && (
              roomFavorites.length > 0 ? (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/55 backdrop-blur-sm border border-[#FFB84D]/45 text-[10px] font-bold text-[#FFB84D] whitespace-nowrap shrink-0">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    <span>Favoritos del público</span>
                  </span>
                  {roomFavorites.slice(0, 3).map((fav, idx) => (
                    <button
                      key={`viewer-fav-${fav.userId}`}
                      type="button"
                      onClick={() => onOpenProfile?.(fav.handle)}
                      className="inline-flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full bg-black/55 backdrop-blur-sm border border-white/15 text-[11px] font-semibold text-white whitespace-nowrap shrink-0 hover:border-[#00F0B5]"
                    >
                      <span className="w-5 h-5 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center border border-[#FFB84D]/70 shrink-0">
                        {fav.avatarUrl ? (
                          <img
                            src={fav.avatarUrl}
                            alt={fav.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-3 h-3 text-[#FFB84D]" aria-hidden="true" />
                        )}
                      </span>
                      <span className="text-[#FFB84D] font-bold">#{idx + 1}</span>
                      <span className="truncate max-w-[110px]">
                        {fav.displayName || `@${fav.handle}`}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="w-fit inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-sm border border-[#FFB84D]/40 text-[11px] font-semibold text-white">
                  <Sparkles className="w-3.5 h-3.5 text-[#FFB84D]" aria-hidden="true" />
                  <span>Favoritos del público · Toca o comenta para destacar</span>
                </div>
              )
            )}
          </div>
        )}

        {/* Battle Scoreboard + Proportional Bar when in Batalla PK */}
        {renderBattleScoreboard(false)}

        {/* Interactive Stage Widgets (Viewer) */}
        {renderInteractiveOverlays(false)}
      </div>

      {/* Host Paused Curtain (Viewer) */}
      {isLivePaused && (
        <div className="relative z-20 my-auto mx-auto px-5 py-4 rounded-2xl bg-black/80 backdrop-blur-md border border-amber-400/50 flex flex-col items-center gap-1.5 text-center shadow-2xl">
          <Pause className="w-7 h-7 text-amber-400" aria-hidden="true" />
          <p className="text-sm font-bold text-white">El creador pausó el LIVE brevemente</p>
        </div>
      )}

      {/* Center Placeholder / Connecting Prompt when video isn't ready */}
      {showCreatorPlaceholder && !isBattle && (
        <div className="relative z-10 flex flex-col items-center text-center gap-2.5 my-auto px-4">
          <div className="w-20 h-20 rounded-full bg-[#1A1E34] border-2 border-[#FF2E93] overflow-hidden flex items-center justify-center shadow-xl">
            {stream.creator.avatarUrl ? (
              <img
                src={stream.creator.avatarUrl}
                alt={stream.creator.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-9 h-9 text-[#A8AAC0]" aria-hidden="true" />
            )}
          </div>
          <p className="text-xs sm:text-sm font-medium text-white/90 drop-shadow">
            {broadcasterOffline
              ? 'El creador pausó o desconectó el video'
              : 'Conectando transmisión en vivo...'}
          </p>
        </div>
      )}

      {/* Floating Animated Hearts */}
      {floatingHearts.length > 0 && (
        <div className="absolute right-5 bottom-20 z-20 flex flex-col items-center gap-1 pointer-events-none">
          {floatingHearts.map((id) => (
            <Heart
              key={id}
              className="w-6 h-6 text-[#FF2E93] fill-current animate-bounce"
              aria-hidden="true"
            />
          ))}
        </div>
      )}

      {/* Bottom Translucent Chat Overlay + Gift Toast + Action Bar */}
      <div className="relative z-20 flex flex-col gap-2.5 mt-auto">
        {stream.welcomeBanner && stream.welcomeBanner.trim() && (
          <div className="w-fit max-w-[85%] px-3 py-1.5 rounded-xl bg-black/45 backdrop-blur-md border border-[#00F0B5]/40 text-xs text-white/95">
            {stream.welcomeBanner}
          </div>
        )}

        {renderBattleMultiplierBanner()}

        {activeGift && (
          <div className="w-fit max-w-[95%] flex items-center gap-2 px-2.5 py-1.5 pr-3 rounded-full bg-[#121212]/80 backdrop-blur-xl border border-[#E91E63]/55 shadow-xl">
            <div className="w-8 h-8 rounded-full bg-[#181920] overflow-hidden flex items-center justify-center shrink-0 border border-[#00BCD4]">
              {activeGift.avatarUrl ? (
                <img
                  src={activeGift.avatarUrl}
                  alt={activeGift.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-white" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 leading-tight">
              <p className="text-xs font-extrabold text-white truncate">
                {activeGift.displayName || `@${activeGift.handle}`}
              </p>
              <p className="text-[11px] text-white/85 truncate">envió {activeGift.giftName}</p>
            </div>
            {activeGift.giftImageUrl ? (
              <img
                src={activeGift.giftImageUrl}
                alt={activeGift.giftName}
                className="w-9 h-9 object-contain ml-1 shrink-0"
              />
            ) : (
              <span className="text-xl leading-none ml-1">{activeGift.giftEmoji}</span>
            )}
            <div className="flex flex-col items-end leading-none ml-1 shrink-0">
              <span className="px-1.5 py-0.5 rounded bg-[#E91E63] text-white text-[9px] font-extrabold tracking-tight shadow-sm">
                Donador VIP
              </span>
              <span className="font-mono text-sm italic font-black text-[#00BCD4] mt-0.5 drop-shadow">
                ×{activeGift.count}
              </span>
            </div>
          </div>
        )}

        <div
          ref={chatScrollRef}
          className="max-h-[168px] sm:max-h-[210px] overflow-y-auto flex flex-col gap-1.5 pr-12"
        >
          {renderChatMessagesList(false)}

          {memberJoinNotice && (
            <div className="w-fit max-w-[90%] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#121212]/65 backdrop-blur-md border border-white/10 text-xs text-white/95">
              <span aria-hidden="true">👋</span>
              <span className="font-medium">{memberJoinNotice}</span>
            </div>
          )}
        </div>

        {/* Viewer Bottom Bar matching Screenshot 1 */}
        <div className="flex items-center gap-2">
          {commentsDisabled ? (
            <div className="flex-1 min-w-0 h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/10 px-3.5 flex items-center text-xs text-white/60">
              Comentarios desactivados por el anfitrión
            </div>
          ) : (
            <form onSubmit={handleSubmitChat} className="flex-1 min-w-0 flex items-center gap-1.5">
              <input
                ref={viewerChatInputRef}
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder={currentUser ? 'Escribe algo...' : 'Inicia sesión para comentar...'}
                aria-label="Escribe algo en el chat en vivo"
                className="w-full h-10 rounded-full bg-black/45 backdrop-blur-md border border-white/15 px-3.5 text-xs sm:text-sm text-white placeholder:text-white/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
              />
              {chatDraft.trim() && (
                <button
                  type="submit"
                  aria-label="Enviar mensaje"
                  className="w-10 h-10 rounded-full bg-[#FF2E93] text-white flex items-center justify-center shrink-0"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </form>
          )}

          {/* Solo regalo visible para espectadores (Chat + Regalos) */}
          {!giftsDisabled && currentUser?.id !== stream.creatorId && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setGiftTargetCreatorId(undefined);
                  setGiftPickerOpen(true);
                }}
                aria-label="Abrir regalos"
                className={
                  isBattle
                    ? 'h-11 px-3.5 rounded-full bg-gradient-to-r from-[#E91E63] to-[#FF2E93] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(233,30,99,0.45)] active:scale-95 transition-transform'
                    : 'w-11 h-11 rounded-full bg-[#121212]/70 backdrop-blur-md border border-[#E91E63]/60 text-[#E91E63] flex items-center justify-center shadow-[0_0_14px_rgba(233,30,99,0.28)] active:scale-90 transition-transform'
                }
              >
                <Gift className="w-4 h-4" aria-hidden="true" />
                {isBattle && <span>Regalo</span>}
              </button>
            </div>
          )}
        </div>
      </div>

      {renderHighValueGiftOverlay()}

      {giftPickerOpen && (
        <LiveGiftGridSheet
          stream={stream}
          currentUser={currentUser ?? null}
          hasActiveChest={Boolean(liveChest && !liveChest.claimed)}
          defaultTargetCreatorId={giftTargetCreatorId}
          onClose={() => {
            setGiftPickerOpen(false);
            setGiftTargetCreatorId(undefined);
          }}
          onSendGift={handleSendGift}
          onChestAction={handleChestAction}
          onRequireAuth={onRequireAuth}
          onNotifyToast={onNotifyToast}
          onOpenRecharge={(pkgId) => {
            setGiftPickerOpen(false);
            setCryptoRechargePackId(pkgId || 'pack_welcome');
            setCryptoRechargeOpen(true);
          }}
        />
      )}

      {cryptoRechargeOpen && (
        <LiveCryptoRechargeSheet
          currentUser={currentUser ?? null}
          initialPackageId={cryptoRechargePackId}
          onClose={() => setCryptoRechargeOpen(false)}
          onRequireAuth={onRequireAuth}
          onNotifyToast={onNotifyToast}
          onUserUpdated={(updatedUser) => {
            onSyncCurrentUser?.(() => updatedUser);
          }}
        />
      )}

      {renderDailyRankingsSheet()}
      {renderLevelSheet()}
    </div>
  );
};
