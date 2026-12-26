// One steep ribbon of fine glowing threads.
import { abs, buffer, cos, exp, min, mix, picture, scene, shader, sin, sqrt, step, time, vec4 } from 'claude-code/shader'

const soft = buffer({ scale: 0.8 }, p => {
  const light = step(0.5, scene.sample(p.uv).g)
  const x = p.uv.x
  const y = p.uv.y
  let r = 0
  let g = 0
  let b = 0
  for (let i = 0; i < 7; i++) {
    const k = i / 6
    const a1 = x * 3.1 + time * 0.16 + k * 0.2
    const a2 = x * 6.7 - time * 0.21 + k * 0.9
    const spread = (k - 0.5) * 0.07 * sin(x * 4.2 + time * 0.13)
    const path = 0.5 + 0.25 * sin(a1) + 0.075 * sin(a2) + spread
    const slope = 0.775 * cos(a1) + 0.5 * cos(a2)
    const away = abs(y - path) / sqrt(1 + slope * slope)
    const core = exp(away * -520)
    const halo = exp(away * -26) * 0.075
    const power = (core * 0.8 + halo) * (0.45 + 0.55 * sin(x * 2.6 - time * 0.35 + k * 2.4) * sin(x * 2.6 - time * 0.35 + k * 2.4))
    const hue = x * 2.4 + k * 1.7 + time * 0.07
    r += power * (0.42 + 0.38 * sin(hue + 3.6))
    g += power * (0.55 + 0.4 * sin(hue + 0.4))
    b += power * (0.85 + 0.15 * sin(hue + 2.2))
  }
  const full = min(1, r + g + b)
  const lr = mix(0.028 + min(0.95, r), 0.945 - min(0.8, (g + b) * 0.5) + r * 0.1, light)
  const lg = mix(0.03 + min(0.95, g), 0.945 - min(0.8, (r + b) * 0.42) + g * 0.05, light)
  const lb = mix(0.042 + min(0.95, b), 0.96 - full * 0.1, light)
  return vec4(lr, lg, lb, 1)
})

// Drawn at a lower sharpness, then stretched: far less to work out.
const image = picture(p => soft.sample(p.uv))

export default shader({ fps: 30, passes: [soft, image] })
