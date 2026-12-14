export const SKILL = `---
name: artifact-organizer
description: Keep each project's artifacts filed like Traycer, one tree of specs, decisions, tickets, mockups and reviews, with kind, status and tags, so the owner and every agent find them.
---

# Artifact organizer

Every project keeps its artifacts in \`.artefactos/\` at its root. Each artifact is a folder with an
\`index.md\` (a mockup also has an \`index.html\`, shown on the canvas). An artifact inside another
one's folder is its child, like a Notion page inside a page. Orca's Artifacts panel shows the tree.

## The index card

\`\`\`markdown
---
title: Reservar una clase
kind: ticket
status: 0
tags: [reservas, web]
---

# Reservar una clase
\`\`\`

- \`kind\` is one of: \`spec\` (a plan, a spec, documentation), \`decision\` (what the owner approved),
  \`ticket\` (a story or task), \`group\` (a folder for related artifacts), \`review\`, \`mockup\`
  (html shown on the canvas), \`file\`.
- \`status\` only on tickets: 0 to do, 1 in progress, 2 done.
- \`tags\`: lowercase words in a list. Reuse tags the project already has before making new ones.

## How you organize

1. List the tree: \`find .artefactos -name index.md -o -name index.html\`. Read each card.
2. Give every artifact a card: an \`index.md\` with \`title\`, \`kind\` and \`tags\`. A folder with
   only an \`index.html\` is a mockup: add its card, never touch the html.
3. File loose pieces: a mockup that belongs to a screen goes under that screen's group; tickets go
   under the spec or story they come from; reviews go under what they review. Move whole folders
   with \`git mv\` (or \`mv\` outside git) so children travel with their parent.
4. Keep one \`decision\` artifact per project, \`.artefactos/decisiones/\`, with one line per approved
   decision, its date and a link to the artifact it decided. Nothing is built until it is there.
5. Never delete an artifact, never rewrite its content, never resolve a client's note. If two look
   like duplicates, say so and let the owner choose.

## Reporting

Say in two or three plain lines what you filed and what is waiting on the owner (decisions to take,
notes still open). No paths, no jargon.
`
