import { describe, expect, it } from 'vitest'
import { HERO_BEAT, HERO_CHROME } from '@/chrome/state'
import { LIBRARY } from '@/looks/looks-render'
import { attentionAbout, HERO_NOW } from '@/test/live'
import type { AttentionItem } from '../contract'
import { HOME_ZONE, lookName, roomName } from './fixtures'
import { SCENARIOS, buildScenario, hhmm, isScenario, orderAttention, type ScenarioName, type ScenarioState } from './scenarios'

const light = (name: (typeof SCENARIOS)[number], id: string) =>
  buildScenario(name, HERO_NOW).lights.find((candidate) => candidate.id === id)

describe('every scenario', () => {
  it.each(SCENARIOS)('%s runs known looks on known lights, each light in one zone at most', (name) => {
    const state = buildScenario(name, HERO_NOW)
    const ids = new Set(state.lights.map((candidate) => candidate.id))
    const owned = state.running.flatMap((zone) => zone.lights)
    expect(new Set(owned).size).toBe(owned.length)
    for (const id of owned) expect(ids.has(id)).toBe(true)
    for (const zone of state.running) {
      expect(zone.lookName).toBe(lookName(zone.lookId))
      expect(state.zones.map((candidate) => candidate.id)).toContain(zone.zoneId)
    }
    expect(state.attention).toEqual(orderAttention(state.attention))
    // "Start again" offers known looks on known zones, newest stop first (engine M2's order).
    for (const entry of state.recent) {
      expect(entry.lookName).toBe(lookName(entry.lookId))
      expect(entry.zoneName).toBe(state.zones.find((candidate) => candidate.id === entry.zoneId)?.name)
      expect(Date.parse(entry.startedAt)).toBeLessThanOrEqual(Date.parse(entry.stoppedAt))
    }
    const stops = state.recent.map((entry) => Date.parse(entry.stoppedAt))
    expect(stops).toEqual([...stops].sort((a, b) => b - a))
  })

  it('is built afresh each time', () => {
    const first = buildScenario('hero', HERO_NOW)
    first.running.pop()
    first.lights[0].name = 'changed'
    const second = buildScenario('hero', HERO_NOW)
    expect(second.running).toHaveLength(3)
    expect(second.lights[0].name).not.toBe('changed')
  })

  it('knows its names', () => {
    expect(isScenario('hero')).toBe(true)
    expect(isScenario('preview-only')).toBe(true)
    expect(isScenario('nope')).toBe(false)
  })
})

describe('orderAttention', () => {
  it('puts high severity first, then the newest', () => {
    const item = (id: string, severity: AttentionItem['severity'], since: string): AttentionItem => ({
      ...attentionAbout('zone', id),
      id,
      severity,
      since,
    })
    const items = [
      item('a', 'normal', '2026-09-23T17:02:00Z'),
      item('b', 'high', '2026-09-23T17:00:00Z'),
      item('c', 'normal', '2026-09-23T19:12:00Z'),
      item('d', 'high', '2026-09-23T19:00:00Z'),
    ]
    expect(orderAttention(items).map((each) => each.id)).toEqual(['d', 'b', 'c', 'a'])
  })
})

describe('the hero', () => {
  const hero = buildScenario('hero', HERO_NOW)

  it('runs the three zones of the 19:14 render', () => {
    expect(hero.running.map((zone) => [zone.zoneId, zone.lookId, zone.brightness])).toEqual([
      [HOME_ZONE, 'homesunset', 0.85],
      ['living', 'fireflies', 0.7],
      ['office', 'comets', 1],
    ])
    expect(hero.running.map((zone) => hhmm(zone.since))).toEqual(['18:04', '19:05', '19:10'])
    expect(hero.running[0].covers).toEqual([roomName('kitchen'), roomName('bedroom'), roomName('corridor')])
  })

  it('has Rope offline since 17:02 and Candle 2 switched off, and one item needing attention', () => {
    const rope = hero.lights.find((candidate) => candidate.id === 'rope')
    expect(rope?.status).toBe('offline')
    expect(hhmm(rope?.statusSince ?? '')).toBe('17:02')
    expect(light('hero', 'candle2')).toMatchObject({ status: 'switched-off', power: false })
    expect(hero.lights.filter((candidate) => candidate.status === 'streaming')).toHaveLength(17)
    expect(hero.attention).toHaveLength(HERO_CHROME.attention.total)
    expect(hero.attention[0]).toMatchObject({
      id: 'light-offline:rope',
      kind: 'light-offline',
      severity: 'normal',
      subject: { type: 'light', id: 'rope' },
    })
    expect(hero.attention[0].detail).toContain('since 17:02')
  })

  it("agrees with the chrome's fixture on the tempo and the sunset", () => {
    expect(hero.beat).toMatchObject({
      source: HERO_CHROME.tempo.source,
      bpm: HERO_CHROME.tempo.bpm,
      bar: HERO_BEAT.bar,
      beatInBar: HERO_BEAT.beat,
      stale: false,
    })
    expect(hhmm(hero.inputs.sun.sunset!)).toBe(HERO_CHROME.sunset)
    expect(hero.previewOnly).toBe(false)
    expect(hero.dropAfterMs).toBeNull()
  })
})

