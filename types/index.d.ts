export type SceneName = 'linien' | 'wasser' | 'chrom' | 'neon' | 'nebel'

declare module 'claude-code' {
  interface PluginState {
    glas: {
      isOn: boolean
      sceneName: SceneName
      /** When the main turn began, in ms since the epoch; null between turns. */
      startedAt: number | null
      /** Whole seconds the main turn has run. */
      seconds: number
    }
  }
}
