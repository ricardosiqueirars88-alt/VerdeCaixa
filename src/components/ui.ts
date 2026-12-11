import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const INPUT_CLASS =
  'w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d110f] px-3.5 py-2.5 text-sm text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:border-emerald-700 dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 transition';

export const SELECT_CLASS =
  'w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0d110f] px-3.5 py-2.5 text-sm text-zinc-950 dark:text-zinc-50 focus:border-emerald-700 dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-700/15 transition';

export const CARD_CLASS =
  'rounded-2xl border border-zinc-200/90 dark:border-[#1e2622] bg-white dark:bg-[#111513] shadow-[0_1px_2px_rgba(0,0,0,0.03)]';

export const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#064E3B] hover:bg-[#047857] active:bg-[#022C22] text-white font-semibold px-4 py-2.5 text-sm transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#141a17] hover:bg-zinc-50 dark:hover:bg-[#1a221e] text-zinc-900 dark:text-zinc-100 font-medium px-3.5 py-2 text-sm transition cursor-pointer disabled:opacity-50';
