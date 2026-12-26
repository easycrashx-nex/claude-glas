// The words of the working line.
import type { RenderPropsOf } from 'claude-code'

type SpinnerProps = RenderPropsOf['Spinner']

const DOING: Record<SpinnerProps['mode'], string> = {
  requesting: 'Denkt nach',
  thinking: 'Denkt nach',
  'tool-input': 'Arbeitet',
  'tool-use': 'Arbeitet',
  responding: 'Schreibt',
}

/** The app's own words. `Working` is its stand-in for none, so say what is going on. */
export function wordsOf({ word, message, suffix, mode }: SpinnerProps): string {
  return `${message ?? (word === 'Working' ? (DOING[mode] ?? 'Arbeitet') : word)}${suffix}`
}

const two = (n: number) => String(n).padStart(2, '0')

/** 7s, 1m 05s, 1h 02m */
export function timeOf(seconds: number): string {
  const minutes = Math.floor(seconds / 60)

  if (minutes === 0) {
    return `${seconds}s`
  }

  return minutes < 60 ? `${minutes}m ${two(seconds % 60)}s` : `${Math.floor(minutes / 60)}h ${two(minutes % 60)}m`
}
