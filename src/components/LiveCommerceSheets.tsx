import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  VIRO_GIFT_CATALOG,
  type GiftCategoryId,
  type ViroGiftCatalogItem,
} from '../lib/giftCatalog';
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
  imageUrl?: string;
  cost: number;
  points?: number;
  category: GiftCategoryId;
  badge?: string;
  isChest?: boolean;
}

export const FULL_GIFT_CATALOG: GiftCatalogItem[] = VIRO_GIFT_CATALOG.map((g: ViroGiftCatalogItem) => ({
  id: g.id,
  name: g.name,
  emoji: g.emoji,
  imageUrl: g.imageUrl,
  cost: g.cost,
  points: g.points,
  category: g.category,
  badge: g.badge,
}));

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
 * SHEET C: Premium #121212 Gift Catalog Sheet (38 3D Gifts)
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
    imageUrl?: string;
    cost: number;
    points?: number;
    targetCreatorId?: string;
  }) => void;
  onOpenRecharge: (packageId?: string) => void;
  onChestAction?: () => void;
  onRequireAuth?: () => void;
  onNotifyToast?: (msg: string) => void;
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
  onRequireAuth,
  onNotifyToast,
}) => {
  const [activeCategory, setActiveCategory] = useState<'all' | GiftCategoryId>('all');
  const [selectedGiftId, setSelectedGiftId] = useState<string | null>(null);
  const [glowingGiftId, setGlowingGiftId] = useState<string | null>(null);
  const [confirmGift, setConfirmGift] = useState<GiftCatalogItem | null>(null);
  const [insufficientSnack, setInsufficientSnack] = useState<string | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const snackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
      if (snackTimerRef.current) window.clearTimeout(snackTimerRef.current);
    };
  }, []);

  const isBattle = Boolean(stream.battleOpponentId && stream.battleOpponentHandle);
  const [targetCreatorId, setTargetCreatorId] = useState<string>(() => {
    if (defaultTargetCreatorId) return defaultTargetCreatorId;
    if (currentUser?.id === stream.creatorId && stream.battleOpponentId) {
      return stream.battleOpponentId;
    }
    return stream.creatorId;
  });

  const coinsBalance = currentUser?.coinsBalance ?? 0;
  const chosenTarget = isBattle ? targetCreatorId : stream.creatorId;
  const recipientName =
    isBattle && chosenTarget === stream.battleOpponentId
      ? stream.battleOpponentDisplayName || `@${stream.battleOpponentHandle}`
      : stream.creator.displayName || `@${stream.creator.handle}`;

  const visibleGifts = useMemo(() => {
    if (activeCategory === 'all') return FULL_GIFT_CATALOG;
    return FULL_GIFT_CATALOG.filter((g) => g.category === activeCategory);
  }, [activeCategory]);

  const showRedSnackBar = (msg: string) => {
    setInsufficientSnack(msg);
    onNotifyToast?.(msg);
    if (snackTimerRef.current) window.clearTimeout(snackTimerRef.current);
    snackTimerRef.current = window.setTimeout(() => {
      setInsufficientSnack(null);
    }, 3200);
  };

  const handleGiftCardTap = (gift: GiftCatalogItem) => {
    if (!currentUser) {
      onRequireAuth?.();
      showRedSnackBar('Inicia sesión para enviar regalos.');
      return;
    }
    if (currentUser.id === chosenTarget) {
      showRedSnackBar('No puedes enviarte regalos a ti mismo.');
      return;
    }

    setSelectedGiftId(gift.id);
    setGlowingGiftId(gift.id);
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => {
      setGlowingGiftId(null);
      if (coinsBalance < gift.cost) {
        showRedSnackBar(
          `Saldo insuficiente · Necesitas ${gift.cost.toLocaleString('es-ES')} monedas`
        );
        return;
      }
      setConfirmGift(gift);
    }, 140);
  };

  const handleConfirmDirectSend = () => {
    if (!confirmGift || !currentUser || currentUser.id === chosenTarget) return;
    if (coinsBalance < confirmGift.cost) {
      setConfirmGift(null);
      showRedSnackBar('Saldo insuficiente');
      return;
    }
    const mult =
      isBattle && stream.battleState?.status === 'ACTIVE' && stream.battleState.multiplier === 3
        ? 3
        : 1;
    const giftPoints = (confirmGift.points ?? confirmGift.cost * 10) * mult;
    const giftToSend = confirmGift;
    setConfirmGift(null);
    onSendGift({
      name: giftToSend.name,
      emoji: giftToSend.emoji,
      imageUrl: giftToSend.imageUrl,
      cost: giftToSend.cost,
      points: giftPoints,
      targetCreatorId: chosenTarget,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-end justify-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Catálogo de Regalos 3D"
        className="w-full max-w-md rounded-t-3xl bg-[#121212]/95 backdrop-blur-2xl border-t border-white/15 text-white flex flex-col max-h-[85vh] shadow-[0_-12px_40px_rgba(0,0,0,0.65)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Glass Header: Coin Icon + "Tus monedas: [Cantidad]" */}
        <div className="px-4 pt-2.5 pb-3 border-b border-white/10 bg-white/[0.03] shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-2.5" />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FBBF24] to-[#D97706] flex items-center justify-center shadow-[0_0_12px_rgba(251,191,36,0.35)] shrink-0">
                <Coins className="w-4 h-4 text-[#2B1700]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-white truncate tabular-nums">
                  Tus monedas: {coinsBalance.toLocaleString('es-ES')}
                </p>
                <p className="text-[10px] text-[#00BCD4] font-semibold truncate">
                  {isBattle
                    ? 'Apoya a tu creador en la Batalla PK'
                    : 'Regalos 3D exclusivos ViroKlipz'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenRecharge('pack_welcome')}
                className="h-8 px-3 rounded-full bg-white/10 border border-[#00BCD4]/50 text-[11px] font-bold text-[#00BCD4] inline-flex items-center gap-1 hover:bg-[#00BCD4]/15 transition-colors"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>Recargar</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar catálogo de regalos"
                className="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 mt-3 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: 'all', label: `Todos (${FULL_GIFT_CATALOG.length})` },
              { id: 'basicos', label: 'Básicos' },
              { id: 'premium', label: 'Premium' },
              { id: 'exclusivos', label: 'Exclusivos ViroKlipz' },
              { id: 'legendarios', label: 'Legendarios' },
            ].map((tab) => {
              const active = activeCategory === tab.id;
              const isExclusiveTab = tab.id === 'exclusivos';
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id as 'all' | GiftCategoryId)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-all border ${
                    active
                      ? isExclusiveTab
                        ? 'bg-gradient-to-r from-[#00BCD4] to-[#E91E63] text-white border-white/40 shadow-[0_0_16px_rgba(0,188,212,0.5),0_0_16px_rgba(233,30,99,0.45)]'
                        : 'bg-[#E91E63] text-white border-[#E91E63] shadow-[0_0_12px_rgba(233,30,99,0.45)]'
                      : isExclusiveTab
                      ? 'bg-[#00BCD4]/10 text-[#67E8F9] border-[#00BCD4]/45 hover:border-[#E91E63]/70 hover:text-white'
                      : 'bg-white/5 text-white/70 border-white/10 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}

            {onChestAction && (
              <button
                type="button"
                onClick={() => {
                  onChestAction();
                  onClose();
                }}
                className="px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap bg-[#00BCD4]/15 text-[#00BCD4] border border-[#00BCD4]/40 hover:bg-[#00BCD4]/25"
              >
                {hasActiveChest ? '🧰 Abrir cofre' : '🧰 Cofre'}
              </button>
            )}
          </div>
        </div>

        {/* PK Battle Target Creator Switcher */}
        {isBattle && stream.battleOpponentId && (
          <div className="px-4 py-2 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-white/70 shrink-0">
              Apoyar a:
            </span>
            <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
              <button
                type="button"
                onClick={() => setTargetCreatorId(stream.creatorId)}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold truncate max-w-[46%] border transition-all ${
                  targetCreatorId === stream.creatorId
                    ? 'bg-[#E91E63] text-white border-[#E91E63] shadow-[0_0_12px_rgba(233,30,99,0.5)]'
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
                    ? 'bg-[#00BCD4] text-[#041F24] border-[#00BCD4] shadow-[0_0_12px_rgba(0,188,212,0.5)]'
                    : 'bg-white/5 text-white/75 border-white/15 hover:bg-white/10'
                }`}
              >
                @{stream.battleOpponentHandle}
              </button>
            </div>
          </div>
        )}

        {/* Scrollable 3D Gift Grid */}
        <div className="flex-1 overflow-y-auto p-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] grid grid-cols-3 sm:grid-cols-4 gap-2.5">
          {visibleGifts.map((gift, idx) => {
            const isSelected = glowingGiftId === gift.id || selectedGiftId === gift.id;
            const isGlowing = glowingGiftId === gift.id;
            const isExclusive = gift.category === 'exclusivos';
            const exclusiveGlowCyan = idx % 2 === 0;
            const insufficient = Boolean(
              currentUser && currentUser.id !== chosenTarget && coinsBalance < gift.cost
            );
            const mult =
              isBattle &&
              stream.battleState?.status === 'ACTIVE' &&
              stream.battleState.multiplier === 3
                ? 3
                : 1;
            const pts = (gift.points ?? gift.cost * 10) * mult;

            return (
              <button
                key={gift.id}
                type="button"
                onClick={() => handleGiftCardTap(gift)}
                className={`relative rounded-2xl p-2 pt-2.5 flex flex-col items-center justify-between gap-1.5 text-center transition-all border ${
                  isGlowing
                    ? exclusiveGlowCyan
                      ? 'bg-[#00BCD4]/20 border-[#00BCD4] ring-2 ring-[#00BCD4]/80 shadow-[0_0_26px_rgba(0,188,212,0.85)] scale-[1.03]'
                      : 'bg-[#E91E63]/20 border-[#E91E63] ring-2 ring-[#E91E63]/80 shadow-[0_0_26px_rgba(233,30,99,0.85)] scale-[1.03]'
                    : isSelected
                    ? isExclusive
                      ? 'bg-gradient-to-b from-[#00BCD4]/20 via-[#161822] to-[#E91E63]/20 border-[#00BCD4] shadow-[0_0_22px_rgba(0,188,212,0.55),0_0_18px_rgba(233,30,99,0.45)]'
                      : 'bg-[#E91E63]/15 border-[#E91E63] shadow-[0_0_18px_rgba(233,30,99,0.5)]'
                    : isExclusive
                    ? 'bg-gradient-to-b from-[#161C28] via-[#121212] to-[#1E1320] border-[#00BCD4]/55 shadow-[0_0_14px_rgba(0,188,212,0.25),0_0_12px_rgba(233,30,99,0.18)] hover:border-[#E91E63]'
                    : 'bg-[#181920]/90 border-white/10 hover:border-[#00BCD4]/60'
                }`}
              >
                {isExclusive ? (
                  <span
                    className={`absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-full text-[8px] font-black tracking-wide text-white shadow-md ${
                      (gift.badge || '').toUpperCase() === 'VIP'
                        ? 'bg-gradient-to-r from-[#E91E63] to-[#FF4081] shadow-[0_0_10px_rgba(233,30,99,0.65)]'
                        : 'bg-gradient-to-r from-[#00BCD4] to-[#E91E63] shadow-[0_0_10px_rgba(0,188,212,0.65)]'
                    }`}
                  >
                    {gift.badge || 'Exclusivo'}
                  </span>
                ) : (
                  gift.badge && (
                    <span
                      className={`absolute top-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${
                        gift.category === 'legendarios'
                          ? 'bg-gradient-to-r from-[#E91E63] to-[#FFB84D] text-white'
                          : 'bg-[#00BCD4]/20 text-[#00BCD4] border border-[#00BCD4]/40'
                      }`}
                    >
                      {gift.badge}
                    </span>
                  )
                )}

                {/* Uniform 64x64 Centered 3D Gift Image (with Neon Glow Border for Exclusivos) */}
                <div
                  className={
                    isExclusive
                      ? `relative p-[2px] rounded-xl shrink-0 ${
                          exclusiveGlowCyan
                            ? 'bg-gradient-to-tr from-[#00BCD4] via-[#67E8F9] to-[#E91E63] shadow-[0_0_16px_rgba(0,188,212,0.6)]'
                            : 'bg-gradient-to-tr from-[#E91E63] via-[#FF5A9D] to-[#00BCD4] shadow-[0_0_16px_rgba(233,30,99,0.6)]'
                        }`
                      : 'relative shrink-0'
                  }
                >
                  <div className="relative w-16 h-16 rounded-[10px] bg-[#040407] overflow-hidden flex items-center justify-center">
                    {gift.imageUrl ? (
                      <img
                        src={gift.imageUrl}
                        alt={gift.name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className={`w-16 h-16 object-contain transition-all ${
                          insufficient ? 'grayscale opacity-45' : ''
                        }`}
                      />
                    ) : (
                      <span
                        className={`text-3xl ${insufficient ? 'grayscale opacity-45' : ''}`}
                      >
                        {gift.emoji}
                      </span>
                    )}

                    {insufficient && (
                      <span
                        aria-label="Monedas insuficientes"
                        className="absolute inset-0 flex items-center justify-center bg-black/35"
                      >
                        <span className="w-6 h-6 rounded-full bg-black/75 border border-white/25 flex items-center justify-center">
                          <Lock className="w-3 h-3 text-white" aria-hidden="true" />
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Name + Coin Price */}
                <div className="w-full flex flex-col items-center gap-0.5">
                  <span className="text-[11px] font-semibold text-white leading-tight line-clamp-1">
                    {gift.name}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-[#00BCD4] tabular-nums">
                    <Coins className="w-3 h-3 text-[#FBBF24]" aria-hidden="true" />
                    <span>{gift.cost.toLocaleString('es-ES')}</span>
                  </span>
                  {isBattle && (
                    <span className="text-[9px] font-bold text-[#FF6DAF] tabular-nums">
                      +{pts.toLocaleString('es-ES')} pts{mult === 3 ? ' (x3)' : ''}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Red Insufficient Balance SnackBar */}
        {insufficientSnack && (
          <div
            role="alert"
            className="mx-3 mb-3 px-3.5 py-2.5 rounded-xl bg-[#DC2626] border border-[#FCA5A5]/40 text-white text-xs font-bold flex items-center justify-between gap-2 shadow-[0_8px_24px_rgba(220,38,38,0.5)]"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
              <span className="truncate">{insufficientSnack}</span>
            </span>
            <button
              type="button"
              onClick={() => onOpenRecharge('pack_welcome')}
              className="px-2.5 py-1 rounded-full bg-white text-[#991B1B] text-[11px] font-extrabold shrink-0 hover:bg-white/90"
            >
              Recargar
            </button>
          </div>
        )}
      </div>

      {/* Direct Gift Confirmation AlertDialog */}
      {confirmGift && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
          onClick={() => setConfirmGift(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="gift-confirm-title"
            className="w-full max-w-xs rounded-3xl bg-[#121212]/95 backdrop-blur-2xl border border-white/15 p-5 flex flex-col items-center gap-4 text-center shadow-[0_20px_50px_rgba(0,0,0,0.85)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-20 h-20 rounded-2xl bg-[#040407] border border-[#00BCD4]/50 shadow-[0_0_24px_rgba(0,188,212,0.35)] flex items-center justify-center overflow-hidden">
              {confirmGift.imageUrl ? (
                <img
                  src={confirmGift.imageUrl}
                  alt={confirmGift.name}
                  className="w-16 h-16 object-contain"
                />
              ) : (
                <span className="text-4xl">{confirmGift.emoji}</span>
              )}
            </div>

            <p id="gift-confirm-title" className="text-sm font-bold text-white leading-snug">
              ¿Enviar {confirmGift.name} por {confirmGift.cost.toLocaleString('es-ES')} monedas a{' '}
              {recipientName}?
            </p>

            <div className="w-full grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmGift(null)}
                className="min-h-[44px] rounded-full bg-white/10 border border-white/15 text-xs font-bold text-white hover:bg-white/15 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDirectSend}
                className="min-h-[44px] rounded-full bg-gradient-to-r from-[#E91E63] to-[#FF2E93] text-xs font-extrabold text-white shadow-[0_0_18px_rgba(233,30,99,0.5)] hover:opacity-95 transition-opacity"
              >
                Enviar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
