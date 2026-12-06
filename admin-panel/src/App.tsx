import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Check,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Power,
  RefreshCw,
  Send,
  Server,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  adminApi,
  buildAdminWsUrl,
  getAdminToken,
  getApiBaseUrl,
  setAdminToken,
  setApiBaseUrl,
} from './lib/adminApi';
import type {
  AdminMinorAccountItem,
  AdminReportItem,
  PlatformCertificatesSummary,
  ProductionHealthStatus,
  SupportTicketItem,
  UserPublic,
  WithdrawalRequestItem,
} from './types';

type DashboardSection =
  | 'overview'
  | 'support'
  | 'reports'
  | 'minors'
  | 'withdrawals'
  | 'production';

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<UserPublic | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [bootstrapAvailable, setBootstrapAvailable] = useState(false);

  // Server URL settings
  const [apiUrlInput, setApiUrlInput] = useState(() => getApiBaseUrl());
  const [serverConfigOpen, setServerConfigOpen] = useState(false);

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Master passcode gate
  const [passcode, setPasscode] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Dashboard data
  const [section, setSection] = useState<DashboardSection>('overview');
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [minors, setMinors] = useState<AdminMinorAccountItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequestItem[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketItem[]>([]);
  const [health, setHealth] = useState<ProductionHealthStatus | null>(null);
  const [certs, setCerts] = useState<PlatformCertificatesSummary | null>(null);

  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [supportFilter, setSupportFilter] = useState<'all' | 'unread' | 'closed'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [payoutNotes, setPayoutNotes] = useState<Record<string, string>>({});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const loadDashboard = useCallback(async () => {
    setRefreshing(true);
    try {
      const [ov, certRes] = await Promise.all([
        adminApi.getOverview(),
        adminApi.getCertificates().catch(() => null),
      ]);
      setReports(ov.reports || []);
      setMinors(ov.minors || []);
      setWithdrawals(ov.withdrawals || []);
      setSupportTickets(ov.supportTickets || []);
      setHealth(ov.productionHealth || null);
      if (certRes) setCerts(certRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo actualizar el panel.');
    } finally {
      setRefreshing(false);
    }
  }, [showToast]);

  const checkSession = useCallback(async () => {
    setBooting(true);
    try {
      if (!getAdminToken()) {
        setUser(null);
        setIsAdmin(false);
        return;
      }
      const meRes = await adminApi.me();
      if (!meRes.user) {
        setAdminToken(null);
        setUser(null);
        setIsAdmin(false);
        return;
      }
      setUser(meRes.user);
      const st = await adminApi.getAdminStatus();
      setIsAdmin(st.isAdmin);
      setBootstrapAvailable(st.bootstrapAvailable);
      if (st.isAdmin) {
        await loadDashboard();
      }
    } catch {
      setAdminToken(null);
      setUser(null);
      setIsAdmin(false);
    } finally {
      setBooting(false);
    }
  }, [loadDashboard]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  // Live WebSocket updates for incoming support messages & reports
  useEffect(() => {
    if (!isAdmin) return;
    const token = getAdminToken();
    if (!token) return;

    let ws: WebSocket | null = null;
    let closed = false;
    let timer: number | undefined;

    const connect = () => {
      try {
        ws = new WebSocket(buildAdminWsUrl());
        ws.onopen = () => {
          ws?.send(JSON.stringify({ type: 'auth', token }));
        };
        ws.onmessage = (evt) => {
          try {
            const payload = JSON.parse(String(evt.data || '{}')) as { type?: string };
            if (
              payload.type === 'support:updated' ||
              payload.type === 'live:ended' ||
              payload.type === 'wallet:updated'
            ) {
              void loadDashboard();
            }
          } catch {
            // ignore malformed message
          }
        };
        ws.onclose = () => {
          if (!closed) {
            timer = window.setTimeout(connect, 3500);
          }
        };
      } catch {
        // ignore ws error
      }
    };

    connect();
    return () => {
      closed = true;
      if (timer) window.clearTimeout(timer);
      ws?.close();
    };
  }, [isAdmin, loadDashboard]);

  const handleSaveApiUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^https?:\/\//i.test(apiUrlInput.trim())) {
      setLoginError('Ingresa una URL válida con https:// o http://.');
      return;
    }
    const saved = setApiBaseUrl(apiUrlInput);
    setApiUrlInput(saved);
    setServerConfigOpen(false);
    showToast('Servidor API actualizado.');
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginBusy) return;
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await adminApi.login(email.trim(), password);
      setUser(res.user);
      setPassword('');
      const st = await adminApi.getAdminStatus();
      setIsAdmin(st.isAdmin);
      setBootstrapAvailable(st.bootstrapAvailable);
      if (st.isAdmin) {
        await loadDashboard();
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlockBusy) return;
    setUnlockError(null);
    if (passcode.trim().length < 8) {
      setUnlockError('La clave maestra debe tener al menos 8 caracteres.');
      return;
    }
    setUnlockBusy(true);
    try {
      const res = bootstrapAvailable
        ? await adminApi.bootstrapAdmin(passcode.trim())
        : await adminApi.unlockAdmin(passcode.trim());
      setUser(res.user);
      setIsAdmin(true);
      setPasscode('');
      showToast('Panel de administración desbloqueado.');
      await loadDashboard();
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Clave incorrecta.');
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleLogout = () => {
    setAdminToken(null);
    setUser(null);
    setIsAdmin(false);
    setReports([]);
    setMinors([]);
    setWithdrawals([]);
    setSupportTickets([]);
    setHealth(null);
  };

  const handleReplySupport = async (ticketId: string, close = false) => {
    if (busyId) return;
    const body = (replyDrafts[ticketId] || '').trim();
    if (body.length < 2) {
      showToast('Escribe una respuesta para el usuario.');
      return;
    }
    setBusyId(`sup-${ticketId}`);
    try {
      const res = await adminApi.replySupport(ticketId, body, close);
      setSupportTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      showToast(close ? 'Respuesta enviada y consulta cerrada.' : 'Respuesta enviada al usuario.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al enviar respuesta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseSupport = async (ticketId: string) => {
    if (busyId) return;
    setBusyId(`sup-c-${ticketId}`);
    try {
      const res = await adminApi.updateSupportStatus(ticketId, 'closed');
      setSupportTickets((prev) => prev.map((t) => (t.id === ticketId ? res.ticket : t)));
      showToast('Consulta cerrada.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al cerrar consulta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveReport = async (id: string) => {
    if (busyId) return;
    setBusyId(`rep-${id}`);
    try {
      await adminApi.resolveReport(id);
      setReports((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'resolved' } : r)));
      showToast('Reporte marcado como resuelto.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al resolver reporte.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEndStream = async (streamId: string) => {
    if (busyId) return;
    setBusyId(`str-${streamId}`);
    try {
      await adminApi.endStream(streamId);
      setReports((prev) =>
        prev.map((r) => (r.streamId === streamId ? { ...r, streamIsActive: false } : r))
      );
      showToast('Transmisión LIVE finalizada.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo finalizar el LIVE.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSuspend = async (userId: string, suspend: boolean) => {
    if (busyId) return;
    setBusyId(`usr-${userId}`);
    try {
      const res = await adminApi.suspendUser(userId, suspend);
      setReports((prev) =>
        prev.map((r) =>
          r.creatorId === userId ? { ...r, creatorSuspended: res.isSuspended } : r
        )
      );
      showToast(res.isSuspended ? 'Cuenta suspendida.' : 'Cuenta reactivada.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al actualizar cuenta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyMinor = async (userId: string, verified: boolean) => {
    if (busyId) return;
    setBusyId(`min-${userId}`);
    try {
      const res = await adminApi.verifyMinor(userId, verified);
      setMinors((prev) =>
        prev.map((m) =>
          m.id === userId ? { ...m, guardianVerified: res.guardianVerified } : m
        )
      );
      showToast(res.guardianVerified ? 'Representante verificado.' : 'Verificación removida.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al verificar registro.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveWithdrawal = async (id: string, action: 'paid' | 'reject') => {
    if (busyId) return;
    setBusyId(`wd-${id}`);
    try {
      const res = await adminApi.resolveWithdrawal(id, action, payoutNotes[id]?.trim());
      setWithdrawals((prev) => prev.map((w) => (w.id === id ? res.withdrawal : w)));
      showToast(action === 'paid' ? 'Retiro marcado como pagado.' : 'Retiro rechazado.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al procesar retiro.');
    } finally {
      setBusyId(null);
    }
  };

  const unreadSupportCount = supportTickets.filter(
    (t) => t.unreadByAdmin || t.status === 'open'
  ).length;
  const openReportsCount = reports.filter((r) => r.status === 'open').length;
  const pendingMinorsCount = minors.filter((m) => !m.guardianVerified).length;
  const pendingWithdrawalsCount = withdrawals.filter((w) => w.status === 'pending').length;

  const filteredTickets = supportTickets.filter((t) => {
    if (supportFilter === 'unread') return t.unreadByAdmin || t.status === 'open';
    if (supportFilter === 'closed') return t.status === 'closed';
    return true;
  });

  if (booting) {
    return (
      <div className="min-h-screen bg-[#070916] flex items-center justify-center p-6 text-sm text-[#A8AAC0]">
        Conectando con Administración ViroKlipz...
      </div>
    );
  }

  // LOGIN SCREEN
  if (!user) {
    return (
      <div className="min-h-screen bg-[#070916] flex flex-col items-center justify-center p-5">
        {toast && (
          <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-[#0F1224] border border-[#00F0B5]/50 text-xs font-semibold text-[#FFEFF2] shadow-lg">
            {toast}
          </div>
        )}

        <div className="w-full max-w-md rounded-3xl bg-[#0F1224] border border-[#44475A]/50 p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#00F0B5]/15 text-[#00F0B5] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-[Instrument_Sans] text-xl font-bold text-[#FFEFF2]">
                  ViroKlipz Admin
                </h1>
                <p className="text-xs text-[#A8AAC0]">Panel independiente de administración</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setServerConfigOpen((v) => !v)}
              aria-label="Configurar servidor API"
              className="w-9 h-9 rounded-xl bg-[#15182C] border border-[#44475A]/60 text-[#A8AAC0] hover:text-[#FFEFF2] flex items-center justify-center"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {serverConfigOpen && (
            <form
              onSubmit={handleSaveApiUrl}
              className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/60 flex flex-col gap-2"
            >
              <label htmlFor="api-base-url" className="text-[11px] font-semibold text-[#A8AAC0]">
                URL del servidor principal ViroKlipz
              </label>
              <div className="flex gap-2">
                <input
                  id="api-base-url"
                  type="url"
                  required
                  value={apiUrlInput}
                  onChange={(e) => setApiUrlInput(e.target.value)}
                  className="flex-1 bg-[#070916] text-[#FFEFF2] border border-[#44475A]/60 rounded-xl px-3 py-2 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-xl bg-[#00F0B5] text-[#052E24] text-xs font-extrabold"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          {loginError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-[#A70138]/30 border border-[#FF6E84]/60 text-xs text-[#FFB2B9]"
            >
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="admin-email" className="text-xs font-semibold text-[#A8AAC0]">
                Correo del administrador
              </label>
              <input
                id="admin-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="admin-password" className="text-xs font-semibold text-[#A8AAC0]">
                Contraseña
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
              />
            </div>

            <button
              type="submit"
              disabled={loginBusy}
              className="min-h-[48px] px-5 py-3 rounded-full bg-[#00F0B5] text-[#052E24] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 transition-all disabled:opacity-60"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              <span>{loginBusy ? 'Ingresando...' : 'Iniciar sesión'}</span>
            </button>
          </form>

          <p className="text-[11px] text-[#A8AAC0] text-center truncate">
            Conectando a: {getApiBaseUrl()}
          </p>
        </div>
      </div>
    );
  }

  // MASTER PASSCODE UNLOCK / FIRST-RUN BOOTSTRAP
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#070916] flex flex-col items-center justify-center p-5">
        {toast && (
          <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-[#0F1224] border border-[#00F0B5]/50 text-xs font-semibold text-[#FFEFF2] shadow-lg">
            {toast}
          </div>
        )}

        <div className="w-full max-w-md rounded-3xl bg-[#0F1224] border border-[#44475A]/50 p-6 sm:p-8 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#00F0B5]/15 text-[#00F0B5] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-[Instrument_Sans] text-lg font-bold text-[#FFEFF2]">
                  {bootstrapAvailable ? 'Configurar clave maestra' : 'Desbloquear panel'}
                </h1>
                <p className="text-xs text-[#A8AAC0]">@{user.handle}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-xl bg-[#15182C] border border-[#44475A]/60 text-xs font-semibold text-[#A8AAC0] hover:text-[#FFEFF2]"
            >
              Salir
            </button>
          </div>

          <p className="text-xs text-[#A8AAC0] leading-relaxed">
            {bootstrapAvailable
              ? 'Define la clave maestra inicial (mínimo 8 caracteres) para administrar mensajes de soporte, reportes, retiros y verificación de menores.'
              : 'Ingresa la clave maestra de administración de ViroKlipz para continuar.'}
          </p>

          {unlockError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-[#A70138]/30 border border-[#FF6E84]/60 text-xs text-[#FFB2B9]"
            >
              {unlockError}
            </div>
          )}

          <form onSubmit={handleUnlock} className="flex flex-col gap-3">
            <input
              type="password"
              required
              minLength={8}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder={
                bootstrapAvailable
                  ? 'Nueva clave maestra (mín. 8 caracteres)'
                  : 'Clave maestra de administración'
              }
              className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
            />
            <button
              type="submit"
              disabled={unlockBusy}
              className="min-h-[48px] px-5 py-3 rounded-full bg-[#00F0B5] text-[#052E24] text-sm font-extrabold hover:brightness-110 transition-all disabled:opacity-60"
            >
              {unlockBusy
                ? 'Validando...'
                : bootstrapAvailable
                ? 'Activar administración'
                : 'Desbloquear panel'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems: Array<{
    id: DashboardSection;
    label: string;
    badge?: number;
    icon: React.ReactNode;
  }> = [
    {
      id: 'overview',
      label: 'Resumen',
      icon: <LayoutDashboard className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'support',
      label: 'Mensajes',
      badge: unreadSupportCount,
      icon: <MessageSquare className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'reports',
      label: 'Reportes LIVE',
      badge: openReportsCount,
      icon: <ShieldAlert className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'minors',
      label: 'Menores',
      badge: pendingMinorsCount,
      icon: <UserCheck className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'withdrawals',
      label: 'Retiros USDT',
      badge: pendingWithdrawalsCount,
      icon: <Banknote className="w-4 h-4" aria-hidden="true" />,
    },
    {
      id: 'production',
      label: 'Producción',
      icon: <Server className="w-4 h-4" aria-hidden="true" />,
    },
  ];

  return (
    <div className="min-h-screen bg-[#070916] flex flex-col lg:flex-row">
      {toast && (
        <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-[#0F1224] border border-[#00F0B5]/50 text-xs font-semibold text-[#FFEFF2] shadow-lg">
          {toast}
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col bg-[#0F1224] border-r border-[#44475A]/40 p-5 gap-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#00F0B5]/15 text-[#00F0B5] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2] truncate">
              ViroKlipz Admin
            </h1>
            <p className="text-[11px] text-[#A8AAC0] truncate">@{user.handle}</p>
          </div>
        </div>

        <nav className="flex flex-col gap-1.5 flex-1">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors text-left ${
                section === item.id
                  ? 'bg-[#00F0B5] text-[#052E24] font-extrabold'
                  : 'text-[#A8AAC0] hover:bg-[#15182C] hover:text-[#FFEFF2]'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    section === item.id
                      ? 'bg-[#052E24] text-[#00F0B5]'
                      : 'bg-[#FF2D78] text-white'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <button
          type="button"
          onClick={handleLogout}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-xs font-semibold text-[#FFEFF2] inline-flex items-center justify-center gap-2 hover:bg-[#1A1E34]"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span>Cerrar sesión</span>
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[#00F0B5] lg:hidden shrink-0" aria-hidden="true" />
            <h2 className="font-[Instrument_Sans] text-lg sm:text-xl font-bold text-[#FFEFF2] truncate">
              {navItems.find((n) => n.id === section)?.label || 'Administración'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              disabled={refreshing}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-xs font-semibold text-[#FFEFF2] inline-flex items-center gap-1.5 hover:bg-[#1A1E34]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Actualizar</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden min-h-[38px] px-3 py-1.5 rounded-xl bg-[#15182C] border border-[#44475A]/50 text-xs font-semibold text-[#A8AAC0]"
            >
              Salir
            </button>
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="lg:hidden flex items-center gap-2 overflow-x-auto px-4 py-2.5 border-b border-[#44475A]/30 bg-[#0F1224]">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 ${
                section === item.id
                  ? 'bg-[#00F0B5] text-[#052E24]'
                  : 'bg-[#15182C] text-[#A8AAC0]'
              }`}
            >
              <span>{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#FF2D78] text-white text-[10px]">
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-16 flex flex-col gap-6">
          {section === 'overview' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <button
                  type="button"
                  onClick={() => setSection('support')}
                  className="p-4 rounded-2xl bg-[#0F1224] border border-[#00F0B5]/35 text-left hover:bg-[#15182C] transition-colors"
                >
                  <p className="text-xs text-[#A8AAC0]">Mensajes de usuarios</p>
                  <p className="font-[Instrument_Sans] text-2xl font-bold text-[#00F0B5] mt-1 tabular-nums">
                    {unreadSupportCount}
                  </p>
                  <p className="text-[11px] text-[#A8AAC0] mt-1">
                    {supportTickets.length} conversaciones totales
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSection('reports')}
                  className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 text-left hover:bg-[#15182C] transition-colors"
                >
                  <p className="text-xs text-[#A8AAC0]">Reportes LIVE abiertos</p>
                  <p className="font-[Instrument_Sans] text-2xl font-bold text-[#FF6DAF] mt-1 tabular-nums">
                    {openReportsCount}
                  </p>
                  <p className="text-[11px] text-[#A8AAC0] mt-1">
                    {reports.length} reportes registrados
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSection('minors')}
                  className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 text-left hover:bg-[#15182C] transition-colors"
                >
                  <p className="text-xs text-[#A8AAC0]">Menores por verificar</p>
                  <p className="font-[Instrument_Sans] text-2xl font-bold text-[#FFD085] mt-1 tabular-nums">
                    {pendingMinorsCount}
                  </p>
                  <p className="text-[11px] text-[#A8AAC0] mt-1">
                    {minors.length} cuentas registradas
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSection('withdrawals')}
                  className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 text-left hover:bg-[#15182C] transition-colors"
                >
                  <p className="text-xs text-[#A8AAC0]">Retiros pendientes</p>
                  <p className="font-[Instrument_Sans] text-2xl font-bold text-[#FFEFF2] mt-1 tabular-nums">
                    {pendingWithdrawalsCount}
                  </p>
                  <p className="text-[11px] text-[#A8AAC0] mt-1">
                    {withdrawals.length} retiros totales
                  </p>
                </button>
              </div>

              <section className="rounded-3xl bg-[#0F1224] border border-[#44475A]/50 p-5 flex flex-col gap-3">
                <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                  Últimos mensajes de usuarios a Administración
                </h3>
                {supportTickets.length === 0 ? (
                  <p className="text-xs text-[#A8AAC0]">
                    No hay mensajes pendientes de usuarios.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {supportTickets.slice(0, 4).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSection('support')}
                        className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex items-center justify-between gap-3 text-left hover:bg-[#1A1E34]"
                      >
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold text-[#FFEFF2] truncate">
                            {t.subject}
                          </p>
                          <p className="text-[11px] text-[#A8AAC0] truncate">
                            @{t.userHandle} · {t.messages[t.messages.length - 1]?.body}
                          </p>
                        </div>
                        <span className="text-[11px] font-bold text-[#00F0B5] shrink-0">
                          {t.unreadByAdmin ? 'Nuevo' : formatDate(t.updatedAt)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {section === 'support' && (
            <section className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: `Todos (${supportTickets.length})` },
                    { id: 'unread', label: `Pendientes (${unreadSupportCount})` },
                    {
                      id: 'closed',
                      label: `Cerrados (${supportTickets.filter((t) => t.status === 'closed').length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSupportFilter(f.id)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      supportFilter === f.id
                        ? 'bg-[#00F0B5]/15 border-[#00F0B5] text-[#00F0B5]'
                        : 'bg-[#0F1224] border-[#44475A]/50 text-[#A8AAC0]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {filteredTickets.length === 0 ? (
                <div className="p-8 rounded-3xl bg-[#0F1224] border border-[#44475A]/40 text-center text-sm text-[#A8AAC0]">
                  No hay mensajes en esta categoría.
                </div>
              ) : (
                filteredTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className={`p-4 sm:p-5 rounded-2xl bg-[#0F1224] border flex flex-col gap-3 ${
                      ticket.unreadByAdmin ? 'border-[#00F0B5]/60' : 'border-[#44475A]/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm sm:text-base font-bold text-[#FFEFF2]">
                          {ticket.subject}
                        </p>
                        <p className="text-xs text-[#A8AAC0] mt-0.5">
                          {ticket.userDisplayName} (@{ticket.userHandle}) · {ticket.userEmail} ·{' '}
                          {formatDate(ticket.updatedAt)}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border uppercase ${
                          ticket.status === 'answered'
                            ? 'bg-[#00F0B5]/15 border-[#00F0B5]/45 text-[#00F0B5]'
                            : ticket.status === 'closed'
                            ? 'bg-[#15182C] border-[#44475A] text-[#A8AAC0]'
                            : 'bg-[#FFB84D]/20 border-[#FFB84D]/45 text-[#FFD085]'
                        }`}
                      >
                        {ticket.status === 'answered'
                          ? 'Respondido'
                          : ticket.status === 'closed'
                          ? 'Cerrado'
                          : 'Abierto'}
                      </span>
                    </div>

                    <div className="flex flex-col gap-2 max-h-60 overflow-y-auto bg-[#070916]/70 rounded-xl p-3 border border-[#44475A]/30">
                      {ticket.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-3 rounded-xl text-xs ${
                            m.senderRole === 'admin'
                              ? 'bg-[#00F0B5]/10 border border-[#00F0B5]/35 text-[#FFEFF2]'
                              : 'bg-[#15182C] border border-[#44475A]/40 text-[#E2E4FC]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1 text-[11px]">
                            <span className="font-bold text-[#00F0B5]">
                              {m.senderRole === 'admin'
                                ? 'Administración ViroKlipz'
                                : `@${ticket.userHandle}`}
                            </span>
                            <span className="text-[#A8AAC0]">{formatDate(m.createdAt)}</span>
                          </div>
                          <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={replyDrafts[ticket.id] ?? ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [ticket.id]: e.target.value,
                          }))
                        }
                        placeholder="Escribe una respuesta para el usuario..."
                        className="flex-1 bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                      />
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void handleReplySupport(ticket.id, false)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-[#00F0B5] text-[#052E24] text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Responder</span>
                      </button>
                      {ticket.status !== 'closed' && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleCloseSupport(ticket.id)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#15182C] border border-[#44475A] text-xs font-semibold text-[#A8AAC0] hover:text-[#FFEFF2]"
                        >
                          Cerrar
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {section === 'reports' && (
            <section className="flex flex-col gap-3">
              {reports.length === 0 ? (
                <div className="p-8 rounded-3xl bg-[#0F1224] border border-[#44475A]/40 text-center text-sm text-[#A8AAC0]">
                  No hay reportes registrados en transmisiones LIVE.
                </div>
              ) : (
                reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#FFEFF2]">
                          {rep.streamTitle || 'Transmisión LIVE'} · @{rep.creatorHandle}
                        </p>
                        <p className="text-xs text-[#E2E4FC] mt-1">{rep.reason}</p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          rep.status === 'resolved'
                            ? 'bg-[#00F0B5]/15 border-[#00F0B5]/40 text-[#00F0B5]'
                            : 'bg-[#FFB84D]/20 border-[#FFB84D]/45 text-[#FFD085]'
                        }`}
                      >
                        {rep.status === 'resolved' ? 'Resuelto' : 'Abierto'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {rep.status === 'open' && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleResolveReport(rep.id)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#15182C] border border-[#00F0B5]/50 text-xs font-bold text-[#00F0B5] inline-flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Marcar resuelto</span>
                        </button>
                      )}
                      {rep.streamIsActive && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleEndStream(rep.streamId)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#A70138] text-xs font-bold text-white inline-flex items-center gap-1.5"
                        >
                          <Power className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Finalizar LIVE</span>
                        </button>
                      )}
                      {rep.creatorId && (
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() =>
                            void handleToggleSuspend(rep.creatorId, !rep.creatorSuspended)
                          }
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 ${
                            rep.creatorSuspended
                              ? 'bg-[#00F0B5]/15 border-[#00F0B5] text-[#00F0B5]'
                              : 'bg-[#15182C] border-[#FF6E84]/50 text-[#FF8CA2]'
                          }`}
                        >
                          <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {rep.creatorSuspended ? 'Reactivar cuenta' : 'Suspender cuenta'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {section === 'minors' && (
            <section className="flex flex-col gap-3">
              {minors.length === 0 ? (
                <div className="p-8 rounded-3xl bg-[#0F1224] border border-[#44475A]/40 text-center text-sm text-[#A8AAC0]">
                  No hay cuentas de menores de 18 años registradas.
                </div>
              ) : (
                minors.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#FFEFF2] truncate">
                        {m.displayName} (@{m.handle})
                      </p>
                      <p className="text-xs text-[#A8AAC0] truncate">
                        Representante:{' '}
                        {m.guardianApproval
                          ? `${m.guardianApproval.firstName} ${m.guardianApproval.lastName}`
                          : 'No registrado'}{' '}
                        · Doc: {m.guardianApproval?.idNumber || 'N/A'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleVerifyMinor(m.id, !m.guardianVerified)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#15182C] border border-[#00F0B5]/50 text-xs font-bold text-[#00F0B5] inline-flex items-center gap-1.5"
                    >
                      <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {m.guardianVerified ? 'Quitar verificación' : 'Verificar representante'}
                      </span>
                    </button>
                  </div>
                ))
              )}
            </section>
          )}

          {section === 'withdrawals' && (
            <section className="flex flex-col gap-3">
              {withdrawals.length === 0 ? (
                <div className="p-8 rounded-3xl bg-[#0F1224] border border-[#44475A]/40 text-center text-sm text-[#A8AAC0]">
                  No hay retiros registrados.
                </div>
              ) : (
                withdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#FFEFF2]">
                          ${w.amountUsd.toFixed(2)} USDT · @{w.userHandle}
                        </p>
                        <p className="text-xs text-[#A8AAC0] mt-0.5">
                          {w.method.replace('_', ' ').toUpperCase()} · {w.accountHolderName} ·{' '}
                          {w.destination}
                        </p>
                        {w.adminNote && (
                          <p className="text-[11px] text-[#00F0B5] mt-1">{w.adminNote}</p>
                        )}
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#15182C] border border-white/15 text-[11px] font-bold text-[#FFEFF2] uppercase">
                        {w.status}
                      </span>
                    </div>

                    {w.status === 'pending' && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={payoutNotes[w.id] ?? ''}
                          onChange={(e) =>
                            setPayoutNotes((prev) => ({ ...prev, [w.id]: e.target.value }))
                          }
                          placeholder="Hash o referencia (opcional)"
                          className="flex-1 bg-[#15182C] text-[#FFEFF2] border border-[#44475A]/60 rounded-xl px-3 py-2 text-xs"
                        />
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleResolveWithdrawal(w.id, 'paid')}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#00F0B5] text-[#052E24] text-xs font-extrabold inline-flex items-center justify-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Marcar pagado</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleResolveWithdrawal(w.id, 'reject')}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#A70138] text-white text-xs font-bold inline-flex items-center justify-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Rechazar</span>
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>
          )}

          {section === 'production' && health && (
            <section className="rounded-3xl bg-[#0F1224] border border-[#44475A]/50 p-5 flex flex-col gap-4">
              <h3 className="font-[Instrument_Sans] text-base sm:text-lg font-bold text-[#FFEFF2]">
                Servicios de plataforma y certificados
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                  <span className="text-[#A8AAC0]">Base de datos</span>
                  <span className="font-bold text-[#00F0B5]">
                    {health.sqliteWal ? 'SQLite WAL' : 'JSON'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                  <span className="text-[#A8AAC0]">FFmpeg</span>
                  <span className="font-bold text-[#FFEFF2]">
                    {health.ffmpegAvailable ? 'Activo' : 'Inactivo'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                  <span className="text-[#A8AAC0]">Almacenamiento nube</span>
                  <span className="font-bold text-[#FFEFF2]">
                    {health.cloudStorageConfigured ? 'S3 / R2 CDN' : 'Volumen local'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                  <span className="text-[#A8AAC0]">Correo (Resend / SMTP)</span>
                  <span className="font-bold text-[#FFEFF2]">
                    {health.emailConfigured ? 'Configurado' : 'Pendiente'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                  <span className="text-[#A8AAC0]">WebRTC TURN</span>
                  <span className="font-bold text-[#FFEFF2]">
                    {health.turnConfigured ? 'STUN + TURN' : 'Solo STUN'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                  <span className="text-[#A8AAC0]">Web Push VAPID</span>
                  <span className="font-bold text-[#00F0B5]">
                    {health.webPushConfigured ? 'Persistente' : 'Sesión'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                  <span className="text-[#A8AAC0]">Certificado X.509 SSL/TLS</span>
                  <span className="font-bold text-[#00F0B5]">
                    {health.tlsCertificateReady ? 'Root CA + TLS Activo' : 'Pendiente'}
                  </span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                  <span className="text-[#A8AAC0]">Firma ECDSA P-256</span>
                  <span className="font-bold text-[#00F0B5]">
                    {health.ecdsaSigningReady ? 'Activa' : 'Pendiente'}
                  </span>
                </div>
              </div>

              {certs && (
                <div className="p-3.5 rounded-2xl bg-[#070916] border border-[#44475A]/40 font-mono text-[11px] text-[#A8AAC0] flex flex-col gap-1">
                  <p className="text-[#00F0B5] font-bold">Huellas criptográficas del servidor</p>
                  <p className="truncate">Root CA: {certs.rootCa.fingerprintSha256}</p>
                  <p className="truncate">Server TLS: {certs.serverTls.fingerprintSha256}</p>
                  <p className="truncate">ECDSA Key: {certs.signingAuthority.keyFingerprintSha256}</p>
                </div>
              )}

              {(!health.turnConfigured || !health.emailConfigured) && (
                <div className="p-3.5 rounded-2xl bg-[#FFB84D]/15 border border-[#FFB84D]/40 flex items-start gap-2.5 text-xs text-[#FFD085]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <p>
                    Configura tus variables externas en el servidor principal para activar correo real, TURN 4G/5G y almacenamiento en la nube.
                  </p>
                </div>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
