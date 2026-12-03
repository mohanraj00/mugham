// The theme of a gallery screen. The page reads two query keys: pack (slate or harbor) and mode (light or dark).
// A pack is a style sheet in src/styles/. Without a pack, the page uses the default kit theme. Without a mode, the
// page follows the browser preference. tools/screens.mjs opens each screen with each pack and each mode.
export const PACKS = ['slate', 'harbor'];

export async function applyTheme(url = location.href) {
  const params = new URL(url).searchParams;
  const pack = params.get('pack');
  const mode = params.get('mode');
  if (mode === 'light' || mode === 'dark') document.documentElement.dataset.muMode = mode;
  if (!PACKS.includes(pack)) return;
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL(`../../src/styles/theme-${pack}.css`, import.meta.url).href;
  // The page marks the pack only after its style sheet loads, so tools/screens.mjs can refuse a missing pack.
  const loaded = await new Promise((done) => {
    style.addEventListener('load', () => done(true));
    style.addEventListener('error', () => done(false));
    document.head.append(style);
  });
  if (loaded) document.documentElement.dataset.screenPack = pack;
}

// The links that select a theme. Each link keeps the current mode.
export function themeLinks(nav) {
  const params = new URL(location.href).searchParams;
  const current = PACKS.includes(params.get('pack')) ? params.get('pack') : 'default';
  for (const pack of ['default', ...PACKS]) {
    const link = document.createElement('a');
    const next = new URLSearchParams(params);
    if (pack === 'default') next.delete('pack');
    else next.set('pack', pack);
    link.href = '?' + next.toString();
    link.textContent = pack[0].toUpperCase() + pack.slice(1);
    if (pack === current) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
}
