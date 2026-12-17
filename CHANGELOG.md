# Changes

## 1.4.1

- **The page no longer sways in glass that is carried about.** It looked like jelly. The middle of every piece of glass now stands still, whatever the glass does, and `--glass-sway` is gone.
- The loupe bends in a narrow ring along its rim, and there you see once more what lies beside it, with its colours parted. Further in the label lies quite still and is as sharp as any other, and only the page bends a little under it. It used to be bent along with everything else.
- The page is no longer magnified under the loupe, only the label is, a little. The bar it lies on bends in a narrower rim.
- There is less to draw while glass moves.
- `ring` is one more shape of the edge: it looks outwards a little way in from the rim.

## 1.4.0

- **New: `menu`, a button that turns into a menu.** It is one piece of glass all the time: a drop comes out of the button, grows into the menu and takes the button along. It opens as soon as it is pressed, and the same finger can go right on to an item and let go there. On a picture that the page has named it is clear and bends what lies under it, anywhere else it is frosted. Arrow keys, Escape and screen readers work as with any menu.
- **New: another kind of drop for tab bars, a loupe.** `--glass-drop-kind: loupe` makes it one thick lens that shows the page, the bar and the labels a little larger, and at its rim they flow into the glass. The bar under it is as clear as a window on a picture that the page has named, and frosted anywhere else. It is made after the bottom tabs of AndroidLiquidGlass by Kyant, under the Apache License 2.0, see NOTICE.
- **The page sways in glass that is carried about.** It goes along a little when the glass sets off, runs on when it stops, and is calm again after a moment. Drops and menus do that by themselves. For a pane that people can drag there is `--glass-sway: 1`.
- Android: glass over a photo or a film that the page has named is drawn by a shader on the graphics card, as in Safari. Bending the live page costs these phones too much.
- `--glass-contrast` brings dark and light nearer to each other, so that letters on clear glass can be read on anything. `dome` and `bowl` are two more shapes of the edge.
- Safari and Firefox: large photos go over to the graphics card in strips, also for glass that is not letters.

## 1.3.1

- Safari and Firefox: the first visit is smoother. Photos are unpacked beside the page before the graphics card gets them, so a large one no longer holds everything up for almost a tenth of a second. The canvases for the glass further down are prepared one at a time, and that stops as soon as somebody scrolls.
- The first tap on a page with sound is lighter. The echo is worked out beforehand, while nothing moves.
- A new word of liquid letters is set up in several short steps. Putting another picture behind it no longer makes its canvas anew.
- A drop that flies between tabs of different widths has all its lenses ready before it starts. One of them used to be made on the way.

## 1.3.0

- **Safari and Firefox: glass over a photo or a film is drawn by the graphics card.** It used to be an SVG filter on a copy of the page. Those browsers work such a filter out on the processor, for every piece of glass and again in every frame, so on an iPhone anything that moved over a film stuttered. Now one canvas lies right on the picture, and a shader draws all the glass there at once. It looks the same. On an Android phone that was made to go this way a tab bar over a film went from 44 to 58 frames a second, film keys from 50 to 60, and a panel with switches from 24 to 55.
- The knob of a switch or a slider is bent by a shader there as well. Dragging a slider went from 24 to 58 frames a second.
- Safari and Firefox: the label under the drop no longer vanishes for a quarter of a second after every landing.
- The glass keeps in step with a picture that is scrolled, scaled, faded or darkened with a CSS filter, and goes over to the next one when a page puts another picture in its place.
- Liquid letters and all other canvases come back after the system has taken the graphics card away from the page, as phones do with pages in the background.
- `canvas: false` makes a pane in Safari and Firefox use the SVG filter as before.
- The demo counts frames per second in every section when it is opened [with `?fps`](https://duskyr.com/glass/?fps).

## 1.2.1

- Android: a tap on liquid letters no longer selects the word. It used to turn black for a moment.
- Selected glass letters stay glass, with a light patch behind them.

## 1.2.0

- The drop of a tab bar is a real lens now. Where it reaches over its bar you see the page itself and not the bar, and the edge of the bar runs through the drop, bent at the rim, with its colours parted at the corners. Labels, icons and badges have a lens of their own: the rim draws them out and folds them back, and in the middle they stay sharp. The rim bends only over a short way, so the rest of the drop is as clear as a window. `--glass-drop-smear`, `--glass-drop-veil` and `--glass-drop-frost` set how much of it there is.
- Sound. With `config.sound = 0.6` letters break up with a splash, and drops can be heard when they come loose and when they land. It sounds like water, because it is worked out from what makes water sound, its bubbles. There are no audio files in it. It is silent until you ask for it. `play()` is there for things of your own.
- Loose drops look like drops of water: a sharp gleam, light that gathers behind them, and thin colours that travel with them. The light on the letters turns towards the pointer, and passes over a word once when it has come together.
- Moving glass asks about half as much of a phone. To part the colours the page is read twice and not three times, frosted panes make do with smaller maps, and a map that has been drawn once is kept.
- A page with glass letters opens without a pause. The letters are cut up a few milliseconds at a time, and no longer twice.
- Changing the picture behind the glass no longer makes anything stumble. A large photo is unpacked beside the page and reaches the letters in strips. `ahead(img)` has that done before the photo is shown. And the glass notices when another element takes the picture’s place.
- The very first flight of a drop is as smooth as the next ones. A browser has to build its effects once, and now that happens while nothing moves.
- Glass forms and melts twice as quickly, in about a third of a second. The bar under a film answers a finger sooner, too.
- On a scaled screen the light on the lower and the right edge lies exactly on the rim.
- Glass that is told to hide before it has ever been seen no longer throws an error.

## 1.1.0

- Moving glass is much lighter. Only the corners and edges of the maps go to the graphics card, shaders are built while the page goes on, and large photos are unpacked beside it.
- The knobs of switches and sliders have a new rim. The colour of the track runs up along the edge, and a thin rainbow travels round it while the knob moves. When the knob stands still it is clear glass. `--glass-drop-glint` sets how bright that rainbow is.
- A drop that was held still for a while lies down when it is let go. It used to stay up.
- The drop stays round inside other rounded boxes. Chrome used to show the square corners of its lens there. On a scaled screen its outline no longer has dark dots.
- Letters have a smooth rim at any size. Over a `<video>` they start from its poster.
- Safari: letters over a picture that is still being unpacked come out right the first time.
- Safari and Firefox: a knob on a glass panel takes on the colour of the panel, and follows when the picture behind it changes.
- New: `scale`, or `--glass-scale`, makes everything about the glass larger at once. It is meant for things that are drawn large.
- New: tab bars have `show()` and `hide()`, as panes do.
- Panes start with a `blur` of 1 instead of 0: that takes the crumbs out of a busy picture. `blur: 0` brings the old look back.

## 1.0.0

The first release: panes, tabs with a drop, buttons, clear glass for video, switches, sliders, scrubbers and liquid letters. The live page is bent in Chromium, a copy of it in Safari and Firefox.
