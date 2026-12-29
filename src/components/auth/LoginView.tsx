import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { AuthRoute, LoginFormData, LoginFormErrors } from '../../types/auth';
import {
  ALLOWED_EMAIL_DOMAIN_ERROR,
  isAllowedCorporateEmail,
  isValidEmail,
} from '../../utils/authValidation';
import { supabase } from '../../lib/supabase';

interface LoginViewProps {
  onNavigate: (route: AuthRoute) => void;
  onLoginSuccess: (email: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onNavigate, onLoginSuccess }) => {
  const [formData, setFormData] = useState<LoginFormData>({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<LoginFormErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (field: keyof LoginFormData) => (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined, general: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const newErrors: LoginFormErrors = {};
    if (!formData.email.trim()) {
      newErrors.email = 'O e-mail é obrigatório.';
    } else if (!isValidEmail(formData.email)) {
      newErrors.email = 'Digite um formato de e-mail corporativo válido.';
    } else if (!isAllowedCorporateEmail(formData.email)) {
      newErrors.email = ALLOWED_EMAIL_DOMAIN_ERROR;
    }

    if (!formData.password) {
      newErrors.password = 'A senha é obrigatória.';
    } else if (formData.password.length < 6) {
      newErrors.password = 'A senha deve conter no mínimo 6 caracteres.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: formData.email.trim(),
        password: formData.password,
      });

      if (error) {
        let message = 'Falha na autenticação. Verifique suas credenciais.';
        if (
          error.message.includes('Invalid login credentials') ||
          error.message.includes('invalid_credentials')
        ) {
          message = 'E-mail ou senha incorretos. Verifique suas credenciais.';
        } else if (error.message.includes('Email not confirmed')) {
          message = 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.';
        } else if (error.message.includes('Too many requests') || error.status === 429) {
          message = 'Muitas tentativas consecutivas. Aguarde alguns instantes e tente novamente.';
        } else if (error.message) {
          message = error.message;
        }
        setErrors({ general: message });
        return;
      }

      if (data.user) {
        const userEmail = data.user.email || formData.email.trim();
        if (!isAllowedCorporateEmail(userEmail)) {
          await supabase.auth.signOut();
          setErrors({ general: ALLOWED_EMAIL_DOMAIN_ERROR });
          return;
        }
        onLoginSuccess(userEmail);
      }
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : 'Falha na autenticação. Tente novamente.';
      setErrors({ general: errorMessage });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full bg-white dark:bg-[#111927] rounded-xl p-4 sm:p-5 shadow-surface-card border border-[#CBD5E1] dark:border-[#233046]">
      {/* Card Header Titles */}
      <div className="text-center mb-3.5">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          Acesse sua conta
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          Entre com seu e-mail corporativo
        </p>
      </div>

      {/* Segmented Tab Switcher (Entrar / Cadastrar) */}
      <div
        className="bg-slate-100 dark:bg-[#1C273A] p-1 rounded-lg flex items-center mb-3.5 select-none"
        role="tablist"
        aria-label="Opções de acesso"
      >
        <button
          type="button"
          role="tab"
          aria-selected="true"
          className="flex-1 py-1.5 text-center text-xs sm:text-sm font-semibold rounded-md bg-white dark:bg-[#111927] text-slate-800 dark:text-slate-100 shadow-sm transition duration-150"
        >
          Entrar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="false"
          onClick={() => onNavigate('cadastro')}
          className="flex-1 py-1.5 text-center text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition duration-150 cursor-pointer"
        >
          Cadastrar
        </button>
      </div>

      {errors.general && (
        <div className="mb-3 p-2.5 rounded-lg bg-red-50 dark:bg-rose-500/15 border border-red-200 dark:border-rose-500/35 text-red-600 dark:text-rose-300 text-xs">
          {errors.general}
        </div>
      )}

      {/* Login Form */}
      <form onSubmit={handleSubmit} className="space-y-2.5" noValidate>
        {/* Email Field */}
        <div>
          <label
            htmlFor="login-email"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 ml-0.5"
          >
            Email
          </label>
          <div className="relative">
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="seu.nome@softtek.com"
              value={formData.email}
              onChange={handleChange('email')}
              disabled={isSubmitting}
              className={`w-full px-3 py-2 bg-[#EBF3FF] dark:bg-[#17263E] border rounded-lg text-slate-800 dark:text-slate-100 text-sm font-normal focus:bg-white dark:focus:bg-[#162133] focus:ring-2 focus:ring-[#2563EB] transition-all outline-none placeholder:text-slate-400 disabled:opacity-60 ${
                errors.email ? 'border-red-400 focus:ring-red-400' : 'border-transparent'
              }`}
            />
          </div>
          {errors.email && (
            <p className="mt-1 text-xs text-red-500 dark:text-rose-400 font-medium ml-1">{errors.email}</p>
          )}
        </div>

        {/* Password Field */}
        <div>
          <label
            htmlFor="login-password"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 ml-0.5"
          >
            Senha
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="••••••••"
              value={formData.password}
              onChange={handleChange('password')}
              disabled={isSubmitting}
              className={`w-full px-3 py-2 pr-10 bg-[#EBF3FF] dark:bg-[#17263E] border rounded-lg text-slate-800 dark:text-slate-100 text-sm font-normal focus:bg-white dark:focus:bg-[#162133] focus:ring-2 focus:ring-[#2563EB] transition-all outline-none placeholder:text-slate-400 disabled:opacity-60 ${
                errors.password ? 'border-red-400 focus:ring-red-400' : 'border-transparent'
              }`}
            />
            <button
              type="button"
              aria-label={showPassword ? 'Ocultar senha' : 'Exibir senha'}
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={isSubmitting}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-500 dark:text-rose-400 font-medium ml-1">{errors.password}</p>
          )}
        </div>

        {/* Submit Button */}
        <div className="pt-1">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 bg-[#0F62FE] hover:bg-[#0043CE] active:bg-[#003865] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-lg shadow-md shadow-blue-500/20 transition duration-150 ease-in-out cursor-pointer flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Entrando...</span>
              </>
            ) : (
              <span>Entrar</span>
            )}
          </button>
        </div>

        {/* Forgot Password Link */}
        <div className="pt-0.5 text-center">
          <button
            type="button"
            onClick={() => onNavigate('recuperar-senha')}
            disabled={isSubmitting}
            className="text-xs sm:text-sm font-medium text-[#2563EB] dark:text-[#60A5FA] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] hover:underline transition cursor-pointer disabled:opacity-50"
          >
            Esqueceu sua senha?
          </button>
        </div>
      </form>
    </div>
  );
};
