import { expect, mock, test } from 'claude-code/testing'

import { isBare, layoutIn } from '../hooks/area'
import { metersIn } from '../hooks/band'
import { endedIn, filesAfter, nameOf, stepsAfter, taskNameOf, tasksAfter, tasksStopped, tasksWith } from '../hooks/board'
import { lookOf } from '../hooks/look'
import { costRidge, heightOf, ridge } from '../hooks/ridge'
import { answerOf, dollars, enter, freeAt, newBook, overallOf, spentOf, tokensOf } from '../hooks/spend'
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

test('a build that takes no sound keeps the rest of the look', async ($, on) => {
  const sets: string[] = []
  on('command.register', () => ({ value: { command: 'glas' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.log', () => ({ value: undefined }))
  on('theme.set', (_, e) => {
    if (e.sound !== undefined) {
      throw new Error('unknown attribute sound')
    }
    sets.push(Object.keys(e).sort().join())

    return { value: { isDrawn: true, requestId: 'backdrop' } }
  })

  await $.session.start(START)
  expect(sets).toEqual(['backdrop,colors,style'])
  expect(Object.keys(lookOf('linien').sound?.cues ?? {})).toEqual(['done', 'ask'])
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
  expect(styles).toEqual([true, true, false])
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

  expect(await work()).toEqual({ work: 0, done: 0 })
  await $.turn.start({ text: '', turnId: 'b', agentId: 'helper' })
  expect(await work()).toEqual({ work: 0, done: 0 })
  await $.turn.start({ text: 'los', turnId: 'a' })
  expect(await work()).toEqual({ work: 1, done: 0 })
  await $.turn.complete({ ...done, turnId: 'a' })
  expect(await work()).toEqual({ work: 0, done: 1 })
  // No light for a turn the person stopped.
  await $.turn.start({ text: 'halt', turnId: 'c' })
  await $.turn.complete({ ...done, isAborted: true, reason: 'aborted', turnId: 'c' })
  expect(await work()).toEqual({ work: 0, done: 0 })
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

const PANE = {
  plugin: 'glas',
  component: 'Pane',
  requestId: 'glas',
  props: { title: 'Glas', isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
  surface: 'desktop',
} as const
const USAGE = { startedAt: 0, context: { window: 200_000, tokens: 76_000, percent: 38 }, rateLimits: [] }

test('the list follows each way the plan tool changes it', () => {
  const plan = stepsAfter([], {
    items: [
      { content: 'a', status: 'in_progress' },
      { content: 'b', status: 'pending' },
      { content: 'c', status: 'pending' },
    ],
  })
  const states = (list: typeof plan) => list.map(step => step.status[0]).join('')

  expect(states(plan)).toBe('ipp')
  expect(states(stepsAfter(plan, { advance: true }))).toBe('cip')
  expect(states(stepsAfter(plan, { done: [1], start: 3 }))).toBe('cpi')
  expect(states(stepsAfter(plan, { start: 2 }))).toBe('pip')
  expect(states(stepsAfter(stepsAfter(plan, { done: [2] }), { advance: true }))).toBe('cci')
})

test('edits of one file add up, and a new file counts its lines', () => {
  const once = filesAfter([], 'C:\\a\\look.ts', [{ lines: [' x', '-y', '+z', '+z'] }])
  const both = filesAfter(once, 'C:\\a\\new.ts', [], 'one\ntwo\n')
  const again = filesAfter(both, 'C:\\a\\look.ts', [{ lines: ['+q'] }])

  expect(again).toEqual([
    { path: 'C:\\a\\look.ts', added: 3, removed: 1 },
    { path: 'C:\\a\\new.ts', added: 2, removed: 0 },
  ])
  expect(nameOf('C:\\a\\look.ts')).toBe('look.ts')
})

const BAND = {
  plugin: 'glas',
  component: 'AbovePrompt',
  requestId: 'glas',
  props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 12, bodyColumns: 80, scroll: { offset: 0, bodyRows: 12 }, view: {} },
  surface: 'desktop',
} as const

test('the strip above the prompt shows the room left, and its button opens and closes the window', async ($, on) => {
  const calls: string[] = []
  mock.clock(on, { now: 5_000 })
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Box } = $.ui.resolve(e)

    return <Box />
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.usage', () => ({ value: { ...USAGE, rateLimits: [{ kind: 'five_hour', percentUsed: 61.6 }] } }))
  on('ui.open', () => {
    calls.push('open')

    return { value: { isPlaced: true } }
  })
  on('ui.close', () => {
    calls.push('close')

    return { value: undefined }
  })
  const ui = await $.ui.mount(BAND)
  const has = async (text: string) => (await ui.find({ type: 'Text', text })) !== undefined

  expect(await has('Chat')).toBe(false)
  await $.turn.complete({ answer: '', durationMs: 0, isAborted: false, reason: 'answer', turnId: 'a' })
  expect(await has('38 %')).toBe(true)
  expect(await has('5 Stunden')).toBe(true)
  expect(await has('62 %')).toBe(true)

  await ui.press({ key: 'seite' })
  expect(calls).toEqual(['open'])
  expect((await ui.find({ type: 'Button', key: 'seite' }))?.props.label).toBe('Überblick schließen')
  await ui.press({ key: 'seite' })
  expect(calls).toEqual(['open', 'close'])
  expect((await ui.find({ type: 'Button', key: 'seite' }))?.props.label).toBe('Überblick öffnen')

  // A survey has the place to itself.
  await ui.redraw({ ...BAND.props, hasSurvey: true })
  expect(await ui.find({ type: 'Button', key: 'seite' })).toBeUndefined()
  await ui.unmount()
})

test('closing folds the side area away, but never over a pane of the person', async ($, on) => {
  const clock = mock.clock(on, { now: 5_000 })
  const calls: string[] = []
  // One answer per look; the last one stands.
  let looks: object[] = []
  on('session.usage', () => ({ value: USAGE }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.close', () => ({ value: undefined }))
  on('mcp.call', (_, e) => {
    calls.push(e.tool === 'close_pane' ? `zu ${String(e.args.pane)}` : e.tool)
    const layout = looks.length > 1 ? looks.shift() : looks[0]

    return { value: { content: [{ type: 'text', text: `Hinweis\n${JSON.stringify(layout)}` }], isError: false } }
  })
  const closed = async (...answers: object[]) => {
    looks = answers
    await $.command.run({ ...GLAS, args: 'seite' })
    calls.length = 0
    let isDone = false
    const run = $.command.run({ ...GLAS, args: 'seite' }).then(() => {
      isDone = true
    })

    for (let i = 0; i < 40 && !isDone; i += 1) {
      await clock.advance(100)
    }
    await run

    return calls.filter(call => call !== 'get_layout')
  }
  const bare = { views: [{}], open_panes: [], tabs: [] }
  const ours = { ...bare, open_panes: ['plugin'], tabs: [{ pane: 'other', shown: true }] }

  expect(await closed(ours, bare)).toEqual(['zu all'])
  expect(await closed({ ...bare, tabs: [{ pane: 'file', shown: true }] })).toEqual([])
  expect(await closed({ ...bare, open_panes: ['file'] })).toEqual([])
  expect(await closed({ ...bare, panes_hidden: true })).toEqual([])
  expect(await closed({ views: [], open_panes: [] })).toEqual([])
})

test('what the app tells of its panes is read with care', () => {
  expect(layoutIn('nichts')).toBeUndefined()
  expect(layoutIn('{"views":[]}')).toBeUndefined()
  expect(isBare({ views: [{}], open_panes: [] })).toBe(false)
  expect(isBare({ views: [{}], open_panes: ['diff'], popped_out_panes: ['diff'], tabs: [{ place: 'window' }] })).toBe(true)
})

test('the strip leaves out what does not fit beside its button', () => {
  const meters = ['Chat', '5 Stunden', 'Woche'].map(words => ({ words, used: 1 }))
  const shown = (columns: number) => metersIn(meters, columns).map(({ words }) => words)

  expect(shown(84)).toEqual(['Chat', '5 Stunden', 'Woche'])
  expect(shown(70)).toEqual(['Chat', '5 Stunden'])
  expect(shown(40)).toEqual(['Chat'])
  expect(shown(20)).toEqual([])
})

test('between turns a scrolled row draws the same window again', async ($, on) => {
  const clock = mock.clock(on, { now: 65_000 })
  on('tool.call', () => ({ result: { backgroundTaskId: 'b' } }))
  on('session.usage', () => ({ value: USAGE }))
  await $.tool.call({ tool: 'Bash', command: 'x', description: 'Bauen' })
  const ui = await $.ui.mount(PANE)
  const drawn = async () => JSON.stringify(await ui.find({ type: 'Svg' }))
  const before = await drawn()

  await clock.advance(900)
  await ui.redraw({ ...PANE.props, scroll: { offset: 4, bodyRows: 20 } })
  expect(await drawn()).toBe(before)
  await ui.unmount()
})

test('/glas seite opens the window, closes it, and a reload keeps it as it was', async ($, on) => {
  const calls: string[] = []
  on('command.register', () => ({ value: { command: 'glas' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  on('session.usage', () => ({ value: USAGE }))
  on('ui.open', () => {
    calls.push('open')

    return { value: { isPlaced: true } }
  })
  on('ui.close', () => {
    calls.push('close')

    return { value: undefined }
  })

  await $.session.start(START)
  expect(calls).toEqual([])
  expect((await $.command.run({ ...GLAS, args: 'seite' })).text).toMatch(/offen/)
  // A reload brings an open window back.
  await $.session.start(START)
  expect((await $.command.run({ ...GLAS, args: 'seite' })).text).toMatch(/zu/)
  await $.session.start(START)
  expect(calls).toEqual(['open', 'open', 'close'])
})

test('the window shows the step, the files and the room left', async ($, on) => {
  mock.clock(on, { now: 5_000 })
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.usage', () => ({ value: USAGE }))
  on('tool.call', (_, e) =>
    e.tool === 'Edit'
      ? { result: { filePath: 'C:\\a\\look.ts', structuredPatch: [{ lines: ['+a', '+b', '-c'] }] } }
      : e.tool === 'Write'
        ? { deny: 'nein' }
        : { result: {} },
  )
  const ui = await $.ui.mount(PANE)
  const has = async (text: string) => (await ui.find({ type: 'Text', text })) !== undefined

  expect(await has('Wartet auf dich')).toBe(true)
  expect(await has('Noch keine Aufgaben. Jede wird hier ein Gipfel: je länger sie dauert, desto höher.')).toBe(true)
  expect(await has('Schritte')).toBe(false)

  await $.turn.start({ text: 'los', turnId: 'a' })
  expect(await has('Arbeitet')).toBe(true)
  const items = [
    { content: 'Lesen', status: 'in_progress' },
    { content: 'Testen', status: 'pending' },
  ]
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', items })
  expect(await has('0 von 2')).toBe(true)
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', advance: true })
  expect(await has('1 von 2')).toBe(true)
  await $.tool.call({ tool: 'Edit', file_path: 'C:\\a\\look.ts', old_string: 'c', new_string: 'a' })
  await $.tool.call({ tool: 'Write', file_path: 'C:\\a\\nie.ts', content: 'x' })
  expect(await has('look.ts')).toBe(true)
  expect(await has('+2 −1')).toBe(true)
  expect(await has('nie.ts')).toBe(false)
  expect(await has('38 %')).toBe(true)

  await $.turn.complete({ answer: '', durationMs: 0, isAborted: false, reason: 'answer', turnId: 'a' })
  expect(await has('2 von 2')).toBe(true)
  expect(await has('Wartet auf dich')).toBe(true)
  // The next task starts without the finished list, and keeps the files.
  await $.turn.start({ text: 'weiter', turnId: 'b' })
  expect(await has('Schritte')).toBe(false)
  expect(await has('look.ts')).toBe(true)
  await ui.unmount()
})

test('tasks are named, timed, and end where a notification says so', () => {
  expect(taskNameOf({ tool: 'Bash', description: 'Tests laufen lassen', command: 'x' })).toBe('Tests laufen lassen')
  expect(taskNameOf({ tool: 'PowerShell', command: 'dir\nls' })).toBe('dir')
  expect(taskNameOf({ tool: 'Read' })).toBe(undefined)

  const task = (id: string) => ({ id, name: id, startedAt: 1_000, ms: null, state: 'running' }) as const
  const list = tasksWith(tasksWith([], task('a')), task('b'))
  expect(tasksAfter(list, 'a', 'done', 5_000)[1]).toEqual({ ...task('a'), ms: 4_000, state: 'done' })
  // One in the background outlives the turn, one of the turn's own does not.
  const later = tasksStopped(tasksAfter(list, 'a', 'background', 5_000), 9_000)
  expect(later.map(({ ms, state }) => [ms, state])).toEqual([
    [8_000, 'failed'],
    [null, 'background'],
  ])
  const note = '<task-notification><tool-use-id>a</tool-use-id><status>completed</status></task-notification>'
  expect(endedIn(note)).toEqual({ id: 'a', state: 'done' })
  expect(endedIn('hallo')).toBe(undefined)
})

test('the ridge stands higher the longer a task ran, and lights the running one', () => {
  expect(heightOf(0)).toBe(0)
  expect(heightOf(60_000)).toBeGreaterThan(heightOf(4_000))
  expect(heightOf(3_600_000)).toBe(1)
  const task = { id: 'a', name: '', startedAt: 0, ms: null, state: 'running' } as const
  expect(ridge([], 0)).not.toMatch(/NaN|<circle/)
  expect(ridge([task], 5_000)).toMatch(/<circle/)
  expect(ridge(Array.from({ length: 100 }, () => ({ ...task, ms: 9, state: 'done' as const })), 0).length).toBeLessThan(60_000)
})

test('the window lists a task while it runs, in the background, and once it ended', async ($, on) => {
  const clock = mock.clock(on, { now: 10_000 })
  let release = () => {}
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('session.usage', () => ({ value: USAGE }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('tool.call', async (_, e) => {
    if (e.tool === 'Bash' && e.run_in_background) {
      return { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'x' } }
    }
    await new Promise<void>(resolve => (release = resolve))

    return { result: { stdout: '', stderr: '', interrupted: false } }
  })
  const ui = await $.ui.mount(PANE)
  const has = async (text: string) => (await ui.find({ type: 'Text', text })) !== undefined

  await $.turn.start({ text: 'los', turnId: 'a' })
  const call = $.tool.call({ tool: 'Bash', command: 'x', description: 'Lange Aufgabe', tool_use_id: 'eins' })
  await clock.advance(7_000)
  expect(await has('Lange Aufgabe')).toBe(true)
  expect(await has('7s')).toBe(true)
  release()
  await call
  await $.tool.call({ tool: 'Bash', command: 'x', description: 'Nebenbei', run_in_background: true, tool_use_id: 'zwei' })
  expect(await has('läuft im Hintergrund')).toBe(true)
  await clock.advance(3_000)
  await $.prompt.submit({
    text: '<tool-use-id>zwei</tool-use-id><status>failed</status>',
    wait: false,
    origin: { kind: 'task-notification' },
  })
  expect(await has('läuft im Hintergrund')).toBe(false)
  expect(await has('Fehler, 3s')).toBe(true)
  await ui.unmount()
})

const T0 = Date.UTC(2026, 11, 27, 12)
const stamp = (seconds: number) => new Date(T0 + seconds * 1000).toISOString()
const sentLine = (seconds: number, more: object = {}) =>
  JSON.stringify({ type: 'user', timestamp: stamp(seconds), message: { role: 'user', content: 'hallo' }, ...more })
/** A million tokens of output on Opus 5.6 are 20 dollars. */
const answerLine = (seconds: number, id: string, output: number, model = 'claude-opus-5-6') =>
  JSON.stringify({ type: 'assistant', timestamp: stamp(seconds), message: { id, model, usage: { output_tokens: output } } })

test('an answer is priced by its model, its cache and its speed', () => {
  const usage = {
    input_tokens: 1e6,
    output_tokens: 1e6,
    cache_read_input_tokens: 1e6,
    cache_creation_input_tokens: 2e6,
    cache_creation: { ephemeral_1h_input_tokens: 1e6 },
  }
  const near = (value: number) => Math.round(value * 1e6) / 1e6
  const parts = (model: string, more: object = {}) => {
    const { read, write, answer } = answerOf(model, { ...usage, ...more }, 0, 'a')

    return [read, write, answer].map(near)
  }

  expect(parts('claude-opus-5-6')).toEqual([4.2, 13, 20])
  expect(parts('claude-opus-5-6', { speed: 'fast' })).toEqual([8.4, 26, 40])
  expect(parts('claude-fable-5-2[1m]')).toEqual([8.2, 26, 40])
  expect(parts('claude-haiku-4-5-20251001')).toEqual([1.1, 3.25, 5])
  // Haiku 5.5 costs five times as much over a long prompt.
  expect(parts('claude-haiku-5-5')).toEqual([0.55, 1.625, 2.5])
  expect(answerOf('claude-neu-9', usage, 0, 'a')).toMatchObject({ isPriced: false, tokens: 5e6, read: 0 })
})

test('answers count once, for the message they belong to', () => {
  const book = newBook()
  enter(book, 'a', [
    sentLine(0),
    answerLine(1, 'eins', 10),
    // The same answer's next part tells the whole count.
    answerLine(2, 'eins', 50_000),
    sentLine(3, { isMeta: true }),
    sentLine(4, { message: { content: [{ type: 'tool_result', tool_use_id: 'x' }] } }),
    answerLine(5, 'zwei', 50_000),
    sentLine(10),
    answerLine(11, 'drei', 100_000),
    answerLine(12, 'nichts', 9, '<synthetic>'),
    '{"type":"assistant","usage" cut',
  ])
  // A helper of the first message ends after the second one was read.
  enter(book, 'a', [answerLine(6, 'helfer', 50_000)])
  // A message with no answer is no summit.
  enter(book, 'a', [sentLine(20)])

  const { usd, messages, count, top, tokens } = spentOf(book)
  expect(messages.map(value => value.toFixed(2))).toEqual(['3.00', '2.00'])
  expect([usd.toFixed(2), top.toFixed(2), count, tokens]).toEqual(['5.00', '3.00', 2, 250_000])
  expect(overallOf(book, T0 + 6_000)).toMatchObject({ tokens: 150_000, chats: 1, isWhole: true })
})

test('sums read as German writes them', () => {
  expect([0, 0.594, 35.53, 99.99, 424.4, 12_345].map(dollars)).toEqual(['0,00 $', '0,59 $', '35,53 $', '99,99 $', '424 $', '12.345 $'])
  expect([800, 340_000, 68.1e6, 572e6, 1.24e9].map(tokensOf)).toEqual([
    '0,8 Tsd. Tokens',
    '340 Tsd. Tokens',
    '68,1 Mio. Tokens',
    '572 Mio. Tokens',
    '1,2 Mrd. Tokens',
  ])
  const noon = new Date(2026, 11, 27, 12).getTime()
  expect(freeAt(noon + 9.1 * 3_600_000, noon)).toBe('um 21:06')
  expect(freeAt(noon + 24 * 3_600_000, noon)).toBe('am Montag')
})

test('the cost ridge has a summit per message and keeps its size', () => {
  expect(costRidge([])).not.toMatch(/NaN|Infinity/)
  expect(costRidge([0.5])).not.toMatch(/NaN|Infinity/)
  const heights = (svg: string) => [...svg.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(([, , y]) => Number(y))
  // The dearest one fills the height, however much it cost.
  expect(Math.min(...heights(costRidge([1, 2])))).toBe(Math.min(...heights(costRidge([10, 20]))))
  expect(Math.min(...heights(costRidge([1, 2])))).toBeGreaterThan(0)
  expect(costRidge(Array.from({ length: 60 }, (_, i) => i)).length).toBeLessThan(40_000)
})

test('the window counts this chat and all chats, and goes on where it stopped', async ($, on) => {
  const clock = mock.clock(on, { now: T0 + 60_000 })
  const files: Record<string, string> = {
    '/p/eins/a.jsonl': `${sentLine(0)}\n${answerLine(1, 'x', 50_000)}\n${sentLine(2)}\n${answerLine(3, 'y', 100_000).slice(0, 40)}`,
    '/p/eins/a/subagents/workflows/w/h.jsonl': `${answerLine(2, 'h', 50_000)}\n`,
    // Another chat, of which only the last answer is of these five hours.
    '/p/zwei/b.jsonl': `${answerLine(-20_000, 'alt', 1e6)}\n${answerLine(5, 'neu', 1e6)}\n`,
  }
  const reads: [string, number][] = []
  // The engine makes a path the machine's own.
  const plain = (path: string) => path.replaceAll('\\', '/').replace(/^[A-Z]:/, '')
  on('command.register', () => ({ value: { command: 'glas' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.close', () => ({ value: undefined }))
  on('session.info', () => ({ value: { transcriptPath: '/p/eins/a.jsonl' } }) as never)
  on('session.usage', () => ({
    value: {
      ...USAGE,
      rateLimits: [
        { kind: 'five_hour', percentUsed: 61.6, resetsAt: new Date(T0 + 2 * 3_600_000).toISOString() },
        { kind: 'spend_limit', percentUsed: 5 },
      ],
    },
  }))
  on('fs.stat', (_, e) => ({ value: { kind: 'file', size: files[plain(e.path)]?.length ?? 0, mtimeMs: T0, isLink: false } }))
  on('fs.list', (_, e) => {
    const folder = `${plain(e.path ?? '')}/`
    const inside = Object.keys(files).filter(path => path.startsWith(folder))
    const names = [...new Set(inside.map(path => path.slice(folder.length).split('/')[0] ?? ''))]

    return {
      value: names.map(name => {
        const text = files[folder + name]

        return { name, kind: text === undefined ? 'dir' : 'file', size: text?.length ?? 0, mtimeMs: text === undefined ? 0 : T0, isLink: false } as const
      }),
    }
  })
  on('fs.read', (_, e) => {
    reads.push([plain(e.path), e.offset ?? 0])

    return { value: (files[plain(e.path)] ?? '').slice(e.offset ?? 0, (e.offset ?? 0) + (e.length ?? Infinity)) }
  })

  const ui = await $.ui.mount(PANE)
  const has = async (text: string) => {
    // The count is not waited for: give it a moment.
    for (let i = 0; i < 50; i += 1) {
      if ((await ui.find({ type: 'Text', text })) !== undefined) {
        return true
      }
      await clock.advance(0)
    }

    return false
  }

  expect(await has('Der Verbrauch wird gezählt …')).toBe(true)
  expect(reads).toEqual([])
  await $.command.run({ ...GLAS, args: 'seite' })
  expect(await has('2,00 $')).toBe(true)
  expect(await has('22,00 $')).toBe(true)
  expect(await has('62 %')).toBe(true)
  expect(await has('100 Tsd. Tokens')).toBe(true)

  // The line that was cut comes whole, and only what is new is read.
  const before = files['/p/eins/a.jsonl']?.length ?? 0
  files['/p/eins/a.jsonl'] = `${files['/p/eins/a.jsonl']}${answerLine(3, 'y', 100_000).slice(40)}\n`
  reads.length = 0
  await clock.advance(60_000)
  expect(await has('4,00 $')).toBe(true)
  expect(await has('24,00 $')).toBe(true)
  expect(reads).toEqual([
    ['/p/eins/a.jsonl', before],
    ['/p/eins/a.jsonl', before],
  ])

  // A closed window counts nothing.
  await $.command.run({ ...GLAS, args: 'seite' })
  files['/p/zwei/b.jsonl'] = `${files['/p/zwei/b.jsonl']}${answerLine(9, 'spaet', 1e6)}\n`
  reads.length = 0
  await clock.advance(120_000)
  expect(reads).toEqual([])
  await ui.unmount()
})
