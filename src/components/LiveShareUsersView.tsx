import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Link2,
  Loader2,
  Play,
  Radio,
  RotateCw,
  Search,
  Send,
  Swords,
  User,
  Users,
} from 'lucide-react';
import { api } from '../lib/api';
import type { LiveBattleCandidate, LiveBattleInvite, UserPublic } from '../types';
import type { WsSignalEvent } from './LiveBroadcastStage';

type LiveShareTab = 'all' | 'following';

interface LiveShareUsersViewProps {
  currentUser: UserPublic | null;
  liveTitle: string;
  onClose: () => void;
  onShareExternalLink: () => Promise<void> | void;
  onJoinLiveStream?: (streamId: string) => void;
  onBattleAccepted?: (opponent: {
    id: string;
    handle: string;
    displayName: string;
  }) => void;
  subscribeWs?: (handler: (msg: WsSignalEvent) => void) => () => void;
  onNotifyToast?: (msg: string) => void;
}

export const LiveShareUsersView: React.FC<LiveShareUsersViewProps> = ({
  currentUser,
  liveTitle,
  onClose,
  onShareExternalLink,
  onJoinLiveStream,
  onBattleAccepted,
  subscribeWs,
  onNotifyToast,
}) => {
  const [activeTab, setActiveTab] = useState<LiveShareTab>('all');
  const [liveUsers, setLiveUsers] = useState<LiveBattleCandidate[]>([]);
  const [followingUsers, setFollowingUsers] = useState<LiveBattleCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteStatusByUser, setInviteStatusByUser] = useState<
    Record<string, 'pending' | 'accepted' | 'declined'>
  >({});
  const [avatarErrors, setAvatarErrors] = useState<Record<string, boolean>>({});

  const loadCandidates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (currentUser) {
        const [battleRes, invitesRes] = await Promise.all([
          api.searchBattleUsers(''),
          api.getBattleInvites().catch(() => ({ incoming: [], outgoing: [] })),
        ]);
        setLiveUsers(battleRes.liveUsers || []);
        setFollowingUsers(battleRes.followingUsers || []);

        const statusMap: Record<string, 'pending' | 'accepted' | 'declined'> = {};
        for (const inv of invitesRes.outgoing || []) {
          if (!statusMap[inv.toUserId]) {
            statusMap[inv.toUserId] = inv.status;
          }
        }
        setInviteStatusByUser(statusMap);
      } else {
        const res = await api.getActiveLiveStreams();
        setLiveUsers(
          (res.streams || []).map((s) => ({
            id: s.creatorId,
            handle: s.creator.handle,
            displayName: s.creator.displayName,
            avatarUrl: s.creator.avatarUrl,
            followersCount: s.creator.followersCount,
            isLiveNow: true,
            isFollowing: Boolean(s.isFollowing),
            liveLevel: s.creator.liveLevel ?? 0,
            liveTitle: s.title,
            liveViewersCount: s.viewerCount,
            streamId: s.id,
          }))
        );
        setFollowingUsers([]);
      }
      setAvatarErrors({});
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los usuarios.'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

  useEffect(() => {
    if (!subscribeWs) return;
    return subscribeWs((msg) => {
      if (msg.type === 'live:battle-response' && msg.invite) {
        const inv = msg.invite as LiveBattleInvite;
        setInviteStatusByUser((prev) => ({
          ...prev,
          [inv.toUserId]: inv.status,
        }));
        if (inv.status === 'accepted') {
          onBattleAccepted?.({
            id: inv.toUserId,
            handle: inv.toHandle,
            displayName: inv.toDisplayName,
          });
        }
      } else if (msg.type === 'live:started' || msg.type === 'live:ended') {
        void loadCandidates();
      }
    });
  }, [subscribeWs, onBattleAccepted, loadCandidates]);

  const visibleCandidates = useMemo(() => {
    const base = activeTab === 'following' ? followingUsers : liveUsers;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.handle.toLowerCase().includes(q) ||
        (u.liveTitle || '').toLowerCase().includes(q)
    );
  }, [activeTab, liveUsers, followingUsers, searchQuery]);

  const selectedCandidate = useMemo(() => {
    if (!selectedUserId) return null;
    return (
      liveUsers.find((u) => u.id === selectedUserId) ||
      followingUsers.find((u) => u.id === selectedUserId) ||
      null
    );
  }, [selectedUserId, liveUsers, followingUsers]);

  const handleSendBattleInvite = async (candidateOverride?: LiveBattleCandidate) => {
    const target = candidateOverride || selectedCandidate;
    if (!target) {
      onNotifyToast?.('Toca primero un usuario para enviarle la solicitud de batalla.');
      return;
    }
    if (!currentUser) {
      onNotifyToast?.('Inicia sesión para enviar invitaciones de batalla.');
      return;
    }
    if (sendingInvite) return;
    setSendingInvite(true);
    try {
      const safeTitle = liveTitle.trim();
      const message = safeTitle
        ? `¿Deseas hacer una batalla en LIVE con @${currentUser.handle}? ("${safeTitle}")`
        : `¿Deseas hacer una batalla en LIVE con @${currentUser.handle}?`;
      await api.sendBattleInvite({
        targetUserId: target.id,
        streamId: target.streamId ?? null,
        message,
      });
      setSelectedUserId(target.id);
      setInviteStatusByUser((prev) => ({ ...prev, [target.id]: 'pending' }));
      onNotifyToast?.(`Invitación de batalla enviada a @${target.handle}.`);
    } catch (err) {
      onNotifyToast?.(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar la invitación de batalla.'
      );
    } finally {
      setSendingInvite(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Compartir con usuarios en LIVE y siguiendo"
      className="absolute inset-0 z-40 bg-[#070916] text-[#E2E4FC] flex flex-col overflow-hidden select-none"
    >
      {/* Top Bar */}
      <header className="shrink-0 min-h-[56px] px-3 sm:px-5 py-2 bg-[#0F1224] border-b border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Volver a la cámara"
          className="min-h-[44px] min-w-[44px] rounded-full bg-[#15182C] border border-white/10 text-[#FFEFF2] flex items-center justify-center hover:border-[#00F0B5] transition-colors shrink-0"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        <h2 className="font-[Instrument_Sans] text-base sm:text-lg font-bold text-[#FFEFF2] truncate">
          Batalla y LIVE
        </h2>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void loadCandidates()}
            disabled={loading}
            aria-label="Actualizar usuarios"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[#15182C] border border-white/10 text-[#00F0B5] flex items-center justify-center hover:border-[#00F0B5] transition-colors disabled:opacity-50"
          >
            <RotateCw
              className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => void onShareExternalLink()}
            aria-label="Compartir enlace"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[#15182C] border border-white/10 text-[#FFEFF2] flex items-center justify-center hover:border-[#00F0B5] transition-colors"
          >
            <Link2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Two Main Segmented Buttons: Todos en LIVE vs Todos los que sigues */}
      <div className="shrink-0 px-4 pt-3 flex flex-col gap-3 max-w-2xl w-full mx-auto">
        <div
          role="tablist"
          aria-label="Filtrar usuarios"
          className="grid grid-cols-2 gap-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
            className={`min-h-[46px] px-4 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'all'
                ? 'bg-[#00F0B5] text-[#05291E] shadow-lg shadow-[#00F0B5]/20'
                : 'bg-[#15182C] text-[#A8AAC0] border border-white/10 hover:text-[#FFEFF2]'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>En LIVE</span>
            <span className="font-mono text-xs tabular-nums opacity-85">
              ({liveUsers.length})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'following'}
            onClick={() => setActiveTab('following')}
            className={`min-h-[46px] px-4 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
              activeTab === 'following'
                ? 'bg-[#00F0B5] text-[#05291E] shadow-lg shadow-[#00F0B5]/20'
                : 'bg-[#15182C] text-[#A8AAC0] border border-white/10 hover:text-[#FFEFF2]'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Siguiendo</span>
            <span className="font-mono text-xs tabular-nums opacity-85">
              ({followingUsers.length})
            </span>
          </button>
        </div>

        {/* Search input */}
        <div className="relative flex items-center">
          <Search
            className="w-4 h-4 text-[#A8AAC0] absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === 'following'
                ? 'Buscar entre los usuarios que sigues...'
                : 'Buscar usuarios que están en LIVE...'
            }
            aria-label="Buscar usuario"
            className="w-full min-h-[44px] bg-[#0F1224] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-white/10 rounded-xl pl-10 pr-4 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
          />
        </div>
      </div>

      {/* Scrollable Results List */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 max-w-2xl w-full mx-auto">
        {loading ? (
          <div className="py-14 flex flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="w-7 h-7 text-[#00F0B5] animate-spin" aria-hidden="true" />
            <p className="text-sm text-[#A8AAC0]">Cargando usuarios...</p>
          </div>
        ) : error ? (
          <div className="p-5 rounded-2xl bg-[#0F1224] border border-[#FF6E84]/40 flex flex-col items-center text-center gap-3">
            <p className="text-sm text-[#FFEFF2]">{error}</p>
            <button
              type="button"
              onClick={() => void loadCandidates()}
              className="min-h-[44px] px-5 rounded-xl bg-[#00F0B5] text-[#05291E] text-xs font-bold"
            >
              Reintentar
            </button>
          </div>
        ) : visibleCandidates.length === 0 ? (
          <div className="p-6 rounded-2xl bg-[#0F1224] border border-white/10 flex flex-col items-center text-center gap-3 mt-2">
            <div className="w-12 h-12 rounded-full bg-[#15182C] border border-[#00F0B5]/30 flex items-center justify-center text-[#00F0B5]">
              {activeTab === 'following' ? (
                <Users className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Radio className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-[#FFEFF2]">
                {searchQuery.trim()
                  ? 'Sin resultados'
                  : activeTab === 'following'
                  ? 'No sigues a ningún usuario todavía'
                  : 'No hay otros usuarios en LIVE ahora'}
              </p>
              <p className="text-xs text-[#A8AAC0] max-w-xs">
                {activeTab === 'following'
                  ? 'Cuando sigas a otros creadores aparecerán aquí para ver si están en vivo o invitarlos a batalla.'
                  : 'Cuando otros usuarios inicien un directo, aparecerán aquí para que puedas tocarlos y enviarles solicitud de batalla.'}
              </p>
            </div>
            {activeTab === 'following' && liveUsers.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className="min-h-[44px] px-4 rounded-xl bg-[#15182C] border border-white/15 text-xs font-bold text-[#FFEFF2] hover:border-[#00F0B5]"
              >
                Ver usuarios en LIVE ({liveUsers.length})
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {visibleCandidates.map((user) => {
              const showFallbackAvatar =
                !user.avatarUrl || Boolean(avatarErrors[user.id]);
              const isSelected = selectedUserId === user.id;
              const inviteStatus = inviteStatusByUser[user.id];

              return (
                <div
                  key={user.id}
                  role="button"
                  tabIndex={0}
                  onClick={() =>
                    setSelectedUserId((cur) => (cur === user.id ? null : user.id))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedUserId((cur) => (cur === user.id ? null : user.id));
                    }
                  }}
                  aria-pressed={isSelected}
                  className={`rounded-2xl p-3 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#151B33] border-2 border-[#00F0B5]'
                      : 'bg-[#0F1224] border border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`relative w-12 h-12 rounded-full bg-[#1A1E34] overflow-hidden flex items-center justify-center shrink-0 ${
                        user.isLiveNow
                          ? 'border-2 border-[#FF2E93]'
                          : 'border border-white/15'
                      }`}
                    >
                      {!showFallbackAvatar ? (
                        <img
                          src={user.avatarUrl!}
                          alt={user.displayName}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setAvatarErrors((prev) => ({
                              ...prev,
                              [user.id]: true,
                            }))
                          }
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-bold text-[#FFEFF2] truncate">
                          {user.displayName}
                        </span>
                        {isSelected && (
                          <span className="w-4 h-4 rounded-full bg-[#00F0B5] text-[#05291E] flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3" aria-hidden="true" />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-[#A8AAC0] truncate">
                        <span className="truncate">@{user.handle}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[#00F0B5]">
                          Nv. {user.liveLevel ?? 0}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {user.isLiveNow
                            ? `${user.liveViewersCount ?? 0} viendo`
                            : `${user.followersCount} seg.`}
                        </span>
                      </div>

                      {user.isLiveNow ? (
                        <div className="flex items-center gap-1.5 text-xs mt-0.5 min-w-0">
                          <span className="text-[#FF2E93] font-bold shrink-0">
                            EN LIVE
                          </span>
                          <span aria-hidden="true" className="text-[#A8AAC0]">
                            ·
                          </span>
                          <span className="truncate text-[#A8AAC0]">
                            {user.liveTitle || 'En directo'}
                          </span>
                        </div>
                      ) : (
                        <div className="text-xs text-[#A8AAC0] mt-0.5 truncate">
                          {inviteStatus === 'pending'
                            ? 'Solicitud de batalla pendiente'
                            : inviteStatus === 'accepted'
                            ? 'Batalla aceptada'
                            : inviteStatus === 'declined'
                            ? 'Batalla rechazada'
                            : 'Fuera de LIVE ahora'}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {user.isLiveNow && user.streamId && onJoinLiveStream && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onJoinLiveStream(user.streamId!);
                        }}
                        aria-label={`Ver el LIVE de @${user.handle}`}
                        className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#15182C] border border-white/15 text-[#FFEFF2] hover:border-[#00F0B5] text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                        <span className="hidden sm:inline">Ver</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedUserId(user.id);
                      }}
                      className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        inviteStatus === 'accepted'
                          ? 'bg-[#00F0B5]/20 border border-[#00F0B5] text-[#00F0B5]'
                          : inviteStatus === 'pending'
                          ? 'bg-[#15182C] border border-[#00F0B5]/50 text-[#00F0B5]'
                          : isSelected
                          ? 'bg-[#00F0B5] text-[#05291E]'
                          : 'bg-[#15182C] border border-white/15 text-[#FFEFF2] hover:border-[#00F0B5]'
                      }`}
                    >
                      <Swords className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {inviteStatus === 'accepted'
                          ? 'Aceptada'
                          : inviteStatus === 'pending'
                          ? 'Enviada'
                          : isSelected
                          ? 'Elegido'
                          : 'Batalla'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Sticky Battle Send Bar */}
      <footer className="shrink-0 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-[#0F1224] border-t border-white/10">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            {selectedCandidate ? (
              <div className="flex flex-col min-w-0">
                <span className="text-xs font-bold text-[#FFEFF2] truncate">
                  Batalla con @{selectedCandidate.handle}
                </span>
                <span className="text-[11px] text-[#00F0B5] truncate">
                  Toca Enviar para preguntar si desea hacer batalla
                </span>
              </div>
            ) : (
              <span className="text-xs text-[#A8AAC0] block truncate">
                Toca a un usuario en LIVE para invitarlo a batalla
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={sendingInvite}
            onClick={() => void handleSendBattleInvite()}
            className={`min-h-[44px] px-5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all ${
              selectedCandidate
                ? 'bg-[#00F0B5] text-[#05291E] hover:brightness-110 shadow-lg shadow-[#00F0B5]/20'
                : 'bg-[#15182C] border border-white/15 text-[#A8AAC0] hover:text-[#FFEFF2]'
            } disabled:opacity-60`}
          >
            {sendingInvite ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{sendingInvite ? 'Enviando...' : 'Enviar'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
