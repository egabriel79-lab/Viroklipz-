import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Compass,
  Crown,
  Download,
  Heart,
  MessageCircle,
  Play,
  Search,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ExploreHashtagSection, VideoItem } from '../types';
import { VerifiedBadge } from './VerifiedBadge';

interface CommunityViewProps {
  onSelectVideo: (video: VideoItem) => void;
  onOpenSearch?: () => void;
}

type CommunityTab = 'explore' | 'elite';
type ExploreSubTab = 'explorar' | 'publicaciones';

function formatPublicationsCount(count: number): string {
  if (count === 1) return '1 publicación';
  if (count >= 10000) {
    return `${(count / 1000).toFixed(1).replace('.', ',')} mil publicaciones`;
  }
  return `${count} publicaciones`;
}

function formatCompactCount(count: number): string {
  if (count >= 1000000) return `${(count / 1000000).toFixed(1).replace('.', ',')}M`;
  if (count >= 10000) return `${(count / 1000).toFixed(1).replace('.', ',')}K`;
  return String(count);
}

const DEFAULT_EXPLORE_SECTIONS: ExploreHashtagSection[] = [
  { tag: '#parati', totalCount: 0, videos: [] },
  { tag: '#viral', totalCount: 0, videos: [] },
  { tag: '#viroklipz', totalCount: 0, videos: [] },
  { tag: '#sigueme', totalCount: 0, videos: [] },
];

