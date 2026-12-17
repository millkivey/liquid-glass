<p align="center">
  <a href="https://duskyr.com/glass/"><img src="docs/img/preview.webp" width="100%" alt="The words Liquid Glass, made of glass, burst into drops over a lagoon at sunset and run together again, and light passes over them. Then an ordinary tab bar turns into glass when one attribute is added to it."></a>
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
| `menu` | a box with a button in it and, after it, what that opens | The button turns into a menu and back, and is one piece of glass all the time. |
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
| `--glass-profile` | `soft` | Shape of the edge: `round`, `soft`, `drop`, or `lip`, which is turned up like the rim of a saucer. With `dome` and `bowl` the rim simply looks `--glass-depth` px inwards, whatever the glass is made of. |
| `--glass-blur` | 1 | Frost, px. 0 is perfectly clear. |
| `--glass-saturate` | 1.5 | 1 leaves the colours as they are. |
| `--glass-contrast` | 1 | Below 1 dark and light come nearer to each other, and letters on the glass can be read on anything. |
| `--glass-bright` | 1 | Above 1 the page looks brighter through the glass. |
| `--glass-rainbow` | 0 | How far the colours part along the rim, px. |
| `--glass-zoom` | 1 | Above 1 the whole pane magnifies. |
| `--glass-sway` | 0 | How much the page sways in it while the glass is carried about: 0 as in a window, 1 as in water. Drops and menus have 1. |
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
| `--glass-drop-smear` | 1 | How far its rim draws out a label or a badge it passes over, 0 to 1. |
| `--glass-drop-veil` | 1 | How much of its bar’s colour stays in it, 0 to 1. |
| `--glass-drop-frost` | 1 | How much of its bar’s frost stays in it. With both at 0 the drop is as clear as water. |

There is another kind of drop, a loupe:

```css
.bar { --glass-drop-kind: loupe; }
```

