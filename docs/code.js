// Code on the page: what is shown and a very small highlighter.
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rules = {
  html: /(<!--[\s\S]*?-->)|(<\/?[\w-]+|\/?>)|("[^"]*")|([\w:@.-]+)(?==)/g,
  js: /(\/\/.*|\/\*[\s\S]*?\*\/)|\b(import|from|export|default|const|let|function|return|if|else|for|of|new|class|await|async)\b|('[^']*'|`[^`]*`|"[^"]*")|(\b\d*\.?\d+\b)/g,
};
export function paint(text, lang) {
  let out = '', at = 0;
  for (const m of text.matchAll(rules[lang] || rules.js)) {
    const cls = m[1] ? 'c' : m[2] ? 't' : m[3] ? 's' : 'a';
    out += esc(text.slice(at, m.index)) + `<span class="${cls}">${esc(m[0])}</span>`; at = m.index + m[0].length;
  }
  return out + esc(text.slice(at));
}

const CDN = 'https://cdn.jsdelivr.net/gh/millkivey/liquid-glass@1/dist/liquid-glass.min.js';
export const snippets = (ru) => ({
  html: ['html', `<script src="${CDN}"></script>

<nav data-glass="tabs">…</nav>                                   ${ru ? '<!-- панель с каплей -->' : '<!-- a bar with a drop -->'}
<div data-glass>…</div>                                          ${ru ? '<!-- просто стекло -->' : '<!-- a pane of glass -->'}
<button data-glass="button">…</button>
<button data-glass="clear">…</button>                            ${ru ? '<!-- прозрачная, для видео -->' : '<!-- clear, for video -->'}
<label data-glass="switch"><input type="checkbox"></label>
<div data-glass="slider"><input type="range"></div>
<div data-glass="scrubber"><input type="range"></div>            ${ru ? '<!-- перемотка -->' : '<!-- to seek in a film -->'}
<h1 data-glass="text">…</h1>                                     ${ru ? '<!-- стеклянные буквы -->' : '<!-- glass letters -->'}

<script>LiquidGlass.config.sound = 0.6</script>                  ${ru ? '<!-- капли слышно -->' : '<!-- drops can be heard -->'}`],
  npm: ['js', `// npm install millkivey/liquid-glass

import { glass, auto, config } from '@millkivey/liquid-glass';

auto();                                        // ${ru ? 'всё, что помечено data-glass' : 'everything marked with data-glass'}

config.sound = 0.6;                            // ${ru ? 'капли слышно' : 'drops can be heard'}

glass('.card', { blur: 6, depth: 40 });        // ${ru ? 'или по одному' : 'or one by one'}
glass(nav, { type: 'tabs' }).select(2);
nav.addEventListener('glass:change', (e) => open(e.detail.index));

const play = glass('#play', { type: 'clear' });
play.hide();                                   // ${ru ? 'тает, а show() собирает её обратно' : 'melts away, and show() brings it back'}`],
  react: ['js', `import { useEffect, useRef } from 'react';
import { glass } from '@millkivey/liquid-glass';

export function Glass({ as: Tag = 'div', type = 'panel', options, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    glass(el, { type, ...options });
    return () => glass.remove(el);
  }, [type]);
  useEffect(() => { glass(ref.current, options); }, [options]);
  return <Tag ref={ref} {...rest} />;
}

// <Glass as="nav" type="tabs" className="bar">…</Glass>`],
  vue: ['js', `import { glass } from '@millkivey/liquid-glass';

app.directive('glass', {
  mounted: (el, { arg = 'panel', value }) => glass(el, { type: arg, ...value }),
  updated: (el, { value }) => glass(el, value),
  unmounted: (el) => glass.remove(el),
});

// <nav v-glass:tabs class="bar">…</nav>
// <div v-glass="{ blur: 8 }">…</div>`],
});
