'use client';

import React from 'react';
import { Cloud, LogOut, ShieldCheck, X } from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { AUTHORIZED_FAMILY_EMAILS } from '@/lib/constants';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const { user, logout } = useFinance();

  if (!open || !user) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#064E3B] text-white">
              <Cloud className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-950 dark:text-white">
                Cofre Familiar Conectado
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Sincronização em tempo real ativa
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

        <div className="rounded-xl border border-emerald-800/20 bg-emerald-950/5 dark:bg-emerald-950/30 p-4 space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-800 dark:text-emerald-400">
            Conectado como
          </p>
          <p className="font-semibold text-zinc-950 dark:text-white">
            {user.displayName || 'Membro da Família'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{user.email}</p>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs text-zinc-600 dark:text-zinc-400 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
            <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            E-mails autorizados no cofre compartilhado:
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {AUTHORIZED_FAMILY_EMAILS.map((allowedEmail) => (
              <li key={allowedEmail}>{allowedEmail}</li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={async () => {
            await logout();
            onClose();
          }}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 text-red-600 dark:text-red-400 font-semibold py-2.5 text-sm transition cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sair da Conta
        </button>
      </div>
    </div>
  );
}
