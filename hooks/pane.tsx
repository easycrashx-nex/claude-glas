// The side window: what Claude is doing, its tasks as a ridge, its steps, its
// files, what the chat costs, and the room left.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Edited, Limit, Overall, Spent, Step, Task } from '../types'
import { foldArea } from './area'
import {
  PLAN_TOOL,
  endedIn,
  filesAfter,
  finish,
  nameOf,
  stepsAfter,
  taskNameOf,
  tasksAfter,
  tasksStopped,
  tasksWith,
} from './board'
import type { PlanInput } from './board'
import { COST_HEIGHT, RIDGE_HEIGHT, costRidge, isRunning, markOf, ridge } from './ridge'
import { dollars, freeAt, hourOf, tokensOf } from './spend'
import { tally } from './tally'
import { timeOf } from './working'

const PANE = 'glas'
const TITLE = 'Überblick'
const TASKS_SHOWN = 10
const FILES_SHOWN = 8
export const LIMITS: Record<string, string> = { five_hour: '5 Stunden', seven_day: 'Woche' }
/** From the ground up: read, remembered, answered. */
const SHARES = { read: '#2468b8', write: '#4da3ff', answer: '#c3e0ff' } as const

const isPaneOpen = atom({ plugin: 'glas', key: 'isPaneOpen' } as const, false)
const steps = atom({ plugin: 'glas', key: 'steps' } as const, [] as Step[])
const tasks = atom({ plugin: 'glas', key: 'tasks' } as const, [] as Task[])
const files = atom({ plugin: 'glas', key: 'files' } as const, [] as Edited[])
const percent = atom({ plugin: 'glas', key: 'percent' } as const, null as number | null)
const spent = atom({ plugin: 'glas', key: 'spent' } as const, null as Spent | null)
const overall = atom({ plugin: 'glas', key: 'overall' } as const, null as Overall | null)
const limits = atom({ plugin: 'glas', key: 'limits' } as const, [] as Limit[])
const startedAt = atom({ plugin: 'glas', key: 'startedAt' } as const, null)
const seconds = atom({ plugin: 'glas', key: 'seconds' } as const, 0)

export async function measure($: EngineInterface) {
  const { context, rateLimits } = await $.session.usage()
  const now = context.percent ?? null

  if (now !== (await read($, percent))) {
    await update($, percent, () => now)
  }
  const told = rateLimits
    .filter(({ kind }) => LIMITS[kind] !== undefined)
    .map(({ kind, percentUsed, resetsAt }) => {
      const at = Date.parse(resetsAt ?? '')

      return { kind, percent: Math.round(percentUsed), resetsAt: Number.isNaN(at) ? null : at }
    })

  if (JSON.stringify(told) !== JSON.stringify(await read($, limits))) {
    await update($, limits, () => told)
  }
}

let counting: { cancel: () => void } | undefined

/** Other chats go on while this one rests, so an open window counts each minute. */
function keepCounting($: EngineInterface) {
  counting?.cancel()
  counting = $.clock.every(60_000, () => tally($, true))
  void tally($, true)
}

/** Not waited for: a long chat takes a while to read, and nothing hangs on it. */
async function countSoon($: EngineInterface) {
  if (await read($, isPaneOpen)) {
    void tally($, false)
  }
}

export const OPENED = 'Das Seitenfenster ist offen.'

/** Opens the window, or closes it, and says which. */
export async function togglePane($: EngineInterface): Promise<string> {
  if (await read($, isPaneOpen)) {
    await update($, isPaneOpen, () => false)
    counting?.cancel()
    await $.ui.close({ id: PANE })
    await foldArea($, async () => !(await read($, isPaneOpen)))

    return 'Das Seitenfenster ist zu. Mit /glas seite kommt es wieder.'
  }
  await measure($)
  await update($, isPaneOpen, () => true)
  keepCounting($)
  const opened = await $.ui.open({ id: PANE, title: TITLE })

  return opened.isPlaced
    ? OPENED
    : `Das Seitenfenster wird hier gerade nicht gezeigt: ${opened.reason}`
}

const MARK: Record<Step['status'], string> = { completed: '✓', in_progress: '●', pending: '○' }
const SPOKEN: Record<Step['status'], string> = { completed: 'erledigt', in_progress: 'läuft', pending: 'offen' }

