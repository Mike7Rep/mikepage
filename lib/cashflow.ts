export type CashFlowMonth = {
  month: string
  incomeRappen: number
  expensesRappen: number
  partial: boolean
}

export function isMonthKey(month: string) {
  return typeof month === "string" && /^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(month)
}

export function validMonth(entry: CashFlowMonth) {
  return isMonthKey(entry?.month) && entry.partial === false
    && [entry.incomeRappen, entry.expensesRappen].every(n => Number.isSafeInteger(n) && n >= 0 && n < 1e12)
}

export function parseRappen(value: string) {
  const amount = value.trim()
  if (!/^-?(?:\d+|\d{1,3}(?:['’]\d{3})+)(?:[.,]\d{1,2})?$/.test(amount)) {
    throw new Error("Bitte einen CHF-Betrag mit höchstens zwei Nachkommastellen eingeben.")
  }
  const [whole, decimal = ""] = amount.replace(/['’]/g, "").split(/[.,]/)
  return Number(whole + decimal.padEnd(2, "0"))
}

function daysInMonth(month: string) {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
}

export function cashFlowAverages(entries: CashFlowMonth[], currentMonth: string) {
  const first = (Number(currentMonth.slice(0, 4)) - 1) + currentMonth.slice(4)
  const complete = entries.filter(e => !e.partial && e.month >= first && e.month < currentMonth)
  const expenses = complete.reduce((sum, e) => sum + e.expensesRappen, 0)
  const income = complete.reduce((sum, e) => sum + e.incomeRappen, 0)
  const days = complete.reduce((sum, e) => sum + daysInMonth(e.month), 0)
  const count = complete.length
  return {
    first, count,
    monthlyCost: count ? expenses / count : null,
    dailyCost: days ? expenses / days : null,
    monthlyIncome: count ? income / count : null,
  }
}

export function cashFlowTrend(entries: CashFlowMonth[], currentMonth: string) {
  const months = entries.filter(e => !e.partial && e.month < currentMonth)
    .sort((a, b) => a.month.localeCompare(b.month))

  return months.map(({ month }, index) => {
    // The KPI window ends just before its argument. Include the plotted month itself.
    const next = new Date(month + "-01")
    next.setUTCMonth(next.getUTCMonth() + 1)
    const window = months.slice(Math.max(0, index - 11), index + 1)
    const { monthlyIncome, monthlyCost, count } = cashFlowAverages(window, next.toISOString().slice(0, 7))
    return { month, incomeRappen: monthlyIncome!, expensesRappen: monthlyCost!, count }
  })
}
