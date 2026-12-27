// What Claude's answers cost: the prices, and the reading of a chat's own file.
// Every sum in dollars is an estimate at the API's list prices, not a bill.
import type { Overall, Spent } from '../types'

/** Dollars per million tokens: new input, input from the cache, output. */
const PRICES: Record<string, readonly [number, number, number]> = {
  'opus-5-6': [4, 0.2, 20],
  'opus-5-5': [4, 0.2, 20],
  'opus-5': [5, 0.5, 25],
  'opus-4-8': [5, 0.5, 25],
  'opus-4-7': [5, 0.5, 25],
  'opus-4-6': [5, 0.5, 25],
  'opus-4-5': [5, 0.5, 25],
  'sonnet-5-6': [2, 0.1, 10],
  'sonnet-5-5': [2, 0.1, 10],
  'sonnet-5': [2, 0.2, 10],
  'sonnet-4-6': [3, 0.3, 15],
  'fable-5-2': [8, 0.2, 40],
  'fable-5-1': [10, 0.25, 50],
  'fable-5': [10, 1, 50],
  'haiku-5-5': [0.1, 0.01, 0.5],
  'haiku-4-5': [1, 0.1, 5],
}
/** Writing to the cache costs more than new input: for five minutes, for an hour. */
const FIVE_MINUTES = 1.25
const ONE_HOUR = 2
const SEARCH = 0.01
const MESSAGES_KEPT = 60

type Usage = {
  input_tokens?: number
  output_tokens?: number
  cache_read_input_tokens?: number
  cache_creation_input_tokens?: number
  cache_creation?: { ephemeral_1h_input_tokens?: number } | null
  server_tool_use?: { web_search_requests?: number } | null
  speed?: string | null
}

export type Answer = {
  at: number
  /** The chat's own file or folder name: its helpers' answers carry the same. */
  chat: string
  tokens: number
  /** Dollars for the chat read again, for what is new in it, for the words. */
  read: number
  write: number
  answer: number
  isPriced: boolean
}

