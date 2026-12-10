import { useLocation } from './lib/router';
import AppShell from './components/AppShell';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import Summarizer from './pages/Summarizer';
import Tutor from './pages/Tutor';
import QuizPage from './pages/QuizPage';
import Account from './pages/Account';

export default function App() {
  const { route, param, nav } = useLocation();
  if (route === 'home') return <Home />;
  // Keyed by navigation: following any link (a saved item, or the menu) starts the page fresh.
  return (
    <AppShell route={route}>
      {route === 'dashboard' && <Dashboard />}
      {route === 'summarize' && <Summarizer key={nav} openId={param} />}
      {route === 'tutor' && <Tutor key={nav} openId={param} />}
      {route === 'quiz' && <QuizPage key={nav} openId={param} />}
      {route === 'account' && <Account />}
    </AppShell>
  );
}
