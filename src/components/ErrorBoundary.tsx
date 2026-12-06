import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full bg-[#070916] text-[#FFEFF2] flex flex-col items-center justify-center p-6 text-center gap-4">
          <div className="w-14 h-14 rounded-full bg-[#A70138]/30 border border-[#FF6E84] text-[#FF6E84] flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="flex flex-col gap-1 max-w-sm">
            <h1 className="font-[Instrument_Sans] text-xl font-bold">
              Algo salió mal en ViroKlipz
            </h1>
            <p className="text-sm text-[#A8AAC0]">
              Ocurrió un error inesperado en esta vista. Recarga la aplicación para continuar.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Recargar ViroKlipz</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
