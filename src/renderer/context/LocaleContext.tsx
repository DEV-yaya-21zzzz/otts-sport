import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Locale = 'ar' | 'en';
export type Dir = 'rtl' | 'ltr';

interface LocaleContextValue {
  locale: Locale;
  dir: Dir;
  setLocale: (l: Locale) => void;
  toggleLocale: () => void;
  isRtl: boolean;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      const saved = localStorage.getItem('otts_locale');
      return saved === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });

  const dir: Dir = locale === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem('otts_locale', locale);
    } catch {
      // ignore storage errors
    }
  }, [locale, dir]);

  const setLocale = (l: Locale) => setLocaleState(l);
  const toggleLocale = () => setLocaleState((prev) => (prev === 'ar' ? 'en' : 'ar'));

  return (
    <LocaleContext.Provider value={{ locale, dir, setLocale, toggleLocale, isRtl: dir === 'rtl' }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used inside LocaleProvider');
  return ctx;
}
