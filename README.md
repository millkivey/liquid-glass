<p align="center">
  <a href="https://duskyr.com/glass/"><img src="docs/img/preview.webp" width="100%" alt="The words Liquid Glass, made of glass, burst into drops over a field of flowers and run together again. Then an ordinary tab bar turns into glass when one attribute is added to it."></a>
</p>

<h1 align="center">Liquid Glass</h1>

<p align="center">Real refraction for any website. One attribute, no dependencies.</p>

<p align="center">
  <b><a href="https://duskyr.com/glass/">Live demo</a></b>
  &nbsp;·&nbsp;
  <b><a href="https://duskyr.com/glass/learn/">How it’s made, step by step</a></b>
  &nbsp;·&nbsp;
  <a href="README.ru.md">По-русски</a>
</p>

Most “glass” on the web is a blurred rectangle. Real glass is clear in the middle and bends the picture at its edge. This library works that bend out from the shape of the glass, with Snell’s law, and lets the browser apply it to whatever lies behind: a photo, text, a film that is playing.

https://github.com/user-attachments/assets/5c6529cc-603f-49d2-bb69-b5ab6429b2bc

## Put it on your site

```html
<script src="https://cdn.jsdelivr.net/gh/millkivey/liquid-glass@1/dist/liquid-glass.min.js"></script>

<nav class="bar" data-glass="tabs">
  <a href="#home" class="active">Home</a>
  <a href="#chats">Chats</a>
  <a href="#photos">Photos</a>
</nav>
```

That’s all. The bar turns into glass and a drop lies down on the selected tab. Tap another tab and the drop flies there, or pick it up and drag it. Size, corners, colours and links are read from your page as they are. Take the attribute away and the element is exactly what it was.

