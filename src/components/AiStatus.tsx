import { aiAvailable } from '../services/ai';
import { useI18n } from '../i18n';
import Icon from './Icon';

/** Honest notice shown on every AI tool while no AI backend is connected. */
export function AiNotice() {
  const { t } = useI18n();
  if (aiAvailable) return null;
  return (
    <div className="ai-notice" role="status">
      <span className="ai-notice-icon"><Icon name="plug" /></span>
      <div>
        <strong>{t.status.aiOff}</strong>
        <p>{t.status.aiOffText}</p>
      </div>
    </div>
  );
}

export function AiPill() {
  const { t } = useI18n();
  return aiAvailable
    ? <span className="pill pill-on"><span className="dot" />{t.status.aiOn}</span>
    : <span className="pill pill-off"><span className="dot" />{t.status.aiOff}</span>;
}
