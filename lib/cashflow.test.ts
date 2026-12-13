import assert from "node:assert/strict"
import test from "node:test"
import { cashFlowAverages, parseRappen, validMonth } from "./cashflow"

test("monthly inputs are validated as Swiss francs in integer Rappen", () => {
  assert.equal(parseRappen("1’200,5"), 120050)
  assert.equal(parseRappen("-0.01"), -1)
  assert.equal(parseRappen("12"), 1200)
  for (const invalid of ["12.001", "1'12", "", "1e4"]) assert.throws(() => parseRappen(invalid))
  const row = { month: "2026-12", incomeRappen: 100, expensesRappen: 0, partial: false }
  assert.ok(validMonth(row))
  assert.ok(!validMonth({ ...row, partial: true }))
  assert.ok(!validMonth({ ...row, month: "2026-13" }))
  assert.ok(!validMonth({ ...row, incomeRappen: 100.2 }))
  assert.ok(!validMonth({ ...row, expensesRappen: -1 }))
})

test("use only full months in the trailing 12 and their calendar days including leap day", () => {
  const months = Array.from({ length: 14 }, (_, index) => ({
    month: new Date(Date.UTC(2023, index, 1)).toISOString().slice(0, 7),
    expensesRappen: 3050, incomeRappen: 3000, partial: false,
  }))
  assert.deepEqual(cashFlowAverages(months, "2024-03"), {
    first: "2023-03", count: 12, monthlyCost: 3050, dailyCost: 100, monthlyIncome: 3000,
  })
  const rows = [
    { month: "2024-03", expensesRappen: 10, incomeRappen: 0, partial: true },
    { month: "2024-02", expensesRappen: 20, incomeRappen: 10000, partial: false },
    { month: "2024-01", expensesRappen: 1000, incomeRappen: 0, partial: true },
  ]
  assert.deepEqual(cashFlowAverages(rows, "2024-04"), {
    first: "2023-04", count: 1, monthlyCost: 20, dailyCost: 20 / 29, monthlyIncome: 10000,
  })
  assert.equal(cashFlowAverages(rows, "2024-02").monthlyCost, null)
})
