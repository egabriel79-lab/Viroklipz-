import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Heart,
  Play,
  Search,
  Trash2,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { UserPublic, VideoItem } from '../types';
import { VerifiedBadge } from './VerifiedBadge';

interface GlobalSearchViewProps {
  currentUser: UserPublic | null;
  onBack: () => void;
  onSelectVideo: (video: VideoItem) => void;
  onOpenProfile: (handle: string) => void;
}

type SearchTab = 'todo' | 'creadores' | 'videos';

export const GlobalSearchView: React.FC<GlobalSearchViewProps> = ({
  currentUser,
  onBack,
  onSelectVideo,
  onOpenProfile,
}) => {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<SearchTab>('todo');
  const [history, setHistory] = useState<string[]>([]);
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Load saved user search history on open
  useEffect(() => {
    let active = true;
    inputRef.current?.focus();
    api
      .searchPlatform('')
      .then((res) => {
        if (active) setHistory(res.history || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  // Debounced live search when typing
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setUsers([]);
      setVideos([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    const timer = window.setTimeout(() => {
      api
        .searchPlatform(trimmed)
        .then((res) => {
          if (!active) return;
          setUsers(res.users || []);
          setVideos(res.videos || []);
          if (res.history?.length) {
            setHistory(res.history);
          }
        })
        .catch(() => {
          if (active) {
            setUsers([]);
            setVideos([]);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query]);

  const persistQuery = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setHistory((prev) => [
      clean,
      ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ]);
    if (!currentUser) return;
    try {
      const res = await api.saveSearchHistory(clean);
      setHistory(res.history || []);
    } catch {
      // non-fatal
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = query.trim();
    if (!clean) return;
    void persistQuery(clean);
    setLoading(true);
    api
      .searchPlatform(clean)
      .then((res) => {
        setUsers(res.users || []);
        setVideos(res.videos || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const handlePickHistoryItem = (term: string) => {
    setQuery(term);
    void persistQuery(term);
  };

  const handleRemoveHistoryItem = async (term: string) => {
    setHistory((prev) => prev.filter((item) => item.toLowerCase() !== term.toLowerCase()));
    if (!currentUser) return;
    try {
      const res = await api.deleteSearchHistory(term);
      setHistory(res.history || []);
    } catch {
      // non-fatal
    }
  };

  const handleClearAllHistory = async () => {
    setHistory([]);
    if (!currentUser) return;
    try {
      await api.deleteSearchHistory();
    } catch {
      // non-fatal
    }
  };

  const hasQuery = query.trim().length > 0;
  const shownUsers = activeTab === 'videos' ? [] : users;
  const shownVideos = activeTab === 'creadores' ? [] : videos;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#070916] overflow-y-auto">
      {/* Non-floating Full-Screen Search Header */}
      <header className="sticky top-0 z-20 bg-[#070916] border-b border-[#44475A]/40 px-3 sm:px-6 lg:px-8 py-3 shrink-0">
        <form
          onSubmit={handleSubmit}
          className="max-w-4xl w-full mx-auto flex items-center gap-2 sm:gap-3"
        >
          <button
            type="button"
            onClick={onBack}
            aria-label="Volver"
            className="w-10 h-10 rounded-full bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34] transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="flex-1 relative flex items-center min-w-0">
            <Search
              className="w-4 h-4 text-[#A8AAC0] absolute left-3.5 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar videos, creadores o temas..."
              aria-label="Buscar en ViroKlipz"
              className="w-full min-h-[42px] bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-full pl-10 pr-9 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
            />
            {hasQuery && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Limpiar búsqueda"
                className="w-7 h-7 rounded-full text-[#A8AAC0] hover:text-[#FFEFF2] flex items-center justify-center absolute right-2"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-xs sm:text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors whitespace-nowrap shrink-0"
          >
            Buscar
          </button>
        </form>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col gap-6">
        {hasQuery && (
          <>
            {/* Filter Tabs */}
            <div className="flex items-center gap-2">
              {(
                [
                  { id: 'todo', label: 'Todo' },
                  { id: 'creadores', label: `Creadores (${users.length})` },
                  { id: 'videos', label: `Videos (${videos.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === t.id
                      ? 'bg-[#AB1C69] text-[#FFEFF2]'
                      : 'bg-[#15182C] text-[#A8AAC0] hover:text-[#FFEFF2]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="py-10 text-center text-sm text-[#A8AAC0]">
                Buscando "{query.trim()}"...
              </div>
            ) : shownUsers.length === 0 && shownVideos.length === 0 ? (
              <div className="p-7 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 text-center flex flex-col items-center gap-2">
                <Search className="w-8 h-8 text-[#A8AAC0]" aria-hidden="true" />
                <p className="text-sm font-bold text-[#FFEFF2]">
                  Sin resultados para "{query.trim()}"
                </p>
                <p className="text-xs text-[#A8AAC0]">
                  Prueba con otro nombre de creador, etiqueta o palabra del video.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {shownUsers.length > 0 && (
                  <section aria-label="Creadores encontrados" className="flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-[#A8AAC0]">
                        Creadores
                      </h2>
                    </div>
                    <div className="rounded-2xl bg-[#0F1224] border border-[#44475A]/40 divide-y divide-[#44475A]/30 overflow-hidden">
                      {shownUsers.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            void persistQuery(query);
                            onOpenProfile(u.handle);
                          }}
                          className="w-full px-4 py-3 text-left flex items-center gap-3 hover:bg-[#15182C] transition-colors"
                        >
                          <div className="w-11 h-11 rounded-full bg-[#1A1E34] border border-[#44475A]/60 overflow-hidden flex items-center justify-center shrink-0">
                            {u.avatarUrl ? (
                              <img
                                src={u.avatarUrl}
                                alt={u.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-5 h-5 text-[#A8AAC0]" aria-hidden="true" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-bold text-[#FFEFF2] truncate flex items-center gap-1">
                              <span className="truncate">{u.displayName}</span>
                              {(u.isVerified || u.handle.toLowerCase() === 'viroklipz') && (
                                <VerifiedBadge size="xs" />
                              )}
                            </p>
                            <p className="text-xs text-[#A8AAC0] truncate">
                              @{u.handle} · {u.followersCount.toLocaleString('es-ES')} seguidores
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {shownVideos.length > 0 && (
                  <section aria-label="Videos encontrados" className="flex flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <Video className="w-4 h-4 text-[#FF2E93]" aria-hidden="true" />
                      <h2 className="text-xs font-bold uppercase tracking-wider text-[#A8AAC0]">
                        Videos
                      </h2>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {shownVideos.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            void persistQuery(query);
                            onSelectVideo(v);
                          }}
                          className="video-stage-dark relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#0F1224] border border-[#44475A]/50 flex flex-col justify-end text-left"
                        >
                          <video
                            src={v.videoUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#070916] via-[#070916]/35 to-transparent" />
                          <div className="relative z-10 p-3 flex flex-col gap-1">
                            <span className="text-xs font-bold text-[#FFEFF2] truncate">
                              @{v.creator.handle}
                            </span>
                            <p className="text-xs text-[#E2E4FC] line-clamp-2">{v.caption}</p>
                            <div className="flex items-center gap-3 text-[11px] font-mono text-[#A8AAC0] tabular-nums pt-0.5">
                              <span className="inline-flex items-center gap-1">
                                <Play className="w-3 h-3 text-[#00F0B5]" aria-hidden="true" />
                                {v.viewsCount}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Heart className="w-3 h-3 text-[#FF2E93]" aria-hidden="true" />
                                {v.likesCount}
                              </span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}

        {/* Recent Searches History Section (Always rendered below the search bar / results) */}
        <section aria-label="Historial de búsquedas" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#A8AAC0]">
              Búsquedas recientes
            </h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllHistory}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF2E93] hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Borrar todo</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 text-center flex flex-col items-center gap-1.5">
              <Clock className="w-6 h-6 text-[#A8AAC0]" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#FFEFF2]">
                Aún no tienes búsquedas guardadas
              </p>
              <p className="text-xs text-[#A8AAC0]">
                Todo lo que busques aparecerá listado aquí debajo para que puedas repetirlo en un toque.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0F1224] border border-[#44475A]/40 divide-y divide-[#44475A]/30 overflow-hidden">
              {history.map((term) => (
                <div
                  key={term}
                  className="px-4 py-2.5 flex items-center justify-between gap-2 hover:bg-[#15182C] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => handlePickHistoryItem(term)}
                    className="flex-1 min-w-0 py-1 text-left flex items-center gap-3"
                  >
                    <Clock className="w-4 h-4 text-[#A8AAC0] shrink-0" aria-hidden="true" />
                    <span className="text-sm font-medium text-[#FFEFF2] truncate">
                      {term}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveHistoryItem(term)}
                    aria-label={`Eliminar "${term}" del historial`}
                    className="w-8 h-8 rounded-full text-[#A8AAC0] hover:text-[#FFEFF2] hover:bg-[#1A1E34] flex items-center justify-center shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