It is one thick lens. It lifts off its bar and shows everything under it a little larger, the page, the bar and the labels, and at its rim they flow into the glass. Where such a bar lies on a picture that the page has named, it is as clear as a window, and you see the picture bend in it. Anywhere else there may be words under it, so there it is frosted. The variables are the same, only the numbers it begins with are its own. It is made after the bottom tabs of [AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass), and it is at work [in the demo](https://duskyr.com/glass/#turns).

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

## A button that turns into a menu

```html
<div class="more" data-glass="menu">
  <button aria-label="More">⋯</button>
  <div>
    <button>Share</button>
    <button>Copy link</button>
    <a href="/help">Help</a>
  </div>
</div>
```

There are two things in the box: the button, and what it turns into. A drop comes out of the button, grows into the menu and takes the button along. It opens as soon as it is pressed, and the same finger can go right on to an item and let go there. The arrow keys and Escape work as in any menu.

Size, padding and corners of the button and the list are yours, in ordinary CSS, and there are decent ones to begin with. Where there is no room below it opens upwards, and to the other side where it would stick out of the window.

On a picture that the page has named it is as clear as a window and bends what lies under it. Anywhere else it is frosted, because nobody can read letters on letters. `--glass-blur` replaces both with a frost of your own.

```js
const menu = glass.get(document.querySelector('.more'));

menu.open();                               // also menu.close(), menu.toggle() and menu.opened
menu.el.addEventListener('glass:open', () => {});       // and glass:close
```

It closes after a choice. `event.preventDefault()` on the click of an item keeps it open.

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

Name an `<img>`, a `<video>` or a `<canvas>` and the letters are liquid: touch them and they break into drops, leave them alone and they run together again. `glass.get(h1).splash(x, y)` does it from a script, `gather()` starts with scattered drops and brings the word together. The light on the letters turns towards the pointer, and passes over a word once when it is whole again.

Give the `<img>` another `src`, or put another picture in its place, and the letters fade over to it. A large photo takes a moment to unpack. `await glass.get(h1).ahead(img)` does that before you show it, and then nothing stumbles.

The heading stays a heading. Search engines, translators and screen readers see ordinary text.

The picture has to come from your own site or be sent with CORS, a shader may not look at others. Without a picture, or on a machine that is too slow for it, you get glass letters that lie still.

## Sound

```js
LiquidGlass.config.sound = 0.6;            // 0 is silent, and that is how it starts; 1 is loud
```

It sounds like water. Letters break up with a small splash, the drops trickle on their way, and each of them can be heard as it comes home. At the end it is simply quiet. Tabs and switches let one drop fall when theirs has landed, but only if a person has sent it there and not a script.

There are no audio files. What we hear of water are the bubbles in it, and a bubble is easy to work out: one clean tone, the smaller the higher, that climbs a little and is gone within a few hundredths of a second. Every drop is a new one, so no two of them sound quite the same. For things of your own there are `play('drop')`, `play('splash')` and `play('trickle')`.

Browsers keep a page quiet until its reader has tapped, clicked or typed something, so whatever moves before that is silent. And give people a button to switch the sound off: `config.sound = 0`.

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

**Safari and Firefox** do not let a page bend what is behind an element yet. So name the background in `data-glass-source`. Over a photo or a film a shader then draws the glass on the graphics card, which even a phone hardly notices. Any other background is copied and the copy is bent, and that is slower. Without a name you get frosted glass. A shader may look at a picture from another site only if that site allows it and the picture has the `crossorigin` attribute, otherwise it is copied as well.

**Chrome on Android** can bend the live page, too. But there the graphics chip has to put the whole window away and fetch it back for every piece of glass, and again in every frame. So glass over a photo or a film that you have named is drawn by the shader there, as in Safari, and only the rest bends the live page.

Checked in Chromium 153 and 158, Chrome 157 on an Android phone, Firefox 144 and WebKit 26.5, the engine of Safari. If something looks off on your device, [an issue](https://github.com/millkivey/liquid-glass/issues) with a screenshot helps. If it is slow there, open [the demo with `?fps`](https://duskyr.com/glass/?fps) first: it counts the frames per second in every section.

People who ask their system for less motion get less motion, those who ask for less transparency get a solid colour, and in high contrast mode there are plain outlines.

## How it’s made

1. **Shape.** Cut the pane through: it is flat in the middle and curved at the rim. If `t` runs from 0 at the rim to 1 where the flat top begins, the height is `(1 − (1 − t)⁴)^¼`.
2. **Bend.** Where the surface is tilted by `a`, the line of sight turns: `sin a = n · sin b`. It travels down through the glass and lands `(height + gap) · tan(a − b)` to the side.
3. **Map.** Write that shift down as a picture. Red says how far along x, green how far along y, and 128 means “stay where you are”.
4. **Move.** An SVG filter with `feDisplacementMap` reads the map and moves the pixels. `backdrop-filter: url(#…)` points it at the page behind the element. In Safari and Firefox, which do not have that, a shader does the same sum.
5. **Rainbow.** Read the picture three times: green where it belongs, red a little one way along the rim, blue a little the other way.
6. **Light.** A thin line where the rim faces the lamp, a second one on the far side, where the light comes out again, and a dark hairline around it all.
7. **Movement.** Water would like to keep the speed it had a moment ago. Speeding up, the drop is pulled long and flat. Braking, it runs on into its own front and stands up, short and tall. At an even pace it is round again. And what you see through glass goes along a little when the glass sets off, and runs on when it stops.

[The lesson](https://duskyr.com/glass/learn/) goes through all of it, with something to pull and turn on every step. [minimal.html](docs/learn/minimal.html) is the whole effect in a hundred lines, without the library. Take it apart and build your own.

Where to look in the code:

| File | What is in it |
| --- | --- |
| [src/optics.js](src/optics.js) | The shapes of the edge and Snell’s law. No DOM. |
| [src/paint.js](src/paint.js) | The maps and the light. |
| [src/lens.js](src/lens.js) | The SVG filter. |
| [src/water.js](src/water.js) | How the drop moves and stretches. No DOM. |
| [src/print.js](src/print.js), [src/edge.js](src/edge.js) | What the drop does to the labels under it, and to the edge of its bar. |
| [src/loupe.js](src/loupe.js), [src/eyepiece.js](src/eyepiece.js), [src/stamp.js](src/stamp.js) | The loupe: as a filter, as a shader, and the labels as a picture for that shader. |
| [src/menu.js](src/menu.js), [src/melt.js](src/melt.js) | The button that turns into a menu, and the outline of two drops that run into one. |
| [src/sway.js](src/sway.js), [src/carried.js](src/carried.js) | How the page sways in glass that is carried about. |
| [src/glint.js](src/glint.js) | The thin rainbow that runs round the knob of a slider. |
| [src/shader.js](src/shader.js), [src/bed.js](src/bed.js) | Safari, Firefox and Android phones: the shader, and the canvas on a photo or a film where it draws all the glass. |
| [src/groove.js](src/groove.js) | The same for the knob of a switch or a slider. |
| [src/moves.js](src/moves.js), [src/dye.js](src/dye.js) | When something on the page has moved, and what a CSS filter does to a colour. |
| [src/mirror.js](src/mirror.js), [src/copy.js](src/copy.js) | The copy of any other background, for the same two browsers. |
| [src/liquid.js](src/liquid.js), [src/beads.js](src/beads.js) | Letters that break into drops: the shader and the beads. |
| [src/sound.js](src/sound.js), [src/voice.js](src/voice.js) | What water sounds like, and when it is heard. |
| [src/portions.js](src/portions.js), [src/rest.js](src/rest.js) | Long sums in small portions, and work that waits until nothing moves. |

## Work on it

```
npm install
npm run dev      # the site, on http://localhost:4173/docs/
npm run build    # src/ → dist/
npm test
node scripts/site.mjs ../site    # a copy of the site for a server of your own
```

## Licence

[MIT](LICENSE). Use it wherever you like, also in things you sell. One part comes from somebody else: the loupe is made after [AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass) by Kyant and stays under the Apache License 2.0, which is just as free, see [NOTICE](NOTICE). The pictures are AI-generated and come with it. The Inter font has [a licence of its own](docs/fonts/OFL.txt), just as free. The Duskyr name and logo are not included.

Not affiliated with Apple. Liquid Glass is the name Apple gave its design language; this is an independent take on the idea, written for the web. The button that melts into a menu we first saw in [prism ui](https://github.com/chen08209/prism_ui), the code here is our own.

Made by Duskyr. Our bots are on Telegram: [@duskyrbot](https://t.me/duskyrbot) and [@duskyrai](https://t.me/duskyrai).
