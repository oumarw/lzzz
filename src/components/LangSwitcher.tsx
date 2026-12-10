import { LANGS, dictionaries, useI18n } from '../i18n';

/** Compact FR / ع / EN switcher. `full` shows full language names (homepage). */
export default function LangSwitcher({ full = false }: { full?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div className="seg" role="group" aria-label={t.nav.language}>
      {LANGS.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => setLang(l)}
          title={dictionaries[l].meta.langName}>
          {full ? dictionaries[l].meta.langName : dictionaries[l].meta.short}
        </button>
      ))}
    </div>
  );
}
