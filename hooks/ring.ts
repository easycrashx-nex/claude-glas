// The glowing ring before the line that says what a turn is doing.
export const RING_SIZE = 28

/**
 * Always the same blue, whatever the turn does. Mid-tone colors, so one drawing
 * serves light and dark. It turns in steps, 20 a second: smooth at this size,
 * and far less to draw than every frame.
 */
export const RING = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${RING_SIZE}" height="${RING_SIZE}">
<style>
.ring { transform-origin: 24px 24px; animation: turn 1.8s steps(36) infinite; }
@keyframes turn { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .ring { animation: none; } }
</style>
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a55e0"/><stop offset="1" stop-color="#4cc3ff"/></linearGradient></defs>
<g class="ring" fill="none" stroke="url(#g)" stroke-linecap="round">
<circle cx="24" cy="24" r="16" stroke-width="15" opacity="0.05"/>
<circle cx="24" cy="24" r="16" stroke-width="12.5" opacity="0.06"/>
<circle cx="24" cy="24" r="16" stroke-width="10" opacity="0.08"/>
<circle cx="24" cy="24" r="16" stroke-width="8" opacity="0.11"/>
<circle cx="24" cy="24" r="16" stroke-width="6" opacity="0.2"/>
<circle cx="24" cy="24" r="16" stroke-width="3.6" opacity="1"/>
<path d="M38.5 17.2 A16 16 0 0 1 17.2 38.5" stroke="#e6f7ff" stroke-width="2" opacity="0.22"/>
<path d="M40.0 23.2 A16 16 0 0 1 23.2 40.0" stroke="#e6f7ff" stroke-width="2.3" opacity="0.3"/>
<path d="M39.1 29.2 A16 16 0 0 1 29.2 39.1" stroke="#e6f7ff" stroke-width="2.6" opacity="0.6"/>
</g>
</svg>`
