---
name: maquetas
description: >-
  HTML mockups, landing pages, wireframes, and screen prototypes inside Orca.
  Use when the user asks for a mockup, maqueta, landing page, prototype,
  prototipo, wireframe, screen design, pantalla, UI concept, diseño de a page
  or screen, hazme una página, an HTML artifact, E-DeSign output, or a .figcraft
  design. Deliver polished self-contained pages as NeXus mockups (maquetas) and
  open them in the mockup viewer; never hand over a loose HTML file instead.
license: Apache-2.0
---

# Maquetas (HTML mockups)

Reply in the user's language. `ORCA` is a placeholder for the executable you resolved in the stub; substitute it before running Orca commands.

## When this applies

Any request to mock up, prototype, or design a page, screen, landing, or flow. The deliverable is always a NeXus mockup (maqueta): one self-contained HTML page in the mockup folder below, shown in Orca's mockup viewer. A loose HTML file anywhere else, a code block in chat, or only a file path is never the deliverable. Do not ask which format unless the request is genuinely ambiguous (for example app-native vs web with no hint).

## Route first

Unless you are the owner's design bot, or a bot or Orca's orchestration gave you this mockup, run `ORCA bot list` before designing. If a bot's purpose covers design or UI, hand the mockup over (`ORCA orchestration send --to 'bot:<name>' --type handoff`) with the brief, the project folder and what done looks like, and tell the user which bot took it. Send it to Dev.sr when it is listed and not paused, since it directs the other bots and gives the piece to the design bot; otherwise, or when the user names the design bot, send it straight there. Design it yourself only when no such bot exists or the user asked you personally.

## Design skills

Before the first line of markup, load and follow the design skills installed for you: `frontend-design` (direction, typography, plan-then-critique), `ui-design` and `impeccable` (craft and anti-patterns). Work in their two passes: a short token plan (palette, type, layout, principles) reviewed against the brief, then the build, then a screenshot critique. Where those skills disagree with the owner rules below, the owner rules win: uppercase micro-labels above big numbers and one corner-radius scale are the owner's deliberate choices, and the legibility bans are absolute.

## Where it lives

One folder per mockup under the active workspace:

```text
<workspace>/.artefactos/<slug>/index.html
```

- `<slug>`: short kebab-case name from the product or screen (for example `cafe-landing`, `checkout-v2`).
- Self-contained: CSS and JS inline in `index.html`. No CDN assets except web fonts. The viewer shows the page sandboxed, so relative file paths do not load: embed images as `data:` URIs or inline SVG.
- New revision: overwrite `index.html` only after copying the current file to `v<n>.html` in the same folder (`v1.html`, `v2.html`, …).

## Show it

Never end with only a filesystem path. Open the mockup in Orca's mockup viewer:

```text
ORCA file open .artefactos/<slug>/index.html --focus --json
```

Any file at `.artefactos/<slug>/index.html` or `v<n>.html` opens as a mockup, not as code: the owner sees the page itself, switches between the desktop (1440 × 900) and iPad (834 × 1210, 1210 × 834) sizes, goes full screen, and picks earlier versions from its version menu. Run it from the workspace folder, or pass the absolute path.

Tell the user, in plain language, that the mockup is open in NeXus and what you built. For your own checks (computed styles, screenshots at each size) you may still load the same file in Orca's browser (`ORCA tab create --url file://<absolute path> --json`), but the owner's copy is the viewer.

## Design rules (hard)

### Legibility bans

**Forbidden on any element that shows text:** `filter: blur()`, `backdrop-filter`, glass/frosted-glass treatments, and `text-shadow`. Legibility comes from solid backgrounds, text color, and surfaces beneath copy — never blur or shadow.

Before you show the page, open it in the browser and verify computed styles on every element: `textShadow`, `filter`, and `backdropFilter` must be `none` (or empty). They can be inherited from a broad rule you did not write. Check with `ORCA eval --page <browserPageId> --expression <js> --json`, for example a script that returns any element whose `getComputedStyle` has one of them set. Fix violations before shipping.

### Premium bar

- Same header chrome on every view/state in the mockup.
- No filler cards, fake IDs, or placeholder copy — no lorem ipsum; use realistic business content.
- Actions: standalone icon with tooltip adjacent to what they affect, not mystery buttons in a toolbar.
- Small data stays small but always visible; uppercase micro-labels above large numbers, aligned.
- One corner-radius scale across the UI; no dead whitespace pockets; no illegibly tiny charts; nothing overlaps.
- If the user supplies a reference image or sketch, match layout, hierarchy, and spacing — trace it.

### Craft (distilled)

Avoid generic AI landing tropes: purple gradients, identical icon+title card grids, cream/beige default backgrounds, decorative glass, gradient text, thick side-stripe accents, and eyebrow kickers on every section.

- **Typography:** Defined type scale (roughly 5–7 levels); one visual hero per view; `tabular-nums` on numeric data; pair fonts on contrast (serif + sans), not two near-duplicate sans families; cap body measure ~65–75ch.
- **Color:** Coherent palette (base, elevated surface, ink, one accent, semantic states). Body text ≥4.5:1 contrast; large text ≥3:1. Gray-on-tinted-bg reads washed out — darken within the hue or use ink at controlled opacity.
- **Layout:** 4px spacing rhythm with meaningful jumps (8 → 16 → 24 → 32 → 48). Flex for one dimension, grid for two. Resolve interior seams where rounded meets square corners (square both sides or notch the neighbor — no background leaking through).
- **Interaction:** Define `:hover`, `:focus-visible`, and empty states. Respect `prefers-reduced-motion`. Dropdowns must not clip inside `overflow: hidden` parents.
- **Motion:** Purposeful, ease-out curves; animate `transform` and `opacity` only unless unavoidable; no bounce/elastic as default.

## Check before showing

Capture screenshots in Orca's browser after resizing the page:

| Viewport (CSS px) | Role           |
| ----------------- | -------------- |
| 834 × 1210        | Tall tablet    |
| 1210 × 834        | iPad landscape |
| 1440 × 900        | Desktop        |

Use `ORCA viewport --page <browserPageId> --width <w> --height <h> --json` then `ORCA screenshot --page <browserPageId>`. Confirm nothing is clipped or overlapping; layout must remain intentional at each size.

## E-DeSign

Orca opens `.figcraft` files in the E-DeSign editor tab. Agents cannot generate `.figcraft` yet. If the user wants an editable E-DeSign file, deliver the HTML mockup in `.artefactos/` and explain that agent-generated E-DeSign is not available yet; they can open the HTML in the browser and iterate there.

## Sharing with a client

There is no supported in-app client share link for mockups yet. Do **not** use `ORCA artifacts share` or publish to external hosting for client review unless the user explicitly asks for something outside this skill. Tell them a dedicated client link is on the way; for now, review happens in Orca's browser or via files in `.artefactos/`.

See also: `orca-cli` (browser tab commands), `orca-computer-use` only when the task is desktop UI outside a web mockup.
