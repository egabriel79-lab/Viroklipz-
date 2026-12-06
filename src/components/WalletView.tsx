import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  Check,
  Coins,
  Copy,
  Gift,
  HeartHandshake,
  QrCode,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  CryptoMethodId,
  UserPublic,
  WalletSummaryResponse,
  WithdrawalRequestItem,
} from '../types';
import { CRYPTO_NETWORKS, formatCryptoAmount } from './LiveCommerceSheets';
import type { WsSignalEvent } from './LiveBroadcastStage';

interface WalletViewProps {
  currentUser: UserPublic;
  onBack: () => void;
  onUserUpdated: (user: UserPublic) => void;
  onNotifyToast: (msg: string) => void;
  subscribeWs?: (handler: (msg: WsSignalEvent) => void) => () => void;
}

const COINS_PER_USD = 100;

const QUICK_PRESET_PACKS = [
  { id: 'pack_100', coins: 100, priceUsd: 1.0, badge: 'Básico' },
  { id: 'pack_500', coins: 500, priceUsd: 5.0, badge: 'Popular' },
  { id: 'pack_1200', coins: 1200, priceUsd: 12.0, badge: 'Impulso' },
  { id: 'pack_3500', coins: 3500, priceUsd: 35.0, badge: 'VIP' },
  { id: 'pack_7500', coins: 7500, priceUsd: 75.0, badge: 'Creador' },
];

function getWithdrawalStatusBadge(status: WithdrawalRequestItem['status']) {
  if (status === 'paid') {
    return {
      label: 'Pagado',
      classes: 'bg-[#00F0B5]/20 text-[#00F0B5] border-[#00F0B5]/40',
    };
  }
  if (status === 'rejected') {
    return {
      label: 'Rechazado',
      classes: 'bg-[#A70138]/30 text-[#FF8CA2] border-[#FF6E84]/45',
    };
  }
  return {
    label: 'Pendiente',
    classes: 'bg-[#FFB84D]/20 text-[#FFD085] border-[#FFB84D]/40',
  };
}

function formatCryptoMethodLabel(method: WithdrawalRequestItem['method']): string {
  const found = CRYPTO_NETWORKS.find((c) => c.id === method);
  if (found) return found.shortLabel;
  return method.replace('_', ' ').toUpperCase();
}

