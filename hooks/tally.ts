// Counts what this chat and all chats on this computer used, off the files the
// app keeps of them. Only read, piece by piece, and only while the window is open.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Overall, Spent } from '../types'
import { enter, firstAnswerIn, newBook, overallOf, spentOf } from './spend'
import type { Book } from './spend'

const PIECE = 4 * 1024 * 1024
const FIVE_HOURS = 5 * 3_600_000

const spent = atom({ plugin: 'glas', key: 'spent' } as const, null as Spent | null)
const overall = atom({ plugin: 'glas', key: 'overall' } as const, null as Overall | null)

type Found = { path: string; chat: string; size: number; mtimeMs: number }

const nameOf = (path: string) => (path.split(/[\\/]/).pop() ?? path).replace(/\.jsonl$/, '')
const folderOf = (path: string) => path.replace(/[\\/][^\\/]*$/, '')

/** The chat files in a folder and, for a chat's helpers, in those below it. */
async function filesIn($: EngineInterface, folder: string, chat?: string): Promise<Found[]> {
  // A chat with no helpers has no such folder.
  const entries = await $.fs.list(folder).catch(() => [])
  const found = await Promise.all(
    entries.map(async ({ name, kind, size, mtimeMs }): Promise<Found[]> => {
      const path = `${folder}/${name}`

      if (kind === 'file') {
        return name.endsWith('.jsonl') ? [{ path, chat: chat ?? nameOf(name), size, mtimeMs }] : []
      }

      return kind !== 'dir' ? [] : chat === undefined ? filesIn($, `${path}/subagents`, name) : filesIn($, path, chat)
    }),
  )

  return found.flat()
}

/** Where to begin in a long file to miss no answer since `from`: pictures make some of them gigabytes. */
async function startIn($: EngineInterface, { path, size }: Found, from: number): Promise<number> {
  let start = 0
  let end = Math.floor(size / PIECE)

  while (start < end) {
    const middle = Math.ceil((start + end) / 2)
    const at = firstAnswerIn(await $.fs.read(path, { offset: middle * PIECE, length: PIECE }))

    if (at !== undefined && at < from) {
      start = middle
    } else {
      end = middle - 1
    }
  }

  return start * PIECE
}

async function readOn($: EngineInterface, book: Book, file: Found, from: number) {
  let place = book.places.get(file.path)

  if (place === undefined || file.size < place.offset) {
    place = { offset: from === 0 ? 0 : await startIn($, file, from), rest: '' }
    book.places.set(file.path, place)
  }
  while (place.offset < file.size) {
    const length = Math.min(PIECE, file.size - place.offset)
    const lines: string[] = (place.rest + (await $.fs.read(file.path, { offset: place.offset, length }))).split('\n')
    place.offset += length
    place.rest = lines.pop() ?? ''
    enter(book, file.chat, lines)
  }
}

let own: { path: string; book: Book } | undefined
let every: { from: number; book: Book } | undefined

async function countOwn($: EngineInterface, path: string) {
  if (own?.path !== path) {
    own = { path, book: newBook() }
  }
  const { book } = own
  const chat = nameOf(path)
  const { size, mtimeMs } = await $.fs.stat(path)

  for (const file of [{ path, chat, size, mtimeMs }, ...(await filesIn($, `${folderOf(path)}/${chat}/subagents`, chat))]) {
    await readOn($, book, file, 0)
  }
  const now = spentOf(book)

  // A write redraws the window, so an unchanged sum is not written again.
  if (JSON.stringify(now) !== JSON.stringify(await read($, spent))) {
    await update($, spent, () => now)
  }
}

async function countEvery($: EngineInterface, path: string) {
  const now = await $.clock.now()
  const { rateLimits } = await $.session.usage()
  const ends = Date.parse(rateLimits.find(({ kind }) => kind === 'five_hour')?.resetsAt ?? '')
  // The app's own five hours where it names them; past their end, since then.
  const from = Number.isNaN(ends) ? now - FIVE_HOURS : ends <= now ? ends : ends - FIVE_HOURS

  if (every === undefined || from < every.from - 60_000) {
    every = { from, book: newBook() }
  }
  const { book } = every
  const projects = await $.fs.list(folderOf(folderOf(path)))
  const found = await Promise.all(
    projects.filter(({ kind }) => kind === 'dir').map(({ name }) => filesIn($, `${folderOf(folderOf(path))}/${name}`)),
  )

  for (const file of found.flat().filter(({ mtimeMs }) => mtimeMs >= from)) {
    await readOn($, book, file, every.from)
  }
  const sum = overallOf(book, from)

  if (JSON.stringify(sum) !== JSON.stringify(await read($, overall))) {
    await update($, overall, () => sum)
  }
}

let job: Promise<void> | undefined
let isDue = false
let isEveryDue = false

async function run($: EngineInterface) {
  try {
    while (isDue) {
      const withEvery = isEveryDue
      isDue = false
      isEveryDue = false
      const { transcriptPath } = await $.session.info()

      if (transcriptPath !== '') {
        await countOwn($, transcriptPath)
        if (withEvery) {
          await countEvery($, transcriptPath)
        }
      }
    }
  } catch (error) {
    $.ui.log(`glas: not counted, ${String(error)}`, { to: 'debug' })
  } finally {
    job = undefined
  }
}

/** Counts on from where it stopped. One count runs at a time, a call meanwhile adds one more. */
export function tally($: EngineInterface, withEvery: boolean): Promise<void> {
  isDue = true
  isEveryDue ||= withEvery
  job ??= run($)

  return job
}
