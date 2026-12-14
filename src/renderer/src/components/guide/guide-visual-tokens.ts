// Guide mode's look: solid surfaces and an orange accent. No blur, no soft shadows, no text-shadow.
export const GUIDE_ACCENT = '#ffb020'
export const GUIDE_SURFACE = '#18181b'
export const GUIDE_BORDER = '#3f3f46'
export const GUIDE_INK = '#f4f4f5'
export const GUIDE_BODY = '#d4d4d8'
export const GUIDE_MUTED = '#a1a1aa'
export const GUIDE_ON_ACCENT = '#1a1205'
export const GUIDE_RADIUS = 10
export const GUIDE_BALLOON_WIDTH = 300

export const GUIDE_CSS = `
@keyframes nexus-guide-pulse {
  0% { outline-offset: 0px; outline-color: rgba(255, 176, 32, 0.75); }
  100% { outline-offset: 12px; outline-color: rgba(255, 176, 32, 0); }
}
.nexus-guide-ring { animation: nexus-guide-pulse 1.3s ease-out infinite; }
.nexus-guide-move { transition: transform 700ms cubic-bezier(0.22, 0.8, 0.24, 1); }
.nexus-guide-button:hover { background: #ffc04d; }
.nexus-guide-close:hover { color: ${GUIDE_INK}; }
@media (prefers-reduced-motion: reduce) {
  .nexus-guide-ring { animation: none; }
  .nexus-guide-move { transition: none; }
}
`
