import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Info, Mail, AtSign, ExternalLink } from 'lucide-react';
import { AuthRoute } from '../../types/auth';
import { supabase } from '../../lib/supabase';
import { isValidEmail } from '../../utils/authValidation';

interface EmailSentViewProps {
  onNavigate: (route: AuthRoute) => void;
  recoveryEmail?: string;
  onResendLink?: (email: string) => void;
}

export const EmailSentView: React.FC<EmailSentViewProps> = ({
  onNavigate,
  recoveryEmail = '',
  onResendLink,
}) => {
  const [countdown, setCountdown] = useState<number>(54);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleResend = async () => {
    if (countdown > 0 || isResending) return;

    setIsResending(true);
    setResendNotice(null);

    try {
      const redirectTo = `${window.location.origin}/redefinir-senha`;
      const { error } = await supabase.auth.resetPasswordForEmail(recoveryEmail, {
        redirectTo,
      });

      if (error) {
        setResendNotice(`Erro ao reenviar: ${error.message}`);
      } else {
        setCountdown(60);
        setResendNotice('Link de recuperação reenviado com sucesso! Verifique seu e-mail.');
        if (onResendLink) {
          onResendLink(recoveryEmail);
        }
      }
    } catch {
      setResendNotice('Falha ao reenviar o link. Tente novamente mais tarde.');
    } finally {
      setIsResending(false);
      setTimeout(() => {
        setResendNotice(null);
      }, 5000);
    }
  };

  const formattedCountdown = `(00:${String(countdown).padStart(2, '0')})`;

  return (
    <div className="w-full bg-white dark:bg-[#111927] rounded-xl p-4 sm:p-5 shadow-surface-card border border-[#CBD5E1] dark:border-[#233046] flex flex-col relative">
      {/* Sub-header: Back Arrow and Status Badge */}
      <div className="flex items-center justify-between w-full mb-2.5">
        <button
          type="button"
          aria-label="Voltar para tela de recuperação"
          onClick={() => onNavigate('recuperar-senha')}
          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#1C273A] hover:bg-slate-200 dark:hover:bg-[#1E2E4A] flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors focus:outline-none focus:ring-2 focus:ring-[#2563EB] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-[#17263E] text-[#2563EB] dark:text-[#7CC4FF] border border-transparent dark:border-[#27416B] tracking-wide">
          E-mail enviado
        </span>
      </div>

      {/* Success Visual Graphic Container */}
      <div className="flex justify-center items-center my-1.5 relative">
        <div className="absolute w-14 h-14 rounded-full bg-blue-400 blur-xl opacity-30 animate-pulse" />
        <div className="relative w-14 h-14 rounded-full bg-gradient-to-tr from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
          <Mail className="w-7 h-7 text-white" strokeWidth={1.8} />
          {/* Small Success Check Dot */}
          <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-500 border-2 border-white dark:border-[#111927] flex items-center justify-center shadow-sm">
            <Check className="w-3 h-3 text-white" strokeWidth={3} />
          </div>
        </div>
      </div>

      {/* Informational Text Section */}
      <div className="text-center mt-1.5 mb-3">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          E-mail enviado!
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-xs leading-snug mt-1">
          Enviamos as instruções e o link de acesso para redefinir sua senha para:
        </p>

        {/* Corporate Email Badge */}
        {recoveryEmail && (
          <div className="inline-flex items-center justify-center mt-2 px-3 py-1 rounded-lg bg-blue-50/90 dark:bg-[#17263E] border border-blue-100 dark:border-[#27416B] text-blue-700 dark:text-[#7CC4FF] font-semibold text-xs break-all tracking-tight max-w-full">
            <AtSign className="w-3.5 h-3.5 mr-1.5 text-[#2563EB] dark:text-[#60A5FA] shrink-0" />
            <span>{recoveryEmail}</span>
          </div>
        )}
      </div>

      {resendNotice && (
        <div className="mb-3 p-2 rounded-lg bg-blue-50 dark:bg-[#17263E] border border-blue-200 dark:border-[#27416B] text-blue-700 dark:text-[#7CC4FF] text-xs text-center font-medium">
          {resendNotice}
        </div>
      )}

      {/* Advisory Box */}
      <div className="bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-[#233046] rounded-lg p-2.5 flex items-start gap-2 text-left mb-3.5">
        <Info className="w-4 h-4 text-slate-400 dark:text-slate-400 mt-0.5 shrink-0" />
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
          Não recebeu o e-mail? Verifique sua pasta de spam ou lixo eletrônico. O link expira em{' '}
          <span className="font-semibold text-slate-700 dark:text-slate-200">30 minutos</span>.
        </p>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col gap-2">
        {/* Open Email Client Action */}
        <a
          href={isValidEmail(recoveryEmail) ? `mailto:${encodeURIComponent(recoveryEmail.trim())}` : 'mailto:'}
          className="w-full h-10 bg-[#0F62FE] hover:bg-[#0043CE] active:scale-[0.99] transition-all rounded-lg text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-blue-500/20 cursor-pointer"
        >
          <span>Abrir aplicativo de e-mail</span>
          <ArrowRight className="w-4 h-4" />
        </a>

        {/* Development Shortcut (only in DEV mode) */}
        {import.meta.env.DEV && (
          <button
            type="button"
            onClick={() => onNavigate('redefinir-senha')}
            className="w-full py-1.5 px-3 bg-slate-100 dark:bg-[#1C273A] hover:bg-slate-200 dark:hover:bg-[#1E2E4A] text-slate-600 dark:text-slate-300 text-xs font-medium rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 border border-dashed border-slate-300 dark:border-[#334155]"
            title="Atalho visível apenas durante o desenvolvimento local"
          >
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
            <span>Testar tela de redefinição (Ambiente Dev)</span>
          </button>
        )}

        {/* Resend Link Button */}
        <button
          type="button"
          disabled={countdown > 0 || isResending}
          onClick={handleResend}
          className="w-full py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-80 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          {isResending ? (
            <span className="text-blue-600 dark:text-[#60A5FA]">Reenviando link...</span>
          ) : (
            <>
              <span>Não recebeu?</span>
              <span className={`text-[#2563EB] dark:text-[#60A5FA] ${countdown === 0 ? 'hover:underline font-bold' : ''}`}>
                Reenviar link
              </span>
              {countdown > 0 && (
                <span className="text-slate-400 dark:text-slate-500 font-normal">{formattedCountdown}</span>
              )}
            </>
          )}
        </button>
      </div>

      {/* Card Footer Link */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-[#233046] text-center text-xs text-slate-500 dark:text-slate-400 font-medium">
        Lembrou sua senha?
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="font-bold text-[#2563EB] dark:text-[#60A5FA] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] hover:underline ml-1 cursor-pointer"
        >
          Entrar
        </button>
      </div>
    </div>
  );
};
