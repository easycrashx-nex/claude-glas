// Contour lines of a slowly shifting landscape. A soft hill follows the pointer,
// and light gathers around the message box.
import { abs, buffer, clamp, composer, dt, exp, first, floor, fract, fwidth, length, max, min, mix, picture, pointers, scene, shader, sin, size, smoothstep, step, time, values, vec2, vec4 } from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

/** `work` is 1 while Claude's turn runs, `done` once it answered, until the next. */
const state = values({ work: [0, 1], done: [0, 1] })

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

// One texel: where the hill is, in points, how high, and how fresh the last
// click is. It trails the pointer, and moves at once only while it is flat.
const hill: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, () => {
  const last = hill.at(vec2(0, 0))
  let x = last.x
  let y = last.y
  let here = 0
  let click = last.w * exp(dt * -2.2)
  for (const hand of pointers) {
    const live = 1 - step(0.0001, hand.gone)
    x = mix(x, hand.at.x, live)
    y = mix(y, hand.at.y, live)
    here = max(here, live)
    click = max(click, hand.down * (1 - step(0.05, hand.age)))
  }
  const follow = max(1 - exp(dt * -2), 1 - step(0.02, last.z))
  return vec4(mix(last.x, x, follow), mix(last.y, y, follow), mix(last.z, here, 1 - exp(dt * -1.5)), click)
})

// One texel: what is left of the wave a sent message starts, 1 to 0, and `work`
// as it was, to see it begin. Then the same two for an answer and `done`. A chat
// that is opened after its answer starts without a wave.
const wave: Buffer = buffer({ size: [1, 1], float: 32, filter: 'nearest' }, () => {
  const last = wave.at(vec2(0, 0))
  const begins = step(0.5, state.work) * (1 - step(0.5, last.y))
  const ends = first ? 0 : step(0.5, state.done) * (1 - step(0.5, last.w))
  return vec4(max(begins, max(last.x - dt / 2.8, 0)), state.work, max(ends, max(last.z - dt / 3.6, 0)), state.done)
})

// Everything soft is worked out small and stretched, and only the lines are drawn
// sharp: at full sharpness all of this cost most of a frame. The height takes two
// lanes, a coarse step and the rest, since one 16-bit lane would make lines wobble.
const land = buffer({ scale: 0.25, float: 16, filter: 'nearest' }, p => {
  const x = p.point.x / 330 + time * 0.018
  const y = p.point.y / 330 - time * 0.011
  const drift = time * 0.03
  const plain = noise(x, y + drift) * 0.62 + noise(x * 2.1 + 7, y * 2.1 - drift) * 0.27 + noise(x * 4.3 + 3, y * 4.3 + drift) * 0.11
  const top = hill.at(vec2(0, 0))
  const ax = (p.point.x - top.x) / 180
  const ay = (p.point.y - top.y) / 180
  const near = exp((ax * ax + ay * ay) * -1) * top.z
  // Toward one height rather than added on, so a valley gets a hill too.
  const height = mix(plain, 1.05, near * 0.14)
  const coarse = floor(height * 64) / 64
  return vec4(coarse, height - coarse, noise(x * 0.8 - drift * 2, y * 0.8 + 11), noise(x * 0.6 + 20, y * 0.6))
})