export const CommunityView: React.FC<CommunityViewProps> = ({ onSelectVideo, onOpenSearch }) => {
  const [tab, setTab] = useState<CommunityTab>('explore');
  const [exploreSubTab, setExploreSubTab] = useState<ExploreSubTab>('explorar');
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [sections, setSections] = useState<ExploreHashtagSection[]>(DEFAULT_EXPLORE_SECTIONS);
  const [loading, setLoading] = useState(true);

  // Drilldown state when user taps "Explorar" on a specific #hashtag
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [tagVideos, setTagVideos] = useState<VideoItem[]>([]);
  const [tagLoading, setTagLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSelectedTag(null);
    api
      .getCommunityFeatured(tab)
      .then((res) => {
        if (!active) return;
        setVideos(res.videos || []);
        if (tab === 'explore') {
          setSections(
            res.sections && res.sections.length > 0 ? res.sections : DEFAULT_EXPLORE_SECTIONS
          );
        }
      })
      .catch(() => {
        if (!active) return;
        setVideos([]);
        if (tab === 'explore') {
          setSections(DEFAULT_EXPLORE_SECTIONS);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab]);

  const handleExploreTag = async (tag: string) => {
    setSelectedTag(tag);
    setTagLoading(true);
    try {
      const res = await api.getCommunityFeatured('explore', tag);
      setTagVideos(res.videos || []);
    } catch {
      setTagVideos([]);
    } finally {
      setTagLoading(false);
    }
  };

  const renderExploreGridCard = (v: VideoItem) => (
    <button
      key={v.id}
      type="button"
      onClick={() => onSelectVideo(v)}
      className="video-stage-dark group relative aspect-[9/16] rounded-lg overflow-hidden bg-[#0F1224] border border-[#44475A]/30 text-left"
    >
      <video
        src={v.videoUrl}
        muted
        playsInline
        preload="metadata"
        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
      />
      <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none" />
      <span className="absolute bottom-1.5 left-2 z-10 inline-flex items-center gap-1 text-[11px] font-semibold text-white tabular-nums drop-shadow pointer-events-none">
        <Play className="w-3 h-3 fill-white text-white" aria-hidden="true" />
        {formatCompactCount(v.viewsCount)}
      </span>
    </button>
  );

  return (
    <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
      <header className="sticky top-0 z-20 bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-2">
        <h1 className="font-[Instrument_Sans] text-[20px] sm:text-[22px] leading-[28px] font-bold text-[#FFEFF2] truncate">
          Comunidad
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Secciones de comunidad"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#15182C] border border-[#44475A]/50"
          >
            <button
              role="tab"
              aria-selected={tab === 'explore'}
              type="button"
              onClick={() => setTab('explore')}
              className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[36px] sm:min-h-[38px] ${
                tab === 'explore'
                  ? 'bg-[#AB1C69] text-[#FFEFF2]'
                  : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
              }`}
            >
              Explore
            </button>

            <button
              role="tab"
              aria-selected={tab === 'elite'}
              type="button"
              onClick={() => setTab('elite')}
              className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[36px] sm:min-h-[38px] ${
                tab === 'elite'
                  ? 'bg-[#AB1C69] text-[#FFEFF2]'
                  : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
              }`}
            >
              Elite
            </button>
          </div>

          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Buscar en ViroKlipz"
              className="w-10 h-10 rounded-full bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34] transition-colors shrink-0"
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 px-3 sm:px-6 lg:px-8 py-4 max-w-6xl w-full mx-auto flex flex-col gap-4">
        {tab === 'explore' ? (
          selectedTag ? (
            <section className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  aria-label="Volver a Explore"
                  className="w-9 h-9 rounded-full bg-[#15182C] border border-[#44475A]/50 text-[#FFEFF2] flex items-center justify-center hover:bg-[#1A1E34] transition-colors shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                </button>
                <div className="min-w-0">
                  <h2 className="font-[Instrument_Sans] text-lg sm:text-xl font-bold text-[#FFEFF2] truncate">
                    {selectedTag}
                  </h2>
                  <p className="text-xs text-[#A8AAC0]">
                    {formatPublicationsCount(tagVideos.length)}
                  </p>
                </div>
              </div>

              {tagLoading ? (
                <div className="py-12 text-center text-sm text-[#A8AAC0]">
                  Cargando {selectedTag}...
                </div>
              ) : tagVideos.length === 0 ? (
                <div className="p-8 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 text-center flex flex-col items-center gap-2">
                  <Compass className="w-8 h-8 text-[#00F0B5]" aria-hidden="true" />
                  <p className="text-sm font-bold text-[#FFEFF2]">
                    Aún no hay videos en {selectedTag}
                  </p>
                  <p className="text-xs text-[#A8AAC0]">
                    Publica un clip usando {selectedTag} en la descripción para aparecer aquí.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {tagVideos.map(renderExploreGridCard)}
                </div>
              )}
            </section>
          ) : (
            <>
              {/* Search trigger bar + Explorar / Publicaciones segmented toggle matching reference */}
              <div className="flex flex-col gap-3">
                {onOpenSearch && (
                  <button
                    type="button"
                    onClick={onOpenSearch}
                    className="w-full min-h-[44px] rounded-full bg-[#15182C] border border-[#44475A]/60 px-4 py-2.5 flex items-center gap-2.5 text-left text-sm text-[#A8AAC0] hover:border-[#00F0B5]/50 transition-colors"
                  >
                    <Search className="w-4 h-4 text-[#FFEFF2] shrink-0" aria-hidden="true" />
                    <span className="truncate">Buscar personas, videos o #hashtags</span>
                  </button>
                )}

                <div
                  role="tablist"
                  aria-label="Vista de Explore"
                  className="grid grid-cols-2 p-1 rounded-full bg-[#15182C] border border-[#44475A]/40"
                >
                  <button
                    role="tab"
                    aria-selected={exploreSubTab === 'explorar'}
                    type="button"
                    onClick={() => setExploreSubTab('explorar')}
                    className={`min-h-[38px] rounded-full text-xs sm:text-sm font-bold transition-colors ${
                      exploreSubTab === 'explorar'
                        ? 'bg-[#262A44] text-[#FFEFF2]'
                        : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
                    }`}
                  >
                    Explorar
                  </button>
                  <button
                    role="tab"
                    aria-selected={exploreSubTab === 'publicaciones'}
                    type="button"
                    onClick={() => setExploreSubTab('publicaciones')}
                    className={`min-h-[38px] rounded-full text-xs sm:text-sm font-bold transition-colors ${
                      exploreSubTab === 'publicaciones'
                        ? 'bg-[#262A44] text-[#FFEFF2]'
                        : 'text-[#A8AAC0] hover:text-[#FFEFF2]'
                    }`}
                  >
                    Publicaciones
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="flex-1 flex items-center justify-center py-12 text-sm text-[#A8AAC0]">
                  Cargando videos...
                </div>
              ) : exploreSubTab === 'publicaciones' ? (
                videos.length === 0 ? (
                  <div className="flex-1 flex flex-col justify-center items-center text-center gap-4 py-12">
                    <div className="w-16 h-16 rounded-full bg-[#1A1E34] border border-[#44475A]/60 flex items-center justify-center text-[#00F0B5]">
                      <Compass className="w-8 h-8" aria-hidden="true" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <h2 className="font-[Instrument_Sans] text-lg font-bold text-[#FFEFF2]">
                        Sin publicaciones todavía
                      </h2>
                      <p className="text-sm text-[#A8AAC0] max-w-prose">
                        Todos los clips publicados en Para ti aparecerán aquí en cuadrícula.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                    {videos.map(renderExploreGridCard)}
                  </div>
                )
              ) : (
                <div className="flex flex-col gap-6 pb-4">
                  {sections.map((sec) => (
                    <section key={sec.tag} className="flex flex-col gap-2.5">
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <div className="min-w-0">
                          <h2 className="font-[Instrument_Sans] text-[17px] sm:text-[19px] font-bold text-[#FFEFF2] leading-tight truncate">
                            {sec.tag}
                          </h2>
                          <p className="text-xs text-[#A8AAC0] tabular-nums">
                            {formatPublicationsCount(sec.totalCount)}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleExploreTag(sec.tag)}
                          className="min-h-[32px] px-4 py-1 rounded-full bg-[#15182C] border border-[#44475A]/60 text-xs font-semibold text-[#E2E4FC] hover:bg-[#1A1E34] transition-colors shrink-0"
                        >
                          Explorar
                        </button>
                      </div>

                      {sec.videos.length > 0 ? (
                        <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                          {sec.videos.slice(0, 9).map(renderExploreGridCard)}
                        </div>
                      ) : (
                        <div className="rounded-xl border border-dashed border-[#44475A]/45 bg-[#0F1224]/60 px-4 py-5 text-center text-xs text-[#A8AAC0]">
                          Sin publicaciones en {sec.tag} aún. Usa {sec.tag} al publicar tu clip.
                        </div>
                      )}
                    </section>
                  ))}
                </div>
              )}
            </>
          )
        ) : loading ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[#A8AAC0]">
            Cargando videos...
          </div>
        ) : videos.length === 0 ? (
          <div className="flex-1 flex flex-col justify-center items-center text-center gap-4 py-12">
            <div className="w-16 h-16 lg:w-20 lg:h-20 rounded-full bg-[#1A1E34] border border-[#44475A]/60 flex items-center justify-center text-[#00F0B5]">
              <Crown className="w-8 h-8 lg:w-10 lg:h-10" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1.5">
              <h2 className="font-[Instrument_Sans] text-lg lg:text-[22px] font-bold text-[#FFEFF2]">
                Sin videos en Elite
              </h2>
              <p className="text-sm lg:text-base text-[#A8AAC0] max-w-prose">
                Aquí aparecerán los videos Elite de creadores con más de 2,000 seguidores.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {videos.map((v) => (
              <div
                key={v.id}
                className="video-stage-dark group relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#0F1224] border border-[#44475A]/50 flex flex-col justify-end"
              >
                <button
                  type="button"
                  onClick={() => onSelectVideo(v)}
                  className="absolute inset-0 w-full h-full text-left"
                >
                  <video
                    src={v.videoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070916] via-[#070916]/40 to-transparent" />
                </button>

                <div className="relative z-10 p-3 flex flex-col gap-1 pointer-events-none">
                  <span className="text-xs font-bold text-[#FFEFF2] truncate inline-flex items-center gap-1">
                    <span className="truncate">@{v.creator.handle}</span>
                    {(v.creator.isVerified || v.creator.handle.toLowerCase() === 'viroklipz') && (
                      <VerifiedBadge size="xs" />
                    )}
                  </span>
                  <p className="text-xs text-[#E2E4FC] line-clamp-2">{v.caption}</p>
                  <div className="flex items-center gap-3 text-xs font-mono text-[#A8AAC0] tabular-nums pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3.5 h-3.5 text-[#FF2E93]" aria-hidden="true" />
                      {v.likesCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      {v.commentsCount}
                    </span>
                  </div>
                </div>

                <a
                  href={`/api/videos/${encodeURIComponent(v.id)}/download`}
                  aria-label={`Descargar video de @${v.creator.handle}`}
                  className="absolute top-2.5 right-2.5 z-20 w-9 h-9 rounded-full bg-[#070916]/80 border border-[#44475A]/60 text-[#FFEFF2] flex items-center justify-center hover:bg-[#AB1C69]"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
