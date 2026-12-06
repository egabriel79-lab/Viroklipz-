import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart2,
  Bell,
  Camera,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Gift,
  Heart,
  Inbox,
  LayoutGrid,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api';
import { getChatId } from '../lib/chatId';
import type {
  CommunityMessage,
  DirectMessage,
  DirectPeerSummary,
  LiveStreamItem,
  NotificationItem,
  PresenceStatus,
  UserPostItem,
  UserPublic,
  VideoItem,
} from '../types';
import type { WsSignalEvent } from './LiveBroadcastStage';
import { VerifiedBadge } from './VerifiedBadge';

interface MessagesViewProps {
  currentUser: UserPublic | null;
  notifications: NotificationItem[];
  liveStreams?: LiveStreamItem[];
  onSelectLiveStream?: (streamId: string) => void;
  onNotificationsUpdated: (list: NotificationItem[], unread: number) => void;
  onUserUpdated: (user: UserPublic) => void;
  onRequireAuth: () => void;
  onNotifyToast: (msg: string) => void;
  onSelectVideo: (video: VideoItem) => void;
  onOpenStudio: (mode?: 'publish' | 'clip' | 'live') => void;
  onOpenSearch?: () => void;
  onOpenProfile?: (handle: string) => void;
  subscribeWs: (handler: (msg: WsSignalEvent) => void) => () => void;
}

type MessagesScreen = 'inbox' | 'actividad' | 'sistema' | 'sala' | 'usuarios';

const STATUS_OPTIONS: Array<{
  value: PresenceStatus;
  label: string;
  description: string;
  dotClass: string;
}> = [
  {
    value: 'activo',
    label: 'Activo',
    description: 'Todo el mundo en ViroKlipz puede ver tu estado de actividad.',
    dotClass: 'bg-[#00F0B5]',
  },
  {
    value: 'ocupado',
    label: 'Ocupado',
    description:
      'Los seguidores a los que también sigues pueden ver que estás ocupado en este momento.',
    dotClass: 'bg-[#FF2E93]',
  },
  {
    value: 'invisible',
    label: 'Invisible',
    description:
      'Nadie puede ver tu estado de actividad, pero tú sí puedes enviar y recibir mensajes.',
    dotClass: 'bg-[#8F93AC]',
  },
];

