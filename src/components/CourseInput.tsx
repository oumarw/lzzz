import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useI18n } from '../i18n';
import Icon from './Icon';
import { ACCEPT, ExtractError, extractText, ocrFile, ocrPageCount } from '../services/extract';
import { AiRequestError, aiAvailable } from '../services/ai';

// Matches MAX_INPUT_CHARS in supabase/functions/study-ai: longer text is cut there.
const MAX_CHARS = 60_000;

interface Props {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  min: number;
}

type Ocr = { file: File; pages: number } | null;

/** Course text box with file import (button or drag-and-drop), OCR for scans/photos, and a counter. */
export default function CourseInput({ id, label, placeholder, value, onChange, min }: Props) {
  const { t } = useI18n();
  const f = t.file;
  const input = useRef<HTMLInputElement>(null);
  const ctrl = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState('');
  const [over, setOver] = useState(false);
  const [ocrOffer, setOcrOffer] = useState<Ocr>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);

  const append = (text: string, name: string) => {
    onChange(value.trim() ? `${value.trim()}\n\n${text}` : text);
    setLoaded(name);
  };

  async function load(file: File | undefined) {
    if (!file || busy) return;
    setBusy(true); setError(''); setLoaded(''); setOcrOffer(null);
    try {
      append(await extractText(file), file.name);
    } catch (e) {
      const code = e instanceof ExtractError ? e.code : 'read';
      if (code === 'empty' || code === 'image') {
        // No text layer: offer to read the pages with the AI (counts against the daily limit).
        if (!aiAvailable) setError(f.ocrNeedsAi);
        else {
          try { setOcrOffer({ file, pages: await ocrPageCount(file) }); } catch { setError(f.errors.read); }
        }
      } else setError(f.errors[code]);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function runOcr() {
    if (!ocrOffer) return;
    const { file } = ocrOffer;
    const c = new AbortController();
    ctrl.current = c;
    setOcrOffer(null); setError(''); setBusy(true); setProgress({ done: 0, total: ocrOffer.pages });
    try {
      append(await ocrFile(file, (done, total) => setProgress({ done, total }), c.signal), file.name);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      if (e instanceof AiRequestError && e.status === 429) setError(t.common.limit);
      else if (e instanceof ExtractError && e.code === 'empty') setError(f.ocrNothing);
      else setError(f.ocrFailed);
    } finally {
      if (ctrl.current === c) { setBusy(false); setProgress(null); ctrl.current = null; }
    }
  }

  const cancelOcr = () => { ctrl.current?.abort(); ctrl.current = null; setBusy(false); setProgress(null); };

  const onDrop = (e: DragEvent) => { e.preventDefault(); setOver(false); load(e.dataTransfer.files[0]); };
  const trimmed = value.trim().length;

  return (
    <div className="field">
      <div className="course-head">
        <label className="label" htmlFor={id}>{label}</label>
        <button type="button" className="btn btn-ghost small" onClick={() => input.current?.click()} disabled={busy}>
          {busy && !progress ? <><span className="spinner" />{f.reading}</> : <><Icon name="upload" size={16} />{f.import}</>}
        </button>
        <input ref={input} type="file" accept={ACCEPT} hidden onChange={(e) => load(e.target.files?.[0])} />
      </div>
      <div className={`drop${over ? ' is-over' : ''}`}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }}
        onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <textarea id={id} value={value} onChange={(e) => { onChange(e.target.value); setLoaded(''); }} placeholder={placeholder} dir="auto" />
        {over && <div className="drop-hint" aria-hidden="true"><Icon name="upload" size={28} />{f.drop}</div>}
      </div>

      {ocrOffer && (
        <div className="ocr-offer" role="status">
          <Icon name="spark" />
          <div>
            <strong>{ocrOffer.file.type.startsWith('image/') ? f.ocrPhotoTitle : f.ocrScanTitle}</strong>
            <p>{f.ocrText.replace('{pages}', String(ocrOffer.pages))}</p>
            <div className="actions">
              <button type="button" className="btn btn-primary small" onClick={runOcr}><Icon name="spark" size={16} />{f.ocrRun}</button>
              <button type="button" className="btn btn-ghost small" onClick={() => setOcrOffer(null)}>{t.dash.cancel}</button>
            </div>
          </div>
        </div>
      )}

      {progress && (
        <div className="ocr-progress" role="status">
          <span className="spinner" />
          <span>{f.ocrProgress.replace('{done}', String(progress.done)).replace('{total}', String(progress.total))}</span>
          <progress max={progress.total} value={progress.done} />
          <button type="button" className="btn btn-ghost small" onClick={cancelOcr}>{t.dash.cancel}</button>
        </div>
      )}

      {error && <div className="error-box" role="alert">{error}</div>}
      <div className="counter">
        <span className="hint">
          {loaded ? <span className="ok-text"><Icon name="ok" size={14} /> {f.loaded.replace('{name}', loaded)}</span>
            : trimmed > 0 && trimmed < min ? t.sum.tooShort : value.length > MAX_CHARS ? f.tooLong : f.formats}
        </span>
        <span className="hint">{value.length.toLocaleString()} {t.sum.chars}</span>
      </div>
    </div>
  );
}
