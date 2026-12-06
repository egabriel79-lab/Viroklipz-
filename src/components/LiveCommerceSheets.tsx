import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Coins,
  Copy,
  Crown,
  Gift,
  HelpCircle,
  Lock,
  Minus,
  Plus,
  Settings,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { CryptoMethodId, LiveGuestRequest, LiveStreamItem, UserPublic } from '../types';

export interface CryptoNetworkOption {
  id: CryptoMethodId;
  label: string;
  shortLabel: string;
  symbol: string;
  network: string;
  usdRate: number;
  placeholder: string;
}

export const CRYPTO_NETWORKS: CryptoNetworkOption[] = [
  {
    id: 'usdt_trc20',
    label: 'USDT (TRC-20)',
    shortLabel: 'USDT TRC-20',
    symbol: 'USDT',
    network: 'TRON TRC-20',
    usdRate: 1,
    placeholder: 'Dirección TRON TRC-20 (T...)',
  },
  {
    id: 'usdt_bep20',
    label: 'USDT (BEP-20)',
    shortLabel: 'USDT BEP-20',
    symbol: 'USDT',
    network: 'BNB Smart Chain',
    usdRate: 1,
    placeholder: 'Dirección BSC / BEP-20 (0x...)',
  },
];

export const RECHARGE_PACKS = [
  {
    id: 'pack_welcome',
    coins: 5,
    priceUsd: 0.08,
    title: 'Paquete de Monedas ViroKlipz (5)',
    badge: 'Lo más vendido',
  },
  {
    id: 'pack_100',
    coins: 100,
    priceUsd: 1.0,
    title: 'Paquete Inicial (100 monedas)',
    badge: 'Básico',
  },
  {
    id: 'pack_500',
    coins: 500,
    priceUsd: 5.0,
    title: 'Paquete Popular (500 monedas)',
    badge: 'Popular',
  },
  {
    id: 'pack_1200',
    coins: 1200,
    priceUsd: 10.0,
    title: 'Paquete Impulso (1,200 monedas)',
    badge: '+20% extra',
  },
  {
    id: 'pack_3500',
    coins: 3500,
    priceUsd: 25.0,
    title: 'Paquete VIP (3,500 monedas)',
    badge: 'VIP',
  },
];

export interface GiftCatalogItem {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  points?: number;
  tab: 'regalos' | 'live_fest' | 'interaccion' | 'vip';
  badge?: string;
  isChest?: boolean;
  locked?: boolean;
}

export const FULL_GIFT_CATALOG: GiftCatalogItem[] = [
  { id: 'te_adoro', name: 'Te adoro', emoji: '🥰', cost: 1, points: 10, tab: 'regalos' },
  { id: 'rosa', name: 'Rosa', emoji: '🌹', cost: 1, points: 10, tab: 'regalos' },
  { id: 'eres_increible', name: 'Eres increíble', emoji: '🐱', cost: 1, points: 10, tab: 'regalos' },
  { id: 'live_fest_26', name: 'LIVE FEST 26', emoji: '🪩', cost: 1, points: 10, tab: 'live_fest', badge: 'FEST' },
  { id: 'cafecito', name: 'Cafecito', emoji: '☕', cost: 1, points: 10, tab: 'regalos' },
  {
    id: 'cofre_tesoro',
    name: 'Cofre del tesoro',
    emoji: '🧰',
    cost: 0,
    points: 0,
    tab: 'interaccion',
    badge: 'Interacción',
    isChest: true,
  },
  { id: 'vibras_costa', name: 'Vibras de la costa', emoji: '🌴', cost: 5, points: 50, tab: 'regalos' },
  { id: 'quiereme', name: 'Quiéreme', emoji: '❤️‍🔥', cost: 10, points: 100, tab: 'regalos' },
  { id: 'white_rose', name: 'White Rose', emoji: '🤍', cost: 15, points: 150, tab: 'regalos' },
  { id: 'guino_guino', name: 'Guiño guiño', emoji: '💖', cost: 10, points: 100, tab: 'regalos' },
  {
    id: 'happy_weekend',
    name: 'Happy Weekend',
    emoji: '🛹',
    cost: 25,
    points: 250,
    tab: 'live_fest',
    badge: 'FEST',
  },
  { id: 'cohete_estelar', name: 'Cohete Estelar', emoji: '🚀', cost: 120, points: 1200, tab: 'vip', badge: 'PK +1.2K' },
  { id: 'corona_vip', name: 'Corona VIP', emoji: '👑', cost: 150, points: 1500, tab: 'vip', badge: 'VIP' },
  { id: 'galaxia_vk', name: 'Galaxia ViroKlipz', emoji: '🌌', cost: 200, points: 2000, tab: 'vip', badge: 'MEGA' },
];

