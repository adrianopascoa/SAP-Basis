import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { AuthRoute, RegisterFormData, RegisterFormErrors } from '../../types/auth';
import {
  ALLOWED_EMAIL_DOMAIN_ERROR,
  evaluatePasswordStrength,
  isAllowedCorporateEmail,
  isValidEmail,
} from '../../utils/authValidation';
import { supabase } from '../../lib/supabase';

interface RegisterViewProps {
  onNavigate: (route: AuthRoute) => void;
  onRegisterSuccess: (email: string, hasSession: boolean) => void;
}

export const RegisterView: React.FC<RegisterViewProps> = ({
  onNavigate,
  onRegisterSuccess,
}) => {
  const [formData, setFormData] = useState<RegisterFormData>({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });
  const [errors, setErrors] = useState<RegisterFormErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (field: keyof RegisterFormData) => (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const value = field === 'acceptTerms' ? e.target.checked : e.target.value;
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined, general: undefined }));
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const newErrors: RegisterFormErrors = {};
    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Informe seu nome completo.';
    }

    if (!formData.email.trim()) {
      newErrors.email = 'O e-mail corporativo é obrigatório.';
    } else if (!isValidEmail(formData.email)) {
      newErrors.email = 'Digite um formato de e-mail corporativo válido.';
    } else if (!isAllowedCorporateEmail(formData.email)) {
      newErrors.email = ALLOWED_EMAIL_DOMAIN_ERROR;
    }

    const strengthEval = evaluatePasswordStrength(formData.password);
    if (!formData.password) {
      newErrors.password = 'A senha é obrigatória.';
    } else if (!strengthEval.hasMinLength || !strengthEval.hasNumber || !strengthEval.hasSpecialChar) {
      newErrors.password =
        'Use no mínimo 8 caracteres, com pelo menos 1 número e 1 caractere especial.';
    }

    if (!formData.confirmPassword) {
      newErrors.confirmPassword = 'Confirme sua senha.';
    } else if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = 'As senhas não coincidem.';
    }

    if (!formData.acceptTerms) {
      newErrors.acceptTerms = 'Você deve aceitar os Termos de Uso e Política de Privacidade.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      const emailRedirectTo = `${window.location.origin}/login`;
      const { data, error } = await supabase.auth.signUp({
        email: formData.email.trim(),
        password: formData.password,
        options: {
          emailRedirectTo,
          data: {
            full_name: formData.fullName.trim(),
          },
        },
      });

      if (error) {
        let message = 'Não foi possível concluir o cadastro.';
        if (
          error.message.includes('User already registered') ||
          error.message.includes('already exists')
        ) {
          message = 'Este e-mail já está cadastrado. Tente entrar ou recuperar sua senha.';
        } else if (error.message.includes('Password should be at least')) {
          message = 'A senha deve conter no mínimo 8 caracteres.';
        } else if (
          error.message.toLowerCase().includes('@softtek.com') ||
          error.status === 403
        ) {
          message = ALLOWED_EMAIL_DOMAIN_ERROR;
        } else if (error.message.includes('Too many requests') || error.status === 429) {
          message = 'Muitas tentativas consecutivas. Aguarde alguns instantes.';
        } else if (error.message) {
          message = error.message;
        }
        setErrors({ general: message });
        return;
      }

      // Se retornou sessão ativa imediata, entra direto; se não, requer confirmação de e-mail
      const hasSession = !!data.session;
      onRegisterSuccess(formData.email.trim(), hasSession);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Falha ao realizar cadastro. Tente novamente.';
      setErrors({ general: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full bg-white dark:bg-[#111927] rounded-xl p-4 sm:p-5 shadow-surface-card border border-[#CBD5E1] dark:border-[#233046]">
      {/* Header Titles */}
      <div className="text-center mb-3">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          Crie sua conta
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
          Crie seu acesso corporativo para o BasisNote e ferramentas SAP
        </p>
      </div>

      {/* Segmented Tab Switcher */}
      <div
        className="bg-slate-100 dark:bg-[#1C273A] p-1 rounded-lg flex items-center mb-3 select-none"
        role="tablist"
        aria-label="Opções de acesso"
      >
        <button
          type="button"
          role="tab"
          aria-selected="false"
          onClick={() => onNavigate('login')}
          disabled={isSubmitting}
          className="flex-1 py-1.5 text-center text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition duration-150 cursor-pointer disabled:opacity-50"
        >
          Entrar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected="true"
          className="flex-1 py-1.5 text-center text-xs sm:text-sm font-semibold rounded-md bg-white dark:bg-[#111927] text-slate-800 dark:text-slate-100 shadow-sm border border-black/5 dark:border-[#233046] transition duration-150"
        >
          Cadastrar
        </button>
      </div>

      {errors.general && (
        <div className="mb-3 p-2.5 rounded-lg bg-red-50 dark:bg-rose-500/15 border border-red-200 dark:border-rose-500/35 text-red-600 dark:text-rose-300 text-xs">
          {errors.general}
        </div>
      )}

      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="space-y-2" noValidate>
        {/* Full Name */}
        <div>
          <label
            htmlFor="reg-fullname"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-0.5 ml-0.5"
          >
            Nome completo
          </label>
          <input
            id="reg-fullname"
            type="text"
            autoComplete="name"
            placeholder="Seu nome completo"
            value={formData.fullName}
            onChange={handleChange('fullName')}
            disabled={isSubmitting}
            className={`w-full px-3 py-1.5 sm:py-2 bg-[#EBF3FF] dark:bg-[#17263E] border rounded-lg text-slate-800 dark:text-slate-100 text-sm font-normal focus:bg-white dark:focus:bg-[#162133] focus:ring-2 focus:ring-[#2563EB] transition-all outline-none placeholder:text-slate-400 disabled:opacity-60 ${
              errors.fullName ? 'border-red-400 focus:ring-red-400' : 'border-transparent'
            }`}
          />
          {errors.fullName && (
            <p className="mt-0.5 text-xs text-red-500 dark:text-rose-400 font-medium ml-1">{errors.fullName}</p>
          )}
        </div>

        {/* Corporate Email */}
        <div>
          <label
            htmlFor="reg-email"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-0.5 ml-0.5"
          >
            Email corporativo
          </label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            placeholder="seu.nome@softtek.com"
            value={formData.email}
            onChange={handleChange('email')}
            disabled={isSubmitting}
            className={`w-full px-3 py-1.5 sm:py-2 bg-[#EBF3FF] dark:bg-[#17263E] border rounded-lg text-slate-800 dark:text-slate-100 text-sm font-normal focus:bg-white dark:focus:bg-[#162133] focus:ring-2 focus:ring-[#2563EB] transition-all outline-none placeholder:text-slate-400 disabled:opacity-60 ${
              errors.email ? 'border-red-400 focus:ring-red-400' : 'border-transparent'
            }`}
          />
          {errors.email && (
            <p className="mt-0.5 text-xs text-red-500 dark:text-rose-400 font-medium ml-1">{errors.email}</p>
          )}
        </div>

        {/* Password */}
        <div>
          <label
            htmlFor="reg-password"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-0.5 ml-0.5"
          >
            Senha
          </label>
          <div className="relative">
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              value={formData.password}
              onChange={handleChange('password')}
              disabled={isSubmitting}
              className={`w-full px-3 py-1.5 sm:py-2 pr-10 bg-[#EBF3FF] dark:bg-[#17263E] border rounded-lg text-slate-800 dark:text-slate-100 text-sm font-normal focus:bg-white dark:focus:bg-[#162133] focus:ring-2 focus:ring-[#2563EB] transition-all outline-none placeholder:text-slate-400 disabled:opacity-60 ${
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
            <p className="mt-0.5 text-xs text-red-500 dark:text-rose-400 font-medium ml-1">{errors.password}</p>
          )}
        </div>

        {/* Confirm Password */}
        <div>
          <label
            htmlFor="reg-confirm-password"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-0.5 ml-0.5"
          >
            Confirmar senha
          </label>
          <div className="relative">
            <input
              id="reg-confirm-password"
              type={showConfirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repita sua senha"
              value={formData.confirmPassword}
              onChange={handleChange('confirmPassword')}
              disabled={isSubmitting}
              className={`w-full px-3 py-1.5 sm:py-2 pr-10 bg-[#EBF3FF] dark:bg-[#17263E] border rounded-lg text-slate-800 dark:text-slate-100 text-sm font-normal focus:bg-white dark:focus:bg-[#162133] focus:ring-2 focus:ring-[#2563EB] transition-all outline-none placeholder:text-slate-400 disabled:opacity-60 ${
                errors.confirmPassword
                  ? 'border-red-400 focus:ring-red-400'
                  : 'border-transparent'
              }`}
            />
            <button
              type="button"
              aria-label={showConfirmPassword ? 'Ocultar senha' : 'Exibir senha'}
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              disabled={isSubmitting}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
            >
              {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p className="mt-0.5 text-xs text-red-500 dark:text-rose-400 font-medium ml-1">
              {errors.confirmPassword}
            </p>
          )}
        </div>

        {/* Terms Checkbox */}
        <div className="pt-0.5">
          <div className="flex items-start">
            <div className="flex items-center h-5">
              <input
                id="terms-checkbox"
                type="checkbox"
                checked={formData.acceptTerms}
                onChange={handleChange('acceptTerms')}
                disabled={isSubmitting}
                className="h-4 w-4 text-[#2563EB] focus:ring-[#2563EB] border-slate-300 dark:border-[#334155] rounded cursor-pointer transition-colors disabled:opacity-60"
              />
            </div>
            <div className="ml-2.5 text-xs">
              <label htmlFor="terms-checkbox" className="text-slate-500 dark:text-slate-400 cursor-pointer leading-tight">
                Concordo com os{' '}
                <span className="text-[#2563EB] dark:text-[#60A5FA] hover:underline font-medium">Termos de Uso</span>{' '}
                e{' '}
                <span className="text-[#2563EB] dark:text-[#60A5FA] hover:underline font-medium">
                  Política de Privacidade
                </span>
                .
              </label>
            </div>
          </div>
          {errors.acceptTerms && (
            <p className="mt-0.5 text-xs text-red-500 dark:text-rose-400 font-medium ml-1">{errors.acceptTerms}</p>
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
                <span>Cadastrando...</span>
              </>
            ) : (
              <span>Cadastrar</span>
            )}
          </button>
        </div>
      </form>

      {/* Footer Link */}
      <div className="mt-3 text-center">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Já tem uma conta?{' '}
          <button
            type="button"
            onClick={() => onNavigate('login')}
            disabled={isSubmitting}
            className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:text-[#1D4ED8] dark:hover:text-[#93C5FD] hover:underline ml-1 cursor-pointer disabled:opacity-50"
          >
            Entrar
          </button>
        </p>
      </div>
    </div>
  );
};
