const minuteMs = 60_000
export const workoutWindowMs = 48 * 60 * minuteMs
const zurichDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit",
})

export function fitnessDate(at: number) {
  return zurichDate.format(at)
}

export function shiftFitnessDate(date: string, days: number) {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10)
}

export function zurichDayStart(date: string) {
  const utc = Date.parse(date)
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zurich", hour: "2-digit" }).format(utc))
  return utc - hour * 3_600_000
}

export function workoutThreshold(date: string) {
  const age = Number(date.slice(0, 4)) - 1985 - Number(date.slice(5) < "07-07")
  // (220 - age × 0.7) × 0.6, keeping exact boundary values out of the workout.
  return (2200 - age * 7) * 6 / 100
}

export function workoutMinutes(level: number) {
  return 10 + (level - 1) * 2
}

export type FitnessState = {
  level: number
  bestLevel: number
  quarters: number
  windowEndsAt: number | null
  needsSleepSince: number | null
  streak: number
  lastMinute: number | null
}

export type FitnessSummary = {
  dates: string[]
  asOf: number
  state: FitnessState
}

export const initialFitnessState: FitnessState = {
  level: 1, bestLevel: 1, quarters: 0, windowEndsAt: null,
  needsSleepSince: null, streak: 0, lastMinute: null,
}

export type SleepInterval = { startedAt: Date; endedAt: Date }
export type PulseMinute = { at: number; bpm: number }

// Elapsed time also counts when the watch has no readings or the dashboard is closed.
export function advanceFitness(previous: FitnessState, until: number) {
  const state = { ...previous }
  while (state.windowEndsAt !== null && state.windowEndsAt <= until) {
    if (state.quarters > 0) state.quarters--
    else state.level = Math.max(1, state.level - 1)
    state.streak = 0
    state.windowEndsAt += workoutWindowMs
  }
  if (state.lastMinute !== null && until >= state.lastMinute + 2 * minuteMs) state.streak = 0
  return state
}

// Replay one Zurich day in order. Only completed minute averages count.
export function scoreFitnessDay(
  date: string, samples: ReadonlyMap<number, number>, previous: FitnessState,
  sleep: SleepInterval[], until: number,
) {
  const threshold = workoutThreshold(date)
  let state = { ...previous }
  let sleepIndex = 0
  function advanceTo(time: number) {
    state = advanceFitness(state, time)
    while (sleepIndex < sleep.length && sleep[sleepIndex].endedAt.getTime() <= time) {
      const interval = sleep[sleepIndex++]
      if (state.needsSleepSince !== null && interval.startedAt.getTime() >= state.needsSleepSince
        && interval.endedAt > interval.startedAt) {
        state.needsSleepSince = null
      }
    }
  }

  for (const [at, bpm] of [...samples].sort(([a], [b]) => a - b)) {
    const end = at + minuteMs
    if (!Number.isSafeInteger(at / minuteMs) || end > until || !Number.isFinite(bpm) || bpm <= 0 || bpm > 400
      || (state.lastMinute !== null && at <= state.lastMinute)) continue

    advanceTo(at)
    state.windowEndsAt ??= at + workoutWindowMs
    state.lastMinute = at
    const asleep = sleepIndex < sleep.length && sleep[sleepIndex].startedAt.getTime() < end
    if (state.needsSleepSince !== null || asleep || bpm <= threshold) {
      state.streak = 0
      continue
    }
    state.streak++
    if (state.streak === workoutMinutes(state.level)) {
      state.quarters++
      if (state.quarters === 4) {
        state.level++
        state.bestLevel = Math.max(state.bestLevel, state.level)
        state.quarters = 0
      }
      state.needsSleepSince = end
      state.windowEndsAt = end + workoutWindowMs
      state.streak = 0
    }
  }
  // A goal completed exactly at the deadline wins over expiry.
  advanceTo(until)
  return state
}
