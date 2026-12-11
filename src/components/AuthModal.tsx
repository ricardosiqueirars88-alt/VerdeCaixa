'use client';

import React, { useState } from 'react';
import { Cloud, CloudOff, Lock, LogIn, Mail, UploadCloud, UserPlus, X } from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { BTN_PRIMARY, BTN_SECONDARY, INPUT_CLASS } from './ui';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const {
    user,
    firebaseReady,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    logout,
    syncLocalToCloud,
  } = useFinance();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(name, email, password);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao autenticar.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha no login com Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleUploadLocal = async () => {
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await syncLocalToCloud();
      setSuccessMsg('Dados locais enviados para sua nuvem Firebase com sucesso!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar dados.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#064E3B] text-white">
              {firebaseReady ? <Cloud className="h-4.5 w-4.5" /> : <CloudOff className="h-4.5 w-4.5" />}
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                {user ? 'Conta & Sincronização' : 'Entrar na Nuvem Firebase'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {user ? 'Sincronização em tempo real ativa' : 'Acesse no celular e computador'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {!firebaseReady ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
              <p className="font-semibold mb-1">Modo Visitante / Local ativo</p>
              <p className="text-xs leading-relaxed opacity-90">
                As variáveis de ambiente do Firebase (<code>NEXT_PUBLIC_FIREBASE_*</code>) ainda não
                foram conectadas neste deploy. Todos os seus dados estão sendo salvos com segurança
                neste navegador e podem ser exportados em Excel/CSV ou Backup JSON a qualquer momento.
              </p>
            </div>
            <button type="button" onClick={onClose} className={`${BTN_PRIMARY} w-full`}>
              Continuar no Modo Local
            </button>
          </div>
        ) : user ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-800/20 bg-emerald-950/5 dark:bg-emerald-950/30 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
                Conectado como
              </p>
              <p className="mt-1 font-semibold text-zinc-950 dark:text-white">
                {user.displayName || 'Usuário VerdeCaixa'}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{user.email}</p>
            </div>

            {successMsg ? (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300">
                {successMsg}
              </div>
            ) : null}

            {error ? (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleUploadLocal}
              disabled={loading}
              className={`${BTN_SECONDARY} w-full`}
            >
              <UploadCloud className="h-4 w-4" />
              Importar dados do modo local para a nuvem
            </button>

            <button
              type="button"
              onClick={async () => {
                await logout();
                onClose();
              }}
              className="w-full rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 text-red-600 dark:text-red-400 font-semibold py-2.5 text-sm transition cursor-pointer"
            >
              Sair da Conta (voltar ao modo local)
            </button>
          </div>
        ) : (
          <div className="space-y-4">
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
              Entrar com Google
            </button>

            <div className="relative flex items-center justify-center">
              <span className="w-full border-t border-zinc-200 dark:border-zinc-800" />
              <span className="bg-white dark:bg-[#111513] px-3 text-[11px] uppercase tracking-wider text-zinc-400">
                ou por e-mail
              </span>
              <span className="w-full border-t border-zinc-200 dark:border-zinc-800" />
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'register' ? (
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Nome
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Ricardo & Ana"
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
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seuemail@exemplo.com"
                    className={`${INPUT_CLASS} pl-10`}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-zinc-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className={`${INPUT_CLASS} pl-10`}
                  />
                </div>
              </div>

              {error ? (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2 text-xs text-red-600 dark:text-red-300">
                  {error}
                </div>
              ) : null}

              <button type="submit" disabled={loading} className={`${BTN_PRIMARY} w-full`}>
                {mode === 'login' ? (
                  <>
                    <LogIn className="h-4 w-4" /> Entrar
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" /> Criar Conta
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setError(null);
                }}
                className="font-medium text-emerald-800 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {mode === 'login' ? 'Não tem conta? Criar agora' : 'Já tem conta? Fazer login'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                Usar como visitante
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
