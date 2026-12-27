// What the side window keeps: Claude's steps, its tasks and the files it edited.
import type { Edited, Step, Task } from '../types'

/** The desktop app's own list. */
export const PLAN_TOOL = 'mcp__ccd_turn__update_plan'

export type PlanInput = {
  items?: readonly { content: string; status: Step['status'] }[]
  advance?: boolean
  /** Counted from 1, as `start` is. */
  done?: readonly number[]
  start?: number
}

/** The list after one call of the app's plan tool. */
export function stepsAfter(steps: readonly Step[], { items, advance, done = [], start }: PlanInput): Step[] {
  let next: Step[] = (items ?? steps).map(({ content, status }) => ({ content, status }))

  if (advance) {
    next = finish(next)
    const first = next.findIndex(step => step.status === 'pending')
    next = next.map((step, i) => (i === first ? { ...step, status: 'in_progress' } : step))
  }
  next = next.map((step, i) => (done.includes(i + 1) ? { ...step, status: 'completed' } : step))

  return start === undefined
    ? next
    : next.map((step, i) =>
        i + 1 === start
          ? { ...step, status: 'in_progress' }
          : step.status === 'in_progress'
            ? { ...step, status: 'pending' }
            : step,
      )
}

/** The step under way is done. */
export const finish = (steps: readonly Step[]): Step[] =>
  steps.map(step => (step.status === 'in_progress' ? { ...step, status: 'completed' } : step))

type Hunk = { lines: readonly string[] }

/** The files after one more edit. A new file comes with no hunks, so its lines count. */
export function filesAfter(files: readonly Edited[], path: string, hunks: readonly Hunk[], created?: string): Edited[] {
  const before = files.find(file => file.path === path)
  const lines = hunks.flatMap(hunk => hunk.lines)
  const fresh = created === undefined || lines.length > 0 ? 0 : created.replace(/\n$/, '').split('\n').length
  const added = lines.filter(line => line.startsWith('+')).length + fresh
  const removed = lines.filter(line => line.startsWith('-')).length

  return [
    { path, added: (before?.added ?? 0) + added, removed: (before?.removed ?? 0) + removed },
    ...files.filter(file => file !== before),
  ].slice(0, 200)
}

export const nameOf = (path: string): string => path.split(/[\\/]/).at(-1) || path

/** The calls that count as a task: each says in words what it is for. */
const TASK_TOOLS = ['Bash', 'PowerShell', 'Agent', 'Monitor']

/** What a call is called in the list, or undefined for one that is no task. */
export function taskNameOf(call: { tool: string; description?: unknown; command?: unknown }): string | undefined {
  if (!TASK_TOOLS.includes(call.tool)) {
    return undefined
  }
  const words = [call.description, call.command].find(text => typeof text === 'string' && text.trim() !== '')

  return words === undefined ? call.tool : String(words).trim().split('\n')[0]?.slice(0, 200)
}

export const tasksWith = (tasks: readonly Task[], task: Task): Task[] => [task, ...tasks].slice(0, 100)

/** The list once a task ended, or went to the background: then it runs on. */
export const tasksAfter = (tasks: readonly Task[], id: string, state: Task['state'], now: number): Task[] =>
  tasks.map(task =>
    task.id === id && task.ms === null
      ? { ...task, state, ms: state === 'background' ? null : Math.max(0, now - task.startedAt) }
      : task,
  )

/** What a stopped turn left behind: no call of its own runs on. */
export const tasksStopped = (tasks: readonly Task[], now: number): Task[] =>
  tasks.reduce<Task[]>((list, { id, state }) => (state === 'running' ? tasksAfter(list, id, 'failed', now) : list), [...tasks])

/** The call a notification says has ended, and how. */
export function endedIn(text: string): { id: string; state: Task['state'] } | undefined {
  const id = /<tool-use-id>([^<]+)<\/tool-use-id>/.exec(text)?.[1]
  const status = /<status>([^<]+)<\/status>/.exec(text)?.[1]

  return id === undefined || status === undefined ? undefined : { id, state: status === 'completed' ? 'done' : 'failed' }
}
