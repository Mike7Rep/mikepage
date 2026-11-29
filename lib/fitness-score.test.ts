import assert from "node:assert/strict"
import { test } from "node:test"
import { estimatedMaxBpm, fitnessChartData, fitnessDayTrend, fitnessDetailMs, fitnessDate, initialFitnessState, pulseZone, scoreFitnessDay, type FitnessState } from "./fitness-score"

const birthday = "1985-07-07"
const date = new Date("2026-11-23T00:00:00Z")
const later = new Date("2026-11-29T22:59:00Z")
const period = (start: number, n: number, bpm: number) => Array.from({ length: n }, (_, i) => [start + i, bpm])
const score = (minutes: number[][], previous = initialFitnessState, start = date.getTime(), cutoff = 0, until = later.getTime()) =>
  scoreFitnessDay(fitnessDate(start), new Map(minutes.map(([i, bpm]) => [start + i * 60000, bpm])),
    previous, cutoff, until, birthday)
const run = (minutes: number[][]) => score(minutes).minutes
const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.000001)

test("classifies fractional minute averages with strict age-based limits", () => {
  assert.equal(estimatedMaxBpm("2026-07-06", birthday), 180)
  assert.equal(estimatedMaxBpm("2026-07-07", birthday), 179)
  assert.deepEqual([62.64, 62.65, 107.4, 107.41].map(b => pulseZone(b, 179)), ["recovery", "neutral", "neutral", "gain"])
})

test("two workouts with recovery in between add to the same training reserve", () => {
  const rows = run([...period(0, 30, 150), ...period(30, 60, 55), ...period(90, 30, 150), ...period(120, 1200, 55)])
  const earned = 60 * 150 * 0.99 / 100
  close(rows.reduce((sum, r) => sum + r.gain, 0), earned * 2 / 3)
  close(rows.reduce((sum, r) => sum + r.recovered, 0), earned / 3)
  close(rows[29].workoutMinutes, earned / 2 * 0.75 * 60)
  close(rows[29].recoveryMinutes, earned / 2 * 0.25 * 60)
  assert.equal(rows[30].phase, "recovery")
  assert.ok(rows[119].recoveryMinutes > rows[89].recoveryMinutes)
})

test("missing minutes drain clocks only; workout and loss transition without a level multiplier", () => {
  const rows = run([...period(0, 60, 150), ...period(60, 1, 80)])
  assert.equal(rows.at(-1)?.phase, "neutral")
  close(rows[59].points, rows[60].points)
  const nextDay = new Date(date.getTime() + 86_400_000 * 3)
  const next = score(period(0, 60, 80), score(period(0, 60, 150)).state, nextDay.getTime())
  close(next.state.points, rows[59].points - 0.2)
  assert.equal(next.minutes.at(-1)!.phase, "lose")
  const after = run([...period(0, 1, 150), ...period(1, 90, 80)])
  assert.ok(after.some(r => r.phase === "workout"))
  close(after.at(-1)!.loss, 0.2 / 60)
})

test("12h chart keeps peaks and gaps, while older minutes remain in the 48h detail and level", () => {
  const start = date.getTime()
  const raw = [[0, 150], [1, 80], [2, 83], [3, 79], [4, 80], [5, 140], [16, 58]]
  const day = score(raw)
  const end = start + 60000 + 12 * 3600000
  const chart = fitnessChartData({
    end, latestPoints: day.state.points, dates: [], maxBpmByDay: [], trend: [],
    minutes: day.minutes.map(m => ({ ...m, date: "2026-11-23", maxBpm: 179, zone: pulseZone(m.bpm, 179), sleeping: false })),
  })
  assert.deepEqual(chart.samples.map(r => r.bpm), [80, 83, 79, 80, 140, null, 58])
  assert.equal(chart.start, start + 60000)
  assert.equal(chart.end - chart.start, 12 * 3600000)
  close(chart.latestPoints!, day.state.points)
  assert.equal(fitnessDetailMs, 48 * 3600000)
  assert.deepEqual(score(raw, initialFitnessState, start, end - fitnessDetailMs), day)
  assert.deepEqual(score(raw, initialFitnessState, start, chart.start).state, day.state)
})

test("daily checkpoints preserve an uninterrupted training block across midnight and a level-up", () => {
  const start = Date.parse("2026-11-23T22:58:00Z")
  const previous: FitnessState = { ...initialFitnessState, points: 99 }
  const first = score(period(0, 2, 150), previous, start, start + 120000)
  assert.deepEqual(first.minutes, [])
  const second = score(period(0, 2, 150), first.state, start + 120000)
  assert.deepEqual(second.state, score(period(0, 4, 150), previous, start).state)
  const missing = score([], second.state)
  assert.equal(missing.trainingLoad, null)
  assert.deepEqual(missing.state, second.state)
})

test("daily trend includes measured rest days, excludes gaps, and uses 42 Zurich dates", () => {
  const loads = [
    { date: "2026-10-18", trainingLoad: 600 }, { date: "2026-10-19", trainingLoad: 15 },
    { date: "2026-11-25", trainingLoad: null }, { date: "2026-11-28", trainingLoad: 0 },
    { date: "2026-11-29", trainingLoad: 45 }, { date: "2026-11-30", trainingLoad: 900 },
  ]
  assert.equal(fitnessDayTrend("2026-11-29", loads), 20)
  assert.equal(fitnessDayTrend("2026-10-01", loads), null)
  assert.equal(fitnessDate(Date.parse("2026-10-25T00:30Z")), fitnessDate(Date.parse("2026-10-25T01:30Z")))
})
