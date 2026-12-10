import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { go, type Route } from '../lib/router';
import Icon from './Icon';
import LangSwitcher from './LangSwitcher';
import Logo from './Logo';
import { AiPill } from './AiStatus';
import { useSession } from '../services/auth';
import '../styles/app.css';
import '../styles/account.css';

const items: { route: Route; icon: string; key: 'dashboard' | 'summarize' | 'tutor' | 'quiz' }[] = [
  { route: 'dashboard', icon: 'grid', key: 'dashboard' },
  { route: 'summarize', icon: 'doc', key: 'summarize' },
  { route: 'tutor', icon: 'chat', key: 'tutor' },
  { route: 'quiz', icon: 'check', key: 'quiz' },
];

/** Layout for the logged-in area: sidebar on desktop, bottom tab bar on mobile. */
export default function AppShell({ route, children }: { route: Route; children: ReactNode }) {
  const { t } = useI18n();
  const session = useSession();
  const accountLabel = session ? t.nav.account : t.nav.signIn;
  const link =(i: (typeof items)[number], cls: string) => (
    <a key={i.route} href={`#${i.route}`} className={cls} aria-current={route === i.route ? 'page' : undefined}>
      <Icon name={i.icon} size={22} />
      <span>{t.nav[i.key]}</span>
    </a>
  );
  return (
    <div className="shell">
      <aside className="side">
        <Logo onClick={() => go('home')} />
        <nav className="side-nav" aria-label={t.nav.menu}>
          <a href="#" className="side-link" onClick={(e) => { e.preventDefault(); go('home'); }}>
            <Icon name="home" size={22} /><span>{t.nav.home}</span>
          </a>
          {items.map((i) => link(i, 'side-link'))}
        </nav>
        <div className="side-foot">
          <a href="#account" className="side-link side-account" aria-current={route === 'account' ? 'page' : undefined}>
            <Icon name="user" size={22} /><span>{accountLabel}</span>
          </a>
          <AiPill />
          <LangSwitcher />
        </div>
      </aside>

      <header className="topbar">
        <Logo onClick={() => go('home')} />
        <div className="top-actions">
          <LangSwitcher />
          <a href="#account" className="top-account" aria-label={accountLabel} title={accountLabel}
            aria-current={route === 'account' ? 'page' : undefined}>
            <Icon name="user" size={20} />
          </a>
        </div>
      </header>

      <main className="main" id="main">{children}</main>

      <nav className="tabbar" aria-label={t.nav.menu}>
        {items.map((i) => link(i, 'tab'))}
      </nav>
    </div>
  );
}

export function PageHead({ title, sub, icon, aside }: { title: string; sub: string; icon: string; aside?: ReactNode }) {
  return (
    <div className="page-head">
      <span className="page-icon"><Icon name={icon} size={26} /></span>
      <div className="page-head-text">
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {aside}
    </div>
  );
}
