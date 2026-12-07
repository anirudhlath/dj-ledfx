// The §12.5 scenarios, each a whole server state: the hero at 19:14 and the states around it, from
// the reference renders' sample content. Times count from `now`, so a clock fixed at 19:14 shows the
// renders' times (decision 8). Names come from the fixtures; ids pick things out of them.
import { formatBpm, formatTime } from '@/lib/format'
import { LIBRARY } from '@/looks/looks-render'
import type {
  AttentionItem, Deck, Home, Id, Inputs, Light, Look, Overlay, ProDjLinkInput, RecentLook, RunningZone, Signal, SunInput,
  SunPathPoint, TempoSource, Zone,
} from '../contract'
import {
  HOME_ZONE, homeFixture, lightFixtures, lightPlan, lookFixtures, lookName, partId, roomName, runningZone, zoneFixtures,
} from './fixtures'

export const SCENARIOS = [
  'hero',
  'doorbell',
  'transition',
  'problems',
  'firmware',
  'inputs-down',
  'nothing-running',
  'no-lights',
  'reconnecting',
  'dj-playing',
  'preview-only',
  'waiting',
  'first-run',
  'library',
] as const
export type ScenarioName = (typeof SCENARIOS)[number]

export function isScenario(name: string): name is ScenarioName {
  return (SCENARIOS as readonly string[]).includes(name)
}

/** Where a scenario's beat starts. It moves unless stale or at 0 BPM. */
export interface ScenarioBeat {
  source: TempoSource
  /** Pitch-adjusted. */
  bpm: number
  bar: number
  /** 1–4. */
  beatInBar: number
  pitchPercent: number
  stale: boolean
  /** Where a tempo control re-anchored the beat: its position in beats, `elapsedS` after the scenario began. */
  from?: { elapsedS: number; position: number }
}

/**
 * Every input, the ones engine M6 and M7 bring included, but Pro DJ Link's decks: those are
 * `ScenarioState.decks`, which the mock puts in where it serves the inputs (`inputsOf`), as the server does.
 */
export type ScenarioInputs = Omit<Required<Inputs>, 'prodjlink' | 'sun'> & {
  prodjlink: Omit<ProDjLinkInput, 'decks'>
  sun: SunInput
}

export interface ScenarioState {
  name: ScenarioName
  home: Home
  lights: Light[]
  looks: Look[]
  zones: Zone[]
  running: RunningZone[]
  overlays: Overlay[]
  attention: AttentionItem[]
  beat: ScenarioBeat
  decks: Deck[]
  inputs: ScenarioInputs
  signals: Signal[]
  previewOnly: boolean
  /** The mock drops every session this long after the first one connects, and refuses new ones. */
  dropAfterMs: number | null
  /** "Start again" (§9.4): the looks that stopped, newest stop first, as engine M2 keeps them (decision 8). */
  recent: RecentLook[]
}

const SEVERITY: Record<AttentionItem['severity'], number> = { high: 0, normal: 1 }

/** §9.5: "Ordered by severity then time", the newest first, as M1's feed sorts (decision 7). */
export function orderAttention(items: AttentionItem[]): AttentionItem[] {
  return [...items].sort(
    (a, b) => SEVERITY[a.severity] - SEVERITY[b.severity] || Date.parse(b.since) - Date.parse(a.since),
  )
}

const SECOND = 1000
const MINUTE = 60 * SECOND
/** The doorbell's entity, as the Inputs render names it. */
const DOORBELL = 'binary_sensor.front_door_ding'

/** The ISO time `ms` from now, as the API sends times. */
const after = (now: Date, ms: number) => new Date(now.getTime() + ms).toISOString()
/** An ISO time as the copy writes it: "19:14". */
export const hhmm = (iso: string) => formatTime(new Date(iso))
const joinNames = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** The one of `items` that `matches`; a scenario that asks for another is a mistake in this file. */
function the<T>(items: T[], matches: (item: T) => boolean, what: string): T {
  const item = items.find(matches)
  if (item === undefined) throw new Error(`No ${what} in the fixtures`)
  return item
}

