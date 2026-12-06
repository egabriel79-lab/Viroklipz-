import React, { useState } from 'react';
import {
  Clapperboard,
  Download,
  LogIn,
  Radio,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { TermsConditionsView } from './TermsConditionsView';

interface LandingViewProps {
  isAuthenticated: boolean;
  onGoLogin: () => void;
  onGoRegister: () => void;
  onGoFeed: () => void;
}

const HERO_IMG = '/src/assets/images/hero_creator_studio_1796158860963.jpg';

export const LandingView: React.FC<LandingViewProps> = ({
  isAuthenticated,
  onGoLogin,
  onGoRegister,
  onGoFeed,
}) => {
  const [imgError, setImgError] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  if (showTerms) {
    return <TermsConditionsView backLabel="Inicio" onBack={() => setShowTerms(false)} />;
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#0A0D1D] text-[#E2E4FC] relative overflow-x-hidden">
      {/* Top Header */}
      <header className="bg-[#0A0D1D] border-b border-[#44475A]/40 px-5 md:px-8 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <BrandLogo />

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-3">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onGoFeed}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Ir al inicio</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onGoLogin}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#1A1E34] text-[#E2E4FC] border border-[#44475A] text-sm font-semibold hover:bg-[#262A44] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Iniciar sesión</span>
                  </button>
                  <button
                    type="button"
                    onClick={onGoRegister}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Crear cuenta</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-5 md:px-8 py-6 md:py-10 lg:py-12 flex flex-col gap-8 lg:gap-12 justify-center">
        {/* Desktop & Tablet Split / Mobile Stacked Hero */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 lg:gap-12 items-center">
          {/* Mobile Hero Card (shown on phone) */}
          <section className="md:hidden relative rounded-3xl overflow-hidden bg-[#0F1224] border border-[#44475A]/50 min-h-[380px] flex flex-col justify-end">
            {!imgError ? (
              <img
                src={HERO_IMG}
                alt="Creadora grabando un video corto en estudio con iluminación neón"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div
                className="absolute inset-0 bg-gradient-to-br from-[#AB1C69]/35 via-[#15182C] to-[#00F0B5]/20 flex items-center justify-center"
                aria-hidden="true"
              >
                <Clapperboard className="w-16 h-16 text-[#00F0B5]/50" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#070916] via-[#070916]/80 to-transparent" />

            <div className="relative z-10 p-6 flex flex-col gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00F0B5]">
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clips cortos · En vivo</span>
              </div>

              <h1 className="font-[Instrument_Sans] text-[32px] leading-[36px] tracking-[-0.25px] font-bold text-[#FFEFF2] text-balance">
                Crea, transmite y hazte viral en segundos.
              </h1>

              <p className="text-sm text-[#E2E4FC] leading-relaxed max-w-prose">
                Graba videos verticales, conecta en vivo con tu audiencia y descarga tus clips favoritos en segundos.
              </p>
            </div>
          </section>

          {/* Tablet & Desktop Left Hero Copy */}
          <section className="hidden md:flex md:col-span-7 flex-col gap-5 lg:gap-6">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#00F0B5]">
              <Zap className="w-4 h-4" aria-hidden="true" />
              <span>Videos cortos · Transmisiones En vivo</span>
            </div>

            <h1 className="font-[Instrument_Sans] text-[34px] lg:text-[44px] xl:text-[50px] leading-[1.1] tracking-[-0.5px] font-bold text-[#FFEFF2] text-balance">
              Crea, transmite y hazte viral desde cualquier dispositivo.
            </h1>

            <p className="text-base text-[#E2E4FC] leading-relaxed max-w-prose">
              ViroKlipz es la red social diseñada para creadores: publica clips verticales en segundos, conecta en vivo con tu audiencia y descarga tus videos favoritos directamente desde la aplicación.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onGoFeed}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors"
                >
                  <span>Entrar al feed</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onGoRegister}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors"
                  >
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>Crear cuenta</span>
                  </button>

                  <button
                    type="button"
                    onClick={onGoLogin}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#1A1E34] text-[#E2E4FC] border border-[#44475A] text-sm font-semibold hover:bg-[#262A44] transition-colors"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Iniciar sesión</span>
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Tablet & Desktop Right Showcase */}
          <section className="hidden md:flex md:col-span-5 justify-center">
            <div className="relative w-full max-w-[440px] aspect-[4/5] rounded-2xl overflow-hidden bg-[#0F1224] border border-[#44475A]/60 flex flex-col justify-end">
              {!imgError ? (
                <img
                  src={HERO_IMG}
                  alt="Creadora grabando un video corto en ViroKlipz"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div
                  className="absolute inset-0 bg-gradient-to-br from-[#AB1C69]/35 via-[#15182C] to-[#00F0B5]/20 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <Clapperboard className="w-16 h-16 text-[#00F0B5]/50" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#070916] via-[#070916]/65 to-transparent" />
              <div className="relative z-10 p-6 flex flex-col gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00F0B5]">
                  <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>En vivo y clips cortos</span>
                </span>
                <span className="font-[Plus_Jakarta_Sans] text-lg font-bold text-[#FFEFF2]">
                  Estudio móvil instantáneo
                </span>
                <span className="text-sm text-[#E2E4FC]">
                  Instálala en tu pantalla de inicio y transmite con un toque.
                </span>
              </div>
            </div>
          </section>

          {/* Mobile Primary Auth CTAs */}
          <section className="md:hidden flex flex-col gap-2.5" aria-label="Acceso a ViroKlipz">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={onGoFeed}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors active:scale-[0.98]"
              >
                <span>Entrar al feed</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onGoRegister}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors active:scale-[0.98]"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  <span>Crear cuenta</span>
                </button>

                <button
                  type="button"
                  onClick={onGoLogin}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#1A1E34] text-[#E2E4FC] border border-[#44475A] text-sm font-semibold hover:bg-[#262A44] transition-colors active:scale-[0.98]"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Iniciar sesión</span>
                </button>
              </>
            )}
          </section>
        </div>

        {/* Feature Highlights */}
        <section
          className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6"
          aria-label="Ventajas de ViroKlipz"
        >
          <div className="flex lg:flex-col items-center lg:items-start gap-4 lg:gap-2 p-4 lg:p-6 rounded-2xl bg-[#0F1224] border border-[#44475A]/40">
            <div className="w-10 h-10 rounded-full bg-[#20243C] text-[#00F0B5] flex items-center justify-center shrink-0">
              <Clapperboard className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <h2 className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2]">
                Para ti, En vivo y Siguiendo
              </h2>
              <p className="text-sm text-[#A8AAC0]">
                Explora clips personalizados, transmisiones en tiempo real y creadores favoritos.
              </p>
            </div>
          </div>

          <div className="flex lg:flex-col items-center lg:items-start gap-4 lg:gap-2 p-4 lg:p-6 rounded-2xl bg-[#0F1224] border border-[#44475A]/40">
            <div className="w-10 h-10 rounded-full bg-[#20243C] text-[#FF87B9] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <h2 className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2]">
                Comunidad +2,000
              </h2>
              <p className="text-sm text-[#A8AAC0]">
                Los creadores que superan 2,000 seguidores destacan sus videos en Comunidad.
              </p>
            </div>
          </div>

          <div className="flex lg:flex-col items-center lg:items-start gap-4 lg:gap-2 p-4 lg:p-6 rounded-2xl bg-[#0F1224] border border-[#44475A]/40">
            <div className="w-10 h-10 rounded-full bg-[#20243C] text-[#00F0B5] flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-0.5">
              <h2 className="font-[Plus_Jakarta_Sans] text-base font-bold text-[#FFEFF2]">
                Descarga directa
              </h2>
              <p className="text-sm text-[#A8AAC0]">
                Guarda cualquier video corto en tu dispositivo directamente desde el reproductor.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#44475A]/30 px-5 md:px-8 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs font-semibold text-[#A8AAC0]">
          <span>ViroKlipz · Videos cortos y En vivo</span>
          <button
            type="button"
            onClick={() => setShowTerms(true)}
            className="text-[#00F0B5] hover:underline"
          >
            Términos de uso y privacidad
          </button>
        </div>
      </footer>
    </div>
  );
};
