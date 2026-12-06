import React, { useState } from 'react';
import {
  ChevronRight,
  Clock,
  Gem,
  Gift,
  Heart,
  HeartHandshake,
  Home,
  Music,
  Play,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { LiveSessionSummary } from '../types';
import { getLiveLevelFromXp } from '../lib/liveLevels';

interface LiveSummaryModalProps {
  summary: LiveSessionSummary;
  onClose: () => void;
  onOpenCentroLive: () => void;
  onNotifyToast?: (msg: string) => void;
}

function formatDuration(totalSec: number): string {
  const s = Math.max(1, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

export const LiveSummaryModal: React.FC<LiveSummaryModalProps> = ({
  summary,
  onClose,
  onOpenCentroLive,
  onNotifyToast,
}) => {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const levelInfo = getLiveLevelFromXp(summary.liveXp ?? 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Resumen de tu transmisión LIVE"
      className="fixed inset-0 z-50 bg-gradient-to-b from-[#171923] via-[#11131B] to-[#0A0C14] text-white overflow-y-auto px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto w-full max-w-md flex flex-col gap-3.5">
        {/* Top Bar: Close X + Centro LIVE pill */}
        <div className="flex items-center justify-between py-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar resumen LIVE"
            className="w-10 h-10 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 transition-colors"
          >
            <X className="w-6 h-6" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenCentroLive}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/10 text-xs sm:text-sm font-semibold text-white hover:bg-white/15 transition-colors"
          >
            <span className="relative inline-flex items-center justify-center">
              <Home className="w-4 h-4 text-white" aria-hidden="true" />
              <Play
                className="w-2 h-2 text-[#00F0B5] fill-current absolute -bottom-0.5 -right-0.5"
                aria-hidden="true"
              />
            </span>
            <span>Centro LIVE</span>
          </button>
        </div>

        {/* Main Headline */}
        <h1 className="font-[Instrument_Sans] text-[26px] sm:text-[28px] font-bold text-center tracking-tight text-white mt-1 mb-1">
          ¡Bien hecho!
        </h1>

        {/* Card 1: Real LIVE Metrics (Espectadores, Donadores, Nuevos seguidores) */}
        <div className="rounded-2xl bg-[#1F222C] border border-white/8 p-4 sm:p-5 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => setDetailsOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <div className="grid grid-cols-3 gap-2 flex-1">
              <div className="flex flex-col">
                <span className="text-2xl font-bold text-white tabular-nums leading-tight">
                  {summary.viewersCount}
                </span>
                <span className="text-xs text-white/65 mt-1">Espectadores</span>
              </div>

              <div className="flex flex-col">
                <span className="text-2xl font-bold text-white tabular-nums leading-tight">
                  {summary.donorsCount}
                </span>
                <span className="text-xs text-white/65 mt-1">Donadores</span>
              </div>

              <div className="flex flex-col">
                <span className="text-2xl font-bold text-white tabular-nums leading-tight">
                  {summary.newFollowersCount}
                </span>
                <span className="text-xs text-white/65 mt-1 leading-tight">
                  Nuevos seguidores
                </span>
              </div>
            </div>

            <ChevronRight
              className={`w-5 h-5 text-white/60 shrink-0 transition-transform ${
                detailsOpen ? 'rotate-90 text-[#00F0B5]' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {detailsOpen && (
            <div className="pt-3 border-t border-white/10 grid grid-cols-3 gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-white/80">
                <Clock className="w-3.5 h-3.5 text-[#00F0B5] shrink-0" aria-hidden="true" />
                <span>{formatDuration(summary.durationSec)}</span>
              </div>
              <div className="flex items-center gap-1.5 text-white/80">
                <Heart className="w-3.5 h-3.5 text-[#FF2E93] shrink-0" aria-hidden="true" />
                <span>{summary.likesCount} me gusta</span>
              </div>
              <div className="flex items-center gap-1.5 text-white/80 truncate">
                <Sparkles className="w-3.5 h-3.5 text-[#FFB84D] shrink-0" aria-hidden="true" />
                <span className="truncate">{summary.category}</span>
              </div>
            </div>
          )}

          {/* Nivel LIVE Progress Bar (0 - 50) */}
          <div className="pt-3 border-t border-white/10 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-white">
                <Trophy className="w-3.5 h-3.5 text-[#00F0B5]" aria-hidden="true" />
                <span>
                  Nivel {summary.liveLevel ?? levelInfo.level} · {levelInfo.tierTitle}
                </span>
              </span>
              <span className="text-[11px] text-[#00F0B5] font-semibold tabular-nums">
                {(summary.liveXp ?? 0).toLocaleString()} XP
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#00F0B5]"
                style={{ width: `${levelInfo.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 2: Recompensas LIVE escalonadas */}
        <div className="rounded-2xl bg-[#1F222C] border border-white/8 p-4 sm:p-5 flex flex-col gap-3">
          <h2 className="text-[15px] font-bold text-white">Recompensas LIVE escalonadas</h2>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FFB84D]/15 text-[#FFB84D] flex items-center justify-center shrink-0">
              <Gem className="w-5 h-5" aria-hidden="true" />
            </div>
            <p className="text-xs sm:text-sm text-white/70 leading-snug flex-1">
              Inicia LIVE de manera constante para desbloquear Diamantes más rápido
            </p>
            <button
              type="button"
              onClick={onOpenCentroLive}
              className="px-4 py-1.5 rounded-full bg-[#00F0B5] text-[#05291E] text-xs font-bold shrink-0 hover:opacity-90"
            >
              Más
            </button>
          </div>
        </div>

        {/* Card 3: Canciones de LIVE */}
        <button
          type="button"
          onClick={() =>
            onNotifyToast?.('Activa Regalos de música desde tu Centro LIVE en el próximo directo.')
          }
          className="rounded-2xl bg-[#1F222C] border border-white/8 p-4 sm:p-5 flex flex-col gap-1.5 text-left hover:bg-[#262A36] transition-colors"
        >
          <div className="w-full flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[15px] font-bold text-white">
              <Music className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
              <span>Canciones de LIVE</span>
            </span>
            <ChevronRight className="w-5 h-5 text-white/55 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-xs sm:text-sm text-white/65">
            Haz que el LIVE sea melodioso con Regalos de música
          </p>
        </button>

        {/* Card 4: Club de fans */}
        <button
          type="button"
          onClick={onOpenCentroLive}
          className="rounded-2xl bg-[#1F222C] border border-white/8 p-4 sm:p-5 flex flex-col gap-1.5 text-left hover:bg-[#262A36] transition-colors"
        >
          <div className="w-full flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[15px] font-bold text-white">
              <HeartHandshake className="w-4 h-4 text-[#FF6DAF]" aria-hidden="true" />
              <span>Club de fans</span>
            </span>
            <ChevronRight className="w-5 h-5 text-white/55 shrink-0" aria-hidden="true" />
          </div>
          <p className="text-xs sm:text-sm text-white/65 leading-snug">
            ¡Nuevas ventajas personalizables disponibles! Recompensa a los nuevos fans con estas ventajas actualizadas.
          </p>
        </button>

        {/* Card 5: Disfruta de una experiencia LIVE completa */}
        <div className="rounded-2xl bg-[#1F222C] border border-white/8 p-4 sm:p-5 flex flex-col gap-2">
          <h2 className="text-[15px] font-bold text-white">
            Disfruta de una experiencia LIVE completa
          </h2>
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-white/65">
            <Gift className="w-4 h-4 text-[#00F0B5] shrink-0" aria-hidden="true" />
            <span>
              Cumple los requisitos de transmisiones activas para desbloquear más funciones en ViroKlipz.
            </span>
          </div>
        </div>

        {/* Bottom Primary Green Action */}
        <button
          type="button"
          onClick={onClose}
          className="mt-1 w-full h-12 rounded-full bg-[#00F0B5] text-[#05291E] text-sm font-bold hover:opacity-90 transition-opacity"
        >
          Listo
        </button>
      </div>
    </div>
  );
};