describe('the other scenarios', () => {
  it('doorbell plays the ripple over everything, with 2.4 s left', () => {
    const { overlays } = buildScenario('doorbell', HERO_NOW)
    expect(overlays).toHaveLength(1)
    expect(overlays[0]).toMatchObject({ lookId: 'doorbell', name: lookName('doorbell'), progress: 0.4 })
    expect(Date.parse(overlays[0].endsAt) - HERO_NOW.getTime()).toBe(2400)
  })

  it('transition dissolves the living room from one look into another', () => {
    const living = buildScenario('transition', HERO_NOW).running.find((zone) => zone.zoneId === 'living')
    expect(living).toMatchObject({
      lookId: 'embers',
      state: 'transition',
      transition: { from: lookName('fireflies'), kind: 'dissolve', progress: 0.62, durationS: 3 },
    })
  })

  it('problems lists five items, the crash first', () => {
    const state = buildScenario('problems', HERO_NOW)
    expect(state.attention.map((item) => item.kind)).toEqual([
      'zone-crashed',
      'input-stale',
      'zone-slow',
      'input-disconnected',
      'light-offline',
    ])
    expect(state.running.find((zone) => zone.zoneId === 'kitchen')).toMatchObject({ state: 'crashed', lookId: 'lava' })
    expect(state.running.find((zone) => zone.zoneId === 'living')).toMatchObject({
      state: 'slow',
      fps: { actual: 38, target: 60 },
    })
    const waiting = state.looks.filter((look) => look.needs?.includes('home-assistant')).map((look) => look.name)
    const disconnected = state.attention.find((item) => item.kind === 'input-disconnected')
    for (const name of waiting) expect(disconnected?.detail).toContain(name)
    expect(state.beat).toMatchObject({ source: 'internal', bpm: 118 })
  })

  it("firmware runs each light's own effect, and a streamed copy where there is none", () => {
    const state = buildScenario('firmware', HERO_NOW)
    expect(state.running).toHaveLength(1)
    expect(state.running[0]).toMatchObject({ zoneId: HOME_ZONE, lookId: 'firmware', brightness: 0.9 })
    expect(state.running[0].lights).toHaveLength(state.lights.length)
    for (const each of state.lights) {
      if (each.builtInEffects.length === 0) {
        // A streamed copy names the effect it copies: one another light runs itself.
        expect(each.status).toBe('streamed-copy')
        expect(state.lights.flatMap((other) => other.builtInEffects)).toContain(each.ownEffect)
      }
      else expect(each).toMatchObject({ status: 'own-effect', ownEffect: each.builtInEffects[0] })
    }
    expect(state.lights.filter((each) => each.ownEffect === 'LIFX waveform')).toHaveLength(11)
    expect(state.lights.filter((each) => each.status === 'streamed-copy')).toHaveLength(1)
    expect(state.attention).toEqual([])
  })

  it('inputs-down has the music stale, Home Assistant disconnected and the tempo on Internal', () => {
    const state = buildScenario('inputs-down', HERO_NOW)
    expect(state.inputs.music.state).toBe('stale')
    expect(HERO_NOW.getTime() - Date.parse(state.inputs.music.updatedAt)).toBe(42_000)
    expect(state.inputs.homeAssistant).toMatchObject({ state: 'disconnected', retryS: 10 })
    expect(hhmm(state.inputs.homeAssistant.since)).toBe('19:02')
    expect(state.inputs.tempo).toMatchObject({ source: 'internal', bpm: 118 })
    expect(state.attention.map((item) => item.kind)).toEqual(['input-stale', 'input-disconnected', 'light-offline'])
  })

  it('nothing-running leaves 9 lights on and 10 off, and nothing needs attention', () => {
    const state = buildScenario('nothing-running', HERO_NOW)
    expect(state.running).toEqual([])
    expect(state.lights.filter((each) => each.power === true)).toHaveLength(9)
    expect(state.lights.filter((each) => each.power !== true)).toHaveLength(10)
    // §9.4 "Stage shows each light as it is": a light that's on has its own colour (State-Nothing-Running's warm white).
    expect(state.lights.filter((each) => each.power === true).every((each) => each.colour !== null)).toBe(true)
    expect(light('nothing-running', 'rope')?.status).toBe('offline')
    expect(state.attention).toEqual([])
  })

  it("nothing-running offers last night's three looks to start again, newest stop first", () => {
    const { recent } = buildScenario('nothing-running', HERO_NOW)
    expect(recent.map((entry) => [entry.zoneId, entry.lookId])).toEqual([
      [HOME_ZONE, 'goodnight'],
      ['living', 'fireflies'],
      [HOME_ZONE, 'homesunset'],
    ])
    expect(recent.map((entry) => [hhmm(entry.startedAt), hhmm(entry.stoppedAt)])).toEqual([
      ['23:31', '07:00'],
      ['21:10', '23:31'],
      ['18:02', '23:31'],
    ])
    expect(buildScenario('hero', HERO_NOW).recent).toEqual([])
  })

  it('no-lights has no shapes and no anchors', () => {
    const state = buildScenario('no-lights', HERO_NOW)
    expect(state.lights.every((each) => each.shape === null)).toBe(true)
    expect(state.home.anchors).toEqual([])
  })

  it('reconnecting drops the link a second after it connects', () => {
    expect(buildScenario('reconnecting', HERO_NOW).dropAfterMs).toBe(1000)
  })

  it('dj-playing has two decks, Player 2 the master, and the beat from Pro DJ Link', () => {
    const state = buildScenario('dj-playing', HERO_NOW)
    expect(state.decks.map((deck) => [deck.player, deck.state, deck.master])).toEqual([
      ['Player 1', 'cued', false],
      ['Player 2', 'playing', true],
    ])
    expect(state.beat).toMatchObject({ source: 'prodjlink', bar: 17, beatInBar: 3, pitchPercent: 1.2 })
    expect(state.beat.bpm).toBeCloseTo(125.488)
    expect(state.inputs.music).toMatchObject({ state: 'idle', track: null })
  })

  it('preview-only is the hero with preview only on', () => {
    const state = buildScenario('preview-only', HERO_NOW)
    expect(state.previewOnly).toBe(true)
    expect(state.running).toEqual(buildScenario('hero', HERO_NOW).running)
  })

  it('waiting has the living room wait dark for the music, which plays nothing', () => {
    const state = buildScenario('waiting', HERO_NOW)
    expect(state.running.find((zone) => zone.zoneId === 'living')).toMatchObject({
      lookId: 'spectrum',
      state: 'waiting',
      waitingFor: ['music'],
    })
    expect(state.looks.find((look) => look.id === 'spectrum')?.needs).toContain('music')
    expect(state.inputs.music).toMatchObject({ state: 'idle', track: null })
    expect(state.inputs.tempo).toMatchObject({ source: 'internal', bpm: 118 })
  })

  it('first-run has no lights, so nothing runs and nothing needs attention', () => {
    const state = buildScenario('first-run', HERO_NOW)
    expect(state.lights).toEqual([])
    expect(state.zones.every((zone) => zone.lights.length === 0)).toBe(true)
    expect([state.running, state.attention, state.recent]).toEqual([[], [], []])
  })

  it("puts Evening on the hero's Home sunset, as Main.png's card shows", () => {
    expect(buildScenario('hero', HERO_NOW).looks.find((look) => look.id === 'homesunset')?.modifiers?.evening).toBe(true)
  })
})