Then name the picture behind the glass, once, on any parent. Safari and Firefox need it, [here is why](#browsers):

```html
<body data-glass-source="#wallpaper">
```

With a bundler:

```
npm install millkivey/liquid-glass
```

```js
import { glass, auto } from '@millkivey/liquid-glass';

auto();                                    // everything marked with data-glass, now and later
glass('.card', { blur: 6, depth: 40 });    // or one by one
```

## What can be glass

| `data-glass` | Put it on | What you get |
| --- | --- | --- |
| `panel`, or left empty | any element | A pane of glass behind the content. |
| `tabs` | a row or a column of links, buttons or radio labels | A glass bar with a drop on the selected one. |
| `button` | a button or a link | It grows under a finger and gets lighter. A coloured button keeps its colour. |
| `clear` | anything that floats over photos and video | Glass with no colour of its own, only the picture behind it, bent. |
| `switch` | a `<label>` with a checkbox in it | A switch with a drop for a knob. |
| `slider` | an element with a range input in it | The same for a slider. |
| `scrubber` | an element with a range input in it | The bar under a film. There is no knob, you take hold of it anywhere. |
| `text` | a heading | Letters of glass. Over a picture they break into drops when touched. |

Underneath are ordinary links, checkboxes and range inputs, so keyboards, forms and screen readers work the way they did before.

## Change the look

Every number is a CSS variable:

```css
.bar {
  background: #fff;           /* becomes the tint of the glass, thinned to a half */
  border-radius: 33px;

  --glass-bezel: 30;          /* a wider curved edge */
  --glass-depth: 40;          /* thicker glass bends more */
  --glass-blur: 4;            /* a little frost */
  --glass-drop-zoom: 1.2;     /* the drop magnifies more */
  --glass-accent: #2f74e6;    /* the selected tab */
}
```

The easiest way to find your numbers is to turn the knobs [in the demo](https://duskyr.com/glass/#settings) and copy what you like.

| Variable | Default | |
| --- | --- | --- |
| `--glass-bezel` | 21 | Width of the curved edge, px. |
| `--glass-depth` | 24 | Thickness of the glass, px. |
| `--glass-gap` | 10 | How far it floats above the page, px. More bends more at the rim. |
| `--glass-ior` | 1.5 | Refractive index: 1 air, 1.33 water, 1.5 glass, 2.4 diamond. |
| `--glass-profile` | `soft` | Shape of the edge: `round`, `soft`, `drop`, or `lip`, which is turned up like the rim of a saucer. |
| `--glass-blur` | 1 | Frost, px. 0 is perfectly clear. |
| `--glass-saturate` | 1.5 | 1 leaves the colours as they are. |
| `--glass-bright` | 1 | Above 1 the page looks brighter through the glass. |
| `--glass-rainbow` | 0 | How far the colours part along the rim, px. |
| `--glass-zoom` | 1 | Above 1 the whole pane magnifies. |
| `--glass-scale` | 1 | Edge, thickness, frost, rainbow and light, all times this. For things that are drawn large. |
| `--glass-light` | 0 | Where the lamp is, degrees clockwise from the top. |
| `--glass-shine` | 0.2 | The thin bright line on the edge. |
| `--glass-back` | 1 | How much of that light comes out on the far side. |
| `--glass-side` | 0 | How much of the line runs all the way round. |
| `--glass-rim` | 1 | Thickness of the line, px. |
| `--glass-glow` | 0 | The soft light behind the line. |
| `--glass-shade` | 0.08 | The dark hairline around the glass. |
| `--glass-amount` | 1 | 0 is no glass at all. Cheap to animate. |

These are the numbers of a plain pane. Buttons, clear glass, letters and white glass start from their own, tuned for what they are.

The drop in tabs, switches and sliders has the same variables under `--glass-drop-…`, and some more:

| Variable | Default | |
| --- | --- | --- |
| `--glass-drop-zoom` | 1.13 | How much larger the label under the drop gets. |
| `--glass-drop-rainbow` | 1.1 | How far the colours part along its rim, px. |
| `--glass-drop-rush` | 2.4 | How many times further at full speed. |
| `--glass-drop-glint` | 0 | How bright the rainbow is that runs along its rim while it moves, 0 to 1. The knobs of switches and sliders have 1. |
| `--glass-drop-grow` | 0.16 | What it gains on every side when it lifts, as a part of its height. |
| `--glass-drop-wide` | 1.33 | How many times more than that at its ends. |
| `--glass-drop-speed` | 16.6 | How quickly it flies to another place: 10 is slow, 30 is snappy. |
| `--glass-drop-stretch` | 1 | How much it gives on the way: 0 is a stone, 1 is water. |

And the colours:

| Variable | |
| --- | --- |
| `--glass-tint` | The colour of the glass. By default the element’s own background, thinned to a half. |
| `--glass-tone` | `light` or `dark`. By default the glass is light where the text is dark, and the other way round. |
| `--glass-accent` | The selected tab, a switch that is on, the filled part of a slider. |
| `--glass-pill` | The drop while it lies still. |
| `--glass-track` | The track of a switch, a slider and a scrubber. |
| `--glass-solid` | What replaces the glass for people who ask their system for less transparency. |

## From JavaScript

The same options without the prefix. With the script tag everything hangs on `window.LiquidGlass`.

```js
const bar = glass('.bar', { type: 'tabs', blur: 4, drop: { zoom: 1.2 } });

bar.select(2);
bar.set({ depth: 40 });
bar.el.addEventListener('glass:change', (e) => console.log(e.detail.index, e.detail.item));
bar.destroy();                             // the element is what it was

glass.get(element);                        // the controller of something marked with data-glass
```

## Over video

```html
<div class="player" data-glass-source="video">
  <video src="film.mp4"></video>
  <button data-glass="clear" aria-label="Pause">…</button>
  <div data-glass="scrubber"><input type="range" aria-label="Seek"></div>
</div>
```

Clear glass does not fade in and out. It gathers out of the light behind it and melts back:

```js
const key = glass.get(document.querySelector('.player button'));

key.hide();                                // ends with the event glass:hidden
key.show();                                // ends with the event glass:shown
```

The element keeps its place in the layout all the while. Panes, buttons and tab bars can do the same.

## Letters

```html
<img id="photo" src="photo.jpg" alt="">
<h1 data-glass="text" data-glass-source="#photo">Hello</h1>
```

Name an `<img>`, a `<video>` or a `<canvas>` and the letters are liquid: touch them and they break into drops, leave them alone and they run together again. `glass.get(h1).splash(x, y)` does it from a script, `gather()` starts with scattered drops and brings the word together.

The heading stays a heading. Search engines, translators and screen readers see ordinary text.

The picture has to come from your own site or be sent with CORS, a shader may not look at others. Without a picture, or on a machine that is too slow for it, you get glass letters that lie still.

## React and Vue

```jsx
import { useEffect, useRef } from 'react';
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

// <Glass as="nav" type="tabs" className="bar">…</Glass>
```

```js
import { glass } from '@millkivey/liquid-glass';

app.directive('glass', {
  mounted: (el, { arg = 'panel', value }) => glass(el, { type: arg, ...value }),
  updated: (el, { value }) => glass(el, value),
  unmounted: (el) => glass.remove(el),
});

// <nav v-glass:tabs class="bar">…</nav>
// <div v-glass="{ blur: 8 }">…</div>
```

The selected tab is found by `aria-selected`, `aria-current`, `data-state="active"`, a checked radio or a class like `active`, so routers and headless UI kits work as they are.

## Browsers

**Chrome, Edge and other Chromium browsers** bend the live page, whatever is on it: video, scrolling text, other glass.

**Safari and Firefox** do not let a page bend what is behind an element yet. Name the background in `data-glass-source` and the glass bends an exact copy of it. Without that you get frosted glass.

Checked in Chromium 153 and 158, Firefox 144 and WebKit 26.5, the engine of Safari. If something looks off on your device, [an issue](https://github.com/millkivey/liquid-glass/issues) with a screenshot helps.

People who ask their system for less motion get less motion, those who ask for less transparency get a solid colour, and in high contrast mode there are plain outlines.

## How it’s made

1. **Shape.** Cut the pane through: it is flat in the middle and curved at the rim. If `t` runs from 0 at the rim to 1 where the flat top begins, the height is `(1 − (1 − t)⁴)^¼`.
2. **Bend.** Where the surface is tilted by `a`, the line of sight turns: `sin a = n · sin b`. It travels down through the glass and lands `(height + gap) · tan(a − b)` to the side.
3. **Map.** Write that shift down as a picture. Red says how far along x, green how far along y, and 128 means “stay where you are”.
4. **Move.** An SVG filter with `feDisplacementMap` reads the map and moves the pixels. `backdrop-filter: url(#…)` points it at the page behind the element.
5. **Rainbow.** Read the picture three times: green where it belongs, red a little one way along the rim, blue a little the other way.
6. **Light.** A thin line where the rim faces the lamp, a second one on the far side, where the light comes out again, and a dark hairline around it all.
7. **Movement.** Water would like to keep the speed it had a moment ago. Speeding up, the drop is pulled long and flat. Braking, it runs on into its own front and stands up, short and tall. At an even pace it is round again.

[The lesson](https://duskyr.com/glass/learn/) goes through all of it, with something to pull and turn on every step. [minimal.html](docs/learn/minimal.html) is the whole effect in a hundred lines, without the library. Take it apart and build your own.

Where to look in the code:

| File | What is in it |
| --- | --- |
| [src/optics.js](src/optics.js) | The shapes of the edge and Snell’s law. No DOM. |
| [src/paint.js](src/paint.js) | The maps and the light. |
| [src/lens.js](src/lens.js) | The SVG filter. |
| [src/water.js](src/water.js) | How the drop moves and stretches. No DOM. |
| [src/glint.js](src/glint.js) | The thin rainbow that runs round the knob of a slider. |
| [src/mirror.js](src/mirror.js), [src/copy.js](src/copy.js) | The copy of the page for Safari and Firefox. |
| [src/liquid.js](src/liquid.js), [src/beads.js](src/beads.js) | Letters that break into drops: the shader and the beads. |

## Work on it

```
npm install
npm run dev      # the site, on http://localhost:4173/docs/
npm run build    # src/ → dist/
npm test
node scripts/site.mjs ../site    # a copy of the site for a server of your own
```

## Licence

[MIT](LICENSE). Use it wherever you like, also in things you sell. The pictures are AI-generated and come with it. The Inter font has [a licence of its own](docs/fonts/OFL.txt), just as free. The Duskyr name and logo are not included.

Not affiliated with Apple. Liquid Glass is the name Apple gave its design language; this is an independent take on the idea, written from scratch for the web.

Made by Duskyr. Our bots are on Telegram: [@duskyrbot](https://t.me/duskyrbot) and [@duskyrai](https://t.me/duskyrai).
