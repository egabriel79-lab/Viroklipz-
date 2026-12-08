import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Disc3,
  FlipHorizontal2,
  Gift,
  Heart,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  ListChecks,
  Megaphone,
  MessageCircle,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MicOff,
  Music,
  Package,
  Pause,
  Pencil,
  PenTool,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Settings,
  Share2,
  Sliders,
  Sparkles,
  Sticker,
  SwitchCamera,
  User,
  Users,
  VideoOff,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  type LiveMusicTrackId,
  type LiveSoundEffectId,
  type LiveVoiceEffectId,
} from '../lib/liveAudioFx';
import type { LiveAudience, LiveResolution, LiveStreamItem, UserPublic } from '../types';

export type LiveBackdropId = 'none' | 'neon' | 'sunset' | 'galaxy' | 'vip';

export const LIVE_FILTERS = [
  { id: 'normal', label: 'Original', css: 'none' },
  { id: 'neon', label: 'Neón', css: 'contrast(1.22) saturate(1.55) hue-rotate(8deg)' },
  { id: 'cine', label: 'Cine', css: 'contrast(1.18) sepia(0.24) saturate(1.18)' },
  { id: 'bw', label: 'B&N', css: 'grayscale(1) contrast(1.28)' },
  { id: 'warm', label: 'Cálido', css: 'sepia(0.32) saturate(1.32) brightness(1.06)' },
  { id: 'cool', label: 'Frío', css: 'hue-rotate(-18deg) saturate(1.22) contrast(1.1)' },
];

export const LIVE_BACKDROPS: Array<{
  id: LiveBackdropId;
  label: string;
  gradient: string;
  ringColor?: string;
}> = [
  { id: 'none', label: 'Ninguno', gradient: '' },
  {
    id: 'neon',
    label: 'Estudio Neón',
    gradient:
      'radial-gradient(circle at 15% 15%, rgba(0,240,181,0.48), transparent 52%), radial-gradient(circle at 85% 85%, rgba(255,46,147,0.44), transparent 52%), inset 0 0 60px rgba(0,240,181,0.35)',
    ringColor: 'rgba(0,240,181,0.7)',
  },
  {
    id: 'sunset',
    label: 'Atardecer',
    gradient:
      'linear-gradient(160deg, rgba(255,107,74,0.42) 0%, rgba(171,28,105,0.36) 55%, rgba(255,184,77,0.3) 100%), inset 0 0 55px rgba(255,107,74,0.32)',
    ringColor: 'rgba(255,107,74,0.7)',
  },
  {
    id: 'galaxy',
    label: 'Galaxia',
    gradient:
      'radial-gradient(circle at 50% 20%, rgba(114,137,255,0.52), rgba(147,51,234,0.34) 55%, rgba(7,9,22,0.4) 85%), inset 0 0 65px rgba(139,92,246,0.38)',
    ringColor: 'rgba(139,92,246,0.75)',
  },
  {
    id: 'vip',
    label: 'Escenario VIP',
    gradient:
      'radial-gradient(circle at 50% 30%, rgba(255,184,77,0.44), rgba(171,28,105,0.34) 62%), inset 0 0 60px rgba(255,184,77,0.38)',
    ringColor: 'rgba(255,184,77,0.8)',
  },
];

export const LIVE_STICKERS = ['😂', '🤣', '🔥', '💖', '👑', '🎉', '⚡', '😎', '💎', '🚀'];

/* ------------------------------------------------------------------
 * SHEET 1: "Interactúa con los demás" (Screenshot 1)
 * ------------------------------------------------------------------ */
interface LiveInteractSheetProps {
  onClose: () => void;
  audienceFavoritesEnabled: boolean;
  onToggleAudienceFavorites: () => void;
  activeBackdrop: LiveBackdropId;
  onSelectBackdrop: (id: LiveBackdropId) => void;
  activeMusic: LiveMusicTrackId;
  musicVolume: number;
  onSelectMusic: (id: LiveMusicTrackId) => void;
  onChangeMusicVolume: (vol: number) => void;
  onPublishPoll: (poll: { question: string; options: [string, string] }) => void;
  onPublishDrawing: (hint: string, dataUrl: string) => void;
  onDropChest: (coins: number) => void;
  onSetGiftGoal: (label: string, target: number) => void;
}

