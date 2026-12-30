# Liquid Glass Widget
"One Piece is Real"

**Version: v2.2.0**

Glass widgets on a sky: a clock, a web-search bar, a row of shortcut tiles
and an optional focus timer. Drag the widgets anywhere, resize them with the
pencil, and keep the layout — it is saved in `localStorage`.

The glass is [React Bits' `GlassSurface`](https://reactbits.dev/components/glass-surface)
(JavaScript + CSS variant), used unmodified in `src/GlassSurface.jsx` /
`src/GlassSurface.css`. It bends the clouds behind it with an SVG displacement
filter, so the edge of the capsule refracts instead of just blurring.

## Run it

```bash
npm install
npm run build      # -> dist/app.js + dist/app.css
```

Then open `index.html` — or load the folder as an unpacked extension
(`chrome://extensions` → *Load unpacked*) to replace the new tab page
(`manifest.json` already wires that up).

`npm run watch` rebuilds on save.

## The widgets

- **Clock** — `src/main.jsx` keeps the time in React state (the tick is
  aligned to the second boundary, so the minute never lags).
- **Search** — searches Google, or opens the URL directly when the query looks
  like one. Press `/` anywhere to focus it. Recent searches are saved
  (`glass.recent.v1`, newest 8). While typing, Google live suggestions appear
  inside the glass box, which grows to hold the list. Arrow keys pick an item,
  Enter runs it, Escape closes the list.
- **Shortcuts** — glass tiles under the search bar. Each tile is a
  `GlassSurface`, the same glass as the search bar. The settings panel adds or
  removes preset sites and adds your own name + web address.
- **Clock styles** — six looks chosen in settings: normal, seven segment,
  neon, ruler, minimal and outline.
- **Wallpaper** — after you pick an image, an editor crops it before saving:
  Fit, Fill with zoom and drag, Stretch, rotate in 90° steps and Reset.
- **Focus mode** — optional widget, off by default. When idle it shows `00:00`
  and your day streak. Click it to pick a time (15/25/45/60 minutes or your
  own) and press Start. While it runs, blocked sites (social sites plus your
  own list in settings) are blocked by the extension's
  `declarativeNetRequest` rules. Stop is shown only for the first 5 minutes.
  Finishing a session adds a day to the streak; 3, 10, 20, 50 and 100-day
  streaks show an easter egg. Site blocking only works in the Chrome
  extension.
- **Settings gear (bottom-right)** — shape (pill, rounded, square, circle),
  clock style, font import, shortcuts, focus mode and blocked sites, and
  background image.
- **Pencil (top-right of each widget)** — one press arms **every** widget:
  resize grips appear on all of them at once. Escape or the pencil again exits.
- **Drag** — from anywhere, including inside the search field (a press that
  stays under 4px counts as a click, so the caret still lands). Widgets are
  clamped to the window; arrow keys nudge the focused widget, shift+arrows
  resize it when a grip has focus.
- **Version badge (bottom-left)** — shows `v2.2.0` and checks
  [GitHub Releases](https://github.com/Akash7037/Glass-Widget-/releases)
  (cached for a day; click to re-check). When a newer release exists the badge
  turns into a link to it.

Props in use are the component's documented example:

```jsx
<GlassSurface
  width="100%"
  height="100%"
  borderRadius={radius}
  distortionScale={-180}
  displace={0.5}
  backgroundOpacity={0.1}
>
  {children}
</GlassSurface>
```

`refraction` is on by default, so Chromium gets the SVG filter path. Other
engines fall back to the component's frosted look.

## Files

| File | What it is |
| --- | --- |
| `src/GlassSurface.jsx` | The component, verbatim |
| `src/GlassSurface.css` | The component's stylesheet, verbatim |
| `src/main.jsx` | Clock, search, focus, wallpaper editor, drag/resize, version check |
| `src/background.js` | Focus mode site blocking rules and timer alarm |
| `src/app.css` | Sky background, widget and badge styling |
| `index.html` | Page shell (`dist/app.css` + `dist/app.js`) |
| `manifest.json` | Makes the page the Chrome new tab |
| `build.mjs` | esbuild bundling |
| `preview.png` | Render of the result |
