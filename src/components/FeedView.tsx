import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Film,
  Heart,
  Link2,
  MessageCircle,
  Music,
  Play,
  Plus,
  Radio,
  Send,
  Share2,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { computeVideoEngagementScore, resolveVideoDownloadUrl } from '../lib/videoDistribution';
import type { LiveChatMessage, LiveStreamItem, UserPublic, VideoItem } from '../types';
import { CommentsPanel } from './CommentsPanel';
import { LiveBroadcastStage, type WsSignalEvent } from './LiveBroadcastStage';
import { LiveViewerScreen } from './LiveViewerScreen';
import { VerifiedBadge } from './VerifiedBadge';

interface FeedViewProps {
  currentUser: UserPublic | null;
  activeTab: 'para-ti' | 'en-vivo' | 'siguiendo';
  onTabChange: (tab: 'para-ti' | 'en-vivo' | 'siguiendo') => void;
  onOpenStudio: (mode: 'publish' | 'clip' | 'live') => void;
  onRequireAuth: () => void;
  onOpenProfile: (handle: string) => void;
  liveStreams: LiveStreamItem[];
  selectedStreamId: string | null;
  onSelectStream: (streamId: string | null) => void;
  liveChatMessages: LiveChatMessage[];
  liveViewerCount: number;
  onSendLiveChat: (streamId: string, body: string) => void;
  onEndLiveStream: (streamId: string) => void;
  refreshSignal: number;
  initialVideoId?: string | null;
  onNotifyToast: (msg: string) => void;
  activeBroadcastStream: MediaStream | null;
  activeBroadcastFacingMode: 'user' | 'environment';
  sendWs: (payload: unknown) => void;
  subscribeWs: (handler: (msg: WsSignalEvent) => void) => () => void;
  onBroadcastStreamStopped: () => void;
  onParaTiLiveStreamChange?: (streamId: string | null) => void;
  onSyncCurrentUser?: (updater: (prev: UserPublic) => UserPublic) => void;
  onBattleUpdated?: (stream: LiveStreamItem) => void;
}

