# Changes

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
