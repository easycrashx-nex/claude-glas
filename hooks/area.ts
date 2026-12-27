// The app's side area. A window that a mod closes leaves the area open with the
// app's own list of panes; the app's tools can fold it away.
import type { EngineInterface } from 'claude-code'

const SERVER = 'ccd_view'
const TRIES = 10
const PAUSE = 100

type Layout = {
  views: unknown[]
  open_panes: string[]
  panes_hidden?: boolean
  popped_out_panes?: string[]
  minimized_panes?: string[]
  tabs?: { place?: string }[]
}

/** What the app told, which may have a sentence above it. */
export function layoutIn(text: string): Layout | undefined {
  const line = text.split('\n').find(part => part.startsWith('{'))

  try {
    const layout = JSON.parse(line ?? '') as Partial<Layout>

    return Array.isArray(layout.views) && Array.isArray(layout.open_panes) ? (layout as Layout) : undefined
  } catch {
    return undefined
  }
}

/** Whether nothing of the person's stands beside the chat. No list of tabs means unknown, so no. */
export function isBare({ open_panes, popped_out_panes = [], minimized_panes = [], tabs }: Layout): boolean {
  const isElsewhere = (pane: string) => popped_out_panes.includes(pane) || minimized_panes.includes(pane)

  return tabs !== undefined && tabs.every(({ place }) => place !== undefined) && open_panes.every(isElsewhere)
}

/** Folds the area away once the closed window has left it, unless other panes are open there. */
export async function foldArea($: EngineInterface, isStillWanted: () => Promise<boolean>) {
  try {
    for (let i = 0; i < TRIES; i += 1) {
      const { content } = await $.mcp.call(SERVER, 'get_layout')
      const layout = layoutIn(content.map(block => (block.type === 'text' ? block.text : '')).join('\n'))

      if (layout === undefined || layout.views.length === 0 || layout.panes_hidden === true) {
        return
      }
      if (isBare(layout)) {
        if (await isStillWanted()) {
          await $.mcp.call(SERVER, 'close_pane', { pane: 'all' })
        }

        return
      }
      await $.clock.sleep(PAUSE)
    }
  } catch (error) {
    // Without the app's tools the area stays, and the person can close it.
    $.ui.log(`glas: side area not folded, ${String(error)}`, { to: 'debug' })
  }
}