/** A reload closes the window: bring it back where the person had it open. */
export async function reopenPane($: EngineInterface) {
  if (await read($, isPaneOpen)) {
    keepCounting($)
    await $.ui.open({ id: PANE, title: TITLE })
  }
}

/** A finished list belongs to the task before. */
export async function beginSteps($: EngineInterface) {
  if ((await read($, steps)).every(step => step.status === 'completed')) {
    await update($, steps, () => [])
  }
}

/** An answered turn is done with its step, as the app's own list has it. */
export async function endSteps($: EngineInterface, isAnswered: boolean) {
  if (isAnswered) {
    await update($, steps, finish)
  }
  const now = await $.clock.now()
  await update($, tasks, list => tasksStopped(list, now))
  await measure($)
  await countSoon($)
}

export const registerPane: Register = on => {
  on('ui.close', async ($, e, next) => {
    // Only the person's own close counts: a reload closes it too.
    if (e.id === PANE && e.origin.kind === 'person') {
      await update($, isPaneOpen, () => false)
      counting?.cancel()
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const name = e.agentId === undefined ? taskNameOf(e) : undefined

    if (name !== undefined) {
      const task: Task = { id: e.tool_use_id, name, startedAt: await $.clock.now(), ms: null, state: 'running' }
      await update($, tasks, list => tasksWith(list, task))
    }
    const ran = await next(e)

    if (name !== undefined) {
      const now = await $.clock.now()
      const result = ran.result as { backgroundTaskId?: string; isAsync?: boolean } | undefined
      const goesOn = e.tool === 'Monitor' || result?.backgroundTaskId !== undefined || result?.isAsync === true
      const state = ran.deny !== undefined || ran.isError ? 'failed' : goesOn ? 'background' : 'done'
      await update($, tasks, list => tasksAfter(list, e.tool_use_id, state, now))
    }
    if (ran.deny !== undefined || ran.isError) {
      return ran
    }
    if (e.agentId === undefined && e.tool === PLAN_TOOL) {
      await update($, steps, list => stepsAfter(list, e as PlanInput))
    } else if (e.agentId === undefined && e.tool === 'TodoWrite') {
      await update($, steps, () => stepsAfter([], { items: e.todos }))
    }
    if (e.tool === 'Edit' || e.tool === 'Write') {
      const done = ran.result as { filePath: string; structuredPatch?: { lines: string[] }[]; type?: string; content?: string }
      await update($, files, list =>
        filesAfter(list, done.filePath, done.structuredPatch ?? [], done.type === 'create' ? done.content : undefined),
      )
    }
    if (e.agentId === undefined) {
      await measure($)
      await countSoon($)
    }

    return ran
  })

  on('prompt.submit', async ($, e, next) => {
    const ended = e.origin?.kind === 'task-notification' ? endedIn(e.text) : undefined

    if (ended !== undefined) {
      const now = await $.clock.now()
      await update($, tasks, list => tasksAfter(list, ended.id, ended.state, now))
    }

    return next(e)
  })

  // The engine measures once a turn is written down: its last answer counts then.
  on('session.measure', async ($, e, next) => {
    await measure($)
    await countSoon($)

    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const Svg = e.surface === 'terminal' ? undefined : $.ui.resolve(e).Svg
    const began = await read($, startedAt)
    const ran = await read($, seconds)
    const list = await read($, steps)
    const going = list.find(step => step.status === 'in_progress')?.content

    const title = (
      <Box flexDirection="column" gap="xs">
        <Text size="heading" weight="semibold">
          {began === null ? 'Wartet auf dich' : (going ?? 'Arbeitet')}
        </Text>
        {ran > 0 && (
          <Text color={began === null ? 'inactive' : 'suggestion'} tabular>
            {began === null ? `Zuletzt ${timeOf(ran)} gearbeitet` : `Läuft seit ${timeOf(ran)}`}
          </Text>
        )}
      </Box>
    )

    if (e.props.placement === 'widget') {
      return title
    }

    const all = await read($, tasks)
    const edited = await read($, files)
    const full = await read($, percent)
    const cost = await read($, spent)
    const everywhere = await read($, overall)
    const plan = await read($, limits)
    // The turn's own clock redraws this each second. Between turns each scrolled row
    // does, so whole minutes keep those drawings the same.
    const now = began === null ? Math.ceil((await $.clock.now()) / 60_000) * 60_000 : began + ran * 1000

    const head = (words: string, figure: string) => (
      <Box flexDirection="row" justifyContent="space-between" gap="sm">
        <Text weight="semibold">{words}</Text>
        <Text color="inactive" tabular>
          {figure}
        </Text>
      </Box>
    )
    const row = (words: string, figure: string, isBlue: boolean, wrap: 'truncate-end' | 'truncate-start') => (
      <Box flexDirection="row" justifyContent="space-between" gap="md">
        <Box flexShrink={1} overflow="hidden">
          <Text wrap={wrap}>{words}</Text>
        </Box>
        <Box flexShrink={0}>
          <Text color={isBlue ? 'suggestion' : 'inactive'} tabular>
            {figure}
          </Text>
        </Box>
      </Box>
    )
    const bar = (filled: number) => (
      <Box width="100%" height={0.3} backgroundColor="rate_limit_empty">
        <Box width={`${Math.min(100, Math.round(filled))}%`} height={0.3} backgroundColor="rate_limit_fill" />
      </Box>
    )
    const shareOf = (part: keyof typeof SHARES) =>
      cost === null || cost.usd === 0 ? 0 : Math.round((100 * cost[part]) / cost.usd)
    const share = (part: keyof typeof SHARES, words: string) => (
      <Box flexDirection="row" gap="xs">
        <Text color={SHARES[part]}>■</Text>
        <Text color="inactive" tabular>{`${words} ${shareOf(part)} %`}</Text>
      </Box>
    )
    const isWhole = (cost?.isWhole ?? true) && (everywhere?.isWhole ?? true)
    const timeOfTask = ({ state, ms, startedAt: from }: Task) =>
      state === 'background'
        ? 'läuft im Hintergrund'
        : `${state === 'failed' ? 'Fehler, ' : ''}${timeOf(Math.round(Math.max(0, ms ?? now - from) / 1000))}`

    return (
      <Box flexDirection="column" gap="lg" padding="md">
        {title}
        {Svg !== undefined && (
          <Svg source={ridge(all, now)} alt={`Höhenprofil der Aufgaben: ${all.length}`} width={1600} height={RIDGE_HEIGHT} />
        )}
        {list.length > 0 && (
          <Box flexDirection="column" gap="sm">
            {head('Schritte', `${list.filter(step => step.status === 'completed').length} von ${list.length}`)}
            <Box flexDirection="column">
              {list.map((step, i) => (
                <Box flexDirection="row" gap="sm">
                  <Box flexDirection="column" alignItems="center" width={2.5} flexShrink={0}>
                    {Svg === undefined ? (
                      <Text color="suggestion">{MARK[step.status]}</Text>
                    ) : (
                      <Svg source={markOf(step.status)} alt={SPOKEN[step.status]} width={18} height={18} />
                    )}
                    {i < list.length - 1 && (
                      <Box
                        flexGrow={1}
                        width={0.25}
                        backgroundColor={step.status === 'completed' ? 'suggestion' : 'promptBorder'}
                      />
                    )}
                  </Box>
                  <Box flexShrink={1} paddingBottom={i < list.length - 1 ? 'sm' : 0}>
                    <Text color={step.status === 'in_progress' ? 'text' : 'inactive'}>{step.content}</Text>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        )}
        {cost === null ? (
          <Text color="inactive">Der Verbrauch wird gezählt …</Text>
        ) : (
          <Box flexDirection="column" gap="md">
            <Box flexDirection="column" gap="xs">
              <Box flexDirection="row" justifyContent="space-between" alignItems="flex-end" gap="md">
                <Text size="title" weight="semibold" tabular>
                  {dollars(cost.usd)}
                </Text>
                <Text color="suggestion" tabular>
                  {tokensOf(cost.tokens)}
                </Text>
              </Box>
              <Text color="inactive">Dieser Chat, geschätzt nach API-Preisen</Text>
              {!isWhole && <Text color="inactive">Für ein Modell fehlt der Preis: Die Summe ist zu niedrig.</Text>}
            </Box>
            {Svg !== undefined && cost.messages.length > 0 && (
              <Svg
                source={costRidge(cost.messages)}
                alt={`Kosten je Nachricht, die teuerste ${dollars(cost.top)}, die letzte ${dollars(cost.messages.at(-1) ?? 0)}`}
                width={1600}
                height={COST_HEIGHT}
              />
            )}
            {cost.messages.length > 0 && (
              <Box flexDirection="column" gap="sm">
                <Text color="inactive">
                  {cost.count > cost.messages.length
                    ? `Jeder Gipfel ist eine Nachricht, die letzten ${cost.messages.length} von ${cost.count}`
                    : 'Jeder Gipfel ist eine Nachricht'}
                </Text>
                {row('Letzte Nachricht', dollars(cost.messages.at(-1) ?? 0), true, 'truncate-end')}
                {row('Teuerste bisher', dollars(cost.top), false, 'truncate-end')}
              </Box>
            )}
            {cost.usd > 0 && (
              <Box flexDirection="column" gap="sm">
                <Text weight="semibold">Wofür</Text>
                <Box flexDirection="row" width="100%" height={0.5}>
                  <Box width={`${shareOf('read')}%`} height={0.5} backgroundColor={SHARES.read} />
                  <Box width={`${shareOf('write')}%`} height={0.5} backgroundColor={SHARES.write} />
                  <Box flexGrow={1} height={0.5} backgroundColor={SHARES.answer} />
                </Box>
                <Box flexDirection="row" flexWrap="wrap" columnGap="md">
                  {share('read', 'Gelesen')}
                  {share('write', 'Gemerkt')}
                  {share('answer', 'Antworten')}
                </Box>
              </Box>
            )}
            {everywhere !== null && (
              <Box flexDirection="column" gap="xs">
                <Box flexDirection="row" justifyContent="space-between" gap="sm">
                  <Text weight="semibold">5 Stunden, alle Chats</Text>
                  <Text color="suggestion" tabular>
                    {dollars(everywhere.usd)}
                  </Text>
                </Box>
                <Text color="inactive" tabular>
                  {`${tokensOf(everywhere.tokens)} in ${everywhere.chats} ${everywhere.chats === 1 ? 'Chat' : 'Chats'} seit ${hourOf(everywhere.from)}`}
                </Text>
              </Box>
            )}
          </Box>
        )}
        {plan.length > 0 && (
          <Box flexDirection="column" gap="sm">
            <Text weight="semibold">Limits</Text>
            {plan.map(({ kind, percent: used, resetsAt }) => (
              <Box flexDirection="column" gap="xs">
                {row(
                  `${LIMITS[kind]}${resetsAt === null || resetsAt <= now ? '' : `, frei ${freeAt(resetsAt, now)}`}`,
                  `${used} %`,
                  false,
                  'truncate-end',
                )}
                {bar(used)}
              </Box>
            ))}
          </Box>
        )}
        {all.length === 0 ? (
          <Text color="inactive">Noch keine Aufgaben. Jede wird hier ein Gipfel: je länger sie dauert, desto höher.</Text>
        ) : (
          <Box flexDirection="column" gap="sm">
            {head('Aufgaben', String(all.length))}
            {all.slice(0, TASKS_SHOWN).map(task => row(task.name, timeOfTask(task), isRunning(task), 'truncate-end'))}
            {all.length > TASKS_SHOWN && <Text color="inactive">{`und ${all.length - TASKS_SHOWN} ältere`}</Text>}
          </Box>
        )}
        {edited.length > 0 && (
          <Box flexDirection="column" gap="sm">
            {head('Bearbeitete Dateien', String(edited.length))}
            {edited
              .slice(0, FILES_SHOWN)
              .map(({ path, added, removed }) =>
                row(nameOf(path), `+${added}${removed > 0 ? ` −${removed}` : ''}`, true, 'truncate-start'),
              )}
            {edited.length > FILES_SHOWN && <Text color="inactive">{`und ${edited.length - FILES_SHOWN} weitere`}</Text>}
          </Box>
        )}
        {full !== null && (
          <Box flexDirection="column" gap="sm">
            {head('Chat-Speicher', `${full} %`)}
            {bar(full)}
          </Box>
        )}
      </Box>
    )
  })
}
