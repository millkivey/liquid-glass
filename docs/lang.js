// English or Russian. Both texts are in the page, this only says which one is shown.
(() => {
  const root = document.documentElement, ask = new URLSearchParams(location.search).get('lang');
  let saved = null; try { saved = localStorage.getItem('lang'); } catch { /* private mode */ }
  const title = document.querySelector('title'), titles = { en: title.textContent, ru: title.dataset.ru || title.textContent };
  const set = (l) => { root.lang = l; document.title = titles[l]; document.dispatchEvent(new Event('lang')); };
  const first = ask || saved || (/^(ru|uk|be|kk)/.test(navigator.language) ? 'ru' : 'en');
  set(first === 'ru' ? 'ru' : 'en');
  addEventListener('click', (e) => {
    if (!e.target.closest?.('[data-lang]')) return;
    const l = root.lang === 'ru' ? 'en' : 'ru';
    try { localStorage.setItem('lang', l); } catch { /* private mode */ }
    set(l);
  });
})();
