export default function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <a className="logo" href="#" onClick={(e) => { if (onClick) { e.preventDefault(); onClick(); } }} dir="ltr">
      <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--brand)" />
        <path d="M7 12l9-4.5 9 4.5-9 4.5z" fill="var(--gold)" />
        <path d="M11 14.5v5c0 2.4 10 2.4 10 0v-5" fill="none" stroke="var(--on-brand)" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span>StudyMate<b>AI</b></span>
    </a>
  );
}
