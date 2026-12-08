import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Check,
  Crown,
  Eye,
  Flame,
  Gem,
  Gift,
  Heart,
  Pause,
  Plus,
  Send,
  Share2,
  Smile,
  Swords,
  Trophy,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  LiveBattleState,
  LiveChatMessage,
  LiveGiftEvent,
  LiveRoomSupporter,
  LiveStreamItem,
  UserPublic,
} from '../types';
import { LiveCryptoRechargeSheet, LiveGiftGridSheet } from './LiveCommerceSheets';
import { LiveShareSheet } from './LiveHostSheets';
import { VerifiedBadge } from './VerifiedBadge';
import type { WsSignalEvent } from './LiveBroadcastStage';

export interface LiveViewerScreenProps {
  stream: LiveStreamItem;
  currentUser?: UserPublic | null;
  viewerCount: number;
  sendWs: (msg: Record<string, unknown>) => void;
  subscribeWs: (handler: (msg: WsSignalEvent) => void) => () => void;
  chatMessages?: LiveChatMessage[];
  onSendLiveChat?: (streamId: string, body: string) => void;
  isFollowingCreator?: boolean;
  onToggleFollowCreator?: () => void;
  onOpenProfile?: (handle: string) => void;
  onRequireAuth?: () => void;
  onNotifyToast?: (msg: string) => void;
  onBattleUpdated?: (stream: LiveStreamItem) => void;
  onSyncCurrentUser?: (updater: (prev: UserPublic) => UserPublic) => void;
  onExitLive: () => void;
  onRedirectToHost?: () => void;
}

const DEFAULT_RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const QUICK_REACTIONS = ['❤️', '🔥', '👏', '😂', '💎', '🚀'];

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

function attachRemoteMediaToVideo(
  videoEl: HTMLVideoElement | null,
  mediaStream: MediaStream,
  muted: boolean
) {
  if (!videoEl) return;
  try {
    if (videoEl.srcObject !== mediaStream) {
      videoEl.srcObject = mediaStream;
    }
    videoEl.muted = muted;
    videoEl.playsInline = true;
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  } catch {
    // ignore autoplay restriction
  }
}

