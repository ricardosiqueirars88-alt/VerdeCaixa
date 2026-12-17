'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { formatCompactCurrency, formatCurrency } from '@/lib/format';

type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  hideValues: boolean;
  toggleHideValues: () => void;
  formatMoney: (value: number) => string;
  formatCompactMoney: (value: number) => string;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_STORAGE_KEY = 'verdecaixa_theme';
const PRIVACY_STORAGE_KEY = 'verdecaixa_hide_values';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('dark');
  const [hideValues, setHideValues] = useState<boolean>(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY) as Theme | null;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolved: Theme = stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light';
    const storedPrivacy = window.localStorage.getItem(PRIVACY_STORAGE_KEY) === 'true';
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    queueMicrotask(() => {
      setThemeState(resolved);
      setHideValues(storedPrivacy);
    });
  }, []);

  const setTheme = useCallback((next: Theme) => {
    setThemeState(next);
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    document.documentElement.classList.toggle('dark', next === 'dark');
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  }, []);

  const toggleHideValues = useCallback(() => {
    setHideValues((prev) => {
      const next = !prev;
      window.localStorage.setItem(PRIVACY_STORAGE_KEY, String(next));
      return next;
    });
  }, []);

  const formatMoney = useCallback(
    (value: number) => (hideValues ? 'R$ •••••' : formatCurrency(value)),
    [hideValues]
  );

  const formatCompactMoney = useCallback(
    (value: number) => (hideValues ? '••••' : formatCompactCurrency(value)),
    [hideValues]
  );

  return (
    <ThemeContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme,
        hideValues,
        toggleHideValues,
        formatMoney,
        formatCompactMoney,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme deve ser usado dentro de ThemeProvider');
  return ctx;
}
