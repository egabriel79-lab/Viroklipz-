import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  Check,
  KeyRound,
  MessageSquare,
  Power,
  RefreshCw,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AdminMinorAccountItem,
  AdminReportItem,
  ProductionHealthStatus,
  SupportTicketItem,
  UserPublic,
  WithdrawalRequestItem,
} from '../types';
import type { WsSignalEvent } from './LiveBroadcastStage';

interface AdminModerationViewProps {
  onBack: () => void;
  onUserUpdated: (user: UserPublic) => void;
  onNotifyToast: (msg: string) => void;
  subscribeWs?: (handler: (msg: WsSignalEvent) => void) => () => void;
}

type AdminTab = 'reports' | 'support' | 'minors' | 'withdrawals' | 'health';

export const AdminModerationView: React.FC<AdminModerationViewProps> = ({
  onBack,
  onUserUpdated,
  onNotifyToast,
  subscribeWs,
}) => {
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [bootstrapAvailable, setBootstrapAvailable] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('reports');
  const [reports, setReports] = useState<AdminReportItem[]>([]);
  const [minors, setMinors] = useState<AdminMinorAccountItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequestItem[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketItem[]>([]);
  const [health, setHealth] = useState<ProductionHealthStatus | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [payoutNote, setPayoutNote] = useState<Record<string, string>>({});
  const [supportReplyDraft, setSupportReplyDraft] = useState<Record<string, string>>({});

  const loadOverview = useCallback(async () => {
    try {
      const ov = await api.getAdminOverview();
      setReports(ov.reports || []);
      setMinors(ov.minors || []);
      setWithdrawals(ov.withdrawals || []);
      setSupportTickets(ov.supportTickets || []);
      setHealth(ov.productionHealth || null);
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : 'No se pudo cargar el panel de moderación.'
      );
    }
  }, [onNotifyToast]);

  const checkStatus = useCallback(async () => {
    setLoading(true);
    try {
      const st = await api.getAdminStatus();
      setIsAdmin(st.isAdmin);
      setBootstrapAvailable(st.bootstrapAvailable);
      if (st.isAdmin) {
        await loadOverview();
      }
    } catch {
      setIsAdmin(false);
    } finally {
      setLoading(false);
    }
  }, [loadOverview]);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus]);

  useEffect(() => {
    if (!subscribeWs || !isAdmin) return;
    return subscribeWs((msg) => {
      if (msg.type === 'support:updated') {
        void loadOverview();
      }
    });
  }, [subscribeWs, isAdmin, loadOverview]);

  const handleUnlockOrBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (unlocking) return;
    setAuthError(null);
    if (passcode.trim().length < 8) {
      setAuthError('La clave maestra debe tener al menos 8 caracteres.');
      return;
    }
    setUnlocking(true);
    try {
      const res = bootstrapAvailable
        ? await api.bootstrapAdmin(passcode.trim())
        : await api.unlockAdmin(passcode.trim());
      setIsAdmin(true);
      setPasscode('');
      onUserUpdated(res.user);
      onNotifyToast('Panel de moderación desbloqueado.');
      await loadOverview();
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Clave incorrecta o acceso denegado.'
      );
    } finally {
      setUnlocking(false);
    }
  };

  const handleResolveReport = async (id: string) => {
    if (busyId) return;
    setBusyId(`rep-${id}`);
    try {
      await api.resolveAdminReport(id);
      setReports((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: 'resolved' } : r))
      );
      onNotifyToast('Reporte marcado como resuelto.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Error al resolver reporte.');
    } finally {
      setBusyId(null);
    }
  };

  const handleEndStream = async (streamId: string) => {
    if (busyId) return;
    setBusyId(`end-${streamId}`);
    try {
      await api.endAdminStream(streamId);
      setReports((prev) =>
        prev.map((r) =>
          r.streamId === streamId ? { ...r, streamIsActive: false, status: 'resolved' } : r
        )
      );
      onNotifyToast('Transmisión LIVE finalizada por moderación.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo finalizar el LIVE.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSuspend = async (userId: string, suspend: boolean) => {
    if (busyId) return;
    setBusyId(`usr-${userId}`);
    try {
      const res = await api.suspendAdminUser(userId, suspend);
      setReports((prev) =>
        prev.map((r) =>
          r.creatorId === userId ? { ...r, creatorSuspended: res.isSuspended } : r
        )
      );
      onNotifyToast(
        res.isSuspended ? 'Cuenta suspendida correctamente.' : 'Cuenta reactivada.'
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo actualizar la cuenta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyMinor = async (userId: string, verified: boolean) => {
    if (busyId) return;
    setBusyId(`min-${userId}`);
    try {
      const res = await api.verifyAdminMinor(userId, verified);
      setMinors((prev) =>
        prev.map((m) =>
          m.id === userId ? { ...m, guardianVerified: res.guardianVerified } : m
        )
      );
      onNotifyToast(
        res.guardianVerified
          ? 'Representante legal verificado.'
          : 'Verificación de representante removida.'
      );
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : 'No se pudo verificar el registro.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleResolveWithdrawal = async (id: string, action: 'paid' | 'reject') => {
    if (busyId) return;
    setBusyId(`wd-${id}`);
    try {
      const res = await api.resolveAdminWithdrawal(id, action, payoutNote[id]?.trim());
      setWithdrawals((prev) =>
        prev.map((w) => (w.id === id ? res.withdrawal : w))
      );
      onNotifyToast(
        action === 'paid'
          ? 'Retiro marcado como pagado.'
          : 'Retiro rechazado y saldo devuelto al creador.'
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo procesar el retiro.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReplySupport = async (ticketId: string, close = false) => {
    if (busyId) return;
    const text = (supportReplyDraft[ticketId] || '').trim();
    if (text.length < 2) {
      onNotifyToast('Escribe una respuesta antes de enviar.');
      return;
    }
    setBusyId(`sup-${ticketId}`);
    try {
      const res = await api.replyAdminSupportTicket(ticketId, text, close);
      setSupportTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? res.ticket : t))
      );
      setSupportReplyDraft((prev) => ({ ...prev, [ticketId]: '' }));
      onNotifyToast(close ? 'Respuesta enviada y consulta cerrada.' : 'Respuesta enviada al usuario.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo enviar la respuesta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCloseSupport = async (ticketId: string) => {
    if (busyId) return;
    setBusyId(`sup-st-${ticketId}`);
    try {
      const res = await api.updateAdminSupportStatus(ticketId, 'closed');
      setSupportTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? res.ticket : t))
      );
      onNotifyToast('Consulta marcada como cerrada.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'No se pudo actualizar el estado.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
      <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver al menú"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Menú</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
            <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
              Moderación y Producción
            </h1>
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => void loadOverview()}
            aria-label="Actualizar datos"
            className="min-h-[40px] px-3 py-1.5 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs font-semibold text-[#00F0B5] inline-flex items-center gap-1.5 hover:bg-[#1A1E34] shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        )}
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-14 flex flex-col gap-5">
        {loading ? (
          <p className="text-sm text-[#A8AAC0] text-center py-12">
            Verificando permisos de moderación...
          </p>
        ) : !isAdmin ? (
          <section className="max-w-md w-full mx-auto my-auto p-6 rounded-3xl bg-[#0F1224] border border-[#44475A]/50 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#00F0B5]/15 text-[#00F0B5] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-[Instrument_Sans] text-lg font-bold text-[#FFEFF2]">
                  {bootstrapAvailable
                    ? 'Configurar clave maestra'
                    : 'Desbloquear panel'}
                </h2>
                <p className="text-xs text-[#A8AAC0]">
                  {bootstrapAvailable
                    ? 'Define la clave maestra para administrar reportes, retiros y verificación de menores.'
                    : 'Ingresa tu clave maestra de administración para acceder.'}
                </p>
              </div>
            </div>

            {authError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-[#A70138]/30 border border-[#FF6E84]/60 text-xs text-[#FFB2B9]"
              >
                {authError}
              </div>
            )}

            <form onSubmit={handleUnlockOrBootstrap} className="flex flex-col gap-3">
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
                aria-label="Clave maestra de administración"
                className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
              />
              <button
                type="submit"
                disabled={unlocking}
                className="min-h-[48px] px-5 py-3 rounded-full bg-[#00F0B5] text-[#052E24] text-sm font-extrabold hover:brightness-110 transition-all disabled:opacity-60"
              >
                {unlocking
                  ? 'Validando...'
                  : bootstrapAvailable
                  ? 'Activar administración'
                  : 'Desbloquear panel'}
              </button>
            </form>
          </section>
        ) : (
          <>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(
                [
                  {
                    id: 'reports',
                    label: `Reportes (${reports.filter((r) => r.status === 'open').length})`,
                  },
                  {
                    id: 'support',
                    label: `Mensajes (${
                      supportTickets.filter((t) => t.unreadByAdmin || t.status === 'open').length
                    })`,
                  },
                  {
                    id: 'minors',
                    label: `Menores (${minors.filter((m) => !m.guardianVerified).length})`,
                  },
                  {
                    id: 'withdrawals',
                    label: `Retiros (${withdrawals.filter((w) => w.status === 'pending').length})`,
                  },
                  { id: 'health', label: 'Producción' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-colors ${
                    tab === item.id
                      ? 'bg-[#00F0B5] text-[#052E24]'
                      : 'bg-[#15182C] border border-[#44475A]/50 text-[#A8AAC0] hover:text-[#FFEFF2]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {tab === 'support' && (
              <section className="flex flex-col gap-3">
                {supportTickets.length === 0 ? (
                  <div className="p-8 rounded-3xl bg-[#0F1224] border border-[#44475A]/40 text-center text-sm text-[#A8AAC0]">
                    No hay mensajes de usuarios para Administración todavía.
                  </div>
                ) : (
                  supportTickets.map((ticket) => (
                    <div
                      key={ticket.id}
                      className={`p-4 rounded-2xl bg-[#0F1224] border flex flex-col gap-3 ${
                        ticket.unreadByAdmin
                          ? 'border-[#00F0B5]/60'
                          : 'border-[#44475A]/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <MessageSquare className="w-4 h-4 text-[#00F0B5] shrink-0" aria-hidden="true" />
                            <p className="text-sm font-bold text-[#FFEFF2] truncate">
                              {ticket.subject}
                            </p>
                          </div>
                          <p className="text-xs text-[#A8AAC0] mt-0.5 truncate">
                            {ticket.userDisplayName} (@{ticket.userHandle}) · {ticket.userEmail}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {ticket.unreadByAdmin && (
                            <span className="px-2 py-0.5 rounded-full bg-[#00F0B5] text-[#052E24] text-[10px] font-extrabold">
                              Nuevo
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-full bg-[#15182C] border border-white/15 text-[11px] font-bold text-[#FFEFF2] uppercase">
                            {ticket.status === 'answered'
                              ? 'Respondido'
                              : ticket.status === 'closed'
                              ? 'Cerrado'
                              : 'Abierto'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 max-h-56 overflow-y-auto bg-[#070916]/60 rounded-xl p-3 border border-[#44475A]/30">
                        {ticket.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`p-2.5 rounded-xl text-xs ${
                              m.senderRole === 'admin'
                                ? 'bg-[#00F0B5]/10 border border-[#00F0B5]/35 text-[#FFEFF2]'
                                : 'bg-[#15182C] border border-[#44475A]/40 text-[#E2E4FC]'
                            }`}
                          >
                            <span className="font-bold text-[#00F0B5]">
                              {m.senderRole === 'admin' ? 'Administración' : `@${ticket.userHandle}`}:{' '}
                            </span>
                            <span className="whitespace-pre-wrap">{m.body}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={supportReplyDraft[ticket.id] ?? ''}
                          onChange={(e) =>
                            setSupportReplyDraft((prev) => ({
                              ...prev,
                              [ticket.id]: e.target.value,
                            }))
                          }
                          placeholder="Responder al usuario..."
                          className="flex-1 bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3 py-2 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                        />
                        <button
                          type="button"
                          disabled={busyId !== null}
                          onClick={() => void handleReplySupport(ticket.id, false)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#00F0B5] text-[#052E24] text-xs font-extrabold inline-flex items-center justify-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Responder</span>
                        </button>
                        {ticket.status !== 'closed' && (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void handleCloseSupport(ticket.id)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#15182C] border border-[#44475A] text-xs font-semibold text-[#A8AAC0] hover:text-[#FFEFF2]"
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

            {tab === 'reports' && (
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
                          <div className="flex items-center gap-2">
                            <ShieldAlert className="w-4 h-4 text-[#FF6DAF] shrink-0" aria-hidden="true" />
                            <p className="text-sm font-bold text-[#FFEFF2] truncate">
                              {rep.streamTitle || 'Transmisión LIVE'} · @{rep.creatorHandle}
                            </p>
                          </div>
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

                      <div className="flex flex-wrap items-center gap-2">
                        {rep.status === 'open' && (
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void handleResolveReport(rep.id)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#15182C] border border-[#00F0B5]/50 text-xs font-bold text-[#00F0B5] inline-flex items-center gap-1.5 hover:bg-[#1A1E34]"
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
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#A70138] text-xs font-bold text-white inline-flex items-center gap-1.5 hover:bg-[#F74B6D]"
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
                              void handleToggleSuspend(rep.creatorId!, !rep.creatorSuspended)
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

            {tab === 'minors' && (
              <section className="flex flex-col gap-3">
                {minors.length === 0 ? (
                  <div className="p-8 rounded-3xl bg-[#0F1224] border border-[#44475A]/40 text-center text-sm text-[#A8AAC0]">
                    No hay cuentas de menores de 18 años registradas.
                  </div>
                ) : (
                  minors.map((m) => {
                    const guardianFullName = m.guardianApproval
                      ? `${m.guardianApproval.firstName} ${m.guardianApproval.lastName}`.trim()
                      : 'No registrado';
                    const guardianDoc = m.guardianApproval?.idNumber || 'N/A';
                    return (
                      <div
                        key={m.id}
                        className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#FFEFF2] truncate">
                            {m.displayName} (@{m.handle})
                          </p>
                          <p className="text-xs text-[#A8AAC0] truncate">
                            Representante: {guardianFullName} · Doc: {guardianDoc}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                              m.guardianVerified
                                ? 'bg-[#00F0B5]/15 border-[#00F0B5]/45 text-[#00F0B5]'
                                : 'bg-[#FFB84D]/20 border-[#FFB84D]/45 text-[#FFD085]'
                            }`}
                          >
                            {m.guardianVerified ? 'Verificado' : 'Pendiente'}
                          </span>
                          <button
                            type="button"
                            disabled={busyId !== null}
                            onClick={() => void handleVerifyMinor(m.id, !m.guardianVerified)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#15182C] border border-[#00F0B5]/50 text-xs font-bold text-[#00F0B5] inline-flex items-center gap-1.5 hover:bg-[#1A1E34]"
                          >
                            <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {m.guardianVerified
                                ? 'Quitar verificación'
                                : 'Verificar representante'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </section>
            )}

            {tab === 'withdrawals' && (
              <section className="flex flex-col gap-3">
                {withdrawals.length === 0 ? (
                  <div className="p-8 rounded-3xl bg-[#0F1224] border border-[#44475A]/40 text-center text-sm text-[#A8AAC0]">
                    No hay solicitudes de retiro registradas.
                  </div>
                ) : (
                  withdrawals.map((w) => (
                    <div
                      key={w.id}
                      className="p-4 rounded-2xl bg-[#0F1224] border border-[#44475A]/50 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#FFEFF2] flex items-center gap-1.5">
                            <Banknote className="w-4 h-4 text-[#FF6DAF]" aria-hidden="true" />
                            <span>
                              ${w.amountUsd.toFixed(2)} USD · @{w.userHandle}
                            </span>
                          </p>
                          <p className="text-xs text-[#A8AAC0] mt-0.5">
                            {w.method.replace('_', ' ').toUpperCase()} · {w.accountHolderName} ·{' '}
                            {w.destination}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#15182C] border border-white/15 text-[11px] font-bold text-[#FFEFF2] uppercase">
                          {w.status}
                        </span>
                      </div>

                      {w.status === 'pending' && (
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={payoutNote[w.id] ?? ''}
                            onChange={(e) =>
                              setPayoutNote((prev) => ({
                                ...prev,
                                [w.id]: e.target.value,
                              }))
                            }
                            placeholder="Referencia de transferencia o nota (opcional)"
                            className="flex-1 bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3 py-2 text-xs focus:outline-none"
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

            {tab === 'health' && health && (
              <section className="rounded-3xl bg-[#0F1224] border border-[#44475A]/50 p-5 flex flex-col gap-4">
                <div className="flex items-center gap-2">
                  <Server className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
                  <h2 className="font-[Instrument_Sans] text-base sm:text-lg font-bold text-[#FFEFF2]">
                    Estado de servicios en producción
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Base de datos</span>
                    <span className="font-bold text-[#00F0B5]">
                      {health.sqliteWal ? 'SQLite WAL' : 'JSON'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Procesamiento FFmpeg</span>
                    <span className="font-bold text-[#FFEFF2]">
                      {health.ffmpegAvailable ? 'Activo' : 'Sin FFmpeg'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Almacenamiento</span>
                    <span className="font-bold text-[#FFEFF2]">
                      {health.cloudStorageConfigured ? 'S3 / CDN' : 'Local optimizado'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Pasarela de pagos</span>
                    <span className="font-bold text-[#FFEFF2]">
                      {health.stripeConfigured ? 'Stripe Checkout' : 'Modo prueba'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Correo transaccional</span>
                    <span className="font-bold text-[#FFEFF2]">
                      {health.emailConfigured ? 'Resend API' : 'Modo prueba'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Web Push VAPID</span>
                    <span className="font-bold text-[#00F0B5]">
                      {health.webPushConfigured ? 'Persistente' : 'Llaves de sesión'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">LIVE WebRTC</span>
                    <span className="font-bold text-[#FFEFF2]">
                      {health.turnConfigured ? 'STUN + TURN' : 'Solo STUN'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Sesiones persistentes</span>
                    <span className="font-bold text-[#00F0B5]">
                      {health.persistentSessionSecret ? 'HMAC-SHA256 Activa' : 'Temporal (entorno)'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Certificado SSL/TLS (X.509)</span>
                    <span className="font-bold text-[#00F0B5]">
                      {health.tlsCertificateReady ? 'Root CA + TLS Activo' : 'Pendiente'}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex justify-between gap-2">
                    <span className="text-[#A8AAC0]">Firma Digital (ECDSA P-256)</span>
                    <span className="font-bold text-[#00F0B5]">
                      {health.ecdsaSigningReady ? 'Certificados Activos' : 'Pendiente'}
                    </span>
                  </div>
                </div>

                {(!health.turnConfigured ||
                  !health.stripeConfigured ||
                  !health.emailConfigured) && (
                  <div className="p-3.5 rounded-2xl bg-[#FFB84D]/15 border border-[#FFB84D]/40 flex items-start gap-2.5 text-xs text-[#FFD085]">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <p>
                      Los módulos marcados en modo prueba funcionan localmente y pasarán automáticamente a servicio externo en cuanto configures sus credenciales de entorno en el servidor.
                    </p>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
};
