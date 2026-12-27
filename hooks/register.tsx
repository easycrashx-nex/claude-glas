import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { SceneName } from '../types'
import { registerBand } from './band'
import { SCENES, blocker, isSceneName, lookOf } from './look'
import { beginSteps, endSteps, registerPane, reopenPane, togglePane } from './pane'
import { RING, RING_SIZE } from './ring'
import { GROUND } from './scene'
import { timeOf, wordsOf } from './working'

const isOn = atom({ plugin: 'glas', key: 'isOn' } as const, true)
const sceneName = atom({ plugin: 'glas', key: 'sceneName' } as const, 'linien' as SceneName)
const startedAt = atom({ plugin: 'glas', key: 'startedAt' } as const, null)
const seconds = atom({ plugin: 'glas', key: 'seconds' } as const, 0)

const isAnswered = atom({ plugin: 'glas', key: 'isAnswered' } as const, false)

const NAMES = Object.keys(SCENES).join(', ')

async function putOn($: EngineInterface) {
  const { style, sound, ...base } = lookOf(await read($, sceneName))

  // A build that takes no `sound` or no `style` refuses the whole set.
  try {
    return await $.theme.set({ ...base, style, sound })
  } catch (error) {
    $.ui.log(`glas: sound refused, ${String(error)}`)
  }
  try {
    return await $.theme.set({ ...base, style })
  } catch (error) {
    $.ui.log(`glas: style refused, ${String(error)}`)

    return await $.theme.set(base)
  }
}

let tick: { cancel: () => void } | undefined

function count($: EngineInterface) {
  tick?.cancel()
  tick = $.clock.every(1000, async () => {
    const start = await read($, startedAt)
    const now = await $.clock.now()

    if (start !== null) {
      await update($, seconds, () => Math.floor((now - start) / 1000))
    }
  })
}

export const register: Register = (on, options) => {
  registerPane(on, options)
  registerBand(on, options)
  const agents = new Set<string>()

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'glas',
      description: `Glas-Look aus/an, Seitenfenster (seite) oder Hintergrund wechseln: ${NAMES}`,
      argumentHint: '[seite|linien|wasser|chrom|neon|nebel]',
    })

    if (blocker !== undefined) {
      $.ui.log(`glas: ${blocker}`)
    }
    if (await read($, isOn)) {
      await putOn($)
    }
    // A reload in the middle of a turn stops the ticking: take it up again.
    if ((await read($, startedAt)) !== null) {
      count($)
    }
    await reopenPane($)

    return next(e)
  })

  on('command.run', { command: 'glas' }, async ($, e) => {
    const asked = e.args.trim().toLowerCase()

    if (asked === 'seite') {
      return { text: await togglePane($) }
    }
    if (asked === '' && (await read($, isOn))) {
      await update($, isOn, () => false)
      await $.theme.clear()

      return { text: 'Glas ist aus. Mit /glas schaltest du es wieder ein.' }
    }
    if (asked !== '') {
      if (!isSceneName(asked)) {
        return { text: `„${asked}“ gibt es nicht. Zur Auswahl: seite, ${NAMES}.` }
      }
      await update($, sceneName, () => asked)
    }
    await update($, isOn, () => true)
    const set = await putOn($)
    const title = SCENES[await read($, sceneName)].title

    return { text: set.isDrawn ? `Glas ist an: ${title}.` : `Glas ist an, wird hier aber nicht gezeichnet: ${set.reason}` }
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    const { plugin, scene } = e.props

    if (plugin.split('@')[0] !== 'glas' || !isSceneName(scene) || (e.surface !== 'desktop' && e.surface !== 'mobile')) {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)
    const ground = <Svg source={GROUND} alt={SCENES[scene].title} />

    // The engine reads each path off this source, so each is written out.
    switch (scene) {
      case 'linien':
        return (
          <Shader module="./shaders/linien.ts" values={{ work: (await read($, startedAt)) === null ? 0 : 1, done: (await read($, isAnswered)) ? 1 : 0 }}>
            {ground}
          </Shader>
        )
      case 'wasser':
        return <Shader module="./shaders/wasser.ts">{ground}</Shader>
      case 'chrom':
        return <Shader module="./shaders/chrom.ts">{ground}</Shader>
      case 'neon':
        return <Shader module="./shaders/neon.ts">{ground}</Shader>
      case 'nebel':
        return <Shader module="./shaders/nebel.ts">{ground}</Shader>
    }
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId !== undefined) {
      agents.add(e.agentId)

      return next(e)
    }
    const now = await $.clock.now()
    await update($, startedAt, () => now)
    await update($, isAnswered, () => false)
    await update($, seconds, () => 0)
    count($)
    await beginSteps($)

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      tick?.cancel()
      tick = undefined
      await update($, startedAt, () => null)
      await update($, isAnswered, () => e.reason === 'answer')
      await endSteps($, e.reason === 'answer')
    }

    return next(e)
  })

  // Drawn whole, without `next`: the app's row brings its orange mark along.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || !(await read($, isOn))) {
      return next(e)
    }
    const { Box, Svg, Text } = $.ui.resolve(e)
    // The clock is the main turn's, so a subagent's line shows none.
    const isTimed = !agents.has(e.requestId) && (await read($, startedAt)) !== null
    const time = isTimed ? timeOf(await read($, seconds)) : undefined

    return (
      <Box flexDirection="row" alignItems="center" gap={1}>
        <Svg source={RING} alt="Claude arbeitet" width={RING_SIZE} height={RING_SIZE} />
        <Text>{wordsOf(e.props)}</Text>
        {time !== undefined && (
          <Text dimColor tabular>
            {time}
          </Text>
        )}
      </Box>
    )
  })
}