const lightOf = (state: ScenarioState, id: Id): Light => the(state.lights, (light) => light.id === id, `light ${id}`)
const zoneOf = (state: ScenarioState, id: Id): Zone => the(state.zones, (zone) => zone.id === id, `zone ${id}`)
const runningOf = (state: ScenarioState, zoneId: Id): RunningZone =>
  the(state.running, (zone) => zone.zoneId === zoneId, `running zone ${zoneId}`)

function setLight(state: ScenarioState, id: Id, patch: Partial<Light>): void {
  Object.assign(lightOf(state, id), patch)
}

/** A look that stopped on a zone, as "Start again" lists it. */
function stoppedLook(state: ScenarioState, zoneId: Id, lookId: Id, startedAt: string, stoppedAt: string): RecentLook {
  return { zoneId, zoneName: zoneOf(state, zoneId).name, lookId, lookName: lookName(lookId), startedAt, stoppedAt }
}

/** Starts a look on a zone (on some of its lights, with `lights`). Its lights stream from `since`. */
function run(
  state: ScenarioState,
  zoneId: Id,
  lookId: Id,
  since: string,
  brightness: number,
  { lights = zoneOf(state, zoneId).lights, ...extra }: Partial<RunningZone> = {},
): RunningZone {
  const zone = {
    ...runningZone(state.home, state.lights, { zoneId, lookId, lookName: lookName(lookId), since, brightness, lights }),
    ...extra,
  }
  state.running.push(zone)
  return zone
}

// ── Attention, in M1's words where M1 raises the kind (decision 8) ─────────────────────────

function lightOffline(state: ScenarioState, id: Id): AttentionItem {
  const light = lightOf(state, id)
  return {
    id: `light-offline:${id}`,
    severity: 'normal',
    kind: 'light-offline',
    subject: { type: 'light', id },
    title: `${light.name} offline`,
    detail: `${light.name} offline since ${hhmm(light.statusSince)}. It rejoins by itself when it's back.`,
    since: light.statusSince,
    actions: ['details'],
  }
}

function zoneCrashed(state: ScenarioState, zone: RunningZone): AttentionItem {
  const name = zoneOf(state, zone.zoneId).name
  const lights = name.toLowerCase().endsWith('lights') ? `${name} are` : `The ${name} lights are`
  const error = zone.error
  if (!error) throw new Error(`Zone ${zone.zoneId} has no error`)
  return {
    id: `zone-crashed:${zone.zoneId}`,
    severity: 'high',
    kind: 'zone-crashed',
    subject: { type: 'zone', id: zone.zoneId },
    title: `${zone.lookName} crashed`,
    detail: `${lights} holding the last frame. ${error.layer}: ${error.message}`,
    since: error.at,
    actions: ['restart', 'details'],
  }
}

function zoneSlow(state: ScenarioState, zone: RunningZone, since: string): AttentionItem {
  return {
    id: `zone-slow:${zone.zoneId}`,
    severity: 'normal',
    kind: 'zone-slow',
    subject: { type: 'zone', id: zone.zoneId },
    title: `${zoneOf(state, zone.zoneId).name} is running slow`,
    detail: `${zone.lookName} can't keep up with ${zone.fps?.target ?? 60} fps, so it runs at a lower frame rate.`,
    since,
    actions: ['details'],
  }
}

// M1 can't raise these two yet: they use the State-Problems render's words.
function homeAssistantDisconnected(state: ScenarioState): AttentionItem {
  const ha = state.inputs.homeAssistant
  const waiting = state.looks.filter((look) => look.needs?.includes('home-assistant')).map((look) => look.name)
  return {
    id: 'input-disconnected:home-assistant',
    severity: 'normal',
    kind: 'input-disconnected',
    subject: { type: 'input', id: 'home-assistant' },
    title: 'Home Assistant is disconnected',
    detail: `Since ${hhmm(ha.since)}, retrying every ${ha.retryS ?? 10} s. ${joinNames(waiting)} can't trigger.`,
    since: ha.since,
    actions: ['retry', 'open'],
  }
}

