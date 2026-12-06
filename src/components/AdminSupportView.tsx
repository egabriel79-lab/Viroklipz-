import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Headset,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import type { SupportTicketCategory, SupportTicketItem, UserPublic } from '../types';
import type { WsSignalEvent } from './LiveBroadcastStage';

interface AdminSupportViewProps {
  currentUser: UserPublic;
  onBack: () => void;
  onNotifyToast: (msg: string) => void;
  onUnreadCountChanged?: (count: number) => void;
  subscribeWs?: (handler: (msg: WsSignalEvent) => void) => () => void;
}

const CATEGORY_OPTIONS: Array<{ id: SupportTicketCategory; label: string }> = [
  { id: 'general', label: 'Consulta general' },
  { id: 'account', label: 'Cuenta y acceso' },
  { id: 'wallet', label: 'Billetera USDT' },
  { id: 'live', label: 'LIVE y transmisiones' },
  { id: 'report', label: 'Reportar problema' },
];

const CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  general: 'Consulta general',
  account: 'Cuenta y acceso',
  wallet: 'Billetera USDT',
  live: 'LIVE y transmisiones',
  report: 'Reportar problema',
};

function formatDateTime(iso: string): string {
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

export const AdminSupportView: React.FC<AdminSupportViewProps> = ({
  currentUser,
  onBack,
  onNotifyToast,
  onUnreadCountChanged,
  subscribeWs,
}) => {
  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);

  const [category, setCategory] = useState<SupportTicketCategory>('general');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const loadTickets = useCallback(async () => {
    try {
      const res = await api.getSupportTickets();
      const list = res.tickets || [];
      setTickets(list);
      onUnreadCountChanged?.(res.unreadCount ?? list.filter((t) => t.unreadByUser).length);
      if (list.length === 0) {
        setComposerOpen(true);
      }
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : 'No se pudieron cargar tus mensajes a Administración.'
      );
    } finally {
      setLoading(false);
    }
  }, [onNotifyToast, onUnreadCountChanged]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (!subscribeWs) return;
    return subscribeWs((msg) => {
      if (msg.type === 'support:updated') {
        void loadTickets();
      }
    });
  }, [subscribeWs, loadTickets]);

  const selectedTicket = tickets.find((t) => t.id === selectedId) || null;

  const handleOpenTicket = async (ticket: SupportTicketItem) => {
    setComposerOpen(false);
    setSelectedId(ticket.id);
    if (ticket.unreadByUser) {
      try {
        const res = await api.markSupportTicketRead(ticket.id);
        setTickets((prev) => {
          const updated = prev.map((t) => (t.id === ticket.id ? res.ticket : t));
          onUnreadCountChanged?.(updated.filter((t) => t.unreadByUser).length);
          return updated;
        });
      } catch {
        // non-fatal
      }
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);
    if (subject.trim().length < 3) {
      setFormError('Escribe un asunto breve de al menos 3 caracteres.');
      return;
    }
    if (message.trim().length < 4) {
      setFormError('Describe tu consulta o solicitud para los administradores.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.createSupportTicket({
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setTickets((prev) => [res.ticket, ...prev]);
      setSubject('');
      setMessage('');
      setComposerOpen(false);
      setSelectedId(res.ticket.id);
      onNotifyToast('Mensaje enviado a la administración de ViroKlipz.');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo enviar el mensaje en este momento.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || sendingReply) return;
    const text = replyText.trim();
    if (text.length < 2) return;
    setSendingReply(true);
    try {
      const res = await api.replySupportTicket(selectedTicket.id, text);
      setTickets((prev) =>
        prev.map((t) => (t.id === selectedTicket.id ? res.ticket : t))
      );
      setReplyText('');
      onNotifyToast('Mensaje enviado a Administración.');
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : 'No se pudo enviar tu respuesta.'
      );
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
      <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (selectedTicket) {
                setSelectedId(null);
              } else {
                onBack();
              }
            }}
            aria-label={selectedTicket ? 'Volver a mis consultas' : 'Volver al menú'}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{selectedTicket ? 'Consultas' : 'Menú'}</span>
          </button>
          <div className="min-w-0">
            <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
              Administración ViroKlipz
            </h1>
            <p className="text-[11px] text-[#A8AAC0] truncate">
              Canal directo con los administradores de la plataforma
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedId(null);
            setComposerOpen((v) => !v);
          }}
          className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#00F0B5] text-[#052E24] text-xs font-extrabold inline-flex items-center gap-1.5 hover:brightness-110 transition-all shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nuevo mensaje</span>
        </button>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-20 flex flex-col gap-5">
        {/* Canal verificado */}
        <section className="p-4 rounded-2xl bg-[#0F1224] border border-[#00F0B5]/30 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#00F0B5]/15 text-[#00F0B5] flex items-center justify-center shrink-0">
            <Headset className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-bold text-[#FFEFF2]">
                Atención directa a @{currentUser.handle}
              </p>
              <ShieldCheck className="w-4 h-4 text-[#00F0B5] shrink-0" aria-hidden="true" />
            </div>
            <p className="text-xs text-[#A8AAC0] mt-0.5 leading-relaxed">
              Escríbenos sobre tu cuenta, billetera USDT, transmisiones LIVE, reportes o cualquier duda. Los administradores responderán directamente en este hilo.
            </p>
          </div>
        </section>

        {/* Formulario para nuevo mensaje */}
        {composerOpen && !selectedTicket && (
          <section className="p-5 rounded-3xl bg-[#0F1224] border border-[#44475A]/50 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                Enviar mensaje a Administración
              </h2>
              {tickets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  className="text-xs font-semibold text-[#A8AAC0] hover:text-[#FFEFF2]"
                >
                  Ocultar
                </button>
              )}
            </div>

            {formError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-[#A70138]/30 border border-[#FF6E84]/60 text-xs text-[#FFB2B9]"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleCreateTicket} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-[#A8AAC0]">Tema</span>
                <div className="flex flex-wrap gap-2">
                  {CATEGORY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setCategory(opt.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        category === opt.id
                          ? 'bg-[#00F0B5]/15 border-[#00F0B5] text-[#00F0B5]'
                          : 'bg-[#15182C] border-[#44475A]/50 text-[#A8AAC0] hover:text-[#FFEFF2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="support-subject" className="text-xs font-semibold text-[#A8AAC0]">
                  Asunto
                </label>
                <input
                  id="support-subject"
                  type="text"
                  required
                  maxLength={100}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej. Consulta sobre mi cuenta o retiro USDT"
                  className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="support-message" className="text-xs font-semibold text-[#A8AAC0]">
                  Mensaje
                </label>
                <textarea
                  id="support-message"
                  rows={4}
                  required
                  maxLength={1200}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Cuéntanos con detalle cómo pueden ayudarte los administradores de ViroKlipz..."
                  className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[48px] px-5 py-3 rounded-full bg-[#00F0B5] text-[#052E24] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:brightness-110 transition-all disabled:opacity-60"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'Enviando...' : 'Enviar a Administración'}</span>
              </button>
            </form>
          </section>
        )}

        {/* Vista de conversación seleccionada */}
        {selectedTicket ? (
          <section className="rounded-3xl bg-[#0F1224] border border-[#44475A]/50 p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#44475A]/40">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-[#00F0B5]">
                  {CATEGORY_LABELS[selectedTicket.category] || 'Consulta'}
                </span>
                <h2 className="font-[Instrument_Sans] text-base sm:text-lg font-bold text-[#FFEFF2]">
                  {selectedTicket.subject}
                </h2>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                  selectedTicket.status === 'answered'
                    ? 'bg-[#00F0B5]/15 border-[#00F0B5]/45 text-[#00F0B5]'
                    : selectedTicket.status === 'closed'
                    ? 'bg-[#15182C] border-[#44475A]/60 text-[#A8AAC0]'
                    : 'bg-[#FFB84D]/20 border-[#FFB84D]/45 text-[#FFD085]'
                }`}
              >
                {selectedTicket.status === 'answered'
                  ? 'Respondido'
                  : selectedTicket.status === 'closed'
                  ? 'Cerrado'
                  : 'Pendiente'}
              </span>
            </div>

            <div className="flex flex-col gap-3 max-h-[420px] overflow-y-auto pr-1">
              {selectedTicket.messages.map((m) => {
                const isAdminMsg = m.senderRole === 'admin';
                return (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-2xl max-w-[88%] flex flex-col gap-1 ${
                      isAdminMsg
                        ? 'self-start bg-[#15182C] border border-[#00F0B5]/40'
                        : 'self-end bg-[#AB1C69]/30 border border-[#FF6DAF]/45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[11px]">
                      <span
                        className={`font-bold ${
                          isAdminMsg ? 'text-[#00F0B5]' : 'text-[#FF9AC8]'
                        }`}
                      >
                        {isAdminMsg ? 'Administración ViroKlipz' : m.senderName}
                      </span>
                      <span className="text-[#A8AAC0]">{formatDateTime(m.createdAt)}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#FFEFF2] whitespace-pre-wrap leading-relaxed">
                      {m.body}
                    </p>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleSendReply} className="flex gap-2 pt-2 border-t border-[#44475A]/40">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                maxLength={1200}
                placeholder="Escribe una respuesta para los administradores..."
                aria-label="Responder a Administración"
                className="flex-1 bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
              />
              <button
                type="submit"
                disabled={sendingReply || replyText.trim().length < 2}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#00F0B5] text-[#052E24] text-xs font-extrabold inline-flex items-center gap-1.5 hover:brightness-110 disabled:opacity-50"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Enviar</span>
              </button>
            </form>
          </section>
        ) : (
          /* Lista de conversaciones del usuario */
          <section className="flex flex-col gap-3">
            <h2 className="font-[Instrument_Sans] text-sm font-bold text-[#A8AAC0] uppercase tracking-wider">
              Mis conversaciones ({tickets.length})
            </h2>

            {loading ? (
              <p className="text-sm text-[#A8AAC0] py-6 text-center">
                Cargando conversaciones...
              </p>
            ) : tickets.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 text-center text-xs sm:text-sm text-[#A8AAC0]">
                Aún no has enviado mensajes a Administración. Usa el formulario de arriba para comunicarte con el equipo de ViroKlipz.
              </div>
            ) : (
              tickets.map((t) => {
                const lastMsg = t.messages[t.messages.length - 1];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => void handleOpenTicket(t)}
                    className={`p-4 rounded-2xl border text-left transition-colors flex flex-col gap-2 ${
                      t.unreadByUser
                        ? 'bg-[#0F1224] border-[#00F0B5]/60 hover:bg-[#15182C]'
                        : 'bg-[#0F1224] border-[#44475A]/50 hover:bg-[#15182C]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <MessageSquare
                          className="w-4 h-4 text-[#00F0B5] shrink-0"
                          aria-hidden="true"
                        />
                        <p className="text-sm font-bold text-[#FFEFF2] truncate">
                          {t.subject}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {t.unreadByUser && (
                          <span className="px-2 py-0.5 rounded-full bg-[#00F0B5] text-[#052E24] text-[10px] font-extrabold">
                            Nueva respuesta
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A8AAC0]">
                          {t.status === 'answered' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-[#FFD085]" aria-hidden="true" />
                          )}
                          <span>
                            {t.status === 'answered'
                              ? 'Respondido'
                              : t.status === 'closed'
                              ? 'Cerrado'
                              : 'Abierto'}
                          </span>
                        </span>
                      </div>
                    </div>

                    {lastMsg && (
                      <p className="text-xs text-[#A8AAC0] line-clamp-2">
                        <span className="font-semibold text-[#E2E4FC]">
                          {lastMsg.senderRole === 'admin' ? 'Administración: ' : 'Tú: '}
                        </span>
                        {lastMsg.body}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-[#A8AAC0]">
                      <span>{CATEGORY_LABELS[t.category] || 'General'}</span>
                      <span>{formatDateTime(t.updatedAt)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </section>
        )}
      </main>
    </div>
  );
};
