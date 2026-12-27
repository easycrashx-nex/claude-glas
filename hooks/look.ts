import type { ThemeBackdropGlass, ThemeSetArgs, ThemeStyle } from 'claude-code'

import type { SceneName } from '../types'
import { makeColors } from './make-colors.js'
import { SOUND } from './sound'

// Thin lines need clear glass, broad shapes a softer one. The tint is the
// lines' own ground: the veil over the text column would glow in any other color.
export const SCENES = {
  linien: { title: 'Höhenlinien', glass: { blur: 0, opacity: 0.4, tint: '#08090c' } },
  wasser: { title: 'Wasserlicht', glass: { blur: 3, opacity: 0.6 } },
  chrom: { title: 'Flüssiges Chrom', glass: { blur: 4, opacity: 0.62 } },
  neon: { title: 'Neon-Band', glass: { blur: 2, opacity: 0.5 } },
  nebel: { title: 'Raster-Nebel', glass: { blur: 0, opacity: 0.6 } },
} as const satisfies Record<SceneName, { title: string; glass: ThemeBackdropGlass }>

export const isSceneName = (name: string): name is SceneName => Object.hasOwn(SCENES, name)

const { theme, problems } = makeColors({
  label: 'Glas',
  // The app paints its side areas (changes, files, terminal) in the code theme's
  // ground. This one's is #0a0c10, all but the lines' own black behind the chat.
  codeTheme: { dark: 'github-dark-high-contrast' },
  roles: { accent: '#0071e3', danger: '#e0383e', success: '#2c9a4b', warning: '#c77700', pro: '#8944ab' },
  light: {
    gray: {
      anchors: {
        'surface-0': '#ececf0',
        'surface-1': '#f5f5f7',
        'surface-2': '#fcfcfd',
        'text-primary': '#1d1d1f',
        'text-secondary': '#4a4a52',
        'text-muted': '#5c5c66',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0a0a0c',
        // The app's title bar is solid and takes this one: blue, as the sidebar.
        'surface-1': '#101c33',
        'surface-2': '#1d1f27',
        // Small menus are solid too: a dark blue near the title bar's.
        'surface-3': '#142038',
        'text-primary': '#f5f5f7',
        'text-secondary': '#c6c6cc',
        'text-muted': '#a1a1aa',
      },
    },
  },
})

/** The line that would stop Desktop painting the colors, if there is one. */
export const blocker = problems.find(line => line.startsWith("Desktop won't paint"))

const STYLE: ThemeStyle = {
  Text: { fontFamily: ['sans'] },
  Heading: { fontFamily: ['sans'], fontWeight: 'semibold' },
  UserMessage: {
    color: '#ffffff',
    backgroundColor: '#0071e3',
    radius: 20,
    paddingX: 16,
    paddingY: 10,
    shadow: { y: 2, blur: 10, color: '#0071e340' },
  },
  AssistantMessage: {
    color: 'text-primary',
    backgroundColor: 'surface-2',
    radius: 20,
    borderColor: 'border',
    borderWidth: 1,
    paddingX: 18,
    paddingY: 12,
  },
  ToolUse: {
    color: 'text-secondary',
    backgroundColor: 'surface-1',
    radius: 12,
    paddingX: 12,
    paddingY: 4,
  },
}

/** The whole look. Without a glass tint the panel color follows the mode. */
export const lookOf = (scene: SceneName): ThemeSetArgs => ({
  colors: theme,
  backdrop: { scene, glass: SCENES[scene].glass },
  style: STYLE,
  sound: SOUND,
})