export const LiveInteractSheet: React.FC<LiveInteractSheetProps> = ({
  onClose,
  audienceFavoritesEnabled,
  onToggleAudienceFavorites,
  activeBackdrop,
  onSelectBackdrop,
  activeMusic,
  musicVolume,
  onSelectMusic,
  onChangeMusicVolume,
  onPublishPoll,
  onPublishDrawing,
  onDropChest,
  onSetGiftGoal,
}) => {
  const [subView, setSubView] = useState<
    'menu' | 'poll' | 'draw' | 'guide' | 'chest' | 'gift_bag' | 'backdrop' | 'music'
  >('menu');

  // Poll form
  const [pollQuestion, setPollQuestion] = useState('¿Qué prefieren ver ahora?');
  const [pollOptA, setPollOptA] = useState('Música y baile');
  const [pollOptB, setPollOptB] = useState('Preguntas y saludos');

  // Draw & Guess canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [drawHint, setDrawHint] = useState('');
  const [drawColor, setDrawColor] = useState('#00F0B5');

  // Gift bag goal
  const [goalLabel, setGoalLabel] = useState('Meta de Rosas 🌹');
  const [goalTarget, setGoalTarget] = useState(10);

  const getCanvasCoords = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const { x, y } = getCanvasCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const moveDraw = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>
  ) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCanvasCoords(e);
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white text-slate-900 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col gap-4 shadow-2xl max-h-[82vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          {subView !== 'menu' ? (
            <button
              type="button"
              onClick={() => setSubView('menu')}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700"
            >
              Volver
            </button>
          ) : (
            <span className="w-10" aria-hidden="true" />
          )}
          <h3 className="text-base font-extrabold text-slate-900 text-center">
            {subView === 'menu' && 'Interactúa con los demás'}
            {subView === 'poll' && 'Encuesta en vivo'}
            {subView === 'draw' && 'Dibuja y adivina'}
            {subView === 'guide' && 'Guía de LIVE'}
            {subView === 'chest' && 'Cofre del tesoro'}
            {subView === 'gift_bag' && 'Bolsa de obsequios'}
            {subView === 'backdrop' && 'Fondo de pantalla'}
            {subView === 'music' && 'Canciones de LIVE'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[40px] min-w-[40px] rounded-full bg-slate-100 text-slate-700 flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {subView === 'menu' && (
          <div className="grid grid-cols-4 gap-x-2 gap-y-5 pt-1 text-center">
            <button
              type="button"
              onClick={() => setSubView('poll')}
              className="flex flex-col items-center gap-1.5 min-h-[64px]"
            >
              <span className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center">
                <ListChecks className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-800">
                Encuesta y Votar
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubView('draw')}
              className="flex flex-col items-center gap-1.5 min-h-[64px]"
            >
              <span className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center">
                <PenTool className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-800">
                Dibuja y adivina
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubView('guide')}
              className="flex flex-col items-center gap-1.5 min-h-[64px]"
            >
              <span className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-800">
                Guía
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubView('chest')}
              className="flex flex-col items-center gap-1.5 min-h-[64px]"
            >
              <span className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center">
                <Package className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-800">
                Cofre del tesoro
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubView('gift_bag')}
              className="flex flex-col items-center gap-1.5 min-h-[64px]"
            >
              <span className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-900 flex items-center justify-center">
                <Gift className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-800">
                Bolsa de obsequios
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubView('backdrop')}
              className="flex flex-col items-center gap-1.5 min-h-[64px]"
            >
              <span
                className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                  activeBackdrop !== 'none'
                    ? 'bg-emerald-100 text-emerald-700 ring-2 ring-emerald-500'
                    : 'bg-slate-100 text-slate-900'
                }`}
              >
                <ImageIcon className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-800">
                Fondo de IA
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleAudienceFavorites}
              className="flex flex-col items-center gap-1.5 min-h-[64px]"
            >
              <span
                className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                  audienceFavoritesEnabled
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-slate-900'
                }`}
              >
                <Heart className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-800">
                Favorito del público
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubView('music')}
              className="flex flex-col items-center gap-1.5 min-h-[64px]"
            >
              <span
                className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                  activeMusic !== 'none'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-slate-900'
                }`}
              >
                <Disc3 className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="text-[11px] font-medium leading-tight text-slate-800">
                Canciones de LIVE
              </span>
            </button>
          </div>
        )}

        {subView === 'poll' && (
          <div className="flex flex-col gap-3">
            <input
              type="text"
              maxLength={80}
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Pregunta de la encuesta..."
              className="w-full min-h-[44px] rounded-xl bg-slate-100 px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                maxLength={32}
                value={pollOptA}
                onChange={(e) => setPollOptA(e.target.value)}
                placeholder="Opción 1"
                className="w-full min-h-[44px] rounded-xl bg-slate-100 px-3 text-sm text-slate-900"
              />
              <input
                type="text"
                maxLength={32}
                value={pollOptB}
                onChange={(e) => setPollOptB(e.target.value)}
                placeholder="Opción 2"
                className="w-full min-h-[44px] rounded-xl bg-slate-100 px-3 text-sm text-slate-900"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!pollQuestion.trim() || !pollOptA.trim() || !pollOptB.trim()) return;
                onPublishPoll({
                  question: pollQuestion.trim(),
                  options: [pollOptA.trim(), pollOptB.trim()],
                });
                onClose();
              }}
              className="w-full min-h-[46px] rounded-xl bg-emerald-500 text-white text-sm font-bold"
            >
              Publicar encuesta en el LIVE
            </button>
          </div>
        )}

        {subView === 'draw' && (
          <div className="flex flex-col gap-3">
            <canvas
              ref={canvasRef}
              width={320}
              height={180}
              onMouseDown={startDraw}
              onMouseMove={moveDraw}
              onMouseUp={endDraw}
              onMouseLeave={endDraw}
              onTouchStart={startDraw}
              onTouchMove={moveDraw}
              onTouchEnd={endDraw}
              className="w-full h-44 rounded-2xl bg-[#0B0E1E] border border-slate-300 touch-none cursor-crosshair"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {['#00F0B5', '#FF2E93', '#FFB84D', '#FFFFFF'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDrawColor(c)}
                    aria-label={`Color ${c}`}
                    style={{ backgroundColor: c }}
                    className={`w-7 h-7 rounded-full border-2 ${
                      drawColor === c ? 'border-slate-900 scale-110' : 'border-slate-300'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={clearCanvas}
                className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-bold text-slate-700"
              >
                Limpiar
              </button>
            </div>
            <input
              type="text"
              maxLength={40}
              value={drawHint}
              onChange={(e) => setDrawHint(e.target.value)}
              placeholder="Pista opcional (ej. Animal, Comida)..."
              className="w-full min-h-[42px] rounded-xl bg-slate-100 px-3 text-sm text-slate-900"
            />
            <button
              type="button"
              onClick={() => {
                const url = canvasRef.current?.toDataURL('image/png') || '';
                if (url) {
                  onPublishDrawing(drawHint.trim() || '¡Adivina qué dibujé!', url);
                  onClose();
                }
              }}
              className="w-full min-h-[46px] rounded-xl bg-emerald-500 text-white text-sm font-bold"
            >
              Mostrar dibujo en pantalla
            </button>
          </div>
        )}

        {subView === 'guide' && (
          <div className="flex flex-col gap-2.5 text-xs text-slate-700 leading-relaxed">
            <div className="p-3 rounded-xl bg-slate-100">
              <strong className="text-slate-900 block mb-0.5">1. Sube del Nivel 0 al 50</strong>
              Cada tap-tap en pantalla suma +1 XP y los regalos suman de +25 a +150 XP en tiempo real.
            </div>
            <div className="p-3 rounded-xl bg-slate-100">
              <strong className="text-slate-900 block mb-0.5">2. VIP Donador y Favoritos</strong>
              Actívalos para destacar con nombre y foto a quienes más apoyan tu LIVE.
            </div>
            <div className="p-3 rounded-xl bg-slate-100">
              <strong className="text-slate-900 block mb-0.5">3. Encuestas y Cofres</strong>
              Usa encuestas en vivo y cofres del tesoro para multiplicar la interacción del chat.
            </div>
          </div>
        )}

        {subView === 'chest' && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-slate-600">
              Lanza un Cofre del Tesoro de 30 segundos en pantalla para premiar a tu audiencia activa:
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[25, 50, 100].map((coins) => (
                <button
                  key={coins}
                  type="button"
                  onClick={() => {
                    onDropChest(coins);
                    onClose();
                  }}
                  className="min-h-[54px] rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-bold text-xs flex flex-col items-center justify-center gap-0.5 hover:bg-amber-100"
                >
                  <span className="text-base font-extrabold">{coins}</span>
                  <span>monedas</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {subView === 'gift_bag' && (
          <div className="flex flex-col gap-3">
            <input
              type="text"
              maxLength={40}
              value={goalLabel}
              onChange={(e) => setGoalLabel(e.target.value)}
              placeholder="Nombre de la meta..."
              className="w-full min-h-[44px] rounded-xl bg-slate-100 px-3 text-sm text-slate-900"
            />
            <div className="flex items-center justify-between gap-2 bg-slate-100 rounded-xl p-3">
              <span className="text-xs font-bold text-slate-700">Objetivo de regalos:</span>
              <div className="flex items-center gap-2">
                {[5, 10, 25, 50].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGoalTarget(n)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                      goalTarget === n
                        ? 'bg-emerald-500 text-white'
                        : 'bg-white text-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onSetGiftGoal(goalLabel.trim() || 'Meta de regalos', goalTarget);
                onClose();
              }}
              className="w-full min-h-[46px] rounded-xl bg-emerald-500 text-white text-sm font-bold"
            >
              Fijar meta en el LIVE
            </button>
          </div>
        )}

        {subView === 'backdrop' && (
          <div className="grid grid-cols-2 gap-2.5">
            {LIVE_BACKDROPS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                onClick={() => {
                  onSelectBackdrop(bg.id);
                  onClose();
                }}
                className={`min-h-[52px] px-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                  activeBackdrop === bg.id
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <span>{bg.label}</span>
                {activeBackdrop === bg.id && <Check className="w-4 h-4 text-emerald-600" />}
              </button>
            ))}
          </div>
        )}

        {subView === 'music' && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'none', label: 'Sin música' },
                  { id: 'lofi', label: 'Lo-Fi Nocturno' },
                  { id: 'urbano', label: 'Ritmo Urbano' },
                  { id: 'synth', label: 'Sintetizador' },
                  { id: 'acustico', label: 'Acústico Suave' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectMusic(t.id)}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                    activeMusic === t.id
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                      : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <span>{t.label}</span>
                  {activeMusic === t.id && <Music className="w-3.5 h-3.5 text-emerald-600" />}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-3 text-xs font-semibold text-slate-700 pt-1">
              <span>Volumen</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(musicVolume * 100)}
                onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
                className="flex-1 accent-emerald-500"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------
 * SHEET 2: "Compartir" (Screenshot 3)
 * ------------------------------------------------------------------ */
interface LiveShareSheetProps {
  stream: LiveStreamItem;
  currentUser: UserPublic | null;
  onClose: () => void;
  onOpenComments: () => void;
  onNotifyToast?: (msg: string) => void;
}

export const LiveShareSheet: React.FC<LiveShareSheetProps> = ({
  stream,
  currentUser,
  onClose,
  onOpenComments,
  onNotifyToast,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<Array<{ id: string; handle: string; displayName: string; avatarUrl: string | null }>>([]);
  const [sentIds, setSentIds] = useState<Record<string, boolean>>({});
  const [avatarErrs, setAvatarErrs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    api
      .getMessagePeers()
      .then((res) => {
        if (!active) return;
        setUsers(
          (res.peers || []).map((p) => ({
            id: p.user.id,
            handle: p.user.handle,
            displayName: p.user.displayName,
            avatarUrl: p.user.avatarUrl,
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filteredUsers = users.filter((u) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return u.handle.toLowerCase().includes(q) || u.displayName.toLowerCase().includes(q);
  });

  const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
  const shareText = `¡Únete al LIVE de @${stream.creator.handle} en ViroKlipz: ${stream.title}!`;

  const handleCopyLink = async () => {
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    onNotifyToast?.('Enlace del LIVE copiado.');
  };

  const handlePostStatus = async (asStory: boolean) => {
    if (!currentUser) {
      onNotifyToast?.('Inicia sesión para compartir en tu estado.');
      return;
    }
    try {
      await api.postCommunityMessage(
        asStory
          ? `📸 Story LIVE de @${stream.creator.handle}: "${stream.title}" — ${shareUrl}`
          : `🔴 Estoy en LIVE ahora en ViroKlipz: "${stream.title}" — ${shareUrl}`
      );
      onNotifyToast?.(
        asStory ? 'Momento agregado a Story y Comunidad.' : 'Estado LIVE publicado en Comunidad.'
      );
      onClose();
    } catch {
      onNotifyToast?.('No se pudo publicar en Comunidad.');
    }
  };

  const handleInviteUserDm = async (u: { id: string; handle: string }) => {
    if (!currentUser) {
      onNotifyToast?.('Inicia sesión para invitar usuarios.');
      return;
    }
    try {
      await api.sendDirectMessage(
        u.id,
        `🔴 ¡Te invito a ver mi LIVE en ViroKlipz: "${stream.title}"! ${shareUrl}`
      );
      setSentIds((prev) => ({ ...prev, [u.id]: true }));
      onNotifyToast?.(`Invitación enviada a @${u.handle}.`);
    } catch {
      onNotifyToast?.('No se pudo enviar la invitación.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white text-slate-900 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col gap-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Search - Compartir - Close */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Buscar contactos"
            className="min-h-[44px] min-w-[44px] rounded-full text-slate-800 hover:bg-slate-100 flex items-center justify-center"
          >
            <Search className="w-5 h-5" aria-hidden="true" />
          </button>
          <h3 className="text-base font-extrabold text-slate-900">Compartir</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar compartir"
            className="min-h-[44px] min-w-[44px] rounded-full text-slate-800 hover:bg-slate-100 flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {searchOpen && (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar contacto por @usuario..."
            className="w-full min-h-[42px] rounded-xl bg-slate-100 px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        )}

        {/* Horizontal Avatars Row */}
        {filteredUsers.length > 0 && (
          <div className="flex items-start gap-3 overflow-x-auto pb-1 no-scrollbar">
            {filteredUsers.slice(0, 14).map((u) => {
              const showFallback = !u.avatarUrl || Boolean(avatarErrs[u.id]);
              const isSent = Boolean(sentIds[u.id]);
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => void handleInviteUserDm(u)}
                  className="flex flex-col items-center gap-1.5 w-16 shrink-0"
                >
                  <div className="relative w-13 h-13 rounded-full bg-slate-200 overflow-hidden flex items-center justify-center border border-slate-200">
                    {!showFallback ? (
                      <img
                        src={u.avatarUrl!}
                        alt={u.displayName}
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarErrs((prev) => ({ ...prev, [u.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-6 h-6 text-slate-500" aria-hidden="true" />
                    )}
                    {isSent && (
                      <span className="absolute inset-0 bg-emerald-600/75 flex items-center justify-center text-white">
                        <Check className="w-5 h-5" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-700 leading-tight text-center line-clamp-2 w-full">
                    {u.displayName || u.handle}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Row 1: 5 Share Destinations */}
        <div className="grid grid-cols-5 gap-2 text-center">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="flex flex-col items-center gap-1.5"
          >
            <span className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center shadow-sm">
              <Link2 className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-slate-700 leading-tight">
              Copiar enlace
            </span>
          </button>

          <a
            href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5"
          >
            <span className="w-12 h-12 rounded-full bg-green-500 text-white flex items-center justify-center shadow-sm">
              <MessageCircle className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-slate-700 leading-tight">
              WhatsApp
            </span>
          </a>

          <button
            type="button"
            onClick={() => void handlePostStatus(false)}
            className="flex flex-col items-center gap-1.5"
          >
            <span className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-sm">
              <Radio className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-slate-700 leading-tight">
              Status
            </span>
          </button>

          <a
            href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5"
          >
            <span className="w-12 h-12 rounded-full bg-[#1877F2] text-white flex items-center justify-center shadow-sm font-extrabold text-xl">
              f
            </span>
            <span className="text-[11px] font-medium text-slate-700 leading-tight">
              Facebook
            </span>
          </a>

          <a
            href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(
              shareText
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5"
          >
            <span className="w-12 h-12 rounded-full bg-sky-500 text-white flex items-center justify-center shadow-sm">
              <Send className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-slate-700 leading-tight">
              Telegram
            </span>
          </a>
        </div>

        {/* Row 2: Agregar a Story + Comentarios */}
        <div className="grid grid-cols-5 gap-2 text-center pt-1">
          <button
            type="button"
            onClick={() => void handlePostStatus(true)}
            className="flex flex-col items-center gap-1.5"
          >
            <span className="w-12 h-12 rounded-full bg-slate-100 text-slate-800 flex items-center justify-center">
              <Plus className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-slate-700 leading-tight">
              Agregar a Story
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenComments();
            }}
            className="flex flex-col items-center gap-1.5"
          >
            <span className="w-12 h-12 rounded-full bg-slate-100 text-slate-800 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-slate-700 leading-tight">
              Comentarios
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------
 * SHEET 3: Dark Effects / Tools Sheet (Screenshot 4)
 * ------------------------------------------------------------------ */
interface LiveEffectsSheetProps {
  onClose: () => void;
  enhanceEnabled: boolean;
  onToggleEnhance: () => void;
  activeFilterId: string;
  onSelectFilter: (id: string) => void;
  activeSticker: string | null;
  onSelectSticker: (emoji: string | null) => void;
  activeMusic: LiveMusicTrackId;
  musicVolume: number;
  onSelectMusic: (id: LiveMusicTrackId) => void;
  onChangeMusicVolume: (vol: number) => void;
  voiceEffect: LiveVoiceEffectId;
  onSelectVoiceEffect: (id: LiveVoiceEffectId) => void;
  onPlaySoundEffect: (id: LiveSoundEffectId) => void;
  activeBackdrop: LiveBackdropId;
  onSelectBackdrop: (id: LiveBackdropId) => void;
  welcomeBanner: string;
  onSaveWelcomeBanner: (banner: string) => void;
  onNotifyToast?: (msg: string) => void;
}

export const LiveEffectsSheet: React.FC<LiveEffectsSheetProps> = ({
  onClose,
  enhanceEnabled,
  onToggleEnhance,
  activeFilterId,
  onSelectFilter,
  activeSticker,
  onSelectSticker,
  activeMusic,
  musicVolume,
  onSelectMusic,
  onChangeMusicVolume,
  voiceEffect,
  onSelectVoiceEffect,
  onPlaySoundEffect,
  activeBackdrop,
  onSelectBackdrop,
  welcomeBanner,
  onSaveWelcomeBanner,
  onNotifyToast,
}) => {
  const [subPanel, setSubPanel] = useState<
    'none' | 'filters' | 'stickers' | 'music' | 'voice' | 'sfx' | 'backdrop' | 'panels'
  >('none');
  const [bannerDraft, setBannerDraft] = useState(welcomeBanner);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-[#161823] text-white border-t border-white/10 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col gap-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {subPanel !== 'none' && (
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#00F0B5]">
                {subPanel === 'filters' && 'Filtros de cámara'}
                {subPanel === 'stickers' && 'Stickers en vivo'}
                {subPanel === 'music' && 'Música de fondo'}
                {subPanel === 'voice' && 'Efectos de voz'}
                {subPanel === 'sfx' && 'Efectos de sonido'}
                {subPanel === 'backdrop' && 'Fondo de estudio'}
                {subPanel === 'panels' && 'Panel fijado en pantalla'}
              </span>
              <button
                type="button"
                onClick={() => setSubPanel('none')}
                className="text-xs text-[#A8AAC0] hover:text-white"
              >
                Cerrar
              </button>
            </div>

            {subPanel === 'filters' && (
              <div className="flex flex-wrap gap-1.5">
                {LIVE_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      activeFilterId === f.id
                        ? 'bg-[#00F0B5] text-[#05291E]'
                        : 'bg-white/10 text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {subPanel === 'stickers' && (
              <div className="flex flex-wrap items-center gap-2">
                {LIVE_STICKERS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onSelectSticker(activeSticker === emoji ? null : emoji)}
                    className={`w-10 h-10 rounded-xl text-lg flex items-center justify-center ${
                      activeSticker === emoji
                        ? 'bg-[#00F0B5] ring-2 ring-white'
                        : 'bg-white/10 hover:bg-white/20'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
                {activeSticker && (
                  <button
                    type="button"
                    onClick={() => onSelectSticker(null)}
                    className="px-3 py-2 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-bold"
                  >
                    Quitar
                  </button>
                )}
              </div>
            )}

            {subPanel === 'music' && (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'none', label: 'Apagada' },
                      { id: 'lofi', label: 'Lo-Fi' },
                      { id: 'urbano', label: 'Urbano' },
                      { id: 'synth', label: 'Neón' },
                      { id: 'acustico', label: 'Acústico' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onSelectMusic(t.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                        activeMusic === t.id
                          ? 'bg-[#00F0B5] text-[#05291E]'
                          : 'bg-white/10 text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {activeMusic !== 'none' && (
                  <label className="flex items-center gap-2.5 text-[11px] font-semibold text-white/85 pt-0.5">
                    <span>Volumen</span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={Math.round(musicVolume * 100)}
                      onChange={(e) => onChangeMusicVolume(Number(e.target.value) / 100)}
                      className="flex-1 accent-[#00F0B5]"
                    />
                    <span className="tabular-nums w-8 text-right">
                      {Math.round(musicVolume * 100)}%
                    </span>
                  </label>
                )}
              </div>
            )}

            {subPanel === 'voice' && (
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'none', label: 'Natural' },
                    { id: 'studio', label: 'Estudio' },
                    { id: 'echo', label: 'Eco' },
                    { id: 'deep', label: 'Grave' },
                    { id: 'robot', label: '🤖 Robot' },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      onSelectVoiceEffect(v.id);
                      onNotifyToast?.(`Voz en vivo: ${v.label}.`);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      voiceEffect === v.id
                        ? 'bg-[#00F0B5] text-[#05291E]'
                        : 'bg-white/10 text-white'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}

            {subPanel === 'sfx' && (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'laugh', label: '😂 Risas' },
                    { id: 'applause', label: '👏 Aplausos' },
                    { id: 'fanfare', label: '🎺 Fanfarria' },
                    { id: 'bell', label: '🔔 Campana' },
                    { id: 'drum', label: '🥁 Redoble' },
                    { id: 'wow', label: '🤩 ¡Wow!' },
                  ] as Array<{ id: LiveSoundEffectId; label: string }>
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onPlaySoundEffect(s.id)}
                    className="min-h-[42px] rounded-xl bg-white/10 hover:bg-[#00F0B5] hover:text-[#05291E] active:scale-95 text-xs font-bold transition-all"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            {subPanel === 'backdrop' && (
              <div className="flex flex-wrap gap-1.5">
                {LIVE_BACKDROPS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onSelectBackdrop(bg.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      activeBackdrop === bg.id
                        ? 'bg-[#00F0B5] text-[#05291E]'
                        : 'bg-white/10 text-white'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            )}

            {subPanel === 'panels' && (
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  maxLength={90}
                  value={bannerDraft}
                  onChange={(e) => setBannerDraft(e.target.value)}
                  placeholder="Mensaje fijado en el LIVE (ej. ¡Meta 100 likes!)"
                  className="w-full min-h-[40px] rounded-xl bg-[#0B0E1E] border border-white/15 px-3 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    onSaveWelcomeBanner(bannerDraft.trim());
                    setSubPanel('none');
                  }}
                  className="min-h-[38px] rounded-xl bg-[#00F0B5] text-[#05291E] text-xs font-extrabold"
                >
                  Guardar panel
                </button>
              </div>
            )}
          </div>
        )}

        {/* 2x4 Grid matching Screenshot 4 */}
        <div className="grid grid-cols-4 gap-x-2 gap-y-5 text-center">
          <button
            type="button"
            onClick={onToggleEnhance}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                enhanceEnabled ? 'bg-[#00F0B5] text-[#05291E]' : 'bg-white/10 text-white'
              }`}
            >
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-white/90">Mejorar</span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'filters' ? 'none' : 'filters'))}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                activeFilterId !== 'normal'
                  ? 'bg-[#00F0B5] text-[#05291E]'
                  : 'bg-white/10 text-white'
              }`}
            >
              <Wand2 className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-white/90">Efectos</span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'stickers' ? 'none' : 'stickers'))}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                activeSticker ? 'bg-[#00F0B5] text-[#05291E]' : 'bg-white/10 text-white'
              }`}
            >
              <Sticker className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-white/90">Stickers</span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'music' ? 'none' : 'music'))}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                activeMusic !== 'none'
                  ? 'bg-[#00F0B5] text-[#05291E]'
                  : 'bg-white/10 text-white'
              }`}
            >
              <Music className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-white/90">Música</span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'voice' ? 'none' : 'voice'))}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                voiceEffect !== 'none'
                  ? 'bg-[#00F0B5] text-[#05291E]'
                  : 'bg-white/10 text-white'
              }`}
            >
              <Radio className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-white/90 leading-tight">
              Efectos de voz
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'sfx' ? 'none' : 'sfx'))}
            className="flex flex-col items-center gap-1.5"
          >
            <span className="w-11 h-11 rounded-2xl bg-white/10 text-white flex items-center justify-center">
              <Volume2 className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-white/90 leading-tight">
              Efectos de sonido
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'backdrop' ? 'none' : 'backdrop'))}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                activeBackdrop !== 'none'
                  ? 'bg-[#00F0B5] text-[#05291E]'
                  : 'bg-white/10 text-white'
              }`}
            >
              <ImageIcon className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-white/90">Fondo</span>
          </button>

          <button
            type="button"
            onClick={() => setSubPanel((p) => (p === 'panels' ? 'none' : 'panels'))}
            className="flex flex-col items-center gap-1.5"
          >
            <span
              className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                welcomeBanner.trim()
                  ? 'bg-[#00F0B5] text-[#05291E]'
                  : 'bg-white/10 text-white'
              }`}
            >
              <LayoutTemplate className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-white/90">Paneles</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------
 * SHEET 4: Light More Controls Sheet (Screenshot 5)
 * ------------------------------------------------------------------ */
interface LiveMoreControlsSheetProps {
  streamId: string;
  streamTitle: string;
  resolution: LiveResolution;
  audience: LiveAudience;
  onClose: () => void;
  camEnabled: boolean;
  onToggleCam: () => void;
  onFlipCamera: () => void;
  isMirrored: boolean;
  onToggleMirror: () => void;
  micEnabled: boolean;
  hasAudioTrack: boolean;
  onToggleMic: () => void;
  isPaused: boolean;
  onTogglePause: () => void;
  hasActiveEffects: boolean;
  onOpenEffects: () => void;
  onOpenInteract: () => void;
  guestRequestsCount: number;
  onOpenGuestRequests: () => void;
  giftsDisabled: boolean;
  onToggleGiftsDisabled: () => void;
  commentsDisabled: boolean;
  onOpenCommentComposer: () => void;
  onToggleCommentsDisabled: () => void;
  showAboutMe: boolean;
  onToggleAboutMe: () => void;
  allowHighlights: boolean;
  onToggleAllowHighlights: () => void;
  onUpdateTitle: (nextTitle: string) => Promise<void>;
  campaignTitle: string;
  campaignTarget: number;
  onSaveCampaign: (title: string, target: number) => Promise<void>;
  noiseReduction: boolean;
  onToggleNoiseReduction: () => void;
  audienceFavoritesEnabled: boolean;
  onToggleAudienceFavorites: () => void;
  vipDonorAlertEnabled: boolean;
  onToggleVipDonorAlert: () => void;
  onChangeResolution: (res: LiveResolution) => void;
  onRequestEndLive: () => void;
  onNotifyToast?: (msg: string) => void;
}

export const LiveMoreControlsSheet: React.FC<LiveMoreControlsSheetProps> = ({
  streamId,
  streamTitle,
  resolution,
  onClose,
  camEnabled,
  onToggleCam,
  onFlipCamera,
  isMirrored,
  onToggleMirror,
  micEnabled,
  hasAudioTrack,
  onToggleMic,
  isPaused,
  onTogglePause,
  hasActiveEffects,
  onOpenEffects,
  onOpenInteract,
  guestRequestsCount,
  onOpenGuestRequests,
  giftsDisabled,
  onToggleGiftsDisabled,
  commentsDisabled,
  onOpenCommentComposer,
  onToggleCommentsDisabled,
  showAboutMe,
  onToggleAboutMe,
  allowHighlights,
  onToggleAllowHighlights,
  onUpdateTitle,
  campaignTitle,
  campaignTarget,
  onSaveCampaign,
  noiseReduction,
  onToggleNoiseReduction,
  audienceFavoritesEnabled,
  onToggleAudienceFavorites,
  vipDonorAlertEnabled,
  onToggleVipDonorAlert,
  onChangeResolution,
  onRequestEndLive,
  onNotifyToast,
}) => {
  const [subPanel, setSubPanel] = useState<'main' | 'title' | 'campaign' | 'settings' | 'report'>(
    'main'
  );
  const [titleDraft, setTitleDraft] = useState(streamTitle);
  const [campaignDraft, setCampaignDraft] = useState(
    campaignTitle || 'Meta de seguidores en vivo'
  );
  const [campaignTargetDraft, setCampaignTargetDraft] = useState(campaignTarget || 20);
  const [reportText, setReportText] = useState('');
  const [saving, setSaving] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-[#121212]/95 backdrop-blur-2xl border-t border-white/15 text-white p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col gap-3.5 shadow-2xl max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto" />
        {subPanel === 'main' && (
          <>
            {/* Top Row: Camera, Flip, Mirror, Mic */}
            <div className="grid grid-cols-4 gap-2 py-1.5 place-items-center">
              <button
                type="button"
                onClick={onToggleCam}
                aria-label={camEnabled ? 'Apagar cámara' : 'Encender cámara'}
                className="flex flex-col items-center gap-1.5"
              >
                <span
                  className={`w-12 h-12 rounded-full flex items-center justify-center border transition-all ${
                    camEnabled
                      ? 'bg-[#00BCD4]/20 border-[#00BCD4] text-[#00BCD4] shadow-[0_0_12px_rgba(0,188,212,0.4)]'
                      : 'bg-[#E91E63]/20 border-[#E91E63] text-[#E91E63]'
                  }`}
                >
                  {camEnabled ? (
                    <Camera className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <VideoOff className="w-5 h-5" aria-hidden="true" />
                  )}
                </span>
                <span className="text-[11px] font-medium text-white/85">Cámara</span>
              </button>

              <button
                type="button"
                onClick={onFlipCamera}
                aria-label="Girar cámara"
                className="flex flex-col items-center gap-1.5"
              >
                <span className="w-12 h-12 rounded-full bg-white/10 border border-white/15 hover:bg-white/20 text-white flex items-center justify-center transition-colors">
                  <SwitchCamera className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-medium text-white/85">Girar</span>
              </button>

              <button
                type="button"
                onClick={onToggleMirror}
                aria-label="Reflejar cámara"
                className="flex flex-col items-center gap-1.5"
              >
                <span
                  className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
                    isMirrored
                      ? 'bg-[#00BCD4]/20 border-[#00BCD4] text-[#00BCD4]'
                      : 'bg-white/10 border-white/15 hover:bg-white/20 text-white'
                  }`}
                >
                  <FlipHorizontal2 className="w-5 h-5" aria-hidden="true" />
                </span>
                <span className="text-[11px] font-medium text-white/85">Reflejar</span>
              </button>

              <button
                type="button"
                onClick={onToggleMic}
                disabled={!hasAudioTrack}
                aria-label={micEnabled ? 'Silenciar micrófono' : 'Activar micrófono'}
                className="flex flex-col items-center gap-1.5 disabled:opacity-40"
              >
                <span
                  className={`w-12 h-12 rounded-full border flex items-center justify-center transition-colors ${
                    !micEnabled
                      ? 'bg-[#E91E63]/20 border-[#E91E63] text-[#E91E63]'
                      : 'bg-white/10 border-white/15 hover:bg-white/20 text-white'
                  }`}
                >
                  {micEnabled ? (
                    <Mic className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <MicOff className="w-5 h-5" aria-hidden="true" />
                  )}
                </span>
                <span className="text-[11px] font-medium text-white/85">Micrófono</span>
              </button>
            </div>

            {/* Primary Moved Actions: Efectos, Ajustes, Interactuar, Invitados */}
            <div className="rounded-2xl bg-white/[0.06] border border-white/10 divide-y divide-white/10 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenEffects();
                }}
                className="w-full min-h-[50px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  <Wand2
                    className={`w-5 h-5 ${hasActiveEffects ? 'text-[#00BCD4]' : 'text-white'}`}
                    aria-hidden="true"
                  />
                  <span>Efectos y música</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
                  {hasActiveEffects && <span className="text-[#00BCD4] font-bold">Activo</span>}
                  <ChevronRight className="w-4 h-4 text-white/40" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSubPanel('settings')}
                className="w-full min-h-[50px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  <Settings className="w-5 h-5 text-white" aria-hidden="true" />
                  <span>Ajustes</span>
                </span>
                <ChevronRight className="w-4 h-4 text-white/40" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenInteract();
                }}
                className="w-full min-h-[50px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  <MessageSquarePlus className="w-5 h-5 text-white" aria-hidden="true" />
                  <span>Encuestas y dinámicas</span>
                </span>
                <ChevronRight className="w-4 h-4 text-white/40" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenGuestRequests();
                }}
                className="w-full min-h-[50px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  <Users
                    className={`w-5 h-5 ${guestRequestsCount > 0 ? 'text-[#E91E63]' : 'text-white'}`}
                    aria-hidden="true"
                  />
                  <span>Solicitudes de invitados</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
                  {guestRequestsCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#E91E63] text-white text-[10px] font-bold tabular-nums">
                      {guestRequestsCount}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-white/40" aria-hidden="true" />
                </span>
              </button>
            </div>

            {/* Stream Controls List */}
            <div className="rounded-2xl bg-white/[0.06] border border-white/10 divide-y divide-white/10 overflow-hidden">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  {isPaused ? (
                    <Play className="w-5 h-5 text-[#00BCD4]" aria-hidden="true" />
                  ) : (
                    <Pause className="w-5 h-5 text-white" aria-hidden="true" />
                  )}
                  <span>{isPaused ? 'Reanudar LIVE' : 'Pausar LIVE'}</span>
                </span>
                <span className="text-xs text-white/60">{isPaused ? 'Pausado' : 'En vivo'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleGiftsDisabled}
                className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  <Gift
                    className={`w-5 h-5 ${!giftsDisabled ? 'text-[#E91E63]' : 'text-white/60'}`}
                    aria-hidden="true"
                  />
                  <span>Regalos LIVE</span>
                </span>
                <span className="text-xs text-white/60">
                  {giftsDisabled ? 'Desactivados' : 'Activos'}
                </span>
              </button>

              <div className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-semibold text-white">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenCommentComposer();
                  }}
                  className="flex-1 flex items-center gap-3 text-left py-2"
                >
                  <MessageCircle className="w-5 h-5 text-white" aria-hidden="true" />
                  <span>Escribir comentario</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleCommentsDisabled}
                  className="text-xs font-semibold text-[#00BCD4] hover:text-white px-2 py-1"
                >
                  {commentsDisabled ? 'Desactivados' : 'Abiertos'}
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleAboutMe}
                className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  <Megaphone className="w-5 h-5 text-white" aria-hidden="true" />
                  <span>Acerca de mí</span>
                </span>
                <span className="text-xs text-white/60">{showAboutMe ? 'Visible' : 'Oculto'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSubPanel('title')}
                className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  <Pencil className="w-5 h-5 text-white" aria-hidden="true" />
                  <span>Título del LIVE</span>
                </span>
                <ChevronRight className="w-4 h-4 text-white/40" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setSubPanel('campaign')}
                className="w-full min-h-[48px] px-4 flex items-center justify-between text-sm font-semibold text-white hover:bg-white/5"
              >
                <span className="inline-flex items-center gap-3">
                  <Award className="w-5 h-5 text-white" aria-hidden="true" />
                  <span>Campañas</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
                  <span>{campaignTitle ? campaignTitle : 'Nuevo'}</span>
                  <ChevronRight className="w-4 h-4 text-white/40" aria-hidden="true" />
                </span>
              </button>

              <div className="w-full min-h-[50px] px-4 flex items-center justify-between text-sm font-semibold text-white">
                <span className="inline-flex items-center gap-3">
                  <Sliders className="w-5 h-5 text-white" aria-hidden="true" />
                  <span>Eliminar ruido de fondo</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={noiseReduction}
                  aria-label="Eliminar ruido de fondo"
                  onClick={onToggleNoiseReduction}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                    noiseReduction ? 'bg-[#00BCD4] justify-end' : 'bg-white/20 justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow" />
                </button>
              </div>
            </div>

            {/* Footer Help */}
            <div className="pt-1 pb-1 text-center text-xs text-white/55">
              <span>¿Necesitas ayuda? </span>
              <button
                type="button"
                onClick={() => setSubPanel('report')}
                className="font-bold text-white hover:underline"
              >
                Informar un problema
              </button>
            </div>
          </>
        )}

        {subPanel === 'title' && (
          <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Editar título del LIVE</h4>
              <button
                type="button"
                onClick={() => setSubPanel('main')}
                className="text-xs font-semibold text-[#00BCD4]"
              >
                Volver
              </button>
            </div>
            <input
              type="text"
              maxLength={60}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value.slice(0, 60))}
              placeholder="Añade un título a tu LIVE (máx. 60 caracteres)..."
              className="w-full min-h-[44px] rounded-xl bg-black/50 border border-white/15 px-3 text-sm text-white focus:outline-none focus:border-[#E91E63]"
            />
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onUpdateTitle(titleDraft.trim().slice(0, 60));
                  setSubPanel('main');
                } finally {
                  setSaving(false);
                }
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#E91E63] text-white text-sm font-bold disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        )}

        {subPanel === 'campaign' && (
          <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Campaña del LIVE</h4>
              <button
                type="button"
                onClick={() => setSubPanel('main')}
                className="text-xs font-semibold text-[#00BCD4]"
              >
                Volver
              </button>
            </div>
            <input
              type="text"
              maxLength={80}
              value={campaignDraft}
              onChange={(e) => setCampaignDraft(e.target.value)}
              placeholder="Título de la campaña..."
              className="w-full min-h-[44px] rounded-xl bg-black/50 border border-white/15 px-3 text-sm text-white focus:outline-none focus:border-[#00BCD4]"
            />
            <div className="flex items-center justify-between bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs">
              <span className="font-semibold text-white/80">Meta de apoyo:</span>
              <input
                type="number"
                min={1}
                max={10000}
                value={campaignTargetDraft}
                onChange={(e) => setCampaignTargetDraft(Number(e.target.value) || 1)}
                className="w-20 rounded-lg bg-white/10 px-2 py-1 text-right font-bold text-white"
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onSaveCampaign(campaignDraft.trim(), campaignTargetDraft);
                  setSubPanel('main');
                } finally {
                  setSaving(false);
                }
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#E91E63] text-white text-sm font-bold disabled:opacity-50"
            >
              {saving ? 'Activando...' : 'Activar campaña'}
            </button>
          </div>
        )}

        {subPanel === 'settings' && (
          <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Ajustes avanzados</h4>
              <button
                type="button"
                onClick={() => setSubPanel('main')}
                className="text-xs font-semibold text-[#00BCD4]"
              >
                Volver
              </button>
            </div>
            <div className="flex items-center justify-between text-xs font-semibold text-white/90">
              <span>Calidad de video</span>
              <div className="flex items-center gap-1.5">
                {(['720', '1080'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onChangeResolution(r)}
                    className={`px-3 py-1.5 rounded-lg font-mono font-bold ${
                      resolution === r
                        ? 'bg-[#00BCD4] text-[#032126]'
                        : 'bg-white/10 text-white/75'
                    }`}
                  >
                    {r}p
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center justify-between text-xs font-semibold text-white/90 cursor-pointer">
              <span>Favoritos del público</span>
              <input
                type="checkbox"
                checked={audienceFavoritesEnabled}
                onChange={onToggleAudienceFavorites}
                className="accent-[#00BCD4] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs font-semibold text-white/90 cursor-pointer">
              <span>Alerta VIP Donador</span>
              <input
                type="checkbox"
                checked={vipDonorAlertEnabled}
                onChange={onToggleVipDonorAlert}
                className="accent-[#E91E63] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-xs font-semibold text-white/90 cursor-pointer">
              <span>Momentos destacados de fans</span>
              <input
                type="checkbox"
                checked={allowHighlights}
                onChange={onToggleAllowHighlights}
                className="accent-[#00BCD4] w-4 h-4"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestEndLive();
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#E91E63] text-white text-xs font-bold mt-1"
            >
              Finalizar transmisión LIVE
            </button>
          </div>
        )}

        {subPanel === 'report' && (
          <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white inline-flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-[#E91E63]" aria-hidden="true" />
                <span>Informar un problema</span>
              </h4>
              <button
                type="button"
                onClick={() => setSubPanel('main')}
                className="text-xs font-semibold text-[#00BCD4]"
              >
                Volver
              </button>
            </div>
            <textarea
              rows={3}
              maxLength={400}
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              placeholder="Describe brevemente el problema durante tu LIVE..."
              className="w-full rounded-xl bg-black/50 border border-white/15 p-3 text-xs text-white focus:outline-none focus:border-[#00BCD4]"
            />
            <button
              type="button"
              disabled={saving || !reportText.trim()}
              onClick={async () => {
                setSaving(true);
                try {
                  await api.reportLiveProblem(streamId, reportText.trim());
                  onNotifyToast?.('Reporte enviado al equipo de ViroKlipz.');
                  setReportText('');
                  onClose();
                } catch {
                  onNotifyToast?.('No se pudo enviar el reporte.');
                } finally {
                  setSaving(false);
                }
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#E91E63] text-white text-xs font-bold disabled:opacity-50"
            >
              {saving ? 'Enviando...' : 'Enviar reporte'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
