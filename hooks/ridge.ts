// The side window's drawings, first Claude's tasks as a mountain ridge. Each task is a
// summit, the newest at the right, and the longer it runs the higher it stands.
import type { Task } from '../types'

const WIDTH = 1600
export const RIDGE_HEIGHT = 148
/** Room at the right, so that the newest summit has its slope. */
const EDGE = 64
const APART = 46
const GROUND = 132
const ECHOES = 5

/** 0 for no time at all, 1 from ten minutes on. Short tasks still differ. */
export const heightOf = (ms: number): number => Math.min(1, Math.log1p(ms / 1000) / Math.log1p(600))

export const isRunning = (task: Task): boolean => task.state === 'running' || task.state === 'background'

/** An SVG that keeps its height: a narrow window cuts the oldest off at the left. */
export function ridge(tasks: readonly Task[], now: number): string {
  const summits = tasks.slice(0, Math.floor(WIDTH / APART)).map((task, i) => ({
    x: WIDTH - EDGE - i * APART,
    height: 9 + 92 * heightOf(task.ms ?? now - task.startedAt) ** 1.35,
    // Its own steep and its own long side, the same at every drawing.
    left: 13 + (task.startedAt % 17),
    right: 13 + ((task.startedAt >> 4) % 17),
    isRunning: isRunning(task),
  }))
  // Low hills run on under the summits, so that an empty window is no void.
  const riseAt = (x: number) =>
    7 +
    3 * Math.sin(x / 71) +
    2 * Math.sin(x / 29 + 1) +
    summits
      .map(({ x: at, height, left, right }) => height * Math.exp(-(Math.abs((x - at) / (x < at ? left : right)) ** 1.5)))
      // Slopes that meet run into one another, with no crease between.
      .reduce((sum, rise) => sum + rise ** 3, 0) **
      (1 / 3)
  const rises = Array.from({ length: WIDTH / 5 + 1 }, (_, i) => [i * 5, riseAt(i * 5)] as const)
  const line = (share: number, drop: number) =>
    rises.map(([x, rise], i) => `${i === 0 ? 'M' : 'L'}${x} ${(GROUND + drop - rise * share).toFixed(1)}`).join('')

  const echoes = Array.from({ length: ECHOES }, (_, i) => {
    const share = 1 - (i + 1) / (ECHOES + 1)

    return `<path d="${line(share, i * 2)}" stroke-width="1" opacity="${(0.12 + 0.36 * share).toFixed(2)}"/>`
  }).join('')
  const lights = summits
    .filter(summit => summit.isRunning)
    .map(({ x }) => {
      const y = (GROUND - riseAt(x)).toFixed(1)

      return `<circle cx="${x}" cy="${y}" r="26" fill="url(#l)" stroke="none"/><circle cx="${x}" cy="${y}" r="3.5" fill="#8cc4ff" stroke="none"/>`
    })
    .join('')

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${RIDGE_HEIGHT}" viewBox="0 0 ${WIDTH} ${RIDGE_HEIGHT}" preserveAspectRatio="xMaxYMid slice">` +
    '<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f8fff" stop-opacity=".34"/><stop offset="1" stop-color="#2f8fff" stop-opacity="0"/></linearGradient>' +
    '<radialGradient id="l"><stop offset="0" stop-color="#4da3ff" stop-opacity=".6"/><stop offset="1" stop-color="#4da3ff" stop-opacity="0"/></radialGradient></defs>' +
    `<path d="${line(1, 0)}L${WIDTH} ${RIDGE_HEIGHT}L0 ${RIDGE_HEIGHT}Z" fill="url(#f)"/>` +
    `<g fill="none" stroke="#3d95f5" stroke-linejoin="round">${echoes}<path d="${line(1, 0)}" stroke-width="2"/>${lights}</g></svg>`
  )
}

const COST_WIDTH = 600
export const COST_HEIGHT = 116
const COST_GROUND = 106

/**
 * What each message cost, the newest at the right: the dearest one fills the
 * height, the others stand to scale. It narrows with the window, whole.
 */
export function costRidge(messages: readonly number[]): string {
  const top = Math.max(...messages, 0.01)
  // Room at the right for the last one's light, in a narrow window too.
  const edge = 22
  const step = (COST_WIDTH - edge) / Math.max(messages.length, 12)
  const summits = messages.map((usd, i) => ({
    x: COST_WIDTH - edge - (messages.length - 1 - i) * step,
    height: (94 * usd) / top,
  }))
  const riseAt = (x: number) =>
    3 +
    summits
      .filter(summit => Math.abs(x - summit.x) < 5 * step)
      .map(({ x: at, height }) => height * Math.exp(-(Math.abs((x - at) / (step * (x < at ? 0.62 : 0.74))) ** 1.5)))
      .reduce((sum, rise) => sum + rise ** 3, 0) **
      (1 / 3)
  // Each summit is a point of the line, so that none is cut off between two.
  const places = [...Array.from({ length: COST_WIDTH / 2 + 1 }, (_, i) => i * 2), ...summits.map(({ x }) => x)]
  const rises = places.sort((a, b) => a - b).map(x => [x, riseAt(x)] as const)
  const line = (share: number, drop: number) =>
    rises.map(([x, rise], i) => `${i === 0 ? 'M' : 'L'}${+x.toFixed(1)} ${(COST_GROUND + drop - rise * share).toFixed(1)}`).join('')
  const echoes = [0.75, 0.5, 0.25]
    .map((share, i) => `<path d="${line(share, i)}" stroke-width="1" opacity="${(0.12 + 0.3 * share).toFixed(2)}"/>`)
    .join('')
  const last = summits.at(-1)
  // A dot is a line of no length: it stays round however the picture is pressed.
  const dot = (width: number, opacity: number) =>
    last === undefined
      ? ''
      : `<path d="M${last.x.toFixed(1)} ${(COST_GROUND - riseAt(last.x)).toFixed(1)}h.01" stroke="#c3e0ff" stroke-linecap="round" stroke-width="${width}" opacity="${opacity}"/>`

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="${COST_HEIGHT}" viewBox="0 0 ${COST_WIDTH} ${COST_HEIGHT}" preserveAspectRatio="none">` +
    '<style>path{vector-effect:non-scaling-stroke}</style>' +
    '<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f8fff" stop-opacity=".34"/><stop offset="1" stop-color="#2f8fff" stop-opacity=".04"/></linearGradient></defs>' +
    `<path d="${line(1, 0)}L${COST_WIDTH} ${COST_HEIGHT}L0 ${COST_HEIGHT}Z" fill="url(#f)"/>` +
    `<g fill="none" stroke="#4da3ff" stroke-linejoin="round">${echoes}<path d="${line(1, 0)}" stroke="#7dbbff" stroke-width="1.5"/>${dot(18, 0.16)}${dot(7, 1)}</g></svg>`
  )
}

/** A step's mark on the way: passed, here, or still ahead. */
export const MARKS = {
  completed: '<circle cx="9" cy="9" r="4.5" fill="#3d95f5"/>',
  in_progress: '<circle cx="9" cy="9" r="8.5" fill="#3d95f5" opacity=".25"/><circle cx="9" cy="9" r="5" fill="#8cc4ff"/>',
  pending: '<circle cx="9" cy="9" r="4" fill="none" stroke="#7d8696" stroke-width="1.5"/>',
} as const

export const markOf = (status: keyof typeof MARKS): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">${MARKS[status]}</svg>`
