'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  ImagePlus,
  Loader2,
  Mic,
  PiggyBank,
  ReceiptText,
  Send,
  Sparkles,
  Square,
  Trash2,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import { useFinance } from '@/context/FinanceContext';
import { useTheme } from '@/context/ThemeContext';
import { PaymentMethod, TransactionStatus, TransactionType } from '@/types/finance';
import { PAYMENT_METHODS } from '@/lib/constants';
import { formatDateBR, getTodayISO, parseCurrencyInput } from '@/lib/format';
import { BTN_PRIMARY, BTN_SECONDARY, cn, INPUT_CLASS, SELECT_CLASS } from './ui';

export type GeminiAssistantMode = 'voice' | 'receipt';
type ReceiptHint = 'auto' | 'expense' | 'income' | 'transfer';

interface VoiceGeminiModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: GeminiAssistantMode;
}

interface DraftParsedTx {
  tempId: string;
  type: TransactionType;
  description: string;
  category: string;
  amount: number;
  date: string;
  status: TransactionStatus;
  accountId: string | null;
  toAccountId: string | null;
  reserveId: string | null;
  paymentMethod: PaymentMethod;
  installment: string | null;
  generateRemainingInstallments: boolean;
  settlementId: string | null;
  notes: string | null;
}

interface SelectedReceipt {
  name: string;
  mimeType: string;
  base64: string;
  previewUrl: string | null;
  isPdf: boolean;
  sizeLabel: string;
}

const AUTO_SAVE_KEY = 'verdecaixa_gemini_autosave';

const SAMPLE_PROMPTS = [
  'Paguei 185 de energia na Caixa no boleto hoje',
  'Recebi 400 do Carlos no PicPay pelo PIX',
  'Transferi 500 do Itaú para o Bradesco',
];

function getBestAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(blob);
  });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Redimensiona/comprime fotos grandes de celular para JPEG (máx. 1600px) preservando
 * total nitidez dos números do comprovante e garantindo envio rápido à API.
 */
async function prepareReceiptFile(file: File): Promise<SelectedReceipt> {
  const rawMime = (file.type || '').toLowerCase();
  const isPdf = rawMime === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (isPdf) {
    if (file.size > 3.5 * 1024 * 1024) {
      throw new Error('O PDF é maior que 3,5 MB. Envie um comprovante menor ou tire um print da tela.');
    }
    const base64 = await blobToBase64(file);
    return {
      name: file.name || 'comprovante.pdf',
      mimeType: 'application/pdf',
      base64,
      previewUrl: null,
      isPdf: true,
      sizeLabel: formatFileSize(file.size),
    };
  }

  if (!rawMime.startsWith('image/')) {
    throw new Error('Formato não suportado. Envie uma imagem (JPG, PNG, WebP) ou PDF do comprovante.');
  }

  // Comprime imagem via canvas se possível
  try {
    const objectUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Não foi possível abrir a imagem selecionada.'));
      image.src = objectUrl;
    });

    const MAX_DIM = 1600;
    let { width, height } = img;
    if (width > MAX_DIM || height > MAX_DIM) {
      if (width >= height) {
        height = Math.round((height * MAX_DIM) / width);
        width = MAX_DIM;
      } else {
        width = Math.round((width * MAX_DIM) / height);
        height = MAX_DIM;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      URL.revokeObjectURL(objectUrl);
      throw new Error('Canvas indisponível');
    }
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(objectUrl);

    const compressedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Falha ao comprimir imagem.'))),
        'image/jpeg',
        0.86
      );
    });

    const base64 = await blobToBase64(compressedBlob);
    const previewUrl = `data:image/jpeg;base64,${base64}`;
    return {
      name: file.name || 'comprovante.jpg',
      mimeType: 'image/jpeg',
      base64,
      previewUrl,
      isPdf: false,
      sizeLabel: formatFileSize(compressedBlob.size),
    };
  } catch {
    if (file.size > 3.5 * 1024 * 1024) {
      throw new Error('Imagem muito grande (> 3,5 MB). Tente um print de tela menor.');
    }
    const base64 = await blobToBase64(file);
    return {
      name: file.name || 'comprovante.png',
      mimeType: rawMime || 'image/png',
      base64,
      previewUrl: `data:${rawMime || 'image/png'};base64,${base64}`,
      isPdf: false,
      sizeLabel: formatFileSize(file.size),
    };
  }
}

