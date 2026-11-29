// Both clocks start when training earns a point. These are trial parameters.
export const fitnessSettings = {
  levelFactor: 0.99,
  recoveryHoursPerPoint: 0.25,
  workoutHoursPerPoint: 0.75,
  workoutLossPerHour: 0.1,
  lossPerHour: 0.2,
  immediateShare: 2 / 3,
}

export const phaseLabels = {
  gain: "GAIN", recovery: "Erholung", neutral: "Neutral", workout: "Workoutfenster", lose: "LOSE",
}
export type FitnessPhase = keyof typeof phaseLabels
export type FitnessMinute = {
  at: number
  date: string
  bpm: number
  maxBpm: number
  zone: "gain" | "recovery" | "neutral"
  phase: FitnessPhase
  sleeping: boolean
  points: number
  gain: number
  recovered: number
  loss: number
  recoveryMinutes: number
  workoutMinutes: number
}
export type FitnessWeek = {
  dates: string[]
  latestPoints: number | null
  end: number
  maxBpmByDay: number[]
  minutes: FitnessMinute[]
  trend: { date: string; pointsPerDay: number | null; closingPoints: number | null }[]
}
const minuteMs = 60_000
const dayMs = 86_400_000
const zurichDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit",
})

export function zurichDayStart(date: string) {
  const utc = Date.parse(date)
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Zurich", hour: "2-digit" }).format(utc))
  return utc - hour * 3_600_000
}

export function estimatedMaxBpm(date: string, birthDate: string) {
  // Reuse the personal dashboard's original 220 − age model.
  const age = Number(date.slice(0, 4)) - Number(birthDate.slice(0, 4)) - Number(date.slice(5) < birthDate.slice(5))
  return 220 - age
}

export function pulseZone(bpm: number, max: number): FitnessMinute["zone"] {
  if (bpm > max * 60 / 100) return "gain"
  if (bpm < max * 35 / 100) return "recovery"
  return "neutral"
}

export type FitnessState = {
  points: number; reserve: number; recoveryMinutes: number; workoutMinutes: number
  lastMinute: number | null; blockLevel: number
}

export const fitnessDetailMs = 48 * 60 * minuteMs
export const fitnessChartHours = 12
export const initialFitnessState: FitnessState = {
  points: 0, reserve: 0, recoveryMinutes: 0, workoutMinutes: 0, lastMinute: null, blockLevel: 0,
}
export type FitnessDetail = Omit<FitnessMinute, "date" | "sleeping" | "maxBpm" | "zone">
export type DailyLoad = { date: string; trainingLoad: number | null }

export function fitnessDate(at: number) {
  return zurichDate.format(at)
}

export function shiftFitnessDate(date: string, days: number) {
  return new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10)
}

export function fitnessDayTrend(date: string, loads: DailyLoad[]) {
  const since = shiftFitnessDate(date, -41)
  let total = 0, count = 0
  for (const row of loads) {
    if (row.date >= since && row.date <= date && row.trainingLoad !== null) {
      total += row.trainingLoad
      count++
    }
  }
  return count ? total / count : null
}

export function scoreFitnessDay(
  date: string, samples: ReadonlyMap<number, number>, previous: FitnessState, detailFrom: number, until: number, birthDate: string,
) {
  const minutes: FitnessDetail[] = []
  const s = fitnessSettings
  const maxBpm = estimatedMaxBpm(date, birthDate)
  let { points, reserve, recoveryMinutes, workoutMinutes, lastMinute, blockLevel } = previous
  let trainingLoad: number | null = null
  for (const [at, bpm] of [...samples].sort(([a], [b]) => a - b)) {
    const minute = at / minuteMs
    if (!Number.isSafeInteger(minute) || (lastMinute !== null && minute <= lastMinute) || at + minuteMs - 1 > until ||
        !Number.isFinite(bpm) || bpm <= 0 || bpm > 400) continue
    const gap = lastMinute === null ? 0 : minute - lastMinute - 1
    if (gap > 0) {
      recoveryMinutes = Math.max(0, recoveryMinutes - gap)
      workoutMinutes = Math.max(0, workoutMinutes - gap)
      if (!recoveryMinutes) reserve = 0
      blockLevel = 0
    }
    lastMinute = minute
    const zone = pulseZone(bpm, maxBpm)
    let phase: FitnessPhase
    let training = 0, gain = 0, recovered = 0, loss = 0
    if (zone === "gain") {
      phase = "gain"
      blockLevel ||= 1 + Math.floor(points / 100)
      training = bpm * s.levelFactor ** blockLevel / 100
      gain = training * s.immediateShare
      reserve += training - gain
      recoveryMinutes += training * s.recoveryHoursPerPoint * 60
      workoutMinutes += training * s.workoutHoursPerPoint * 60
    } else {
      blockLevel = 0
      const low = zone === "recovery"
      phase = recoveryMinutes > 0 ? (low ? "recovery" : "neutral") : workoutMinutes > 0 ? "workout" : "lose"
      const speed = low ? 2 : 1
      const protectedPart = Math.min(1, recoveryMinutes / speed)
      const spent = protectedPart * speed
      if (low && recoveryMinutes > 0) recovered = reserve * spent / recoveryMinutes
      reserve -= recovered
      recoveryMinutes = Math.max(0, recoveryMinutes - spent)
      const workoutPart = Math.min(1 - protectedPart, Math.max(0, workoutMinutes - spent))
      workoutMinutes = Math.max(0, workoutMinutes - spent - workoutPart)
      loss = Math.min(points + recovered, (workoutPart * s.workoutLossPerHour
        + (1 - protectedPart - workoutPart) * s.lossPerHour) / 60)
      if (!recoveryMinutes) reserve = 0
    }
    points += gain + recovered - loss
    trainingLoad = (trainingLoad ?? 0) + training
    if (at >= detailFrom) minutes.push({ at, bpm, phase, points, gain, recovered, loss, recoveryMinutes, workoutMinutes })
  }
  return { state: { points, reserve, recoveryMinutes, workoutMinutes, lastMinute, blockLevel }, trainingLoad, minutes }
}

// Keep each phase transition, gap and five-minute pulse extremes for the chart.
// The export and score use every original minute.
export function fitnessChartData(week: FitnessWeek) {
  const samples: { at: number; bpm: number | null; points: number | null; phase: FitnessPhase | null; zone: FitnessMinute["zone"] | null }[] = []
  const start = week.end - fitnessChartHours * 60 * minuteMs
  const rows = week.minutes.filter(row => row.at >= start && row.at < week.end)
  for (let i = 0; i < rows.length;) {
    const first = rows[i]
    if (i > 0 && first.at - rows[i - 1].at > minuteMs) {
      samples.push({ at: rows[i - 1].at + minuteMs, bpm: null, points: null, phase: null, zone: null })
    }
    let last = i, min = i, max = i
    while (last + 1 < rows.length && rows[last + 1].at - first.at < 5 * minuteMs
      && rows[last + 1].at === rows[last].at + minuteMs && rows[last + 1].phase === first.phase && rows[last + 1].zone === first.zone) {
      last++
      if (rows[last].bpm < rows[min].bpm) min = last
      if (rows[last].bpm > rows[max].bpm) max = last
    }
    for (const index of [...new Set([i, min, max, last])].sort((a, b) => a - b)) {
      const { at, bpm, points, phase, zone } = rows[index]
      samples.push({ at, bpm, points, phase, zone })
    }
    i = last + 1
  }
  return { dates: week.dates, maxBpmByDay: week.maxBpmByDay, samples, start, end: week.end, latestPoints: week.latestPoints, trend: week.trend }
}
