export type SceneName = 'linien' | 'wasser' | 'chrom' | 'neon' | 'nebel'

export type Step = { content: string; status: 'pending' | 'in_progress' | 'completed' }

/** A file Claude edited in this chat, and the lines that came and went. */
export type Edited = { path: string; added: number; removed: number }

declare module 'claude-code' {
  interface PluginState {
    glas: {
      isOn: boolean
      sceneName: SceneName
      /** When the main turn began, in ms since the epoch; null between turns. */
      startedAt: number | null
      /** Whole seconds the main turn has run. */
      seconds: number
      /** Whether the person has the side window open. */
      isPaneOpen: boolean
      /** Claude's list for the task at hand. */
      steps: Step[]
      /** The last one edited comes first. */
      files: Edited[]
      /** How full the context window is, 0 to 100; null before the first answer. */
      percent: number | null
    }
  }
}
