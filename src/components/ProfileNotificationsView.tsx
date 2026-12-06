import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  CheckCheck,
  Gift,
  Heart,
  MessageCircle,
  Sparkles,
  User,
  UserPlus,
} from 'lucide-react';
import { api } from '../lib/api';
import type { NotificationItem } from '../types';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

interface ProfileNotificationsViewProps {
  notifications: NotificationItem[];
  unreadCount: number;
  onBack: () => void;
  onNotificationsUpdated: (list: NotificationItem[], unread: number) => void;
  onOpenProfile: (handle: string) => void;
  onNotifyToast: (msg: string) => void;
}

type NotifFilter = 'all' | 'followers' | 'likes' | 'donations';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const diffMin = Math.max(0, Math.floor(diffMs / 60000));
  if (diffMin < 1) return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `Hace ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `Hace ${diffD} d`;
  return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
}

export const ProfileNotificationsView: React.FC<ProfileNotificationsViewProps> = ({
  notifications,
  unreadCount,
  onBack,
  onNotificationsUpdated,
  onOpenProfile,
  onNotifyToast,
}) => {
  const [filter, setFilter] = useState<NotifFilter>('all');
  const [markingRead, setMarkingRead] = useState(false);
  const [pushSupported] = useState(
    () =>
      typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (!pushSupported) return;
    let active = true;
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (active) setPushSubscribed(Boolean(sub));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pushSupported]);

  const handleTogglePush = async () => {
    if (!pushSupported || pushBusy) return;
    setPushBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (pushSubscribed) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await api.unsubscribePush(sub.endpoint).catch(() => {});
          await sub.unsubscribe().catch(() => {});
        } else {
          await api.unsubscribePush().catch(() => {});
        }
        setPushSubscribed(false);
        onNotifyToast('Alertas Push desactivadas en este dispositivo.');
      } else {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
          onNotifyToast('Debes permitir las notificaciones en los ajustes de tu dispositivo.');
          return;
        }
        const { publicKey } = await api.getPushVapidKey();
        const applicationServerKey = urlBase64ToUint8Array(publicKey);
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey.buffer as ArrayBuffer,
        });
        await api.subscribePush(sub.toJSON());
        setPushSubscribed(true);
        onNotifyToast('Alertas Push activadas en este dispositivo.');
      }
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : 'No se pudo configurar el servicio Push.'
      );
    } finally {
      setPushBusy(false);
    }
  };

  const filtered = notifications.filter((n) => {
    if (filter === 'followers') return n.type === 'new_follower';
    if (filter === 'likes') return n.type === 'like' || n.type === 'comment';
    if (filter === 'donations') return n.type === 'donation';
    return true;
  });

  const handleMarkAllRead = async () => {
    if (markingRead || unreadCount === 0) return;
    setMarkingRead(true);
    try {
      await api.markAllNotificationsRead();
      onNotificationsUpdated(
        notifications.map((n) => ({ ...n, isRead: true })),
        0
      );
      onNotifyToast('Todas las notificaciones marcadas como leídas.');
    } catch {
      onNotifyToast('No se pudieron actualizar las notificaciones.');
    } finally {
      setMarkingRead(false);
    }
  };

  const renderTypeBadge = (type: NotificationItem['type']) => {
    if (type === 'like') {
      return (
        <span className="w-6 h-6 rounded-full bg-[#FF2E93] text-white border-2 border-[#0F1224] flex items-center justify-center">
          <Heart className="w-3 h-3 fill-current" aria-hidden="true" />
        </span>
      );
    }
    if (type === 'new_follower') {
      return (
        <span className="w-6 h-6 rounded-full bg-[#00F0B5] text-[#052E24] border-2 border-[#0F1224] flex items-center justify-center">
          <UserPlus className="w-3 h-3" aria-hidden="true" />
        </span>
      );
    }
    if (type === 'donation') {
      return (
        <span className="w-6 h-6 rounded-full bg-[#FFB84D] text-[#2A1800] border-2 border-[#0F1224] flex items-center justify-center">
          <Gift className="w-3 h-3" aria-hidden="true" />
        </span>
      );
    }
    if (type === 'comment') {
      return (
        <span className="w-6 h-6 rounded-full bg-[#00F0B5] text-[#052E24] border-2 border-[#0F1224] flex items-center justify-center">
          <MessageCircle className="w-3 h-3" aria-hidden="true" />
        </span>
      );
    }
    return (
      <span className="w-6 h-6 rounded-full bg-[#AB1C69] text-white border-2 border-[#0F1224] flex items-center justify-center">
        <Sparkles className="w-3 h-3" aria-hidden="true" />
      </span>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
      <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver al perfil"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Perfil</span>
          </button>
          <div className="min-w-0 flex items-center gap-2">
            <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
              Notificaciones
            </h1>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#FF2E93] text-white text-[11px] font-bold tabular-nums shrink-0">
                {unreadCount}
              </span>
            )}
          </div>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            disabled={markingRead}
            onClick={handleMarkAllRead}
            className="min-h-[40px] px-3 py-1.5 rounded-full bg-[#15182C] border border-[#00F0B5]/50 text-xs font-semibold text-[#00F0B5] inline-flex items-center gap-1.5 hover:bg-[#1A1E34] transition-colors shrink-0 disabled:opacity-60"
          >
            <CheckCheck className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">Marcar leídas</span>
            <span className="sm:hidden">Leídas</span>
          </button>
        )}
      </header>

      <div className="px-4 sm:px-6 lg:px-8 py-3 border-b border-[#44475A]/30 max-w-3xl w-full mx-auto flex items-center gap-2 overflow-x-auto">
        {(
          [
            { id: 'all', label: 'Todas' },
            { id: 'followers', label: 'Seguidores' },
            { id: 'likes', label: 'Me gusta y comentarios' },
            { id: 'donations', label: 'Donaciones' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              filter === tab.id
                ? 'bg-[#00F0B5] text-[#052E24]'
                : 'bg-[#15182C] border border-[#44475A]/50 text-[#A8AAC0] hover:text-[#FFEFF2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col gap-3">
        {pushSupported && (
          <div className="p-4 rounded-2xl bg-[#0F1224] border border-[#00F0B5]/35 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-[#00F0B5]/15 text-[#00F0B5] flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-[#FFEFF2]">
                  Alertas Push en tiempo real
                </p>
                <p className="text-[11px] text-[#A8AAC0]">
                  Recibe avisos cuando comience un LIVE que sigues, recibas donaciones o seguidores.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleTogglePush}
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-extrabold transition-colors shrink-0 disabled:opacity-60 ${
                pushSubscribed
                  ? 'bg-[#15182C] border border-[#00F0B5] text-[#00F0B5]'
                  : 'bg-[#00F0B5] text-[#052E24] hover:brightness-110'
              }`}
            >
              {pushBusy
                ? 'Configurando...'
                : pushSubscribed
                ? 'Push activo (Desactivar)'
                : 'Activar alertas Push'}
            </button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 py-16 px-4">
            <div className="w-16 h-16 rounded-full bg-[#15182C] border border-[#44475A]/60 flex items-center justify-center text-[#00F0B5]">
              <Bell className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                Sin notificaciones en esta sección
              </p>
              <p className="text-xs sm:text-sm text-[#A8AAC0] max-w-xs">
                Aquí aparecerán cuando otros usuarios te sigan, den me gusta a tus videos o te envíen regalos.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filtered.map((n) => {
              const canOpenActor = Boolean(n.actorHandle);
              return (
                <div
                  key={n.id}
                  onClick={() => {
                    if (n.actorHandle) {
                      onBack();
                      onOpenProfile(n.actorHandle);
                    }
                  }}
                  role={canOpenActor ? 'button' : undefined}
                  tabIndex={canOpenActor ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (canOpenActor && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onBack();
                      onOpenProfile(n.actorHandle!);
                    }
                  }}
                  className={`p-4 rounded-2xl border flex items-start gap-3.5 transition-colors ${
                    !n.isRead
                      ? 'bg-[#131730] border-[#00F0B5]/45'
                      : 'bg-[#0F1224] border-[#44475A]/45'
                  } ${canOpenActor ? 'cursor-pointer hover:bg-[#1A1E34]' : ''}`}
                >
                  <div className="relative shrink-0">
                    <div className="w-12 h-12 rounded-full bg-[#1A1E34] border border-[#44475A]/60 overflow-hidden flex items-center justify-center">
                      {n.actorAvatarUrl ? (
                        <img
                          src={n.actorAvatarUrl}
                          alt={n.actorDisplayName || n.actorHandle || 'Usuario'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-[#A8AAC0]" aria-hidden="true" />
                      )}
                    </div>
                    <div className="absolute -bottom-1 -right-1">{renderTypeBadge(n.type)}</div>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#FFEFF2] leading-snug">{n.title}</p>
                      <span className="text-[11px] text-[#A8AAC0] whitespace-nowrap shrink-0">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-[#A8AAC0] line-clamp-2">{n.body}</p>
                    {n.actorHandle && (
                      <span className="text-[11px] font-semibold text-[#00F0B5] mt-0.5">
                        Ver perfil de @{n.actorHandle}
                      </span>
                    )}
                  </div>

                  {!n.isRead && (
                    <span
                      className="w-2.5 h-2.5 rounded-full bg-[#FF2E93] shrink-0 mt-1.5"
                      aria-label="Sin leer"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};
