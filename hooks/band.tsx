// The strip above the prompt: how full the chat and the plan are, and the button
// for the side window.
import { atom, read } from 'claude-code'
import type { Register } from 'claude-code'

import type { Limit } from '../types'
import { LIMITS, OPENED, togglePane } from './pane'

const isOn = atom({ plugin: 'glas', key: 'isOn' } as const, true)
const isPaneOpen = atom({ plugin: 'glas', key: 'isPaneOpen' } as const, false)
const percent = atom({ plugin: 'glas', key: 'percent' } as const, null as number | null)
const limits = atom({ plugin: 'glas', key: 'limits' } as const, [] as Limit[])

const METER_WIDTH = 5
/** Columns a meter takes beside its words: the bar, the number and the gaps. */
const METER_REST = METER_WIDTH + 8
const BUTTON_COLUMNS = 22

type Meter = { words: string; used: number }

/** The meters that fit beside the button, first come first; the row never wraps. */
export function metersIn(meters: Meter[], columns: number): Meter[] {
  let left = columns - BUTTON_COLUMNS
  const end = meters.findIndex(({ words }) => (left -= words.length + METER_REST) < 0)

  return end === -1 ? meters : meters.slice(0, end)
}

export const registerBand: Register = on => {
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const isOther = e.surface !== 'desktop' || e.props.hasSurvey || e.props.view.agentId !== undefined

    if (isOther || !(await read($, isOn))) {
      return next(e)
    }
    const { Box, Button, Text } = $.ui.resolve(e)
    const isOpen = await read($, isPaneOpen)
    const full = await read($, percent)
    const plan = await read($, limits)

    const meters = [
      ...(full === null ? [] : [{ words: 'Chat', used: full }]),
      ...plan.map(({ kind, percent: used }) => ({ words: LIMITS[kind] ?? kind, used })),
    ]
    const meter = ({ words, used }: Meter) => (
      <Box flexDirection="row" alignItems="center" gap="sm">
        <Text color="inactive">{words}</Text>
        <Box width={METER_WIDTH} height={0.3} backgroundColor="rate_limit_empty">
          <Box width={`${Math.min(100, Math.round(used))}%`} height={0.3} backgroundColor="rate_limit_fill" />
        </Box>
        <Text tabular>{`${Math.round(used)} %`}</Text>
      </Box>
    )

    return (
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" gap="md" width="100%">
        <Box flexDirection="row" alignItems="center" gap="lg">
          {metersIn(meters, e.props.bodyColumns).map(meter)}
        </Box>
        <Box flexShrink={0}>
          <Button
            key="seite"
            label={isOpen ? 'Überblick schließen' : 'Überblick öffnen'}
            onPress={async () => {
              const told = await togglePane($)

              // Opened, the window speaks for itself; refused, only this does.
              if (!isOpen && told !== OPENED) {
                $.ui.toast(told)
              }
            }}
          />
        </Box>
      </Box>
    )
  })
}
