import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowLeft, Check, Copy, Download, MessageCircle, QrCode, User } from 'lucide-react';
import type { UserPublic } from '../types';
import { VerifiedBadge } from './VerifiedBadge';

interface ProfileQrViewProps {
  profile: UserPublic;
  onBack: () => void;
  onNotifyToast: (msg: string) => void;
}

export const ProfileQrView: React.FC<ProfileQrViewProps> = ({
  profile,
  onBack,
  onNotifyToast,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const profileUrl = `${window.location.origin}/?u=${encodeURIComponent(profile.handle)}`;
  const shareText = `¡Sígueme en ViroKlipz! @${profile.handle} — Mira mis videos y transmisiones LIVE: ${profileUrl}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(profileUrl, {
      width: 520,
      margin: 2,
      color: {
        dark: '#070916',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [profileUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopied(true);
      onNotifyToast('Enlace de perfil copiado.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotifyToast('No se pudo copiar el enlace.');
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-full bg-[#070916]">
      <header className="bg-[#070916] border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver al perfil"
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Perfil</span>
        </button>
        <h1 className="font-[Instrument_Sans] text-lg sm:text-[22px] leading-tight font-bold text-[#FFEFF2] truncate">
          Código QR del perfil
        </h1>
      </header>

      <main className="flex-1 max-w-md w-full mx-auto px-5 py-6 sm:py-10 flex flex-col items-center justify-center gap-5">
        {/* Scannable QR Profile Card */}
        <section className="w-full rounded-3xl bg-gradient-to-b from-[#15182C] to-[#0F1224] border border-[#44475A]/50 p-6 flex flex-col items-center text-center gap-4 shadow-2xl">
          <div className="flex flex-col items-center gap-2">
            <div className="w-16 h-16 rounded-full bg-[#1A1E34] border-2 border-[#00F0B5]/70 overflow-hidden flex items-center justify-center">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-7 h-7 text-[#A8AAC0]" aria-hidden="true" />
              )}
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <h2 className="font-[Instrument_Sans] text-xl font-bold text-[#FFEFF2] truncate max-w-[240px]">
                {profile.displayName}
              </h2>
              {(profile.isVerified || profile.handle.toLowerCase() === 'viroklipz') && (
                <VerifiedBadge size="sm" />
              )}
            </div>
            <p className="text-xs font-semibold text-[#00F0B5]">@{profile.handle}</p>
          </div>

          <div className="w-60 h-60 sm:w-64 sm:h-64 rounded-2xl bg-white p-3.5 shadow-inner flex items-center justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Código QR de @${profile.handle}`}
                className="w-full h-full object-contain rounded-lg"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-[#070916]/60">
                <QrCode className="w-10 h-10 animate-pulse" aria-hidden="true" />
                <span className="text-xs font-semibold">Generando QR...</span>
              </div>
            )}
          </div>

          <p className="text-xs text-[#A8AAC0] leading-relaxed max-w-[260px]">
            Escanea este código QR con tu cámara para abrir el perfil de{' '}
            <span className="text-[#FFEFF2] font-semibold">@{profile.handle}</span> en ViroKlipz.
          </p>
        </section>

        {/* Share on WhatsApp Primary CTA */}
        <div className="w-full flex flex-col gap-3">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[52px] w-full px-5 py-3.5 rounded-2xl bg-[#25D366] text-[#042411] text-sm font-bold flex items-center justify-center gap-2.5 hover:bg-[#31E373] active:scale-[0.99] transition-all shadow-lg"
          >
            <MessageCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>Compartir QR en WhatsApp</span>
          </a>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleCopyLink}
              className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#15182C] border border-[#44475A]/60 text-[#FFEFF2] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#1A1E34] transition-colors"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
              )}
              <span>{copied ? 'Copiado' : 'Copiar enlace'}</span>
            </button>

            {qrDataUrl ? (
              <a
                href={qrDataUrl}
                download={`viroklipz-${profile.handle}-qr.png`}
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#15182C] border border-[#44475A]/60 text-[#FFEFF2] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#1A1E34] transition-colors"
              >
                <Download className="w-4 h-4 text-[#FF2E93]" aria-hidden="true" />
                <span>Guardar QR</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#15182C] border border-[#44475A]/40 text-[#A8AAC0] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 opacity-60"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>Guardar QR</span>
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
