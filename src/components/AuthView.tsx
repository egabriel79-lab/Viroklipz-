import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { UserPublic } from '../types';
import { BrandLogo } from './BrandLogo';
import { TermsConditionsView } from './TermsConditionsView';

interface AuthViewProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  onBack: () => void;
  onSuccess: (user: UserPublic) => void;
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/user-not-found': 'El correo no está registrado.',
  'auth/wrong-password': 'Contraseña incorrecta.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/email-already-in-use': 'Este correo ya tiene una cuenta. Inicia sesión.',
  'auth/invalid-email': 'Ingresa un correo electrónico válido.',
  'auth/weak-password': 'La contraseña debe tener al menos 8 caracteres.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  'auth/user-disabled': 'Tu cuenta ha sido suspendida temporalmente por moderación.',
};

function translateAuthError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && AUTH_ERROR_MESSAGES[code]) {
      return AUTH_ERROR_MESSAGES[code];
    }
    if (err instanceof Error && err.message) {
      const matchedCode = Object.keys(AUTH_ERROR_MESSAGES).find((k) =>
        err.message.includes(k)
      );
      if (matchedCode) return AUTH_ERROR_MESSAGES[matchedCode];
      return err.message;
    }
  }
  return fallback;
}

export const AuthView: React.FC<AuthViewProps> = ({
  mode,
  onSwitchMode,
  onBack,
  onSuccess,
}) => {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isMinor, setIsMinor] = useState(false);
  const [guardianFirstName, setGuardianFirstName] = useState('');
  const [guardianLastName, setGuardianLastName] = useState('');
  const [guardianIdNumber, setGuardianIdNumber] = useState('');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showTerms, setShowTerms] = useState(false);

  // Password recovery flow
  const [recoveryStep, setRecoveryStep] = useState<'none' | 'request' | 'reset'>('none');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');

  const isRegister = mode === 'register';

  if (showTerms) {
    return (
      <TermsConditionsView
        backLabel={isRegister ? 'Registro' : 'Iniciar sesión'}
        onBack={() => setShowTerms(false)}
      />
    );
  }

  const handleRequestResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError('Ingresa el correo electrónico de tu cuenta.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.forgotPassword(email.trim());
      setNotice(res.message || 'Si tu correo existe, enviamos un código de 6 dígitos.');
      setRecoveryStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar el código.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (recoveryCode.trim().length < 6) {
      setError('Ingresa el código de 6 dígitos enviado a tu correo.');
      return;
    }
    if (recoveryNewPassword.length < 8) {
      setError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword({
        email: email.trim(),
        code: recoveryCode.trim(),
        newPassword: recoveryNewPassword,
      });
      setRecoveryStep('none');
      setRecoveryCode('');
      setRecoveryNewPassword('');
      setPassword('');
      setNotice('Contraseña restablecida. Inicia sesión con tu nueva clave.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo restablecer la contraseña.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (isRegister) {
      if (password.length < 8) {
        setError('La contraseña debe tener al menos 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden. Verifica ambos campos.');
        return;
      }
      if (isMinor) {
        if (guardianFirstName.trim().length < 2 || guardianLastName.trim().length < 2) {
          setError(
            'Ingresa el nombre y apellido de tu padre, madre o representante legal.'
          );
          return;
        }
        if (guardianIdNumber.trim().length < 5) {
          setError(
            'Ingresa la cédula válida de tu padre, madre o representante legal.'
          );
          return;
        }
        if (!guardianConsent) {
          setError(
            'Debes marcar el consentimiento expreso del padre, madre o representante legal.'
          );
          return;
        }
      }
    }

    setLoading(true);
    try {
      const res = isRegister
        ? await api.register({
            email: email.trim(),
            password,
            displayName: displayName.trim() || undefined,
            isMinor,
            ...(isMinor
              ? {
                  guardian: {
                    firstName: guardianFirstName.trim(),
                    lastName: guardianLastName.trim(),
                    idNumber: guardianIdNumber.trim(),
                    consent: guardianConsent,
                  },
                }
              : {}),
          })
        : await api.login(email.trim(), password);
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(translateAuthError(err, 'Error al autenticar.'));
    } finally {
      setLoading(false);
    }
  };

  if (recoveryStep !== 'none') {
    return (
      <div className="min-h-screen overflow-y-auto flex flex-col justify-between bg-[#0A0D1D] text-[#E2E4FC] px-5 py-6">
        <header className="max-w-md w-full mx-auto flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setNotice(null);
              setRecoveryStep('none');
            }}
            aria-label="Volver a iniciar sesión"
            className="w-11 h-11 rounded-full bg-[#1A1E34] border border-[#44475A]/60 text-[#E2E4FC] flex items-center justify-center hover:bg-[#262A44] transition-colors"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <BrandLogo size="sm" />

          <span className="w-11" aria-hidden="true" />
        </header>

        <main className="flex-1 flex flex-col justify-center py-6 max-w-md w-full mx-auto">
          <div className="p-6 rounded-3xl bg-[#0F1224] border border-[#44475A]/50 flex flex-col gap-5">
            <div className="flex flex-col gap-1.5">
              <h1 className="font-[Instrument_Sans] text-[24px] leading-[30px] font-bold text-[#FFEFF2]">
                Recuperar contraseña
              </h1>
              <p className="text-sm text-[#A8AAC0]">
                {recoveryStep === 'request'
                  ? 'Ingresa tu correo para recibir un código de verificación de 6 dígitos.'
                  : 'Ingresa el código recibido y define tu nueva contraseña.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="px-4 py-3 rounded-xl bg-[#A70138]/30 border border-[#FF6E84]/60 text-sm text-[#FFB2B9]"
              >
                {error}
              </div>
            )}

            {notice && (
              <div className="px-4 py-3 rounded-xl bg-[#00F0B5]/15 border border-[#00F0B5]/50 text-sm text-[#00F0B5]">
                {notice}
              </div>
            )}

            {recoveryStep === 'request' ? (
              <form onSubmit={handleRequestResetCode} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rec-email" className="text-sm font-semibold text-[#FFEFF2]">
                    Correo electrónico
                  </label>
                  <input
                    id="rec-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] px-6 py-3 rounded-full bg-[#00F0B5] text-[#052E24] text-sm font-extrabold hover:brightness-110 transition-all disabled:opacity-60"
                >
                  {loading ? 'Enviando...' : 'Enviar código'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmResetPassword} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rec-code" className="text-sm font-semibold text-[#FFEFF2]">
                    Código de 6 dígitos
                  </label>
                  <input
                    id="rec-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full bg-[#15182C] text-[#FFEFF2] font-mono tracking-[0.25em] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="rec-pass" className="text-sm font-semibold text-[#FFEFF2]">
                    Nueva contraseña
                  </label>
                  <input
                    id="rec-pass"
                    type="password"
                    required
                    minLength={8}
                    value={recoveryNewPassword}
                    onChange={(e) => setRecoveryNewPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] px-6 py-3 rounded-full bg-[#00F0B5] text-[#052E24] text-sm font-extrabold hover:brightness-110 transition-all disabled:opacity-60"
                >
                  {loading ? 'Actualizando...' : 'Guardar nueva contraseña'}
                </button>

                <button
                  type="button"
                  onClick={() => setRecoveryStep('request')}
                  className="text-xs font-semibold text-[#A8AAC0] hover:text-[#FFEFF2] text-center"
                >
                  Reenviar o cambiar correo
                </button>
              </form>
            )}
          </div>
        </main>

        <span className="h-4" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-y-auto flex flex-col justify-between bg-[#0A0D1D] text-[#E2E4FC] px-5 py-6">
      <header className="max-w-md w-full mx-auto flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver a inicio"
          className="w-11 h-11 rounded-full bg-[#1A1E34] border border-[#44475A]/60 text-[#E2E4FC] flex items-center justify-center hover:bg-[#262A44] transition-colors"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        <BrandLogo size="sm" />

        <span className="w-11" aria-hidden="true" />
      </header>

      <main className="flex-1 flex flex-col justify-center py-6 max-w-md w-full mx-auto">
        <div className="p-6 rounded-3xl bg-[#0F1224] border border-[#44475A]/50 flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-[Instrument_Sans] text-[26px] leading-[32px] font-bold text-[#FFEFF2]">
              {isRegister ? 'Crear cuenta' : 'Iniciar sesión'}
            </h1>
            <p className="text-sm text-[#A8AAC0]">
              {isRegister
                ? 'Cada usuario es individual con su propio correo electrónico, contraseña cifrada y certificado digital.'
                : 'Ingresa con tu correo electrónico y contraseña individual para acceder a tu cuenta.'}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl bg-[#A70138]/30 border border-[#FF6E84]/60 text-sm text-[#FFB2B9]"
            >
              {error}
            </div>
          )}

          {notice && (
            <div className="px-4 py-3 rounded-xl bg-[#00F0B5]/15 border border-[#00F0B5]/50 text-sm text-[#00F0B5]">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {isRegister && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="auth-display-name" className="text-sm font-semibold text-[#FFEFF2]">
                  Nombre o usuario individual
                </label>
                <input
                  id="auth-display-name"
                  type="text"
                  maxLength={40}
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Tu nombre personal o de creador"
                  className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5] focus:border-[#00F0B5]"
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="auth-email" className="text-sm font-semibold text-[#FFEFF2]">
                Correo electrónico
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5] focus:border-[#00F0B5]"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="auth-password" className="text-sm font-semibold text-[#FFEFF2]">
                  Contraseña
                </label>
                {!isRegister && (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setRecoveryStep('request');
                    }}
                    className="text-xs font-semibold text-[#00F0B5] hover:underline"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                )}
              </div>
              <div className="relative flex items-center">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={isRegister ? 8 : 1}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isRegister ? 'Mínimo 8 caracteres' : '••••••••'}
                  className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl pl-4 pr-12 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5] focus:border-[#00F0B5]"
                />
                <button
                  type="button"
                  aria-label="Mostrar u ocultar contraseña"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 w-10 h-10 text-[#A8AAC0] hover:text-[#FFEFF2] flex items-center justify-center rounded-full"
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-5 h-5" aria-hidden="true" />
                  )}
                </button>
              </div>
              {isRegister && (
                <span className="text-xs font-semibold text-[#A8AAC0]">
                  Usa al menos 8 caracteres combinando letras y números.
                </span>
              )}
            </div>

            {isRegister && (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-confirm-password"
                  className="text-sm font-semibold text-[#FFEFF2]"
                >
                  Confirmar contraseña
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  className="w-full bg-[#15182C] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-4 py-3 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5] focus:border-[#00F0B5]"
                />
              </div>
            )}

            {isRegister && (
              <div className="p-3.5 rounded-2xl bg-[#15182C]/90 border border-[#44475A]/60 flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-bold text-[#FFEFF2] uppercase tracking-wide inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#00F0B5]" aria-hidden="true" />
                    <span>Edad del titular (Registro individual)</span>
                  </span>
                  <p className="text-[11px] text-[#A8AAC0]">
                    Si eres menor de 18 años debes ingresar los datos de tu padre, madre o representante legal.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsMinor(false)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      !isMinor
                        ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                        : 'bg-[#0F1224] border-[#44475A]/60 text-[#A8AAC0] hover:text-[#FFEFF2]'
                    }`}
                  >
                    18 años o más
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMinor(true)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                      isMinor
                        ? 'bg-[#00F0B5] border-[#00F0B5] text-[#05291E]'
                        : 'bg-[#0F1224] border-[#44475A]/60 text-[#A8AAC0] hover:text-[#FFEFF2]'
                    }`}
                  >
                    Menor de 18 años
                  </button>
                </div>

                {isMinor && (
                  <div className="pt-2 border-t border-white/10 flex flex-col gap-2.5">
                    <p className="text-xs font-bold text-[#00F0B5]">
                      Datos del padre, madre o representante legal
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="guardian-first-name"
                          className="text-xs font-semibold text-[#FFEFF2]"
                        >
                          Nombre
                        </label>
                        <input
                          id="guardian-first-name"
                          type="text"
                          required={isMinor}
                          maxLength={50}
                          value={guardianFirstName}
                          onChange={(e) => setGuardianFirstName(e.target.value)}
                          placeholder="Nombre del representante"
                          className="w-full bg-[#0F1224] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5] focus:border-[#00F0B5]"
                        />
                      </div>

                      <div className="flex flex-col gap-1">
                        <label
                          htmlFor="guardian-last-name"
                          className="text-xs font-semibold text-[#FFEFF2]"
                        >
                          Apellido
                        </label>
                        <input
                          id="guardian-last-name"
                          type="text"
                          required={isMinor}
                          maxLength={50}
                          value={guardianLastName}
                          onChange={(e) => setGuardianLastName(e.target.value)}
                          placeholder="Apellido del representante"
                          className="w-full bg-[#0F1224] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5] focus:border-[#00F0B5]"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="guardian-id-number"
                        className="text-xs font-semibold text-[#FFEFF2]"
                      >
                        Cédula del representante legal
                      </label>
                      <input
                        id="guardian-id-number"
                        type="text"
                        required={isMinor}
                        maxLength={30}
                        value={guardianIdNumber}
                        onChange={(e) => setGuardianIdNumber(e.target.value)}
                        placeholder="Ej. V-12345678 o número de documento"
                        className="w-full bg-[#0F1224] text-[#FFEFF2] placeholder:text-[#A8AAC0] border border-[#44475A]/60 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00F0B5] focus:border-[#00F0B5]"
                      />
                    </div>

                    <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={guardianConsent}
                        onChange={(e) => setGuardianConsent(e.target.checked)}
                        className="mt-0.5 accent-[#00F0B5] w-4 h-4 shrink-0"
                      />
                      <span className="text-[11px] leading-relaxed text-[#E2E4FC]">
                        Autorizo expresamente como padre, madre o representante legal la creación de esta cuenta individual para un menor de 18 años.
                      </span>
                    </label>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#AB1C69] text-[#FFEFF2] text-sm font-semibold hover:bg-[#FF6DAF] hover:text-[#4B002A] transition-colors active:scale-[0.98] disabled:opacity-60"
            >
              <span>
                {loading
                  ? 'Procesando...'
                  : isRegister
                  ? 'Crear cuenta'
                  : 'Entrar'}
              </span>
            </button>

            {isRegister && (
              <p className="text-xs text-[#A8AAC0] text-center">
                Al registrarte aceptas los{' '}
                <button
                  type="button"
                  onClick={() => setShowTerms(true)}
                  className="font-semibold text-[#00F0B5] hover:underline"
                >
                  Términos de Uso y Privacidad
                </button>{' '}
                de Viroklipz.
              </p>
            )}
          </form>
        </div>
      </main>

      <footer className="max-w-md w-full mx-auto flex items-center justify-center gap-2 text-sm text-[#A8AAC0] pt-2 shrink-0">
        <span>{isRegister ? '¿Ya tienes cuenta?' : '¿Aún no tienes cuenta?'}</span>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setConfirmPassword('');
            onSwitchMode(isRegister ? 'login' : 'register');
          }}
          className="font-semibold text-[#00F0B5] hover:underline py-1"
        >
          {isRegister ? 'Iniciar sesión' : 'Crear cuenta'}
        </button>
      </footer>
    </div>
  );
};