function musicWentQuiet(state: ScenarioState, now: Date): AttentionItem {
  const music = state.inputs.music
  const quietS = Math.round((now.getTime() - Date.parse(music.updatedAt)) / SECOND)
  return {
    id: 'input-stale:music',
    severity: 'normal',
    kind: 'input-stale',
    subject: { type: 'input', id: 'music' },
    title: 'Music Assistant went quiet',
    detail: `No update for ${quietS} s. The tempo fell back to Internal ${formatBpm(state.beat.bpm)}.`,
    since: music.updatedAt,
    actions: ['open'],
  }
}

// ── The hero, and the scenarios built on it ────────────────────────────────────────────────

const SPECTRUM = Array.from({ length: 32 }, (_, band) => Math.round(83 * Math.exp(-band / 10)) / 100)

function heroInputs(now: Date): ScenarioInputs {
  return {
    tempo: {
      source: 'music',
      lock: 'auto',
      bpm: 121.8,
      stale: false,
      held: false,
      // The Inputs render's source chain: "118.0 · tapped 19:10".
      internal: { bpm: 118, how: 'tapped', at: after(now, -4 * MINUTE) },
    },
    prodjlink: {
      state: 'idle',
      interface: '0.0.0.0:50001', // where engine M3 listens, as deployed: host:port (its ruling 13)
      lastSet: { from: after(now, -4114 * MINUTE), to: after(now, -3959 * MINUTE) },
    },
    music: {
      state: 'connected',
      track: { title: 'Rain', artist: 'Kerri Chandler' },
      group: [roomName('living'), roomName('kitchen')],
      loudness: 0.58,
      lufs: -14,
      spectrum: [...SPECTRUM],
      onsets: { kick: 0.91, snare: 0.12, hihat: 0.44 },
      updatedAt: after(now, -40),
    },
    homeAssistant: {
      state: 'connected',
      url: 'homeassistant.local:8123',
      since: after(now, -1440 * MINUTE),
      retryS: null,
      entities: [
        { id: DOORBELL, state: 'off', since: after(now, -152 * MINUTE) },
        { id: 'input_boolean.bedtime', state: 'off', since: after(now, -1180 * MINUTE) },
        { id: 'media_player.living_room', state: 'playing', since: after(now, -12 * MINUTE) },
        { id: 'sun.sun', state: 'above_horizon', since: after(now, -724 * MINUTE) },
      ],
    },
    sun: withPath(now, { elevation: 2.1, azimuth: 268, sunrise: after(now, -724 * MINUTE), sunset: after(now, 12 * MINUTE) }),
  }
}

/**
 * A sun with its last two hours, every 10 minutes, oldest first, ending where the sun is now (F2
 * decision 7). Rough September evening rates of climb and turn: no design value, only enough for the
 * stage's arc.
 */
function withPath(now: Date, sun: Omit<SunInput, 'path'>): SunInput {
  const path = Array.from({ length: 12 }, (_, i): SunPathPoint => {
    const hoursAgo = (12 - i) / 6
    return { at: after(now, -hoursAgo * 60 * MINUTE), elevation: sun.elevation + 11.5 * hoursAgo, azimuth: sun.azimuth - 6.5 * hoursAgo }
  })
  return { ...sun, path }
}

