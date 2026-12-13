"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Sun, TrendingUp, Upload } from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cashFlowAverages, parseRappen, parseUbsCashFlow, validMonth, type CashFlowMonth } from "@/lib/cashflow"
import { cn } from "@/lib/utils"
import { saveCashFlowAction } from "../actions"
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
const francs = (rappen: number | null) => rappen === null ? "–" : formatCurrency(rappen / 100, "CHF")
type Editor = "new" | "import" | CashFlowMonth

export function CashFlowContent({ entries, currentMonth }: { entries: CashFlowMonth[]; currentMonth: string }) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const averages = cashFlowAverages(entries, currentMonth)
  const last = new Date(currentMonth + "-01")
  last.setUTCDate(0)

  return (
    <DashboardFrame activeSection="cashflow" actions={
      <>
        <Button variant="outline" className="max-sm:px-3 max-sm:text-sm" onClick={() => setEditor("import")}><Upload data-icon="inline-start" />UBS-CSV</Button>
        <Button className="max-sm:px-3 max-sm:text-sm" onClick={() => setEditor("new")}><Plus data-icon="inline-start" />Monat hinzufügen</Button>
      </>
    }>
      <div className="flex min-w-0 flex-col gap-5">
        <section aria-label="Durchschnitt der letzten zwölf abgeschlossenen Monate">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <h2 className="text-base font-medium text-white">Durchschnitt der letzten 12 Monate</h2>
            <span>{monthLabel(averages.first)} – {monthFormat.format(last)}{averages.count < 12 && " · " + averages.count + "/12 vollständig"}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 max-sm:[&>:last-child]:col-span-2 sm:grid-cols-3 lg:gap-5">
            <KpiCard title="Kosten pro Monat" value={francs(averages.monthlyCost)}
              icon={<CalendarDays aria-hidden strokeWidth={1.65} className="size-4 text-[#ff96b6] sm:size-6" />} />
            <KpiCard title="Kosten pro Tag" value={francs(averages.dailyCost)}
              icon={<Sun aria-hidden strokeWidth={1.65} className="size-4 text-[#ffca84] sm:size-6" />} />
            <KpiCard title="Ergebnis pro Monat" value={francs(averages.monthlyNet)} tone={averages.monthlyNet ?? 0}
              icon={<TrendingUp aria-hidden strokeWidth={1.65} className="text-[#76e3b2]" />} />
          </div>
        </section>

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
                  <TableHead className="w-12"><span className="sr-only">Bearbeiten</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.slice().reverse().map(entry => {
                  const net = entry.incomeRappen - entry.expensesRappen
                  return (
                    <TableRow key={entry.month} className="grid grid-cols-2 items-center py-2 sm:table-row">
                      <TableCell className="font-medium">
                        {monthLabel(entry.month)}
                        {entry.partial && <span className="ml-2 text-xs text-muted-foreground">Teilmonat</span>}
                      </TableCell>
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

function MonthlyChart({ entries }: { entries: CashFlowMonth[] }) {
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
  const unit = 10 ** Math.floor(Math.log10(max / 4))
  const step = Math.ceil(max / 4 / unit) * unit
  const ticks = [0, step, step * 2, step * 3, step * 4]

  function scroll(direction: number) {
    const el = viewport.current
    if (el) el.scrollBy({ left: direction * el.clientWidth, behavior: "smooth" })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>CashFlow <span className="ml-1 text-sm font-normal text-muted-foreground">CHF</span></CardTitle>
        <CardAction className="flex flex-wrap items-center gap-3">
          {Object.values(chart).map(item => (
            <span key={item.label} className="flex items-center gap-2 text-sm">
              <span className="size-2.5 rounded-full" style={{ background: item.color }} />{item.label}
            </span>
          ))}
          {entries.length > visible && <div className="flex gap-1">
            <Button variant="outline" size="icon-lg" aria-label="Ältere Monate" onClick={() => scroll(-1)}><ChevronLeft /></Button>
            <Button variant="outline" size="icon-lg" aria-label="Neuere Monate" onClick={() => scroll(1)}><ChevronRight /></Button>
          </div>}
        </CardAction>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <div className="grid h-44 place-items-center text-center text-sm text-muted-foreground">
            UBS-CSV importieren oder einen Monat hinzufügen.
          </div>
        ) : (
          <div className="flex gap-3">
            <div aria-hidden className="flex h-64 flex-col-reverse justify-between pt-1 pb-7 text-right text-xs text-muted-foreground tabular-nums sm:h-72">
              {ticks.map(tick => <span key={tick}>{(tick / 100).toLocaleString("de-CH").replaceAll("’", "'")}</span>)}
            </div>
            <div ref={viewport} dir="rtl" role="region" aria-label="Monatsdiagramm" tabIndex={0}
              className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]">
              <ChartContainer config={chart} dir="ltr" className="h-64 min-w-full sm:h-72" style={{ width: entries.length / visible * 100 + "%" }}>
                <BarChart data={entries} barGap={4} margin={{ left: 0, right: 0, top: 12, bottom: 0 }}>
                  <CartesianGrid vertical={false} horizontalValues={ticks} stroke="rgba(255,255,255,0.1)" />
                  <YAxis hide domain={[0, step * 4]} ticks={ticks} />
                  <XAxis dataKey="month" height={36} tickLine={false} axisLine={false} interval={0} tickMargin={10} tickFormatter={monthLabel} />
                  <ChartTooltip cursor={{ fill: "white", opacity: 0.04 }}
                    content={<ChartTooltipContent labelFormatter={label => monthLabel(String(label))} formatter={(value, name) => (
                      <><span>{name}</span><b className="ml-auto tabular-nums">{francs(Number(value))}</b></>
                    )} />} />
                  {Object.entries(chart).map(([key, item]) => (
                    <Bar key={key} dataKey={key} name={item.label} fill={item.color} radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  ))}
                </BarChart>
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
  const editing = typeof editor === "object" ? editor : null
  const importing = editor === "import"
  const [preview, setPreview] = useState<CashFlowMonth[]>([])
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const existing = new Set(entries.map(e => e.month))

  async function readFile(file?: File) {
    setPreview([])
    setError("")
    if (!file) return
    setBusy(true)
    try {
      if (file.size > 10_000_000) throw new Error("Bitte eine CSV-Datei bis 10 MB wählen.")
      const data = await file.arrayBuffer()
      const text = new TextDecoder().decode(data)
      setPreview(parseUbsCashFlow(text.includes("�") ? new TextDecoder("windows-1252").decode(data) : text))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Datei konnte nicht gelesen werden.")
    } finally {
      setBusy(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    let rows = preview.filter(row => form.has(row.month))
    if (!importing) {
      try {
        const row = {
          month: String(form.get("month")),
          incomeRappen: parseRappen(String(form.get("income"))),
          expensesRappen: parseRappen(String(form.get("expenses"))),
          partial: form.has("partial"),
        }
        if (!validMonth(row)) return setError("Bitte Monat und positive Beträge oder 0 eingeben.")
        if (row.month !== editing?.month && existing.has(row.month)) return setError("Dieser Monat ist schon erfasst. Bitte in der Tabelle bearbeiten.")
        rows = [row]
      } catch {
        return setError("Bitte CHF-Beträge mit höchstens zwei Nachkommastellen eingeben.")
      }
    }
    if (!rows.length) return setError("Bitte mindestens einen Monat auswählen.")
    setBusy(true)
    try {
      const replace = rows.filter(row => existing.has(row.month)).map(row => row.month)
      const result = await saveCashFlowAction(rows, replace, editing?.month)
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
          <DialogTitle>{importing ? "UBS-CSV importieren" : editing ? "Monat bearbeiten" : "Monat hinzufügen"}</DialogTitle>
          <DialogDescription>
            {importing ? "Die Datei bleibt im Browser. Nur ausgewählte Monatssummen werden gespeichert." : "Einnahmen und Kosten jeweils als positiven CHF-Betrag erfassen."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-5">
          {importing ? (
            <>
              <Field>
                <FieldLabel htmlFor="ubs">UBS-Kontoauszug in CHF</FieldLabel>
                <Input id="ubs" type="file" accept=".csv,text/csv" disabled={busy} onChange={e => readFile(e.target.files?.[0])} />
              </Field>
              {preview.length > 0 && (
                <fieldset className="flex min-w-0 flex-col gap-2">
                  <legend className="mb-2 text-sm">Monate auswählen · Einnahmen / Kosten</legend>
                  {preview.some(e => existing.has(e.month)) && (
                    <p className="text-sm text-[#ffca84]">Bestehende Monate werden nur bei Auswahl komplett ersetzt.</p>
                  )}
                  <div className="max-h-[35dvh] overflow-y-auto">
                    {preview.map(row => (
                      <label key={row.month} className="flex cursor-pointer items-center gap-2 border-b border-white/10 py-2 text-sm">
                        <input type="checkbox" className="size-4 shrink-0 accent-primary" name={row.month} defaultChecked={!existing.has(row.month)} />
                        <span>{monthLabel(row.month)}
                          {row.partial && <small className="block text-muted-foreground">Teilmonat</small>}
                          {existing.has(row.month) && <small className="block text-[#ffca84]">Ersetzen</small>}
                        </span>
                        <span className="ml-auto text-right tabular-nums">{amount(row.incomeRappen)} / {amount(row.expensesRappen)}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </>
          ) : (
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
              <FieldLabel>
                <input type="checkbox" name="partial" defaultChecked={editing?.partial} className="size-4 accent-primary" />
                Teilmonat aus dem Durchschnitt ausschliessen
              </FieldLabel>
            </FieldGroup>
          )}
          {error && <FieldError>{error}</FieldError>}
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={busy}>Abbrechen</Button></DialogClose>
            <Button type="submit" disabled={busy || (importing && !preview.length)}>
              {importing ? "Auswahl importieren" : "Speichern"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
