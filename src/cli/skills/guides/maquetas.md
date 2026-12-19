---
name: maquetas
description: >-
  HTML mockups, landing pages, wireframes, and screen prototypes inside Orca.
  Use when the user asks for a mockup, maqueta, landing page, prototype,
  prototipo, wireframe, screen design, pantalla, UI concept, diseño de a page
  or screen, hazme una página, an HTML artifact, E-DeSign output, or a .figcraft
  design. Deliver polished self-contained pages and open them in Orca's browser;
  do not improvise a different workflow.
license: Apache-2.0
---

# Maquetas (HTML mockups)

Reply in the user's language. `ORCA` is a placeholder for the executable you resolved in the stub; substitute it before running Orca commands.

## When this applies

Any request to mock up, prototype, or design a page, screen, landing, or flow. Default deliverable is one self-contained HTML page. Do not ask which format unless the request is genuinely ambiguous (for example app-native vs web with no hint).

## Document first, build last

This is the owner's way of working. Each new screen, button, style or feature is first shown to the owner as a mockup. When the owner approves it, write the decision down at once in the project's artifacts: keep the approved mockup and add a line to the project's decisions artifact (`.artefactos/decisiones/index.md`: what was chosen, the alternatives, why). Keep going until every screen, flow and technology is decided and written. Only then is the build handed over, pointing at those artifacts.

## Route first

Unless you are the owner's design bot, or a bot or Orca's orchestration gave you this mockup, run `ORCA bot list` before designing. If a bot's purpose covers design or UI, hand the mockup over (`ORCA orchestration send --to 'bot:<name>' --type handoff`) with the brief, the project folder and what done looks like, and tell the user which bot took it. Send it to the bot marked CEO when it is listed and not paused, since that bot directs the others and gives the piece to the design bot; otherwise, or when the user names the design bot, send it straight there. Design it yourself only when no such bot exists or the user asked you personally.

## Design skills

For a new landing, website, cover or public mockup, when `sello-propio` is installed follow it from start to finish: three still covers judged blind by someone else (`sello.mjs comparar`), then the build of the winner, then the mandatory review (`sello.mjs revisar`). Never show the page without its `PASA`, never approve your own work, and on `REHACER` start from a new image instead of retouching. In that case skip the next paragraph.

Before the first line of markup, load and follow the design skills installed for you: `frontend-design` (direction, typography, plan-then-critique), `ui-design` and `impeccable` (craft and anti-patterns). Work in their two passes: a short token plan (palette, type, layout, principles) reviewed against the brief, then the build, then a screenshot critique. Where those skills disagree with the owner rules below, the owner rules win: uppercase micro-labels above big numbers and one corner-radius scale are the owner's deliberate choices, and the legibility bans are absolute.

## Where it lives

One folder per mockup under the active workspace:

```text
<workspace>/.artefactos/<slug>/index.html
```

- `<slug>`: short kebab-case name from the product or screen (for example `cafe-landing`, `checkout-v2`).
- Self-contained: CSS and JS inline in `index.html`. No CDN assets except web fonts. Put images in the same folder and reference them relatively.
- New revision: overwrite `index.html` only after copying the current file to `v<n>.html` in the same folder (`v1.html`, `v2.html`, …).
- Give it a card next to it, `index.md`, so it shows in the project's Artifacts tree:

  ```markdown
  ---
  title: Inicio
  kind: mockup
  tags: [landing]
  ---
  ```

  `kind` is one of `spec`, `decision`, `ticket` (add `status: 0|1|2`), `group`, `review`, `mockup`, `file`. A folder inside another artifact's folder is its child: put a screen's mockups under that screen's group, tickets under their spec.

## The project's logo

Save a project's logo, once the owner approves it, as `.artefactos/logo/logo.svg` (or `logo.png`), with its card (`kind: file`, `tags: [logo]`). Corner turns it into the project's icon by itself, unless the owner picked an icon by hand.

## Show it

Never end with only a filesystem path. Open the mockup on Orca's canvas: every `index.html` under `.artefactos/` opens there by itself.

1. `ORCA file open .artefactos/<slug>/index.html --focus` (path relative to the workspace).
2. The canvas is the editing tool; it opens in the right panel, beside the chat, under Artifacts. To look at the page as a browser does (screenshots, sizes, computed styles), open it in Orca's one browser, which lives in the right panel: `ORCA tab create --url <file:// URL of index.html> --json`. Never pass `--split`; there is no browser beside the chat.
3. Tell the user it is open on the canvas and summarize what you built in plain language. The canvas shows it at computer, iPad (both ways) and phone sizes, so check those before showing it.
4. On the canvas the owner can change any element by hand (properties panel, double-click to edit text) and pin numbered notes. Those edits are written straight into `index.html`; never undo them.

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

**Banned unless the owner asks for it by name:** the conveyor belt — a band of words or logos scrolling sideways in an endless loop (marquee, ticker, "infinite scroll" strip of categories, often with ◆ separators). Every AI-made landing has one, so it marks the design as generic. Show those items another way (a grid, a list, tabs, a static band).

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

## Showing one piece in the chat

When you ask the owner to approve one piece (a button, a menu, a card, a section), show it in your reply instead of sending them to the canvas, with a line of its own:

```text
::orca-mockup{file=".artefactos/<slug>/index.html" select="#booking-button" title="Booking button"}
```

It is the mockup itself, live, never a redrawn copy, so what they approve is exactly what gets built. `select` is a CSS selector for that one element (give it an `id` first if needed); leave it out to show the first screen; `width` sets the page width (default 1280).

## Notes on the canvas

The owner's notes live beside the mockup, one file per note: `.artefactos/<slug>/.comments/<thread>.md` (frontmatter `status: open|resolved`, `element`, `anchor`, `from: owner|client`; the text is in the `<comment>` tag). When asked to apply the notes, read the open ones, change the mockup, then set each applied note to `status: resolved`. `anchor` is the element's position in document order (the canvas numbers every element of the page, `<html>` first, starting at 0). The canvas can also send the open notes straight to the chat.

E-DeSign is gone: never create `.figcraft` files. The canvas is the design tool.

## Sharing with a client

Clients only comment; they never edit. Each person gets a personal link by email, sees the mockup exactly as it is, taps any part of it and leaves a note or a "like".

- Share (only when the owner asked, with the emails they gave): `node ~/.orca/bin/nexus-maquetas.mjs compartir .artefactos/<slug> <email> [<email>…] [--nota "<one line from the owner>"]`. It sends the mockup with its images inside it, a new version each time, and prints one link per person and whether the email went out. Tell the owner in one line who it went to.
- Bring the notes back: `node ~/.orca/bin/nexus-maquetas.mjs notas .artefactos/<slug>`. Each client note lands in `.artefactos/<slug>/.comments/cliente-<id>.md` with `from: client` and the element's `selector`; the canvas pins it in amber. A note already there is never overwritten.
- After bringing notes, summarize what the client asks in a few plain lines and plan the changes **with the owner**. Change nothing until the owner agrees; never resolve a client's note on your own.
- If the command says `~/.orca/nexus-maquetas.json` is missing, the service is not set up yet: tell the owner, never invent a key, never send the mockup any other way.

See also: `orca-cli` (browser tab commands), `orca-computer-use` only when the task is desktop UI outside a web mockup.