export function answerOf(model: string, usage: Usage, at: number, chat: string): Answer {
  const input = usage.input_tokens ?? 0
  const output = usage.output_tokens ?? 0
  const read = usage.cache_read_input_tokens ?? 0
  const write = usage.cache_creation_input_tokens ?? 0
  const hour = Math.min(write, usage.cache_creation?.ephemeral_1h_input_tokens ?? 0)
  const name = model.replace(/^claude-/, '').replace(/\[.*$/, '').replace(/-\d{8}$/, '')
  const price = PRICES[name]
  const [perInput, perRead, perOutput] = price ?? [0, 0, 0]
  const isLong = name === 'haiku-5-5' && input + read + write > 100_000
  const share = ((isLong ? 5 : 1) * (usage.speed === 'fast' ? 2 : 1)) / 1e6

  return {
    at,
    chat,
    tokens: input + output + read + write,
    read: (input * perInput + read * perRead) * share,
    write: ((write - hour) * FIVE_MINUTES + hour * ONE_HOUR) * perInput * share,
    answer: output * perOutput * share + (usage.server_tool_use?.web_search_requests ?? 0) * SEARCH,
    isPriced: price !== undefined,
  }
}

/** What was read of some chats so far. */
export type Book = {
  /** By the answer's id: a file has a line for each part of one answer. */
  answers: Map<string, Answer>
  /** When the person sent each message. */
  sent: Set<number>
  /** How far each file is read, and its last line where that has no end yet. */
  places: Map<string, { offset: number; rest: string }>
}

export const newBook = (): Book => ({ answers: new Map(), sent: new Set(), places: new Map() })

const isAnswerLine = (line: string) => line.includes('"type":"assistant"') && line.includes('"usage"')
/** Quotes inside a message are escaped, so these words are the line's own. */
const isSentLine = (line: string) =>
  line.includes('"type":"user"') &&
  !line.includes('"tool_use_id"') &&
  !line.includes('"isMeta":true') &&
  !line.includes('"isCompactSummary":true') &&
  !line.includes('"isSidechain":true')

type Line = { type?: string; timestamp?: string; message?: { id?: string; model?: string; usage?: Usage } }

function parsed(line: string): (Line & { at: number }) | undefined {
  try {
    const value = JSON.parse(line) as Line
    const at = Date.parse(value.timestamp ?? '')

    return Number.isNaN(at) ? undefined : { ...value, at }
  } catch {
    // A line cut in the middle, where the reading began.
    return undefined
  }
}

/** Enters whole lines of a chat's file. */
export function enter(book: Book, chat: string, lines: readonly string[]) {
  for (const line of lines) {
    const isAnswer = isAnswerLine(line)

    if (!isAnswer && !isSentLine(line)) {
      continue
    }
    const value = parsed(line)

    if (value?.type === 'user') {
      book.sent.add(value.at)
    } else if (value?.type === 'assistant' && value.message?.usage && value.message.model !== '<synthetic>') {
      const { id = line, model = '', usage } = value.message
      book.answers.set(id, answerOf(model, usage, value.at, chat))
    }
  }
}

/** When the first whole answer in a piece of a file was given. */
export function firstAnswerIn(text: string): number | undefined {
  for (const line of text.split('\n').slice(1, -1)) {
    if (isAnswerLine(line)) {
      const at = parsed(line)?.at

      if (at !== undefined) {
        return at
      }
    }
  }

  return undefined
}

const usdOf = ({ read, write, answer }: Answer) => read + write + answer

/** The whole chat, and what each message of the person's came to. */
export function spentOf(book: Book): Spent {
  const sent = [...book.sent].sort((a, b) => a - b)
  const answers = [...book.answers.values()].sort((a, b) => a.at - b.at)
  const costs = [0, ...sent.map(() => 0)]
  const spent = { usd: 0, tokens: 0, read: 0, write: 0, answer: 0, isWhole: true }
  let i = 0

  for (const answer of answers) {
    while (i < sent.length && (sent[i] ?? 0) <= answer.at) {
      i += 1
    }
    costs[i] = (costs[i] ?? 0) + usdOf(answer)
    spent.usd += usdOf(answer)
    spent.tokens += answer.tokens
    spent.read += answer.read
    spent.write += answer.write
    spent.answer += answer.answer
    spent.isWhole &&= answer.isPriced
  }
  const messages = costs.filter(usd => usd > 0)

  return { ...spent, count: messages.length, top: Math.max(0, ...messages), messages: messages.slice(-MESSAGES_KEPT) }
}

/** All chats since `from`. */
export function overallOf(book: Book, from: number): Overall {
  const answers = [...book.answers.values()].filter(({ at }) => at >= from)

  return {
    from,
    usd: answers.reduce((sum, answer) => sum + usdOf(answer), 0),
    tokens: answers.reduce((sum, { tokens }) => sum + tokens, 0),
    chats: new Set(answers.map(({ chat }) => chat)).size,
    isWhole: answers.every(({ isPriced }) => isPriced),
  }
}

/** As German writes it: 35,53 $, and whole dollars from a hundred on. */
export function dollars(usd: number): string {
  const [whole = '0', cents] = usd.toFixed(usd >= 100 ? 0 : 2).split('.')

  return `${whole.replace(/\B(?=(\d{3})+$)/g, '.')}${cents === undefined ? '' : `,${cents}`} $`
}

export function tokensOf(tokens: number): string {
  const [share, unit] = tokens >= 999.5e6 ? [1e9, 'Mrd.'] : tokens >= 999_500 ? [1e6, 'Mio.'] : [1e3, 'Tsd.']
  const amount = tokens / share

  return `${amount.toFixed(amount >= 100 ? 0 : 1).replace('.', ',')} ${unit} Tokens`
}

const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']

export function hourOf(at: number): string {
  const date = new Date(at)

  return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`
}

/** When a limit is free again: the hour if that is soon, else the day. */
export const freeAt = (at: number, now: number): string =>
  at - now < 20 * 3_600_000 ? `um ${hourOf(at)}` : `am ${DAYS[new Date(at).getDay()]}`
