import { parseCsv } from "./csv"

export type CashFlowMonth = {
  month: string
  incomeRappen: number
  expensesRappen: number
  partial: boolean
}

export function validMonth(entry: CashFlowMonth) {
  return typeof entry?.month === "string" && /^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(entry.month)
    && typeof entry.partial === "boolean"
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

// Only monthly totals leave the browser. Use booked amounts, never the individual
// amounts within collective payments or the balance column.
export function parseUbsCashFlow(csv: string) {
  const rows = parseCsv(csv.replace(/^\uFEFF/, ""), ";")
  const header = rows.findIndex(row => row.includes("Buchungsdatum"))
  const columns = ["Buchungsdatum", "Währung", "Belastung", "Gutschrift"].map(key => rows[header]?.indexOf(key) ?? -1)
  if (columns.includes(-1)) throw new Error("Bitte den deutschen UBS-Kontoauszug als CSV wählen.")

  const meta = new Map(rows.slice(0, header).map(row => [row[0], row[1]]))
  const from = meta.get("Von:")
  const to = meta.get("Bis:")
  const months = new Map<string, CashFlowMonth>()
  let balanceChange = 0
  let count = 0
  for (const row of rows.slice(header + 1)) {
    if (row.every(cell => !cell.trim())) continue
    const [date, currency, debit, credit] = columns.map(index => row[index]?.trim() ?? "")
    if (currency !== "CHF") throw new Error("Nur Kontoauszüge in CHF werden unterstützt.")
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date))
      || new Date(date).toISOString().slice(0, 10) !== date
      || Boolean(debit) === Boolean(credit)) {
      throw new Error("Ungültige Buchung in der UBS-Datei.")
    }
    const month = date.slice(0, 7)
    const entry = months.get(month) ?? {
      month, expensesRappen: 0, incomeRappen: 0,
      partial: Boolean((from && from > month + "-01") || (to && to < month + "-" + daysInMonth(month))),
    }
    const amount = parseRappen(debit || credit)
    if (debit) entry.expensesRappen += Math.abs(amount)
    else entry.incomeRappen += amount
    if (!validMonth(entry) || (credit && amount < 0)) throw new Error("Ungültiger Monatsbetrag.")
    balanceChange += debit ? -Math.abs(amount) : amount
    months.set(month, entry)
    count++
  }
  const expected = meta.get("Anzahl Transaktionen in diesem Zeitraum:")
  const start = meta.get("Anfangssaldo:")
  const end = meta.get("Schlusssaldo:")
  if (!count || (expected && Number(expected) !== count)
    || (start && end && parseRappen(end) - parseRappen(start) !== balanceChange)) {
    throw new Error("Buchungen und Kontoauszug stimmen nicht überein. Bitte den vollständigen Export wählen.")
  }
  return [...months.values()].sort((a, b) => b.month.localeCompare(a.month))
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
    monthlyNet: count ? (income - expenses) / count : null,
  }
}