export const FeedView: React.FC<FeedViewProps> = ({
  currentUser,
  activeTab,
  onTabChange,
  onOpenStudio,
  onRequireAuth,
  onOpenProfile,
  liveStreams,
  selectedStreamId,
  onSelectStream,
  liveChatMessages,
  liveViewerCount,
  onSendLiveChat,
  onEndLiveStream,
  refreshSignal,
  initialVideoId,
  onNotifyToast,
  activeBroadcastStream,
  activeBroadcastFacingMode,
  sendWs,
  subscribeWs,
  onBroadcastStreamStopped,
  onParaTiLiveStreamChange,
  onSyncCurrentUser,
  onBattleUpdated,
}) => {
  type FeedStageItem =
    | { kind: 'live'; id: string; stream: LiveStreamItem }
    | { kind: 'video'; id: string; video: VideoItem };

  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [mobileCommentsOpen, setMobileCommentsOpen] = useState(false);
  const [liveChatDraft, setLiveChatDraft] = useState('');
  const [enteredStreamIds, setEnteredStreamIds] = useState<Set<string>>(() => new Set());
  const [liveFollowingMap, setLiveFollowingMap] = useState<Record<string, boolean>>({});
  const [shareMenuVideo, setShareMenuVideo] = useState<VideoItem | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const touchStartY = useRef<number | null>(null);
  const prevVideoTimeRef = useRef<number>(0);
  const recordedViewIdsRef = useRef<Set<string>>(new Set());

  const feedItems: FeedStageItem[] =
    activeTab === 'para-ti'
      ? [
          ...liveStreams.map((stream) => ({
            kind: 'live' as const,
            id: `live-${stream.id}`,
            stream,
          })),
          ...videos.map((video) => ({
            kind: 'video' as const,
            id: `video-${video.id}`,
            video,
          })),
        ]
      : videos.map((video) => ({
          kind: 'video' as const,
          id: `video-${video.id}`,
          video,
        }));

  useEffect(() => {
    if (activeTab === 'en-vivo') return;
    let active = true;
    setLoading(true);
    api
      .getFeed(activeTab)
      .then((res) => {
        if (!active) return;
        setVideos(res.videos);
        if (initialVideoId) {
          const offset = activeTab === 'para-ti' ? liveStreams.length : 0;
          const foundIdx = res.videos.findIndex((v) => v.id === initialVideoId);
          setCurrentIndex(foundIdx >= 0 ? offset + foundIdx : 0);
        } else {
          setCurrentIndex(0);
        }
      })
      .catch(() => {
        if (active) setVideos([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, refreshSignal, initialVideoId, currentUser?.id]);

  const safeIndex = Math.min(currentIndex, Math.max(0, feedItems.length - 1));
  const currentItem = feedItems[safeIndex] || null;
  const currentVideo = currentItem?.kind === 'video' ? currentItem.video : null;
  const currentParaTiLive = currentItem?.kind === 'live' ? currentItem.stream : null;

  useEffect(() => {
    if (activeTab === 'para-ti' && currentParaTiLive) {
      onParaTiLiveStreamChange?.(currentParaTiLive.id);
    } else {
      onParaTiLiveStreamChange?.(null);
    }
  }, [activeTab, currentParaTiLive?.id, onParaTiLiveStreamChange]);

  useEffect(() => {
    setPaused(false);
    prevVideoTimeRef.current = 0;
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {
        // Autoplay might require mute on some mobile browsers
      });
    }
  }, [currentVideo?.id]);

  useEffect(() => {
    const vid = currentVideo?.id;
    if (!vid || activeTab === 'en-vivo' || paused) return;
    const isRewatch = recordedViewIdsRef.current.has(vid);

    const timer = window.setTimeout(() => {
      recordedViewIdsRef.current.add(vid);
      api
        .recordVideoView(vid, isRewatch)
        .then((res) => {
          setVideos((prev) =>
            prev.map((v) =>
              v.id === vid
                ? {
                    ...v,
                    viewsCount: res.viewsCount,
                    replaysCount: res.replaysCount,
                    sharesCount: res.sharesCount,
                    engagementScore: res.engagementScore,
                    distributionStage: res.distributionStage,
                  }
                : v
            )
          );
        })
        .catch(() => {});
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [currentVideo?.id, activeTab, paused]);

  const handleVideoTimeUpdate = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    const prev = prevVideoTimeRef.current;
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;

    if (
      currentVideo &&
      dur > 0 &&
      prev >= Math.max(dur * 0.75, dur - 1.2) &&
      el.currentTime < 0.6
    ) {
      const vid = currentVideo.id;
      api
        .recordVideoView(vid, true)
        .then((res) => {
          setVideos((list) =>
            list.map((v) =>
              v.id === vid
                ? {
                    ...v,
                    viewsCount: res.viewsCount,
                    replaysCount: res.replaysCount,
                    sharesCount: res.sharesCount,
                    engagementScore: res.engagementScore,
                    distributionStage: res.distributionStage,
                  }
                : v
            )
          );
        })
        .catch(() => {});
    }

    prevVideoTimeRef.current = el.currentTime;
  };

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setPaused(false);
    } else {
      el.pause();
      setPaused(true);
    }
  };

  const handleNext = () => {
    if (safeIndex < feedItems.length - 1) {
      setCurrentIndex(safeIndex + 1);
    }
  };

  const handlePrev = () => {
    if (safeIndex > 0) {
      setCurrentIndex(safeIndex - 1);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return;
    const diff = touchStartY.current - e.changedTouches[0].clientY;
    if (diff > 50) handleNext();
    if (diff < -50) handlePrev();
    touchStartY.current = null;
  };

  const handleToggleLike = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!currentVideo) return;
    try {
      const res = await api.toggleLike(currentVideo.id);
      setVideos((prev) =>
        prev.map((v) =>
          v.id === currentVideo.id
            ? {
                ...v,
                isLiked: res.isLiked,
                likesCount: res.likesCount,
                engagementScore:
                  typeof res.engagementScore === 'number'
                    ? res.engagementScore
                    : computeVideoEngagementScore({
                        likes: res.likesCount,
                        saves: v.savesCount ?? 0,
                        shares: (v.sharesCount ?? 0) + (v.downloadsCount ?? 0),
                        replays: v.replaysCount ?? 0,
                      }),
                distributionStage: res.distributionStage ?? v.distributionStage,
              }
            : v
        )
      );
      if (
        typeof res.creatorLikesReceivedCount === 'number' &&
        currentVideo.creatorId === currentUser.id
      ) {
        const nextLikes = res.creatorLikesReceivedCount;
        onSyncCurrentUser?.((u) => ({ ...u, likesReceivedCount: nextLikes }));
      }
    } catch {
      onNotifyToast('No se pudo actualizar Me gusta.');
    }
  };

  const handleToggleSave = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!currentVideo) return;
    const vid = currentVideo.id;
    const prevSaved = Boolean(currentVideo.isSaved);
    const prevSavesCount = currentVideo.savesCount ?? 0;
    const optimisticSaved = !prevSaved;
    const optimisticSavesCount = Math.max(0, prevSavesCount + (optimisticSaved ? 1 : -1));

    // Cambio visual inmediato en el marcador (Magenta relleno cuando está guardado)
    setVideos((prev) =>
      prev.map((v) =>
        v.id === vid
          ? {
              ...v,
              isSaved: optimisticSaved,
              savesCount: optimisticSavesCount,
              engagementScore: computeVideoEngagementScore({
                likes: v.likesCount,
                saves: optimisticSavesCount,
                shares: (v.sharesCount ?? 0) + (v.downloadsCount ?? 0),
                replays: v.replaysCount ?? 0,
              }),
            }
          : v
      )
    );

    try {
      const res = await api.toggleSave(vid);
      setVideos((prev) =>
        prev.map((v) =>
          v.id === vid
            ? {
                ...v,
                isSaved: res.isSaved,
                savesCount: res.savesCount,
                engagementScore:
                  typeof res.engagementScore === 'number'
                    ? res.engagementScore
                    : computeVideoEngagementScore({
                        likes: v.likesCount,
                        saves: res.savesCount,
                        shares: (v.sharesCount ?? 0) + (v.downloadsCount ?? 0),
                        replays: v.replaysCount ?? 0,
                      }),
                distributionStage: res.distributionStage ?? v.distributionStage,
              }
            : v
        )
      );
      onNotifyToast(res.isSaved ? 'Video guardado en tus favoritos.' : 'Video quitado de guardados.');
    } catch {
      // Revertir si falla la red
      setVideos((prev) =>
        prev.map((v) =>
          v.id === vid
            ? {
                ...v,
                isSaved: prevSaved,
                savesCount: prevSavesCount,
              }
            : v
        )
      );
      onNotifyToast('No se pudo guardar el video.');
    }
  };

  const handleToggleFollow = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!currentVideo || currentVideo.creatorId === currentUser.id) return;
    const targetCreatorId = currentVideo.creatorId;
    const wasFollowing = Boolean(currentVideo.isFollowing);
    try {
      const res = await api.toggleFollow(targetCreatorId);
      setVideos((prev) =>
        prev.map((v) =>
          v.creatorId === targetCreatorId ? { ...v, isFollowing: res.isFollowing } : v
        )
      );
      if (res.isFollowing !== wasFollowing) {
        onSyncCurrentUser?.((u) => ({
          ...u,
          followingCount: Math.max(0, (u.followingCount ?? 0) + (res.isFollowing ? 1 : -1)),
        }));
      }
      onNotifyToast(
        res.isFollowing
          ? `Ahora sigues a @${currentVideo.creator.handle}`
          : `Dejaste de seguir a @${currentVideo.creator.handle}`
      );
    } catch {
      onNotifyToast('No se pudo actualizar el seguimiento.');
    }
  };

  const handleShareLink = async (video: VideoItem) => {
    const shareUrl = `${window.location.origin}/?video=${encodeURIComponent(video.id)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `ViroKlipz · @${video.creator.handle}`,
          text: video.caption || 'Mira este clip en ViroKlipz',
          url: shareUrl,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        onNotifyToast('Enlace del clip copiado para compartir.');
      } else {
        onNotifyToast('Clip listo para compartir.');
      }
    } catch {
      // User may cancel native share sheet; still try clipboard fallback if no native share
      if (!navigator.share && navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(shareUrl).catch(() => {});
      }
    }

    try {
      const res = await api.shareVideo(video.id);
      setVideos((prev) =>
        prev.map((v) =>
          v.id === video.id
            ? {
                ...v,
                sharesCount: res.sharesCount,
                engagementScore: res.engagementScore,
                distributionStage: res.distributionStage,
              }
            : v
        )
      );
    } catch {
      // ignore network error on share counter
    }
    setShareMenuVideo(null);
  };

  const handleDownload = async (video: VideoItem) => {
    const target = resolveVideoDownloadUrl(video);
    const triggerAnchorDownload = (href: string, filename: string) => {
      const link = document.createElement('a');
      link.href = href;
      link.download = filename;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    };

    if (target.isMuxStatic) {
      // URL directa de Static Renditions en Mux: https://stream.mux.com/{PLAYBACK_ID}/high.mp4
      triggerAnchorDownload(target.url, target.filename);
      fetch(`/api/videos/${encodeURIComponent(video.id)}/download?recordOnly=1`, {
        credentials: 'include',
      }).catch(() => {});
    } else {
      try {
        const response = await fetch(target.url, { credentials: 'include' });
        if (!response.ok) throw new Error('download failed');
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        triggerAnchorDownload(blobUrl, target.filename);
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      } catch {
        triggerAnchorDownload(target.url, target.filename);
      }
    }

    setVideos((prev) =>
      prev.map((v) =>
        v.id === video.id
          ? {
              ...v,
              downloadsCount: (v.downloadsCount ?? 0) + 1,
              engagementScore: computeVideoEngagementScore({
                likes: v.likesCount,
                saves: v.savesCount ?? 0,
                shares: (v.sharesCount ?? 0) + (v.downloadsCount ?? 0) + 1,
                replays: v.replaysCount ?? 0,
              }),
            }
          : v
      )
    );
    setShareMenuVideo(null);
    onNotifyToast('Descargando video en tu dispositivo...');
  };

  const handleCommentAdded = (videoId: string, newCount: number) => {
    setVideos((prev) =>
      prev.map((v) => (v.id === videoId ? { ...v, commentsCount: newCount } : v))
    );
  };

  const activeStream =
    liveStreams.find((s) => s.id === selectedStreamId) || liveStreams[0] || null;

  const activeStreamIsHost = Boolean(
    activeStream && currentUser?.id && currentUser.id === activeStream.creatorId
  );

  const paraTiIsHost = Boolean(
    currentParaTiLive && currentUser?.id && currentUser.id === currentParaTiLive.creatorId
  );

  const hasEnteredActiveStream = Boolean(
    activeStream && (activeStreamIsHost || enteredStreamIds.has(activeStream.id))
  );

  useEffect(() => {
    if (!currentUser || !activeStream || currentUser.id === activeStream.creatorId) return;
    let active = true;
    api
      .getProfile(activeStream.creator.handle)
      .then((res) => {
        if (active) {
          setLiveFollowingMap((prev) => ({
            ...prev,
            [activeStream.creatorId]: res.isFollowing,
          }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser?.id, activeStream?.creatorId, activeStream?.creator.handle]);

  const handleToggleFollowLiveCreator = async (creatorId: string, handle: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await api.toggleFollow(creatorId);
      setLiveFollowingMap((prev) => ({ ...prev, [creatorId]: res.isFollowing }));
      onSyncCurrentUser?.((u) => ({ ...u, followingCount: res.followingCount }));
      onNotifyToast(res.isFollowing ? `Ahora sigues a @${handle}` : `Dejaste de seguir a @${handle}`);
    } catch {
      onNotifyToast('No se pudo actualizar el seguimiento.');
    }
  };

  const handleSubmitLiveChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const targetStream = activeTab === 'para-ti' ? currentParaTiLive : activeStream;
    if (!targetStream || !liveChatDraft.trim()) return;
    onSendLiveChat(targetStream.id, liveChatDraft.trim());
    setLiveChatDraft('');
  };

  const renderTopNavBar = (rightAction?: React.ReactNode) => (
    <div
      role="tablist"
      aria-label="Canales de video"
      className="w-full flex items-center justify-between gap-2"
    >
      <button
        role="tab"
        aria-selected={activeTab === 'en-vivo'}
        type="button"
        onClick={() => onTabChange('en-vivo')}
        className={`h-9 px-3 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 backdrop-blur-sm transition-colors ${
          activeTab === 'en-vivo'
            ? 'bg-[#AB1C69] border-[#FF2E93] text-[#FFEFF2]'
            : 'bg-[#070916]/65 border-white/15 text-[#FFEFF2] hover:bg-[#15182C]/80'
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full ${
            liveStreams.length > 0 || activeTab === 'en-vivo' ? 'bg-[#00F0B5]' : 'bg-[#00F0B5]/80'
          }`}
          aria-hidden="true"
        />
        <span>En vivo</span>
      </button>

      <div className="inline-flex items-center p-0.5 rounded-full bg-[#070916]/65 border border-white/15 backdrop-blur-sm shrink-0">
        <button
          role="tab"
          aria-selected={activeTab === 'para-ti'}
          type="button"
          onClick={() => onTabChange('para-ti')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'para-ti'
              ? 'bg-[#AB1C69] text-[#FFEFF2]'
              : 'text-[#E2E4FC]/85 hover:text-[#FFEFF2]'
          }`}
        >
          Para ti
        </button>

        <button
          role="tab"
          aria-selected={activeTab === 'siguiendo'}
          type="button"
          onClick={() => onTabChange('siguiendo')}
          className={`h-8 px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'siguiendo'
              ? 'bg-[#AB1C69] text-[#FFEFF2]'
              : 'text-[#E2E4FC]/85 hover:text-[#FFEFF2]'
          }`}
        >
          Siguiendo
        </button>
      </div>

      <div className="w-9 h-9 flex items-center justify-end shrink-0">{rightAction}</div>
    </div>
  );

  const inScreenTabs = renderTopNavBar();

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 w-full bg-[#070916]">
      {/* Main Stage */}
      {activeTab === 'en-vivo' ? (
        <main className="flex-1 min-h-0 w-full h-full flex flex-col bg-[#070916]">
          {liveStreams.length === 0 ? (
            <div className="video-stage-dark flex-1 min-h-0 w-full h-full flex flex-col justify-between bg-[#070916] p-4 sm:p-6 lg:p-8">
              <div className="flex flex-col gap-3">
                {inScreenTabs}
                <div className="flex items-center justify-between">
                  <div className="inline-flex items-center gap-3 px-3 py-1.5 rounded-full bg-[#1A1E34] border border-[#44475A]/60 text-xs font-semibold text-[#A8AAC0]">
                    <span>EN VIVO</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      0
                    </span>
                  </div>
                </div>
              </div>

              <section className="flex-1 flex flex-col items-center justify-center text-center gap-4 px-2 sm:px-4 py-8 sm:py-12">
                <div className="w-16 h-16 rounded-full bg-[#1A1E34] border border-[#44475A]/60 flex items-center justify-center text-[#00F0B5]">
                  <Radio className="w-8 h-8" aria-hidden="true" />
                </div>
                <div className="flex flex-col gap-1.5">
                  <h1 className="font-[Instrument_Sans] text-[22px] md:text-[26px] leading-[30px] font-bold text-[#FFEFF2]">
                    Sin transmisiones activas
                  </h1>
                  <p className="text-sm md:text-base text-[#A8AAC0] max-w-md">
                    Nadie está transmitiendo en este momento. Inicia tu propio directo desde aquí o usando el botón +.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenStudio('live')}
                  className="min-h-[48px] inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-xs sm:text-sm font-semibold whitespace-nowrap hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors active:scale-[0.98]"
                >
                  <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Iniciar transmisión en vivo</span>
                </button>
              </section>

              <div className="px-4 py-3 bg-[#0F1224] border-t border-[#44475A]/40 text-center text-sm text-[#A8AAC0]">
                El chat en vivo aparecerá aquí cuando haya una transmisión.
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col h-full">
              {/* Stream Switcher if > 1 */}
              {liveStreams.length > 1 && (
                <div className="shrink-0 px-4 sm:px-6 py-2.5 border-b border-[#44475A]/40 bg-[#0A0D1D] flex items-center gap-2 overflow-x-auto">
                  {liveStreams.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onSelectStream(s.id)}
                      className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        activeStream?.id === s.id
                          ? 'bg-[#AB1C69] text-[#FFEFF2]'
                          : 'bg-[#15182C] text-[#A8AAC0] hover:text-[#FFEFF2]'
                      }`}
                    >
                      @{s.creator.handle}
                      {s.title ? ` · ${s.title}` : ''}
                    </button>
                  ))}
                </div>
              )}

              {!hasEnteredActiveStream && activeStream ? (
                /* Screen 1: Full-Screen Live Preview ("Pulsa para ver el LIVE") */
                <div className="flex-1 min-h-0 flex flex-col w-full h-full">
                  <LiveBroadcastStage
                    key={`live-preview-${activeStream.id}`}
                    stream={activeStream}
                    currentUser={currentUser}
                    isBroadcaster={false}
                    viewerCount={liveViewerCount}
                    initialMediaStream={null}
                    initialFacingMode={activeBroadcastFacingMode}
                    sendWs={sendWs}
                    subscribeWs={subscribeWs}
                    onEndLiveStream={onEndLiveStream}
                    topTabs={inScreenTabs}
                    previewMode
                    onEnterLive={() =>
                      setEnteredStreamIds((prev) => new Set(prev).add(activeStream.id))
                    }
                    onNotifyToast={onNotifyToast}
                  />
                </div>
              ) : activeStream && activeStreamIsHost ? (
                /* Screen 2A: Host Live Room (LiveHostScreen - camera & host tools only for owner) */
                <div className="flex-1 min-h-0 flex flex-col w-full h-full">
                  <LiveBroadcastStage
                    key={`live-room-${activeStream.id}-host`}
                    stream={activeStream}
                    currentUser={currentUser}
                    isBroadcaster={true}
                    viewerCount={liveViewerCount}
                    initialMediaStream={activeBroadcastStream}
                    initialFacingMode={activeBroadcastFacingMode}
                    sendWs={sendWs}
                    subscribeWs={subscribeWs}
                    onEndLiveStream={onEndLiveStream}
                    onStreamStopped={onBroadcastStreamStopped}
                    previewMode={false}
                    chatMessages={liveChatMessages}
                    onSendLiveChat={onSendLiveChat}
                    isFollowingCreator={Boolean(liveFollowingMap[activeStream.creatorId])}
                    onToggleFollowCreator={() =>
                      handleToggleFollowLiveCreator(
                        activeStream.creatorId,
                        activeStream.creator.handle
                      )
                    }
                    onOpenProfile={onOpenProfile}
                    onRequireAuth={onRequireAuth}
                    onNotifyToast={onNotifyToast}
                    onSyncCurrentUser={onSyncCurrentUser}
                    onBattleUpdated={onBattleUpdated}
                    onExitLive={() => {
                      setEnteredStreamIds((prev) => {
                        const next = new Set(prev);
                        next.delete(activeStream.id);
                        return next;
                      });
                      onTabChange('para-ti');
                    }}
                  />
                </div>
              ) : (
                /* Screen 2B: Dedicated Viewer Live Room (LiveViewerScreen - zero camera access) */
                activeStream && (
                  <div className="flex-1 min-h-0 flex flex-col w-full h-full">
                    <LiveViewerScreen
                      key={`live-room-${activeStream.id}-viewer`}
                      stream={activeStream}
                      currentUser={currentUser}
                      viewerCount={liveViewerCount}
                      sendWs={sendWs}
                      subscribeWs={subscribeWs}
                      chatMessages={liveChatMessages}
                      onSendLiveChat={onSendLiveChat}
                      isFollowingCreator={Boolean(liveFollowingMap[activeStream.creatorId])}
                      onToggleFollowCreator={() =>
                        handleToggleFollowLiveCreator(
                          activeStream.creatorId,
                          activeStream.creator.handle
                        )
                      }
                      onOpenProfile={onOpenProfile}
                      onRequireAuth={onRequireAuth}
                      onNotifyToast={onNotifyToast}
                      onSyncCurrentUser={onSyncCurrentUser}
                      onBattleUpdated={onBattleUpdated}
                      onExitLive={() => {
                        setEnteredStreamIds((prev) => {
                          const next = new Set(prev);
                          next.delete(activeStream.id);
                          return next;
                        });
                        onTabChange('para-ti');
                      }}
                      onRedirectToHost={() => {
                        onSelectStream(activeStream.id);
                        onTabChange('en-vivo');
                      }}
                    />
                  </div>
                )
              )}
            </div>
          )}
        </main>
      ) : (
        /* Para ti / Siguiendo Feed */
        <main className="flex-1 min-h-0 w-full h-full flex flex-col md:grid md:grid-cols-12 bg-[#070916]">
          {/* Mobile Full-Screen Non-Floating Comments View */}
          {mobileCommentsOpen && currentVideo && (
            <div className="md:hidden flex-1 flex flex-col h-full min-h-0">
              <CommentsPanel
                videoId={currentVideo.id}
                commentsCount={currentVideo.commentsCount}
                currentUser={currentUser}
                isSheet
                onClose={() => setMobileCommentsOpen(false)}
                onCommentAdded={handleCommentAdded}
                onRequireAuth={onRequireAuth}
              />
            </div>
          )}

          {/* Video & Live Stage */}
          <section
            className={`${
              mobileCommentsOpen && currentVideo ? 'hidden md:flex' : 'flex'
            } flex-1 min-h-0 md:col-span-7 xl:col-span-8 flex-col h-full`}
          >
            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="video-stage-dark relative w-full flex-1 h-full min-h-0 overflow-hidden bg-[#070916] flex flex-col justify-between px-3.5 pt-3 pb-4 sm:px-5 sm:pt-4 sm:pb-5"
            >
              {loading && feedItems.length === 0 ? (
                <>
                  <div className="relative z-20 shrink-0">{inScreenTabs}</div>
                  <div className="flex-1 flex items-center justify-center text-sm text-[#A8AAC0]">
                    Cargando videos...
                  </div>
                </>
              ) : currentParaTiLive ? (
                /* Active Live Broadcast Preview inside Para ti ("Pulsa para ver el LIVE") */
                <div className="absolute inset-0 flex flex-col">
                  <LiveBroadcastStage
                    key={`parati-preview-${currentParaTiLive.id}-${paraTiIsHost ? 'host' : 'viewer'}`}
                    stream={currentParaTiLive}
                    currentUser={currentUser}
                    isBroadcaster={paraTiIsHost}
                    viewerCount={liveViewerCount}
                    initialMediaStream={paraTiIsHost ? activeBroadcastStream : null}
                    initialFacingMode={activeBroadcastFacingMode}
                    sendWs={sendWs}
                    subscribeWs={subscribeWs}
                    onEndLiveStream={onEndLiveStream}
                    topTabs={inScreenTabs}
                    previewMode
                    onEnterLive={() => {
                      if (!paraTiIsHost) {
                        setEnteredStreamIds((prev) => new Set(prev).add(currentParaTiLive.id));
                      }
                      onSelectStream(currentParaTiLive.id);
                      onTabChange('en-vivo');
                    }}
                    onNotifyToast={onNotifyToast}
                  />

                  {feedItems.length > 1 && (
                    <div className="absolute right-3.5 sm:right-5 top-14 sm:top-16 z-30 flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handlePrev}
                        disabled={safeIndex === 0}
                        aria-label="Anterior"
                        className="w-8 h-8 rounded-full bg-[#070916]/65 border border-white/15 text-[#FFEFF2] flex items-center justify-center disabled:opacity-35"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        disabled={safeIndex >= feedItems.length - 1}
                        aria-label="Siguiente"
                        className="w-8 h-8 rounded-full bg-[#070916]/65 border border-white/15 text-[#FFEFF2] flex items-center justify-center disabled:opacity-35"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ) : !currentVideo ? (
                /* Exact Zero State with in-screen tabs */
                <>
                  <div className="relative z-20 shrink-0">{inScreenTabs}</div>

                  <section className="absolute inset-x-0 top-14 bottom-28 flex flex-col items-center justify-center text-center gap-3 px-6 pr-16 sm:pr-6 pointer-events-none">
                    <div className="w-14 h-14 rounded-full bg-[#1A1E34] border border-[#44475A]/60 flex items-center justify-center text-[#00F0B5]">
                      <Film className="w-7 h-7" aria-hidden="true" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <h1 className="font-[Instrument_Sans] text-[20px] sm:text-[22px] leading-[26px] font-bold text-[#FFEFF2]">
                        {activeTab === 'siguiendo'
                          ? 'Sin clips de cuentas seguidas'
                          : 'Aún no hay videos'}
                      </h1>
                      <p className="text-xs sm:text-sm text-[#A8AAC0] max-w-xs">
                        {activeTab === 'siguiendo'
                          ? 'Sigue a creadores en Para ti para ver sus nuevos clips aquí.'
                          : 'El feed está limpio. Usa el botón + para grabar un clip o transmitir en vivo.'}
                      </p>
                    </div>
                  </section>

                  <div className="relative z-10 flex items-end justify-between gap-3 mt-auto">
                    <section className="flex-1 flex flex-col gap-1 pb-0.5 min-w-0 pr-1">
                      <span className="font-[Plus_Jakarta_Sans] text-[15px] sm:text-base font-bold text-[#FFEFF2]/90 leading-snug truncate">
                        @creador
                      </span>
                      <p className="text-[13px] sm:text-sm text-[#E2E4FC]/80 leading-[1.35] line-clamp-2">
                        Sin descripción disponible todavía.
                      </p>
                      <div className="inline-flex items-center gap-1.5 text-xs text-[#00F0B5]/90 font-medium truncate mt-0.5">
                        <Music className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">Sonido original</span>
                      </div>
                    </section>

                    <aside className="flex flex-col items-center gap-1.5 sm:gap-2 shrink-0" aria-label="Acciones del video">
                      <div className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-[#44475A] bg-[#1A1E34] mb-1">
                        <User className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
                        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-[#AB1C69] text-[#FFEFF2] flex items-center justify-center">
                          <Plus className="w-2.5 h-2.5" aria-hidden="true" />
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#15182C]/80 border border-white/15 flex items-center justify-center text-[#A8AAC0]">
                          <Heart className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#A8AAC0] tabular-nums leading-none">
                          0
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#15182C]/80 border border-white/15 flex items-center justify-center text-[#A8AAC0]">
                          <MessageCircle className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#A8AAC0] tabular-nums leading-none">
                          0
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#15182C]/80 border border-white/15 flex items-center justify-center text-[#A8AAC0]">
                          <Bookmark className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#A8AAC0] tabular-nums leading-none">
                          0
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#15182C]/80 border border-white/15 flex items-center justify-center text-[#A8AAC0]">
                          <Share2 className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#A8AAC0] tabular-nums leading-none">
                          0
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#15182C]/80 border border-white/15 flex items-center justify-center text-[#A8AAC0]">
                          <Download className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#A8AAC0] tabular-nums leading-none">
                          0
                        </span>
                      </div>

                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#070916]/70 border border-white/15 flex items-center justify-center text-[#00F0B5] mt-0.5">
                        <Music className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    </aside>
                  </div>
                </>
              ) : (
                /* Playable Video Stage */
                <>
                  <video
                    ref={videoRef}
                    src={currentVideo.videoUrl}
                    loop
                    playsInline
                    muted={muted}
                    onClick={handleTogglePlay}
                    onTimeUpdate={handleVideoTimeUpdate}
                    className="absolute inset-0 w-full h-full object-cover md:object-contain bg-[#070916] cursor-pointer"
                  />
                  <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#070916]/75 to-transparent pointer-events-none" />
                  <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-[#070916]/95 via-[#070916]/65 to-transparent pointer-events-none" />

                  {/* Top Row: En vivo (Left) | Para ti · Siguiendo (Center) | Sound (Right) */}
                  <div className="relative z-20 shrink-0">
                    {renderTopNavBar(
                      <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                        className="w-9 h-9 rounded-full bg-[#070916]/65 border border-white/15 backdrop-blur-sm text-[#FFEFF2] flex items-center justify-center hover:bg-[#15182C]/80"
                      >
                        {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      </button>
                    )}
                  </div>

                  {feedItems.length > 1 && (
                    <div className="absolute right-3.5 sm:right-5 top-14 sm:top-16 z-20 flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handlePrev}
                        disabled={safeIndex === 0}
                        aria-label="Video anterior"
                        className="w-8 h-8 rounded-full bg-[#070916]/60 border border-white/15 text-[#FFEFF2] flex items-center justify-center disabled:opacity-35"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        disabled={safeIndex >= feedItems.length - 1}
                        aria-label="Siguiente video"
                        className="w-8 h-8 rounded-full bg-[#070916]/60 border border-white/15 text-[#FFEFF2] flex items-center justify-center disabled:opacity-35"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Center Pause Indicator */}
                  {paused && (
                    <button
                      type="button"
                      onClick={handleTogglePlay}
                      aria-label="Reproducir video"
                      className="relative z-10 m-auto w-14 h-14 rounded-full bg-[#070916]/75 border border-[#44475A] text-[#FFEFF2] flex items-center justify-center"
                    >
                      <Play className="w-6 h-6 fill-current ml-0.5" />
                    </button>
                  )}

                  {/* Bottom Stage Row: Creator Name & Caption (Left) + Compact Action Rail (Right) */}
                  <div className="relative z-10 flex items-end justify-between gap-3 mt-auto">
                    <section className="flex-1 flex flex-col gap-1 pb-0.5 min-w-0 pr-1">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(currentVideo.creator.handle)}
                        className="text-left font-[Plus_Jakarta_Sans] text-[15px] sm:text-base font-bold text-[#FFEFF2] hover:underline flex items-center gap-1.5 min-w-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
                      >
                        <span className="truncate">
                          {currentVideo.creator.displayName || `@${currentVideo.creator.handle}`}
                        </span>
                        {(currentVideo.creator.isVerified ||
                          currentVideo.creator.handle.toLowerCase() === 'viroklipz') && (
                          <VerifiedBadge size="sm" />
                        )}
                        {currentVideo.creator.displayName &&
                          currentVideo.creator.displayName.toLowerCase() !==
                            currentVideo.creator.handle.toLowerCase() && (
                            <span className="text-xs font-medium text-[#E2E4FC]/85 truncate shrink-0">
                              @{currentVideo.creator.handle}
                            </span>
                          )}
                      </button>
                      <p className="text-[13px] sm:text-sm text-[#FFEFF2]/95 line-clamp-3 leading-[1.35] break-words drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                        {currentVideo.caption || 'Sin descripción disponible.'}
                      </p>
                      <div className="inline-flex items-center gap-1.5 text-xs text-[#00F0B5] font-medium truncate mt-0.5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                        <Music className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{currentVideo.audioTitle || 'Sonido original'}</span>
                      </div>
                    </section>

                    <aside className="flex flex-col items-center gap-1.5 sm:gap-2 shrink-0" aria-label="Acciones del video">
                      <button
                        type="button"
                        onClick={handleToggleFollow}
                        aria-label={`Seguir a @${currentVideo.creator.handle}`}
                        className="relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full border-[1.5px] border-white/80 bg-[#1A1E34] overflow-visible mb-1"
                      >
                        <span className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                          {currentVideo.creator.avatarUrl ? (
                            <img
                              src={currentVideo.creator.avatarUrl}
                              alt={currentVideo.creator.displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-4 h-4 text-[#E2E4FC]" aria-hidden="true" />
                          )}
                        </span>
                        {currentUser?.id !== currentVideo.creatorId && (
                          <span
                            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-4 h-4 rounded-full flex items-center justify-center ${
                              currentVideo.isFollowing
                                ? 'bg-[#00F0B5] text-[#005A41]'
                                : 'bg-[#FF2E93] text-[#FFEFF2]'
                            }`}
                          >
                            {currentVideo.isFollowing ? (
                              <Check className="w-2.5 h-2.5" aria-hidden="true" />
                            ) : (
                              <Plus className="w-2.5 h-2.5" aria-hidden="true" />
                            )}
                          </span>
                        )}
                      </button>

                      <div className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={handleToggleLike}
                          aria-label="Me gusta"
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border backdrop-blur-sm flex items-center justify-center transition-transform active:scale-90 ${
                            currentVideo.isLiked
                              ? 'bg-[#AB1C69] border-[#FF2E93] text-[#FFEFF2]'
                              : 'bg-[#070916]/60 border-white/15 text-[#FFEFF2]'
                          }`}
                        >
                          <Heart
                            className={`w-4 h-4 ${currentVideo.isLiked ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                        <span className="font-mono text-[11px] font-semibold text-[#FFEFF2] tabular-nums leading-none">
                          {currentVideo.likesCount}
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setMobileCommentsOpen(true)}
                          aria-label="Comentarios"
                          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#070916]/60 border border-white/15 backdrop-blur-sm text-[#FFEFF2] flex items-center justify-center transition-transform active:scale-90"
                        >
                          <MessageCircle className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-[11px] font-semibold text-[#FFEFF2] tabular-nums leading-none">
                          {currentVideo.commentsCount}
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={handleToggleSave}
                          aria-label={currentVideo.isSaved ? 'Quitar de guardados' : 'Guardar video'}
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border backdrop-blur-sm flex items-center justify-center transition-all active:scale-90 ${
                            currentVideo.isSaved
                              ? 'bg-[#FF2E93] border-[#FF2E93] text-white shadow-[0_0_12px_rgba(255,46,147,0.5)]'
                              : 'bg-[#070916]/60 border-white/15 text-white hover:border-[#00F0B5]'
                          }`}
                        >
                          <Bookmark
                            className={`w-4 h-4 ${currentVideo.isSaved ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                        <span className="font-mono text-[11px] font-semibold text-[#FFEFF2] tabular-nums leading-none">
                          {currentVideo.savesCount ?? 0}
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => setShareMenuVideo(currentVideo)}
                          aria-label="Compartir video"
                          title="Compartir video"
                          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#070916]/60 border border-white/15 backdrop-blur-sm text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34] transition-transform active:scale-90"
                        >
                          <Share2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-[11px] font-semibold text-[#FFEFF2] tabular-nums leading-none">
                          {currentVideo.sharesCount ?? 0}
                        </span>
                      </div>

                      <div className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleDownload(currentVideo)}
                          aria-label="Descargar video"
                          title="Descargar video"
                          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#070916]/60 border border-white/15 backdrop-blur-sm text-[#FFEFF2] flex items-center justify-center hover:border-[#00F0B5] hover:text-[#00F0B5] transition-all active:scale-90"
                        >
                          <Download className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <span className="font-mono text-[11px] font-semibold text-[#FFEFF2] tabular-nums leading-none">
                          {currentVideo.downloadsCount ?? 0}
                        </span>
                      </div>

                      <div
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#070916]/70 border border-white/15 flex items-center justify-center text-[#00F0B5] mt-0.5"
                        aria-hidden="true"
                      >
                        <Music className="w-3.5 h-3.5" />
                      </div>
                    </aside>
                  </div>

                  {shareMenuVideo && shareMenuVideo.id === currentVideo.id && (
                    <div
                      className="absolute inset-0 z-30 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
                      onClick={() => setShareMenuVideo(null)}
                    >
                      <div
                        className="w-full max-w-xs rounded-2xl bg-[#111528] border border-white/15 p-4 flex flex-col gap-3 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-[#FFEFF2]">Compartir clip</span>
                          <button
                            type="button"
                            onClick={() => setShareMenuVideo(null)}
                            aria-label="Cerrar menú compartir"
                            className="w-7 h-7 rounded-full bg-white/10 text-[#FFEFF2] flex items-center justify-center"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleShareLink(shareMenuVideo)}
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#00F0B5] text-[#04271D] text-xs font-extrabold flex items-center justify-center gap-2 hover:brightness-110 transition-all"
                        >
                          <Link2 className="w-4 h-4" aria-hidden="true" />
                          <span>Compartir enlace (+4 pts)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownload(shareMenuVideo)}
                          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1A1E34] border border-white/15 text-[#FFEFF2] text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#252A47] transition-colors"
                        >
                          <Download className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
                          <span>Exportar a tu galería</span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          {/* Tablet / Laptop / PC Side Panel: Live Chat when watching a Live in Para ti, or Video Comments */}
          <div className="hidden md:block md:col-span-5 xl:col-span-4 h-full min-h-0 border-l border-[#44475A]/40">
            {currentParaTiLive ? (
              <aside className="bg-[#0F1224] flex flex-col h-full min-h-0 overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#44475A]/40 flex items-center justify-between shrink-0">
                  <h2 className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2]">
                    Chat en vivo
                  </h2>
                  <span className="font-mono text-xs text-[#00F0B5] tabular-nums">
                    {liveViewerCount} viendo
                  </span>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3">
                  {liveChatMessages.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center text-sm text-[#A8AAC0]">
                      Envía el primer mensaje para saludar al creador.
                    </div>
                  ) : (
                    liveChatMessages.map((msg) => (
                      <div key={msg.id} className="text-sm leading-snug">
                        <span className="font-semibold text-[#00F0B5] mr-2">@{msg.handle}</span>
                        <span className="text-[#E2E4FC] break-words">{msg.body}</span>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleSubmitLiveChat}
                  className="shrink-0 p-3 bg-[#070916] border-t border-[#44475A]/40 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={liveChatDraft}
                    onChange={(e) => setLiveChatDraft(e.target.value)}
                    placeholder={
                      currentUser ? 'Escribe en el chat en vivo...' : 'Inicia sesión para chatear...'
                    }
                    aria-label="Mensaje de chat en vivo"
                    className="flex-1 bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-full px-4 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                  />
                  <button
                    type="submit"
                    aria-label="Enviar mensaje al chat"
                    className="w-11 h-11 rounded-full bg-[#AB1C69] text-[#FFEFF2] flex items-center justify-center shrink-0 hover:bg-[#FF6DAF] hover:text-[#4B002A]"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              </aside>
            ) : (
              <CommentsPanel
                videoId={currentVideo?.id || null}
                commentsCount={currentVideo?.commentsCount || 0}
                currentUser={currentUser}
                onCommentAdded={handleCommentAdded}
                onRequireAuth={onRequireAuth}
              />
            )}
          </div>
        </main>
      )}
    </div>
  );
};