function formatShortRelativeTime(iso?: string): string {
  if (!iso) return '';
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - time) / 60000));
  if (diffMin < 1) return 'ahora';
  if (diffMin < 60) return `${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD} d`;
  return new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUser,
  notifications,
  liveStreams = [],
  onSelectLiveStream,
  onNotificationsUpdated,
  onUserUpdated,
  onRequireAuth,
  onNotifyToast,
  onSelectVideo,
  onOpenStudio,
  onOpenSearch,
  onOpenProfile,
  subscribeWs,
}) => {
  const [activeScreen, setActiveScreen] = useState<MessagesScreen>('inbox');
  const [activityFilter, setActivityFilter] = useState<'todo' | 'actividad' | 'seguidores'>('todo');
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);

  // Header search toggle & quick note
  const [searchOpen, setSearchOpen] = useState(false);
  const [inboxQuery, setInboxQuery] = useState('');
  const [quickNote, setQuickNote] = useState('¿Qué tal?');
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('¿Qué tal?');

  // Community Room Chat state
  const [communityMessages, setCommunityMessages] = useState<CommunityMessage[]>([]);
  const [communityLoading, setCommunityLoading] = useState(false);
  const [communityDraft, setCommunityDraft] = useState('');
  const [sendingCommunity, setSendingCommunity] = useState(false);

  // Direct Messages & Round Video Avatars state
  const [peers, setPeers] = useState<DirectPeerSummary[]>([]);
  const [myLatestVideo, setMyLatestVideo] = useState<VideoItem | null>(null);
  const [peersLoading, setPeersLoading] = useState(false);
  const [peerSearch, setPeerSearch] = useState('');
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [directLoading, setDirectLoading] = useState(false);
  const [directDraft, setDirectDraft] = useState('');
  const [sendingDirect, setSendingDirect] = useState(false);

  // Lower-section User Messages Feed
  const [postsFilter, setPostsFilter] = useState<'descubrir' | 'siguiendo'>('descubrir');
  const [userPosts, setUserPosts] = useState<UserPostItem[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [postDraft, setPostDraft] = useState('');
  const [publishingPost, setPublishingPost] = useState(false);
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openMenuPostId, setOpenMenuPostId] = useState<string | null>(null);

  const communityEndRef = useRef<HTMLDivElement | null>(null);
  const directEndRef = useRef<HTMLDivElement | null>(null);

  const currentStatus: PresenceStatus = currentUser?.presenceStatus || 'activo';
  const currentStatusMeta =
    STATUS_OPTIONS.find((s) => s.value === currentStatus) || STATUS_OPTIONS[0];

  // Close status sheet on Escape
  useEffect(() => {
    if (!statusSheetOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStatusSheetOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [statusSheetOpen]);

  // Refresh notifications when signed in
  useEffect(() => {
    if (!currentUser) return;
    api
      .getNotifications()
      .then((res) => onNotificationsUpdated(res.notifications, res.unreadCount))
      .catch(() => {});
  }, [currentUser?.id]);

  // Load community preview & messages
  useEffect(() => {
    let active = true;
    if (activeScreen === 'sala') setCommunityLoading(true);
    api
      .getCommunityMessages()
      .then((res) => {
        if (active) setCommunityMessages(res.messages);
      })
      .catch(() => {
        if (active) setCommunityMessages([]);
      })
      .finally(() => {
        if (active) setCommunityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeScreen]);

  // Load peer directory + latest uploaded video per user
  useEffect(() => {
    if (!currentUser) {
      setPeers([]);
      setMyLatestVideo(null);
      return;
    }
    let active = true;
    setPeersLoading(true);
    api
      .getMessagePeers()
      .then((res) => {
        if (!active) return;
        setPeers(res.peers);
        setMyLatestVideo(res.myLatestVideo ?? null);
      })
      .catch(() => {
        if (active) setPeers([]);
      })
      .finally(() => {
        if (active) setPeersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id, activeScreen]);

  // Load selected direct conversation
  useEffect(() => {
    if (activeScreen !== 'usuarios' || !currentUser || !selectedPeerId) return;
    let active = true;
    setDirectLoading(true);
    api
      .getDirectMessages(selectedPeerId)
      .then((res) => {
        if (!active) return;
        setDirectMessages(res.messages);
        setPeers((prev) =>
          prev.map((p) => (p.user.id === selectedPeerId ? { ...p, unreadCount: 0 } : p))
        );
      })
      .catch(() => {
        if (active) setDirectMessages([]);
      })
      .finally(() => {
        if (active) setDirectLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeScreen, currentUser?.id, selectedPeerId]);

  // Load lower-section User Messages Feed
  useEffect(() => {
    if (!currentUser || activeScreen !== 'inbox') return;
    let active = true;
    setPostsLoading(true);
    api
      .getUserPosts(postsFilter)
      .then((res) => {
        if (active) setUserPosts(res.posts || []);
      })
      .catch(() => {
        if (active) setUserPosts([]);
      })
      .finally(() => {
        if (active) setPostsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id, activeScreen, postsFilter]);

  // Real-time WebSocket updates for community room, DMs, new videos & user posts
  useEffect(() => {
    return subscribeWs((evt) => {
      if (evt.type === 'community:message' && evt.message) {
        const msg = evt.message as CommunityMessage;
        setCommunityMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
        );
      } else if (evt.type === 'user_post:new' && (evt as { post?: UserPostItem }).post) {
        const incomingPost = (evt as { post: UserPostItem }).post;
        setUserPosts((prev) =>
          prev.some((p) => p.id === incomingPost.id) ? prev : [incomingPost, ...prev]
        );
      } else if (evt.type === 'dm:message' && evt.message && currentUser) {
        const dm = evt.message as DirectMessage;
        const peerId = dm.senderId === currentUser.id ? dm.recipientId : dm.senderId;
        const expectedChatId = selectedPeerId ? getChatId(currentUser.id, selectedPeerId) : null;

        if (
          selectedPeerId &&
          (selectedPeerId === peerId || (expectedChatId && dm.chatId === expectedChatId))
        ) {
          setDirectMessages((prev) =>
            prev.some((m) => m.id === dm.id)
              ? prev
              : [...prev, dm].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          );
        }

        setPeers((prev) =>
          prev.map((p) => {
            if (p.user.id !== peerId) return p;
            const isIncomingUnread =
              dm.senderId === peerId && selectedPeerId !== peerId;
            return {
              ...p,
              chatId: dm.chatId || p.chatId || getChatId(currentUser.id, p.user.id),
              lastMessage: dm,
              unreadCount: isIncomingUnread ? p.unreadCount + 1 : p.unreadCount,
            };
          })
        );
      }
    });
  }, [subscribeWs, currentUser?.id, selectedPeerId]);

  useEffect(() => {
    if (activeScreen === 'sala') {
      communityEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [communityMessages.length, activeScreen]);

  useEffect(() => {
    if (activeScreen === 'usuarios' && selectedPeerId) {
      directEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [directMessages.length, selectedPeerId, activeScreen]);

  const handleSelectStatus = async (status: PresenceStatus) => {
    if (!currentUser) {
      setStatusSheetOpen(false);
      onRequireAuth();
      return;
    }
    if (status === currentStatus || savingStatus) {
      setStatusSheetOpen(false);
      return;
    }
    setSavingStatus(true);
    try {
      const res = await api.updateProfile({ presenceStatus: status });
      onUserUpdated(res.user);
      const label = STATUS_OPTIONS.find((s) => s.value === status)?.label || status;
      onNotifyToast(`Estado actualizado a ${label}.`);
      setStatusSheetOpen(false);
    } catch {
      onNotifyToast('No se pudo actualizar tu estado.');
    } finally {
      setSavingStatus(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      onNotificationsUpdated(
        notifications.map((n) => ({ ...n, isRead: true })),
        0
      );
    } catch {
      // ignore
    }
  };

  const handleSendCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const body = communityDraft.trim();
    if (!body || sendingCommunity) return;
    setSendingCommunity(true);
    try {
      const res = await api.postCommunityMessage(body);
      setCommunityDraft('');
      setCommunityMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo enviar el mensaje.');
    } finally {
      setSendingCommunity(false);
    }
  };

  const handleSendDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!selectedPeerId) return;
    const body = directDraft.trim();
    if (!body || sendingDirect) return;
    setSendingDirect(true);
    try {
      const res = await api.sendDirectMessage(selectedPeerId, body);
      setDirectDraft('');
      setDirectMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setPeers((prev) =>
        prev.map((p) =>
          p.user.id === selectedPeerId ? { ...p, lastMessage: res.message } : p
        )
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo enviar el mensaje.');
    } finally {
      setSendingDirect(false);
    }
  };

  const handleRoundAvatarClick = (peer: DirectPeerSummary) => {
    if (peer.latestVideo) {
      onSelectVideo(peer.latestVideo);
      return;
    }
    onNotifyToast(`@${peer.user.handle} aún no ha subido videos.`);
  };

  const handleSelfRoundAvatarClick = () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (myLatestVideo) {
      onSelectVideo(myLatestVideo);
      return;
    }
    onOpenStudio('clip');
  };

  const handlePublishUserPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const clean = postDraft.trim();
    if (!clean || publishingPost) return;
    setPublishingPost(true);
    try {
      const res = await api.createUserPost(clean);
      setPostDraft('');
      setComposerOpen(false);
      setUserPosts((prev) => (prev.some((p) => p.id === res.post.id) ? prev : [res.post, ...prev]));
      onNotifyToast('Mensaje publicado.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo publicar tu mensaje.');
    } finally {
      setPublishingPost(false);
    }
  };

  const handleTogglePostLike = async (postId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await api.toggleUserPostLike(postId);
      setUserPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, isLiked: res.isLiked, likesCount: res.likesCount } : p
        )
      );
    } catch {
      // ignore
    }
  };

  const handleTogglePostSave = async (postId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await api.toggleUserPostSave(postId);
      setUserPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, isSaved: res.isSaved, savesCount: res.savesCount } : p
        )
      );
      onNotifyToast(res.isSaved ? 'Mensaje guardado.' : 'Quitado de guardados.');
    } catch {
      // ignore
    }
  };

  const handleSubmitPostComment = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const body = (commentDrafts[postId] || '').trim();
    if (!body) return;
    try {
      const res = await api.commentUserPost(postId, body);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      setUserPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo comentar.');
    }
  };

  const handleGiftPost = async (postId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    try {
      const res = await api.giftUserPost(postId);
      setUserPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, giftsCount: res.giftsCount } : p))
      );
      onUserUpdated({ ...currentUser, coinsBalance: res.coinsBalance });
      onNotifyToast('¡Regalo enviado con éxito! (-10 monedas)');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo enviar el regalo.');
    }
  };

  const handleSharePost = async (post: UserPostItem) => {
    const shareText = `${post.user.displayName} (@${post.user.handle}): "${post.body}"`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'ViroKlipz', text: shareText });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        onNotifyToast('Mensaje copiado para compartir.');
      }
    } catch {
      // ignore user cancel
    }
  };

  const handleDeletePost = async (postId: string) => {
    setOpenMenuPostId(null);
    try {
      await api.deleteUserPost(postId);
      setUserPosts((prev) => prev.filter((p) => p.id !== postId));
      onNotifyToast('Mensaje eliminado.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo eliminar.');
    }
  };

  const activityAndFollowerNotifs = notifications.filter(
    (n) =>
      n.type === 'like' ||
      n.type === 'comment' ||
      n.type === 'new_follower' ||
      n.type === 'donation'
  );
  const activityNotifs = notifications.filter(
    (n) => n.type === 'like' || n.type === 'comment' || n.type === 'donation'
  );
  const followerNotifs = notifications.filter((n) => n.type === 'new_follower');
  const systemNotifs = notifications.filter((n) => n.type === 'system');

  const latestActivityNotif = activityAndFollowerNotifs[0] || null;
  const unreadActivityCount = activityAndFollowerNotifs.filter((n) => !n.isRead).length;
  const latestSystemNotif = systemNotifs[0] || null;
  const unreadSystemCount = systemNotifs.filter((n) => !n.isRead).length;
  const latestCommunityMsg = communityMessages[communityMessages.length - 1] || null;
  const totalUnreadDms = peers.reduce((sum, p) => sum + p.unreadCount, 0);

  const selectedPeerSummary = peers.find((p) => p.user.id === selectedPeerId) || null;

  const filteredDirectoryPeers = peers.filter((p) => {
    const q = peerSearch.trim().toLowerCase();
    if (!q) return true;
    const qHandle = q.replace(/^@/, '');
    return (
      p.user.handle.toLowerCase().includes(qHandle) ||
      p.user.displayName.toLowerCase().includes(q)
    );
  });

  const filteredInboxPeers = peers.filter((p) => {
    const q = inboxQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      p.user.handle.toLowerCase().includes(q) ||
      p.user.displayName.toLowerCase().includes(q) ||
      (p.lastMessage?.body.toLowerCase().includes(q) ?? false)
    );
  });

  // Live creators currently streaming + remaining round video avatars
  const liveCreatorIds = new Set(liveStreams.map((s) => s.creatorId));
  const roundAvatarPeers = [...peers]
    .filter((p) => !liveCreatorIds.has(p.user.id))
    .sort((a, b) => {
      const aVid = a.latestVideo?.createdAt || '';
      const bVid = b.latestVideo?.createdAt || '';
      if (aVid !== bVid) return bVid.localeCompare(aVid);
      return a.user.handle.localeCompare(b.user.handle);
    });

  const renderPeerStatus = (status?: PresenceStatus) => {
    if (status === 'ocupado') {
      return { label: 'Ocupado', dotClass: 'bg-[#FF2E93]' };
    }
    if (status === 'invisible') {
      return { label: 'Invisible', dotClass: 'bg-[#8F93AC]' };
    }
    return { label: 'Activo', dotClass: 'bg-[#00F0B5]' };
  };

  /* FULL-SCREEN SUB-VIEWS */
  if (activeScreen === 'actividad') {
    const shownList =
      activityFilter === 'actividad'
        ? activityNotifs
        : activityFilter === 'seguidores'
        ? followerNotifs
        : activityAndFollowerNotifs;

    return (
      <div className="flex-1 flex flex-col h-full min-h-0 bg-[#070916]">
        <header className="shrink-0 bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveScreen('inbox')}
              aria-label="Volver a Mensajes"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Mensajes</span>
            </button>
            <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
              Actividad y nuevos seguidores
            </h1>
          </div>
          {unreadActivityCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00F0B5] hover:underline whitespace-nowrap shrink-0"
            >
              <CheckCheck className="w-4 h-4" aria-hidden="true" />
              <span>Marcar leídos</span>
            </button>
          )}
        </header>

        <div className="shrink-0 px-4 sm:px-6 lg:px-8 py-2.5 border-b border-[#44475A]/30 flex items-center gap-2 max-w-5xl w-full mx-auto">
          {(
            [
              { id: 'todo', label: 'Todo' },
              { id: 'actividad', label: 'Actividad' },
              { id: 'seguidores', label: 'Nuevos seguidores' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActivityFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                activityFilter === f.id
                  ? 'bg-[#AB1C69] text-[#FFEFF2]'
                  : 'bg-[#15182C] text-[#A8AAC0] hover:text-[#FFEFF2]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 max-w-5xl w-full mx-auto flex flex-col gap-3">
          {shownList.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 text-sm text-[#A8AAC0]">
              Aún no hay actividad ni nuevos seguidores.
            </div>
          ) : (
            shownList.map((n) => (
              <div
                key={n.id}
                className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-full bg-[#1A1E34] flex items-center justify-center shrink-0">
                  {n.type === 'like' ? (
                    <Heart className="w-5 h-5 text-[#FF2E93]" aria-hidden="true" />
                  ) : n.type === 'comment' ? (
                    <MessageCircle className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
                  ) : n.type === 'donation' ? (
                    <Gift className="w-5 h-5 text-[#FFB84D]" aria-hidden="true" />
                  ) : (
                    <UserPlus className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#FFEFF2] truncate">{n.title}</p>
                    <span className="text-[11px] text-[#A8AAC0] shrink-0">
                      {formatShortRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-[#A8AAC0] mt-0.5 break-words">{n.body}</p>
                </div>
              </div>
            ))
          )}
        </main>
      </div>
    );
  }

  if (activeScreen === 'sistema') {
    return (
      <div className="flex-1 flex flex-col h-full min-h-0 bg-[#070916]">
        <header className="shrink-0 bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveScreen('inbox')}
              aria-label="Volver a Mensajes"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Mensajes</span>
            </button>
            <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
              Notificaciones del sistema
            </h1>
          </div>
          {unreadSystemCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00F0B5] hover:underline whitespace-nowrap shrink-0"
            >
              <CheckCheck className="w-4 h-4" aria-hidden="true" />
              <span>Marcar leídos</span>
            </button>
          )}
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-4 max-w-5xl w-full mx-auto flex flex-col gap-3">
          {systemNotifs.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 text-sm text-[#A8AAC0]">
              Todo al día. Aquí recibirás avisos de tu cuenta y metas.
            </div>
          ) : (
            systemNotifs.map((n) => (
              <div
                key={n.id}
                className="p-4 rounded-2xl bg-[#0F1224] border border-[#00F0B5]/40 flex items-start gap-3"
              >
                <div className="w-10 h-10 rounded-full bg-[#1A1E34] text-[#00F0B5] flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#FFEFF2]">{n.title}</p>
                    <span className="text-[11px] text-[#A8AAC0] shrink-0">
                      {formatShortRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-[#A8AAC0] mt-0.5">{n.body}</p>
                </div>
              </div>
            ))
          )}
        </main>
      </div>
    );
  }

  if (activeScreen === 'sala') {
    return (
      <div className="flex-1 flex flex-col h-full min-h-0 bg-[#070916]">
        <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveScreen('inbox')}
              aria-label="Volver a Mensajes"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Mensajes</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <Users className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
                Sala de la comunidad
              </h1>
            </div>
          </div>
          <span className="hidden sm:inline text-xs text-[#A8AAC0] shrink-0">
            Chat abierto en tiempo real
          </span>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col gap-3.5 max-w-5xl w-full mx-auto">
          {communityLoading ? (
            <div className="flex-1 flex items-center justify-center text-sm text-[#A8AAC0]">
              Cargando mensajes de la sala...
            </div>
          ) : communityMessages.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-12">
              <Users className="w-9 h-9 text-[#00F0B5]" aria-hidden="true" />
              <p className="text-base font-semibold text-[#FFEFF2]">
                La sala de la comunidad está lista
              </p>
              <p className="text-xs sm:text-sm text-[#A8AAC0] max-w-sm">
                Envía el primer mensaje para conversar con todos los creadores y seguidores.
              </p>
            </div>
          ) : (
            communityMessages.map((msg) => {
              const isMine = currentUser?.id === msg.userId;
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${isMine ? 'flex-row-reverse text-right' : ''}`}
                >
                  <div className="w-9 h-9 rounded-full bg-[#1A1E34] border border-[#44475A]/60 overflow-hidden flex items-center justify-center shrink-0">
                    {msg.avatarUrl ? (
                      <img
                        src={msg.avatarUrl}
                        alt={msg.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
                    )}
                  </div>
                  <div
                    className={`max-w-[78%] rounded-2xl px-4 py-2.5 ${
                      isMine
                        ? 'bg-[#AB1C69]/30 border border-[#FF2E93]/40 text-[#FFEFF2]'
                        : 'bg-[#15182C] border border-[#44475A]/40 text-[#E2E4FC]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs text-[#A8AAC0] mb-0.5">
                      <span className="font-semibold text-[#00F0B5]">@{msg.handle}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString('es-ES', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm break-words">{msg.body}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={communityEndRef} />
        </div>

        <form
          onSubmit={handleSendCommunity}
          className="shrink-0 bg-[#070916] border-t border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5"
        >
          <div className="max-w-5xl w-full mx-auto flex items-center gap-2.5">
            <input
              type="text"
              value={communityDraft}
              onChange={(e) => setCommunityDraft(e.target.value)}
              placeholder={
                currentUser
                  ? 'Escribe un mensaje para la sala de la comunidad...'
                  : 'Inicia sesión para escribir en la sala...'
              }
              aria-label="Mensaje para sala de la comunidad"
              className="flex-1 bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-full px-4 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
            />
            <button
              type="submit"
              disabled={sendingCommunity}
              aria-label="Enviar a sala de la comunidad"
              className="w-11 h-11 rounded-full bg-[#AB1C69] text-[#FFEFF2] flex items-center justify-center shrink-0 hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (activeScreen === 'usuarios') {
    return (
      <div className="flex-1 flex flex-col h-full min-h-0 bg-[#070916]">
        <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setSelectedPeerId(null);
                setActiveScreen('inbox');
              }}
              aria-label="Volver a Mensajes"
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Mensajes</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <MessageSquare className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
              <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
                Mensaje de otros usuarios
              </h1>
            </div>
          </div>
        </header>

        {!currentUser ? (
          <main className="flex-1 flex flex-col items-center justify-center text-center gap-4 px-5 py-16">
            <div className="w-16 h-16 rounded-full bg-[#1A1E34] border border-[#44475A]/60 flex items-center justify-center text-[#00F0B5]">
              <MessageSquare className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="font-[Plus_Jakarta_Sans] text-lg font-bold text-[#FFEFF2]">
                Inicia sesión para chatear con otros usuarios
              </h2>
              <p className="text-sm text-[#A8AAC0] max-w-sm">
                Envía mensajes directos en tiempo real a otros creadores y seguidores.
              </p>
            </div>
            <button
              type="button"
              onClick={onRequireAuth}
              className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors"
            >
              Iniciar sesión
            </button>
          </main>
        ) : (
          <div className="flex-1 min-h-0 max-w-7xl w-full mx-auto grid grid-cols-1 md:grid-cols-12">
            {/* Users / Conversations Column */}
            <div
              className={`md:col-span-5 lg:col-span-4 bg-[#0A0D1D] border-b md:border-b-0 md:border-r border-[#44475A]/40 flex flex-col min-h-0 ${
                selectedPeerId ? 'hidden md:flex' : 'flex'
              }`}
            >
              <div className="p-3.5 border-b border-[#44475A]/40">
                <div className="relative flex items-center">
                  <Search
                    className="w-4 h-4 text-[#A8AAC0] absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={peerSearch}
                    onChange={(e) => setPeerSearch(e.target.value)}
                    placeholder="Buscar usuario..."
                    aria-label="Buscar usuario para chatear"
                    className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-full pl-9 pr-4 py-2 text-xs sm:text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[#44475A]/30">
                {peersLoading ? (
                  <div className="p-6 text-center text-sm text-[#A8AAC0]">
                    Cargando usuarios...
                  </div>
                ) : filteredDirectoryPeers.length === 0 ? (
                  <div className="p-6 text-center text-sm text-[#A8AAC0]">
                    {peerSearch.trim()
                      ? `No se encontraron usuarios para "${peerSearch.trim()}".`
                      : 'No hay otros usuarios disponibles todavía.'}
                  </div>
                ) : (
                  filteredDirectoryPeers.map((item) => {
                    const statusMeta = renderPeerStatus(item.user.presenceStatus);
                    const isActive = selectedPeerId === item.user.id;
                    return (
                      <button
                        key={item.user.id}
                        type="button"
                        onClick={() => setSelectedPeerId(item.user.id)}
                        className={`w-full px-4 py-3 text-left flex items-center gap-3 transition-colors ${
                          isActive ? 'bg-[#1A1E34]' : 'hover:bg-[#15182C]'
                        }`}
                      >
                        <div className="relative w-11 h-11 rounded-full bg-[#1A1E34] border border-[#44475A]/60 overflow-hidden flex items-center justify-center shrink-0">
                          {item.user.avatarUrl ? (
                            <img
                              src={item.user.avatarUrl}
                              alt={item.user.displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-5 h-5 text-[#A8AAC0]" aria-hidden="true" />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#FFEFF2] truncate inline-flex items-center gap-1">
                              <span className="truncate">
                                {item.user.displayName || item.user.handle}
                              </span>
                              {(item.user.isVerified ||
                                item.user.handle.toLowerCase() === 'viroklipz') && (
                                <VerifiedBadge size="xs" />
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#A8AAC0] shrink-0">
                              <span
                                className={`w-2 h-2 rounded-full ${statusMeta.dotClass}`}
                                aria-hidden="true"
                              />
                              <span>{statusMeta.label}</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p className="text-xs text-[#A8AAC0] truncate">
                              @{item.user.handle}
                              {item.lastMessage ? ` · ${item.lastMessage.body}` : ''}
                            </p>
                            {item.unreadCount > 0 && (
                              <span className="font-mono text-[11px] font-bold text-[#00F0B5] tabular-nums shrink-0">
                                {item.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Active Direct Chat Thread (ChatScreen) */}
            <div
              className={`md:col-span-7 lg:col-span-8 bg-[#070916] flex flex-col min-h-0 ${
                selectedPeerId ? 'flex' : 'hidden md:flex'
              }`}
            >
              {!selectedPeerSummary ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 p-8">
                  <MessageSquare className="w-9 h-9 text-[#00F0B5]" aria-hidden="true" />
                  <h2 className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2]">
                    Selecciona un usuario
                  </h2>
                  <p className="text-sm text-[#A8AAC0] max-w-sm">
                    Elige a un usuario de la lista para ver la conversación y enviarle un mensaje directo.
                  </p>
                </div>
              ) : (
                <>
                  {/* Chat AppBar: Back Button + Receiver Avatar + Receiver Name */}
                  <div className="px-4 sm:px-6 py-3 border-b border-[#44475A]/40 bg-[#0A0D1D] flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPeerId(null)}
                      aria-label="Atrás"
                      className="w-9 h-9 rounded-full bg-[#1A1E34] text-[#FFEFF2] flex items-center justify-center shrink-0 hover:bg-[#262A44] transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(selectedPeerSummary.user.handle)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      <div className="w-10 h-10 rounded-full bg-[#1A1E34] border border-[#44475A]/60 overflow-hidden flex items-center justify-center shrink-0">
                        {selectedPeerSummary.user.avatarUrl ? (
                          <img
                            src={selectedPeerSummary.user.avatarUrl}
                            alt={selectedPeerSummary.user.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-5 h-5 text-[#A8AAC0]" aria-hidden="true" />
                        )}
                      </div>

                      <div className="flex flex-col min-w-0">
                        <span className="font-[Plus_Jakarta_Sans] text-sm font-bold text-[#FFEFF2] truncate inline-flex items-center gap-1">
                          <span className="truncate">
                            {selectedPeerSummary.user.displayName || `@${selectedPeerSummary.user.handle}`}
                          </span>
                          {(selectedPeerSummary.user.isVerified ||
                            selectedPeerSummary.user.handle.toLowerCase() === 'viroklipz') && (
                            <VerifiedBadge size="xs" />
                          )}
                        </span>
                        <span className="text-xs text-[#A8AAC0] inline-flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              renderPeerStatus(selectedPeerSummary.user.presenceStatus).dotClass
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            @{selectedPeerSummary.user.handle} ·{' '}
                            {renderPeerStatus(selectedPeerSummary.user.presenceStatus).label}
                          </span>
                        </span>
                      </div>
                    </button>
                  </div>

                  {/* Messages Stream (ascending timestamp) */}
                  <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-4 flex flex-col gap-3">
                    {directLoading ? (
                      <div className="flex-1 flex items-center justify-center text-sm text-[#A8AAC0]">
                        Cargando conversación...
                      </div>
                    ) : directMessages.length === 0 ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-center text-sm text-[#A8AAC0]">
                        Inicia la conversación con {selectedPeerSummary.user.displayName || `@${selectedPeerSummary.user.handle}`}.
                      </div>
                    ) : (
                      directMessages.map((dm) => {
                        const isMine = dm.senderId === currentUser?.id;
                        return (
                          <div
                            key={dm.id}
                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                          >
                            <div
                              className={`max-w-[78%] rounded-2xl px-4 py-2.5 ${
                                isMine
                                  ? 'bg-gradient-to-r from-[#AB1C69] via-[#D91B7E] to-[#00C896]/90 text-[#FFEFF2] rounded-br-sm'
                                  : 'bg-[#1F2437] border border-[#44475A]/50 text-[#E2E4FC] rounded-bl-sm'
                              }`}
                            >
                              <p className="text-sm break-words leading-relaxed">{dm.body}</p>
                            </div>
                            <span
                              className={`text-[11px] text-[#A8AAC0] mt-1 px-1 tabular-nums ${
                                isMine ? 'text-right' : 'text-left'
                              }`}
                            >
                              {new Date(dm.createdAt).toLocaleTimeString('es-ES', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        );
                      })
                    )}
                    <div ref={directEndRef} />
                  </div>

                  {/* Input Bar with TextField & Paper Plane Send Button */}
                  <form
                    onSubmit={handleSendDirect}
                    className="shrink-0 p-3.5 sm:px-6 bg-[#070916] border-t border-[#44475A]/40 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      value={directDraft}
                      onChange={(e) => setDirectDraft(e.target.value)}
                      placeholder={`Escribe un mensaje a ${selectedPeerSummary.user.displayName || `@${selectedPeerSummary.user.handle}`}...`}
                      aria-label="Mensaje directo"
                      className="flex-1 bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-full px-4 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                    />
                    <button
                      type="submit"
                      disabled={sendingDirect || !directDraft.trim()}
                      aria-label="Enviar mensaje directo"
                      className="w-11 h-11 rounded-full bg-[#AB1C69] text-[#FFEFF2] flex items-center justify-center shrink-0 hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors disabled:opacity-40"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </form>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* MAIN INBOX SCREEN MATCHING SCREENSHOT 1 & SCREENSHOT 2 */
  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-[#070916]">
      {/* Top Header: Add Contacts (Left) | Mensajes + Status Pill (Center) | Search (Right) */}
      <header className="shrink-0 bg-[#070916] px-4 sm:px-6 lg:px-8 pt-3.5 pb-2.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onRequireAuth();
              return;
            }
            setSelectedPeerId(null);
            setActiveScreen('usuarios');
          }}
          aria-label="Buscar amigos y mensajes de otros usuarios"
          className="w-10 h-10 rounded-full text-[#FFEFF2] hover:bg-[#15182C] flex items-center justify-center transition-colors shrink-0"
        >
          <UserPlus className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex items-center justify-center gap-2 min-w-0">
          <h1 className="font-[Instrument_Sans] text-lg sm:text-[21px] font-bold text-[#FFEFF2]">
            Mensajes
          </h1>
          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onRequireAuth();
                return;
              }
              setStatusSheetOpen(true);
            }}
            aria-label={`Estado actual: ${currentStatusMeta.label}. Cambiar quién puede ver si estás activo`}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#15182C] border border-[#44475A]/60 hover:bg-[#1A1E34] transition-colors shrink-0"
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${currentStatusMeta.dotClass}`}
              aria-hidden="true"
            />
            <ChevronDown className="w-3.5 h-3.5 text-[#A8AAC0]" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            if (onOpenSearch) {
              onOpenSearch();
            } else {
              setSearchOpen((prev) => !prev);
            }
          }}
          aria-label="Buscar en ViroKlipz"
          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
            searchOpen
              ? 'bg-[#1A1E34] text-[#00F0B5]'
              : 'text-[#FFEFF2] hover:bg-[#15182C]'
          }`}
        >
          <Search className="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      {/* Expandable Search Input */}
      {searchOpen && (
        <div className="shrink-0 px-4 sm:px-6 lg:px-8 pb-3">
          <div className="max-w-3xl mx-auto relative flex items-center">
            <Search
              className="w-4 h-4 text-[#A8AAC0] absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={inboxQuery}
              onChange={(e) => setInboxQuery(e.target.value)}
              placeholder="Buscar usuarios o mensajes..."
              aria-label="Buscar usuarios o mensajes"
              className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-full pl-9 pr-4 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
            />
          </div>
        </div>
      )}

      {!currentUser ? (
        <main className="flex-1 flex flex-col items-center justify-center text-center gap-4 px-5 py-16">
          <div className="w-16 h-16 rounded-full bg-[#1A1E34] border border-[#44475A]/60 flex items-center justify-center text-[#00F0B5]">
            <Bell className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1">
            <h2 className="font-[Plus_Jakarta_Sans] text-lg font-bold text-[#FFEFF2]">
              Inicia sesión para ver tus mensajes
            </h2>
            <p className="text-sm text-[#A8AAC0] max-w-sm">
              Mira los videos recién subidos en los perfiles redondos, revisa tu actividad y chatea con otros usuarios.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors"
          >
            Iniciar sesión
          </button>
        </main>
      ) : (
        <main className="flex-1 min-h-0 overflow-y-auto">
          <div className="max-w-4xl w-full mx-auto pb-8">
            {/* Horizontal Round Avatars: People LIVE now ("EN VIVO" in circles) + Crear / Recent Clips */}
            <section
              aria-label="Personas en vivo ahora"
              className="px-4 sm:px-6 pt-3 pb-3.5 border-b border-[#44475A]/25"
            >
              <div className="flex items-end gap-3.5 overflow-x-auto pb-1">
                {/* Active LIVE Broadcasters in Red Ring Circles + EN VIVO pill */}
                {liveStreams.map((stream) => (
                  <button
                    key={stream.id}
                    type="button"
                    onClick={() => {
                      if (onSelectLiveStream) {
                        onSelectLiveStream(stream.id);
                      } else {
                        onNotifyToast(`@${stream.creator.handle} está en vivo.`);
                      }
                    }}
                    aria-label={`Ver transmisión en vivo de @${stream.creator.handle}`}
                    className="flex flex-col items-center gap-1 shrink-0 w-[72px] group"
                  >
                    <div className="relative flex flex-col items-center">
                      <span className="w-16 h-16 rounded-full p-[2.5px] bg-gradient-to-tr from-[#E11D48] via-[#FF2E93] to-[#F43F5E] flex items-center justify-center transition-transform group-active:scale-95">
                        <span className="w-full h-full rounded-full bg-[#070916] p-[2px] flex items-center justify-center overflow-hidden">
                          {stream.creator.avatarUrl ? (
                            <img
                              src={stream.creator.avatarUrl}
                              alt={stream.creator.displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full rounded-full object-cover"
                            />
                          ) : (
                            <span className="w-full h-full rounded-full bg-[#1A1E34] flex items-center justify-center">
                              <User className="w-6 h-6 text-[#A8AAC0]" aria-hidden="true" />
                            </span>
                          )}
                        </span>
                      </span>

                      <span className="-mt-2.5 px-2 py-0.5 rounded-md bg-[#E11D48] text-white text-[9px] font-extrabold uppercase tracking-wide border-2 border-[#070916] leading-none whitespace-nowrap">
                        EN VIVO
                      </span>
                    </div>

                    <span className="text-[11px] font-medium text-[#FFEFF2] truncate max-w-[70px]">
                      {stream.creator.displayName || stream.creator.handle}
                    </span>
                  </button>
                ))}

                {/* Current user ("Crear" + "¿Qué tal?" bubble + "+" badge) */}
                <div className="flex flex-col items-center gap-1.5 shrink-0 w-[72px]">
                  <div className="relative flex flex-col items-center">
                    {editingNote ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          setQuickNote(noteDraft.trim() || '¿Qué tal?');
                          setEditingNote(false);
                        }}
                        className="mb-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          maxLength={24}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          onBlur={() => {
                            setQuickNote(noteDraft.trim() || '¿Qué tal?');
                            setEditingNote(false);
                          }}
                          aria-label="Nota rápida"
                          className="w-20 px-2 py-1 rounded-xl bg-[#1A1E34] border border-[#00F0B5]/60 text-[11px] text-[#FFEFF2] text-center focus:outline-none"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setNoteDraft(quickNote);
                          setEditingNote(true);
                        }}
                        className="mb-1 px-2 py-0.5 rounded-2xl bg-[#1A1E34] border border-[#44475A]/60 text-[10px] font-medium text-[#FFEFF2] leading-tight text-center max-w-[70px] truncate hover:border-[#00F0B5]/60"
                      >
                        {quickNote}
                      </button>
                    )}

                    <div className="relative">
                      <button
                        type="button"
                        onClick={handleSelfRoundAvatarClick}
                        aria-label={
                          myLatestVideo
                            ? 'Ver el video que acabas de subir'
                            : 'Crear un nuevo video o ir en vivo'
                        }
                        className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full p-[2.5px] flex items-center justify-center transition-transform active:scale-95 ${
                          myLatestVideo
                            ? 'bg-gradient-to-tr from-[#FF2E93] to-[#00F0B5]'
                            : 'bg-[#44475A]/60'
                        }`}
                      >
                        <span className="w-full h-full rounded-full bg-[#15182C] p-[2px] flex items-center justify-center overflow-hidden">
                          {currentUser.avatarUrl ? (
                            <img
                              src={currentUser.avatarUrl}
                              alt={currentUser.displayName}
                              referrerPolicy="no-referrer"
                              className="w-full h-full rounded-full object-cover"
                            />
                          ) : (
                            <User className="w-6 h-6 text-[#A8AAC0]" aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenStudio('live')}
                        aria-label="Iniciar vivo o subir nuevo video"
                        className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#00F0B5] text-[#070916] border-2 border-[#070916] flex items-center justify-center hover:scale-105 transition-transform"
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.75]" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-[#FFEFF2] truncate max-w-[68px]">
                    Crear
                  </span>
                </div>

                {/* Other Peers (Round avatars — live badge if live, or latest clip ring) */}
                {roundAvatarPeers.map((peer) => {
                  const hasVideo = Boolean(peer.latestVideo);
                  return (
                    <button
                      key={peer.user.id}
                      type="button"
                      onClick={() => handleRoundAvatarClick(peer)}
                      aria-label={
                        hasVideo
                          ? `Ver último video subido por @${peer.user.handle}`
                          : `@${peer.user.handle}`
                      }
                      className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] group"
                    >
                      <div className="relative flex flex-col items-center">
                        <span
                          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full p-[2.5px] flex items-center justify-center transition-transform group-active:scale-95 ${
                            peer.isLiveNow
                              ? 'bg-gradient-to-tr from-[#E11D48] via-[#FF2E93] to-[#F43F5E]'
                              : hasVideo
                              ? 'bg-gradient-to-tr from-[#00F0B5] to-[#FF2E93]'
                              : 'bg-[#44475A]/60'
                          }`}
                        >
                          <span className="w-full h-full rounded-full bg-[#070916] p-[2px] flex items-center justify-center overflow-hidden">
                            {peer.user.avatarUrl ? (
                              <img
                                src={peer.user.avatarUrl}
                                alt={peer.user.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : (
                              <span className="w-full h-full rounded-full bg-[#1A1E34] flex items-center justify-center">
                                <User className="w-5 h-5 text-[#A8AAC0]" aria-hidden="true" />
                              </span>
                            )}
                          </span>
                        </span>

                        {peer.isLiveNow && (
                          <span className="-mt-2.5 px-2 py-0.5 rounded-md bg-[#E11D48] text-white text-[9px] font-extrabold uppercase tracking-wide border-2 border-[#070916] leading-none whitespace-nowrap">
                            EN VIVO
                          </span>
                        )}
                      </div>

                      <span className="text-[11px] font-medium text-[#E2E4FC] truncate max-w-[70px] inline-flex items-center gap-0.5">
                        <span className="truncate">
                          {peer.user.displayName || peer.user.handle}
                        </span>
                        {(peer.user.isVerified ||
                          peer.user.handle.toLowerCase() === 'viroklipz') && (
                          <VerifiedBadge size="xs" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Compact 4-Tile Side-by-Side Row: Actividad | Sistema | Sala | Solicitudes */}
            <section
              aria-label="Accesos rápidos de mensajes"
              className="px-3 sm:px-6 py-3 border-b border-[#44475A]/25"
            >
              <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
                {/* 1. Actividad y nuevos seguidores */}
                <button
                  type="button"
                  onClick={() => {
                    setActivityFilter('todo');
                    setActiveScreen('actividad');
                  }}
                  className="relative min-h-[88px] p-2 sm:p-3 rounded-2xl bg-[#0F1224] border border-[#44475A]/45 hover:bg-[#15182C] transition-colors flex flex-col items-center justify-start text-center gap-1.5"
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#FF2E93] text-white flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4 sm:w-5 sm:h-5 fill-current" aria-hidden="true" />
                  </div>
                  <span className="font-[Plus_Jakarta_Sans] text-[10px] sm:text-xs font-semibold text-[#FFEFF2] leading-[1.2]">
                    Actividad y nuevos seguidores
                  </span>
                  {unreadActivityCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF2E93] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadActivityCount > 99 ? '99+' : unreadActivityCount}
                    </span>
                  )}
                </button>

                {/* 2. Notificaciones del sistema */}
                <button
                  type="button"
                  onClick={() => setActiveScreen('sistema')}
                  className="relative min-h-[88px] p-2 sm:p-3 rounded-2xl bg-[#0F1224] border border-[#44475A]/45 hover:bg-[#15182C] transition-colors flex flex-col items-center justify-start text-center gap-1.5"
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#15182C] border border-[#44475A]/60 text-[#FFEFF2] flex items-center justify-center shrink-0">
                    <Inbox className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                  </div>
                  <span className="font-[Plus_Jakarta_Sans] text-[10px] sm:text-xs font-semibold text-[#FFEFF2] leading-[1.2]">
                    Notificaciones del sistema
                  </span>
                  {unreadSystemCount > 0 && (
                    <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#00F0B5]" />
                  )}
                </button>

                {/* 3. Sala de la comunidad */}
                <button
                  type="button"
                  onClick={() => setActiveScreen('sala')}
                  className="relative min-h-[88px] p-2 sm:p-3 rounded-2xl bg-[#0F1224] border border-[#44475A]/45 hover:bg-[#15182C] transition-colors flex flex-col items-center justify-start text-center gap-1.5"
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#15182C] border-2 border-[#00F0B5] text-[#00F0B5] flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                  </div>
                  <span className="font-[Plus_Jakarta_Sans] text-[10px] sm:text-xs font-semibold text-[#FFEFF2] leading-[1.2]">
                    Sala de la comunidad
                  </span>
                </button>

                {/* 4. Solicitudes de mensajes */}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPeerId(null);
                    setActiveScreen('usuarios');
                  }}
                  className="relative min-h-[88px] p-2 sm:p-3 rounded-2xl bg-[#0F1224] border border-[#44475A]/45 hover:bg-[#15182C] transition-colors flex flex-col items-center justify-start text-center gap-1.5"
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#2B3354] text-[#FFEFF2] flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 fill-current" aria-hidden="true" />
                  </div>
                  <span className="font-[Plus_Jakarta_Sans] text-[10px] sm:text-xs font-semibold text-[#FFEFF2] leading-[1.2]">
                    Solicitudes de mensajes
                  </span>
                  {totalUnreadDms > 0 && (
                    <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#00F0B5] text-[#070916] text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {totalUnreadDms > 99 ? '99+' : totalUnreadDms}
                    </span>
                  )}
                </button>
              </div>
            </section>

            {/* Lower Section: Direct Chat Threads (if active) + User Messages Cards (Screenshot 2) */}
            {filteredInboxPeers.some((p) => p.lastMessage || p.unreadCount > 0) && (
              <section
                aria-label="Conversaciones directas activas"
                className="divide-y divide-[#44475A]/20 border-b border-[#44475A]/25"
              >
                {filteredInboxPeers
                  .filter((p) => p.lastMessage || p.unreadCount > 0)
                  .map((peer) => {
                    const hasVideo = Boolean(peer.latestVideo);
                    return (
                      <div
                        key={peer.user.id}
                        className="w-full px-4 sm:px-6 py-3 flex items-center gap-3.5 hover:bg-[#15182C]/60 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => handleRoundAvatarClick(peer)}
                          aria-label={
                            hasVideo
                              ? `Ver último video de @${peer.user.handle}`
                              : `Foto de @${peer.user.handle}`
                          }
                          className={`w-[50px] h-[50px] rounded-full p-[2px] flex items-center justify-center shrink-0 ${
                            hasVideo
                              ? 'bg-gradient-to-tr from-[#00F0B5] to-[#FF2E93]'
                              : 'bg-[#44475A]/60'
                          }`}
                        >
                          <span className="w-full h-full rounded-full bg-[#070916] p-[1.5px] flex items-center justify-center overflow-hidden">
                            {peer.user.avatarUrl ? (
                              <img
                                src={peer.user.avatarUrl}
                                alt={peer.user.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : (
                              <span className="w-full h-full rounded-full bg-[#1A1E34] flex items-center justify-center">
                                <User className="w-5 h-5 text-[#A8AAC0]" aria-hidden="true" />
                              </span>
                            )}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPeerId(peer.user.id);
                            setActiveScreen('usuarios');
                          }}
                          className="flex-1 min-w-0 text-left"
                        >
                          <p className="font-[Plus_Jakarta_Sans] text-[15px] font-semibold text-[#FFEFF2] truncate flex items-center gap-1.5">
                            <span className="truncate">
                              {peer.user.displayName || `@${peer.user.handle}`}
                            </span>
                            {(peer.user.isVerified ||
                              peer.user.handle.toLowerCase() === 'viroklipz') && (
                              <VerifiedBadge size="xs" />
                            )}
                          </p>
                          <p className="text-xs sm:text-sm text-[#A8AAC0] truncate mt-0.5">
                            {peer.lastMessage
                              ? `${peer.lastMessage.body} · ${formatShortRelativeTime(peer.lastMessage.createdAt)}`
                              : `@${peer.user.handle}`}
                          </p>
                        </button>

                        {peer.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#00F0B5] text-[#070916] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {peer.unreadCount}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenStudio('clip')}
                          aria-label={`Grabar o subir clip para @${peer.user.handle}`}
                          className="w-9 h-9 rounded-full text-[#A8AAC0] hover:text-[#FFEFF2] hover:bg-[#1A1E34] flex items-center justify-center shrink-0"
                        >
                          <Camera className="w-5 h-5" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
              </section>
            )}

            {/* User Messages Feed (Screenshot 2: Filter Pills + Cards with Heart, Comment, Share, Gift, Guardar) */}
            <section aria-label="Mensajes de los usuarios" className="px-3 sm:px-6 pt-3.5 pb-6 flex flex-col gap-3.5">
              {/* Filter Pills + Compact Publicar Button (opens + Studio) */}
              <div className="flex items-center gap-2 overflow-x-auto">
                {(
                  [
                    { id: 'descubrir', label: 'Descubrir' },
                    { id: 'siguiendo', label: 'Siguiendo' },
                  ] as const
                ).map((pill) => {
                  const active = postsFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setPostsFilter(pill.id)}
                      className={`min-h-[32px] px-3.5 py-1 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#262A44] border-[#00F0B5]/50 text-[#FFEFF2]'
                          : 'bg-[#0F1224] border-[#44475A]/50 text-[#A8AAC0] hover:text-[#FFEFF2]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => onOpenStudio('publish')}
                  className="min-h-[30px] px-3 py-1 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-[11px] font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3" aria-hidden="true" />
                  <span>Publicar</span>
                </button>
              </div>

              {/* Inline Composer */}
              {composerOpen && (
                <form
                  onSubmit={handlePublishUserPost}
                  className="rounded-2xl bg-[#0F1224] border border-[#44475A]/60 p-3.5 flex flex-col gap-2.5"
                >
                  <textarea
                    rows={2}
                    maxLength={500}
                    autoFocus
                    value={postDraft}
                    onChange={(e) => setPostDraft(e.target.value)}
                    placeholder="Escribe un mensaje para que aparezca aquí..."
                    className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/50 rounded-xl px-3.5 py-2.5 text-sm resize-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#A8AAC0] font-mono">
                      {postDraft.length}/500
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setComposerOpen(false)}
                        className="px-3.5 py-1.5 rounded-full bg-[#15182C] text-xs font-semibold text-[#A8AAC0] hover:text-[#FFEFF2]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={!postDraft.trim() || publishingPost}
                        className="px-4 py-1.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-xs font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] disabled:opacity-40"
                      >
                        {publishingPost ? 'Publicando...' : 'Publicar mensaje'}
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {postsLoading && userPosts.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#A8AAC0]">
                  Cargando mensajes de usuarios...
                </div>
              ) : userPosts.length === 0 ? (
                <div className="rounded-2xl bg-[#0F1224] border border-[#44475A]/45 p-6 text-center flex flex-col items-center gap-2.5">
                  <MessageCircle className="w-7 h-7 text-[#00F0B5]" aria-hidden="true" />
                  <p className="text-sm font-bold text-[#FFEFF2]">
                    {postsFilter === 'siguiendo'
                      ? 'Aún no hay mensajes de personas que sigues'
                      : 'Aún no hay mensajes publicados'}
                  </p>
                  <p className="text-xs text-[#A8AAC0] max-w-sm">
                    Publica un mensaje corto para conectar con la comunidad de ViroKlipz.
                  </p>
                  <button
                    type="button"
                    onClick={() => setComposerOpen(true)}
                    className="mt-1 px-4 py-2 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-xs font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A]"
                  >
                    Escribir primer mensaje
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {userPosts.map((post) => {
                    const initial = (
                      post.user.displayName ||
                      post.user.handle ||
                      'U'
                    )
                      .trim()
                      .charAt(0)
                      .toUpperCase();
                    const initialColors = [
                      'bg-[#7C3AED]',
                      'bg-[#AB1C69]',
                      'bg-[#0284C7]',
                      'bg-[#0D9488]',
                      'bg-[#D97706]',
                    ];
                    const badgeBg =
                      initialColors[
                        (post.user.handle.charCodeAt(0) || 0) % initialColors.length
                      ];
                    const commentsExpanded = openCommentsPostId === post.id;
                    const menuOpen = openMenuPostId === post.id;

                    return (
                      <article
                        key={post.id}
                        className="rounded-2xl bg-[#0F1224] border border-[#44475A]/45 p-4 flex flex-col gap-3 relative"
                      >
                        {/* Card Header: Avatar + Name + @handle · hace X + ... menu */}
                        <div className="flex items-start justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => onOpenProfile?.(post.user.handle)}
                            className="flex items-center gap-3 min-w-0 text-left flex-1"
                          >
                            <div
                              className={`w-11 h-11 rounded-full overflow-hidden flex items-center justify-center shrink-0 ${
                                post.user.avatarUrl ? 'bg-[#1A1E34]' : badgeBg
                              }`}
                            >
                              {post.user.avatarUrl ? (
                                <img
                                  src={post.user.avatarUrl}
                                  alt={post.user.displayName}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-base font-bold text-white">
                                  {initial}
                                </span>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="font-[Plus_Jakarta_Sans] text-[15px] font-bold text-[#FFEFF2] truncate flex items-center gap-1">
                                <span className="truncate">
                                  {post.user.displayName || post.user.handle}
                                </span>
                                {(post.user.isVerified ||
                                  post.user.handle.toLowerCase() === 'viroklipz') && (
                                  <VerifiedBadge size="xs" />
                                )}
                              </p>
                              <p className="text-xs text-[#A8AAC0] truncate">
                                @{post.user.handle} ·{' '}
                                {formatShortRelativeTime(post.createdAt) === 'ahora'
                                  ? 'hace un momento'
                                  : `hace ${formatShortRelativeTime(post.createdAt)}`}
                              </p>
                            </div>
                          </button>

                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMenuPostId((prev) =>
                                  prev === post.id ? null : post.id
                                )
                              }
                              aria-label="Más opciones"
                              className="w-8 h-8 rounded-full text-[#A8AAC0] hover:text-[#FFEFF2] hover:bg-[#15182C] flex items-center justify-center"
                            >
                              <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
                            </button>

                            {menuOpen && (
                              <div className="absolute right-0 top-9 z-20 w-44 rounded-xl bg-[#15182C] border border-[#44475A]/70 shadow-xl py-1 overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuPostId(null);
                                    onOpenProfile?.(post.user.handle);
                                  }}
                                  className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#FFEFF2] hover:bg-[#1A1E34]"
                                >
                                  Ver perfil
                                </button>
                                {post.userId !== currentUser.id && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuPostId(null);
                                      setSelectedPeerId(post.userId);
                                      setActiveScreen('usuarios');
                                    }}
                                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#FFEFF2] hover:bg-[#1A1E34]"
                                  >
                                    Enviar mensaje directo
                                  </button>
                                )}
                                {post.userId === currentUser.id && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeletePost(post.id)}
                                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-[#FF2E93] hover:bg-[#1A1E34] flex items-center gap-1.5"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Eliminar</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Message Body */}
                        <p className="text-[15px] text-[#E2E4FC] leading-relaxed whitespace-pre-wrap break-words">
                          {post.body}
                        </p>

                        {/* Card Footer Action Row: Heart | Comment | Share | Gift | Guardar */}
                        <div className="flex items-center justify-between pt-1 border-t border-[#44475A]/25 text-xs">
                          <button
                            type="button"
                            onClick={() => handleTogglePostLike(post.id)}
                            aria-label="Me gusta"
                            className={`inline-flex items-center gap-1.5 py-1.5 px-1.5 rounded-lg transition-colors tabular-nums ${
                              post.isLiked
                                ? 'text-[#FF2E93] font-semibold'
                                : 'text-[#E2E4FC] hover:text-[#FF2E93]'
                            }`}
                          >
                            <Heart
                              className={`w-[18px] h-[18px] ${
                                post.isLiked ? 'fill-[#FF2E93]' : ''
                              }`}
                              aria-hidden="true"
                            />
                            <span>{post.likesCount}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setOpenCommentsPostId((prev) =>
                                prev === post.id ? null : post.id
                              )
                            }
                            aria-label="Comentarios"
                            className="inline-flex items-center gap-1.5 py-1.5 px-1.5 rounded-lg text-[#E2E4FC] hover:text-[#00F0B5] transition-colors tabular-nums"
                          >
                            <MessageCircle className="w-[18px] h-[18px]" aria-hidden="true" />
                            <span>{post.commentsCount}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSharePost(post)}
                            aria-label="Compartir mensaje"
                            className="inline-flex items-center gap-1 py-1.5 px-1.5 rounded-lg text-[#E2E4FC] hover:text-[#00F0B5] transition-colors"
                          >
                            <Share2 className="w-[18px] h-[18px]" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleGiftPost(post.id)}
                            aria-label="Enviar regalo"
                            className="inline-flex items-center gap-1 py-1.5 px-1.5 rounded-lg text-[#FF2E93] hover:opacity-80 transition-opacity tabular-nums"
                          >
                            <Gift className="w-[18px] h-[18px]" aria-hidden="true" />
                            {post.giftsCount > 0 && (
                              <span className="text-[11px] font-semibold">
                                {post.giftsCount}
                              </span>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleTogglePostSave(post.id)}
                            aria-label={post.isSaved ? 'Guardado' : 'Guardar'}
                            className={`inline-flex items-center gap-1.5 py-1.5 px-1.5 rounded-lg font-medium transition-colors ${
                              post.isSaved
                                ? 'text-[#00F0B5]'
                                : 'text-[#E2E4FC] hover:text-[#00F0B5]'
                            }`}
                          >
                            <LayoutGrid className="w-[17px] h-[17px]" aria-hidden="true" />
                            <span>{post.isSaved ? 'Guardado' : 'Guardar'}</span>
                          </button>
                        </div>

                        {/* Expandable Inline Comments Drawer */}
                        {commentsExpanded && (
                          <div className="pt-2 border-t border-[#44475A]/30 flex flex-col gap-2.5">
                            {post.comments.length > 0 && (
                              <div className="flex flex-col gap-2 max-h-48 overflow-y-auto">
                                {post.comments.map((c) => (
                                  <div
                                    key={c.id}
                                    className="px-3 py-2 rounded-xl bg-[#15182C] text-xs flex flex-col gap-0.5"
                                  >
                                    <span className="font-bold text-[#FFEFF2]">
                                      @{c.user.handle}
                                    </span>
                                    <span className="text-[#E2E4FC]">{c.body}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            <form
                              onSubmit={(e) => handleSubmitPostComment(e, post.id)}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                maxLength={300}
                                value={commentDrafts[post.id] || ''}
                                onChange={(e) =>
                                  setCommentDrafts((prev) => ({
                                    ...prev,
                                    [post.id]: e.target.value,
                                  }))
                                }
                                placeholder="Escribe una respuesta..."
                                className="flex-1 min-h-[36px] bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/50 rounded-full px-3.5 py-1.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                              />
                              <button
                                type="submit"
                                disabled={!(commentDrafts[post.id] || '').trim()}
                                aria-label="Enviar respuesta"
                                className="w-8 h-8 rounded-full bg-[#AB1C69] text-[#FFEFF2] flex items-center justify-center disabled:opacity-40 shrink-0"
                              >
                                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </form>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </main>
      )}

      {/* Activity Status Selector Sheet (matching Screenshot 2) */}
      {statusSheetOpen && currentUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="activity-status-title"
          className="fixed inset-0 z-50 bg-black/65 flex items-end md:items-center justify-center"
          onClick={() => setStatusSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md bg-[#0F1224] border-t md:border border-[#44475A]/60 rounded-t-3xl md:rounded-3xl px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:pb-6 flex flex-col items-center gap-5"
          >
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={() => setStatusSheetOpen(false)}
                aria-label="Cerrar selector de estado"
                className="w-9 h-9 rounded-full bg-[#15182C] text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative w-20 h-20">
              <div className="w-20 h-20 rounded-full bg-[#1A1E34] border border-[#44475A]/60 overflow-hidden flex items-center justify-center">
                {currentUser.avatarUrl ? (
                  <img
                    src={currentUser.avatarUrl}
                    alt={currentUser.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-9 h-9 text-[#A8AAC0]" aria-hidden="true" />
                )}
              </div>
              <span
                className={`absolute bottom-0.5 right-0.5 w-5 h-5 rounded-full border-[3px] border-[#0F1224] ${currentStatusMeta.dotClass}`}
                aria-hidden="true"
              />
            </div>

            <h2
              id="activity-status-title"
              className="font-[Instrument_Sans] text-xl sm:text-[22px] font-bold text-[#FFEFF2] text-center leading-snug max-w-xs"
            >
              Elige quién puede ver si estás activo
            </h2>

            <div className="w-full rounded-2xl bg-[#15182C] border border-[#44475A]/50 divide-y divide-[#44475A]/30 overflow-hidden">
              {STATUS_OPTIONS.map((opt) => {
                const selected = currentStatus === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={savingStatus}
                    onClick={() => handleSelectStatus(opt.value)}
                    className="w-full px-4 py-3.5 text-left flex items-start justify-between gap-3 hover:bg-[#1A1E34]/70 transition-colors"
                  >
                    <div className="flex flex-col gap-1 pr-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.dotClass}`}
                          aria-hidden="true"
                        />
                        <span className="font-[Plus_Jakarta_Sans] text-sm sm:text-base font-bold text-[#FFEFF2]">
                          {opt.label}
                        </span>
                      </div>
                      <p className="text-xs text-[#A8AAC0] leading-relaxed">{opt.description}</p>
                    </div>

                    <span
                      className={`mt-1 w-6 h-6 rounded-full flex items-center justify-center shrink-0 border-2 ${
                        selected
                          ? 'border-[#FF2E93] bg-[#FF2E93]'
                          : 'border-[#44475A] bg-transparent'
                      }`}
                    >
                      {selected && <span className="w-2.5 h-2.5 rounded-full bg-white" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
