import React, { useEffect, useState } from 'react';
import { Crown, Gift, Trophy, User, X } from 'lucide-react';
import type { DailyRankingEntry, LeaderboardRankSummary, UserPublic } from '../types';

export type LeaderboardTab = 'creators' | 'donors';

interface LiveLeaderboardSheetProps {
  open: boolean;
  initialTab?: LeaderboardTab;
  loading: boolean;
  nextResetAt?: string;
  creatorRankings: DailyRankingEntry[];
  donorRankings: DailyRankingEntry[];
  creatorSummary: LeaderboardRankSummary | null;
  donorSummary: LeaderboardRankSummary | null;
  streamCreator: UserPublic;
  currentUser: UserPublic | null;
  onClose: () => void;
  onOpenGiftCatalog: () => void;
  onOpenProfile?: (handle: string) => void;
}

function formatCompactPoints(points: number): string {
  const n = Math.max(0, Math.round(points));
  if (n >= 1_000_000) {
    return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return n.toLocaleString('es-ES');
}

function getCountdownToMidnight(nextResetAt?: string): string {
  const nowMs = Date.now();
  let targetMs = nextResetAt ? Date.parse(nextResetAt) : NaN;
  if (!Number.isFinite(targetMs) || targetMs <= nowMs) {
    const now = new Date();
    targetMs = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + 1,
      0,
      0,
      0,
      0
    );
  }
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LiveLeaderboardSheet: React.FC<LiveLeaderboardSheetProps> = ({
  open,
  initialTab = 'creators',
  loading,
  nextResetAt,
  creatorRankings,
  donorRankings,
  creatorSummary,
  donorSummary,
  streamCreator,
  currentUser,
  onClose,
  onOpenGiftCatalog,
  onOpenProfile,
}) => {
  const [activeTab, setActiveTab] = useState<LeaderboardTab>(initialTab);
  const [countdown, setCountdown] = useState<string>(() => getCountdownToMidnight(nextResetAt));

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    setCountdown(getCountdownToMidnight(nextResetAt));
    const timer = window.setInterval(() => {
      setCountdown(getCountdownToMidnight(nextResetAt));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, nextResetAt]);

  if (!open) return null;

  const entries = (activeTab === 'creators' ? creatorRankings : donorRankings).slice(0, 10);
  const first = entries[0] ?? null;
  const second = entries[1] ?? null;
  const third = entries[2] ?? null;
  const restEntries = entries.slice(3, 10);

  const renderPodiumSlot = (
    entry: DailyRankingEntry | null,
    place: 1 | 2 | 3
  ) => {
    const isFirst = place === 1;
    const ringBorder =
      place === 1
        ? 'border-[#F59E0B] shadow-[0_6px_20px_rgba(245,158,11,0.28)]'
        : place === 2
        ? 'border-[#94A3B8] shadow-[0_4px_14px_rgba(148,163,184,0.25)]'
        : 'border-[#D97742] shadow-[0_4px_14px_rgba(217,119,66,0.25)]';
    const badgeBg =
      place === 1
        ? 'bg-gradient-to-br from-[#FBBF24] to-[#D97706] text-white'
        : place === 2
        ? 'bg-gradient-to-br from-[#CBD5E1] to-[#64748B] text-white'
        : 'bg-gradient-to-br from-[#F59E0B]/80 via-[#D97742] to-[#9A3412] text-white';
    const pedestalBg =
      place === 1
        ? 'bg-gradient-to-b from-[#FEF3C7] to-white border-[#FDE68A]'
        : place === 2
        ? 'bg-gradient-to-b from-[#F1F5F9] to-white border-[#E2E8F0]'
        : 'bg-gradient-to-b from-[#FFEDD5] to-white border-[#FED7AA]';
    const crownColor =
      place === 1
        ? 'text-[#F59E0B]'
        : place === 2
        ? 'text-[#64748B]'
        : 'text-[#C2652E]';

    if (!entry) {
      return (
        <div
          className={`flex-1 flex flex-col items-center ${isFirst ? 'pb-3' : 'mt-5 pb-1'}`}
        >
          <div className="mb-1 opacity-30">
            <Crown className={`w-4 h-4 ${crownColor}`} aria-hidden="true" />
          </div>
          <div
            className={`relative rounded-full border-2 border-dashed border-gray-300 bg-gray-100 flex items-center justify-center ${
              isFirst ? 'w-18 h-18' : 'w-14 h-14'
            }`}
          >
            <span className="text-lg font-black text-gray-300 tabular-nums">{place}</span>
          </div>
          <div
            className={`w-full mt-2 rounded-2xl border px-2 py-2 text-center ${pedestalBg} opacity-75`}
          >
            <p className="text-[11px] font-semibold text-gray-400 truncate">Disponible</p>
            <p className="text-[11px] font-bold text-gray-400 tabular-nums">0 pts</p>
          </div>
        </div>
      );
    }

    return (
      <button
        type="button"
        onClick={() => {
          onClose();
          onOpenProfile?.(entry.handle);
        }}
        className={`flex-1 min-w-0 flex flex-col items-center text-center group ${
          isFirst ? 'pb-3' : 'mt-5 pb-1'
        }`}
      >
        <div className="mb-1 flex items-center gap-0.5">
          <Crown className={`${isFirst ? 'w-5 h-5' : 'w-4 h-4'} ${crownColor}`} aria-hidden="true" />
        </div>

        <div className="relative">
          <div
            className={`rounded-full border-[3px] overflow-hidden bg-gray-100 flex items-center justify-center transition-transform group-active:scale-95 ${ringBorder} ${
              isFirst ? 'w-[74px] h-[74px]' : 'w-14 h-14'
            }`}
          >
            {entry.avatarUrl ? (
              <img
                src={entry.avatarUrl}
                alt={entry.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-6 h-6 text-gray-400" aria-hidden="true" />
            )}
          </div>
          <span
            className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 min-w-[22px] h-[22px] px-1.5 rounded-full text-[11px] font-black flex items-center justify-center shadow border-2 border-white tabular-nums ${badgeBg}`}
          >
            {place}
          </span>
        </div>

        <div className={`w-full mt-3 rounded-2xl border px-2 py-2 ${pedestalBg}`}>
          <p className="text-xs font-bold text-[#161823] truncate flex items-center justify-center gap-1">
            {entry.countryFlag && <span className="shrink-0">{entry.countryFlag}</span>}
            <span className="truncate">{entry.displayName || `@${entry.handle}`}</span>
          </p>
          <p className="text-[11px] font-extrabold text-[#FE2C55] tabular-nums mt-0.5">
            {formatCompactPoints(entry.points)}
          </p>
          {activeTab === 'creators' && entry.isLiveNow && (
            <span className="inline-block mt-1 px-1.5 py-0.2 rounded bg-[#FE2C55] text-white text-[9px] font-extrabold tracking-wide">
              LIVE
            </span>
          )}
        </div>
      </button>
    );
  };

  const creatorRankText =
    creatorSummary?.rank != null ? `Puesto ${creatorSummary.rank}` : 'Sin puesto';
  const creatorPointsNeeded = creatorSummary?.pointsToFirstRank ?? creatorSummary?.pointsToNextRank;
  const creatorDiffText =
    creatorSummary?.rank === 1
      ? '¡Estás en el Núm. 1!'
      : `Necesitas ${formatCompactPoints(Math.max(1, creatorPointsNeeded ?? 1))} Diamantes para llegar al Núm. 1`;

  const viewerDonorRankText =
    donorSummary?.rank != null ? `Puesto ${donorSummary.rank}` : 'Sin puesto';
  const viewerDonorDiffText =
    donorSummary?.rank === 1
      ? '¡Estás en el Núm. 1!'
      : donorSummary?.pointsToFirstRank != null
      ? `Necesitas ${formatCompactPoints(Math.max(1, donorSummary.pointsToFirstRank))} Diamantes para llegar al Núm. 1`
      : 'Envía un regalo para llegar al Núm. 1';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Clasificaciones del LIVE"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-3xl bg-[#F6F7FB] text-[#161823] shadow-2xl flex flex-col max-h-[86vh] overflow-hidden"
      >
        {/* Top White Header with Countdown & Tabs */}
        <div className="bg-white rounded-t-3xl border-b border-gray-200/80 px-4 pt-2.5 pb-0 shrink-0">
          <div className="w-10 h-1 rounded-full bg-gray-300 mx-auto mb-2" />

          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-extrabold text-[#161823]">Clasificaciones</h3>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] font-semibold text-[#6E7387] tabular-nums text-right">
                Siguiente actualización: {countdown}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar clasificaciones"
                className="w-7 h-7 rounded-full bg-gray-100 hover:bg-gray-200 text-[#161823] flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Tabs: Clasificación diaria (default) | Donadores */}
          <div className="grid grid-cols-2 mt-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('creators')}
              className={`relative py-2.5 text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'creators'
                  ? 'text-[#161823]'
                  : 'text-[#8A8F9E] hover:text-[#161823]'
              }`}
            >
              Clasificación diaria
              {activeTab === 'creators' && (
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-16 h-[2.5px] rounded-full bg-[#FE2C55]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('donors')}
              className={`relative py-2.5 text-xs sm:text-sm font-bold transition-colors ${
                activeTab === 'donors'
                  ? 'text-[#161823]'
                  : 'text-[#8A8F9E] hover:text-[#161823]'
              }`}
            >
              Donadores
              {activeTab === 'donors' && (
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-16 h-[2.5px] rounded-full bg-[#FE2C55]" />
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Content: Podium (1-3) + List (4-10) */}
        <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3.5">
          {loading && entries.length === 0 ? (
            <div className="py-12 text-center text-xs font-medium text-[#6E7387]">
              Cargando clasificación...
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl bg-white border border-gray-200/80 p-6 text-center flex flex-col items-center gap-2">
              <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center text-[#F59E0B]">
                <Trophy className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-bold text-[#161823]">
                {activeTab === 'creators'
                  ? 'Aún no hay creadores en el podio hoy'
                  : 'Aún no hay donadores esta semana'}
              </p>
              <p className="text-xs text-[#6E7387]">
                {activeTab === 'creators'
                  ? 'Los regalos recibidos durante el LIVE suman puntos diarios al creador.'
                  : 'Envía regalos en el LIVE para aparecer en el Top 10 de Donadores.'}
              </p>
            </div>
          ) : (
            <>
              {/* Podium: 2nd (Left), 1st (Center bigger), 3rd (Right) */}
              <div className="flex items-end justify-center gap-2.5 pt-1">
                {renderPodiumSlot(second, 2)}
                {renderPodiumSlot(first, 1)}
                {renderPodiumSlot(third, 3)}
              </div>

              {/* Ranked List (Positions 4 to 10) */}
              {restEntries.length > 0 && (
                <div className="rounded-2xl bg-white border border-gray-200/80 divide-y divide-gray-100 overflow-hidden shadow-xs">
                  {restEntries.map((entry) => {
                    const isHighlighted =
                      activeTab === 'creators'
                        ? entry.userId === streamCreator.id
                        : Boolean(currentUser && entry.userId === currentUser.id);
                    return (
                      <button
                        key={entry.userId}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile?.(entry.handle);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                          isHighlighted
                            ? 'bg-[#FFF1F4]'
                            : 'hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-5 text-center text-xs font-extrabold text-[#6E7387] tabular-nums shrink-0">
                            {entry.rank}
                          </span>
                          <div className="w-9 h-9 rounded-full bg-gray-100 overflow-hidden flex items-center justify-center shrink-0 border border-gray-200">
                            {entry.avatarUrl ? (
                              <img
                                src={entry.avatarUrl}
                                alt={entry.displayName}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-gray-400" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#161823] truncate flex items-center gap-1">
                              {entry.countryFlag && (
                                <span className="shrink-0">{entry.countryFlag}</span>
                              )}
                              <span className="truncate">
                                {entry.displayName || `@${entry.handle}`}
                              </span>
                              {activeTab === 'creators' && entry.isLiveNow && (
                                <span className="px-1.5 py-0.2 rounded bg-[#FE2C55] text-white text-[9px] font-extrabold shrink-0">
                                  LIVE
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#6E7387] truncate">
                              @{entry.handle}
                            </p>
                          </div>
                        </div>

                        <span className="text-xs font-extrabold text-[#161823] tabular-nums shrink-0">
                          {formatCompactPoints(entry.points)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Fixed Bottom Bar ("Tu Rango") outside scroll */}
        <div className="shrink-0 bg-white border-t border-gray-200 px-4 py-3 pb-5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
          {activeTab === 'creators' ? (
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-full bg-gray-100 overflow-hidden flex items-center justify-center border-2 border-[#E91E63]/60 shrink-0">
                  {streamCreator.avatarUrl ? (
                    <img
                      src={streamCreator.avatarUrl}
                      alt={streamCreator.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-gray-400" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#161823] truncate">
                    Tu Rango: {creatorRankText}
                  </p>
                  <p className="text-[11px] font-medium text-[#6E7387] truncate">
                    {creatorDiffText}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenGiftCatalog}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-[#E91E63] to-[#FF2E93] text-white text-xs font-extrabold shadow-md hover:opacity-95 active:scale-95 transition-all"
              >
                <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enviar un Regalo</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-10 h-10 rounded-full bg-gray-100 overflow-hidden flex items-center justify-center border-2 border-[#E91E63]/60 shrink-0">
                  {currentUser?.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-gray-400" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#161823] truncate">
                    Tu Rango: {viewerDonorRankText}
                  </p>
                  <p className="text-[11px] font-medium text-[#6E7387] truncate">
                    {viewerDonorDiffText}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenGiftCatalog}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-[#E91E63] to-[#FF2E93] text-white text-xs font-extrabold shadow-md hover:opacity-95 active:scale-95 transition-all"
              >
                <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Enviar un Regalo</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
