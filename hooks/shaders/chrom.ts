// Slow liquid metal: a folded surface, lit by its slope, with color in the dips.
import { buffer, exp, floor, fract, mix, picture, pow, scene, shader, sin, smoothstep, sqrt, step, time, vec4 } from 'claude-code/shader'

function hash(x: number, y: number): number {
  return fract(sin(x * 12.71 + y * 31.17) * 4375.85)
}

function noise(x: number, y: number): number {
  const ix = floor(x)
  const iy = floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const low = mix(hash(ix, iy), hash(ix + 1, iy), ux)
  const high = mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), ux)
  return mix(low, high, uy)
}

function height(x: number, y: number): number {
  const a = x * 0.82 + y * 0.57
  const b = y * 0.82 - x * 0.57
  const w = noise(a * 0.9 + time * 0.04, b * 0.7 - time * 0.03)
  const u = a * 2.7 + w * 2.2
  const v = b * 0.95 + w * 1.3 - time * 0.05
  return noise(u, v) * 0.62 + noise(u * 2.2 + 4, v * 1.7 + time * 0.04) * 0.28
}

const soft = buffer({ scale: 0.6 }, p => {
  const light = step(0.5, scene.sample(p.uv).g)
  const x = p.point.x / 330
  const y = p.point.y / 330
  const h = height(x, y)
  const sx = (height(x + 0.012, y) - h) / 0.012
  const sy = (height(x, y + 0.012) - h) / 0.012
  const steep = sqrt(1 + sx * sx * 1.6 + sy * sy * 1.6)
  const nx = (sx * -1.26) / steep
  const ny = (sy * -1.26) / steep
  const room = noise(nx * 2.6 + 3, ny * 2.6 + 6 + h)
  const sky = smoothstep(0.42, 0.78, room + ny * 0.3)
  const rim = exp((nx - 0.52) * (nx - 0.52) * -26) + exp((ny - 0.6) * (ny - 0.6) * -34) * 0.7
  const area = smoothstep(0.2, 0.75, noise(x * 0.42 + time * 0.012, y * 0.42 + 9))
  const metal = (pow(sky, 1.5) * 0.46 + rim * 0.34) * mix(0.2, 1, area)
  const tint = (1 - area) * smoothstep(0.25, 0.75, h) * 0.075
  const hue = h * 15 + x * 1.5
  const r = mix(0.022 + metal * 0.93 + tint * (0.5 + 0.5 * sin(hue)), 0.955 - metal * 0.44, light)
  const g = mix(0.022 + metal * 0.94 + tint * (0.5 + 0.5 * sin(hue + 2.1)), 0.955 - metal * 0.42, light)
  const b = mix(0.03 + metal + tint * (0.5 + 0.5 * sin(hue + 4.2)), 0.97 - metal * 0.36, light)
  return vec4(r, g, b, 1)
})

// Drawn at a lower sharpness, then stretched: far less to work out.
const image = picture(p => soft.sample(p.uv))

export default shader({ fps: 30, passes: [soft, image] })
