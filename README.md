# Flowers for you

Turn a photo of flowers into a bouquet written entirely in "I love you", in five languages, and
send it as a link. The bouquet is a closed 3D shape made of colored letters that turns a full 360°.

**Live:** https://snailcape.github.io/Flowers/

| Language         | Phrase           |
| ---------------- | ---------------- |
| English          | I love you       |
| Dutch            | Ik hou van jou   |
| Turkish          | Seni seviyorum   |
| Spanish (Mexico) | Te amo           |
| Armenian         | Ես քեզ սիրում եմ |

Every letter in the bouquet belongs to one of these phrases (with ♥ between them), and every
phrase is whole.

## Making a bouquet

1. Open the site and choose a flower photo (or drop one on the page). The sample bouquet shows
   until you do.
2. The background is cut away automatically for each photo. If a little of it shows, raise
   **Background cut**; if petals go missing, lower it. **Auto** puts it back.
3. Shape it in the panel:
   - **Detail**: how many letters across (more is finer).
   - **3D depth**: how round the shape is.
   - **Shading**: how much of the photo's light and shadow shows. Letters in the shadows get
     bolder, so they stay readable.
   - **Motion**: a full spin, a gentle sway or still.
   - **Snow globe**: a little Christmas globe around the bouquet, with snow and glitter falling
     inside.
4. Write a caption.
5. **Copy gift link** and send it. **Preview what she'll see** opens it the way it arrives.

### Print and keep

- **Save picture**: a 2400 × 3000 PNG of the whole bouquet with its caption. The gift page has
  this button too.
- **Download card**: a 5 × 7 inch card at 300 dpi with the bouquet, the caption and a QR code
  that opens the gift. Print it at full size so the code scans.

### On the gift page

The bouquet forms from a single gold "I love you" and blooms outward over about eight seconds,
then starts to turn.

- **Drag** to turn it.
- **Scroll, pinch or press + / −** to zoom in on the words; **0** or **Reset zoom** goes back.
- **Tap a language** to make only its phrases glow; tap again or press Esc to let go.
- **Move the cursor or rest a finger** on it and the letters underneath lift and glow; a **tap**
  sends a ripple through them.

With reduced motion turned on in the device settings, the bouquet holds still and the
animations are gentle.

## Privacy

- Your photo never leaves your device. It is read in the browser and never uploaded.
- The gift link holds the whole bouquet: its shape, a small palette of colors, the settings
  and the caption, compressed into the part of the address after `#`. Browsers do not send that
  part to any server, and there is no account or database.
- Anyone who has the link can open the bouquet, so share it like a private message.

## How it works

1. **Sample** (`src/lib/sampleImage.ts`): the photo is shrunk to a grid of cells, one per letter.
2. **Cut the background** (`detectBackground.ts`): colors are compared in OKLab, weighting color
   over brightness so shadows on a wall still count as wall. The background is learned from the
   photo's edges as a fitted gradient plus up to three edge colors. Otsu's method picks the cut
   for each photo, and cells that only roughly match are removed only where they connect to the
   edge. Specks and pinholes are cleaned up.
3. **Rings** (`buildRings.ts`): each row of flower cells becomes a closed elliptical loop, so the
   shape has a front, sides and a back.
4. **Phrases** (`layoutPhrases.ts`): whole phrases are laid along each ring, with ♥ filling gaps
   too short for a phrase.
5. **Render** (`src/render`): every letter is an instanced quad tinted with the photo's color,
   drawn from a two-weight glyph atlas in a single shader. That shader also handles the intro,
   the language glow, cursor ripples and shading. The pipeline runs in a web worker so the
   sliders stay smooth.
6. **Share** (`shareCodec.ts`): the mask is stored as run lengths and the colors through a
   median-cut palette, then deflated and written as base64url (`#/b/…`). Card QR codes use a
   base43 form (`#/c/…`) that fits QR alphanumeric mode, which needs about 23% less data.

## Development

Requires Node 22.12 or later (developed on Node 26).

```sh
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (Vitest)
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm run format       # Prettier
npm run build        # production build in dist/
```

Stack: React 19, TypeScript, Vite, Tailwind CSS, three.js with React Three Fiber, Zustand and
qrcode.

When working from WSL on a Windows drive (`/mnt/c/...`), install and run everything from WSL;
the dev server polls for file changes there automatically.

### Project layout

```
src/
  lib/         photo → bouquet pipeline, share codec (pure, unit tested)
  render/      3D stage, shaders, snow globe, zoom, pictures and cards
  components/  editor controls
  routes/      editor page and gift page
  store/       app state and gift links
```

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml`. It installs, lints, tests, builds with
the Pages base path and publishes to GitHub Pages. To use it on a fork, set **Settings → Pages →
Source** to **GitHub Actions**.

## Credits

- Fonts: [Noto Sans Mono](https://fonts.google.com/noto/specimen/Noto+Sans+Mono) and
  [Noto Sans Armenian](https://fonts.google.com/noto/specimen/Noto+Sans+Armenian) for the
  letters, [Fraunces](https://fonts.google.com/specimen/Fraunces) and
  [Figtree](https://fonts.google.com/specimen/Figtree) for the page, all under the SIL Open Font
  License. They are bundled in `src/fonts` (licenses in `src/fonts/OFL.txt`), so the page makes no
  requests to other sites.
- [three.js](https://threejs.org), [React Three Fiber](https://r3f.docs.pmnd.rs) and
  [node-qrcode](https://github.com/soldair/node-qrcode), all MIT licensed.

## License

[Apache License 2.0](LICENSE)