describe('the library', () => {
  it("is the hero, with Looks.html's stars and saved looks", () => {
    const library = buildScenario('library', HERO_NOW)
    const hero = buildScenario('hero', HERO_NOW)
    expect(library.running).toEqual(hero.running)
    expect(library.looks.filter((l) => l.starred).map((l) => l.id)).toEqual(LIBRARY.starred)
    const saved = library.looks.filter((l) => !l.builtIn)
    expect(saved.map(({ name, description, derivedFrom }) => ({ name, description, from: derivedFrom }))).toEqual(LIBRARY.mine)
    for (const look of saved) expect(look.thumbnail).toBe(library.looks.find((l) => l.id === look.derivedFrom)!.thumbnail)
  })

  it('runs the looks Looks.html marks running, on the zones it names', () => {
    const { running, zones } = buildScenario('library', HERO_NOW)
    for (const [lookId, zoneName] of Object.entries(LIBRARY.running)) {
      expect(running.some((z) => z.lookId === lookId && zones.find((zone) => zone.id === z.zoneId)?.name === zoneName)).toBe(true)
    }
  })

  // F4's composer baselines rest on it (ruling 19).
  it('leaves the hero with no star and no saved look', () => {
    expect(buildScenario('hero', HERO_NOW).looks.every((l) => l.builtIn && !l.starred)).toBe(true)
  })

  it('saves each look as a copy of its parent, with ids of its own, after the built-in looks', () => {
    const { looks } = buildScenario('library', HERO_NOW)
    const saved = looks.filter((l) => !l.builtIn)
    expect(saved.map((l) => l.id)).toEqual(LIBRARY.mine.map((_, i) => `mine-${i + 1}`))
    expect(looks.slice(-saved.length)).toEqual(saved)
    for (const look of saved) {
      const parent = looks.find((l) => l.id === look.derivedFrom)!
      expect(look).toEqual({ ...parent, id: look.id, name: look.name, description: look.description, builtIn: false, derivedFrom: parent.id, starred: false })
      // A deep copy: nothing a saved look holds is its parent's own object or array.
      for (const key of ['modifiers', 'needs', 'uses', 'layers', 'transition'] as const) expect(look[key], key).not.toBe(parent[key])
    }
  })
})

