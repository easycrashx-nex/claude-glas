// What shows under each shader, and alone where no shader plays. The shaders
// read its green to tell light from dark, so keep it plain and near the edges.
export const GROUND = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
<style>
.ground { fill: #f0f0f4; }
.glow { stop-color: #d3dcf5; }
@media (prefers-color-scheme: dark) {
  .ground { fill: #09090b; }
  .glow { stop-color: #1d2747; }
}
</style>
<defs><radialGradient id="g"><stop class="glow" offset="0" stop-opacity="0.9"/><stop class="glow" offset="0.5" stop-opacity="0.35"/><stop class="glow" offset="1" stop-opacity="0"/></radialGradient></defs>
<rect class="ground" x="0" y="0" width="1600" height="1000"/>
<circle cx="1280" cy="160" r="760" fill="url(#g)"/>
<circle cx="260" cy="900" r="620" fill="url(#g)"/>
</svg>`
