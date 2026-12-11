'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserPlus,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useFinance } from '@/context/FinanceContext';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS } from './ui';

export function LoginScreen() {
  const { theme, toggleTheme } = useTheme();
  const {
    user,
    authStatus,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendVerificationEmail,
    refreshAuthUser,
    sendPasswordReset,
    logout,
  } = useFinance();

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha no login com Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (mode === 'register') {
        await signUpWithEmail(name, email, password);
        setInfo('Conta criada! Enviamos um link de verificação para o seu e-mail.');
      } else {
        await sendPasswordReset(email);
        setInfo('Enviamos um e-mail com o link para redefinir sua senha.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao autenticar.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerification = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const verified = await refreshAuthUser();
      if (!verified) {
        setError('Seu e-mail ainda não apareceu como confirmado. Clique no link enviado na sua caixa de entrada (ou spam) e tente novamente.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao verificar status.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await sendVerificationEmail();
      setInfo('Novo link de confirmação enviado para o seu e-mail!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao reenviar link.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-zinc-50 dark:bg-[#090c0b] text-zinc-950 dark:text-white px-4 py-8">
      {/* Topo discreto com alternador de tema */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#064E3B] to-[#10B981] text-white font-black text-base shadow-sm">
            V
          </div>
          <div>
            <span className="block text-sm font-extrabold tracking-tight">VerdeCaixa</span>
            <span className="block text-[10px] font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Cofre Familiar Protegido
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111513] p-2 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition cursor-pointer"
          aria-label="Alternar tema"
          title="Alternar tema claro/escuro"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      {/* Card principal */}
      <main className="mx-auto my-8 w-full max-w-md">
        <div className="rounded-2xl border border-zinc-200/90 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-6 sm:p-7 shadow-xl">
          {authStatus === 'loading' ? (
            <div className="py-12 text-center space-y-3">
              <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-emerald-600/25 border-t-emerald-600" />
              <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-300">
                Verificando acesso seguro...
              </p>
            </div>
          ) : authStatus === 'unauthorized' ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/15 text-red-600 dark:text-red-400">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold">Acesso Restrito</h1>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  O e-mail <strong className="text-zinc-900 dark:text-zinc-100">{user?.email}</strong> não está
                  autorizado a acessar este painel financeiro familiar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className={`${BTN_PRIMARY} w-full`}
              >
                <LogOut className="h-4 w-4" />
                Trocar de Conta
              </button>
            </div>
          ) : authStatus === 'unverified' ? (
            <div className="space-y-5">
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                  <Mail className="h-6 w-6" />
                </div>
                <h1 className="mt-3 text-lg font-extrabold">Confirme seu e-mail</h1>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Para proteger seus dados financeiros, enviamos um link de confirmação para{' '}
                  <strong className="text-zinc-900 dark:text-zinc-100">{user?.email}</strong>.
                  Abra o e-mail, clique no link e volte aqui.
                </p>
              </div>

              {info ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                  {info}
                </div>
              ) : null}

              {error ? (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
                  {error}
                </div>
              ) : null}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleCheckVerification}
                  disabled={loading}
                  className={`${BTN_PRIMARY} w-full`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Já confirmei meu e-mail — Entrar
                </button>
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={loading}
                  className={`${BTN_SECONDARY} w-full`}
                >
                  <RefreshCw className="h-4 w-4" />
                  Reenviar e-mail de confirmação
                </button>
                <button
                  type="button"
                  onClick={() => logout()}
                  className="w-full py-2 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  Sair e entrar com Google (verificação imediata)
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/20 bg-emerald-950/5 dark:bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Acesso privado • Sincronização em nuvem
                </div>
                <h1 className="mt-3 text-xl font-extrabold tracking-tight">
                  {mode === 'login'
                    ? 'Entrar no VerdeCaixa'
                    : mode === 'register'
                    ? 'Criar Senha (Primeiro Acesso)'
                    : 'Redefinir Senha'}
                </h1>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {mode === 'login'
                    ? 'Entre com sua conta Google ou e-mail e senha autorizados.'
                    : mode === 'register'
                    ? 'Defina uma senha para um dos e-mails autorizados da família.'
                    : 'Enviaremos um link de redefinição para o seu e-mail autorizado.'}
                </p>
              </div>

              {mode !== 'reset' ? (
                <>
                  <button
                    type="button"
                    onClick={handleGoogle}
                    disabled={loading}
                    className={`${BTN_SECONDARY} w-full py-2.5 font-semibold`}
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    Continuar com Google (recomendado)
                  </button>

                  <div className="relative flex items-center justify-center">
                    <span className="w-full border-t border-zinc-200 dark:border-zinc-800" />
                    <span className="whitespace-nowrap bg-white dark:bg-[#111513] px-3 text-[11px] uppercase tracking-wider text-zinc-400">
                      ou usuário e senha
                    </span>
                    <span className="w-full border-t border-zinc-200 dark:border-zinc-800" />
                  </div>
                </>
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'register' ? (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      Seu nome
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: Ricardo ou Ana"
                      className={INPUT_CLASS}
                    />
                  </div>
                ) : null}

                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seuemail@gmail.com"
                      className={`${INPUT_CLASS} pl-10`}
                    />
                  </div>
                </div>

                {mode !== 'reset' ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Senha
                      </label>
                      {mode === 'login' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setError(null);
                            setInfo(null);
                          }}
                          className="text-[11px] font-medium text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Esqueci minha senha
                        </button>
                      ) : null}
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres"
                        className={`${INPUT_CLASS} pl-10`}
                      />
                    </div>
                  </div>
                ) : null}

                {info ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                    {info}
                  </div>
                ) : null}

                {error ? (
                  <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300">
                    {error}
                  </div>
                ) : null}

                <button type="submit" disabled={loading} className={`${BTN_PRIMARY} w-full py-2.5`}>
                  {mode === 'login' ? (
                    <>
                      <LogIn className="h-4 w-4" /> Entrar
                    </>
                  ) : mode === 'register' ? (
                    <>
                      <UserPlus className="h-4 w-4" /> Criar Senha
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" /> Enviar Link de Redefinição
                    </>
                  )}
                </button>
              </form>

              <div className="pt-1 text-center text-xs">
                {mode === 'login' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                      setInfo(null);
                    }}
                    className="font-medium text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Primeiro acesso com senha? Criar agora
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setInfo(null);
                    }}
                    className="font-medium text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Voltar para o login
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="mx-auto w-full max-w-md text-center text-[11px] text-zinc-400">
        Protegido por Firebase Auth + regras restritas do Firestore
      </footer>
    </div>
  );
}