export function formatCryptoAmount(usdAmount: number, opt: CryptoNetworkOption): string {
  if (opt.symbol === 'USDT') {
    return `${usdAmount.toFixed(2).replace('.', ',')} USDT`;
  }
  const converted = usdAmount * opt.usdRate;
  const decimals = converted < 0.001 ? 6 : converted < 0.1 ? 5 : 3;
  return `${converted.toFixed(decimals)} ${opt.symbol}`;
}

/* ------------------------------------------------------------------
 * SHEET A: "Solicitar unirte como invitado/a" (Screenshot 2)
 * ------------------------------------------------------------------ */
interface LiveGuestRequestSheetProps {
  stream: LiveStreamItem;
  currentUser: UserPublic | null;
  isBroadcaster: boolean;
  guestRequests: LiveGuestRequest[];
  hasRequested: boolean;
  isAcceptedGuest: boolean;
  onClose: () => void;
  onRequestGuest: () => void;
  onCancelGuest: () => void;
  onAcceptGuest?: (userId: string) => void;
  onDeclineGuest?: (userId: string) => void;
  onCheckAvailableSpot?: () => void;
  onNotifyToast?: (msg: string) => void;
}

export const LiveGuestRequestSheet: React.FC<LiveGuestRequestSheetProps> = ({
  stream,
  currentUser,
  isBroadcaster,
  guestRequests,
  hasRequested,
  isAcceptedGuest,
  onClose,
  onRequestGuest,
  onCancelGuest,
  onAcceptGuest,
  onDeclineGuest,
  onCheckAvailableSpot,
  onNotifyToast,
}) => {
  const [camPref, setCamPref] = useState(true);
  const [showPrefTip, setShowPrefTip] = useState(false);

  const count = guestRequests.length;
  const countLabel =
    count === 1
      ? '1 espectador ha enviado una solicitud'
      : `${count} espectadores han enviado una solicitud`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white text-[#111322] px-5 pt-4 pb-7 flex flex-col gap-4 shadow-2xl max-h-[82vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Row: Invite & Settings icons on the right (matching Screenshot 2) */}
        <div className="flex items-center justify-between">
          <div className="w-8" />
          <div className="w-10 h-1 rounded-full bg-black/15" />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onNotifyToast?.('Comparte el LIVE para invitar a otro amigo como invitado.');
              }}
              aria-label="Invitar amigo"
              className="w-9 h-9 rounded-full bg-[#F2F3F7] text-[#111322] flex items-center justify-center hover:bg-[#E5E7F0]"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setShowPrefTip((v) => !v)}
              aria-label="Preferencias de invitado"
              className="w-9 h-9 rounded-full bg-[#F2F3F7] text-[#111322] flex items-center justify-center hover:bg-[#E5E7F0]"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {showPrefTip && (
          <div className="rounded-2xl bg-[#F2F3F7] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#111322]">
              Entrar con cámara activada al subir
            </span>
            <button
              type="button"
              onClick={() => setCamPref((v) => !v)}
              className={`px-3 py-1 rounded-full font-bold transition-colors ${
                camPref ? 'bg-[#00C49A] text-white' : 'bg-black/15 text-[#4E5266]'
              }`}
            >
              {camPref ? 'Activada' : 'Solo audio'}
            </button>
          </div>
        )}

        {/* Overlapping Circular Avatars (Host + Viewer) */}
        <div className="flex items-center justify-center pt-1">
          <div className="w-20 h-20 rounded-full bg-[#15182C] overflow-hidden ring-4 ring-white shadow-md z-10 flex items-center justify-center">
            {stream.creator.avatarUrl ? (
              <img
                src={stream.creator.avatarUrl}
                alt={stream.creator.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-8 h-8 text-[#A8AAC0]" aria-hidden="true" />
            )}
          </div>
          <div className="w-20 h-20 rounded-full bg-[#1A1E34] overflow-hidden ring-4 ring-white shadow-md -ml-3 flex items-center justify-center">
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.displayName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-8 h-8 text-[#A8AAC0]" aria-hidden="true" />
            )}
          </div>
        </div>

        <div className="text-center flex flex-col gap-1.5 px-2">
          <h3 className="font-[Instrument_Sans] text-xl font-extrabold text-[#111322]">
            {isBroadcaster ? 'Invitados en este LIVE' : 'Solicitar unirte como invitado/a'}
          </h3>
          <p className="text-sm font-medium text-[#3C3F52] tabular-nums">{countLabel}</p>
          <p className="text-xs text-[#707489] leading-relaxed pt-1">
            ViroKlipz recompensa tanto a ti como al creador por su popularidad durante este LIVE.
          </p>
        </div>

        {isBroadcaster ? (
          <div className="flex flex-col gap-2.5">
            {stream.battleOpponentHandle && (
              <div className="p-3 rounded-2xl bg-[#E8FFF9] border border-[#00C49A]/40 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#054E3E] truncate">
                  En pantalla conjunta: @{stream.battleOpponentHandle}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#00C49A] text-white text-[10px] font-bold">
                  Activo
                </span>
              </div>
            )}

            {guestRequests.length === 0 ? (
              <div className="rounded-2xl bg-[#F4F5F9] p-4 text-center text-xs text-[#606478]">
                Ningún espectador ha solicitado subir como invitado todavía.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
                {guestRequests.map((req) => (
                  <div
                    key={req.userId}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#F4F5F9]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#15182C] overflow-hidden flex items-center justify-center shrink-0">
                        {req.avatarUrl ? (
                          <img
                            src={req.avatarUrl}
                            alt={req.displayName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-4 h-4 text-white" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#111322] truncate">
                          {req.displayName || `@${req.handle}`}
                        </p>
                        <p className="text-[11px] text-[#707489] truncate">@{req.handle}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onDeclineGuest?.(req.userId)}
                        className="px-3 py-1.5 rounded-full bg-white border border-black/10 text-xs font-bold text-[#4E5266] hover:bg-black/5"
                      >
                        Rechazar
                      </button>
                      <button
                        type="button"
                        onClick={() => onAcceptGuest?.(req.userId)}
                        className="px-3.5 py-1.5 rounded-full bg-[#FE2C55] text-white text-xs font-bold hover:bg-[#E02249]"
                      >
                        Aceptar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            {isAcceptedGuest ? (
              <div className="w-full h-12 rounded-full bg-[#00C49A] text-white text-sm font-bold flex items-center justify-center gap-2">
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>¡Has sido aceptado como invitado/a!</span>
              </div>
            ) : hasRequested ? (
              <button
                type="button"
                onClick={onCancelGuest}
                className="w-full h-12 rounded-full bg-[#24273A] text-white text-sm font-bold hover:bg-[#33374F] transition-colors"
              >
                Cancelar solicitud
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequestGuest}
                className="w-full h-12 rounded-full bg-[#FE2C55] text-white text-sm font-bold hover:bg-[#E02249] active:scale-[0.99] transition-all shadow-md"
              >
                Solicitar
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (onCheckAvailableSpot) {
                  onCheckAvailableSpot();
                } else {
                  onNotifyToast?.(
                    stream.battleOpponentHandle
                      ? `Actualmente @${stream.battleOpponentHandle} ocupa el lugar de invitado.`
                      : 'Hay 1 lugar disponible en este LIVE. Pulsa "Solicitar" para enviar tu petición.'
                  );
                }
              }}
              className="w-full h-12 px-4 rounded-2xl bg-[#F3F4F8] hover:bg-[#EAECEF] flex items-center justify-between gap-3 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#00F0B5] to-[#6366F1] text-white flex items-center justify-center shrink-0">
                  <HelpCircle className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-xs sm:text-sm font-bold text-[#111322] truncate">
                  Buscar un lugar disponible para invitar...
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#707489] shrink-0" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------
 * SHEET B: "Oferta para la primera recarga" + Crypto Checkout (Screenshot 3)
 * ------------------------------------------------------------------ */
interface LiveCryptoRechargeSheetProps {
  currentUser: UserPublic | null;
  initialPackageId?: string;
  onClose: () => void;
  onUserUpdated?: (user: UserPublic) => void;
  onRequireAuth?: () => void;
  onNotifyToast?: (msg: string) => void;
}

export const LiveCryptoRechargeSheet: React.FC<LiveCryptoRechargeSheetProps> = ({
  currentUser,
  initialPackageId = 'pack_welcome',
  onClose,
  onUserUpdated,
  onRequireAuth,
  onNotifyToast,
}) => {
  const [selectedPackId, setSelectedPackId] = useState<string>(initialPackageId);
  const [quantity, setQuantity] = useState<number>(1);
  const [cryptoId, setCryptoId] = useState<CryptoMethodId>('usdt_trc20');
  const [depositAddress, setDepositAddress] = useState<string>('');
  const [loadingAddress, setLoadingAddress] = useState<boolean>(false);
  const [senderWallet, setSenderWallet] = useState<string>('');
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showNetworkPicker, setShowNetworkPicker] = useState(false);

  const selectedPack =
    RECHARGE_PACKS.find((p) => p.id === selectedPackId) || RECHARGE_PACKS[0];
  const selectedCrypto =
    CRYPTO_NETWORKS.find((c) => c.id === cryptoId) || CRYPTO_NETWORKS[0];

  useEffect(() => {
    if (!currentUser) {
      setDepositAddress('');
      return;
    }
    let active = true;
    setLoadingAddress(true);
    api
      .getDepositAddress(cryptoId)
      .then((res) => {
        if (active) setDepositAddress(res.address);
      })
      .catch(() => {
        if (active) setDepositAddress('');
      })
      .finally(() => {
        if (active) setLoadingAddress(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser, cryptoId]);

  const totalCoins = selectedPack.coins * quantity;
  const totalUsd = Math.round(selectedPack.priceUsd * quantity * 100) / 100;
  const cryptoTotalText = useMemo(
    () => formatCryptoAmount(totalUsd, selectedCrypto),
    [totalUsd, selectedCrypto]
  );

  const handleCopyDeposit = async () => {
    if (!depositAddress) return;
    await navigator.clipboard?.writeText(depositAddress).catch(() => {});
    setCopiedAddr(true);
    window.setTimeout(() => setCopiedAddr(false), 1800);
    onNotifyToast?.(`Dirección ${selectedCrypto.shortLabel} copiada.`);
  };

  const handleBuyCrypto = async () => {
    if (!currentUser) {
      onRequireAuth?.();
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await api.purchaseCoins({
        packageId: selectedPack.id,
        quantity,
        cryptoAsset: selectedCrypto.label,
        walletAddress: senderWallet.trim() || depositAddress,
      });
      onUserUpdated?.(res.user);
      onNotifyToast?.(
        `+${totalCoins.toLocaleString('es-ES')} monedas acreditadas vía ${selectedCrypto.shortLabel} (${cryptoTotalText}).`
      );
      onClose();
    } catch (err) {
      onNotifyToast?.(
        err instanceof Error ? err.message : 'No se pudo procesar la recarga cripto.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl overflow-hidden bg-[#12131A] text-white shadow-2xl border-t border-white/10 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Crimson Promo Banner matching Screenshot 3 */}
        <div className="relative bg-gradient-to-r from-[#5B1726] via-[#6E1F31] to-[#49121E] px-5 pt-5 pb-4 overflow-hidden">
          <div
            className="absolute right-3 top-2 w-24 h-24 rounded-full border-4 border-white/10 flex items-center justify-center opacity-35 pointer-events-none"
            aria-hidden="true"
          >
            <Coins className="w-12 h-12 text-white" />
          </div>
          <div className="relative flex items-start justify-between gap-2">
            <div>
              <h3 className="font-[Instrument_Sans] text-2xl font-extrabold leading-tight text-white">
                Oferta para la primera recarga
              </h3>
              <p className="text-xs text-white/85 mt-1">
                Impulso en VIROKLIPZ LIVE por tiempo limitado
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar recarga"
              className="w-8 h-8 rounded-full bg-black/30 text-white flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Crypto Checkout Header Bar (Replaces Google Play) */}
        <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#161822]">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
            <span className="text-sm font-bold text-white">ViroKlipz Crypto Pay</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[#00F0B5]/15 border border-[#00F0B5]/40 text-[10px] font-bold text-[#00F0B5]">
            Criptomoneda
          </span>
        </div>

        <div className="p-5 flex flex-col gap-4">
          {/* Quick Package Selector Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {RECHARGE_PACKS.map((pack) => {
              const active = pack.id === selectedPack.id;
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => setSelectedPackId(pack.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors shrink-0 ${
                    active
                      ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                      : 'bg-white/5 border-white/10 text-white/80 hover:bg-white/10'
                  }`}
                >
                  🪙 {pack.coins} · ${pack.priceUsd.toFixed(2)}
                </button>
              );
            })}
          </div>

          {/* Main Product Row matching Screenshot 3 */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#00F0B5] via-[#0F1224] to-[#FF2E93] border border-white/15 flex items-center justify-center shrink-0">
                <Coins className="w-6 h-6 text-white" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white leading-snug truncate">
                  {selectedPack.title}
                </p>
                <p className="text-xs text-[#A8AAC0]">ViroKlipz · {totalCoins.toLocaleString('es-ES')} monedas</p>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-md bg-[#0C5A75] text-[11px] font-bold text-[#E0F7FF]">
                  {selectedPack.badge}
                </span>
              </div>
            </div>

            <div className="text-right shrink-0">
              <p className="text-base font-extrabold text-white tabular-nums">{cryptoTotalText}</p>
              <p className="text-[11px] text-[#A8AAC0] tabular-nums">
                ≈ USD {totalUsd.toFixed(2).replace('.', ',')} · Sin tarjeta
              </p>
            </div>
          </div>

          <div className="border-t border-white/10" />

          {/* Cantidad Stepper Row matching Screenshot 3 */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-white">Cantidad</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label="Disminuir cantidad"
                className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center disabled:opacity-35 hover:bg-white/20"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="text-sm font-bold text-white tabular-nums w-5 text-center">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                aria-label="Aumentar cantidad"
                className="w-8 h-8 rounded-full bg-[#A8C7FA] text-[#062E6F] flex items-center justify-center hover:opacity-90"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="border-t border-white/10" />

          {/* Crypto Method Selector Row (Replaces Visa-0746) */}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setShowNetworkPicker((v) => !v)}
              className="flex items-center justify-between gap-3 py-1 text-left"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="px-2.5 py-1 rounded-md bg-[#00F0B5]/20 border border-[#00F0B5]/50 text-[11px] font-extrabold text-[#00F0B5] shrink-0">
                  {selectedCrypto.symbol}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{selectedCrypto.label}</p>
                  <p className="text-[11px] text-[#A8AAC0] truncate">
                    Red {selectedCrypto.network}
                  </p>
                </div>
              </div>
              <span className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center shrink-0">
                <ChevronRight
                  className={`w-4 h-4 transition-transform ${showNetworkPicker ? 'rotate-90' : ''}`}
                  aria-hidden="true"
                />
              </span>
            </button>

            {showNetworkPicker && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {CRYPTO_NETWORKS.map((net) => {
                  const active = net.id === cryptoId;
                  return (
                    <button
                      key={net.id}
                      type="button"
                      onClick={() => {
                        setCryptoId(net.id);
                        setShowNetworkPicker(false);
                      }}
                      className={`px-3 py-2 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-[#00F0B5]/15 border-[#00F0B5] text-white'
                          : 'bg-white/5 border-white/10 text-[#A8AAC0] hover:text-white'
                      }`}
                    >
                      <p className="text-xs font-bold">{net.shortLabel}</p>
                      <p className="text-[10px] opacity-80 truncate">{net.network}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Deposit Wallet Info + Optional Sender Address */}
            <div className="rounded-2xl bg-[#1A1C26] border border-white/10 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#A8AAC0]">
                  Billetera cripto única ({selectedCrypto.shortLabel})
                </span>
                <button
                  type="button"
                  disabled={!depositAddress}
                  onClick={handleCopyDeposit}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00F0B5] hover:underline disabled:opacity-40"
                >
                  {copiedAddr ? (
                    <>
                      <Check className="w-3 h-3" aria-hidden="true" />
                      <span>Copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
              <p className="font-mono text-[11px] text-white/90 break-all">
                {loadingAddress
                  ? 'Generando dirección segura...'
                  : depositAddress || 'Inicia sesión para obtener tu dirección de depósito.'}
              </p>
              <div className="flex items-start gap-1.5 rounded-xl bg-amber-500/10 border border-amber-400/30 px-2.5 py-2 text-[11px] text-amber-200 leading-snug">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Envía solo {selectedCrypto.label} a esta dirección. Enviar otra moneda o red resultará en la pérdida permanente de los fondos.
                </span>
              </div>
              <input
                type="text"
                value={senderWallet}
                onChange={(e) => setSenderWallet(e.target.value)}
                placeholder="Tu dirección o hash de envío cripto (opcional)"
                aria-label="Tu dirección de billetera cripto"
                className="w-full h-9 rounded-xl bg-[#0D0F18] border border-white/10 px-3 text-xs text-white placeholder:text-[#7F849E] focus:outline-none focus:border-[#00F0B5]"
              />
            </div>
          </div>

          <p className="text-xs text-[#A8AAC0] leading-relaxed">
            Presiona &quot;Comprar&quot; para completar la recarga con {selectedCrypto.label}.
          </p>

          <button
            type="button"
            disabled={submitting}
            onClick={handleBuyCrypto}
            className="w-full h-12 rounded-full bg-[#A8C7FA] text-[#062E6F] text-sm font-extrabold hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-55"
          >
            {submitting
              ? 'Confirmando en red cripto...'
              : `Comprar · ${cryptoTotalText}`}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------
 * SHEET C: Full Gift Catalog Bottom Sheet (Screenshot 4)
 * ------------------------------------------------------------------ */
interface LiveGiftGridSheetProps {
  stream: LiveStreamItem;
  currentUser: UserPublic | null;
  hasActiveChest?: boolean;
  defaultTargetCreatorId?: string;
  onClose: () => void;
  onSendGift: (gift: {
    name: string;
    emoji: string;
    cost: number;
    points?: number;
    targetCreatorId?: string;
  }) => void;
  onOpenRecharge: (packageId?: string) => void;
  onChestAction?: () => void;
}

export const LiveGiftGridSheet: React.FC<LiveGiftGridSheetProps> = ({
  stream,
  currentUser,
  hasActiveChest = false,
  defaultTargetCreatorId,
  onClose,
  onSendGift,
  onOpenRecharge,
  onChestAction,
}) => {
  const [activeTab, setActiveTab] = useState<'regalos' | 'live_fest' | 'interaccion' | 'vip'>(
    'regalos'
  );
  const isBattle = Boolean(stream.battleOpponentId && stream.battleOpponentHandle);
  const [targetCreatorId, setTargetCreatorId] = useState<string>(() => {
    if (defaultTargetCreatorId) return defaultTargetCreatorId;
    if (currentUser?.id === stream.creatorId && stream.battleOpponentId) {
      return stream.battleOpponentId;
    }
    return stream.creatorId;
  });

  const coinsBalance = currentUser?.coinsBalance ?? 0;

  const visibleGifts = useMemo(() => {
    if (activeTab === 'regalos') return FULL_GIFT_CATALOG;
    return FULL_GIFT_CATALOG.filter((g) => g.tab === activeTab);
  }, [activeTab]);

  const handleGiftTap = (gift: GiftCatalogItem) => {
    if (gift.isChest) {
      if (onChestAction) {
        onChestAction();
      }
      onClose();
      return;
    }
    const chosenTarget = isBattle ? targetCreatorId : stream.creatorId;
    if (currentUser && currentUser.id !== chosenTarget && coinsBalance < gift.cost) {
      onOpenRecharge('pack_welcome');
      return;
    }
    const giftPoints = gift.points ?? gift.cost * 10;
    onSendGift({
      name: gift.name,
      emoji: gift.emoji,
      cost: gift.cost,
      points: giftPoints,
      targetCreatorId: chosenTarget,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-[#12131A]/95 backdrop-blur-xl border-t border-white/10 text-white flex flex-col max-h-[82vh] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Banner matching Screenshot 4 */}
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Gift className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            <p className="text-xs sm:text-sm font-semibold text-white truncate">
              {isBattle
                ? 'Envía regalos para sumar puntos en la Batalla PK'
                : 'Desbloquea Regalos y recompensas de Monedas'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-mono font-bold text-[#FFB84D] tabular-nums">
              🪙 {coinsBalance.toLocaleString('es-ES')}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar regalos"
              className="w-7 h-7 rounded-full bg-white/10 text-white flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* PK Battle Target Creator Switcher */}
        {isBattle && stream.battleOpponentId && (
          <div className="px-4 py-2.5 border-b border-white/10 bg-white/[0.03] flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[#A8AAC0] shrink-0">
              Apoyar a:
            </span>
            <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
              <button
                type="button"
                onClick={() => setTargetCreatorId(stream.creatorId)}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold truncate max-w-[46%] border transition-all ${
                  targetCreatorId === stream.creatorId
                    ? 'bg-[#FF2E93] text-white border-[#FF2E93] shadow-[0_0_12px_rgba(255,46,147,0.5)]'
                    : 'bg-white/5 text-white/75 border-white/15 hover:bg-white/10'
                }`}
              >
                @{stream.creator.handle}
              </button>
              <button
                type="button"
                onClick={() => setTargetCreatorId(stream.battleOpponentId!)}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold truncate max-w-[46%] border transition-all ${
                  targetCreatorId === stream.battleOpponentId
                    ? 'bg-[#00F0B5] text-[#05291E] border-[#00F0B5] shadow-[0_0_12px_rgba(0,240,181,0.5)]'
                    : 'bg-white/5 text-white/75 border-white/15 hover:bg-white/10'
                }`}
              >
                @{stream.battleOpponentHandle}
              </button>
            </div>
          </div>
        )}

        {/* 4-Column Gift Grid matching Screenshot 4 */}
        <div className="p-3.5 grid grid-cols-4 gap-2.5 overflow-y-auto">
          {activeTab === 'regalos' && (
            <button
              type="button"
              onClick={() => onOpenRecharge('pack_welcome')}
              className="rounded-2xl bg-[#222430] border border-white/10 overflow-hidden flex flex-col justify-between text-center hover:border-[#FE2C55] transition-colors"
            >
              <div className="pt-2.5 px-1 flex flex-col items-center gap-1">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#FF5EA8] to-[#FE2C55] flex items-center justify-center text-2xl shadow-md">
                  🎁
                </div>
                <span className="text-[10px] font-semibold text-white/90 leading-tight line-clamp-2">
                  Paquete de
                </span>
              </div>
              <div className="w-full py-1.5 bg-[#FE2C55] text-white text-[11px] font-extrabold mt-1">
                Desbloquear
              </div>
            </button>
          )}

          {visibleGifts.map((gift) => {
            const pts = gift.points ?? gift.cost * 10;
            const isMegaGift = pts >= 1000;
            return (
              <button
                key={gift.id}
                type="button"
                onClick={() => handleGiftTap(gift)}
                className={`relative rounded-2xl p-2 bg-white/[0.03] hover:bg-white/10 border flex flex-col items-center justify-between gap-1 text-center transition-all active:scale-95 ${
                  isMegaGift
                    ? 'border-[#FFB84D]/35 hover:border-[#FF2E93]'
                    : 'border-transparent hover:border-white/15'
                }`}
              >
                {gift.badge && gift.badge !== 'Interacción' && (
                  <span
                    className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[8px] font-bold ${
                      isMegaGift
                        ? 'bg-[#FF2E93]/25 text-[#FFD085]'
                        : 'bg-white/10 text-[#00F0B5]'
                    }`}
                  >
                    {gift.badge}
                  </span>
                )}

                <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-3xl leading-none">
                  {gift.emoji}
                </div>

                <div className="w-full flex flex-col items-center gap-0.5">
                  <span className="text-[11px] font-medium text-white truncate max-w-full">
                    {gift.name === 'Cafecito' ? (
                      <span className="inline-flex items-center gap-0.5">
                        <Lock className="w-2.5 h-2.5 text-white/60" aria-hidden="true" />
                        <span>Cafecito</span>
                      </span>
                    ) : (
                      gift.name
                    )}
                  </span>

                  {gift.isChest ? (
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-[#E2E4FC]">
                      {hasActiveChest ? 'Abrir cofre' : 'Interacción'}
                    </span>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#FFD085] tabular-nums">
                        <span className="w-3.5 h-3.5 rounded-full bg-[#FFB84D] text-[#452300] text-[9px] font-black inline-flex items-center justify-center">
                          V
                        </span>
                        <span>{gift.cost}</span>
                      </span>
                      {isBattle && (
                        <span className="text-[9px] font-bold text-[#00F0B5] tabular-nums">
                          +{pts.toLocaleString('es-ES')} pts
                        </span>
                      )}
                    </>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Tabs & Recargar Button matching Screenshot 4 */}
        <div className="px-3.5 py-2.5 border-t border-white/10 flex items-center justify-between gap-2 bg-[#0E0F15]">
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab('regalos')}
              className={`text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'regalos' ? 'text-white' : 'text-[#8C90A6]'
              }`}
            >
              Regalos
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('live_fest')}
              className={`text-xs font-extrabold italic tracking-tight whitespace-nowrap transition-colors ${
                activeTab === 'live_fest' ? 'text-[#00F0B5]' : 'text-[#8C90A6]'
              }`}
            >
              LIVE FEST
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('interaccion')}
              className={`text-xs font-bold whitespace-nowrap transition-colors ${
                activeTab === 'interaccion' ? 'text-white' : 'text-[#8C90A6]'
              }`}
            >
              Interacción
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab((prev) => (prev === 'vip' ? 'regalos' : 'vip'))}
              aria-label="Regalos VIP"
              className={`w-9 h-8 rounded-full border flex items-center justify-center transition-colors ${
                activeTab === 'vip'
                  ? 'bg-[#FFB84D]/25 border-[#FFB84D] text-[#FFB84D]'
                  : 'bg-white/5 border-white/15 text-white/80'
              }`}
            >
              <Crown className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onOpenRecharge('pack_welcome')}
              className="h-8 px-3 rounded-full bg-white/10 border border-[#FFB84D]/60 text-xs font-bold text-white inline-flex items-center gap-1.5 hover:bg-white/15"
            >
              <span className="w-4 h-4 rounded-full bg-[#FFB84D] text-[#452300] text-[9px] font-black inline-flex items-center justify-center">
                V
              </span>
              <span>Recargar</span>
              <ChevronRight className="w-3.5 h-3.5 text-[#FFB84D]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
