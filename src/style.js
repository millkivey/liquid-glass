// All the CSS the library needs. `:where()` keeps it at zero specificity, so any
// rule of yours wins without !important.
const css = `
:where(.lg-host){position:relative;box-shadow:0 6px 24px rgba(0,0,0,.08)}
.lg-host{isolation:isolate}
.lg-host[data-lg-bare]{background-color:transparent!important}
.lg-host[data-lg-cast]{box-shadow:none!important}
.lg-host[data-lg-away]{visibility:hidden!important}
.lg-host[data-lg-coming]>:not(lg-layer){opacity:var(--lg-ink-o)!important;filter:var(--lg-ink-f)!important;scale:var(--lg-ink-s)!important;transition:none!important}
.lg-host[data-lg-coming=text]{color:var(--lg-ink-c)!important}
.lg-host[data-lg-busy]{transition-property:color,background-color,border-color,box-shadow,opacity!important}
lg-layer{display:block;box-sizing:border-box;margin:0!important;padding:0!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;float:none!important}
lg-layer,.lg-ink *,.lg-bent *,.lg-glint{pointer-events:none!important}
.lg-pane,.lg-pane>*,.lg-drop>*,.lg-top>*{position:absolute;inset:0;border-radius:inherit}
.lg-pane{z-index:-1}
.lg-view{overflow:hidden}
.lg-shaped{overflow:visible}
.lg-tint::after,.lg-wash::after{content:"";position:absolute;inset:0;border-radius:inherit;background:#fff;opacity:calc(var(--lg-more,0)*var(--lg-held,0))}
.lg-light{border-style:solid;border-color:transparent;border-radius:0!important}
.lg-bent{position:absolute;inset:0;transform:translate(0,0)}
.lg-room{position:absolute;left:0;top:0;transform-origin:0 0}
.lg-space{position:absolute;left:80px;top:80px}
.lg-wash,.lg-ghost{position:absolute;left:0;top:0}
.lg-flood{inset:-80px}
.lg-ghost.lg-ghost{z-index:auto;box-shadow:none}

.lg-bed,.lg-groove,.lg-eye{position:absolute}
.lg-groove{z-index:2}.lg-eye{z-index:-1}
.lg-bed>canvas,.lg-groove>canvas,.lg-eye>canvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;opacity:1!important;transform:none!important;filter:none!important;background:none!important;transition:none!important}

.lg-stage{position:fixed;left:0;top:0;width:200px;height:60px;z-index:2147483647;opacity:.004}
.lg-drop,.lg-top,.lg-rest{position:absolute;left:0;top:0;transform-origin:50% 50%}
.lg-drop,.lg-top,.lg-veil{z-index:2;display:none}
.lg-veil{position:absolute;inset:-60px;border:60px solid transparent}
.lg-top>.lg-glint{width:100%;height:100%}
.lg-drop::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:0 1px 8px rgba(0,0,0,.15);opacity:var(--lg-up,0)}
.lg-ink{position:absolute;inset:-60px;color:var(--lg-accent);border-radius:0}
.lg-sheet{overflow:hidden;transform:translate(0,0)}
.lg-skin,.lg-skin>.lg-wash{position:absolute;inset:0}
.lg-ink>*{scale:var(--lg-big,1)!important}

.lg-tabs{-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
.lg-tabs>.lg-drop,.lg-tabs>.lg-veil,.lg-tabs>.lg-well,.lg-tabs>.lg-ink,.lg-tabs>.lg-top,.lg-tabs>.lg-pill{z-index:-1}
.lg-well{position:absolute;display:none}.lg-well>*{position:absolute;inset:0;border-radius:inherit}
.lg-tabs [data-lg-item]{background:none!important;box-shadow:none!important}
.lg-tabs[data-lg-accent] [data-lg-on]{color:var(--lg-accent)!important}
.lg-tabs[data-lg-live] [data-lg-item]{color:var(--lg-idle)!important;transition:none!important}
.lg-tabs[data-lg-live] [data-lg-item] *{transition:none!important}
.lg-tabs[data-lg-live=done] [data-lg-on]{color:var(--lg-accent)!important}
.lg-pill{background:var(--glass-pill,var(--lg-pill))}
.lg-host[data-lg-coming]>.lg-pill{opacity:var(--lg-ink-o)!important}

:where(.lg-switch,.lg-slider,.lg-scrubber){box-shadow:none;vertical-align:middle;-webkit-tap-highlight-color:transparent;--lg-on:var(--glass-accent,#34c759)}
:where(.lg-switch){display:inline-block;width:calc(64px*var(--glass-scale,1));height:calc(28px*var(--glass-scale,1));border-radius:99px;cursor:pointer}
:where(.lg-slider){display:block;height:calc(28px*var(--glass-scale,1));--lg-on:var(--glass-accent,#0a84ff)}
:where(.lg-scrubber){display:block;height:calc(28px*var(--glass-scale,1));cursor:pointer;--lg-on:var(--glass-accent,currentColor)}
.lg-switch{touch-action:pan-y;-webkit-user-select:none;user-select:none}
.lg-scrubber{touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.lg-scrubber input{pointer-events:none!important}
.lg-switch input,.lg-slider input,.lg-scrubber input{position:absolute;inset:0;z-index:3;width:100%;height:100%;margin:0;padding:0;border:0;opacity:0;cursor:inherit;-webkit-appearance:none;appearance:none}
.lg-switch input{outline-color:transparent;transition:outline-color 1ms}
.lg-switch input:checked{outline-color:#0001}
.lg-slider input{touch-action:pan-y;cursor:pointer}
.lg-slider input::-webkit-slider-thumb{-webkit-appearance:none;width:calc(38px*var(--glass-scale,1));height:calc(28px*var(--glass-scale,1))}
.lg-slider input::-moz-range-thumb{width:calc(38px*var(--glass-scale,1));height:calc(28px*var(--glass-scale,1));border:0}
.lg-switch:has(:focus-visible),.lg-slider:has(:focus-visible),.lg-scrubber:not([data-lg-hand]):has(:focus-visible){outline:2px solid var(--lg-on);outline-offset:3px;border-radius:99px}
.lg-track{position:absolute;border-radius:99px;background:var(--glass-track,rgba(120,120,128,.3))}
.lg-switch .lg-track{inset:0}
.lg-slider .lg-track{left:0;right:0;top:calc(50% - 3px*var(--glass-scale,1));height:calc(6px*var(--glass-scale,1))}
.lg-scrubber .lg-track{overflow:hidden;isolation:isolate;background:var(--glass-track,color-mix(in srgb,currentColor 24%,transparent))}
.lg-fill{position:absolute;inset:0;border-radius:inherit;background:var(--lg-on)}
.lg-knob{z-index:1;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.16),0 0 1px rgba(0,0,0,.2)}
.lg-switch:has(:disabled),.lg-slider:has(:disabled),.lg-scrubber:has(:disabled){opacity:.45;cursor:default}

:where(.lg-button){cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;box-shadow:0 2px 8px rgba(0,0,0,.08)}
.lg-button{-webkit-user-select:none;user-select:none}
.lg-glow{opacity:0;background:radial-gradient(circle farthest-side at var(--lg-x,50%) var(--lg-y,50%),rgba(255,255,255,.24),rgba(255,255,255,.12) 80%)}

:where(.lg-menu){display:inline-grid;box-sizing:border-box;min-width:calc(44px*var(--glass-scale,1));height:calc(44px*var(--glass-scale,1));border-radius:calc(22px*var(--glass-scale,1));background:#fff;color:#111;box-shadow:none;z-index:20}
:where(.lg-key){display:grid;place-items:center;width:100%;height:100%;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
:where(.lg-list){position:absolute;top:calc(-9px*var(--glass-scale,1));right:0;box-sizing:border-box;min-width:calc(166px*var(--glass-scale,1));margin:0;padding:calc(8px*var(--glass-scale,1));border-radius:calc(24px*var(--glass-scale,1));font-size:calc(15.5px*var(--glass-scale,1));line-height:1.2;text-align:left;list-style:none}
:where(.lg-item){display:flex;align-items:center;gap:calc(12px*var(--glass-scale,1));box-sizing:border-box;width:100%;height:calc(44px*var(--glass-scale,1));margin:0;padding:0 calc(14px*var(--glass-scale,1)) 0 calc(12px*var(--glass-scale,1));border:0;border-radius:calc(16px*var(--glass-scale,1));background:none;color:inherit;font:inherit;text-align:inherit;text-decoration:none;white-space:nowrap;cursor:pointer}
:where(.lg-item) :where(svg){flex:none;width:calc(21px*var(--glass-scale,1));height:calc(21px*var(--glass-scale,1))}
.lg-key,.lg-item{-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:none}
.lg-menu>.lg-pane{inset:auto;border-radius:0}
.lg-menu .lg-skin>.lg-tint{position:absolute;inset:0}
.lg-cast{position:absolute;box-shadow:0 calc(2px + 4px*var(--lg-far,0)) calc(8px + 18px*var(--lg-far,0)) rgba(0,0,0,.1)}
.lg-list{position:absolute;background:none!important;box-shadow:none!important;transform-origin:50% 50%}
.lg-menu:not([data-lg-list])>.lg-list{display:none!important}
.lg-menu[data-lg-open]>.lg-key{pointer-events:none}
.lg-menu[data-lg-up]>.lg-list{top:auto;bottom:calc(-9px*var(--glass-scale,1))}
.lg-menu[data-lg-side=start]>.lg-list{left:0;right:auto}
.lg-menu[data-lg-side=end]>.lg-list{left:auto;right:0}
.lg-item{transition:background-color .16s}
@media (hover:hover){.lg-item:hover{background-color:color-mix(in srgb,currentColor 5%,transparent)}}
.lg-item[data-lg-over],.lg-item:focus-visible{background-color:color-mix(in srgb,currentColor 14%,transparent);outline:none}
.lg-item:disabled,.lg-item[aria-disabled=true]{opacity:.4;cursor:default}

:where(.lg-letters){box-shadow:none}
.lg-letters,.lg-letters *{color:transparent!important;-webkit-text-fill-color:transparent!important}
.lg-letters::selection,.lg-letters ::selection{color:transparent;-webkit-text-fill-color:transparent;background:rgba(255,255,255,.35)}
.lg-letters>.lg-pane,.lg-letters>.lg-pane>*{border-radius:0}
.lg-pic{width:100%;height:100%}
.lg-liquid{touch-action:pan-y;cursor:default;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none}
.lg-liquid[data-lg-held]{-webkit-user-select:none;user-select:none}
@media (pointer:coarse){.lg-liquid{-webkit-user-select:none;user-select:none}}
.lg-liquid .lg-wet{inset:auto}
.lg-float{position:absolute;inset:0;width:100%;height:100%}

@media (prefers-reduced-transparency:reduce){.lg-tint,.lg-skin>.lg-wash{background:var(--glass-solid,Canvas)!important}.lg-skin>.lg-wash{opacity:1!important}}
@media (forced-colors:active){.lg-pane,.lg-drop,.lg-veil{display:none!important}.lg-host{border:1px solid CanvasText}.lg-letters,.lg-letters *{color:CanvasText!important;-webkit-text-fill-color:CanvasText!important}}
`;
let done = false;
export function addStyle() {
  if (done || typeof document === 'undefined') return;
  done = true;
  const s = document.createElement('style');
  s.dataset.liquidGlass = ''; s.textContent = css;
  document.head.prepend(s);
}
