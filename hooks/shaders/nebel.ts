// Flowing violet haze seen through a fine dot grid.
import { floor, fract, length, mix, picture, scene, shader, sin, smoothstep, step, time, vec2, vec4 } from 'claude-code/shader'

function hash(x: number, y: number): number {
  return fract(sin(x * 12.71 + y * 31.17) * 4375.85)
}

function noise(x: number, y: number): number {
  const ix = floor(x)
  const iy = floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const low = mix(hash(ix, iy), hash(ix + 1, iy), ux)
  const high = mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), ux)
  return mix(low, high, uy)
}

const image = picture(p => {
  const light = step(0.5, scene.sample(p.uv).g)
  const grid = 7
  const cx = floor(p.point.x / grid)
  const cy = floor(p.point.y / grid)
  const x = cx * grid / 420
  const y = cy * grid / 420
  const drift = time * 0.05
  const wx = noise(x + drift, y - drift * 0.5)
  const wy = noise(x + 5, y + 8 + drift * 0.7)
  const haze = noise(x * 1.2 + wx * 2.4, y * 1.2 + wy * 2.4 - drift) * 0.75 + noise(x * 3.1 + wy * 2, y * 3.1 + wx * 2) * 0.25
  const amount = smoothstep(0.28, 0.82, haze)
  const dx = fract(p.point.x / grid) - 0.5
  const dy = fract(p.point.y / grid) - 0.5
  const radius = 0.08 + amount * 0.4
  const dot = 1 - smoothstep(radius - 0.12, radius + 0.06, length(vec2(dx, dy)))
  const base = amount * 0.3
  const ink = base + dot * amount * 0.75
  const r = mix(0.028 + ink * mix(0.24, 0.72, amount), 0.95 - ink * 0.42, light)
  const g = mix(0.026 + ink * mix(0.2, 0.55, amount), 0.945 - ink * 0.5, light)
  const b = mix(0.05 + ink * mix(0.8, 0.95, amount), 0.975 - ink * 0.14, light)
  return vec4(r, g, b, 1)
})

export default shader({ fps: 30, passes: [image] })