export const WalletView: React.FC<WalletViewProps> = ({
  currentUser,
  onBack,
  onUserUpdated,
  onNotifyToast,
  subscribeWs,
}) => {
  const [wallet, setWallet] = useState<WalletSummaryResponse>({
    coinsBalance: currentUser.coinsBalance ?? 0,
    walletBalanceUsd: currentUser.walletBalanceUsd ?? 0,
    donationBalanceUsd: currentUser.donationBalanceUsd ?? 0,
    donationCoinsReceived: currentUser.donationCoinsReceived ?? 0,
    cardLast4: 'CRYPTO',
    donationCardLast4: 'CRYPTO',
    defaultCryptoAsset: 'usdt_trc20',
    paymentMode: 'crypto',
    minWithdrawalUsd: 5,
    transactions: [],
    withdrawals: [],
  });
  const [loading, setLoading] = useState(true);

  // Deposit address & QR state (always fetched dynamically from backend / VEXPay)
  const [buyCryptoId, setBuyCryptoId] = useState<CryptoMethodId>('usdt_trc20');
  const [depositAddress, setDepositAddress] = useState<string>('');
  const [depositProvider, setDepositProvider] = useState<'vexpay' | 'viroklipz'>('viroklipz');
  const [loadingAddress, setLoadingAddress] = useState<boolean>(true);
  const [copiedDeposit, setCopiedDeposit] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  // Bidirectional calculator state (1 USD = 100 Monedas)
  const [coinsInput, setCoinsInput] = useState<string>('500');
  const [usdInput, setUsdInput] = useState<string>('5.00');
  const [senderWalletAddress, setSenderWalletAddress] = useState<string>('');
  const [purchasing, setPurchasing] = useState(false);

  // Withdrawal form state (USDT only)
  const [withdrawAmount, setWithdrawAmount] = useState<string>('5.00');
  const [withdrawMethod, setWithdrawMethod] = useState<CryptoMethodId>('usdt_trc20');
  const [withdrawHolder, setWithdrawHolder] = useState<string>(
    currentUser.displayName || ''
  );
  const [withdrawDestination, setWithdrawDestination] = useState<string>('');
  const [withdrawing, setWithdrawing] = useState(false);

  const currentUserRef = useRef(currentUser);
  const onUserUpdatedRef = useRef(onUserUpdated);
  const onNotifyToastRef = useRef(onNotifyToast);
  useEffect(() => {
    currentUserRef.current = currentUser;
    onUserUpdatedRef.current = onUserUpdated;
    onNotifyToastRef.current = onNotifyToast;
  }, [currentUser, onUserUpdated, onNotifyToast]);

  const loadWallet = async () => {
    try {
      const res = await api.getWallet();
      setWallet(res);
    } catch {
      // keep fallback snapshot
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWallet();
  }, [currentUser.id]);

  // Automatic deposit detection & sync on mount + every 15s
  useEffect(() => {
    let active = true;
    const syncOnce = async () => {
      try {
        const res = await api.syncDeposits();
        if (!active) return;
        setWallet(res.wallet);
        if (res.creditedCount > 0) {
          onUserUpdatedRef.current({
            ...currentUserRef.current,
            coinsBalance: res.wallet.coinsBalance,
            walletBalanceUsd: res.wallet.walletBalanceUsd,
            donationBalanceUsd: res.wallet.donationBalanceUsd,
            donationCoinsReceived: res.wallet.donationCoinsReceived,
          });
          onNotifyToastRef.current('¡Depósito automático acreditado!');
        }
      } catch {
        // silent background sync
      }
    };
    void syncOnce();
    const timer = window.setInterval(() => {
      void syncOnce();
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [currentUser.id]);

  // Fetch per-user deposit address dynamically from backend (never hardcoded)
  useEffect(() => {
    let active = true;
    setLoadingAddress(true);
    api
      .getDepositAddress(buyCryptoId)
      .then((res) => {
        if (!active) return;
        setDepositAddress(res.address);
        setDepositProvider(res.provider);
      })
      .catch(() => {
        if (!active) return;
        const cached = wallet.cryptoDepositAddresses?.[buyCryptoId];
        setDepositAddress(cached || '');
      })
      .finally(() => {
        if (active) setLoadingAddress(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser.id, buyCryptoId]);

  // Generate QR code image whenever deposit address updates
  useEffect(() => {
    if (!depositAddress) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(depositAddress, {
      width: 240,
      margin: 2,
      color: {
        dark: '#070916',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [depositAddress]);

  useEffect(() => {
    if (!subscribeWs) return;
    return subscribeWs((msg) => {
      if (msg.type === 'wallet:updated' && msg.wallet) {
        const w = msg.wallet as WalletSummaryResponse;
        setWallet(w);
        onUserUpdatedRef.current({
          ...currentUserRef.current,
          coinsBalance: w.coinsBalance,
          walletBalanceUsd: w.walletBalanceUsd,
          donationBalanceUsd: w.donationBalanceUsd,
          donationCoinsReceived: w.donationCoinsReceived,
        });
      }
    });
  }, [subscribeWs]);

  const selectedBuyCrypto =
    CRYPTO_NETWORKS.find((c) => c.id === buyCryptoId) || CRYPTO_NETWORKS[0];
  const selectedWithdrawCrypto =
    CRYPTO_NETWORKS.find((c) => c.id === withdrawMethod) || CRYPTO_NETWORKS[0];

  const activeDepositAddress =
    depositAddress || wallet.cryptoDepositAddresses?.[buyCryptoId] || '';

  const parsedCoins = (() => {
    const n = Number(coinsInput);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(1_000_000, Math.floor(n));
  })();

  const parsedUsd = (() => {
    const n = Number(usdInput);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * 100) / 100;
  })();

  const canBuy = parsedCoins > 0 && parsedUsd > 0 && !purchasing;

  const handleCoinsChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d]/g, '').slice(0, 7);
    setCoinsInput(cleaned);
    if (!cleaned) {
      setUsdInput('');
      return;
    }
    const coins = Number(cleaned);
    if (Number.isFinite(coins) && coins > 0) {
      setUsdInput((coins / COINS_PER_USD).toFixed(2));
    } else {
      setUsdInput('0.00');
    }
  };

  const handleUsdChange = (raw: string) => {
    const normalized = raw.replace(',', '.').replace(/[^0-9.]/g, '');
    const parts = normalized.split('.');
    const sanitized =
      parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
    setUsdInput(sanitized);
    if (!sanitized) {
      setCoinsInput('');
      return;
    }
    const usd = Number(sanitized);
    if (Number.isFinite(usd) && usd > 0) {
      setCoinsInput(String(Math.round(usd * COINS_PER_USD)));
    } else {
      setCoinsInput('0');
    }
  };

  const handleSelectPreset = (coins: number) => {
    setCoinsInput(String(coins));
    setUsdInput((coins / COINS_PER_USD).toFixed(2));
  };

  const handleCopyDepositAddress = async () => {
    if (!activeDepositAddress) return;
    await navigator.clipboard?.writeText(activeDepositAddress).catch(() => {});
    setCopiedDeposit(true);
    window.setTimeout(() => setCopiedDeposit(false), 1800);
    onNotifyToast(`Dirección ${selectedBuyCrypto.shortLabel} copiada.`);
  };

  const handlePurchaseCoins = async () => {
    if (!canBuy) return;
    setPurchasing(true);
    try {
      const res = await api.purchaseCoins({
        customCoins: parsedCoins,
        cryptoAsset: selectedBuyCrypto.label,
        walletAddress: senderWalletAddress.trim() || activeDepositAddress,
      });
      setWallet(res.wallet);
      onUserUpdated(res.user);
      onNotifyToast(
        `+${parsedCoins.toLocaleString('es-ES')} monedas acreditadas (${parsedUsd.toFixed(2)} USDT).`
      );
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : 'No se pudo completar la recarga cripto.'
      );
    } finally {
      setPurchasing(false);
    }
  };

  const handleRequestWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (withdrawing) return;
    const minWithdrawal = wallet.minWithdrawalUsd ?? 5;
    const numericAmount = Number(withdrawAmount);
    if (!Number.isFinite(numericAmount) || numericAmount < minWithdrawal) {
      onNotifyToast(`El monto mínimo de retiro es $${minWithdrawal.toFixed(2)} USD.`);
      return;
    }
    if (numericAmount > wallet.donationBalanceUsd) {
      onNotifyToast('No tienes suficiente saldo por donaciones disponible.');
      return;
    }
    if (withdrawHolder.trim().length < 2) {
      onNotifyToast('Ingresa tu nombre o alias del beneficiario.');
      return;
    }
    const trimmedDest = withdrawDestination.trim();
    if (trimmedDest.length < 6) {
      onNotifyToast('Ingresa una dirección de billetera cripto válida.');
      return;
    }
    if (
      withdrawMethod === 'usdt_trc20' &&
      !/^T[1-9A-HJ-NP-Za-km-z]{25,35}$/.test(trimmedDest)
    ) {
      onNotifyToast(
        'Dirección TRC-20 inválida. Debe iniciar con T y tener 26 a 36 caracteres Base58.'
      );
      return;
    }
    if (withdrawMethod === 'usdt_bep20' && !/^0x[a-fA-F0-9]{40}$/.test(trimmedDest)) {
      onNotifyToast(
        'Dirección BEP-20 inválida. Debe iniciar con 0x seguido de 40 caracteres hexadecimales.'
      );
      return;
    }

    setWithdrawing(true);
    try {
      const res = await api.requestWithdrawal({
        amountUsd: numericAmount,
        method: withdrawMethod,
        accountHolderName: withdrawHolder.trim(),
        destination: trimmedDest,
      });
      setWallet(res.wallet);
      onUserUpdated(res.user);
      setWithdrawDestination('');
      onNotifyToast(
        res.withdrawal.status === 'paid'
          ? `Retiro automático de $${numericAmount.toFixed(2)} USDT (${selectedWithdrawCrypto.shortLabel}) enviado al instante.`
          : `Solicitud de retiro cripto (${selectedWithdrawCrypto.shortLabel}) por $${numericAmount.toFixed(2)} USD enviada.`
      );
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : 'No se pudo procesar el retiro automático.'
      );
    } finally {
      setWithdrawing(false);
    }
  };

  const minWithdrawal = wallet.minWithdrawalUsd ?? 5;
  const holderName = (currentUser.displayName || currentUser.handle || 'CREADOR')
    .toUpperCase()
    .slice(0, 26);
  const withdrawalsList = wallet.withdrawals ?? [];
  const numericWithdrawUsd = Number(withdrawAmount) || 0;
  const networkShortTag = buyCryptoId === 'usdt_bep20' ? 'BEP-20' : 'TRC-20';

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
            <Wallet className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
            <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
              Mi saldo
            </h1>
          </div>
        </div>
        <span className="px-3 py-1 rounded-full bg-[#15182C] border border-[#00F0B5]/40 text-xs font-mono font-bold text-[#00F0B5] tabular-nums shrink-0">
          {wallet.coinsBalance.toLocaleString('es-ES')} monedas
        </span>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-14 flex flex-col gap-6">
        {/* Crypto Wallets Summary Section */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* FIRST WALLET: Platform Balance & Dynamic Deposit Address + QR */}
          <div className="relative rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-3.5 overflow-hidden bg-gradient-to-br from-[#0A2536] via-[#0E1832] to-[#083F38] border border-[#00F0B5]/40 shadow-xl">
            <div
              className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-[#00F0B5]/15 blur-2xl pointer-events-none"
              aria-hidden="true"
            />

            <div className="relative flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#00F0B5]">
                  BILLETERA CRIPTO EN PLATAFORMA
                </span>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
                    {wallet.walletBalanceUsd.toFixed(2)}
                    <span className="text-xs font-semibold text-[#00F0B5] ml-1">USDT</span>
                  </p>
                  <span className="px-2 py-0.5 rounded-lg bg-[#070916]/60 border border-white/10 font-mono text-xs font-bold text-[#E2E4FC] tabular-nums">
                    ${wallet.walletBalanceUsd.toFixed(2)} USD
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#070916]/60 border border-[#00F0B5]/40 text-[11px] font-bold text-[#00F0B5] inline-flex items-center gap-1 tabular-nums shrink-0">
                <Coins className="w-3.5 h-3.5" aria-hidden="true" />
                {wallet.coinsBalance.toLocaleString('es-ES')}
              </span>
            </div>

            {/* Dynamic Deposit Box with Copy + QR + Security Warning */}
            <div className="relative flex flex-col gap-2 px-3.5 py-3 rounded-2xl bg-[#070916]/70 border border-white/10">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-[#00F0B5]">
                  RED ACTIVA · {selectedBuyCrypto.shortLabel}
                </p>
                <span className="text-[10px] font-semibold text-[#00F0B5]">
                  {depositProvider === 'vexpay'
                    ? 'VEXPay automático'
                    : 'Acreditación automática'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-xs text-white/95 break-all leading-relaxed">
                  {loadingAddress
                    ? 'Obteniendo dirección de depósito...'
                    : activeDepositAddress || 'No disponible'}
                </p>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={!activeDepositAddress}
                    onClick={handleCopyDepositAddress}
                    aria-label="Copiar dirección de depósito"
                    title="Copiar dirección"
                    className="p-2 rounded-xl bg-white/10 text-[#00F0B5] hover:bg-white/20 disabled:opacity-40 transition-colors"
                  >
                    {copiedDeposit ? (
                      <Check className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!activeDepositAddress}
                    onClick={() => setQrOpen((v) => !v)}
                    aria-label="Mostrar código QR de depósito"
                    title="Ver código QR"
                    className={`p-2 rounded-xl border transition-colors disabled:opacity-40 ${
                      qrOpen
                        ? 'bg-[#00F0B5] border-[#00F0B5] text-[#052E24]'
                        : 'bg-white/10 border-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    <QrCode className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {qrOpen && qrDataUrl && (
                <div className="mt-1 p-3 rounded-2xl bg-white flex flex-col items-center gap-2">
                  <div className="w-full flex items-center justify-between text-[#070916]">
                    <span className="text-[11px] font-extrabold">
                      QR · {selectedBuyCrypto.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQrOpen(false)}
                      aria-label="Cerrar código QR"
                      className="w-6 h-6 rounded-full bg-black/10 flex items-center justify-center"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <img
                    src={qrDataUrl}
                    alt={`Código QR para depositar ${selectedBuyCrypto.label}`}
                    className="w-40 h-40 rounded-lg"
                  />
                  <p className="font-mono text-[10px] text-[#33384D] break-all text-center">
                    {activeDepositAddress}
                  </p>
                </div>
              )}

              <div className="flex items-start gap-1.5 rounded-xl bg-amber-500/10 border border-amber-400/35 px-2.5 py-2 text-[11px] text-amber-200 leading-snug">
                <AlertTriangle
                  className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  Envía solo USDT ({networkShortTag}) a esta dirección. Enviar otra moneda o red resultará en la pérdida permanente de los fondos.
                </span>
              </div>
            </div>

            <div className="relative flex items-end justify-between gap-2">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[11px] font-semibold tracking-wider text-white/75 truncate">
                  {holderName}
                </span>
                <span className="text-[10px] text-[#A8AAC0]">Pagos 100% en Criptomoneda</span>
              </div>
              <div className="flex flex-col items-end shrink-0">
                <span className="text-xs font-extrabold text-[#FFEFF2]">ViroKlipz Crypto</span>
                <span className="text-[10px] text-[#00F0B5] font-semibold">Monedas LIVE</span>
              </div>
            </div>
          </div>

          {/* SECOND WALLET: Donations Received From Other Users */}
          <div className="relative rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-3.5 overflow-hidden bg-gradient-to-br from-[#2B0E35] via-[#1C1236] to-[#5C0E3D] border border-[#FF2E93]/45 shadow-xl">
            <div
              className="absolute -right-10 -top-10 w-36 h-36 rounded-full bg-[#FF2E93]/20 blur-2xl pointer-events-none"
              aria-hidden="true"
            />
            <div className="relative flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF6DAF]">
                  SALDO POR DONACIONES RECIBIDAS
                </span>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <p className="font-mono text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
                    {wallet.donationBalanceUsd.toFixed(2)}
                    <span className="text-xs font-semibold text-[#FBCFE8]/85 ml-1">USDT</span>
                  </p>
                  <span className="px-2 py-0.5 rounded-lg bg-[#070916]/55 border border-white/10 font-mono text-xs font-bold text-[#FFEFF2] tabular-nums">
                    ${wallet.donationBalanceUsd.toFixed(2)} USD
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-[#070916]/60 border border-[#FF2E93]/45 text-[11px] font-bold text-[#FF6DAF] inline-flex items-center gap-1 tabular-nums shrink-0">
                <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                {wallet.donationCoinsReceived.toLocaleString('es-ES')}
              </span>
            </div>

            <div className="relative flex items-center justify-between px-3.5 py-3 rounded-2xl bg-[#070916]/45 border border-white/10">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#FBCFE8]/75">
                  Retiros automáticos en criptomoneda
                </p>
                <p className="font-mono text-xs text-white/90 truncate mt-0.5">
                  USDT TRC-20 · USDT BEP-20
                </p>
              </div>
              <HeartHandshake className="w-5 h-5 text-[#FF6DAF] shrink-0" aria-hidden="true" />
            </div>

            <div className="relative flex items-end justify-between gap-2">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="text-[11px] font-semibold tracking-wider text-white/75 truncate">
                  {holderName}
                </span>
                <span className="text-[10px] text-[#FBCFE8]/75">
                  Mínimo de retiro: {minWithdrawal.toFixed(2)} USDT (${minWithdrawal.toFixed(2)} USD)
                </span>
              </div>
              <div className="flex flex-col items-end shrink-0">
                <span className="text-xs font-extrabold text-[#FFEFF2]">ViroKlipz Creator</span>
                <span className="text-[10px] text-[#FF6DAF] font-semibold">Donaciones LIVE</span>
              </div>
            </div>
          </div>
        </section>

        {/* Compra de monedas con Calculadora Dinámica Bidireccional */}
        <section className="rounded-3xl bg-[#0F1224] border border-[#44475A]/50 p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-[Instrument_Sans] text-base sm:text-lg font-bold text-[#FFEFF2] flex items-center gap-2">
                <Coins className="w-5 h-5 text-[#00F0B5]" aria-hidden="true" />
                <span>Comprar monedas con Criptomoneda</span>
              </h2>
              <p className="text-xs text-[#A8AAC0] mt-0.5">
                Tasa: 1.00 USD = 100 monedas. Escribe las monedas o el monto en USD y paga con USDT.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full border bg-[#00F0B5]/15 border-[#00F0B5]/45 text-[#00F0B5] text-[11px] font-bold inline-flex items-center gap-1 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pago Cripto</span>
            </span>
          </div>

          {/* Quick Preset Chips (fill dynamic calculator) */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {QUICK_PRESET_PACKS.map((pack) => {
              const active = parsedCoins === pack.coins;
              return (
                <button
                  key={pack.id}
                  type="button"
                  onClick={() => handleSelectPreset(pack.coins)}
                  className={`p-2.5 rounded-2xl border text-left flex flex-col gap-0.5 transition-all ${
                    active
                      ? 'bg-[#00F0B5]/15 border-[#00F0B5] shadow-md'
                      : 'bg-[#15182C] border-[#44475A]/50 hover:border-[#00F0B5]/50'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wide text-[#00F0B5]">
                    {pack.badge}
                  </span>
                  <p className="font-mono text-sm font-extrabold text-[#FFEFF2] tabular-nums">
                    {pack.coins.toLocaleString('es-ES')} <span className="text-[10px] text-[#A8AAC0]">mon.</span>
                  </p>
                  <p className="font-mono text-[11px] font-bold text-[#00F0B5] tabular-nums">
                    ${pack.priceUsd.toFixed(2)} USD
                  </p>
                </button>
              );
            })}
          </div>

          {/* Calculadora Dinámica Bidireccional (Monedas <-> USD) */}
          <div className="rounded-2xl bg-[#15182C] border border-[#44475A]/50 p-4 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="calc-coins-input"
                  className="text-xs font-bold text-[#FFEFF2]"
                >
                  Monedas a comprar
                </label>
                <div className="flex items-center gap-2 rounded-2xl bg-[#070916] border border-[#44475A]/70 focus-within:border-[#00F0B5] px-3.5 py-2.5 transition-colors">
                  <Coins className="w-4 h-4 text-[#00F0B5] shrink-0" aria-hidden="true" />
                  <input
                    id="calc-coins-input"
                    type="text"
                    inputMode="numeric"
                    value={coinsInput}
                    onChange={(e) => handleCoinsChange(e.target.value)}
                    placeholder="1000"
                    className="w-full bg-transparent font-mono text-lg font-extrabold text-[#00F0B5] placeholder:text-[#555A75] focus:outline-none tabular-nums"
                  />
                  <span className="text-[11px] font-bold text-[#A8AAC0] shrink-0">MON</span>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="calc-usd-input"
                  className="text-xs font-bold text-[#FFEFF2]"
                >
                  Total a pagar (USD)
                </label>
                <div className="flex items-center gap-2 rounded-2xl bg-[#070916] border border-[#44475A]/70 focus-within:border-[#00F0B5] px-3.5 py-2.5 transition-colors">
                  <span className="font-mono text-base font-extrabold text-[#00F0B5] shrink-0">
                    $
                  </span>
                  <input
                    id="calc-usd-input"
                    type="text"
                    inputMode="decimal"
                    value={usdInput}
                    onChange={(e) => handleUsdChange(e.target.value)}
                    placeholder="5.00"
                    className="w-full bg-transparent font-mono text-lg font-extrabold text-[#00F0B5] placeholder:text-[#555A75] focus:outline-none tabular-nums"
                  />
                  <span className="text-[11px] font-bold text-[#A8AAC0] shrink-0">USD</span>
                </div>
              </div>
            </div>

            {/* Selector únicamente de los dos tipos de USDT */}
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-[#FFEFF2]">
                Selecciona tu criptomoneda y red (USDT)
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {CRYPTO_NETWORKS.map((net) => {
                  const active = net.id === buyCryptoId;
                  return (
                    <button
                      key={net.id}
                      type="button"
                      onClick={() => setBuyCryptoId(net.id)}
                      className={`px-3 py-2.5 rounded-xl border text-left transition-colors ${
                        active
                          ? 'bg-[#00F0B5]/15 border-[#00F0B5] text-[#FFEFF2]'
                          : 'bg-[#070916]/60 border-[#44475A]/50 text-[#A8AAC0] hover:text-white'
                      }`}
                    >
                      <p className="text-xs font-bold">{net.shortLabel}</p>
                      <p className="text-[10px] opacity-75 truncate">{net.network}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="crypto-sender-wallet"
                className="text-xs font-semibold text-[#FFEFF2]"
              >
                Tu dirección de billetera o hash de transacción (opcional)
              </label>
              <input
                id="crypto-sender-wallet"
                type="text"
                value={senderWalletAddress}
                onChange={(e) => setSenderWalletAddress(e.target.value)}
                placeholder={selectedBuyCrypto.placeholder}
                className="w-full bg-[#070916] text-[#FFEFF2] placeholder:text-[#7F849E] border border-[#44475A]/60 rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={!canBuy}
            onClick={handlePurchaseCoins}
            className="min-h-[52px] w-full px-5 py-3 rounded-2xl bg-[#00F0B5] text-[#052E24] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#3BF7C7] active:scale-[0.99] transition-all disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>
              {purchasing
                ? 'Confirmando pago cripto...'
                : `Comprar ${parsedCoins.toLocaleString('es-ES')} monedas (${parsedUsd.toFixed(2)} USDT)`}
            </span>
          </button>
        </section>

        {/* Retirar saldo por donaciones en USDT */}
        <section className="rounded-3xl bg-[#0F1224] border border-[#FF2E93]/35 p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-[Instrument_Sans] text-base sm:text-lg font-bold text-[#FFEFF2] flex items-center gap-2">
                <Banknote className="w-5 h-5 text-[#FF6DAF]" aria-hidden="true" />
                <span>Retirar donaciones en Criptomoneda</span>
              </h2>
              <p className="text-xs text-[#A8AAC0] mt-0.5">
                Los retiros en USDT TRC-20 o BEP-20 se procesan y envían automáticamente al instante (mínimo $
                {minWithdrawal.toFixed(2)} USD).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-[#00F0B5]/15 border border-[#00F0B5]/40 text-[11px] font-bold text-[#00F0B5]">
                Retiro automático
              </span>
              <span className="px-3 py-1 rounded-full bg-[#15182C] border border-[#FF2E93]/40 font-mono text-xs font-bold text-[#FF6DAF] tabular-nums">
                Disponible: {wallet.donationBalanceUsd.toFixed(2)} USDT
              </span>
            </div>
          </div>

          <form onSubmit={handleRequestWithdrawal} className="flex flex-col gap-3.5">
            <div className="grid grid-cols-2 gap-2.5">
              {CRYPTO_NETWORKS.map((m) => {
                const active = withdrawMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setWithdrawMethod(m.id)}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors text-left ${
                      active
                        ? 'bg-[#FF2E93]/20 border-[#FF2E93] text-[#FFEFF2]'
                        : 'bg-[#15182C] border-[#44475A]/50 text-[#A8AAC0] hover:text-[#FFEFF2]'
                    }`}
                  >
                    <span className="block">{m.shortLabel}</span>
                    <span className="block text-[10px] opacity-75 truncate">{m.network}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="withdraw-amount" className="text-xs font-semibold text-[#FFEFF2]">
                  Monto a retirar (USD / USDT)
                </label>
                <input
                  id="withdraw-amount"
                  type="number"
                  step="0.01"
                  min={minWithdrawal}
                  max={Math.max(minWithdrawal, wallet.donationBalanceUsd)}
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full bg-[#15182C] text-[#FFEFF2] font-mono border border-[#44475A]/60 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E93]"
                />
                {numericWithdrawUsd > 0 && (
                  <span className="text-[11px] font-mono text-[#00F0B5]">
                    Recibirás ≈ {formatCryptoAmount(numericWithdrawUsd, selectedWithdrawCrypto)}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="withdraw-holder" className="text-xs font-semibold text-[#FFEFF2]">
                  Alias o nombre del titular
                </label>
                <input
                  id="withdraw-holder"
                  type="text"
                  maxLength={80}
                  required
                  value={withdrawHolder}
                  onChange={(e) => setWithdrawHolder(e.target.value)}
                  placeholder="Nombre o alias de tu wallet"
                  className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E93]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="withdraw-dest" className="text-xs font-semibold text-[#FFEFF2]">
                Dirección de billetera ({selectedWithdrawCrypto.label})
              </label>
              <input
                id="withdraw-dest"
                type="text"
                maxLength={140}
                required
                value={withdrawDestination}
                onChange={(e) => setWithdrawDestination(e.target.value)}
                placeholder={selectedWithdrawCrypto.placeholder}
                className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] font-mono border border-[#44475A]/60 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF2E93]"
              />
              <span className="text-[11px] text-[#A8AAC0]">
                {withdrawMethod === 'usdt_bep20'
                  ? 'Formato BEP-20: empieza por 0x seguido de 40 caracteres hexadecimales.'
                  : 'Formato TRC-20: empieza por T y tiene entre 26 y 36 caracteres Base58.'}
              </span>
            </div>

            <button
              type="submit"
              disabled={withdrawing || wallet.donationBalanceUsd < minWithdrawal}
              className="min-h-[48px] px-5 py-3 rounded-2xl bg-[#AB1C69] text-[#FFEFF2] text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:bg-[#FF2E93] transition-colors disabled:opacity-50"
            >
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              <span>
                {withdrawing
                  ? 'Enviando retiro automático...'
                  : wallet.donationBalanceUsd < minWithdrawal
                  ? `Necesitas al menos ${minWithdrawal.toFixed(2)} USDT en donaciones`
                  : `Retirar automáticamente en ${selectedWithdrawCrypto.shortLabel}`}
              </span>
            </button>
          </form>

          {withdrawalsList.length > 0 && (
            <div className="pt-3 border-t border-[#44475A]/40 flex flex-col gap-2">
              <p className="text-xs font-bold uppercase tracking-wide text-[#A8AAC0]">
                Retiros recientes
              </p>
              <div className="flex flex-col gap-2">
                {withdrawalsList.map((w) => {
                  const badge = getWithdrawalStatusBadge(w.status);
                  return (
                    <div
                      key={w.id}
                      className="p-3 rounded-2xl bg-[#15182C] border border-[#44475A]/40 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[#FFEFF2] truncate">
                          ${w.amountUsd.toFixed(2)} USD · {formatCryptoMethodLabel(w.method)}
                        </p>
                        <p className="text-[11px] text-[#A8AAC0] truncate font-mono">
                          {w.accountHolderName} · {w.destination}
                        </p>
                        {w.adminNote && (
                          <p className="text-[11px] text-[#FFD085] mt-0.5 truncate">
                            Nota: {w.adminNote}
                          </p>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full border text-[11px] font-bold shrink-0 ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Historial de movimientos */}
        <section className="rounded-3xl bg-[#0F1224] border border-[#44475A]/50 p-5 flex flex-col gap-3">
          <h2 className="font-[Instrument_Sans] text-base sm:text-lg font-bold text-[#FFEFF2]">
            Movimientos de saldo y donaciones
          </h2>

          {loading ? (
            <p className="text-xs text-[#A8AAC0] py-4">Cargando movimientos...</p>
          ) : wallet.transactions.length === 0 ? (
            <div className="py-6 text-center flex flex-col items-center gap-2">
              <p className="text-sm font-semibold text-[#FFEFF2]">
                Aún no tienes movimientos registrados
              </p>
              <p className="text-xs text-[#A8AAC0] max-w-sm">
                Cuando recargues monedas con criptomoneda o recibas donaciones en tus transmisiones LIVE aparecerán aquí.
              </p>
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-[#44475A]/30">
              {wallet.transactions.map((tx) => {
                const isDonationIn = tx.kind === 'donation_received';
                const isPurchase = tx.kind === 'coin_purchase';
                return (
                  <div
                    key={tx.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          isDonationIn
                            ? 'bg-[#FF2E93]/20 text-[#FF6DAF]'
                            : isPurchase
                            ? 'bg-[#00F0B5]/20 text-[#00F0B5]'
                            : 'bg-[#1A1E34] text-[#A8AAC0]'
                        }`}
                      >
                        {isDonationIn ? (
                          <ArrowDownLeft className="w-5 h-5" aria-hidden="true" />
                        ) : isPurchase ? (
                          <Coins className="w-5 h-5" aria-hidden="true" />
                        ) : (
                          <ArrowUpRight className="w-5 h-5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[#FFEFF2] truncate">
                          {tx.title}
                        </p>
                        <p className="text-[11px] text-[#A8AAC0] truncate">{tx.description}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-xs sm:text-sm font-bold tabular-nums ${
                          isDonationIn
                            ? 'text-[#FF6DAF]'
                            : isPurchase
                            ? 'text-[#00F0B5]'
                            : 'text-[#FFEFF2]'
                        }`}
                      >
                        {tx.coinsDelta >= 0 ? '+' : ''}
                        {tx.coinsDelta.toLocaleString('es-ES')} mon.
                      </p>
                      <p className="font-mono text-[11px] text-[#A8AAC0] tabular-nums">
                        ${tx.amountUsd.toFixed(2)} USD
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