/** The Inputs render's signals table. `usedBy` holds look ids. */
function heroSignals(): Signal[] {
  return [
    { name: 'beat.phase', value: 0.62, usedBy: ['comets'] },
    { name: 'bar.phase', value: 0.41, usedBy: ['comets'] },
    { name: 'bpm', value: 121.8, usedBy: ['comets'] },
    { name: 'loudness', value: 0.58, usedBy: [] },
    { name: 'spectrum.bass', value: 0.83, usedBy: [] },
    { name: 'onset.kick', value: 0.91, usedBy: [] },
    { name: 'doorbell', value: 'idle', usedBy: ['doorbell'] },
    { name: 'bedtime', value: 'off', usedBy: ['goodnight'] },
    { name: 'sun.elevation', value: 2.1, unit: '°', usedBy: ['homesunset'] },
    { name: 'sun.azimuth', value: 268, unit: '°', usedBy: ['homesunset'] },
    { name: 'time.evening', value: 0.31, usedBy: [] },
  ]
}

/** Main.png's Home sunset card carries the Evening modifier (F3 decision 11); looks.json's has none. */
function withEvening(looks: Look[]): Look[] {
  const sunset = looks.find((look) => look.id === 'homesunset')
  if (sunset?.modifiers != null) sunset.modifiers.evening = true
  return looks
}

function base(name: ScenarioName, now: Date): ScenarioState {
  const home = structuredClone(homeFixture)
  const lights = lightFixtures(after(now, -70 * MINUTE))
  return {
    name,
    home,
    lights,
    looks: withEvening(structuredClone(lookFixtures)),
    zones: zoneFixtures(home, lights),
    running: [],
    overlays: [],
    attention: [],
    beat: { source: 'music', bpm: 121.8, bar: 42, beatInBar: 2, pitchPercent: 0, stale: false },
    decks: [],
    inputs: heroInputs(now),
    signals: heroSignals(),
    previewOnly: false,
    dropAfterMs: null,
    recent: [],
  }
}

/** Rope offline since 17:02 and Candle 2 switched off elsewhere at 18:43 (§9.1). */
function heroLights(state: ScenarioState, now: Date): void {
  setLight(state, 'rope', { status: 'offline', statusSince: after(now, -132 * MINUTE), power: null, sendFps: 0 })
  setLight(state, 'candle2', {
    status: 'switched-off',
    statusSince: after(now, -31 * MINUTE),
    power: false,
    sendFps: 0,
  })
}

/** Main.png: the whole home since 18:04, the living room since 19:05 and the office desk since 19:10. */
function hero(state: ScenarioState, now: Date): void {
  const living = zoneOf(state, 'living').lights
  const office = zoneOf(state, 'office').lights
  const taken = new Set([...living, ...office])
  const rest = state.lights.map((light) => light.id).filter((id) => !taken.has(id))
  run(state, HOME_ZONE, 'homesunset', after(now, -70 * MINUTE), 0.85, { lights: rest })
  run(state, 'living', 'fireflies', after(now, -9 * MINUTE), 0.7)
  run(state, 'office', 'comets', after(now, -4 * MINUTE), 1)
  heroLights(state, now)
  state.attention = orderAttention([lightOffline(state, 'rope')])
}

/**
 * Looks.png: the hero, with the render's stars on its built-in looks and its saved looks after them, each a copy of
 * the look it was saved from (F5 decision 19). The hero itself has none, as F4's composer baselines need.
 */
function library(state: ScenarioState, now: Date): void {
  hero(state, now)
  for (const look of state.looks) look.starred = LIBRARY.starred.includes(look.id)
  const saved = LIBRARY.mine.map(({ name, from, description }, index): Look => {
    const parent = the(state.looks, (look) => look.id === from, `look ${from}`)
    return { ...structuredClone(parent), id: `mine-${index + 1}`, name, description, builtIn: false, derivedFrom: parent.id, starred: false }
  })
  state.looks.push(...saved)
}

/** State-Inputs-Down: the music went quiet 42 s ago, so the tempo fell back to Internal. */
/** With no music and no DJ, the tempo falls back to Internal, at the hero's tapped 118 BPM. */
function onInternal(state: ScenarioState): void {
  state.beat = { ...state.beat, source: 'internal', bpm: 118 }
  state.inputs.tempo = { ...state.inputs.tempo, source: 'internal', bpm: 118, stale: false }
}

