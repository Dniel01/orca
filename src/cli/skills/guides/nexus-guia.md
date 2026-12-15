---
name: nexus-guia
description: >-
  Guide mode for Corner's own interface: point the owner at the real button,
  tab or field they need, with a pulsing ring, a «Pulsa aquí» balloon and a
  ghost cursor that walks through the steps. Use when the owner asks where
  something is or how to do something in Corner (this app, formerly NeXus, built on Orca): «¿dónde está…?»,
  «¿cómo hago…?», «no encuentro…», «enséñame…», «muéstrame el botón…»,
  «me perdí», «qué botón…». It only shows: never click for the owner.
license: Apache-2.0
---

# Modo guía (nexus-guia)

Reply in the owner's language. `ORCA` is a placeholder for the executable you resolved in the stub; substitute it before running Orca commands.

## When this applies

The owner is lost in Corner's own interface (not in a website or another app) and asks where a control is or how to do something: «¿dónde está el navegador?», «¿cómo abro los PRs?», «no encuentro los ajustes», «enséñame a seleccionar elementos». Answer by pointing at the real control on their screen, not with a paragraph of directions.

## The one rule

Guide mode only shows. You never click, type, focus, open or change anything for the owner, not with this command and not with Computer Use or any other tool. The owner presses the control; the guide just tells them which one. If they ask you to do it for them, that is a different request: say so in one line.

## Flow

1. See what is on screen now: `ORCA guide list --json` (add `--filter <word>` to narrow it). Each item has a `label`, a `role` and, for the main controls, a stable `guideId`.
2. Point at it. One control: `ORCA guide show --target <guideId or label> --title "<short title>" --text "<what pressing it does>" --json`. Several steps: `ORCA guide steps --steps '<json list>' --json`, each step `{"target","title","text"}`.
3. Read the answer:
   - `found`: the guide is showing. Tell the owner in one short line to look at the orange ring.
   - `not-found`: the control is not visible right now. Use the `suggestions` (or `guide list`) to point first at what opens it (a panel, a menu, a tab), then continue.
   - In a tour, only the first step must be visible now. Steps marked `not-visible-yet` are pointed at as soon as they appear (for example after the owner opens a menu).
4. When the owner presses the pointed control, the guide moves to the next step by itself. «Entendido» or Esc closes it. `ORCA guide clear` closes it from your side.

## Writing the balloon

- Write it in the owner's language, plain words, no jargon: «Pulsa aquí para abrir el navegador», not the component's name.
- `title`: 2 to 5 words. `text`: one sentence about what happens when they press it.
- Prefer a `guideId` over a label: labels can change with the language.

## Stable guide ids

These main controls carry a `data-guide-id`:

- `right-panel-browser`, `right-panel-artifacts`, `right-panel-explorer`, `right-panel-source-control`, `right-panel-checks` and every other right-panel tab as `right-panel-<id>`
- `right-panel-browser-new-tab`
- `left-panel-toggle`, `top-new-tab`
- `rail-workspaces` (the project list), `rail-tasks` (tasks and PRs), `rail-automations`, `rail-artifacts`, `rail-skills`, `rail-plugins`, `rail-account`, `rail-more`
- `settings` (Ajustes), `chat-composer` (where the owner writes to the agent), `browser-select-elements` (select elements on a web page)

Anything else can be pointed at by its visible text or label as `guide list` shows it.
