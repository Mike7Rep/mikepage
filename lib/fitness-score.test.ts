import assert from "node:assert/strict"
import { test } from "node:test"
import { buildFitnessWeek, estimatedMaxBpm, fitnessChartData, pulseZone } from "./fitness-score"

const birthday = "1985-07-07"
const date = new Date("2026-11-23T00:00:00Z")
const later = new Date("2026-11-29T22:59:00Z")
const period = (start: number, n: number, bpm: number) => Array.from({ length: n }, (_, i) => [start + i, bpm])
const run = (minutes: number[][]) => buildFitnessWeek([{ date, minutes }], [], later, birthday).minutes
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
  const week = buildFitnessWeek([{ date, minutes: period(0, 60, 150) }, { date: nextDay, minutes: period(0, 60, 80) }], [], later, birthday)
  close(week.minutes.at(-1)!.points, rows[59].points - 0.2)
  assert.equal(week.minutes.at(-1)!.phase, "lose")
  assert.equal(week.trend[1].pointsPerDay, null)
  const after = run([...period(0, 1, 150), ...period(1, 90, 80)])
  assert.ok(after.some(r => r.phase === "workout"))
  close(after.at(-1)!.loss, 0.2 / 60)
})

test("Zurich day boundaries, completed minutes, omissions and sleep intervals align", () => {
  const now = new Date("2026-10-25T02:01:30Z")
  const d = new Date("2026-10-25T00:00:00Z")
  const rows = buildFitnessWeek([{ date: d, minutes: [[0, 80], [0, 80], [60, 80], [61, 0], [120, 80], [121, 80]] }],
    [{ startedAt: d, endedAt: new Date(d.getTime() + 60_000) }], now, birthday)
  assert.equal(rows.dates.at(-1), "2026-10-25")
  assert.deepEqual(rows.minutes.map(r => r.sleeping), [true, false, false])
  assert.equal(rows.minutes.length, 3)
  assert.deepEqual(run([]), [])
})

test("chart preserves sparse observations, gaps, zone changes and pulse peaks", () => {
  const week = buildFitnessWeek([{ date, minutes: [[0, 80], [1, 83], [2, 79], [3, 80], [4, 140], [15, 58]] }], [], later, birthday)
  const chart = fitnessChartData(week, later)
  assert.deepEqual(chart.samples.map(r => r.bpm), [80, 83, 79, 80, 140, null, 58])
  assert.equal(chart.samples.at(-1)?.phase, "recovery")
  assert.equal(chart.start, Date.parse("2026-11-22T23:00:00Z"))
})

test("prior training survives the chart boundary, and missing days have no trend observations", () => {
  const earlier = new Date(date.getTime() - 8 * 86_400_000)
  const week = buildFitnessWeek([{ date: earlier, minutes: period(0, 60, 150) },
    { date, minutes: [[0, 80]] }], [], later, birthday)
  assert.equal(week.minutes.length, 1)
  close(week.minutes[0].points, 60 * 150 * 0.99 / 100 * 2 / 3 - 0.2 / 60)
  close(week.trend[0].pointsPerDay!, 60 * 150 * 0.99 / 100 / 2)
  assert.equal(week.trend[1].pointsPerDay, null)
})
