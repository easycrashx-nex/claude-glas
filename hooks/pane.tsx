// The side window: what Claude is doing, its steps, its files, and the room left.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Edited, Step } from '../types'
import { PLAN_TOOL, filesAfter, finish, nameOf, stepsAfter } from './board'
import type { PlanInput } from './board'
import { timeOf } from './working'

const PANE = 'glas'
const FILES_SHOWN = 8

const isPaneOpen = atom({ plugin: 'glas', key: 'isPaneOpen' } as const, false)
const steps = atom({ plugin: 'glas', key: 'steps' } as const, [] as Step[])
const files = atom({ plugin: 'glas', key: 'files' } as const, [] as Edited[])
const percent = atom({ plugin: 'glas', key: 'percent' } as const, null as number | null)
const startedAt = atom({ plugin: 'glas', key: 'startedAt' } as const, null)
const seconds = atom({ plugin: 'glas', key: 'seconds' } as const, 0)

async function measure($: EngineInterface) {
  const { context } = await $.session.usage()
  const now = context.percent ?? null

  if (now !== (await read($, percent))) {
    await update($, percent, () => now)
  }
}

/** Opens the window, or closes it, and says which. */
export async function togglePane($: EngineInterface): Promise<string> {
  if (await read($, isPaneOpen)) {
    await update($, isPaneOpen, () => false)
    await $.ui.close({ id: PANE })

    return 'Das Seitenfenster ist zu. Mit /glas seite kommt es wieder.'
  }
  await measure($)
  await update($, isPaneOpen, () => true)
  const opened = await $.ui.open({ id: PANE, title: 'Glas' })

  return opened.isPlaced
    ? 'Das Seitenfenster ist offen.'
    : `Das Seitenfenster wird hier gerade nicht gezeigt: ${opened.reason}`
}

const MARK: Record<Step['status'], string> = { completed: '✓', in_progress: '●', pending: '○' }

/** A reload closes the window: bring it back where the person had it open. */
export async function reopenPane($: EngineInterface) {
  if (await read($, isPaneOpen)) {
    await $.ui.open({ id: PANE, title: 'Glas' })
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
  await measure($)
}

export const registerPane: Register = on => {
  on('ui.close', async ($, e, next) => {
    // Only the person's own close counts: a reload closes it too.
    if (e.id === PANE && e.origin.kind === 'person') {
      await update($, isPaneOpen, () => false)
    }

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)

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
    }

    return ran
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const list = await read($, steps)
    const edited = await read($, files)
    const full = await read($, percent)
    const ran = await read($, seconds)
    const isWorking = (await read($, startedAt)) !== null
    const done = list.filter(step => step.status === 'completed').length
    const now = isWorking ? (list.find(step => step.status === 'in_progress')?.content ?? 'Arbeitet') : 'Wartet auf dich'

    const bar = (share: number) => (
      <Box width="100%" height={0.3} backgroundColor="rate_limit_empty">
        <Box width={`${Math.round(share * 100)}%`} height={0.3} backgroundColor="rate_limit_fill" />
      </Box>
    )
    const head = (title: string, figure?: string) => (
      <Box flexDirection="row" justifyContent="space-between" gap="sm">
        <Text size="footnote" color="inactive">
          {title}
        </Text>
        {figure !== undefined && (
          <Text size="footnote" color="inactive" tabular>
            {figure}
          </Text>
        )}
      </Box>
    )

    const card = (
      <Box flexDirection="column" gap="xs" padding="md" borderStyle="round" borderColor="promptBorder" backgroundColor="userMessageBackground">
        <Box flexDirection="row" justifyContent="space-between" gap="sm">
          <Text size="footnote" color="inactive">
            Gerade
          </Text>
          {ran > 0 && (
            <Text size="footnote" color={isWorking ? 'suggestion' : 'inactive'} tabular>
              {isWorking ? timeOf(ran) : `zuletzt ${timeOf(ran)}`}
            </Text>
          )}
        </Box>
        <Text weight="medium">{now}</Text>
      </Box>
    )

    if (e.props.placement === 'widget') {
      return card
    }

    return (
      <Box flexDirection="column" gap="lg" padding="md">
        {card}
        {list.length > 0 && (
          <Box flexDirection="column" gap="sm">
            {head('Schritte', `${done} von ${list.length}`)}
            {bar(done / list.length)}
            {list.map(step => (
              <Box flexDirection="row" gap="sm">
                <Text color={step.status === 'pending' ? 'inactive' : 'suggestion'}>{MARK[step.status]}</Text>
                <Box flexShrink={1}>
                  <Text color={step.status === 'in_progress' ? 'text' : 'inactive'}>{step.content}</Text>
                </Box>
              </Box>
            ))}
          </Box>
        )}
        <Box flexDirection="column" gap="sm">
          {head('Bearbeitete Dateien', String(edited.length))}
          {edited.length === 0 && <Text color="inactive">Noch keine</Text>}
          {edited.slice(0, FILES_SHOWN).map(file => (
            <Box flexDirection="row" justifyContent="space-between" gap="sm">
              <Box flexShrink={1} overflow="hidden">
                <Text wrap="truncate-start">{nameOf(file.path)}</Text>
              </Box>
              <Text color="suggestion" tabular>
                {`+${file.added}${file.removed > 0 ? ` −${file.removed}` : ''}`}
              </Text>
            </Box>
          ))}
          {edited.length > FILES_SHOWN && <Text color="inactive">{`und ${edited.length - FILES_SHOWN} weitere`}</Text>}
        </Box>
        {full !== null && (
          <Box flexDirection="column" gap="sm">
            {head('Chat-Speicher', `${full} %`)}
            {bar(full / 100)}
          </Box>
        )}
      </Box>
    )
  })
}