export const LiveViewerScreen: React.FC<LiveViewerScreenProps> = ({
  stream,
  currentUser,
  viewerCount,
  sendWs,
  subscribeWs,
  chatMessages = [],
  onSendLiveChat,
  isFollowingCreator = false,
  onToggleFollowCreator,
  onOpenProfile,
  onRequireAuth,
  onNotifyToast,
  onBattleUpdated,
  onSyncCurrentUser,
  onExitLive,
  onRedirectToHost,
}) => {
  // Host vs Viewer strict guard: if owner lands here, immediately redirect to LiveHostScreen
  useEffect(() => {
    if (currentUser?.id && currentUser.id === stream.creatorId) {
      onRedirectToHost?.();
    }
  }, [currentUser?.id, stream.creatorId, onRedirectToHost]);

  // Remote video playback state (NO camera access or getUserMedia ever!)
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const pendingViewerIceRef = useRef<RTCIceCandidateInit[]>([]);
  const rtcConfigRef = useRef<RTCConfiguration>(DEFAULT_RTC_CONFIG);

  const [muted, setMuted] = useState(true);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [fallbackFrame, setFallbackFrame] = useState<string | null>(null);
  const [broadcasterOffline, setBroadcasterOffline] = useState(false);
  const [streamPlaybackFailed, setStreamPlaybackFailed] = useState(false);
  const [isLivePaused, setIsLivePaused] = useState(false);

  // Stream metadata & interactive state
  const [streamTitle, setStreamTitle] = useState(() =>
    normalizeLiveTitle(stream.liveTitle ?? stream.title)
  );
  const [commentsDisabled, setCommentsDisabled] = useState(Boolean(stream.commentsDisabled));
  const [giftsDisabled, setGiftsDisabled] = useState(Boolean(stream.giftsDisabled));
  const [liveLikesCount, setLiveLikesCount] = useState<number>(stream.likesCount ?? 0);
  const [creatorLevel, setCreatorLevel] = useState<number>(
    () => Math.max(1, stream.creator.creatorLevel ?? 1)
  );
  const [battleState, setBattleState] = useState<LiveBattleState | null>(
    () => stream.battleState ?? null
  );
  const [battleRemainingSec, setBattleRemainingSec] = useState<number>(0);

  // Chat, reactions, floating notices, gifts & sheets
  const [chatDraft, setChatDraft] = useState('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const [reactionTrayOpen, setReactionTrayOpen] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<
    Array<{ id: number; emoji: string }>
  >([]);
  const [tapBursts, setTapBursts] = useState<Array<{ id: number; x: number; y: number }>>([]);

  // Floating top-center notice (likes streak or gift event)
  const [floatingNotice, setFloatingNotice] = useState<{
    kind: 'like' | 'gift';
    senderLabel: string;
    text: string;
    likeStreak: number;
    giftEmoji?: string;
    giftImageUrl?: string | null;
  } | null>(null);
  const floatingNoticeTimerRef = useRef<number | null>(null);
  const likeStreakRef = useRef<{ sender: string; count: number }>({ sender: '', count: 0 });

  const [activeGift, setActiveGift] = useState<LiveGiftEvent | null>(null);
  const [highValueGift, setHighValueGift] = useState<{
    id: string;
    senderHandle: string;
    targetHandle: string;
    giftName: string;
    giftEmoji: string;
    giftImageUrl?: string | null;
    points: number;
  } | null>(null);
  const giftTimerRef = useRef<number | null>(null);
  const highValueGiftTimerRef = useRef<number | null>(null);

  const [roomDonors, setRoomDonors] = useState<LiveRoomSupporter[]>(() => stream.donors ?? []);
  const [giftPickerOpen, setGiftPickerOpen] = useState(false);
  const [giftTargetCreatorId, setGiftTargetCreatorId] = useState<string | undefined>(undefined);
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [cryptoRechargeOpen, setCryptoRechargeOpen] = useState(false);
  const [cryptoRechargePackId, setCryptoRechargePackId] = useState<string>('pack_welcome');

  const isBattle = Boolean(stream.battleOpponentHandle);
  const isVerifiedCreator = Boolean(
    stream.creator.isVerified || stream.creator.handle.toLowerCase() === 'viroklipz'
  );

  // Sync props updates
  useEffect(() => {
    setStreamTitle(normalizeLiveTitle(stream.liveTitle ?? stream.title));
  }, [stream.id, stream.liveTitle, stream.title]);

  useEffect(() => {
    setLiveLikesCount(stream.likesCount ?? 0);
  }, [stream.id, stream.likesCount]);

  useEffect(() => {
    setBattleState(stream.battleState ?? null);
  }, [stream.id, stream.battleState]);

  // Fetch TURN/STUN ICE configuration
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

  // Battle countdown timer
  useEffect(() => {
    if (!battleState || battleState.status !== 'ACTIVE' || !battleState.endTime) {
      setBattleRemainingSec(0);
      return;
    }
    const updateTick = () => {
      const endMs = Date.parse(battleState.endTime || '');
      const remaining = Number.isFinite(endMs)
        ? Math.max(0, Math.ceil((endMs - Date.now()) / 1000))
        : 0;
      setBattleRemainingSec(remaining);
    };
    updateTick();
    const timer = window.setInterval(updateTick, 500);
    return () => window.clearInterval(timer);
  }, [battleState]);

  // Auto-scroll chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages.length]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (floatingNoticeTimerRef.current) window.clearTimeout(floatingNoticeTimerRef.current);
      if (giftTimerRef.current) window.clearTimeout(giftTimerRef.current);
      if (highValueGiftTimerRef.current) window.clearTimeout(highValueGiftTimerRef.current);
    };
  }, []);

  // Sync mute state to video element
  useEffect(() => {
    const video = remoteVideoRef.current;
    if (!video) return;
    video.muted = muted;
    if (!muted) {
      video.play().catch(() => {});
    }
  }, [muted]);

  // HLS (.m3u8) / URL stream playback (e.g., Mux stream URL)
  useEffect(() => {
    const playbackUrl = stream.playbackUrl?.trim();
    const video = remoteVideoRef.current;
    if (!playbackUrl || !video) return;

    setStreamPlaybackFailed(false);
    let hls: Hls | null = null;
    const isHlsUrl = /\.m3u8(\?|$)/i.test(playbackUrl);

    if (isHlsUrl && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
      });
      hls.loadSource(playbackUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setStreamPlaybackFailed(false);
        setBroadcasterOffline(false);
        video.muted = muted;
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setStreamPlaybackFailed(true);
          hls?.destroy();
          hls = null;
        }
      });
    } else if (isHlsUrl && video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = playbackUrl;
      video.play().catch(() => {});
    } else {
      video.src = playbackUrl;
      video.play().catch(() => {});
    }

    return () => {
      if (hls) {
        hls.destroy();
        hls = null;
      }
    };
  }, [stream.id, stream.playbackUrl]);

  const showFloatingLikeBanner = (senderLabel: string, incrementCount = 1) => {
    const prev = likeStreakRef.current;
    const nextCount =
      prev.sender === senderLabel ? prev.count + incrementCount : incrementCount;
    likeStreakRef.current = { sender: senderLabel, count: nextCount };

    setFloatingNotice({
      kind: 'like',
      senderLabel,
      likeStreak: nextCount,
      text: `envió ${nextCount} me gusta`,
    });

    if (floatingNoticeTimerRef.current) window.clearTimeout(floatingNoticeTimerRef.current);
    floatingNoticeTimerRef.current = window.setTimeout(() => {
      likeStreakRef.current = { sender: '', count: 0 };
      setFloatingNotice(null);
    }, 3600);
  };

  const spawnFloatingEmoji = (emoji: string) => {
    const id = Date.now() + Math.random();
    setFloatingReactions((prev) => [...prev.slice(-10), { id, emoji }]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== id));
    }, 1300);
  };

  // Viewer WebRTC + fallback frame + room events WebSocket receiver
  useEffect(() => {
    setHasRemoteVideo(false);
    setFallbackFrame(null);
    setBroadcasterOffline(false);

    let gotVideo = Boolean(stream.playbackUrl);
    const fallbackTimer = window.setTimeout(() => {
      if (!gotVideo) {
        sendWs({ type: 'rtc:request-fallback', streamId: stream.id });
      }
    }, 3500);

    const closeViewerPc = () => {
      if (viewerPcRef.current) {
        viewerPcRef.current.close();
        viewerPcRef.current = null;
      }
      pendingViewerIceRef.current = [];
    };

    const unsubscribe = subscribeWs(async (msg) => {
      if (msg.streamId && msg.streamId !== stream.id) return;

      // WebRTC & Video Fallback Signals
      if (msg.type === 'rtc:broadcaster-ready') {
        setBroadcasterOffline(false);
        return;
      }

      if (msg.type === 'rtc:broadcaster-left') {
        if (!stream.playbackUrl) {
          gotVideo = false;
          setHasRemoteVideo(false);
          setFallbackFrame(null);
          setBroadcasterOffline(true);
        }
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
            attachRemoteMediaToVideo(remoteVideoRef.current, remoteStream, muted);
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
        return;
      }

      // Live Room Sync Events
      if (msg.type === 'live:settings-updated') {
        const nextTitle = msg.liveTitle !== undefined ? msg.liveTitle : msg.title;
        if (typeof nextTitle === 'string') setStreamTitle(normalizeLiveTitle(nextTitle));
        if (typeof msg.commentsDisabled === 'boolean') setCommentsDisabled(msg.commentsDisabled);
        if (typeof msg.giftsDisabled === 'boolean') setGiftsDisabled(msg.giftsDisabled);
      } else if (msg.type === 'live:interactive' && msg.kind === 'pause') {
        const p = (msg.payload || {}) as Record<string, unknown>;
        setIsLivePaused(Boolean(p.paused));
      } else if (msg.type === 'live:like') {
        if (typeof msg.likesCount === 'number') setLiveLikesCount(msg.likesCount);
        if (typeof msg.creatorLevel === 'number') setCreatorLevel(Math.max(1, msg.creatorLevel));
        const msgAny = msg as WsSignalEvent & {
          senderDisplayName?: string;
          senderHandle?: string;
        };
        const sender =
          msgAny.senderDisplayName ||
          (msgAny.senderHandle ? `@${msgAny.senderHandle}` : 'Alguien');
        showFloatingLikeBanner(sender, 1);
      } else if (msg.type === 'live:reaction') {
        const msgAny = msg as WsSignalEvent & { emoji?: string };
        if (typeof msgAny.emoji === 'string') {
          spawnFloatingEmoji(msgAny.emoji);
        }
      } else if (msg.type === 'live:gift' && msg.gift) {
        const gift = msg.gift;
        setActiveGift(gift);
        if (msg.battleState) setBattleState(msg.battleState);
        if (typeof msg.creatorLevel === 'number') setCreatorLevel(Math.max(1, msg.creatorLevel));
        if (Array.isArray(msg.donors)) setRoomDonors(msg.donors);

        const senderLabel = gift.displayName || `@${gift.handle}`;
        setFloatingNotice({
          kind: 'gift',
          senderLabel,
          likeStreak: gift.count || 1,
          text: `envió ${gift.giftName} ×${gift.count || 1}`,
          giftEmoji: gift.giftEmoji,
          giftImageUrl: gift.giftImageUrl ?? null,
        });
        if (floatingNoticeTimerRef.current) window.clearTimeout(floatingNoticeTimerRef.current);
        floatingNoticeTimerRef.current = window.setTimeout(() => {
          setFloatingNotice(null);
        }, 4200);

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
      } else if (msg.type === 'live:guest-accepted' && msg.guest) {
        if (msg.battleState !== undefined) setBattleState(msg.battleState ?? null);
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

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe();
      closeViewerPc();
    };
  }, [stream.id, stream.playbackUrl, sendWs, subscribeWs, onNotifyToast, onBattleUpdated, onSyncCurrentUser]);

  const handleSendLike = () => {
    setLiveLikesCount((c) => c + 1);
    spawnFloatingEmoji('❤️');
    const selfLabel = currentUser?.displayName || (currentUser ? `@${currentUser.handle}` : 'Tú');
    showFloatingLikeBanner(selfLabel, 1);
    sendWs({ type: 'live:like', streamId: stream.id });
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

  const handleSendReaction = (emoji: string) => {
    setReactionTrayOpen(false);
    spawnFloatingEmoji(emoji);
    sendWs({ type: 'live:reaction', streamId: stream.id, emoji });
    if (emoji === '❤️') {
      handleSendLike();
    }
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

  const formatBattleTimer = (secs: number) => {
    const safe = Math.max(0, Math.floor(secs));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const renderBattleScoreboard = () => {
    if (!isBattle) return null;
    const scoreA = battleState?.scores?.[stream.creatorId]?.totalPoints ?? 0;
    const scoreB =
      (stream.battleOpponentId ? battleState?.scores?.[stream.battleOpponentId]?.totalPoints : 0) ??
      0;
    const total = scoreA + scoreB;
    const pctA = total > 0 ? Math.max(8, Math.min(92, Math.round((scoreA / total) * 100))) : 50;
    const pctB = 100 - pctA;
    const status = battleState?.status ?? 'PREPARING';

    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full rounded-2xl bg-[#121212]/75 backdrop-blur-xl border border-white/15 p-2.5 flex flex-col gap-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.55)]"
      >
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex flex-col items-start min-w-0">
            <span className="text-[10px] font-semibold text-white/75 truncate max-w-[96px]">
              @{stream.creator.handle}
            </span>
            <span className="text-lg font-black leading-none tabular-nums bg-gradient-to-r from-[#E91E63] via-[#FF5A9D] to-[#FF94C2] bg-clip-text text-transparent">
              {scoreA.toLocaleString('es-ES')}
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#121212]/95 border border-white/20 shrink-0">
            <Swords className="w-3 h-3 text-[#00BCD4]" aria-hidden="true" />
            <span className="font-mono text-xs font-extrabold text-white tabular-nums">
              {status === 'ENDED' ? 'FIN' : formatBattleTimer(battleRemainingSec)}
            </span>
          </div>

          <div className="flex flex-col items-end min-w-0">
            <span className="text-[10px] font-semibold text-white/75 truncate max-w-[96px]">
              @{stream.battleOpponentHandle}
            </span>
            <span className="text-lg font-black leading-none tabular-nums bg-gradient-to-r from-[#67E8F9] via-[#00BCD4] to-[#00ACC1] bg-clip-text text-transparent">
              {scoreB.toLocaleString('es-ES')}
            </span>
          </div>
        </div>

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

        {status === 'ENDED' && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFB84D]/20 border border-[#FFB84D]/50 text-[10px] font-extrabold text-[#FFD085] w-fit">
            <Trophy className="w-3 h-3" aria-hidden="true" />
            {scoreA === scoreB
              ? 'Empate PK'
              : `Ganador: @${scoreA > scoreB ? stream.creator.handle : stream.battleOpponentHandle}`}
          </span>
        )}
      </div>
    );
  };

  const showVideoPlaceholder = (!hasRemoteVideo && !fallbackFrame) || streamPlaybackFailed;

  return (
    <div className="video-stage-dark relative w-full flex-1 h-full min-h-0 overflow-hidden bg-[#121212] flex flex-col justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.85rem,env(safe-area-inset-bottom))] sm:px-5">
      {/* STACK LAYER 1: Full-Bleed Remote Stream Video (Mux .m3u8 HLS / WebRTC / JPEG Relay) */}
      <div className="absolute inset-0 bg-[#121212]">
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          muted={muted}
          onLoadedData={() => {
            setStreamPlaybackFailed(false);
            setHasRemoteVideo(true);
          }}
          onCanPlay={() => {
            setStreamPlaybackFailed(false);
            setHasRemoteVideo(true);
          }}
          onError={() => {
            if (stream.playbackUrl && !fallbackFrame) {
              setStreamPlaybackFailed(true);
            }
          }}
          className={`w-full h-full object-cover ${
            hasRemoteVideo && !streamPlaybackFailed ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />
        {(!hasRemoteVideo || streamPlaybackFailed) && fallbackFrame && (
          <img
            src={fallbackFrame}
            alt={`Transmisión en vivo de @${stream.creator.handle}`}
            className="w-full h-full object-cover"
          />
        )}
      </div>

      {/* Subtle Dark Scrims for Legibility */}
      <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/35 to-transparent pointer-events-none" />
      <div className="absolute inset-x-0 bottom-0 h-80 bg-gradient-to-t from-black/95 via-black/55 to-transparent pointer-events-none" />

      {/* Tap-to-Like Interactive Background Layer */}
      <div
        role="button"
        tabIndex={0}
        onClick={handleScreenTap}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') handleSendLike();
        }}
        aria-label="Toca la pantalla para enviar me gusta"
        className="absolute inset-0 z-10 cursor-pointer focus:outline-none"
      >
        {tapBursts.map((b) => (
          <Heart
            key={b.id}
            style={{ left: b.x - 16, top: b.y - 16 }}
            className="absolute w-8 h-8 text-[#E91E63] fill-current pointer-events-none animate-ping"
            aria-hidden="true"
          />
        ))}
      </div>

      {/* STACK LAYER 2: TOP OVERLAY BAR */}
      <div className="relative z-20 flex flex-col gap-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          {/* Top-Left: Host Avatar + Name + Magenta "+ Seguir" Button */}
          <div className="inline-flex items-center gap-2 p-1 pr-1.5 rounded-full bg-[#121212]/65 backdrop-blur-xl border border-white/15 min-w-0 max-w-[66%] shadow-[0_8px_24px_rgba(0,0,0,0.4)]">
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
                  <User className="w-4 h-4 text-white/75" aria-hidden="true" />
                )}
              </div>
              <div className="flex flex-col min-w-0 leading-tight">
                <span className="text-xs sm:text-sm font-bold text-white truncate inline-flex items-center gap-1">
                  <span className="truncate">
                    {stream.creator.displayName || `@${stream.creator.handle}`}
                  </span>
                  {isVerifiedCreator && <VerifiedBadge size="xs" />}
                </span>
                <span className="text-[10px] font-semibold text-white/75 inline-flex items-center gap-1 tabular-nums">
                  <Heart className="w-2.5 h-2.5 text-[#E91E63] fill-current" aria-hidden="true" />
                  {formatCompact(liveLikesCount)}
                </span>
              </div>
            </button>

            {onToggleFollowCreator && (
              <button
                type="button"
                onClick={onToggleFollowCreator}
                className={`h-7 px-3 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition-all ${
                  isFollowingCreator
                    ? 'bg-[#00BCD4]/20 border border-[#00BCD4] text-[#00BCD4]'
                    : 'bg-[#E91E63] text-white shadow-[0_0_12px_rgba(233,30,99,0.5)] hover:opacity-95'
                }`}
              >
                {isFollowingCreator ? (
                  <>
                    <Check className="w-3 h-3" aria-hidden="true" />
                    <span>Siguiendo</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>Seguir</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Top-Right: Viewer Counter + Sound + Close "X" */}
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              aria-label={`${viewerCount} espectadores`}
              className="h-9 px-3 rounded-full bg-[#121212]/65 backdrop-blur-xl border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 tabular-nums shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
            >
              <Eye className="w-3.5 h-3.5 text-[#00BCD4]" aria-hidden="true" />
              <span>{formatCompact(viewerCount)}</span>
            </span>

            {hasRemoteVideo && !streamPlaybackFailed && (
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                className="w-9 h-9 rounded-full bg-[#121212]/65 backdrop-blur-xl border border-white/15 text-white flex items-center justify-center"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-[#E91E63]" />
                ) : (
                  <Volume2 className="w-4 h-4 text-[#00BCD4]" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onExitLive}
              aria-label="Cerrar LIVE"
              className="w-10 h-10 rounded-full bg-[#121212]/65 backdrop-blur-xl border border-white/15 text-white flex items-center justify-center hover:border-[#E91E63] hover:text-[#E91E63] transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Creator Live Title (if present) */}
        {streamTitle ? (
          <p className="w-fit max-w-[90%] px-2.5 py-0.5 rounded-full bg-[#121212]/55 backdrop-blur-md border border-white/10 text-xs font-semibold text-white truncate">
            {streamTitle}
          </p>
        ) : null}

        {/* Battle PK Scoreboard when battle is active */}
        {renderBattleScoreboard()}

        {/* STACK LAYER 3: TOP-CENTER FLOATING NOTICES ("envió 95 me gusta" / gift alert) */}
        {floatingNotice && (
          <div className="flex justify-center pt-1 pointer-events-none">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#E91E63]/95 to-[#FF2E93]/90 backdrop-blur-md border border-white/25 text-xs font-bold text-white shadow-[0_8px_24px_rgba(233,30,99,0.5)] animate-fade-in">
              {floatingNotice.kind === 'gift' ? (
                floatingNotice.giftImageUrl ? (
                  <img
                    src={floatingNotice.giftImageUrl}
                    alt=""
                    className="w-5 h-5 object-contain shrink-0"
                  />
                ) : (
                  <span aria-hidden="true">{floatingNotice.giftEmoji || '🎁'}</span>
                )
              ) : (
                <Heart className="w-3.5 h-3.5 text-white fill-current shrink-0" aria-hidden="true" />
              )}
              <span className="truncate max-w-[260px]">
                <span className="font-extrabold">{floatingNotice.senderLabel}</span>{' '}
                {floatingNotice.text}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Host Paused Curtain */}
      {isLivePaused && (
        <div className="relative z-20 my-auto mx-auto px-5 py-4 rounded-2xl bg-[#121212]/85 backdrop-blur-md border border-amber-400/50 flex flex-col items-center gap-1.5 text-center shadow-2xl">
          <Pause className="w-7 h-7 text-amber-400" aria-hidden="true" />
          <p className="text-sm font-bold text-white">El creador pausó el LIVE brevemente</p>
        </div>
      )}

      {/* Fallback Dark Background & Avatar when stream video is connecting or unavailable */}
      {showVideoPlaceholder && !isBattle && !isLivePaused && (
        <div className="relative z-10 flex flex-col items-center text-center gap-2.5 my-auto px-4 pointer-events-none">
          <div className="w-20 h-20 rounded-full bg-[#181920] border-2 border-[#E91E63] overflow-hidden flex items-center justify-center shadow-[0_0_24px_rgba(233,30,99,0.35)]">
            {stream.creator.avatarUrl ? (
              <img
                src={stream.creator.avatarUrl}
                alt={stream.creator.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-9 h-9 text-white/60" aria-hidden="true" />
            )}
          </div>
          <p className="text-xs sm:text-sm font-medium text-white/85 drop-shadow">
            {streamPlaybackFailed || broadcasterOffline
              ? 'La transmisión se pausó o no está disponible en este momento'
              : 'Conectando transmisión en vivo...'}
          </p>
        </div>
      )}

      {/* Floating Animated Emojis / Reactions (Right edge) */}
      {floatingReactions.length > 0 && (
        <div className="absolute right-5 bottom-44 z-20 flex flex-col items-center gap-1 pointer-events-none">
          {floatingReactions.map((r) => (
            <span key={r.id} className="text-2xl leading-none animate-bounce drop-shadow-lg">
              {r.emoji}
            </span>
          ))}
        </div>
      )}

      {/* STACK LAYER 4: BOTTOM OVERLAY (Chat Left + Vertical Actions Right + Text Bar Bottom) */}
      <div className="relative z-20 flex flex-col gap-2.5 mt-auto">
        {battleState?.status === 'ACTIVE' && battleState.multiplier === 3 && (
          <div className="flex justify-center pointer-events-none">
            <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-gradient-to-r from-[#E91E63] via-[#FF2E93] to-[#E91E63] text-white text-xs font-black tracking-wide shadow-[0_0_24px_rgba(233,30,99,0.75)] border border-white/35 animate-pulse">
              <Flame className="w-3.5 h-3.5 text-[#FFE082]" aria-hidden="true" />
              <span>x3 puntos</span>
            </div>
          </div>
        )}

        {activeGift && (
          <div className="w-fit max-w-[92%] flex items-center gap-2 px-2.5 py-1.5 pr-3 rounded-full bg-[#121212]/80 backdrop-blur-xl border border-[#E91E63]/55 shadow-xl">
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
            <span className="font-mono text-sm italic font-black text-[#00BCD4] ml-1 shrink-0">
              ×{activeGift.count}
            </span>
          </div>
        )}

        {/* Chat (Bottom Left) + Vertical Actions Column (Bottom Right) */}
        <div className="flex items-end justify-between gap-3">
          {/* Bottom-Left Scrollable Chat Messages */}
          <div
            ref={chatScrollRef}
            className="flex-1 min-w-0 max-h-[195px] overflow-y-auto flex flex-col gap-1.5 pr-1"
          >
            {chatMessages.length === 0 ? (
              <div className="w-fit max-w-[92%] px-3 py-1.5 rounded-full bg-[#121212]/65 backdrop-blur-md border border-white/10 text-xs text-white/85">
                Bienvenido al LIVE de @{stream.creator.handle}
              </div>
            ) : (
              chatMessages.map((msg) => {
                const isHostMsg = msg.userId === stream.creatorId;
                const userLevel = Math.max(
                  1,
                  msg.authorLevel ?? (isHostMsg ? creatorLevel : 1)
                );
                const isVip = Boolean(msg.isAuthorVip || roomDonors[0]?.userId === msg.userId);

                if (msg.isSystem) {
                  return (
                    <div
                      key={msg.id}
                      className="w-fit max-w-[92%] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#121212]/65 backdrop-blur-md border border-white/10 text-xs text-white/90"
                    >
                      <span aria-hidden="true">👋</span>
                      <span className="font-medium break-words">{msg.body}</span>
                    </div>
                  );
                }

                return (
                  <div
                    key={msg.id}
                    className="w-fit max-w-full rounded-2xl bg-[#121212]/45 backdrop-blur-sm px-2.5 py-1 text-xs sm:text-[13px] leading-snug drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                  >
                    {/* Blue Diamond + Level Number */}
                    <span
                      aria-label={`Nivel ${userLevel}`}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-[#00BCD4]/20 border border-[#00BCD4]/55 text-[10px] font-black text-[#00BCD4] align-middle mr-1.5 tabular-nums"
                    >
                      <Gem className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                      <span>{userLevel}</span>
                    </span>

                    {isVip && (
                      <Crown
                        className="inline w-3.5 h-3.5 text-[#E91E63] align-middle mr-1"
                        aria-label="Usuario VIP"
                      />
                    )}

                    <span className="font-bold text-white mr-1.5">
                      {msg.displayName || `@${msg.handle}`}
                    </span>
                    <span className="text-white/90 font-normal break-words">{msg.body}</span>
                  </div>
                );
              })
            )}
          </div>

          {/* Bottom-Right Vertical Actions Column: Regalo + Compartir + Emojis/Reacciones */}
          <div className="relative shrink-0 flex flex-col items-center gap-2.5">
            {reactionTrayOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-14 bottom-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#121212]/90 backdrop-blur-xl border border-white/15 shadow-2xl"
              >
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendReaction(emoji)}
                    aria-label={`Enviar reacción ${emoji}`}
                    className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-lg active:scale-90 transition-transform"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* 1. Gift Catalog Button */}
            {!giftsDisabled && currentUser?.id !== stream.creatorId && (
              <button
                type="button"
                onClick={() => {
                  setGiftTargetCreatorId(undefined);
                  setGiftPickerOpen(true);
                }}
                aria-label="Abrir catálogo de regalos"
                className="w-11 h-11 rounded-full bg-gradient-to-br from-[#E91E63] to-[#FF2E93] text-white flex items-center justify-center shadow-[0_0_16px_rgba(233,30,99,0.5)] active:scale-90 transition-transform"
              >
                <Gift className="w-5 h-5" aria-hidden="true" />
              </button>
            )}

            {/* 2. Share Button */}
            <button
              type="button"
              onClick={() => setShareSheetOpen(true)}
              aria-label="Compartir transmisión en vivo"
              className="w-11 h-11 rounded-full bg-[#121212]/70 backdrop-blur-xl border border-white/15 text-white flex items-center justify-center hover:border-[#00BCD4]/60 active:scale-90 transition-all"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
            </button>

            {/* 3. Emojis / Reactions Button */}
            <button
              type="button"
              onClick={() => setReactionTrayOpen((open) => !open)}
              aria-label="Emojis y reacciones"
              className={`w-11 h-11 rounded-full backdrop-blur-xl border flex items-center justify-center active:scale-90 transition-all ${
                reactionTrayOpen
                  ? 'bg-[#00BCD4]/25 border-[#00BCD4] text-[#00BCD4]'
                  : 'bg-[#121212]/70 border-white/15 text-white hover:border-[#E91E63]/60'
              }`}
            >
              <Smile className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Bottom Center Semi-Transparent Chat Input + Send Arrow Button */}
        {commentsDisabled ? (
          <div className="w-full h-11 rounded-full bg-[#121212]/65 backdrop-blur-md border border-white/10 px-4 flex items-center text-xs text-white/60">
            Comentarios desactivados por el anfitrión
          </div>
        ) : (
          <form onSubmit={handleSubmitChat} className="flex items-center gap-2">
            <input
              ref={chatInputRef}
              type="text"
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              placeholder="Escribe algo..."
              aria-label="Escribe algo en el chat en vivo"
              className="flex-1 min-w-0 h-11 rounded-full bg-[#121212]/65 backdrop-blur-md border border-white/15 px-4 text-xs sm:text-sm text-white placeholder:text-white/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00BCD4]"
            />
            <button
              type="submit"
              aria-label="Enviar mensaje"
              className="w-11 h-11 rounded-full bg-[#E91E63] text-white flex items-center justify-center shrink-0 shadow-[0_0_14px_rgba(233,30,99,0.45)] active:scale-95 transition-transform"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        )}
      </div>

      {/* High-Value Gift Celebration Overlay */}
      {highValueGift && (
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
      )}

      {/* Share Sheet */}
      {shareSheetOpen && (
        <LiveShareSheet
          stream={stream}
          currentUser={currentUser ?? null}
          onClose={() => setShareSheetOpen(false)}
          onOpenComments={() => chatInputRef.current?.focus()}
          onNotifyToast={onNotifyToast}
        />
      )}

      {/* Gift Catalog Sheet */}
      {giftPickerOpen && (
        <LiveGiftGridSheet
          stream={stream}
          currentUser={currentUser ?? null}
          hasActiveChest={false}
          defaultTargetCreatorId={giftTargetCreatorId}
          onClose={() => {
            setGiftPickerOpen(false);
            setGiftTargetCreatorId(undefined);
          }}
          onSendGift={handleSendGift}
          onChestAction={() => {}}
          onRequireAuth={onRequireAuth}
          onNotifyToast={onNotifyToast}
          onOpenRecharge={(pkgId) => {
            setGiftPickerOpen(false);
            setCryptoRechargePackId(pkgId || 'pack_welcome');
            setCryptoRechargeOpen(true);
          }}
        />
      )}

      {/* Coin Recharge Sheet (opened from Gift Catalog if needed) */}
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
    </div>
  );
};
