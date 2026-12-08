import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Check, Home, Plus, Swords, User, Users, X } from 'lucide-react';
import { AuthView } from './components/AuthView';
import { BrandLogo } from './components/BrandLogo';
import { CommunityView } from './components/CommunityView';
import { FeedView } from './components/FeedView';
import { GlobalSearchView } from './components/GlobalSearchView';
import { LandingView } from './components/LandingView';
import type { WsSignalEvent } from './components/LiveBroadcastStage';
import { LiveStudioModal, type StudioMode } from './components/LiveStudioModal';
import { LiveSummaryModal } from './components/LiveSummaryModal';
import { MessagesView } from './components/MessagesView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProfileView } from './components/ProfileView';
import { api, getAuthToken, setAuthToken } from './lib/api';
import type {
  LiveBattleInvite,
  LiveChatMessage,
  LiveSessionSummary,
  LiveStreamItem,
  NotificationItem,
  UserPublic,
  VideoItem,
} from './types';

type RouteScreen = 'landing' | 'login' | 'register' | 'app' | 'studio' | 'search';
type AppSection = 'inicio' | 'comunidad' | 'mensajes' | 'perfil';

export default function App() {
  const [screen, setScreen] = useState<RouteScreen>('landing');
  const [section, setSection] = useState<AppSection>('inicio');
  const [feedTab, setFeedTab] = useState<'para-ti' | 'en-vivo' | 'siguiendo'>('para-ti');
  const [currentUser, setCurrentUser] = useState<UserPublic | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [studioInitialMode, setStudioInitialMode] = useState<StudioMode>('publish');
  const [activeBroadcastStream, setActiveBroadcastStream] = useState<MediaStream | null>(null);
  const [activeBroadcastFacingMode, setActiveBroadcastFacingMode] = useState<'user' | 'environment'>('user');

  const [liveStreams, setLiveStreams] = useState<LiveStreamItem[]>([]);
  const [selectedStreamId, setSelectedStreamId] = useState<string | null>(null);
  const [liveChatMessages, setLiveChatMessages] = useState<LiveChatMessage[]>([]);
  const [liveViewerCount, setLiveViewerCount] = useState(0);

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [viewingHandle, setViewingHandle] = useState<string | null>(null);
  const [pendingProfileHandle, setPendingProfileHandle] = useState<string | null>(null);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [paraTiLiveStreamId, setParaTiLiveStreamId] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const [liveSummary, setLiveSummary] = useState<LiveSessionSummary | null>(null);
  const [profileStudioSignal, setProfileStudioSignal] = useState(0);
  const [incomingBattleInvites, setIncomingBattleInvites] = useState<LiveBattleInvite[]>([]);
  const [respondingBattleId, setRespondingBattleId] = useState<string | null>(null);
  const [inviteAvatarErr, setInviteAvatarErr] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light');
    root.classList.add('dark');
    localStorage.removeItem('viroklipz_theme');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#070916');
    }
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const wsSubscribersRef = useRef<Set<(msg: WsSignalEvent) => void>>(new Set());
  const currentUserIdRef = useRef<string | null>(null);
  const liveJoinStateRef = useRef<{ streamId: string | null; asBroadcaster: boolean }>({
    streamId: null,
    asBroadcaster: false,
  });

  useEffect(() => {
    currentUserIdRef.current = currentUser?.id ?? null;
  }, [currentUser?.id]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Restore session via HttpOnly cookie on initial load + handle QR ?u= profile link & Stripe ?checkout=
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qrHandle = params.get('u')?.trim().replace(/^@/, '');
    const checkoutStatus = params.get('checkout');
    if (qrHandle) {
      window.history.replaceState({}, '', window.location.pathname);
    } else if (checkoutStatus === 'success') {
      showToast('Pago confirmado en Stripe. Tus monedas se acreditarán en unos segundos.');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (checkoutStatus === 'cancel') {
      showToast('Pago cancelado. No se realizó ningún cargo.');
      window.history.replaceState({}, '', window.location.pathname);
    }

    api
      .getMe()
      .then((res) => {
        if (res.user) {
          setCurrentUser(res.user);
          if (qrHandle) {
            setViewingHandle(qrHandle);
            setSection('perfil');
            setScreen('app');
          }
        } else if (qrHandle) {
          setPendingProfileHandle(qrHandle);
          setScreen('login');
          showToast('Inicia sesión con tu correo y contraseña para ver este perfil.');
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));

    api
      .getActiveLiveStreams()
      .then((res) => setLiveStreams(res.streams))
      .catch(() => {});
  }, []);

  // Load notifications and pending battle invites when signed in
  useEffect(() => {
    if (!currentUser) {
      setNotifications([]);
      setUnreadCount(0);
      setIncomingBattleInvites([]);
      return;
    }
    api
      .getNotifications()
      .then((res) => {
        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
      })
      .catch(() => {});
    api
      .getBattleInvites()
      .then((res) => {
        setIncomingBattleInvites(res.incoming || []);
      })
      .catch(() => {});
  }, [currentUser?.id]);

  const sendWs = useCallback((payload: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const subscribeWs = useCallback((handler: (msg: WsSignalEvent) => void) => {
    wsSubscribersRef.current.add(handler);
    return () => {
      wsSubscribersRef.current.delete(handler);
    };
  }, []);

  // WebSocket real-time connection with auto-reconnect
  useEffect(() => {
    let closedByUnmount = false;
    let reconnectTimer: number | null = null;

    function connect() {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        const token = getAuthToken();
        if (token) {
          ws.send(JSON.stringify({ type: 'auth', token }));
        }
        const join = liveJoinStateRef.current;
        if (join.streamId) {
          ws.send(
            JSON.stringify({
              type: 'live:join',
              streamId: join.streamId,
              asBroadcaster: join.asBroadcaster,
            })
          );
        }
      };

      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type === 'live:started' && data.stream) {
            api
              .getActiveLiveStreams()
              .then((res) => setLiveStreams(res.streams))
              .catch(() => {
                setLiveStreams((prev) => {
                  if (prev.some((s) => s.id === data.stream.id)) return prev;
                  return [data.stream, ...prev];
                });
              });
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'live:ended' && data.streamId) {
            setLiveStreams((prev) => prev.filter((s) => s.id !== data.streamId));
            setSelectedStreamId((cur) => (cur === data.streamId ? null : cur));
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'live:battle-updated' && data.streamId) {
            setLiveStreams((prev) =>
              prev.map((s) =>
                s.id === data.streamId
                  ? {
                      ...s,
                      battleOpponentId: data.battleOpponentId ?? null,
                      battleOpponentHandle: data.battleOpponentHandle ?? null,
                      battleOpponentDisplayName: data.battleOpponentDisplayName ?? null,
                      battleId: data.battleId ?? null,
                      battleState: data.battleState ?? null,
                    }
                  : s
              )
            );
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'live:battle-state' && data.streamId) {
            setLiveStreams((prev) =>
              prev.map((s) =>
                s.id === data.streamId
                  ? {
                      ...s,
                      battleId: data.battleId ?? s.battleId ?? null,
                      battleState: data.battleState ?? null,
                    }
                  : s
              )
            );
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'live:settings-updated' && data.streamId) {
            setLiveStreams((prev) =>
              prev.map((s) =>
                s.id === data.streamId
                  ? {
                      ...s,
                      ...(typeof data.title === 'string' && data.title.trim()
                        ? { title: data.title }
                        : {}),
                      ...(data.audience ? { audience: data.audience } : {}),
                      ...(data.resolution ? { resolution: data.resolution } : {}),
                      ...(typeof data.welcomeBanner === 'string'
                        ? { welcomeBanner: data.welcomeBanner }
                        : {}),
                      ...(typeof data.audienceFavorites === 'boolean'
                        ? { audienceFavorites: data.audienceFavorites }
                        : {}),
                      ...(typeof data.vipDonorAlert === 'boolean'
                        ? { vipDonorAlert: data.vipDonorAlert }
                        : {}),
                      ...(typeof data.commentsDisabled === 'boolean'
                        ? { commentsDisabled: data.commentsDisabled }
                        : {}),
                      ...(typeof data.giftsDisabled === 'boolean'
                        ? { giftsDisabled: data.giftsDisabled }
                        : {}),
                      ...(typeof data.showAboutMe === 'boolean'
                        ? { showAboutMe: data.showAboutMe }
                        : {}),
                      ...(typeof data.allowHighlights === 'boolean'
                        ? { allowHighlights: data.allowHighlights }
                        : {}),
                      ...(typeof data.campaignTitle === 'string'
                        ? { campaignTitle: data.campaignTitle }
                        : {}),
                      ...(typeof data.campaignTarget === 'number'
                        ? { campaignTarget: data.campaignTarget }
                        : {}),
                    }
                  : s
              )
            );
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'live:sync') {
            setLiveViewerCount(data.viewerCount ?? 0);
            setLiveChatMessages(Array.isArray(data.chatMessages) ? data.chatMessages : []);
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'live:viewers') {
            setLiveViewerCount(data.viewerCount ?? 0);
          } else if (data.type === 'live:chat' && data.message) {
            setLiveChatMessages((prev) => {
              if (prev.some((m) => m.id === data.message.id)) return prev;
              return [...prev, data.message];
            });
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'notification:new' && data.notification) {
            setNotifications((prev) => {
              if (prev.some((n) => n.id === data.notification.id)) return prev;
              return [data.notification, ...prev];
            });
            setUnreadCount((c) => c + 1);
          } else if (data.type === 'wallet:updated' && data.wallet) {
            setCurrentUser((prev) =>
              prev && (!data.userId || data.userId === prev.id)
                ? {
                    ...prev,
                    coinsBalance: data.wallet.coinsBalance,
                    walletBalanceUsd: data.wallet.walletBalanceUsd,
                    donationBalanceUsd: data.wallet.donationBalanceUsd,
                    donationCoinsReceived: data.wallet.donationCoinsReceived,
                  }
                : prev
            );
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'live:battle-invite' && data.invite) {
            const inv = data.invite as LiveBattleInvite;
            if (!currentUserIdRef.current || inv.toUserId === currentUserIdRef.current) {
              setIncomingBattleInvites((prev) => {
                if (prev.some((i) => i.id === inv.id)) return prev;
                return [inv, ...prev];
              });
              showToast(`⚔️ @${inv.fromHandle} te envió solicitud de batalla.`);
            }
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'live:battle-response' && data.invite) {
            const inv = data.invite as LiveBattleInvite;
            setIncomingBattleInvites((prev) => prev.filter((i) => i.id !== inv.id));
            if (inv.fromUserId === currentUserIdRef.current) {
              showToast(
                data.action === 'accept'
                  ? `⚔️ ¡@${inv.toHandle} aceptó hacer batalla contigo!`
                  : `@${inv.toHandle} rechazó la solicitud de batalla.`
              );
            }
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          } else if (data.type === 'feed:new') {
            setRefreshSignal((s) => s + 1);
          } else if (
            typeof data.type === 'string' &&
            (data.type.startsWith('rtc:') ||
              data.type.startsWith('live:') ||
              data.type.startsWith('user:') ||
              data.type === 'studio:status' ||
              data.type === 'community:message' ||
              data.type === 'dm:message' ||
              data.type === 'support:updated')
          ) {
            wsSubscribersRef.current.forEach((fn) => fn(data as WsSignalEvent));
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (!closedByUnmount) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    }

    connect();

    return () => {
      closedByUnmount = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  // Re-authenticate WS when token changes
  useEffect(() => {
    const token = getAuthToken();
    if (token && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'auth', token }));
    }
  }, [currentUser?.id]);

  // Join / leave live stream room (works in both En vivo and Para ti)
  useEffect(() => {
    const activeStreamId =
      screen === 'app' && section === 'inicio'
        ? feedTab === 'en-vivo'
          ? selectedStreamId || liveStreams[0]?.id || null
          : feedTab === 'para-ti'
          ? paraTiLiveStreamId
          : null
        : null;

    if (activeStreamId && activeStreamId !== selectedStreamId) {
      setSelectedStreamId(activeStreamId);
    }

    const activeObj = activeStreamId ? liveStreams.find((s) => s.id === activeStreamId) : null;
    const asBroadcaster = Boolean(activeObj && currentUser?.id === activeObj.creatorId);
    liveJoinStateRef.current = { streamId: activeStreamId, asBroadcaster };

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      if (activeStreamId) {
        const token = getAuthToken();
        if (token) {
          wsRef.current.send(JSON.stringify({ type: 'auth', token }));
        }
        wsRef.current.send(
          JSON.stringify({ type: 'live:join', streamId: activeStreamId, asBroadcaster })
        );
      } else {
        wsRef.current.send(JSON.stringify({ type: 'live:leave' }));
      }
    }
  }, [screen, section, feedTab, selectedStreamId, paraTiLiveStreamId, liveStreams, currentUser?.id]);

  const handleOpenStudio = (mode: StudioMode = 'publish') => {
    if (!currentUser) {
      setScreen('login');
      showToast('Inicia sesión para crear videos o transmitir en vivo.');
      return;
    }
    setStudioInitialMode(mode);
    setScreen('studio');
  };

  const handleVideoPublished = (video: VideoItem) => {
    setScreen('app');
    setSection('inicio');
    setFeedTab('para-ti');
    setSelectedVideoId(video.id);
    setRefreshSignal((s) => s + 1);
    showToast('Tu clip fue publicado en Para ti.');
  };

  const handleLiveStarted = (
    stream: LiveStreamItem,
    mediaStream: MediaStream | null,
    facingMode: 'user' | 'environment'
  ) => {
    setActiveBroadcastStream(mediaStream);
    setActiveBroadcastFacingMode(facingMode);
    setLiveStreams((prev) => [stream, ...prev.filter((s) => s.id !== stream.id)]);
    setSelectedStreamId(stream.id);
    setLiveChatMessages([]);
    setScreen('app');
    setSection('inicio');
    setFeedTab('en-vivo');
    showToast('Transmisión En vivo iniciada.');
  };

  const handleSendLiveChat = (streamId: string, body: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'live:chat', streamId, body }));
    }
  };

  const handleEndLiveStream = async (streamId: string) => {
    try {
      const res = await api.endLive(streamId);
      if (activeBroadcastStream) {
        activeBroadcastStream.getTracks().forEach((t) => t.stop());
        setActiveBroadcastStream(null);
      }
      setLiveStreams((prev) => prev.filter((s) => s.id !== streamId));
      setSelectedStreamId(null);
      if (res.summary) {
        const s = res.summary;
        setCurrentUser((prev) =>
          prev
            ? {
                ...prev,
                liveLevel: s.liveLevel ?? prev.liveLevel,
                liveXp: s.liveXp ?? prev.liveXp,
                liveTapsCount: s.liveTapsCount ?? prev.liveTapsCount,
                liveGiftsCount: s.liveGiftsCount ?? prev.liveGiftsCount,
              }
            : prev
        );
        setLiveSummary(s);
      } else {
        showToast('Transmisión finalizada.');
      }
    } catch {
      showToast('No se pudo finalizar la transmisión.');
    }
  };

  const handleLogout = async () => {
    await api.logout().catch(() => {});
    setAuthToken(null);
    setCurrentUser(null);
    setViewingHandle(null);
    setScreen('landing');
    showToast('Sesión cerrada.');
  };

  const handleAccountDeleted = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setViewingHandle(null);
    setNotifications([]);
    setUnreadCount(0);
    setScreen('landing');
    setRefreshSignal((s) => s + 1);
    showToast('Tu cuenta fue eliminada permanentemente.');
  };

  const handleSelectVideoFromGrid = (video: VideoItem) => {
    setSelectedVideoId(video.id);
    setSection('inicio');
    setFeedTab('para-ti');
    setScreen('app');
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#0A0D1D] flex items-center justify-center">
        <BrandLogo />
      </div>
    );
  }

  return (
    <div
      className={
        screen === 'app' || screen === 'studio' || screen === 'search'
          ? 'h-dvh w-full flex flex-col bg-[#070916] text-[#E2E4FC] overflow-hidden'
          : 'min-h-screen w-full flex flex-col bg-[#0A0D1D] text-[#E2E4FC]'
      }
    >
      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="w-full shrink-0 px-4 py-2 bg-[#15182C] border-b border-[#00F0B5]/50 text-xs font-semibold text-[#FFEFF2] text-center"
        >
          {toast}
        </div>
      )}

      {screen === 'landing' && (
        <LandingView
          isAuthenticated={Boolean(currentUser)}
          onGoLogin={() => setScreen('login')}
          onGoRegister={() => setScreen('register')}
          onGoFeed={() => {
            setScreen('app');
            setSection('inicio');
          }}
        />
      )}

      {(screen === 'login' || screen === 'register' || ((screen === 'app' || screen === 'studio') && !currentUser)) && (
        <AuthView
          mode={screen === 'register' ? 'register' : 'login'}
          onSwitchMode={(m) => setScreen(m)}
          onBack={() => setScreen('landing')}
          onSuccess={(user) => {
            setCurrentUser(user);
            setScreen('app');
            if (pendingProfileHandle) {
              setViewingHandle(pendingProfileHandle);
              setPendingProfileHandle(null);
              setSection('perfil');
            } else {
              setSection('inicio');
            }
            showToast(`Bienvenido a ViroKlipz, @${user.handle}`);
          }}
        />
      )}

      {screen === 'app' && currentUser && (
        <div className="flex-1 min-h-0 flex flex-col md:flex-row bg-[#070916] text-[#E2E4FC] overflow-hidden">
          {/* Tablet Rail (md) & Desktop Left Sidebar (lg+) */}
          <aside className="hidden md:flex md:w-24 lg:w-60 xl:w-64 shrink-0 h-full bg-[#0F1224] border-r border-[#44475A]/40 md:px-2 md:py-5 lg:p-6 flex-col justify-between overflow-y-auto">
            <div className="flex flex-col items-center lg:items-stretch gap-6 lg:gap-8">
              <BrandLogo iconOnlyOnTablet onClick={() => setScreen('landing')} />

              <nav className="flex flex-col gap-1.5 w-full" aria-label="Navegación principal">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVideoId(null);
                    setSection('inicio');
                  }}
                  aria-current={section === 'inicio' ? 'page' : undefined}
                  className={`flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-4 px-1 lg:px-4 py-2.5 lg:py-3 rounded-xl text-[11px] lg:text-sm font-semibold transition-colors whitespace-nowrap ${
                    section === 'inicio'
                      ? 'bg-[#1A1E34] text-[#FFEFF2]'
                      : 'text-[#A8AAC0] hover:bg-[#15182C] hover:text-[#FFEFF2]'
                  }`}
                >
                  <Home
                    className={`w-5 h-5 shrink-0 ${section === 'inicio' ? 'text-[#FF2E93]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Inicio</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSection('comunidad')}
                  aria-current={section === 'comunidad' ? 'page' : undefined}
                  className={`flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-4 px-1 lg:px-4 py-2.5 lg:py-3 rounded-xl text-[11px] lg:text-sm font-semibold transition-colors whitespace-nowrap ${
                    section === 'comunidad'
                      ? 'bg-[#1A1E34] text-[#FFEFF2]'
                      : 'text-[#A8AAC0] hover:bg-[#15182C] hover:text-[#FFEFF2]'
                  }`}
                >
                  <Users
                    className={`w-5 h-5 shrink-0 ${section === 'comunidad' ? 'text-[#FF2E93]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Comunidad</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSection('mensajes')}
                  aria-current={section === 'mensajes' ? 'page' : undefined}
                  className={`relative flex flex-col lg:flex-row items-center justify-center lg:justify-between gap-1 lg:gap-2 px-2 lg:px-4 py-2.5 lg:py-3 rounded-xl text-[11px] lg:text-sm font-semibold transition-colors ${
                    section === 'mensajes'
                      ? 'bg-[#1A1E34] text-[#FFEFF2]'
                      : 'text-[#A8AAC0] hover:bg-[#15182C] hover:text-[#FFEFF2]'
                  }`}
                >
                  <span className="flex flex-col lg:flex-row items-center gap-1 lg:gap-4">
                    <Bell
                      className={`w-5 h-5 shrink-0 ${section === 'mensajes' ? 'text-[#FF2E93]' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Mensajes</span>
                  </span>
                  {unreadCount > 0 && (
                    <span className="lg:static absolute top-1.5 right-2.5 font-mono text-[10px] lg:text-xs text-[#00F0B5] tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setViewingHandle(null);
                    setSection('perfil');
                  }}
                  aria-current={section === 'perfil' ? 'page' : undefined}
                  className={`flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-4 px-2 lg:px-4 py-2.5 lg:py-3 rounded-xl text-[11px] lg:text-sm font-semibold transition-colors ${
                    section === 'perfil'
                      ? 'bg-[#1A1E34] text-[#FFEFF2]'
                      : 'text-[#A8AAC0] hover:bg-[#15182C] hover:text-[#FFEFF2]'
                  }`}
                >
                  <User
                    className={`w-5 h-5 shrink-0 ${section === 'perfil' ? 'text-[#FF2E93]' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Perfil</span>
                </button>
              </nav>

              <button
                type="button"
                onClick={() => handleOpenStudio('publish')}
                aria-label="Crear video o transmisión en vivo"
                className="w-12 h-12 lg:w-full lg:h-auto min-h-[44px] inline-flex items-center justify-center gap-2 lg:px-5 lg:py-3 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold whitespace-nowrap hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors"
              >
                <Plus className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Crear</span>
              </button>
            </div>

            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  setViewingHandle(null);
                  setSection('perfil');
                }}
                className="flex items-center justify-center lg:justify-start gap-3 p-2 lg:p-2.5 rounded-xl bg-[#15182C] border border-[#44475A]/40 text-left hover:bg-[#1A1E34] transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center text-[#A8AAC0] shrink-0">
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
                <div className="hidden lg:flex flex-col min-w-0">
                  <span className="text-sm font-semibold text-[#FFEFF2] truncate">
                    @{currentUser.handle}
                  </span>
                  <span className="text-xs text-[#A8AAC0] font-mono tabular-nums">
                    {currentUser.followersCount} seguidores
                  </span>
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setScreen('login')}
                aria-label="Iniciar sesión"
                className="w-12 h-11 lg:w-full py-2.5 rounded-full bg-[#1A1E34] border border-[#44475A] text-xs font-semibold text-[#FFEFF2] hover:bg-[#262A44] flex items-center justify-center mx-auto"
              >
                <User className="w-4 h-4 lg:hidden" aria-hidden="true" />
                <span className="hidden lg:inline">Iniciar sesión</span>
              </button>
            )}
          </aside>

          {/* Active Workspace */}
          <div
            className={`flex-1 flex flex-col min-w-0 min-h-0 ${
              section === 'inicio' ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            {section === 'inicio' && (
              <FeedView
                currentUser={currentUser}
                activeTab={feedTab}
                onTabChange={(tab) => {
                  setSelectedVideoId(null);
                  setFeedTab(tab);
                }}
                onOpenStudio={handleOpenStudio}
                onRequireAuth={() => setScreen('login')}
                onOpenProfile={(handle) => {
                  setViewingHandle(handle);
                  setSection('perfil');
                }}
                liveStreams={liveStreams}
                selectedStreamId={selectedStreamId}
                onSelectStream={setSelectedStreamId}
                liveChatMessages={liveChatMessages}
                liveViewerCount={liveViewerCount}
                onSendLiveChat={handleSendLiveChat}
                onEndLiveStream={handleEndLiveStream}
                refreshSignal={refreshSignal}
                initialVideoId={selectedVideoId}
                onNotifyToast={showToast}
                activeBroadcastStream={activeBroadcastStream}
                activeBroadcastFacingMode={activeBroadcastFacingMode}
                sendWs={sendWs}
                subscribeWs={subscribeWs}
                onBroadcastStreamStopped={() => setActiveBroadcastStream(null)}
                onParaTiLiveStreamChange={setParaTiLiveStreamId}
                onSyncCurrentUser={(updater) =>
                  setCurrentUser((prev) => (prev ? updater(prev) : prev))
                }
                onBattleUpdated={(updated) =>
                  setLiveStreams((prev) =>
                    prev.map((s) => (s.id === updated.id ? updated : s))
                  )
                }
              />
            )}

            {section === 'comunidad' && (
              <CommunityView
                onSelectVideo={handleSelectVideoFromGrid}
                onOpenSearch={() => setScreen('search')}
              />
            )}

            {section === 'mensajes' && (
              <MessagesView
                currentUser={currentUser}
                notifications={notifications}
                liveStreams={liveStreams}
                onSelectLiveStream={(streamId) => {
                  setSelectedVideoId(null);
                  setFeedTab('en-vivo');
                  setSelectedStreamId(streamId);
                  setSection('inicio');
                }}
                onNotificationsUpdated={(list, unread) => {
                  setNotifications(list);
                  setUnreadCount(unread);
                }}
                onUserUpdated={(u) => setCurrentUser(u)}
                onRequireAuth={() => setScreen('login')}
                onNotifyToast={showToast}
                onSelectVideo={handleSelectVideoFromGrid}
                onOpenStudio={handleOpenStudio}
                onOpenSearch={() => setScreen('search')}
                onOpenProfile={(handle) => {
                  setViewingHandle(handle);
                  setSection('perfil');
                }}
                subscribeWs={subscribeWs}
              />
            )}

            {section === 'perfil' && (
              <ProfileView
                currentUser={currentUser}
                viewingHandle={viewingHandle}
                onBackToSelf={() => setViewingHandle(null)}
                onUserUpdated={(u) => setCurrentUser(u)}
                onSyncCurrentUser={(updater) =>
                  setCurrentUser((prev) => (prev ? updater(prev) : prev))
                }
                onOpenProfile={(handle) => {
                  setViewingHandle(handle);
                  setSection('perfil');
                }}
                onLogout={handleLogout}
                onAccountDeleted={handleAccountDeleted}
                onOpenStudio={() => handleOpenStudio('publish')}
                onSelectVideo={handleSelectVideoFromGrid}
                onRequireAuth={() => setScreen('login')}
                onNotifyToast={showToast}
                refreshSignal={refreshSignal}
                openStudioSignal={profileStudioSignal}
                notifications={notifications}
                unreadCount={unreadCount}
                onNotificationsUpdated={(list, unread) => {
                  setNotifications(list);
                  setUnreadCount(unread);
                }}
                subscribeWs={subscribeWs}
              />
            )}
          </div>

          {/* Mobile Bottom Navigation Bar */}
          <nav
            className="md:hidden shrink-0 w-full bg-[#070916] border-t border-[#44475A]/40 px-2 min-h-[64px] pb-[env(safe-area-inset-bottom)]"
            aria-label="Navegación principal"
          >
            <div className="grid grid-cols-5 items-center h-full">
              <button
                type="button"
                onClick={() => {
                  setSelectedVideoId(null);
                  setSection('inicio');
                }}
                aria-current={section === 'inicio' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] ${
                  section === 'inicio' ? 'text-[#FFEFF2]' : 'text-[#A8AAC0]'
                }`}
              >
                <Home
                  className={`w-5 h-5 ${section === 'inicio' ? 'text-[#FF2E93]' : ''}`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold">Inicio</span>
              </button>

              <button
                type="button"
                onClick={() => setSection('comunidad')}
                aria-current={section === 'comunidad' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] ${
                  section === 'comunidad' ? 'text-[#FFEFF2]' : 'text-[#A8AAC0]'
                }`}
              >
                <Users
                  className={`w-5 h-5 ${section === 'comunidad' ? 'text-[#FF2E93]' : ''}`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold">Comunidad</span>
              </button>

              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleOpenStudio('publish')}
                  aria-label="Crear video o transmisión en vivo"
                  className="w-12 h-9 rounded-xl bg-[#AB1C69] text-[#FFEFF2] flex items-center justify-center border-2 border-[#00F0B5] active:scale-95 transition-transform"
                >
                  <Plus className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSection('mensajes')}
                aria-current={section === 'mensajes' ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] ${
                  section === 'mensajes' ? 'text-[#FFEFF2]' : 'text-[#A8AAC0]'
                }`}
              >
                <Bell
                  className={`w-5 h-5 ${section === 'mensajes' ? 'text-[#FF2E93]' : ''}`}
                  aria-hidden="true"
                />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-[#FF2E93]" />
                )}
                <span className="text-[11px] font-semibold">Mensajes</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setViewingHandle(null);
                  setSection('perfil');
                }}
                aria-current={section === 'perfil' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] ${
                  section === 'perfil' ? 'text-[#FFEFF2]' : 'text-[#A8AAC0]'
                }`}
              >
                <User
                  className={`w-5 h-5 ${section === 'perfil' ? 'text-[#FF2E93]' : ''}`}
                  aria-hidden="true"
                />
                <span className="text-[11px] font-semibold">Perfil</span>
              </button>
            </div>
          </nav>
        </div>
      )}

      {screen === 'search' && (
        <GlobalSearchView
          currentUser={currentUser}
          onBack={() => setScreen('app')}
          onSelectVideo={handleSelectVideoFromGrid}
          onOpenProfile={(handle) => {
            setViewingHandle(handle);
            setSection('perfil');
            setScreen('app');
          }}
        />
      )}

      {screen === 'studio' && (
        <LiveStudioModal
          initialMode={studioInitialMode}
          currentUser={currentUser}
          onClose={() => setScreen('app')}
          onVideoPublished={handleVideoPublished}
          onLiveStarted={handleLiveStarted}
          onOpenLiveStream={(streamId) => {
            void api
              .getActiveLiveStreams()
              .then((res) => setLiveStreams(res.streams))
              .catch(() => {});
            setSelectedStreamId(streamId);
            setLiveChatMessages([]);
            setScreen('app');
            setSection('inicio');
            setFeedTab('en-vivo');
          }}
          subscribeWs={subscribeWs}
          onNotifyToast={showToast}
        />
      )}

      {liveSummary && (
        <LiveSummaryModal
          summary={liveSummary}
          onClose={() => setLiveSummary(null)}
          onOpenCentroLive={() => {
            setLiveSummary(null);
            setViewingHandle(null);
            setScreen('app');
            setSection('perfil');
            setProfileStudioSignal((n) => n + 1);
          }}
          onNotifyToast={showToast}
        />
      )}

      {incomingBattleInvites.length > 0 && (() => {
        const activeInvite = incomingBattleInvites[0];
        const showFallback =
          !activeInvite.fromAvatarUrl || Boolean(inviteAvatarErr[activeInvite.id]);
        const handleReply = async (action: 'accept' | 'decline') => {
          if (respondingBattleId) return;
          setRespondingBattleId(activeInvite.id);
          try {
            await api.respondBattleInvite(activeInvite.id, action);
            setIncomingBattleInvites((prev) => prev.filter((i) => i.id !== activeInvite.id));
            if (action === 'accept') {
              showToast(`⚔️ ¡Aceptaste hacer batalla con @${activeInvite.fromHandle}!`);
              void api
                .getActiveLiveStreams()
                .then((res) => setLiveStreams(res.streams))
                .catch(() => {});
            } else {
              showToast(`Rechazaste la batalla de @${activeInvite.fromHandle}.`);
            }
          } catch (err) {
            showToast(
              err instanceof Error ? err.message : 'No se pudo responder la solicitud.'
            );
          } finally {
            setRespondingBattleId(null);
          }
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Solicitud de batalla en LIVE"
            className="fixed inset-0 z-[70] bg-[#070916]/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="w-full max-w-sm rounded-3xl bg-[#0F1224] border border-[#00F0B5]/45 p-5 flex flex-col gap-4 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-full bg-[#1A1E34] border-2 border-[#00F0B5] overflow-hidden flex items-center justify-center shrink-0">
                    {!showFallback ? (
                      <img
                        src={activeInvite.fromAvatarUrl!}
                        alt={activeInvite.fromDisplayName}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setInviteAvatarErr((prev) => ({
                            ...prev,
                            [activeInvite.id]: true,
                          }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#00F0B5]">
                      <Swords className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Solicitud de Batalla LIVE</span>
                    </div>
                    <p className="text-sm font-bold text-[#FFEFF2] truncate mt-0.5">
                      {activeInvite.fromDisplayName}
                    </p>
                    <p className="text-xs text-[#A8AAC0] truncate">
                      @{activeInvite.fromHandle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleReply('decline')}
                  disabled={respondingBattleId === activeInvite.id}
                  aria-label="Cerrar solicitud"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-[#15182C] text-[#A8AAC0] hover:text-[#FFEFF2] flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <p className="text-sm text-[#E2E4FC] bg-[#15182C] border border-white/10 rounded-2xl px-3.5 py-3 leading-relaxed">
                {activeInvite.message}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={respondingBattleId === activeInvite.id}
                  onClick={() => void handleReply('decline')}
                  className="min-h-[46px] px-4 rounded-xl bg-[#15182C] border border-white/15 text-[#FFEFF2] text-xs font-bold hover:border-[#FF6E84] transition-colors disabled:opacity-60"
                >
                  Rechazar
                </button>
                <button
                  type="button"
                  disabled={respondingBattleId === activeInvite.id}
                  onClick={() => void handleReply('accept')}
                  className="min-h-[46px] px-4 rounded-xl bg-[#00F0B5] text-[#05291E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 hover:brightness-110 transition-all disabled:opacity-60"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Aceptar batalla</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
