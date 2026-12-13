'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_LANGS, loadLangs, saveLangs, toggleLang, t as tCore, translateError, htmlLang, normalizeLangs } from '@/lib/i18n/index.js';
import { tx as txCore, renderCardBi, renderSurpriseText, formatHomeBlurb, wheelSliceLabel, hintText } from '@/lib/i18n/content.js';
import { api } from '@/components/api';

const Ctx = createContext(null);

export function LanguageProvider({ children }) {
  const [langs, setLangsState] = useState(DEFAULT_LANGS);
  const [extra, setExtra] = useState({});
  useEffect(() => { setLangsState(loadLangs()); }, []);
  useEffect(() => { api('/api/config').then((d) => { if (d?.contentI18n) setExtra(d.contentI18n); }).catch(() => {}); }, []);
  useEffect(() => {
    document.documentElement.lang = htmlLang(langs);
    document.documentElement.dataset.langs = langs.join(',');
    document.body.classList.toggle('lang-bi', langs.length > 1);
  }, [langs]);
  const setLangs = useCallback((next) => {
    const n = normalizeLangs(next);
    setLangsState(n);
    saveLangs(n);
  }, []);
  const toggle = useCallback((id) => {
    setLangsState((cur) => {
      const n = toggleLang(cur, id);
      saveLangs(n);
      return n;
    });
  }, []);
  const t = useCallback((key, vars) => tCore(key, langs, vars), [langs]);
  const tx = useCallback((en, row) => txCore(en, langs, row, extra), [langs, extra]);
  const err = useCallback((msg) => translateError(msg, langs), [langs]);
  const cardText = useCallback((card) => renderCardBi({ ...card, extra }, langs, tCore), [langs, extra]);
  const surpriseText = useCallback((sp) => renderSurpriseText(sp ? { ...sp, extra } : sp, langs, tCore), [langs, extra]);
  const homeBlurb = useCallback((blurb) => formatHomeBlurb(blurb, langs, tCore), [langs]);
  const sliceLabel = useCallback((slice, opts) => wheelSliceLabel(slice, langs, tCore, opts), [langs]);
  const hint = useCallback((h) => hintText(h, langs, tCore), [langs]);
  const value = useMemo(
    () => ({ langs, setLangs, toggle, t, tx, err, cardText, surpriseText, homeBlurb, sliceLabel, hint, bi: langs.length > 1 }),
    [langs, setLangs, toggle, t, tx, err, cardText, surpriseText, homeBlurb, sliceLabel, hint],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n must be used within LanguageProvider');
  return ctx;
}
