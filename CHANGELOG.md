# Changes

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
