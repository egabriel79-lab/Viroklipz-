import React, { useState } from 'react';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';

interface TermsConditionsViewProps {
  onBack: () => void;
  backLabel?: string;
}

export const TermsConditionsView: React.FC<TermsConditionsViewProps> = ({
  onBack,
  backLabel = 'Menú',
}) => {
  const [activeDoc, setActiveDoc] = useState<'all' | 'terms' | 'privacy'>('all');

  const showTerms = activeDoc === 'all' || activeDoc === 'terms';
  const showPrivacy = activeDoc === 'all' || activeDoc === 'privacy';

  return (
    <div className="flex-1 flex flex-col min-h-full bg-[#070916] text-[#E2E4FC]">
      <header className="sticky top-0 z-10 bg-[#070916]/95 backdrop-blur-md border-b border-[#44475A]/40 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label={`Volver a ${backLabel}`}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#15182C] border border-[#44475A]/50 text-xs sm:text-sm font-semibold text-[#FFEFF2] hover:bg-[#1A1E34] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{backLabel}</span>
          </button>
          <div className="min-w-0 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#00F0B5] shrink-0" aria-hidden="true" />
            <h1 className="font-[Instrument_Sans] text-base sm:text-xl leading-tight font-bold text-[#FFEFF2] truncate">
              Términos de Uso y Privacidad
            </h1>
          </div>
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 flex items-center gap-2 overflow-x-auto">
        {(
          [
            { id: 'all', label: 'Ver todo' },
            { id: 'terms', label: 'Términos de Uso' },
            { id: 'privacy', label: 'Política de Privacidad' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveDoc(tab.id)}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              activeDoc === tab.id
                ? 'bg-[#00F0B5] text-[#052E24]'
                : 'bg-[#15182C] border border-[#44475A]/50 text-[#A8AAC0] hover:text-[#FFEFF2]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-16 flex flex-col gap-4 text-sm leading-relaxed">
        {showTerms && (
          <>
            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/45 flex flex-col gap-2">
              <h2 className="font-[Instrument_Sans] text-lg sm:text-xl font-bold text-[#FFEFF2]">
                TÉRMINOS DE USO DE VIROKLIPZ
              </h2>
              <p className="text-xs font-semibold text-[#00F0B5]">
                Última actualización: Diciembre 2026
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                1. Aceptación de los Términos
              </h3>
              <p className="text-[#E2E4FC]">
                Bienvenido a Viroklipz. Al acceder, registrarte o usar nuestra aplicación (la
                &quot;Plataforma&quot;), aceptas estar sujeto a estos Términos de Uso. Viroklipz es
                una red social de videos cortos y transmisiones en vivo, desarrollada y operada por
                un equipo de desarrollo tecnológico independiente. Si no estás de acuerdo con estos
                términos, no uses la Plataforma.
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                2. Elegibilidad y Registro
              </h3>
              <ul className="flex flex-col gap-2 text-[#A8AAC0]">
                <li>
                  - <strong className="text-[#FFEFF2]">Edad:</strong> Debes tener al menos 18 años
                  para crear una cuenta de forma independiente. Si eres menor de 18 años, solo
                  podrás registrarte si cuentas con la autorización expresa de tu padre, madre o
                  representante legal, cuyos datos deberán ser suministrados en el formulario de
                  registro.
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Seguridad:</strong> Eres responsable de
                  mantener la confidencialidad de tu contraseña. Viroklipz no se hace responsable por
                  accesos no autorizados derivados de tu negligencia.
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Nombres de usuario:</strong> Para evitar
                  suplantaciones, Viroklipz puede asignar un identificador numérico a tu nombre si
                  este ya está en uso.
                </li>
              </ul>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                3. Contenido del Usuario y Propiedad Intelectual
              </h3>
              <ul className="flex flex-col gap-2 text-[#A8AAC0]">
                <li>
                  - <strong className="text-[#FFEFF2]">Tu Contenido:</strong> Conservas todos los
                  derechos de propiedad intelectual sobre los videos, textos y audios que publiques.
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Licencia para Viroklipz:</strong> Al publicar
                  contenido, otorgas a Viroklipz una licencia mundial, gratuita y no exclusiva para
                  alojar, reproducir y mostrar tu contenido dentro de la Plataforma con el fin de
                  operar el servicio.
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Derechos de Autor:</strong> Queda
                  estrictamente prohibido subir material que infrinja los derechos de autor de
                  terceros. Viroklipz eliminará cualquier contenido reportado por infracción.
                </li>
              </ul>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                4. Conducta Prohibida
              </h3>
              <p className="text-[#A8AAC0]">
                No está permitido publicar contenido ilegal, violento, discriminatorio, de acoso,
                material de abuso infantil, desnudez no consentida, spam o malware. Viroklipz se
                reserva el derecho de suspender o eliminar cualquier cuenta que viole estas reglas
                sin previo aviso.
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                5. Monetización, Monedas y Regalos (VEX Pay)
              </h3>
              <ul className="flex flex-col gap-2 text-[#A8AAC0]">
                <li>
                  - <strong className="text-[#FFEFF2]">Monedas Virtuales:</strong> Viroklipz permite
                  la compra de monedas mediante pasarelas de pago (VEX Pay).
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Naturaleza de las Monedas:</strong> Las
                  monedas y regalos virtuales no tienen valor monetario real y no son reembolsables
                  en efectivo.
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Retiros:</strong> Los creadores podrán
                  solicitar el retiro de sus ganancias cumpliendo los requisitos mínimos. Cualquier
                  actividad fraudulenta (devoluciones de cargo, uso de tarjetas robadas) resultará
                  en el bloqueo permanente del saldo y la cuenta.
                </li>
              </ul>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                6. Limitación de Responsabilidad
              </h3>
              <p className="text-[#A8AAC0]">
                Viroklipz es una plataforma tecnológica en constante evolución. No nos hacemos
                responsables por interrupciones del servicio, fallos de conexión, pérdida de datos o
                el comportamiento de otros usuarios.
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                7. Ley Aplicable
              </h3>
              <p className="text-[#A8AAC0]">
                Estos términos se rigen por las leyes de la República Bolivariana de Venezuela, sin
                perjuicio de las protecciones que las leyes internacionales (como el RGPD) otorguen a
                los consumidores.
              </p>
            </section>
          </>
        )}

        {showPrivacy && (
          <>
            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#00F0B5]/35 flex flex-col gap-2.5 mt-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#00F0B5] shrink-0" aria-hidden="true" />
                <h2 className="font-[Instrument_Sans] text-lg sm:text-xl font-bold text-[#FFEFF2]">
                  POLÍTICA DE PRIVACIDAD DE VIROKLIPZ
                </h2>
              </div>
              <p className="text-xs font-semibold text-[#00F0B5]">
                Última actualización: Diciembre 2026
              </p>
              <p className="text-[#E2E4FC]">
                En Viroklipz, tu privacidad es fundamental. Esta política explica cómo recopilamos,
                usamos y protegemos tu información, cumpliendo con estándares internacionales
                (RGPD/CCPA) y las leyes venezolanas.
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                1. Información que Recopilamos
              </h3>
              <ul className="flex flex-col gap-2 text-[#A8AAC0]">
                <li>
                  - <strong className="text-[#FFEFF2]">Datos de Registro:</strong> Nombre, apellido,
                  país, edad, correo electrónico y contraseña.
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Datos del Perfil:</strong> Foto, descripción
                  y enlaces personales.
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Contenido:</strong> Videos, audios,
                  comentarios y mensajes de chat.
                </li>
                <li>
                  - <strong className="text-[#FFEFF2]">Transacciones:</strong> Registro de compras
                  de monedas virtuales (no almacenamos números de tarjetas ni claves bancarias, esto
                  lo maneja VEX Pay).
                </li>
              </ul>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                2. Almacenamiento Local y Cookies
              </h3>
              <p className="text-[#A8AAC0]">
                Viroklipz utiliza almacenamiento local del navegador (IndexedDB y Service Workers)
                para mantener tu preferencia de ahorro de datos, tu foto de perfil y los archivos
                multimedia en caché, permitiendo que la app funcione rápido sin consumir datos
                excesivos. Puedes borrar estos datos en cualquier momento desde los ajustes de tu
                dispositivo.
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                3. Cómo Usamos tu Información
              </h3>
              <ul className="flex flex-col gap-2 text-[#A8AAC0]">
                <li>- Para autenticar tu cuenta y permitirte publicar contenido.</li>
                <li>
                  - Para mostrar tu contenido a otros usuarios y permitir interacciones (likes,
                  regalos, mensajes).
                </li>
                <li>- Para personalizar el algoritmo del Feed principal según tus intereses.</li>
              </ul>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                4. Terceros y Transferencia de Datos
              </h3>
              <p className="text-[#A8AAC0]">
                Viroklipz utiliza proveedores en la nube para operar: Google Firebase (base de datos
                y autenticación), Mux (distribución de video) y VEX Pay (procesamiento de pagos).
                Tus datos pueden ser transferidos y almacenados en servidores seguros en Estados
                Unidos o Europa.
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                5. Menores de Edad
              </h3>
              <p className="text-[#A8AAC0]">
                No recopilamos datos de menores de 18 años sin el consentimiento de un representante
                legal. Si un tutor autoriza la creación de una cuenta, sus datos se almacenan de
                forma segura y aislada.
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                6. Tus Derechos
              </h3>
              <p className="text-[#A8AAC0]">
                Tienes derecho a acceder, rectificar o eliminar tu información. Puedes eliminar tu
                cuenta y todos tus videos en cualquier momento desde la opción &quot;Eliminar
                cuenta&quot; en tu perfil.
              </p>
            </section>

            <section className="p-5 rounded-2xl bg-[#0F1224] border border-[#44475A]/40 flex flex-col gap-2.5">
              <h3 className="font-[Instrument_Sans] text-base font-bold text-[#FFEFF2]">
                7. Seguridad de los Datos
              </h3>
              <p className="text-[#A8AAC0]">
                Utilizamos cifrado en tránsito (HTTPS) y reglas de seguridad en Firebase para
                garantizar que solo tú puedas modificar tu perfil y que nadie acceda a tus datos
                privados.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
