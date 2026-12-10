import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import en, { type Dict } from './en';
import fr from './fr';
import ar from './ar';
import type { Lang } from '../services/types';

export const dictionaries: Record<Lang, Dict> = { fr, ar, en };
export const LANGS: Lang[] = ['fr', 'ar', 'en'];
export const isRtl = (l: Lang) => l === 'ar';

const KEY = 'studymate.lang';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(KEY) as Lang | null;
    if (saved && saved in dictionaries) return saved;
  } catch { /* storage unavailable */ }
  const nav = (navigator.language || 'fr').slice(0, 2);
  // French is the default: it is the most common language of instruction in Mauritanian universities.
  return nav === 'ar' || nav === 'en' ? nav : 'fr';
}

interface I18n { lang: Lang; t: Dict; setLang: (l: Lang) => void; dir: 'rtl' | 'ltr' }
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const dir = isRtl(lang) ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try { localStorage.setItem(KEY, lang); } catch { /* ignore */ }
  }, [lang, dir]);

  const value = useMemo(() => ({ lang, dir, t: dictionaries[lang], setLang: setLangState }), [lang, dir]) as I18n;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n must be used inside I18nProvider');
  return v;
}
