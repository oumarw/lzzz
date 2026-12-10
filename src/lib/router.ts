import { useEffect, useState } from 'react';

// Minimal hash router (#dashboard, #summarize, #quiz/<id> …). Hash routing works on any
// static host with no server rewrites. Swap for react-router later if the app grows.
export type Route = 'home' | 'dashboard' | 'summarize' | 'tutor' | 'quiz' | 'account';
const ROUTES: Route[] = ['home', 'dashboard', 'summarize', 'tutor', 'quiz', 'account'];

/** `nav` increases on every real navigation, so pages can be remounted fresh. */
export interface Location { route: Route; param: string; nav: number }

let navCount = 0;
function read(): Location {
  const [head, ...rest] = window.location.hash.replace(/^#/, '').split('/');
  const route = ROUTES.includes(head as Route) ? (head as Route) : 'home';
  let param = '';
  try { param = route === 'home' ? '' : decodeURIComponent(rest.join('/')); } catch { /* malformed */ }
  return { route, param, nav: navCount };
}

export function useLocation() {
  const [loc, setLoc] = useState<Location>(read);
  useEffect(() => {
    const on = () => { navCount += 1; setLoc(read()); window.scrollTo({ top: 0 }); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return loc;
}

export function useRoute() {
  return useLocation().route;
}

/** Link target for a page, optionally for one saved item: href('quiz', id) → '#quiz/<id>'. */
export function href(route: Route, param?: string) {
  if (route === 'home') return '#';
  return param ? `#${route}/${encodeURIComponent(param)}` : `#${route}`;
}

export function go(route: Route, param?: string) {
  window.location.hash = route === 'home' ? '' : href(route, param).slice(1);
  if (route === 'home') window.dispatchEvent(new HashChangeEvent('hashchange'));
}

/** Point the URL at a just-saved item without remounting the page (no hashchange fires). */
export function replaceParam(route: Route, param: string) {
  history.replaceState(history.state, '', href(route, param));
}

// Hand-off of course text between tools (e.g. "make a quiz from this lesson").
let pendingText = '';
export const handoff = {
  set(text: string) { pendingText = text; },
  take() { const t = pendingText; pendingText = ''; return t; },
};