export function VoiceGeminiModal({
  open,
  onClose,
  initialMode = 'voice',
}: VoiceGeminiModalProps) {
  const { formatMoney: formatCurrency } = useTheme();
  const {
    accounts,
    reserves,
    settlementsData,
    allIncomeCategories,
    allExpenseCategories,
    saveTransaction,
  } = useFinance();

  const activeAccounts = accounts.filter((a) => a.active);
  const activeReserves = reserves.filter((r) => r.active);
  const openSettlements = settlementsData.items.filter((s) => !s.isSettled);

  const [mode, setMode] = useState<GeminiAssistantMode>(initialMode);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [receiptNote, setReceiptNote] = useState('');
  const [receiptHint, setReceiptHint] = useState<ReceiptHint>('auto');
  const [selectedReceipt, setSelectedReceipt] = useState<SelectedReceipt | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [autoSave, setAutoSave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [assistantNote, setAssistantNote] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftParsedTx[]>([]);
  const [savedCount, setSavedCount] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cancelledRecordingRef = useRef(false);

  // Carrega preferência de autoSave
  useEffect(() => {
    if (typeof window === 'undefined') return;
    queueMicrotask(() => {
      setAutoSave(window.localStorage.getItem(AUTO_SAVE_KEY) === 'true');
    });
  }, []);

  // Sincroniza aba inicial quando o modal abre e limpa microfone ao fechar
  useEffect(() => {
    if (open) {
      queueMicrotask(() => {
        setMode(initialMode);
        setError(null);
      });
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        cancelledRecordingRef.current = true;
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      queueMicrotask(() => {
        setIsRecording(false);
        setRecordSeconds(0);
      });
    }
  }, [open, initialMode]);

  const commitDrafts = useCallback(
    async (items: DraftParsedTx[]) => {
      if (items.length === 0) return;
      setSaving(true);
      setError(null);
      try {
        for (const item of items) {
          await saveTransaction({
            type: item.type,
            description: item.description,
            category: item.category,
            date: item.date,
            amount: item.amount,
            status: item.status,
            accountId: item.accountId,
            toAccountId: item.type === 'transfer' ? item.toAccountId : null,
            reserveId: item.type.startsWith('reserve_') ? item.reserveId : null,
            paymentMethod: item.paymentMethod,
            installment: item.installment,
            generateRemainingInstallments: item.generateRemainingInstallments,
            settlementId: item.settlementId,
            notes: item.notes,
          });
        }
        setSavedCount(items.length);
        setDrafts([]);
        setTextInput('');
        setReceiptNote('');
        setSelectedReceipt(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao salvar lançamentos.');
      } finally {
        setSaving(false);
      }
    },
    [saveTransaction]
  );

  const sendToGemini = useCallback(
    async (payload: {
      text?: string;
      audioBase64?: string;
      audioMimeType?: string;
      fileBase64?: string;
      fileMimeType?: string;
      fileName?: string;
      receiptHint?: ReceiptHint;
    }) => {
      setLoading(true);
      setError(null);
      setSavedCount(null);
      setDrafts([]);
      setTranscript(null);
      setAssistantNote(null);

      try {
        const response = await fetch('/api/ai/parse-transaction', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            today: getTodayISO(),
            accounts: activeAccounts.map((a) => ({ id: a.id, name: a.name, type: a.type })),
            reserves: activeReserves.map((r) => ({ id: r.id, name: r.name })),
            settlements: openSettlements.map((s) => ({
              id: s.settlement.id,
              personName: s.settlement.personName,
              direction: s.settlement.direction,
              description: s.settlement.description,
              remainingAmount: s.remainingAmount,
            })),
            incomeCategories: allIncomeCategories,
            expenseCategories: allExpenseCategories,
          }),
        });

        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || 'Falha ao consultar o Gemini.');
        }

        setTranscript(data.transcript || payload.text || null);
        setAssistantNote(data.assistantNote || null);

        const parsedList: DraftParsedTx[] = (data.transactions ?? []).map(
          (tx: Omit<DraftParsedTx, 'tempId'>, idx: number) => ({
            ...tx,
            tempId: `draft-${Date.now()}-${idx}`,
          })
        );

        if (parsedList.length > 0 && autoSave) {
          await commitDrafts(parsedList);
        } else {
          setDrafts(parsedList);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro inesperado ao interpretar com Gemini.');
      } finally {
        setLoading(false);
      }
    },
    [
      activeAccounts,
      activeReserves,
      openSettlements,
      allIncomeCategories,
      allExpenseCategories,
      autoSave,
      commitDrafts,
    ]
  );

  const handleReceiptFileSelected = useCallback(
    async (file: File | null | undefined, autoAnalyze = true) => {
      if (!file) return;
      setError(null);
      setSavedCount(null);
      try {
        const prepared = await prepareReceiptFile(file);
        setSelectedReceipt(prepared);
        if (autoAnalyze) {
          await sendToGemini({
            fileBase64: prepared.base64,
            fileMimeType: prepared.mimeType,
            fileName: prepared.name,
            receiptHint,
            text: receiptNote.trim() || undefined,
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar o comprovante.');
      }
    },
    [receiptHint, receiptNote, sendToGemini]
  );

  // Permite colar print de comprovante com Ctrl+V quando o modal estiver aberto
  useEffect(() => {
    if (!open || mode !== 'receipt') return;
    const onPaste = (ev: ClipboardEvent) => {
      const items = ev.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file') {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            ev.preventDefault();
            void handleReceiptFileSelected(pastedFile, true);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, mode, handleReceiptFileSelected]);

  if (!open) return null;

  const toggleAutoSave = () => {
    const next = !autoSave;
    setAutoSave(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(AUTO_SAVE_KEY, String(next));
    }
  };

  const startRecording = async () => {
    setError(null);
    setSavedCount(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Seu navegador não suporta gravação de microfone aqui. Use o campo de texto abaixo.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelledRecordingRef.current = false;

      const mimeType = getBestAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        if (timerRef.current) clearInterval(timerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setIsRecording(false);

        if (cancelledRecordingRef.current) return;

        const actualMime = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: actualMime });
        if (audioBlob.size < 800) {
          setError('Áudio muito curto. Segure ou fale um pouco mais perto do microfone.');
          return;
        }

        const base64 = await blobToBase64(audioBlob);
        await sendToGemini({
          audioBase64: base64,
          audioMimeType: actualMime,
          text: textInput.trim() || undefined,
        });
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev >= 59) {
            recorder.stop();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
        setError('Permissão do microfone negada. Libere o microfone no navegador ou digite abaixo.');
      } else {
        setError('Não foi possível acessar o microfone. Você pode digitar o lançamento abaixo.');
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    cancelledRecordingRef.current = true;
    stopRecording();
    setRecordSeconds(0);
  };

  const updateDraft = (tempId: string, patch: Partial<DraftParsedTx>) => {
    setDrafts((prev) => prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d)));
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || loading) return;
    await sendToGemini({ text: textInput.trim() });
  };

  const handleReanalyzeReceipt = async () => {
    if (!selectedReceipt || loading) return;
    await sendToGemini({
      fileBase64: selectedReceipt.base64,
      fileMimeType: selectedReceipt.mimeType,
      fileName: selectedReceipt.name,
      receiptHint,
      text: receiptNote.trim() || undefined,
    });
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs sm:p-4">
      <div className="w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-[#1e2622] bg-white dark:bg-[#111513] p-5 sm:p-6 shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#064E3B] to-[#10B981] text-white shadow-sm">
              {mode === 'receipt' ? (
                <ReceiptText className="h-5 w-5" />
              ) : (
                <Sparkles className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-zinc-950 dark:text-white">
                {mode === 'receipt'
                  ? 'Importar Comprovante (PIX / PDF)'
                  : 'Lançar por Voz com Gemini'}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {mode === 'receipt'
                  ? 'Envie print, foto ou PDF de PIX, boleto ou compra para lançar automático'
                  : 'Fale ou digite o que foi pago, recebido ou transferido'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Abas: Comprovante PIX vs Voz / Texto */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-zinc-100 dark:bg-[#0b0e0d] p-1 border border-zinc-200/70 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => {
              setMode('receipt');
              setError(null);
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-3 text-xs font-bold transition cursor-pointer',
              mode === 'receipt'
                ? 'bg-[#064E3B] text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <ReceiptText className="h-3.5 w-3.5" />
            Comprovante PIX / PDF
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('voice');
              setError(null);
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-lg py-2 px-3 text-xs font-bold transition cursor-pointer',
              mode === 'voice'
                ? 'bg-[#064E3B] text-white shadow-xs'
                : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <Mic className="h-3.5 w-3.5" />
            Voz ou Texto
          </button>
        </div>

        {/* Toggle Lançamento Automático */}
        <div className="mb-4 flex items-center justify-between rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#0b0e0d] px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs">
            <Zap className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
              Lançar automaticamente sem revisão
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoSave}
            onClick={toggleAutoSave}
            className={cn(
              'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition cursor-pointer',
              autoSave ? 'bg-[#064E3B]' : 'bg-zinc-300 dark:bg-zinc-700'
            )}
          >
            <span
              className={cn(
                'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition',
                autoSave ? 'translate-x-4.5' : 'translate-x-1'
              )}
            />
          </button>
        </div>

        {/* === CONTEÚDO DA ABA: COMPROVANTE PIX / PDF === */}
        {mode === 'receipt' ? (
          <div className="space-y-3 mb-4">
            {/* Tipo opcional (ajuda o Gemini se quiser forçar) */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'auto', label: 'Detectar automático' },
                  { id: 'expense', label: 'Saída (Paguei)' },
                  { id: 'income', label: 'Entrada (Recebi)' },
                  { id: 'transfer', label: 'Transferência' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setReceiptHint(opt.id)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer border',
                    receiptHint === opt.id
                      ? 'border-emerald-700 bg-emerald-950/10 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void handleReceiptFileSelected(file, true);
              }}
              className="hidden"
            />

            {/* Zona de Upload / Drag & Drop / Preview */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const droppedFile = e.dataTransfer.files?.[0];
                void handleReceiptFileSelected(droppedFile, true);
              }}
              className={cn(
                'rounded-2xl border-2 border-dashed p-5 transition text-center',
                dragActive
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-emerald-900/20 dark:border-emerald-500/25 bg-gradient-to-b from-emerald-950/[0.03] to-transparent dark:from-emerald-950/25'
              )}
            >
              {loading ? (
                <div className="py-5 flex flex-col items-center gap-2.5">
                  <Loader2 className="h-8 w-8 animate-spin text-emerald-700 dark:text-emerald-400" />
                  <p className="text-sm font-bold text-zinc-950 dark:text-white">
                    Gemini está lendo seu comprovante...
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Identificando banco, valor, data, recebedor e categoria
                  </p>
                </div>
              ) : selectedReceipt ? (
                <div className="space-y-3">
                  {selectedReceipt.previewUrl ? (
                    <div className="relative mx-auto max-h-48 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800 bg-black/5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selectedReceipt.previewUrl}
                        alt="Pré-visualização do comprovante"
                        className="mx-auto max-h-48 object-contain"
                      />
                    </div>
                  ) : (
                    <div className="mx-auto inline-flex items-center gap-2 rounded-xl border border-emerald-700/25 bg-emerald-500/10 px-4 py-3 text-emerald-800 dark:text-emerald-300">
                      <FileText className="h-5 w-5" />
                      <div className="text-left">
                        <p className="text-xs font-bold">{selectedReceipt.name}</p>
                        <p className="text-[11px] opacity-80">PDF • {selectedReceipt.sizeLabel}</p>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className={BTN_SECONDARY}
                    >
                      <ImagePlus className="h-3.5 w-3.5" /> Trocar comprovante
                    </button>
                    <button
                      type="button"
                      onClick={handleReanalyzeReceipt}
                      className={BTN_PRIMARY}
                    >
                      <Sparkles className="h-3.5 w-3.5" /> Reanalisar com Gemini
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#064E3B] hover:bg-[#047857] text-white shadow-lg shadow-emerald-950/20 transition cursor-pointer"
                    aria-label="Selecionar comprovante PIX ou PDF"
                  >
                    <UploadCloud className="h-7 w-7" />
                  </button>
                  <div>
                    <p className="text-sm font-bold text-zinc-950 dark:text-white">
                      Enviar comprovante PIX, boleto ou nota
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      Print/foto (JPG, PNG, WebP) ou PDF • Arraste aqui ou cole com <kbd className="rounded bg-zinc-200/80 dark:bg-zinc-800 px-1 py-0.5 text-[10px] font-mono">Ctrl+V</kbd>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`${BTN_PRIMARY} mt-1`}
                  >
                    <ImagePlus className="h-4 w-4" /> Escolher Comprovante
                  </button>
                </div>
              )}
            </div>

            {/* Observação opcional complementar */}
            <input
              type="text"
              value={receiptNote}
              onChange={(e) => setReceiptNote(e.target.value)}
              disabled={loading}
              placeholder="Observação opcional (ex: foi do mercado, aluguel ou pagamento da Paula)..."
              className={INPUT_CLASS}
            />
          </div>
        ) : (
          /* === CONTEÚDO DA ABA: VOZ OU TEXTO === */
          <>
            <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-900/15 dark:border-emerald-500/20 bg-gradient-to-b from-emerald-950/[0.04] to-transparent dark:from-emerald-950/30 p-5 mb-4">
              {isRecording ? (
                <>
                  <div className="relative flex items-center justify-center">
                    <span className="absolute h-20 w-20 rounded-full bg-emerald-500/25 animate-ping" />
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="relative flex h-16 w-16 items-center justify-center rounded-full bg-red-600 hover:bg-red-700 text-white shadow-lg transition cursor-pointer"
                      aria-label="Parar gravação e enviar"
                    >
                      <Square className="h-6 w-6 fill-current" />
                    </button>
                  </div>
                  <p className="mt-3 text-sm font-bold text-zinc-950 dark:text-white tabular-nums">
                    Ouvindo... {formatTimer(recordSeconds)}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Toque no botão vermelho quando terminar de falar
                  </p>
                  <button
                    type="button"
                    onClick={cancelRecording}
                    className="mt-2.5 text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline cursor-pointer"
                  >
                    Cancelar gravação
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={loading || saving}
                    onClick={startRecording}
                    className="flex h-16 w-16 items-center justify-center rounded-full bg-[#064E3B] hover:bg-[#047857] active:scale-95 text-white shadow-lg shadow-emerald-950/25 transition cursor-pointer disabled:opacity-50"
                    aria-label="Começar a gravar voz"
                  >
                    {loading ? (
                      <Loader2 className="h-7 w-7 animate-spin" />
                    ) : (
                      <Mic className="h-7 w-7" />
                    )}
                  </button>
                  <p className="mt-3 text-sm font-bold text-zinc-950 dark:text-white">
                    {loading ? 'Gemini está interpretando...' : 'Toque no microfone e fale'}
                  </p>
                  <p className="mt-0.5 text-center text-xs text-zinc-500 dark:text-zinc-400 max-w-sm">
                    Ex: &ldquo;Paguei 185 de luz na Caixa no boleto&rdquo; ou &ldquo;Recebi 400 do Carlos no PicPay&rdquo;
                  </p>
                </>
              )}
            </div>

            <form onSubmit={handleTextSubmit} className="space-y-2.5 mb-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  disabled={loading || isRecording}
                  placeholder="Ou digite aqui (ex: Gastei 90 de gasolina no Dinheiro)..."
                  className={INPUT_CLASS}
                />
                <button
                  type="submit"
                  disabled={loading || isRecording || !textInput.trim()}
                  className={`${BTN_PRIMARY} shrink-0 px-3.5`}
                  aria-label="Enviar texto para o Gemini"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </button>
              </div>

              {drafts.length === 0 && !savedCount ? (
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_PROMPTS.map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      disabled={loading || isRecording}
                      onClick={() => setTextInput(sample)}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0b0e0d] hover:border-emerald-700/50 px-2.5 py-1 text-[11px] text-zinc-600 dark:text-zinc-400 transition cursor-pointer"
                    >
                      &ldquo;{sample}&rdquo;
                    </button>
                  ))}
                </div>
              ) : null}
            </form>
          </>
        )}

        {/* Erro */}
        {error ? (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-3 text-xs text-red-700 dark:text-red-300 leading-relaxed">
            {error}
          </div>
        ) : null}

        {/* Resumo / Transcrição e Nota do Gemini */}
        {transcript || assistantNote ? (
          <div className="mb-4 rounded-xl border border-emerald-800/20 bg-emerald-950/5 dark:bg-emerald-950/30 p-3.5 space-y-1">
            {transcript ? (
              <p className="text-xs text-zinc-700 dark:text-zinc-300">
                <span className="font-bold text-emerald-800 dark:text-emerald-400">
                  {mode === 'receipt' ? 'Leitura do comprovante:' : 'Você disse:'}
                </span>{' '}
                &ldquo;{transcript}&rdquo;
              </p>
            ) : null}
            {assistantNote ? (
              <p className="text-xs text-zinc-600 dark:text-zinc-400">{assistantNote}</p>
            ) : null}
          </div>
        ) : null}

        {/* Sucesso */}
        {savedCount !== null ? (
          <div className="mb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
            <div className="flex items-center gap-2.5 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div className="text-xs">
                <p className="font-bold text-sm">
                  {savedCount} lançamento(s) registrado(s) no fluxo de caixa!
                </p>
                <p className="opacity-85">Os saldos das contas já foram atualizados na nuvem.</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className={BTN_PRIMARY}>
              Concluir
            </button>
          </div>
        ) : null}

        {/* Revisão dos Lançamentos Extraídos */}
        {drafts.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                Revisar e Confirmar ({drafts.length})
              </h3>
            </div>

            {drafts.map((item) => {
              const isIncome = item.type === 'income';
              const isExpense = item.type === 'expense';
              const isTransfer = item.type === 'transfer';
              const isReserve = item.type.startsWith('reserve_');
              const cats = isIncome ? allIncomeCategories : allExpenseCategories;

              return (
                <div
                  key={item.tempId}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0b0e0d] p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center justify-center rounded-lg bg-[#064E3B]/10 dark:bg-emerald-500/15 p-1 text-[#064E3B] dark:text-emerald-300">
                        {isIncome ? (
                          <ArrowDownLeft className="h-3.5 w-3.5" />
                        ) : isExpense ? (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        ) : isTransfer ? (
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                        ) : (
                          <PiggyBank className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <select
                        value={item.type}
                        onChange={(e) => {
                          const nextType = e.target.value as TransactionType;
                          updateDraft(item.tempId, {
                            type: nextType,
                            category:
                              nextType === 'transfer'
                                ? 'Transferência entre Contas'
                                : nextType === 'income'
                                ? allIncomeCategories[0] ?? 'Outros'
                                : allExpenseCategories[0] ?? 'Outros',
                            toAccountId:
                              nextType === 'transfer'
                                ? activeAccounts.find((a) => a.id !== item.accountId)?.id ?? null
                                : null,
                          });
                        }}
                        className="rounded-lg border border-emerald-700/25 bg-[#064E3B]/10 dark:bg-emerald-500/15 px-2 py-1 text-xs font-bold text-[#064E3B] dark:text-emerald-300"
                      >
                        <option value="expense">Saída</option>
                        <option value="income">Entrada</option>
                        <option value="transfer">Transferência</option>
                        <option value="reserve_deposit">Aporte Reserva</option>
                        <option value="reserve_withdraw">Resgate Reserva</option>
                        <option value="reserve_yield">Rendimento Reserva</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-zinc-500">{formatDateBR(item.date)}</span>
                      <button
                        type="button"
                        onClick={() => removeDraft(item.tempId)}
                        className="rounded-lg p-1 text-zinc-400 hover:bg-red-500/10 hover:text-red-600 cursor-pointer"
                        title="Remover item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Descrição + Valor */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => updateDraft(item.tempId, { description: e.target.value })}
                      className={`${INPUT_CLASS} sm:col-span-2 py-2 text-xs font-semibold`}
                      placeholder="Descrição"
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      defaultValue={item.amount.toFixed(2).replace('.', ',')}
                      onBlur={(e) => {
                        const parsed = parseCurrencyInput(e.target.value);
                        if (parsed > 0) updateDraft(item.tempId, { amount: parsed });
                      }}
                      className={`${INPUT_CLASS} py-2 text-xs font-mono font-bold`}
                    />
                  </div>

                  {/* Conta + Categoria / Destino + Data */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {item.type !== 'reserve_yield' ? (
                      <select
                        value={item.accountId ?? ''}
                        onChange={(e) => updateDraft(item.tempId, { accountId: e.target.value })}
                        className={`${SELECT_CLASS} py-1.5 text-xs`}
                      >
                        {activeAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {isTransfer ? `De: ${acc.name}` : acc.name}
                          </option>
                        ))}
                      </select>
                    ) : null}

                    {isTransfer ? (
                      <select
                        value={item.toAccountId ?? ''}
                        onChange={(e) => updateDraft(item.tempId, { toAccountId: e.target.value })}
                        className={`${SELECT_CLASS} py-1.5 text-xs`}
                      >
                        {activeAccounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            Para: {acc.name}
                          </option>
                        ))}
                      </select>
                    ) : isReserve ? (
                      <select
                        value={item.reserveId ?? ''}
                        onChange={(e) => updateDraft(item.tempId, { reserveId: e.target.value })}
                        className={`${SELECT_CLASS} py-1.5 text-xs`}
                      >
                        {activeReserves.map((res) => (
                          <option key={res.id} value={res.id}>
                            {res.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        value={item.category}
                        onChange={(e) => updateDraft(item.tempId, { category: e.target.value })}
                        className={`${SELECT_CLASS} py-1.5 text-xs`}
                      >
                        {Array.from(new Set([item.category, ...cats])).map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    )}

                    <input
                      type="date"
                      value={item.date}
                      onChange={(e) => updateDraft(item.tempId, { date: e.target.value })}
                      className={`${INPUT_CLASS} py-1.5 text-xs`}
                    />
                  </div>

                  {/* Forma + Status + Parcela/Acerto */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <select
                      value={item.paymentMethod}
                      onChange={(e) =>
                        updateDraft(item.tempId, {
                          paymentMethod: e.target.value as PaymentMethod,
                        })
                      }
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111513] px-2 py-1 text-xs"
                    >
                      <option value="">Sem forma</option>
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        updateDraft(item.tempId, {
                          status: item.status === 'paid' ? 'pending' : 'paid',
                        })
                      }
                      className={cn(
                        'rounded-lg px-2.5 py-1 font-semibold cursor-pointer',
                        item.status === 'paid'
                          ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      )}
                    >
                      {item.status === 'paid'
                        ? isIncome
                          ? 'Recebido'
                          : 'Pago'
                        : 'Pendente'}
                    </button>

                    {item.installment ? (
                      <span className="rounded-lg bg-zinc-200/80 dark:bg-zinc-800 px-2 py-1 font-semibold text-zinc-700 dark:text-zinc-300">
                        Parcela {item.installment}
                        {item.generateRemainingInstallments ? ' (gera próximas)' : ''}
                      </span>
                    ) : null}

                    {item.settlementId ? (
                      <span className="rounded-lg bg-emerald-500/15 px-2 py-1 font-semibold text-emerald-800 dark:text-emerald-300">
                        Abate acerto vinculado
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setDrafts([]);
                  setTranscript(null);
                  setAssistantNote(null);
                }}
                className={BTN_SECONDARY}
              >
                Descartar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => commitDrafts(drafts)}
                className={BTN_PRIMARY}
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Salvando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Confirmar e Lançar ({drafts.length}) —{' '}
                    {formatCurrency(drafts.reduce((s, d) => s + d.amount, 0))}
                  </>
                )}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
