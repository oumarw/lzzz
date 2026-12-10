import { useI18n } from '../i18n';

/**
 * Homepage illustration: lecture notes → highlighted summary → ticked quiz,
 * set on dunes under a low sun. Pure SVG, themed through CSS variables.
 */
export default function HeroArt() {
  const { t, dir } = useI18n();
  const line = (x: number, y: number, w: number, k: number) => (
    <rect key={`${k}-${y}`} x={x} y={y} width={w} height="7" rx="3.5" fill="var(--line)" />
  );
  return (
    <svg className="hero-art" viewBox="0 0 520 460" role="img" aria-label={`${t.home.illoNotes} → ${t.home.illoSummary} → ${t.home.illoQuiz}`}>
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--brand-soft)" />
          <stop offset="1" stopColor="var(--bg-2)" />
        </linearGradient>
        <linearGradient id="dune" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e9c98b" />
          <stop offset="1" stopColor="#d4a560" />
        </linearGradient>
        <filter id="sh" x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#0b2a20" floodOpacity=".22" />
        </filter>
      </defs>

      {/* Backdrop: sky, sun, dunes */}
      <rect x="10" y="10" width="500" height="440" rx="36" fill="url(#sky)" />
      <circle cx="400" cy="120" r="54" fill="var(--gold)" opacity=".9" />
      <circle cx="400" cy="120" r="80" fill="var(--gold)" opacity=".15" />
      <path d="M10 330 C120 280 200 300 290 330 S440 360 510 320 V414 a36 36 0 0 1 -36 36 H46 a36 36 0 0 1 -36 -36z" fill="url(#dune)" opacity=".55" />
      <path d="M10 370 C140 340 260 350 350 380 S470 400 510 380 V414 a36 36 0 0 1 -36 36 H46 a36 36 0 0 1 -36 -36z" fill="url(#dune)" />
      <path d="M10 370 C140 340 260 350 350 380" fill="none" stroke="#f6e3b8" strokeWidth="2" opacity=".8" />

      {/* Notes page (back) */}
      <g transform="rotate(-7 160 190)" filter="url(#sh)">
        <rect x="58" y="70" width="210" height="260" rx="14" fill="var(--surface)" stroke="var(--line)" />
        <rect x="58" y="70" width="210" height="44" rx="14" fill="var(--surface-2)" />
        <text x="163" y="98" textAnchor="middle" direction={dir} fontSize="15" fontWeight="700" fill="var(--muted)">{t.home.illoNotes}</text>
        {[132, 152, 172, 192, 212, 232, 252, 272, 292].map((y, i) => line(80, y, i % 3 === 2 ? 110 : 166, 1))}
        <line x1="74" y1="120" x2="74" y2="315" stroke="var(--bad)" strokeOpacity=".35" />
      </g>

      {/* Summary card (middle) */}
      <g filter="url(#sh)">
        <rect x="196" y="130" width="230" height="170" rx="18" fill="var(--surface)" stroke="var(--line)" />
        <rect x="216" y="150" width="34" height="34" rx="10" fill="var(--brand)" />
        <path d="M225 160h16M225 167h16M225 174h10" stroke="var(--on-brand)" strokeWidth="2.4" strokeLinecap="round" />
        <text x="330" y="173" textAnchor="middle" direction={dir} fontSize="17" fontWeight="800" fill="var(--ink)">{t.home.illoSummary}</text>
        <rect x="216" y="202" width="150" height="14" rx="4" fill="var(--gold)" opacity=".55" />
        {line(216, 205, 140, 2)}
        {line(216, 228, 186, 2)}
        <rect x="216" y="248" width="110" height="14" rx="4" fill="var(--gold)" opacity=".55" />
        {line(216, 251, 100, 2)}
        {line(216, 274, 160, 2)}
      </g>

      {/* Quiz card (front) */}
      <g filter="url(#sh)">
        <rect x="290" y="262" width="190" height="150" rx="18" fill="var(--brand)" />
        <text x="385" y="292" textAnchor="middle" direction={dir} fontSize="15" fontWeight="800" fill="var(--on-brand)">{t.home.illoQuiz}</text>
        {[0, 1, 2].map((i) => (
          <g key={i}>
            <rect x="308" y={306 + i * 32} width="154" height="24" rx="12"
              fill={i === 1 ? 'var(--gold)' : 'var(--on-brand)'} opacity={i === 1 ? 1 : 0.16} />
            <circle cx="322" cy={318 + i * 32} r="6" fill="none" stroke={i === 1 ? '#1d1606' : 'var(--on-brand)'} strokeWidth="2" opacity={i === 1 ? 1 : 0.6} />
            {i === 1 && <path d="M318 350l3 3 5-6" stroke="#1d1606" strokeWidth="2.2" fill="none" strokeLinecap="round" />}
            <rect x="336" y={315 + i * 32} width={i === 1 ? 90 : 70} height="6" rx="3" fill={i === 1 ? '#1d1606' : 'var(--on-brand)'} opacity={i === 1 ? 0.55 : 0.4} />
          </g>
        ))}
      </g>

      {/* Sparkles */}
      <path d="M470 220l5 13 13 5-13 5-5 13-5-13-13-5 13-5z" fill="var(--gold)" className="twinkle" />
      <path d="M150 380l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="var(--surface)" opacity=".9" />
    </svg>
  );
}
