// The <script> build: everything hangs on window.LiquidGlass and [data-glass] just works.
import { glass, auto, config, defaults, play } from './index.js';

const start = () => auto();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

export { glass, auto, config, defaults, play };
