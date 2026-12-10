import { useI18n } from '../i18n';
import { go, type Route } from '../lib/router';
import HeroArt from '../components/HeroArt';
import Icon from '../components/Icon';
import LangSwitcher from '../components/LangSwitcher';
import Logo from '../components/Logo';
import '../styles/home.css';

export default function Home() {
  const { t } = useI18n();
  const h = t.home;
  const features: { icon: string; title: string; text: string; route: Route }[] = [
    { icon: 'doc', title: h.f1Title, text: h.f1Text, route: 'summarize' },
    { icon: 'chat', title: h.f2Title, text: h.f2Text, route: 'tutor' },
    { icon: 'check', title: h.f3Title, text: h.f3Text, route: 'quiz' },
  ];

  return (
    <div className="home">
      <header className="home-head">
        <Logo />
        <nav className="home-nav" aria-label="Main">
          <a href="#features-list" onClick={(e) => { e.preventDefault(); document.getElementById('features-list')?.scrollIntoView({ behavior: 'smooth' }); }}>{h.ctaSecondary}</a>
        </nav>
        <div className="home-head-end">
          <LangSwitcher />
          <button className="btn btn-primary head-cta" onClick={() => go('dashboard')}>{t.nav.openApp}</button>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">{h.eyebrow}</span>
          <h1>{h.title}</h1>
          <p className="lead">{h.lead}</p>
          <div className="lang-pick">
            <span className="label"><Icon name="globe" size={18} /> {h.chooseLang}</span>
            <LangSwitcher full />
          </div>
          <div className="hero-ctas">
            <button className="btn btn-primary" onClick={() => go('dashboard')}>
              {h.ctaPrimary} <Icon name="arrow" className="flip" />
            </button>
          </div>
        </div>
        <div className="hero-pic"><HeroArt /></div>
      </section>

      <section className="band features" id="features-list">
        <h2>{h.featuresTitle}</h2>
        <div className="feature-grid">
          {features.map((f) => (
            <button key={f.route} className="feature card" onClick={() => go(f.route)}>
              <span className="feature-icon"><Icon name={f.icon} size={24} /></span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
              <span className="feature-go">{t.nav.openApp} <Icon name="arrow" size={16} className="flip" /></span>
            </button>
          ))}
        </div>
      </section>

      <section className="band steps-band">
        <div className="steps-wrap">
          <h2>{h.stepsTitle}</h2>
          <ol className="steps">
            {[h.s1, h.s2, h.s3].map((s, i) => (
              <li key={i}><span className="step-n">{i + 1}</span><p>{s}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band lang-band">
        <div className="greet" aria-hidden="true">
          <span lang="fr">Bonjour</span><span lang="ar" dir="rtl">مرحبا</span><span lang="en">Hello</span>
        </div>
        <div>
          <h2>{h.langTitle}</h2>
          <p>{h.langText}</p>
        </div>
      </section>

      <section className="band status-band">
        <div className="status-note card">
          <Icon name="plug" size={22} />
          <div><strong>{h.statusTitle}</strong><p>{h.statusText}</p></div>
        </div>
      </section>

      <footer className="home-foot">
        <Logo />
        <p>{h.footer}</p>
      </footer>
    </div>
  );
}
