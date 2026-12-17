'use client';

import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  FileBarChart2,
  Handshake,
  LayoutDashboard,
  LogOut,
  Mic,
  Moon,
  Plus,
  ReceiptText,
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { useFinance } from '@/context/FinanceContext';
import { ActiveTab, Transaction } from '@/types/finance';
import {
  formatYearMonthLabel,
  getCurrentYearMonth,
  MONTH_SHORT_PT,
  shiftYearMonth,
} from '@/lib/format';
import { cn } from './ui';
import { DashboardView } from './DashboardView';
import { AccountsView } from './AccountsView';
import { TransactionsView } from './TransactionsView';
import { SettlementsView } from './SettlementsView';
import { ReportsView } from './ReportsView';
import { TransactionModal } from './TransactionModal';
import { AuthModal } from './AuthModal';
import { LoginScreen } from './LoginScreen';
import { GeminiAssistantMode, VoiceGeminiModal } from './VoiceGeminiModal';

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Visão Geral', shortLabel: 'Início', icon: LayoutDashboard },
  { id: 'accounts', label: 'Contas & Reservas', shortLabel: 'Contas', icon: Wallet },
  { id: 'transactions', label: 'Lançamentos', shortLabel: 'Fluxo', icon: ArrowLeftRight },
  { id: 'settlements', label: 'Acertos & Empréstimos', shortLabel: 'Acertos', icon: Handshake },
  { id: 'reports', label: 'Fechamento & Exportar', shortLabel: 'Relatórios', icon: FileBarChart2 },
];

