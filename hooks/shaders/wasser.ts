// Light on the floor of a pool: bright cell edges with a thin color fringe.
import { buffer, floor, fract, length, min, mix, picture, scene, shader, sin, smoothstep, sqrt, step, time, vec2, vec4 } from 'claude-code/shader'

function hash(x: number, y: number): number {
  return fract(sin(x * 12.71 + y * 31.17) * 4375.85)
}

const pool = buffer({ scale: 1 }, p => {
  const light = step(0.5, scene.sample(p.uv).g)
  const bx = p.point.x / 190
  const by = p.point.y / 190
  const x = bx + 0.16 * sin(by * 1.7 + time * 0.23)
  const y = by + 0.16 * sin(bx * 1.9 - time * 0.19)
  const ix = floor(x)
  const iy = floor(y)
  let near = 9
  let next = 9
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      const cx = ix + i - 1
      const cy = iy + j - 1
      const seed = hash(cx, cy)
      const ox = cx + 0.5 + 0.36 * sin(time * 0.28 + seed * 6.283) - x
      const oy = cy + 0.5 + 0.36 * sin(time * 0.23 + fract(seed * 57.3) * 6.283) - y
      const away = ox * ox + oy * oy
      next = min(next, mix(away, near, step(away, near)))
      near = min(near, away)
    }
  }
  const edge = sqrt(next) - sqrt(near)
  const soft = 1 - smoothstep(0, 0.42, edge)
  const lr = 1 - smoothstep(0.012, 0.085, edge)
  const lg = 1 - smoothstep(0.018, 0.105, edge)
  const lb = 1 - smoothstep(0.026, 0.14, edge)
  const fade = 1 - 0.62 * smoothstep(0.25, 0.85, length(vec2(p.uv.x - 0.5, p.uv.y - 0.5)))
  const r = mix((0.012 + soft * 0.03 + lr * 0.62) * fade, 0.8 + soft * 0.05 + lr * 0.15, light)
  const g = mix((0.075 + soft * 0.13 + lg * 0.68) * fade, 0.895 + soft * 0.03 + lg * 0.075, light)
  const b = mix((0.135 + soft * 0.19 + lb * 0.66) * fade, 0.94 + soft * 0.02 + lb * 0.04, light)
  return vec4(r, g, b, 1)
})

// Drawn at a lower sharpness, then stretched: far less to work out.
const image = picture(p => pool.sample(p.uv))

export default shader({ fps: 30, passes: [pool, image] })