// §13.1 F3's done-when: "All Live states from 9 reproduce from mock scenarios". Each row is a §9 state
// and the scenario that shows it; Task 21 screenshots each scenario at both sizes.
const LIVE_STATES: [string, ScenarioName, (state: ScenarioState) => boolean][] = [
  ['§9.2 running', 'hero', (s) => s.running.some((zone) => zone.state === 'running')],
  ['§9.2 transition', 'transition', (s) => s.running.some((zone) => zone.state === 'transition' && zone.transition != null)],
  ['§9.2 slow', 'problems', (s) => s.running.some((zone) => zone.state === 'slow' && zone.fps != null)],
  ['§9.2 crashed', 'problems', (s) => s.running.some((zone) => zone.state === 'crashed' && zone.error != null)],
  ['§9.2 waiting for an input', 'waiting', (s) => s.running.some((zone) => zone.state === 'waiting' && (zone.waitingFor ?? []).length > 0)],
  ['§9.2 overlay', 'doorbell', (s) => s.overlays.length > 0],
  ['§9.1 offline', 'hero', (s) => s.lights.some((light) => light.status === 'offline')],
  ['§9.1 switched off elsewhere', 'hero', (s) => s.lights.some((light) => light.status === 'switched-off')],
  ['§9.1 running its own effect', 'firmware', (s) => s.lights.some((light) => light.status === 'own-effect')],
  ['§9.1 streamed copy', 'firmware', (s) => s.lights.some((light) => light.status === 'streamed-copy')],
  ['§9.3 stale and disconnected', 'inputs-down', (s) => s.inputs.music.state === 'stale' && s.inputs.homeAssistant.state === 'disconnected'],
  ['§9.3 idle', 'dj-playing', (s) => s.inputs.music.state === 'idle'],
  ['§9.4 preview only', 'preview-only', (s) => s.previewOnly],
  ['§9.4 reconnecting', 'reconnecting', (s) => s.dropAfterMs !== null],
  ['§9.4 nothing running', 'nothing-running', (s) => s.running.length === 0 && s.recent.length > 0],
  ['§9.4 no lights placed', 'no-lights', (s) => s.lights.length > 0 && s.lights.every((light) => light.shape == null)],
  ['§9.4 first run', 'first-run', (s) => s.lights.length === 0],
  ['§9.5 needs attention', 'problems', (s) => s.attention.length > 1],
]

describe('the Live states of §9', () => {
  it.each(LIVE_STATES)('%s reproduces from the %s scenario', (_, name, shows) => {
    expect(shows(buildScenario(name, HERO_NOW))).toBe(true)
  })
})