export function AppShell() {
  const { theme, toggleTheme, hideValues, toggleHideValues } = useTheme();
  const {
    user,
    authStatus,
    syncMode,
    syncError,
    selectedYearMonth,
    setSelectedYearMonth,
    logout,
  } = useFinance();

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txDefaultType, setTxDefaultType] = useState<'income' | 'expense' | 'transfer'>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [geminiInitialMode, setGeminiInitialMode] = useState<GeminiAssistantMode>('voice');
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const openGeminiModal = (targetMode: GeminiAssistantMode) => {
    setGeminiInitialMode(targetMode);
    setVoiceModalOpen(true);
    setMobileMenuOpen(false);
  };

  const [selectedYear, selectedMonth] = selectedYearMonth.split('-').map(Number);

  const openNewTx = (type: 'income' | 'expense' | 'transfer' = 'expense') => {
    setEditingTx(null);
    setTxDefaultType(type);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  if (authStatus !== 'authenticated') {
    return <LoginScreen />;
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* === OVERLAY MOBILE DO MENU LATERAL === */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      ) : null}

      {/* === MENU LATERAL RETRÁTIL (Desktop + Mobile Drawer) === */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-[#090c0b] text-white border-r border-emerald-950/60 transition-transform duration-200 ease-out',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
          sidebarOpen ? 'lg:translate-x-0' : 'lg:-translate-x-full'
        )}
      >
        <div className="relative flex flex-col items-center justify-center px-5 py-4 border-b border-white/10">
          {/* Botão flecha para retrair o menu lateral */}
          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              setMobileMenuOpen(false);
            }}
            className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/15 hover:text-white transition cursor-pointer"
            aria-label="Retrair menu lateral"
            title="Retrair menu lateral"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-familia-dark.png"
            alt="Fluxo de Caixa — Família Fuzita Siqueira (Ricardo & Ana)"
            className="h-24 w-auto object-contain select-none"
          />
        </div>

        <div className="p-4 space-y-2">
          <button
            type="button"
            onClick={() => {
              openNewTx('expense');
              setMobileMenuOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#064E3B] hover:bg-[#047857] py-2.5 px-4 text-sm font-bold text-white shadow-sm transition cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Novo Lançamento
          </button>
          <button
            type="button"
            onClick={() => openGeminiModal('receipt')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 py-2 px-4 text-xs font-bold text-emerald-200 transition cursor-pointer"
          >
            <ReceiptText className="h-3.5 w-3.5" /> Importar Comprovante PIX
          </button>
          <button
            type="button"
            onClick={() => openGeminiModal('voice')}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-2 px-4 text-xs font-bold text-zinc-200 transition cursor-pointer"
          >
            <Mic className="h-3.5 w-3.5 text-emerald-400" /> Falar com Gemini
            <Sparkles className="h-3 w-3 text-emerald-400" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={cn(
                  'w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer',
                  active
                    ? 'bg-[#064E3B] text-white shadow-xs'
                    : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                )}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Rodapé Sidebar: Status Nuvem Firebase + Sair */}
        <div className="p-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => {
              setAuthModalOpen(true);
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center gap-2.5 rounded-xl bg-white/5 hover:bg-white/10 px-3 py-2.5 text-left transition cursor-pointer"
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                syncMode === 'cloud'
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : 'bg-zinc-800 text-zinc-400'
              )}
            >
              {syncMode === 'cloud' ? <Cloud className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">
                {user ? user.displayName || user.email : 'Modo Local / Visitante'}
              </p>
              <p className="text-[10px] text-zinc-400">
                {syncMode === 'cloud' ? 'Sincronizado na Nuvem' : 'Clique para conectar nuvem'}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              logout();
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 hover:bg-red-500/20 px-3 py-2 text-xs font-semibold text-red-300 transition cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair da Conta
          </button>
        </div>
      </aside>

      {/* === ÁREA PRINCIPAL === */}
      <div
        className={cn(
          'flex-1 flex flex-col min-h-screen transition-[padding] duration-200 ease-out',
          sidebarOpen ? 'lg:pl-64' : 'lg:pl-0'
        )}
      >
        {/* Topbar Sticky com Flecha do Menu + Seletor Mês/Ano + Olhinho/Tema/Sair */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-zinc-200/80 dark:border-[#1e2622] bg-white/90 dark:bg-[#0d110f]/90 backdrop-blur-md px-4 sm:px-6">
          {/* Esquerda: Botão Flecha para mostrar/retrair menu lateral + Logo Mobile */}
          <div className="flex items-center gap-2">
            {/* Flecha Mobile */}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141a17] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              aria-label={mobileMenuOpen ? 'Retrair menu lateral' : 'Mostrar menu lateral'}
              title={mobileMenuOpen ? 'Retrair menu lateral' : 'Mostrar menu lateral'}
            >
              {mobileMenuOpen ? (
                <ChevronLeft className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>

            {/* Flecha Desktop (aparece quando o menu está retraído) */}
            {!sidebarOpen ? (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141a17] px-2.5 py-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                aria-label="Mostrar menu lateral"
                title="Mostrar menu lateral"
              >
                <ChevronRight className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <span>Menu</span>
              </button>
            ) : null}

            {/* Logo Mobile */}
            <div className="flex items-center lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={theme === 'dark' ? '/logo-familia-dark.png' : '/logo-familia-light.png'}
                alt="Família Fuzita Siqueira"
                className="h-10 w-auto object-contain select-none"
              />
            </div>
          </div>

          {/* Seletor de Mês / Ano */}
          <div className="relative flex items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#141a17] p-1">
            <button
              type="button"
              onClick={() => setSelectedYearMonth(shiftYearMonth(selectedYearMonth, -1))}
              className="rounded-lg p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 cursor-pointer"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setMonthPickerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-bold text-zinc-950 dark:text-white hover:bg-white dark:hover:bg-zinc-800 cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
              <span className="whitespace-nowrap">{formatYearMonthLabel(selectedYearMonth)}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedYearMonth(shiftYearMonth(selectedYearMonth, 1))}
              className="rounded-lg p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-800 cursor-pointer"
              aria-label="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {/* Popover rápido Jan-Dez */}
            {monthPickerOpen ? (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMonthPickerOpen(false)}
                />
                <div className="absolute left-1/2 -translate-x-1/2 top-12 z-50 w-64 rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-3.5 shadow-2xl">
                  <div className="flex items-center justify-between mb-3">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedYearMonth(
                          `${selectedYear - 1}-${String(selectedMonth).padStart(2, '0')}`
                        )
                      }
                      className="rounded-lg p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-extrabold">{selectedYear}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedYearMonth(
                          `${selectedYear + 1}-${String(selectedMonth).padStart(2, '0')}`
                        )
                      }
                      className="rounded-lg p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MONTH_SHORT_PT.map((label, idx) => {
                      const mNum = idx + 1;
                      const isSelected = mNum === selectedMonth;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            setSelectedYearMonth(
                              `${selectedYear}-${String(mNum).padStart(2, '0')}`
                            );
                            setMonthPickerOpen(false);
                          }}
                          className={cn(
                            'rounded-lg py-1.5 text-xs font-semibold transition cursor-pointer',
                            isSelected
                              ? 'bg-[#064E3B] text-white'
                              : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedYearMonth(getCurrentYearMonth());
                      setMonthPickerOpen(false);
                    }}
                    className="mt-3 w-full rounded-lg border border-zinc-200 dark:border-zinc-800 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Ir para Mês Atual
                  </button>
                </div>
              </>
            ) : null}
          </div>

          {/* Controles Direita: Olhinho + Tema + Sair */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleHideValues}
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer',
                hideValues
                  ? 'border-emerald-700/40 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141a17] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
              )}
              aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
              title={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
            >
              {hideValues ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141a17] text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              aria-label="Alternar tema claro/escuro"
              title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 hover:bg-red-500/15 px-2.5 sm:px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 transition cursor-pointer"
              aria-label="Sair da conta"
              title="Sair da conta"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        {/* Banner de erro Firestore se houver */}
        {syncError ? (
          <div className="bg-red-500/10 border-b border-red-500/20 px-4 py-2 text-xs text-red-700 dark:text-red-300">
            {syncError}
          </div>
        ) : null}

        {/* Conteúdo Principal */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-10">
          {activeTab === 'dashboard' ? (
            <DashboardView onOpenNewTx={openNewTx} onNavigate={setActiveTab} />
          ) : activeTab === 'accounts' ? (
            <AccountsView />
          ) : activeTab === 'transactions' ? (
            <TransactionsView onOpenNewTx={openNewTx} onEditTx={openEditTx} />
          ) : activeTab === 'settlements' ? (
            <SettlementsView />
          ) : (
            <ReportsView />
          )}
        </main>
      </div>

      {/* === MOBILE FABs (Comprovante PIX + Voz Gemini + Novo Lançamento) === */}
      <div className="lg:hidden fixed right-4 bottom-20 z-40 flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={() => openGeminiModal('receipt')}
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white dark:bg-[#111513] text-[#064E3B] dark:text-emerald-400 shadow-lg border border-emerald-700/35 cursor-pointer"
          aria-label="Importar comprovante PIX"
          title="Importar comprovante PIX"
        >
          <ReceiptText className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => openGeminiModal('voice')}
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-950 dark:bg-emerald-500 text-emerald-400 dark:text-zinc-950 shadow-xl border border-emerald-500/40 cursor-pointer"
          aria-label="Lançar por voz com Gemini"
          title="Lançar por voz com Gemini"
        >
          <Mic className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => openNewTx('expense')}
          className="flex h-13 w-13 items-center justify-center rounded-2xl bg-[#064E3B] hover:bg-[#047857] text-white shadow-xl border border-emerald-500/30 cursor-pointer"
          aria-label="Novo lançamento"
        >
          <Plus className="h-6 w-6" />
        </button>
      </div>

      {/* === MOBILE BOTTOM NAVIGATION === */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-zinc-200 dark:border-[#1e2622] bg-white/95 dark:bg-[#0d110f]/95 backdrop-blur-md px-1 py-1.5">
        <div className="grid grid-cols-5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  'flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition cursor-pointer',
                  active
                    ? 'text-[#064E3B] dark:text-emerald-400 bg-emerald-500/10'
                    : 'text-zinc-500 dark:text-zinc-400'
                )}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modais Globais */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        editing={editingTx}
        defaultType={txDefaultType}
      />

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
      <VoiceGeminiModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        initialMode={geminiInitialMode}
      />
    </div>
  );
}
