export const groups = {
  Movement: {
    sensitivity: ['Scroll sensitivity', 1, .5, 2, .05],
    duration: ['Automatic turn duration (s)', .48, .25, 1.2, .01],
    smoothing: ['Scroll smoothing', .32, .05, .85, .01],
    momentum: ['Momentum influence', .13, 0, .35, .01],
    idle: ['Inactivity delay (ms)', 180, 80, 420, 10],
  },
  Paper: {
    gravity: ['Gravity strength', 1, .4, 2, .05],
    weight: ['Paper weight', 1, .5, 2, .05],
    flexibility: ['Paper flexibility', 1, .25, 1.8, .05],
    stiffness: ['Paper stiffness', .75, .3, 2, .05],
    damping: ['Damping', 1, .6, 1.5, .05],
    threshold: ['Settling threshold', .5, .3, .7, .01],
    flutter: ['Flutter intensity', .28, 0, .75, .01],
  },
  Cover: {
    coverWeight: ['Cover weight', 1.65, 1.1, 3, .05],
    coverStiffness: ['Cover stiffness', 1.6, .75, 3, .05],
    coverFlexibility: ['Cover flexibility', .5, .15, 1, .05],
    coverSpeed: ['Cover opening speed', .75, .4, 1.4, .05],
    coverSettle: ['Cover settling speed', .72, .4, 1.4, .05],
  },
  Appearance: {
    thickness: ['Page thickness', .65, .2, 1.2, .05],
    stack: ['Stack thickness', 1, .25, 1.8, .05],
    curl: ['Page curl intensity', 1, .3, 1.4, .05],
    gutter: ['Gutter depth', .16, 0, .6, .01],
    shadow: ['Shadow intensity', .85, .15, 1.4, .05],
    softness: ['Shadow softness', 1, .5, 2, .05],
    reflection: ['Paper reflection intensity', .24, 0, .65, .01],
  },
  Sound: { volume: ['Paper sound volume', .05, 0, .25, .01] },
} as const

type Group = typeof groups[keyof typeof groups]
type SettingsKey<T> = T extends unknown ? keyof T : never
export type NumericKey = SettingsKey<Group>
export type Settings = Record<NumericKey, number> & { sound: boolean }
export const defaults = { sound: true } as Settings

for (const group of Object.values(groups)) {
  for (const [key, [, value]] of Object.entries(group)) defaults[key as NumericKey] = value
}

export function normalize(value: unknown): Settings {
  const source = (value ?? {}) as Partial<Settings>
  const result = { ...defaults, sound: typeof source.sound === 'boolean' ? source.sound : defaults.sound }
  for (const group of Object.values(groups)) {
    for (const [key, [, fallback, min, max]] of Object.entries(group)) {
      const current = source[key as NumericKey]
      result[key as NumericKey] = typeof current === 'number' && Number.isFinite(current)
        ? Math.max(min, Math.min(max, current))
        : fallback
    }
  }
  return result
}

export function readStorage<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem('jara.press.' + key) ?? 'null') ?? fallback }
  catch { return fallback }
}

export function saveStorage(key: string, value: unknown) {
  try { localStorage.setItem('jara.press.' + key, JSON.stringify(value)) }
  catch { /* The current session works with storage disabled. */ }
}