/** "Music Assistant: nothing playing." (Phone-Tempo): connected, and no track. */
function musicIdle(state: ScenarioState): void {
  state.inputs.music = {
    ...state.inputs.music,
    state: 'idle',
    track: null,
    loudness: 0,
    spectrum: SPECTRUM.map(() => 0),
    onsets: { kick: 0, snare: 0, hihat: 0 },
  }
}

function inputsDown(state: ScenarioState, now: Date): void {
  onInternal(state)
  state.inputs.music = { ...state.inputs.music, state: 'stale', updatedAt: after(now, -42 * SECOND) }
  state.inputs.homeAssistant = {
    ...state.inputs.homeAssistant,
    state: 'disconnected',
    since: after(now, -12 * MINUTE),
    retryS: 10,
  }
}

const BUILD: Record<ScenarioName, (state: ScenarioState, now: Date) => void> = {
  hero,
  library,
  doorbell(state, now) {
    hero(state, now)
    state.overlays = [
      { lookId: 'doorbell', name: lookName('doorbell'), trigger: DOORBELL, endsAt: after(now, 2.4 * SECOND), progress: 0.4 },
    ]
  },
  transition(state, now) {
    hero(state, now)
    Object.assign(runningOf(state, 'living'), {
      lookId: 'embers',
      lookName: lookName('embers'),
      state: 'transition',
      transition: { from: lookName('fireflies'), kind: 'dissolve', progress: 0.62, durationS: 3 },
    } satisfies Partial<RunningZone>)
  },
  problems(state, now) {
    inputsDown(state, now)
    const office = zoneOf(state, 'office').lights
    const kitchen = run(state, 'kitchen', 'lava', after(now, -20 * MINUTE), 1, {
      state: 'crashed',
      fps: null,
      error: { layer: 'Plasma', message: 'raised an error', at: after(now, -2 * MINUTE) },
    })
    const living = run(state, 'living', 'embers', after(now, -24 * MINUTE), 0.7, {
      state: 'slow',
      fps: { actual: 38, target: 60 },
    })
    const bedroom = zoneOf(state, 'bedroom').lights.filter((id) => !office.includes(id))
    run(state, 'bedroom', 'sunset', after(now, -60 * MINUTE), 0.85, { lights: bedroom })
    run(state, 'office', 'comets', after(now, -4 * MINUTE), 1)
    heroLights(state, now)
    state.attention = orderAttention([
      zoneCrashed(state, kitchen),
      zoneSlow(state, living, after(now, -2 * MINUTE)),
      homeAssistantDisconnected(state),
      musicWentQuiet(state, now),
      lightOffline(state, 'rope'),
    ])
  },
  firmware(state, now) {
    run(state, HOME_ZONE, 'firmware', after(now, -10 * MINUTE), 0.9)
    const firmware = state.looks.find((look) => look.id === 'firmware')!
    for (const light of state.lights) {
      // State-Firmware: "Streamed copy of Flame". The engine names the effect a copy streams in ownEffect.
      const { mode, effect } = lightPlan(firmware, light)
      setLight(state, light.id, { status: mode, ownEffect: effect })
    }
  },
  'inputs-down'(state, now) {
    hero(state, now)
    inputsDown(state, now)
    state.attention = orderAttention([
      homeAssistantDisconnected(state),
      musicWentQuiet(state, now),
      lightOffline(state, 'rope'),
    ])
  },
  'nothing-running'(state, now) {
    // "Your lights are as they were: 9 on, 10 off." M1 raises no item for a light in no running zone. The stage
    // shows each light as it is (§9.4): the nine State-Nothing-Running draws lit, each in its colour at the
    // brightness its glow has there.
    const asTheyWere: Record<Id, string> = {
      lcl: '#FFCF94',
      tube: '#FFCF94',
      ikea2: '#B99E7A',
      rlamp: '#A28462',
      kfloor: '#E8C191',
      bedl: '#745B3F',
      deskl: '#E8E5DE',
      deskr: '#E8E5DE',
      pc: '#597AB9',
    }
    for (const [id, colour] of Object.entries(asTheyWere)) setLight(state, id, { power: true, colour })
    setLight(state, 'rope', { status: 'offline', statusSince: after(now, -132 * MINUTE), power: null })
    // "Start again": the render's three looks from last night. Goodnight replaced Home sunset on the
    // whole home at 23:31 and took the living room's lights from Fireflies. The render gives Goodnight
    // no end, so the mock stops it at 07:00. Newest stop first, as engine M2 serves the list, which is
    // the reverse of the render's order.
    const lastNight = after(now, -1183 * MINUTE)
    state.recent = [
      stoppedLook(state, HOME_ZONE, 'goodnight', lastNight, after(now, -734 * MINUTE)),
      stoppedLook(state, 'living', 'fireflies', after(now, -1324 * MINUTE), lastNight),
      stoppedLook(state, HOME_ZONE, 'homesunset', after(now, -1512 * MINUTE), lastNight),
    ]
  },
  'no-lights'(state, now) {
    hero(state, now)
    state.home.anchors = []
    for (const light of state.lights) light.shape = null
  },
  reconnecting(state, now) {
    hero(state, now)
    state.dropAfterMs = 1000
  },
  'dj-playing'(state, now) {
    hero(state, now)
    const pitch = 1.2
    state.beat = { source: 'prodjlink', bpm: 124 * (1 + pitch / 100), bar: 17, beatInBar: 3, pitchPercent: pitch, stale: false }
    state.decks = [
      { number: 1, player: 'Player 1', state: 'cued', bpm: 126, pitch_percent: 0, master: false },
      { number: 2, player: 'Player 2', state: 'playing', bpm: 124, pitch_percent: pitch, master: true },
    ] // engine M3 hears a deck once it plays, and can't tell an empty one (its ruling 6)
    state.inputs.tempo = { ...state.inputs.tempo, source: 'prodjlink', bpm: state.beat.bpm, stale: false }
    state.inputs.prodjlink = { ...state.inputs.prodjlink, state: 'connected' }
    musicIdle(state)
  },
  'preview-only'(state, now) {
    hero(state, now)
    state.previewOnly = true
  },
  waiting(state, now) {
    hero(state, now)
    musicIdle(state)
    onInternal(state)
    // §6.3: "Nothing playing on Music Assistant. The look waits dark and starts with the music."
    Object.assign(runningOf(state, 'living'), {
      lookId: 'spectrum',
      lookName: lookName('spectrum'),
      since: after(now, -2 * MINUTE),
      state: 'waiting',
      waitingFor: ['music'],
    } satisfies Partial<RunningZone>)
  },
  'first-run'(state) {
    // §9.4: "First run, no lights found". The home map is there; no light is.
    state.lights = []
    state.zones = zoneFixtures(state.home, [])
  },
}

/**
 * The state as engine M1 serves it (decision 9): M1 has no light with parts, so each of the PC's
 * parts is a light of its own, in the zones and what runs too.
 */
export function asEngineM1(state: ScenarioState): ScenarioState {
  const partsOf = new Map<Id, Id[]>()
  state.lights = state.lights.flatMap((light) => {
    if (light.parts == null) return [light]
    partsOf.set(light.id, light.parts.map((_, index) => partId(light.id, index)))
    return light.parts.map((part, index): Light => ({ ...light, id: partId(light.id, index), name: part.name, leds: part.leds, parts: null }))
  })
  const split = (ids: Id[]) => ids.flatMap((id) => partsOf.get(id) ?? [id])
  for (const zone of state.zones) zone.lights = split(zone.lights)
  for (const zone of state.running) zone.lights = split(zone.lights)
  return state
}

/** A new state for the scenario, with its times counted from `now`. */
export function buildScenario(name: ScenarioName, now: Date = new Date()): ScenarioState {
  const state = base(name, now)
  BUILD[name](state, now)
  return state
}
