import { expect, mock, test } from 'claude-code/testing'

import { lookOf } from '../hooks/look'
import { timeOf, wordsOf } from '../hooks/working'

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const
const GLAS = {
  command: 'glas',
  args: '',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 },
} as const
const BACKDROP = {
  plugin: 'glas',
  component: 'Backdrop',
  requestId: 'backdrop',
  props: { scene: 'linien', plugin: 'glas', glass: { blur: 0, opacity: 0.55 } },
} as const

test('the look goes on at start, and /glas turns it off and on', async ($, on) => {
  const calls: string[] = []
  on('command.register', () => ({ value: { command: 'glas' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', (_, e) => {
    calls.push(e.backdrop !== undefined && 'scene' in e.backdrop && e.style !== undefined ? 'set' : 'bare')

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })
  on('theme.clear', () => {
    calls.push('clear')

    return { value: { isDrawn: false, reason: 'cleared' } }
  })

  await $.session.start(START)
  expect(calls).toEqual(['set'])

  const off = await $.command.run(GLAS)
  expect(off.text).toMatch(/aus/)
  expect(calls).toEqual(['set', 'clear'])

  // A reload runs session.start again: it must stay off.
  await $.session.start(START)
  expect(calls).toEqual(['set', 'clear'])

  const again = await $.command.run(GLAS)
  expect(again.text).toBe('Glas ist an: Höhenlinien.')
  expect(calls).toEqual(['set', 'clear', 'set'])
})

test('the side areas take a code theme with a near-black ground', () => {
  expect(lookOf('linien').colors?.codeTheme).toEqual({ dark: 'github-dark-high-contrast' })
})

test('a build that refuses the style still gets colors and scene', async ($, on) => {
  const styles: boolean[] = []
  on('command.register', () => ({ value: { command: 'glas' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.log', () => ({ value: undefined }))
  on('theme.set', (_, e) => {
    styles.push(e.style !== undefined)
    if (e.style !== undefined) {
      throw new Error('unknown attribute style')
    }

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })

  await $.session.start(START)
  expect(styles).toEqual([true, false])
})

test('/glas <name> changes the scene, keeps it, and refuses a wrong name', async ($, on) => {
  const scenes: unknown[] = []
  on('command.register', () => ({ value: { command: 'glas' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', (_, e) => {
    scenes.push(e.backdrop !== undefined && 'scene' in e.backdrop ? e.backdrop.scene : undefined)

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })

  await $.session.start(START)
  expect((await $.command.run({ ...GLAS, args: ' Neon ' })).text).toBe('Glas ist an: Neon-Band.')
  expect((await $.command.run({ ...GLAS, args: 'toString' })).text).toMatch(/gibt es nicht/)
  await $.session.start(START)
  expect(scenes).toEqual(['linien', 'neon', 'neon'])
})

test('every scene draws its shader over the ground', async $ => {
  for (const surface of ['desktop', 'mobile'] as const) {
    for (const scene of ['linien', 'wasser', 'chrom', 'neon', 'nebel']) {
      const ui = await $.ui.mount({ ...BACKDROP, props: { ...BACKDROP.props, scene }, surface })
      expect(await ui.find({ type: 'Shader' })).toBeDefined()
      expect(await ui.find({ type: 'Svg' })).toBeDefined()
      await ui.unmount()
    }
  }
})

test("another mod's backdrop is left alone", async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })
  const ui = await $.ui.mount({
    ...BACKDROP,
    props: { ...BACKDROP.props, plugin: 'other', scene: 'pond' },
    surface: 'desktop',
  })
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  await ui.unmount()
})

const SPINNER = {
  plugin: 'glas',
  component: 'Spinner',
  requestId: 'main',
  props: { word: 'Working', message: null, suffix: '…', mode: 'thinking' },
  surface: 'desktop',
} as const

test('the working line is ours: one blue ring, words, and no app row', async ($, on) => {
  on('command.register', () => ({ value: { command: 'glas' } }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  on('theme.clear', () => ({ value: { isDrawn: false, reason: 'cleared' } }))
  on('ui.render', { component: 'Spinner' }, ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine row</Text>
  })
  const sources = new Set<unknown>()

  for (const mode of ['requesting', 'thinking', 'tool-use', 'responding'] as const) {
    const ui = await $.ui.mount({ ...SPINNER, props: { ...SPINNER.props, mode } })
    sources.add((await ui.find({ type: 'Svg' }))?.props.source)
    expect(await ui.find({ type: 'Text', text: 'engine row' })).toBeUndefined()
    await ui.unmount()
  }
  expect(sources.size).toBe(1)
  expect(sources.has(undefined)).toBe(false)

  const terminal = await $.ui.mount({ ...SPINNER, surface: 'terminal' })
  expect(await terminal.find({ type: 'Text', text: 'engine row' })).toBeDefined()
  await terminal.unmount()

  await $.command.run(GLAS)
  const off = await $.ui.mount(SPINNER)
  expect(await off.find({ type: 'Svg' })).toBeUndefined()
  expect(await off.find({ type: 'Text', text: 'engine row' })).toBeDefined()
  await off.unmount()
})

test('the time runs with the main turn, starts over, and stops with it', async ($, on) => {
  const clock = mock.clock(on, { now: 5_000 })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const done = { answer: '', durationMs: 0, isAborted: false, reason: 'answer' } as const
  const ui = await $.ui.mount(SPINNER)
  const has = async (text: string) => (await ui.find({ type: 'Text', text })) !== undefined

  expect(await has('0s')).toBe(false)
  await $.turn.start({ text: 'los', turnId: 'a' })
  expect(await has('0s')).toBe(true)
  await clock.advance(7_000)
  expect(await has('7s')).toBe(true)

  // A subagent's turn leaves the main one's time alone, and its line has none.
  await $.turn.start({ text: '', turnId: 'b', agentId: 'helper' })
  await $.turn.complete({ ...done, turnId: 'b', agentId: 'helper' })
  await clock.advance(58_000)
  expect(await has('1m 05s')).toBe(true)
  const helper = await $.ui.mount({ ...SPINNER, requestId: 'helper' })
  expect(await helper.find({ type: 'Text', text: '1m 05s' })).toBeUndefined()
  await helper.unmount()

  await $.turn.complete({ ...done, turnId: 'a' })
  expect(await has('1m 05s')).toBe(false)
  await $.turn.start({ text: 'nochmal', turnId: 'c' })
  expect(await has('0s')).toBe(true)
  await ui.unmount()
})

test('the lines are told when a turn runs, and only the main one', async ($, on) => {
  mock.clock(on, { now: 5_000 })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  const done = { answer: '', durationMs: 0, isAborted: false, reason: 'answer' } as const
  const ui = await $.ui.mount({
    plugin: 'glas',
    component: 'Backdrop',
    props: { scene: 'linien', plugin: 'glas', glass: false },
    surface: 'desktop',
  })
  const work = async () => (await ui.find({ type: 'Shader' }))?.props.values

  expect(await work()).toEqual({ work: 0 })
  await $.turn.start({ text: '', turnId: 'b', agentId: 'helper' })
  expect(await work()).toEqual({ work: 0 })
  await $.turn.start({ text: 'los', turnId: 'a' })
  expect(await work()).toEqual({ work: 1 })
  await $.turn.complete({ ...done, turnId: 'a' })
  expect(await work()).toEqual({ work: 0 })
  await ui.unmount()
})

test('words and time read well', () => {
  const props = { word: 'Working', message: null, suffix: '…', mode: 'thinking' } as const
  expect(wordsOf(props)).toBe('Denkt nach…')
  expect(wordsOf({ ...props, mode: 'responding' })).toBe('Schreibt…')
  expect(wordsOf({ ...props, word: 'Creating notes.md', mode: 'tool-use' })).toBe('Creating notes.md…')
  expect(wordsOf({ ...props, message: 'Compacting' })).toBe('Compacting…')
  expect([0, 59, 60, 3599, 3720].map(timeOf)).toEqual(['0s', '59s', '1m 00s', '59m 59s', '1h 02m'])
})
