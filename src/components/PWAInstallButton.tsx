import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-2 rounded-full bg-[#1A1E34] border border-[#44475A] text-[#00F0B5] font-semibold transition-colors hover:bg-[#262A44] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00F0B5] whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-1.5 text-xs min-h-[36px]' : 'px-4 py-2 text-xs min-h-[40px]'
        }`}
      >
        {isInstallable ? (
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
        )}
        <span>{isInstallable ? 'Instalar App' : 'Descargar App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-install-guide-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#0F1224] border border-[#44475A] p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <h3 id="app-install-guide-title" className="font-[Instrument_Sans] text-lg font-bold text-[#FFEFF2]">
                Instalar ViroKlipz en tu pantalla de inicio
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Cerrar guía de instalación"
                className="w-9 h-9 rounded-full bg-[#1A1E34] text-[#E2E4FC] flex items-center justify-center hover:bg-[#262A44]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-[#E2E4FC] space-y-2 leading-relaxed">
                <li>
                  1. Toca el botón <strong className="text-[#00F0B5]">Compartir</strong> en la barra inferior de Safari.
                </li>
                <li>
                  2. Desliza hacia abajo y selecciona{' '}
                  <strong className="text-[#00F0B5]">Agregar a inicio</strong>.
                </li>
                <li>3. Confirma tocando Agregar para abrir ViroKlipz en pantalla completa.</li>
              </ol>
            ) : (
              <ol className="text-sm text-[#E2E4FC] space-y-2 leading-relaxed">
                <li>
                  1. Abre el menú de opciones de tu dispositivo (icono de instalar o tres puntos).
                </li>
                <li>
                  2. Selecciona <strong className="text-[#00F0B5]">Instalar ViroKlipz</strong> o{' '}
                  <strong className="text-[#00F0B5]">Agregar a pantalla de inicio</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-3 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="w-full shrink-0 flex items-center justify-center gap-2 bg-[#1A1E34] border-b border-[#FF6E84] px-4 py-2 text-xs font-semibold text-[#FFEFEF]"
    >
      <WifiOff className="w-4 h-4 text-[#FF6E84]" aria-hidden="true" />
      <span>Modo sin conexión — usando datos en caché</span>
    </div>
  );
};
