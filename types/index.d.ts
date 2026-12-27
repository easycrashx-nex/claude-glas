export type SceneName = 'linien' | 'wasser' | 'chrom' | 'neon' | 'nebel'

export type Step = { content: string; status: 'pending' | 'in_progress' | 'completed' }

/** A file Claude edited in this chat, and the lines that came and went. */
export type Edited = { path: string; added: number; removed: number }

/** A command or a helper Claude set to work in this chat. */
export type Task = {
  /** The call's `tool_use_id`. */
  id: string
  name: string
  /** In ms since the epoch. */
  startedAt: number
  /** How long it ran; null while it runs. */
  ms: number | null
  /** `background` runs on while Claude does something else. */
  state: 'running' | 'background' | 'done' | 'failed'
}

/** What this chat came to since it began, its helpers' work with it. */
export type Spent = {
  /** An estimate at the API's list prices, as is every sum here. */
  usd: number
  tokens: number
  /** Dollars for the chat read again, for what was new in it, for the answers. */
  read: number
  write: number
  answer: number
  /** How many messages cost something. */
  count: number
  /** The dearest message. */
  top: number
  /** Dollars per message, the newest last; the oldest of a long chat are left out. */
  messages: number[]
  /** False where a model's price is not known, so that the sum is too low. */
  isWhole: boolean
}

/** What all chats on this computer came to since `from`, in ms since the epoch. */
export type Overall = { from: number; usd: number; tokens: number; chats: number; isWhole: boolean }

export type Limit = { kind: string; percent: number; resetsAt: number | null }

declare module 'claude-code' {
  interface PluginState {
    glas: {
      isOn: boolean
      sceneName: SceneName
      /** When the main turn began, in ms since the epoch; null between turns. */
      startedAt: number | null
      /** Whether the last main turn ended in an answer; false while one runs. */
      isAnswered: boolean
      /** Whole seconds the main turn has run. */
      seconds: number
      /** Whether the person has the side window open. */
      isPaneOpen: boolean
      /** Claude's list for the task at hand. */
      steps: Step[]
      /** The last one begun comes first. */
      tasks: Task[]
      /** The last one edited comes first. */
      files: Edited[]
      /** How full the context window is, 0 to 100; null before the first answer. */
      percent: number | null
      /** Null until counted. */
      spent: Spent | null
      overall: Overall | null
      /** The plan's limits, as the last answer told them; empty without a plan. */
      limits: Limit[]
    }
  }
}
