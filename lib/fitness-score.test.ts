import assert from "node:assert/strict"
import { test } from "node:test"
import {
  advanceFitness, fitnessDate, initialFitnessState, scoreFitnessDay, workoutMinutes,
  workoutThreshold, workoutWindowMs, zurichDayStart, type FitnessState, type SleepInterval,
} from "./fitness-score"

const start = Date.parse("2026-12-01T07:00Z")
const at = (minutes: number) => start + minutes * 60_000
const run = (offset: number, count: number, bpm = 115) =>
  Array.from({ length: count }, (_, i) => [at(offset + i), bpm] as const)
const nap = (from: number, to: number) => ({ startedAt: new Date(at(from)), endedAt: new Date(at(to)) })
const score = (samples: (readonly [number, number])[], end: number, sleep: SleepInterval[] = [], state = initialFitnessState) =>
  scoreFitnessDay(fitnessDate(start), new Map(samples), state, sleep, at(end))

test("the strict age threshold changes at Zurich midnight on July 7", () => {
  assert.equal(workoutThreshold(fitnessDate(Date.parse("2026-07-06T21:59Z"))), 115.2)
  assert.equal(workoutThreshold(fitnessDate(Date.parse("2026-07-06T22:00Z"))), 114.78)
  assert.equal(score(run(0, 10, 114.78), 10).quarters, 0)
  assert.equal(score(run(0, 10, 114.781), 10).quarters, 1)
})

test("only complete consecutive minutes count, including across midnight and duplicate imports", () => {
  assert.equal(score(run(0, 10), 9).quarters, 0)
  assert.equal(score([...run(0, 9), ...run(10, 9)], 19).quarters, 0)
  assert.equal(score([...run(0, 19), ...run(9, 1, 110)], 19).quarters, 0)
  const midnight = zurichDayStart("2026-12-02")
  const readings = new Map(run(955, 10).reverse())
  const first = scoreFitnessDay("2026-12-01", readings, initialFitnessState, [], midnight)
  assert.equal(first.streak, 5)
  const second = scoreFitnessDay("2026-12-02", readings, first, [], midnight + 300_000)
  assert.equal(second.quarters, 1)
  assert.deepEqual(scoreFitnessDay("2026-12-02", readings, second, [], midnight + 300_000), second)
})

test("one credit until a subsequent Fitbit sleep finishes, even without pulse during sleep", () => {
  const workout = score(run(0, 90), 90, [nap(-40, 0)])
  assert.equal(workout.quarters, 1)
  assert.equal(workout.needsSleepSince, at(10))
  assert.equal(workout.windowEndsAt, at(10) + workoutWindowMs)
  const sleep = [nap(100, 150)]
  assert.equal(score([], 149, sleep, workout).needsSleepSince, at(10))
  assert.equal(score([], 150, sleep, workout).needsSleepSince, null)
  assert.equal(score(run(100, 59), 159, sleep, workout).quarters, 1)
  assert.equal(score(run(150, 10), 160, sleep, workout).quarters, 2)
})

test("four separate workouts level up, reset the ring and increase the next target", () => {
  assert.deepEqual([1, 2, 3, 4].map(workoutMinutes), [10, 12, 14, 16])
  const workouts = [0, 60, 120, 180].flatMap(offset => run(offset, 10))
  const state = score(workouts, 190, [nap(10, 50), nap(70, 110), nap(130, 170)])
  assert.equal(state.level, 2)
  assert.equal(state.bestLevel, 2)
  assert.equal(state.quarters, 0)
  assert.equal(state.needsSleepSince, at(190))
  assert.equal(score(run(240, 11), 251, [nap(190, 240)], state).quarters, 0)
  assert.equal(score(run(240, 12), 252, [nap(190, 240)], state).quarters, 1)
})

test("each missed 48h removes one quarter or one level and preserves the record", () => {
  const state: FitnessState = { ...initialFitnessState, level: 3, bestLevel: 4, quarters: 2, windowEndsAt: at(0) }
  const result = (windows: number) => {
    const next = advanceFitness(state, at(0) + (windows - 1) * workoutWindowMs)
    return [next.level, next.quarters, next.bestLevel]
  }
  assert.equal(workoutWindowMs, 48 * 3_600_000)
  assert.deepEqual(result(1), [3, 1, 4])
  assert.deepEqual(result(2), [3, 0, 4])
  assert.deepEqual(result(3), [2, 0, 4])
  assert.deepEqual(result(4), [1, 0, 4])
  assert.deepEqual(result(300), [1, 0, 4])
  assert.deepEqual(score([], 100), initialFitnessState)
})

test("the last full minute may reach the deadline, but partial workouts cannot cross it", () => {
  const state = { ...initialFitnessState, quarters: 1, windowEndsAt: at(10) }
  assert.equal(score(run(0, 10), 10, [], state).quarters, 2)
  const late = score(run(1, 10), 11, [], state)
  assert.equal(late.quarters, 0)
  assert.equal(late.streak, 1)
  assert.equal(late.windowEndsAt, at(10) + workoutWindowMs)
})