// The lights: how strong the bands are, the glow behind the app's own panels,
// the glow around the message box, and the wave of a sent message.
const lights = buffer({ scale: 0.25, float: 16 }, p => {
  const top = hill.at(vec2(0, 0))

  // The message box: how far outside it this point is, in points.
  // The app names the first grey box above the prompt, and that can be a small
  // button in a card. Only one that fills most of the chat's width counts: the
  // chat starts after the sidebar and has the box in its middle, so it ends at `edge`.
  const edge = (composer.x + composer.z) * size.x - 288
  const boxWide = (composer.z - composer.x) * size.x
  const room = max((edge - 288) * 0.7, 1)
  const hasBox = step(0.01, composer.z - composer.x) * step(min(room, 400), boxWide)
  const halfWide = (composer.z - composer.x) * size.x * 0.5 + 0.001
  const halfHigh = (composer.w - composer.y) * size.y * 0.5 + 0.001
  const bx = p.point.x - (composer.x + composer.z) * size.x * 0.5
  const by = p.point.y - (composer.y + composer.w) * size.y * 0.5
  const off = max(length(vec2(max(abs(bx) - halfWide + 16, 0), max(abs(by) - halfHigh + 16, 0))) - 16, 0)
  const rim = exp(off / -20) * hasBox

  // Working: a light goes round, along the top to the right and back below.
  const along = clamp(bx / halfWide, -1, 1) * 0.5 + 0.5
  const lap = mix(2 - along, along, step(0, by))
  const gap = abs(fract((lap - time * 0.3) * 0.5 + 0.5) - 0.5) * 2
  const runner = exp(gap * gap * -16) * state.work

  // The pointer: light gathers where it comes near, a little more on a click.
  const hx = max(abs(top.x - (composer.x + composer.z) * size.x * 0.5) - halfWide, 0)
  const hy = max(abs(top.y - (composer.y + composer.w) * size.y * 0.5) - halfHigh, 0)
  const close = exp(length(vec2(hx, hy)) / -70) * top.z
  const reach = (p.point.x - top.x) / 120
  const touch = exp(reach * reach * -1) * close * (0.26 + top.w * 0.3)

  // Answered: light sinks through the lines and comes to rest at the message box.
  const sent = wave.at(vec2(0, 0))
  const gone = 1 - sent.z
  const boxTop = composer.w * size.y
  const sink = (p.point.y - mix(size.y + 200, boxTop, smoothstep(0, 0.8, gone))) / 120
  const falls = exp(sink * sink * -1) * smoothstep(0, 0.35, sent.z) * hasBox * 1.1
  const rests = smoothstep(0.55, 0.78, gone) * smoothstep(0, 0.22, sent.z)
  const aura = rim * min(0.08 + runner * 0.42 + touch + rests * 0.3, 0.6)

  // Sent: a soft ring leaves the box and lights the lines it crosses.
  const front = (off - (1 - sent.x) * 900) / 80
  const ring = exp(front * front * -1) * sent.x * hasBox * 0.5

  // The app covers its sidebar by 74 % and blurs it hard, so thin lines vanish
  // there. Every third one runs as a broad band of light behind it.
  const left = 1 - smoothstep(225, 300, p.point.x)
  // The menu on the right is covered the same way. The message box sits in the
  // middle of what is left between the two, which tells where the menu starts.
  const isWhole = step(min(room, 800), boxWide)
  const right = smoothstep(edge + 15, edge + 90, p.point.x) * smoothstep(150, 220, size.x - edge) * hasBox * isWhole
  return vec4(left + right * 1.3, max(left, right), aura, max(ring, falls))
})

const image = picture(p => {
  const light = step(0.5, scene.sample(p.uv).g)
  // Stretched by hand: the GPU's own filter rounds, which frays the lines.
  const gx = p.uv.x * land.size.x - 0.5
  const gy = p.uv.y * land.size.y - 0.5
  const cx = floor(gx)
  const cy = floor(gy)
  const low = vec4(mix(land.at(vec2(cx, cy)), land.at(vec2(cx + 1, cy)), gx - cx))
  const high = vec4(mix(land.at(vec2(cx, cy + 1)), land.at(vec2(cx + 1, cy + 1)), gx - cx))
  const soft = vec4(mix(low, high, gy - cy))
  const lit = lights.sample(p.uv)
  const behind = lit.y
  const aura = lit.z
  const level = (soft.x + soft.y) * 11
  const away = abs(fract(level) - 0.5) / (fwidth(level) + 0.0001)
  const line = 1 - smoothstep(0.5, 1.7, away)
  const glow = 1 - smoothstep(0, 9, away)
  const shine = smoothstep(0.25, 0.8, soft.z)
  const tint = soft.w
  const ink = min(line * mix(0.2, 0.95, shine) + glow * shine * 0.1 + (line * 0.8 + glow * 0.1) * lit.w, 1)
  const band = (1 - smoothstep(0.04, 0.32, abs(fract(level / 3) - 0.5))) * lit.x
  const r = mix(0.031 + ink * mix(0.6, 0.46, tint) + band * 0.1 + behind * 0.06 + aura * 0.06, 0.93 - ink * 0.62 - band * 0.5 - aura * 0.5, light)
  const g = mix(0.035 + ink * 0.64 + band * 0.28 + behind * 0.15 + aura * 0.42, 0.93 - ink * 0.58 - band * 0.3 - aura * 0.28, light)
  const b = mix(0.047 + ink * 0.75 + band * 0.56 + behind * 0.32 + aura * 0.95, 0.95 - ink * mix(0.5, 0.36, tint) - band * 0.04, light)
  return vec4(r, g, b, 1)
})

export default shader({ fps: 30, passes: [hill, wave, land, lights, image] })
