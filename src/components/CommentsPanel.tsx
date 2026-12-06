import React, { useEffect, useState } from 'react';
import { ArrowLeft, MessageCircle, Send, User } from 'lucide-react';
import { api } from '../lib/api';
import type { CommentItem, UserPublic } from '../types';

interface CommentsPanelProps {
  videoId: string | null;
  commentsCount: number;
  currentUser: UserPublic | null;
  isSheet?: boolean;
  onClose?: () => void;
  onCommentAdded: (videoId: string, newCount: number) => void;
  onRequireAuth: () => void;
}

export const CommentsPanel: React.FC<CommentsPanelProps> = ({
  videoId,
  commentsCount,
  currentUser,
  isSheet = false,
  onClose,
  onCommentAdded,
  onRequireAuth,
}) => {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!videoId) {
      setComments([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getComments(videoId)
      .then((res) => {
        if (!cancelled) setComments(res.comments);
      })
      .catch(() => {
        if (!cancelled) setComments([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [videoId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!videoId || !draft.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.postComment(videoId, draft.trim());
      setComments((prev) => [res.comment, ...prev]);
      setDraft('');
      onCommentAdded(videoId, res.commentsCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo publicar el comentario.');
    } finally {
      setSubmitting(false);
    }
  };

  const innerContent = (
    <div className="flex flex-col h-full min-h-0 bg-[#0F1224] overflow-hidden">
      <div className="flex items-center justify-between gap-3 py-3.5 px-5 border-b border-[#44475A]/40 shrink-0 bg-[#070916]">
        {isSheet && onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Volver al video"
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Volver</span>
          </button>
        ) : null}
        <h2 className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2] tabular-nums">
          {isSheet ? `${commentsCount} comentarios` : `Comentarios (${commentsCount})`}
        </h2>
        {isSheet ? <span className="w-14" aria-hidden="true" /> : null}
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
        {loading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[#A8AAC0]">
            Cargando comentarios...
          </div>
        ) : comments.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 py-8">
            <div className="w-14 h-14 rounded-full bg-[#1A1E34] border border-[#44475A]/60 flex items-center justify-center text-[#A8AAC0]">
              <MessageCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <span className="font-[Plus_Jakarta_Sans] text-base font-semibold text-[#FFEFF2]">
              Aún no hay comentarios
            </span>
            <p className="text-sm text-[#A8AAC0] max-w-xs">
              {videoId
                ? 'Sé el primero en dejar tu opinión sobre este clip.'
                : 'Cuando se publique un video, los comentarios aparecerán aquí.'}
            </p>
          </div>
        ) : (
          comments.map((c) => (
            <div key={c.id} className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[#1A1E34] border border-[#44475A]/60 overflow-hidden flex items-center justify-center shrink-0">
                {c.authorAvatarUrl ? (
                  <img
                    src={c.authorAvatarUrl}
                    alt={c.authorDisplayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-[#A8AAC0]" aria-hidden="true" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#A8AAC0]">
                  <span className="font-semibold text-[#FFEFF2]">@{c.authorHandle}</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(c.createdAt).toLocaleDateString('es-ES')}</span>
                </div>
                <p className="text-sm text-[#E2E4FC] mt-0.5 break-words">{c.body}</p>
              </div>
            </div>
          ))
        )}
      </div>

      {error && (
        <div className="px-5 pb-2 text-xs text-[#FF6E84]" role="alert">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="px-4 py-3 bg-[#070916] border-t border-[#44475A]/40 flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={!videoId}
          placeholder={
            !videoId
              ? 'Publica un video para comentar...'
              : currentUser
              ? 'Añade un comentario...'
              : 'Inicia sesión para comentar...'
          }
          aria-label="Añade un comentario"
          className="flex-1 bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-full px-4 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5] focus:border-[#00F0B5] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={!videoId || submitting}
          aria-label="Publicar comentario"
          className="w-11 h-11 rounded-full bg-[#AB1C69] text-[#FFEFF2] flex items-center justify-center shrink-0 hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors disabled:opacity-50"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );

  if (isSheet) {
    return <div className="flex-1 flex flex-col h-full min-h-0 w-full">{innerContent}</div>;
  }

  return <aside className="h-full min-h-0 w-full">{innerContent}</aside>;
};
