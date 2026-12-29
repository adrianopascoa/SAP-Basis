import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Info, Shield } from 'lucide-react';
import { AuthRoute, ForgotPasswordFormData, ForgotPasswordFormErrors } from '../../types/auth';
import {
  ALLOWED_EMAIL_DOMAIN_ERROR,
  isAllowedCorporateEmail,
  isValidEmail,
} from '../../utils/authValidation';
import { supabase } from '../../lib/supabase';

interface ForgotPasswordViewProps {
  onNavigate: (route: AuthRoute) => void;
  onRequestResetSuccess: (email: string) => void;
  initialEmail?: string;
}

export const ForgotPasswordView: React.FC<ForgotPasswordViewProps> = ({
  onNavigate,
  onRequestResetSuccess,
  initialEmail = '',
}) => {
  const [formData, setFormData] = useState<ForgotPasswordFormData>({
    email: initialEmail,
  });
  const [errors, setErrors] = useState<ForgotPasswordFormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ email: e.target.value });
    if (errors.email) {
      setErrors({});
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const newErrors: ForgotPasswordFormErrors = {};
    if (!formData.email.trim()) {
      newErrors.email = 'O e-mail corporativo é obrigatório.';
    } else if (!isValidEmail(formData.email)) {
      newErrors.email = 'Digite um e-mail válido para envio do link.';
    } else if (!isAllowedCorporateEmail(formData.email)) {
      newErrors.email = ALLOWED_EMAIL_DOMAIN_ERROR;
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      const redirectTo = `${window.location.origin}/redefinir-senha`;
      const { error } = await supabase.auth.resetPasswordForEmail(formData.email.trim(), {
        redirectTo,
      });

      if (error) {
        let message = 'Falha ao solicitar recuperação de senha.';
        if (error.message.includes('rate limit') || error.status === 429) {
          message = 'Muitas solicitações em sequência. Aguarde 60 segundos para tentar novamente.';
        } else if (error.message) {
          message = error.message;
        }
        setErrors({ general: message });
        return;
      }

      onRequestResetSuccess(formData.email.trim());
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Falha ao solicitar recuperação. Tente novamente.';
      setErrors({ general: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full bg-white dark:bg-[#111927] rounded-xl p-4 sm:p-5 shadow-surface-card border border-[#CBD5E1] dark:border-[#233046] flex flex-col relative">
      {/* Top Navigation within Card */}
      <div className="flex items-center justify-between mb-3">
        {/* Back Button */}
        <button
          type="button"
          aria-label="Voltar para a página anterior"
          onClick={() => onNavigate('login')}
          disabled={isSubmitting}
          className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#1C273A] hover:bg-slate-200 dark:hover:bg-[#1E2E4A] flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors focus:outline-none focus:ring-2 focus:ring-[#2563EB] cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {/* Security Badge */}
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 dark:bg-[#17263E] text-[#2563EB] dark:text-[#7CC4FF] border border-transparent dark:border-[#27416B]">
          <Shield className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#60A5FA]" />
          Segurança
        </span>
      </div>

      {/* Heading & Instructions */}
      <div className="text-center mb-3.5">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          Recuperar senha
        </h2>
        <p className="text-slate-500 dark:text-slate-400 text-xs mt-1 leading-snug px-1">
          Digite seu e-mail corporativo cadastrado e enviaremos um link com instruções para
          redefinir seu acesso.
        </p>
      </div>

      {errors.general && (
        <div className="mb-3 p-2.5 rounded-lg bg-red-50 dark:bg-rose-500/15 border border-red-200 dark:border-rose-500/35 text-red-600 dark:text-rose-300 text-xs">
          {errors.general}
        </div>
      )}

      {/* Recovery Form */}
      <form onSubmit={handleSubmit} className="space-y-2.5" noValidate>
        <div>
          <label
            htmlFor="recovery-email"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 tracking-tight mb-1 ml-0.5"
          >
            Email corporativo
          </label>
          <input
            id="recovery-email"
            type="email"
            autoComplete="email"
            placeholder="seu.nome@softtek.com"
            value={formData.email}
            onChange={handleChange}
            disabled={isSubmitting}
            className={`w-full px-3 py-2 bg-[#EEF4FE] dark:bg-[#17263E] border rounded-lg text-slate-800 dark:text-slate-100 text-sm font-normal focus:bg-white dark:focus:bg-[#162133] focus:ring-2 focus:ring-[#2563EB] transition-all outline-none placeholder:text-slate-400 disabled:opacity-60 ${
              errors.email ? 'border-red-400 focus:ring-red-400' : 'border-transparent'
            }`}
          />
          {errors.email && (
            <p className="mt-1 text-xs text-red-500 dark:text-rose-400 font-medium ml-1">{errors.email}</p>
          )}
        </div>

        {/* Primary Action Button */}
        <div className="pt-1">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 bg-[#0F62FE] hover:bg-[#0043CE] active:bg-[#003865] disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg shadow-md shadow-blue-500/20 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Enviando link...</span>
              </>
            ) : (
              <>
                <span>Enviar link de recuperação</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>

      {/* Security / Spam Advice Box */}
      <div className="mt-3.5 p-2.5 bg-slate-50 dark:bg-[#161F30] border border-slate-100 dark:border-[#233046] rounded-lg flex items-start gap-2">
        <Info className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
          Não se esqueça de verificar a caixa de spam ou lixo eletrônico caso o e-mail não
          apareça em alguns minutos.
        </p>
      </div>

      {/* Card Footer Link */}
      <div className="mt-3.5 text-center pt-1">
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
          Lembrou sua senha?{' '}
          <button
            type="button"
            onClick={() => onNavigate('login')}
            disabled={isSubmitting}
            className="text-[#2563EB] dark:text-[#60A5FA] font-bold hover:underline ml-1 cursor-pointer disabled:opacity-50"
          >
            Entrar
          </button>
        </p>
      </div>
    </div>
  );
};
