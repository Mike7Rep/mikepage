"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Sun, Trash2, TrendingUp } from "lucide-react"
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cashFlowAverages, cashFlowTrend, parseRappen, validMonth, type CashFlowMonth } from "@/lib/cashflow"
import { cn } from "@/lib/utils"
import { deleteCashFlowAction, saveCashFlowAction } from "../actions"
import { formatCurrency } from "../format"
import { DashboardFrame } from "./dashboard-frame"
import { KpiCard } from "./kpi-card"

const chart = {
  incomeRappen: { label: "Einnahmen", color: "#76e3b2" },
  expensesRappen: { label: "Kosten", color: "#ff96b6" },
}
const monthFormat = new Intl.DateTimeFormat("de-CH", { month: "short", year: "numeric", timeZone: "UTC" })
const numberFormat = new Intl.NumberFormat("de-CH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const monthLabel = (month: string) => monthFormat.format(new Date(month + "-01"))
// Node and browsers use different Swiss thousands separators during hydration.
const amount = (rappen: number) => numberFormat.format(rappen / 100).replaceAll("’", "'")
const average = (rappen: number | null) => rappen === null ? "–" : Math.round(rappen / 100).toLocaleString("de-CH").replaceAll("’", "'")
type Editor = "new" | CashFlowMonth | { deleteMonth: string }

export function CashFlowContent({ entries, currentMonth }: { entries: CashFlowMonth[]; currentMonth: string }) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const averages = cashFlowAverages(entries, currentMonth)
  const last = new Date(currentMonth + "-01")
  last.setUTCDate(0)

  return (
    <DashboardFrame activeSection="cashflow" actions={
      <Button className="max-sm:px-3 max-sm:text-sm" onClick={() => setEditor("new")}><Plus data-icon="inline-start" />Monat hinzufügen</Button>
    }>
      <div className="flex min-w-0 flex-col gap-5">
        <section aria-label="Durchschnitt der letzten zwölf abgeschlossenen Monate">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <h2 className="text-base font-medium text-white">Durchschnitt der letzten 12 Monate</h2>
            <span>{monthLabel(averages.first)} – {monthFormat.format(last)}{averages.count < 12 && " · " + averages.count + "/12 vollständig"}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-left max-sm:[&>:last-child]:col-span-2 sm:grid-cols-3 lg:gap-5">
            <KpiCard title="Kosten pro Monat" value={average(averages.monthlyCost)}
              icon={<CalendarDays aria-hidden strokeWidth={1.65} className="size-4 text-[#ff96b6] sm:size-6" />} />
            <KpiCard title="Kosten pro Tag" value={average(averages.dailyCost)}
              icon={<Sun aria-hidden strokeWidth={1.65} className="size-4 text-[#ffca84] sm:size-6" />} />
            <KpiCard title="Einnahmen pro Monat" value={average(averages.monthlyIncome)} tone={averages.monthlyIncome ?? 0}
              icon={<TrendingUp aria-hidden strokeWidth={1.65} className="text-[#76e3b2]" />} />
          </div>
        </section>

        <MonthlyChart entries={cashFlowTrend(entries, currentMonth)} trend />
        <MonthlyChart entries={entries} />
        <Card>
          <CardHeader>
            <CardTitle>Monatsübersicht</CardTitle>
            <CardAction className="text-sm text-muted-foreground">CHF</CardAction>
          </CardHeader>
          <CardContent>
            <Table className="text-sm tabular-nums">
              <TableHeader className="hidden sm:table-header-group">
                <TableRow>
                  <TableHead>Monat</TableHead>
                  <TableHead className="text-right">Einnahmen</TableHead>
                  <TableHead className="text-right">Kosten</TableHead>
                  <TableHead className="text-right">Ergebnis</TableHead>
                  <TableHead className="w-20"><span className="sr-only">Aktionen</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.slice().reverse().map(entry => {
                  const net = entry.incomeRappen - entry.expensesRappen
                  return (
                    <TableRow key={entry.month} className="grid grid-cols-2 items-center py-2 sm:table-row">
                      <TableCell className="font-medium">{monthLabel(entry.month)}</TableCell>
                      <TableCell className="text-right max-sm:col-span-2 max-sm:py-1">
                        <span className="float-left text-muted-foreground sm:hidden">Einnahmen</span>
                        {amount(entry.incomeRappen)}
                      </TableCell>
                      <TableCell className="text-right max-sm:col-span-2 max-sm:py-1">
                        <span className="float-left text-muted-foreground sm:hidden">Kosten</span>
                        {amount(entry.expensesRappen)}
                      </TableCell>
                      <TableCell className={cn("text-right font-medium max-sm:col-span-2", net > 0 && "text-[#76e3b2]", net < 0 && "text-[#ff96b6]")}>
                        <span className="float-left sm:hidden">Ergebnis</span>
                        {net > 0 && "+"}{amount(net)}
                      </TableCell>
                      <TableCell className="col-start-2 row-start-1 text-right">
                        <Button aria-label={monthLabel(entry.month) + " bearbeiten"} size="icon-lg" variant="ghost" onClick={() => setEditor(entry)}>
                          <Pencil />
                        </Button>
                        <Button aria-label={monthLabel(entry.month) + " löschen"} size="icon-lg" variant="ghost"
                          className="text-muted-foreground hover:text-destructive" onClick={() => setEditor({ deleteMonth: entry.month })}>
                          <Trash2 />
                        </Button>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            {!entries.length && <Button variant="outline" onClick={() => setEditor("new")}>Ersten Monat erfassen</Button>}
          </CardContent>
        </Card>
      </div>
      {editor && <MonthDialog editor={editor} entries={entries} currentMonth={currentMonth} close={() => setEditor(null)} />}
    </DashboardFrame>
  )
}

function MonthlyChart({ entries, trend = false }: {
  entries: Pick<CashFlowMonth, "month" | "incomeRappen" | "expensesRappen">[]
  trend?: boolean
}) {
  const title = trend ? "12-Monats-Durchschnitt" : "CashFlow"
  const viewport = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(12)
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const observer = new ResizeObserver(() => {
      setVisible(Math.max(1, Math.floor(el.clientWidth / 82)))
      el.scrollLeft = 0
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [entries.length])
  const max = entries.reduce((n, e) => Math.max(n, e.incomeRappen, e.expensesRappen), 100)
  const min = trend ? entries.reduce((n, e) => Math.min(n, e.incomeRappen, e.expensesRappen), max) : 0
  const unit = 10 ** Math.floor(Math.log10(Math.max(100, (max - min) / 4)))
  const base = Math.max(0, Math.floor(min / unit) - 1) * unit
  const step = Math.ceil((max - base) / 4 / unit) * unit
  const ticks = [0, 1, 2, 3, 4].map(i => base + i * step)

  function scroll(direction: number) {
    const el = viewport.current
    if (el) el.scrollBy({ left: direction * el.clientWidth, behavior: "smooth" })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title} <span className="ml-1 text-sm font-normal text-muted-foreground">CHF</span></CardTitle>
        <CardAction className="flex flex-wrap items-center gap-3">
          {Object.values(chart).map(item => (
            <span key={item.label} className="flex items-center gap-2 text-sm">
              <span className="size-2.5 rounded-full" style={{ background: item.color }} />{item.label}
            </span>
          ))}
          {entries.length > visible && <div className="flex gap-1">
            <Button variant="outline" size="icon-lg" aria-label={title + " – ältere Monate"} onClick={() => scroll(-1)}><ChevronLeft /></Button>
            <Button variant="outline" size="icon-lg" aria-label={title + " – neuere Monate"} onClick={() => scroll(1)}><ChevronRight /></Button>
          </div>}
        </CardAction>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <div className="grid h-44 place-items-center text-center text-sm text-muted-foreground">
            Noch keine Monatswerte vorhanden.
          </div>
        ) : (
          <div className="flex gap-3">
            <div aria-hidden className="flex h-64 min-w-12 flex-col-reverse justify-between pt-1 pb-7 text-right text-xs text-muted-foreground tabular-nums sm:h-72">
              {ticks.map(tick => <span key={tick}>{(tick / 100).toLocaleString("de-CH").replaceAll("’", "'")}</span>)}
            </div>
            <div ref={viewport} dir="rtl" role="region" aria-label={title} tabIndex={0}
              className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]">
              <ChartContainer config={chart} dir="ltr" className="h-64 min-w-full sm:h-72" style={{ width: entries.length / visible * 100 + "%" }}>
                <ComposedChart data={entries} barGap={4} margin={{ left: 0, right: 0, top: 12, bottom: 0 }}>
                  <CartesianGrid vertical={false} horizontalValues={ticks} stroke="rgba(255,255,255,0.1)" />
                  <YAxis hide domain={[base, base + step * 4]} ticks={ticks} />
                  <XAxis dataKey="month" scale="band" height={36} tickLine={false} axisLine={false} interval={0} tickMargin={10} tickFormatter={monthLabel} />
                  <ChartTooltip cursor={trend ? { stroke: "white", opacity: 0.2 } : { fill: "white", opacity: 0.04 }}
                    content={<ChartTooltipContent labelFormatter={(label, payload) => {
                      const count = payload[0]?.payload.count
                      return monthLabel(String(label)) + (trend ? " · " + count + (count === 1 ? " Monat" : " Monate") : "")
                    }} formatter={(value, name) => (
                      <><span>{name}</span><b className="ml-auto tabular-nums">{trend ? average(Number(value)) : formatCurrency(Number(value) / 100, "CHF")}</b></>
                    )} />} />
                  {Object.entries(chart).map(([key, item]) => trend ? (
                    <Line key={key} dataKey={key} name={item.label} type="monotone" stroke={item.color} strokeWidth={2.5}
                      dot={{ r: 3, fill: item.color, strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
                  ) : (
                    <Bar key={key} dataKey={key} name={item.label} fill={item.color} radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  ))}
                </ComposedChart>
              </ChartContainer>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function MonthDialog({ editor, entries, currentMonth, close }: {
  editor: Editor
  entries: CashFlowMonth[]
  currentMonth: string
  close: () => void
}) {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  if (editor !== "new" && "deleteMonth" in editor) {
    return (
      <AlertDialog open onOpenChange={open => { if (!open && !busy) close() }}>
        <AlertDialogContent className="rounded-3xl border border-white/20 bg-[#1c1c1f] p-6">
          <AlertDialogHeader>
            <AlertDialogTitle>{monthLabel(editor.deleteMonth)} löschen?</AlertDialogTitle>
            <AlertDialogDescription>Die Einnahmen und Kosten dieses Monats werden dauerhaft gelöscht.</AlertDialogDescription>
          </AlertDialogHeader>
          {error && <FieldError>{error}</FieldError>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Abbrechen</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={busy} onClick={async event => {
              event.preventDefault()
              setBusy(true)
              try {
                await deleteCashFlowAction(editor.deleteMonth)
                close()
              } catch {
                setError("Monat konnte nicht gelöscht werden. Bitte neu laden und erneut versuchen.")
                setBusy(false)
              }
            }}>Löschen</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )
  }

  const editing = editor === "new" ? null : editor

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    let row: CashFlowMonth
    try {
      row = {
        month: String(form.get("month")),
        incomeRappen: parseRappen(String(form.get("income"))),
        expensesRappen: parseRappen(String(form.get("expenses"))),
        partial: false,
      }
    } catch {
      return setError("Bitte CHF-Beträge mit höchstens zwei Nachkommastellen eingeben.")
    }
    if (!validMonth(row)) return setError("Bitte Monat und positive Beträge oder 0 eingeben.")
    if (row.month !== editing?.month && entries.some(e => e.month === row.month)) {
      return setError("Dieser Monat ist schon erfasst. Bitte in der Tabelle bearbeiten.")
    }
    setBusy(true)
    try {
      const result = await saveCashFlowAction(row, editing?.month)
      if (result.error) setError(result.error)
      else close()
    } catch {
      setError("Nicht gespeichert. Bitte Verbindung und Anmeldung prüfen.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close() }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl border-white/20 bg-[#1c1c1f] p-6">
        <DialogHeader>
          <DialogTitle>{editing ? "Monat bearbeiten" : "Monat hinzufügen"}</DialogTitle>
          <DialogDescription>
            Einnahmen und Kosten jeweils als positiven CHF-Betrag erfassen.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-5">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="month">Monat</FieldLabel>
              <Input id="month" name="month" type="month" required defaultValue={editing?.month ?? currentMonth} />
            </Field>
            <Field>
              <FieldLabel htmlFor="income">Einnahmen (CHF)</FieldLabel>
              <Input id="income" name="income" inputMode="decimal" required placeholder="0.00" defaultValue={editing ? amount(editing.incomeRappen) : ""} />
            </Field>
            <Field>
              <FieldLabel htmlFor="expenses">Kosten (CHF)</FieldLabel>
              <Input id="expenses" name="expenses" inputMode="decimal" required placeholder="0.00" defaultValue={editing ? amount(editing.expensesRappen) : ""} />
            </Field>
          </FieldGroup>
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={busy}>Abbrechen</Button></DialogClose>
            <Button type="submit" disabled={busy}>Speichern</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
