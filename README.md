# Genio Cube — WordPress Plugin

Drops the Genio Rubik's Cube animation into any page via a shortcode.

## Install

1. Zip the `genio-cube` folder (or use the zip already provided).
2. WordPress admin → Plugins → Add New → Upload Plugin → select the zip → Activate.
3. Add the shortcode to any page or post:

```
[genio_cube size="medium" align="center" solve_speed="normal" scramble="10" background="solid"]
```

## Shortcode attributes

| Attribute     | Values                          | Default   | Controls |
|---------------|----------------------------------|-----------|----------|
| `size`        | `small` / `medium` / `large`     | `medium`  | Scales the whole cube stage via a CSS transform. |
| `align`       | `left` / `center` / `right`      | `center`  | Position of the cube within its content column. |
| `solve_speed` | `slow` / `normal` / `fast`       | `normal`  | How quickly the cube solves once visible (turn duration + gap between moves, always kept in a safe ratio). |
| `scramble`    | a number, 2–60                   | `10`      | How messed up the cube looks at the start, and (same lever, see brief) how long the solve takes. |
| `background`  | `solid` / `transparent`          | `solid`   | Whether the cube's stage keeps its translucent white backing or sits transparent on the page. |

## What was changed from the supplied pen code, and why

- **`#holder`** changed from `position:absolute` (pinned to the page's top
  corner) to `position:relative`, so it sits inside the shortcode's own
  wrapper and flows with the page. Internal layout is unaffected — `#cc` was
  already positioned relative to `#holder`.
- **Sizing** is done by scaling the whole `#holder` box with a CSS
  `transform: scale()`, set inline per shortcode instance. The wrapper
  reserves the scaled footprint. The cube's 3D geometry in the JS
  (`perspective`, the ±50 offsets) is untouched, per the brief.
- **Alignment** is plain `margin` auto-ing on the wrapper.
- **Background** is a class toggle on the wrapper.
- **The CodePen-only line** (`window.CP.PenTimer...`) has been removed.
- **`startMoves`**, the solve-phase **`flickspeed`**, and the **solve-move
  gap** (previously hardcoded `10`, `.16`, and `200`) now read from
  `window.GenioCubeSettings`, which the plugin injects per instance via
  `wp_localize_script`. The gap is clamped in JS to always stay above the
  turn duration, so no combination of settings can corrupt the cube state.
- **Leftover elements** not referenced by the script (`#vid`, `#touch`,
  `#messages`, the `#solve` CSS rule) have been dropped from both the markup
  the plugin outputs and the stylesheet.
- Everything else — the 27-cubie build, the turn functions `g1`–`g9`, the
  colour/solve logic — is byte-for-byte the same as the supplied
  `genio-cube.commented.js`.

## Assumptions built in (please confirm — brief, section 6)

1. **Single cube per page.** The script uses global functions and IDs, so a
   second `[genio_cube]` shortcode on the same page will not render a second
   cube — it prints a short notice instead, rather than silently breaking.
   Supporting multiple instances per page is a separate piece of work
   (wrapping the script's global state, reworking the IDs).
2. **GSAP 2.1.3 (TweenMax) kept**, loaded from a CDN. Not modernised to
   GSAP 3. For production, consider bundling TweenMax locally rather than
   depending on a third-party CDN at runtime.
3. **Shortcode only** — no Gutenberg block yet. The block sidebar, if wanted
   later, can call the same rendering logic; it isn't a rebuild.
4. **Background** defaults to the original solid translucent look; can be
   set to transparent per instance.
5. **Scramble and solve length are one combined control**, as recommended in
   the brief — there is no independent "complexity" dial in this build.

## Still open / out of scope (per the brief)

- Real service logos and the six face links (`faceLogos` / `faceLinks` in
  `assets/js/genio-cube.js`) are still placeholders — swap in the real
  assets and URLs when supplied.
- Drag-to-spin exists in the original code but is dormant; not wired up here.
- Multiple cubes per page.
- Independent solve complexity (would need a real solving algorithm).

## Testing without WordPress

`wp_plugin_test.html` (provided alongside this plugin) is a static harness
that reproduces exactly what a `[genio_cube]` shortcode call outputs and
loads the plugin's own CSS/JS files, so the behaviour can be sanity-checked
in a browser before installing into WordPress.
