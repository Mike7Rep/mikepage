"use client"

import { type ReactNode, useEffect, useMemo, useRef, useState } from "react"
import { Download, Plus, Scale, Target, Trash2 } from "lucide-react"
import { SiGoogle } from "react-icons/si"
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Progress } from "@/components/ui/progress"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type {
  DailySleepPoint,
  GoogleHealthStatus,
} from "@/lib/google-health"
import type { HealthEntryView, HealthGoalMetric, HealthGoalsView } from "@/lib/health-data"
import { cn } from "@/lib/utils"
import { fitnessChartHours, phaseLabels, zurichDayStart, type fitnessChartData, type FitnessPhase } from "@/lib/fitness-score"
import type { WithingsStatus } from "@/lib/withings"
import {
  createOrUpdateHealthEntryAction,
  deleteHealthEntryAction,
  syncGoogleHealthAction,
  syncWithingsAction,
  updateHealthGoalsAction,
} from "../actions"
import {
  dashboardChartClassName,
  filterChartRange,
  type ChartRange,
} from "./chart-range-toggle"
import { DashboardDatePicker, formatDashboardDate, todayInputValue } from "./dashboard-date-picker"
import { DashboardFrame } from "./dashboard-frame"

const bloodPressureChartConfig = {
  bloodPressure1: { label: "Blutdruck 1", color: "#8bc7ff" },
  bloodPressure2: { label: "Blutdruck 2", color: "#45C456" },
} satisfies ChartConfig

const sleepChartConfig = {
  sleepIndex: { label: "Schlafindex", color: "#8bc7ff" },
} satisfies ChartConfig

const healthCardClassName = "bg-transparent py-0 text-white md:bg-white/[0.035] md:py-4"

const chartRangeOptions = [
  { label: "1 Woche", shortLabel: "1W", value: "1w" },
  { label: "1 Monat", shortLabel: "1M", value: "1m" },
  { label: "3 Monate", shortLabel: "3M", value: "3m" },
  { label: "Max", shortLabel: "Max", value: "max" },
] satisfies Array<{ label: string; shortLabel: string; value: ChartRange }>

type SingleMetric = Extract<
  HealthGoalMetric,
  "waistCm" | "weightKg" | "bodyFatPercent" | "muscleMassKg"
>
type SingleMetricDefinition = {
  key: SingleMetric
  title: string
  color: string
}

const singleMetrics: SingleMetricDefinition[] = [
  { key: "weightKg", title: "Gewicht", color: "#8bc7ff" },
  { key: "bodyFatPercent", title: "Fettgehalt", color: "#c4a7ff" },
  { key: "muscleMassKg", title: "Muskelmasse", color: "#45C456" },
]

const decimalFormatter = new Intl.NumberFormat("de-CH", {
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
})

const chartDateFormatter = new Intl.DateTimeFormat("de-CH", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Europe/Zurich",
})

const dateTimeFormatter = new Intl.DateTimeFormat("de-CH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Zurich",
})

const stepsTooltipFormatter = new Intl.DateTimeFormat("de-CH", {
  dateStyle: "full",
  timeZone: "Europe/Zurich",
})

type HealthSyncState = "idle" | "syncing" | "synced" | "error"

export function HealthContent({
  entries: initialEntries,
  initialFitness,
  goals,
  googleHealthResult,
  googleHealthStatus: initialGoogleHealthStatus,
  initialDailySleep,
  withingsResult,
  withingsStatus: initialWithingsStatus,
}: {
  entries: HealthEntryView[]
  initialFitness: ReturnType<typeof fitnessChartData>
  goals: HealthGoalsView
  googleHealthResult?: string
  googleHealthStatus: GoogleHealthStatus
  initialDailySleep: DailySleepPoint[]
  withingsResult?: string
  withingsStatus: WithingsStatus
}) {
  const [withingsEntries, setWithingsEntries] = useState<{
    source: HealthEntryView[]
    value: HealthEntryView[]
  } | null>(null)
  const entries = withingsEntries?.source === initialEntries
    ? withingsEntries.value
    : initialEntries
  const newestFirst = useMemo(() => [...entries].reverse().slice(0, 10), [entries])
  const [editingEntry, setEditingEntry] = useState<HealthEntryView | null>(null)
  const [chartRange, setChartRange] = useState<ChartRange>("1w")
  const [googleHealthStatus, setGoogleHealthStatus] = useState(initialGoogleHealthStatus)
  const [fitness, setFitness] = useState(initialFitness)
  const [dailySleep, setDailySleep] = useState(initialDailySleep)
  const [googleHealthSyncState, setGoogleHealthSyncState] = useState<HealthSyncState>(
    initialGoogleHealthStatus.state === "connected" ? "syncing" : "idle"
  )
  const [googleHealthSyncMessage, setGoogleHealthSyncMessage] = useState<string | null>(
    initialGoogleHealthStatus.state === "connected"
      ? "Neue Gesundheitsdaten werden geladen …"
      : null
  )
  const [withingsStatus, setWithingsStatus] = useState(initialWithingsStatus)
  const [withingsSyncState, setWithingsSyncState] = useState<HealthSyncState>(
    initialWithingsStatus.state === "connected" ? "syncing" : "idle"
  )
  const [withingsSyncMessage, setWithingsSyncMessage] = useState<string | null>(
    initialWithingsStatus.state === "connected"
      ? "Neue Withings-Messdaten werden geladen …"
      : null
  )
  const googleHealthSyncStarted = useRef(false)
  const withingsSyncStarted = useRef(false)
  const chartEntries = useMemo(
    () => chartRange === "1w"
      ? fitness.dates.map(date => entries.find(entry => entry.date === date) ?? {
        date, id: null, weightKg: null, bodyFatPercent: null, muscleMassKg: null, waistCm: null,
        bloodPressure1: null, bloodPressure2: null, updatedAt: "",
      })
      : filterChartRange(entries, chartRange, entry => entry.date),
    [chartRange, entries, fitness.dates]
  )
  const bloodPressureScale = chartScale([
    ...chartEntries.flatMap((entry) => [entry.bloodPressure1, entry.bloodPressure2]),
    goals.bloodPressure1,
    goals.bloodPressure2,
  ])

  useEffect(() => {
    if ((googleHealthStatus.state !== "connected" && googleHealthStatus.state !== "scope_update_required") || googleHealthSyncStarted.current) return
    googleHealthSyncStarted.current = true

    void syncGoogleHealthAction().then((result) => {
      if (!result.ok) {
        setGoogleHealthSyncState("error")
        setGoogleHealthSyncMessage(result.error)
        return
      }

      setFitness(result.fitness)
      setDailySleep(result.sleep)
      setGoogleHealthStatus(result.status)
      setGoogleHealthSyncState("synced")
      setGoogleHealthSyncMessage(
        result.skipped
          ? "Gesundheitsdaten sind bereits aktuell."
          : result.warnings.length > 0
            ? `Teilweise aktualisiert. Nicht erreichbar: ${result.warnings.join(", ")}.`
            : result.updatedBurnedCalorieDays > 0
                || result.updatedStepDays > 0
                || result.updatedSleepIntervals > 0
                || result.updatedPulseDays > 0
              ? "Google-Health-Daten wurden aktualisiert."
              : "Keine neuen Gesundheitsdaten gefunden."
      )
    })
  }, [googleHealthStatus.state])

  useEffect(() => {
    if (withingsStatus.state !== "connected" || withingsSyncStarted.current) return
    withingsSyncStarted.current = true

    void syncWithingsAction().then((result) => {
      if (!result.ok) {
        setWithingsSyncState("error")
        setWithingsSyncMessage(result.error)
        return
      }

      setWithingsEntries({ source: initialEntries, value: result.entries })
      setWithingsStatus(result.status)
      setWithingsSyncState("synced")
      setWithingsSyncMessage(
        result.skipped
          ? "Withings-Messdaten sind bereits aktuell."
          : result.processedMeasurements > 0
            ? `${result.processedMeasurements} Withings-Messgruppen abgeglichen.`
            : "Keine neuen Withings-Messdaten gefunden."
      )
    })
  }, [initialEntries, withingsStatus.state])

  return (
    <DashboardFrame
      actions={
        <>
          <a aria-label="Messwoche als CSV herunterladen" title="Messwoche als CSV herunterladen"
            className="grid size-10 place-items-center rounded-md text-white/70 hover:bg-white/10 hover:text-white"
            href="/myDashboard/health/export" download>
            <Download className="size-4" />
          </a>
          <HealthEntryDialog entries={entries} />
          <HealthApiActions
            googleHealthResult={googleHealthResult}
            googleHealthStatus={googleHealthStatus}
            googleHealthSyncMessage={googleHealthSyncMessage}
            googleHealthSyncState={googleHealthSyncState}
            withingsResult={withingsResult}
            withingsStatus={withingsStatus}
            withingsSyncMessage={withingsSyncMessage}
            withingsSyncState={withingsSyncState}
          />
        </>
      }
      activeSection="health"
    >
      <div className="flex flex-col gap-10 sm:gap-12">
        <section className="grid w-full grid-cols-1 gap-10 sm:gap-12 lg:grid-cols-2">
          <div className="min-w-0 lg:col-span-2"><FitnessChart week={fitness} /></div>
          {singleMetrics.map((metric) => (
            <HealthChartSection
              action={
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <ChangeValue value={rangeChange(chartEntries, (entry) => entry[metric.key])} />
                  <HealthGoalDialog
                    goals={goals}
                    metric={metric.key}
                    title={`Zielwert ${metric.title}`}
                  />
                  <DataRangeToggle
                    ariaLabel={`${metric.title} Zeitraum`}
                    onRangeChange={setChartRange}
                    options={chartRangeOptions}
                    range={chartRange}
                  />
                </div>
              }
              key={metric.key}
              title={metric.title}
            >
              <SingleMetricChart entries={chartEntries} goal={goals[metric.key]} metric={metric} />
            </HealthChartSection>
          ))}

          <DailySleepChartCard
            entries={dailySleep}
            dates={fitness.dates}
            onRangeChange={setChartRange}
            range={chartRange}
          />

          <HealthChartSection
            action={
              <div className="flex flex-wrap items-center justify-end gap-2">
                <ChangeValue value={rangeChange(chartEntries, (entry) => entry.bloodPressure1)} />
                <HealthGoalDialog
                  goals={goals}
                  metric="bloodPressure"
                  title="Zielwert Blutdruck"
                />
                <DataRangeToggle
                  ariaLabel="Blutdruckzeitraum"
                  onRangeChange={setChartRange}
                  options={chartRangeOptions}
                  range={chartRange}
                />
              </div>
            }
            title="Blutdruck"
          >
            <ChartContainer config={bloodPressureChartConfig} className={dashboardChartClassName}>
              <LineChart accessibilityLayer data={chartEntries} margin={{ top: 12, right: 8, bottom: 4, left: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
                <XAxis axisLine={false} dataKey="date" minTickGap={32} tickFormatter={formatChartDate} tickLine={false} tickMargin={10} />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  domain={bloodPressureScale.domain}
                  tickLine={false}
                  width={40}
                />
                <ChartTooltip
                  cursor={{ stroke: "rgba(255,255,255,0.18)", strokeWidth: 1 }}
                  content={<ChartTooltipContent className="border-white/10 bg-background/95" indicator="line" labelFormatter={formatChartDate} />}
                />
                {goals.bloodPressure1 !== null ? <GoalLine color="#ef4444" value={goals.bloodPressure1} /> : null}
                {goals.bloodPressure2 !== null ? <GoalLine color="#fb7185" value={goals.bloodPressure2} /> : null}
                <Line connectNulls dataKey="bloodPressure1" dot={chartEntries.filter(e => e.bloodPressure1 !== null).length === 1} stroke="var(--color-bloodPressure1)" strokeWidth={2.5} type="monotone" />
                <Line connectNulls dataKey="bloodPressure2" dot={chartEntries.filter(e => e.bloodPressure2 !== null).length === 1} stroke="var(--color-bloodPressure2)" strokeWidth={2.5} type="monotone" />
              </LineChart>
            </ChartContainer>
          </HealthChartSection>
        </section>

        <Card className={healthCardClassName}>
          <CardHeader className="px-0 md:px-4">
            <CardTitle className="text-xl font-bold tracking-[0] text-white uppercase">
              Einträge
            </CardTitle>
          </CardHeader>
          <CardContent className="px-0 pb-2">
            <Table className="block min-w-0 text-white md:table md:min-w-[1180px]">
              <TableHeader className="hidden md:table-header-group">
                <TableRow className="border-white/10 hover:bg-transparent">
                  <TableHead className="px-4 text-white/45">Datum</TableHead>
                  <TableHead className="text-right text-white/45">Blutdruck 1</TableHead>
                  <TableHead className="text-right text-white/45">Blutdruck 2</TableHead>
                  <TableHead className="text-right text-white/45">Bauchumfang (cm)</TableHead>
                  <TableHead className="text-right text-white/45">Gewicht (kg)</TableHead>
                  <TableHead className="text-right text-white/45">Fettgehalt (%)</TableHead>
                  <TableHead className="text-right text-white/45">Muskelmasse (kg)</TableHead>
                  <TableHead className="w-10 pr-4 text-right text-white/45" />
                </TableRow>
              </TableHeader>
              <TableBody className="flex flex-col gap-2 px-0 md:table-row-group">
                {newestFirst.map((entry) => (
                  <TableRow
                    key={entry.id ?? `withings-${entry.date}`}
                    className="relative grid cursor-pointer grid-cols-2 gap-3 rounded-lg bg-white/[0.04] p-3 hover:bg-white/[0.055] focus-visible:bg-white/[0.06] focus-visible:outline-none md:table-row md:rounded-none md:bg-transparent md:p-0"
                    onClick={() => setEditingEntry(entry)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault()
                        setEditingEntry(entry)
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <TableCell className="col-span-2 p-0 pr-10 font-medium text-white md:table-cell md:px-4 md:py-2">{formatDate(entry.date)}</TableCell>
                    <MetricCell label="Blutdruck 1" unit="mmHg" value={entry.bloodPressure1} />
                    <MetricCell label="Blutdruck 2" unit="mmHg" value={entry.bloodPressure2} />
                    <MetricCell label="Bauchumfang" unit="cm" value={entry.waistCm} />
                    <MetricCell label="Gewicht" unit="kg" value={entry.weightKg} />
                    <MetricCell label="Fettgehalt" unit="%" value={entry.bodyFatPercent} />
                    <MetricCell label="Muskelmasse" unit="kg" value={entry.muscleMassKg} />
                    <TableCell
                      className="absolute top-2 right-2 p-0 text-right md:static md:table-cell md:p-2 md:pr-4"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      {entry.id === null ? null : <DeleteHealthEntryDialog entry={entry} />}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
          <HealthEntryDialog
            entries={entries}
            entry={editingEntry}
            key={editingEntry?.id ?? "health-entry-editor"}
            onOpenChange={(open) => {
              if (!open) setEditingEntry(null)
            }}
            open={Boolean(editingEntry)}
          />
        </Card>
      </div>
    </DashboardFrame>
  )
}

const phaseColors: Record<FitnessPhase, string> = {
  gain: "#45c456", recovery: "#8bc7ff", neutral: "#a1a1aa", workout: "#f5c778", lose: "#fb7185",
}
const fitnessTimeFormatter = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", hour: "2-digit", minute: "2-digit" })
const fitnessModes = [
  { label: "Punkte", shortLabel: "Punkte", value: "points" },
  { label: "Puls", shortLabel: "Puls", value: "bpm" },
  { label: "Trend", shortLabel: "Trend", value: "trend" },
] as const
const phases = Object.keys(phaseColors) as FitnessPhase[]

function FitnessChart({ week }: { week: ReturnType<typeof fitnessChartData> }) {
  const [mode, setMode] = useState<"points" | "bpm" | "trend">("points")
  const [trendRange, setTrendRange] = useState<ChartRange>("1w")
  const trend = useMemo(() => filterChartRange(week.trend, trendRange, row => row.date), [week.trend, trendRange])
  const level = Math.floor((week.latestPoints ?? 0) / 100)
  const progress = (week.latestPoints ?? 0) - level * 100
  const data = useMemo(() => week.samples.flatMap((row, i, all) => {
    const next = all[i + 1]
    const value = mode === "bpm" ? row.bpm : row.points
    const colorKey = mode === "bpm" ? "zone" : "phase"
    const colorPhase = row[colorKey]
    const nextPhase = next?.[colorKey]
    const sample = { ...row, value, colorPhase, isolated: !next?.phase && !all[i - 1]?.phase }
    if (!colorPhase) return [sample]
    const point = { ...sample, [colorPhase]: value }
    // At a change, end one area and start the next at the same coordinate.
    return nextPhase && nextPhase !== colorPhase ? [point, { ...sample, [nextPhase]: value }] : [point]
  }), [week.samples, mode])
  const maxBpm = week.maxBpmByDay[6]
  const birthday = week.dates.find((_, i) => i > 0 && week.maxBpmByDay[i] !== week.maxBpmByDay[i - 1])
  const change = birthday ? zurichDayStart(birthday) : 0
  const thresholdPeriods = change > week.start && change < week.end
    ? [[week.start, change, week.maxBpmByDay[0]], [change, week.end, maxBpm]]
    : [[week.start, week.end, maxBpm]]
  return (
    <HealthChartSection title={<span className="flex flex-wrap items-center gap-x-4 gap-y-2">
      Fitness-Level
      {week.latestPoints !== null && <span className="flex items-center gap-2 text-sm font-medium tabular-nums"
        title={`Level ${level} · ${decimalFormatter.format(progress)} von 100 Punkten`}>
        <span>{level}</span>
        <Progress className="h-2 w-20 bg-white/15 sm:w-28" value={progress}
          aria-label={`Fortschritt von Level ${level} zu Level ${level + 1}`}
          getValueLabel={() => `${decimalFormatter.format(progress)} von 100 Punkten`} />
        <span className="text-white/60">{level + 1}</span>
      </span>}
    </span>} action={<div className="flex flex-wrap items-center justify-end gap-2">
      <DataRangeToggle ariaLabel="Fitnessanzeige" options={[...fitnessModes]} range={mode} onRangeChange={setMode} />
      {mode === "trend" && <DataRangeToggle ariaLabel="Trendzeitraum" options={chartRangeOptions} range={trendRange} onRangeChange={setTrendRange} />}
    </div>}>
      {(mode === "trend" ? !trend.some(row => row.pointsPerDay !== null) : !data.length) ? (
        <div className={cn(dashboardChartClassName, "grid place-items-center text-center text-sm text-white/50")}>
          {mode === "trend" ? "Keine Tageswerte in diesem Zeitraum." : `Keine Pulsmessungen in den letzten ${fitnessChartHours} Stunden.`}
        </div>
      ) : (
        <ChartContainer className={dashboardChartClassName} config={{ pointsPerDay: { label: "Trainingspunkte / Tag", color: "#8bc7ff" } }}>
          {mode === "trend" ? (
            <LineChart accessibilityLayer data={trend} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
              <XAxis dataKey="date" tickFormatter={formatChartDate} axisLine={false} tickLine={false} />
              <YAxis width={40} axisLine={false} tickLine={false} />
              <ChartTooltip content={<ChartTooltipContent labelFormatter={formatChartDate} />} />
              <Line dataKey="pointsPerDay" stroke="#8bc7ff" strokeWidth={2.5} dot={{ r: 2 }} isAnimationActive={false} />
            </LineChart>
          ) : (
            <AreaChart accessibilityLayer data={data} margin={{ top: 12, right: 12, bottom: 4, left: 0 }}>
              <defs>
                {phases.map(phase => (
                  <linearGradient key={phase} id={`fitness-fill-${phase}`} x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={phaseColors[phase]} stopOpacity={0.38} />
                    <stop offset="100%" stopColor={phaseColors[phase]} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
              <XAxis dataKey="at" type="number" scale="time" domain={[week.start, week.end]} minTickGap={32}
                ticks={Array.from({ length: 5 }, (_, i) => week.start + i * (week.end - week.start) / 4)}
                tickFormatter={v => fitnessTimeFormatter.format(v)} axisLine={false} tickLine={false} tickMargin={10} />
              <YAxis width={40} domain={mode === "bpm" ? [0, 220] : ["auto", "auto"]}
                allowDataOverflow={mode === "bpm"} ticks={mode === "bpm" ? [0, 55, 110, 165, 220] : undefined}
                axisLine={false} tickLine={false} allowDecimals={false} />
              {mode === "bpm" && [0.35, 0.6].flatMap(fraction =>
                thresholdPeriods.map(([from, to, max]) =>
                  <ReferenceLine key={from + "-" + fraction} segment={[{ x: from, y: max * fraction }, { x: to, y: max * fraction }]}
                    stroke={fraction < 0.5 ? phaseColors.recovery : phaseColors.gain} strokeDasharray="5 4" />
                )
              )}
              <ChartTooltip cursor={{ stroke: "rgba(255,255,255,.18)" }} content={({ active, payload }) => {
                const row = payload?.[0]?.payload as (typeof data)[number] | undefined
                if (!active || !row?.phase || row.bpm === null || row.points === null) return null
                const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(row.at)
                const max = week.maxBpmByDay[week.dates.indexOf(date)]
                return <div className="rounded-lg border border-white/10 bg-background/95 px-3 py-2 text-xs leading-5">
                  <div>{dateTimeFormatter.format(row.at)}</div>
                  <strong style={{ color: phaseColors[row.phase] }}>{phaseLabels[row.phase]}</strong>
                  <div>Level {Math.floor(row.points / 100)} · {decimalFormatter.format(row.points)} Punkte</div>
                  <div>{decimalFormatter.format(row.bpm)} bpm · {Math.round(row.bpm / max * 100)} % HFmax</div>
                  {mode === "bpm" && <div>Pulszone {phaseLabels[row.zone!]}</div>}
                </div>
              }} />
              {phases.map(phase => (
                <Area key={phase} dataKey={phase} type="linear" stroke={phaseColors[phase]} strokeWidth={1.5}
                  fill={`url(#fitness-fill-${phase})`} fillOpacity={1} dot={false} activeDot={false} isAnimationActive={false} />
              ))}
              {data.filter(row => row.isolated && row.value !== null && row.phase).map(row =>
                <ReferenceDot key={row.at} x={row.at} y={row.value!} r={2.5} stroke="none" fill={phaseColors[row.colorPhase!]} />
              )}
            </AreaChart>
          )}
        </ChartContainer>
      )}
    </HealthChartSection>
  )
}

function SingleMetricChart({
  entries,
  goal,
  metric,
}: {
  entries: HealthEntryView[]
  goal: number | null
  metric: SingleMetricDefinition
}) {
  const config = {
    [metric.key]: { label: metric.title, color: metric.color },
  } satisfies ChartConfig
  const gradientId = `${metric.key}-fill`
  const scale = chartScale([
    ...entries.map((entry) => entry[metric.key]),
    goal,
  ])

  return (
    <ChartContainer config={config} className={dashboardChartClassName}>
      <AreaChart accessibilityLayer data={entries} margin={{ top: 12, right: 8, bottom: 4, left: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="5%" stopColor={`var(--color-${metric.key})`} stopOpacity={0.42} />
            <stop offset="95%" stopColor={`var(--color-${metric.key})`} stopOpacity={0.06} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
        <XAxis axisLine={false} dataKey="date" minTickGap={32} tickFormatter={formatChartDate} tickLine={false} tickMargin={10} />
        <YAxis
          allowDecimals={false}
          axisLine={false}
          domain={scale.domain}
          tickLine={false}
          width={40}
        />
        <ChartTooltip
          cursor={{ stroke: "rgba(255,255,255,0.18)", strokeWidth: 1 }}
          content={<ChartTooltipContent className="border-white/10 bg-background/95" indicator="line" labelFormatter={formatChartDate} />}
        />
        {goal !== null ? <GoalLine color="#ef4444" value={goal} /> : null}
        <Area
          connectNulls
          dataKey={metric.key}
          dot={entries.filter(e => e[metric.key] !== null).length === 1}
          fill={`url(#${gradientId})`}
          fillOpacity={1}
          stroke={`var(--color-${metric.key})`}
          strokeWidth={2.5}
          type="monotone"
        />
      </AreaChart>
    </ChartContainer>
  )
}

function DailySleepChartCard({
  entries,
  dates,
  onRangeChange,
  range,
}: {
  dates: string[]
  entries: DailySleepPoint[]
  onRangeChange: (range: ChartRange) => void
  range: ChartRange
}) {
  const chartEntries = range === "1w"
    ? dates.map(date => ({ date, sleepIndex: entries.find(row => row.date === date)?.sleepIndex ?? null }))
    : filterChartRange(entries, range, entry => entry.date)
  const scale = chartScale(chartEntries.map((entry) => entry.sleepIndex))

  return (
    <HealthChartSection
      action={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <ChangeValue value={rangeChange(chartEntries, (entry) => entry.sleepIndex)} />
          <DataRangeToggle
            ariaLabel="Schlafindexzeitraum"
            onRangeChange={onRangeChange}
            options={chartRangeOptions}
            range={range}
          />
        </div>
      }
      title="Schlafindex"
    >
      {chartEntries.some(row => row.sleepIndex !== null) ? (
        <ChartContainer config={sleepChartConfig} className={dashboardChartClassName}>
          <AreaChart accessibilityLayer data={chartEntries} margin={{ top: 12, right: 8, bottom: 4, left: 0 }}>
            <defs>
              <linearGradient id="sleep-index-fill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="5%" stopColor="var(--color-sleepIndex)" stopOpacity={0.42} />
                <stop offset="95%" stopColor="var(--color-sleepIndex)" stopOpacity={0.06} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(255,255,255,0.08)" vertical={false} />
            <XAxis
              axisLine={false}
              dataKey="date"
              minTickGap={32}
              tickFormatter={formatChartAxisDate}
              tickLine={false}
              tickMargin={10}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              domain={scale.domain}
              tickLine={false}
              width={40}
            />
            <ChartTooltip
              cursor={{ stroke: "rgba(255,255,255,0.18)", strokeWidth: 1 }}
              content={(
                <ChartTooltipContent
                  className="border-white/10 bg-background/95"
                  indicator="line"
                  labelFormatter={formatStepsTooltip}
                />
              )}
            />
            <Area
              connectNulls
              dataKey="sleepIndex"
              dot={chartEntries.filter(e => e.sleepIndex !== null).length === 1}
              fill="url(#sleep-index-fill)"
              fillOpacity={1}
              stroke="var(--color-sleepIndex)"
              strokeWidth={2.5}
              type="monotone"
            />
          </AreaChart>
        </ChartContainer>
      ) : (
        <div className={`${dashboardChartClassName} grid place-items-center border border-dashed border-white/10 text-center text-white/50`}>
          Noch keine Schlafdaten für diesen Zeitraum vorhanden.
        </div>
      )}
    </HealthChartSection>
  )
}

function DataRangeToggle<T extends string>({
  ariaLabel,
  onRangeChange,
  options,
  range,
}: {
  ariaLabel: string
  onRangeChange: (range: T) => void
  options: Array<{ label: string; shortLabel: string; value: T }>
  range: T
}) {
  return (
    <ToggleGroup
      aria-label={ariaLabel}
      onValueChange={(value) => {
        if (value) onRangeChange(value as T)
      }}
      size="lg"
      spacing={0}
      type="single"
      value={range}
      variant="outline"
    >
      {options.map((option) => (
        <ToggleGroupItem
          aria-label={option.label}
          className="h-11 px-4 text-sm"
          key={option.value}
          value={option.value}
        >
          <span className="sm:hidden">{option.shortLabel}</span>
          <span className="hidden sm:inline">{option.label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function ChangeValue({ value }: { value: number | null }) {
  return (
    <span className="min-w-12 text-right text-sm font-semibold tabular-nums text-white/65">
      {value === null ? "–" : `${value > 0 ? "+" : ""}${decimalFormatter.format(value)}`}
    </span>
  )
}

function HealthApiActions({
  googleHealthResult,
  googleHealthStatus,
  googleHealthSyncMessage,
  googleHealthSyncState,
  withingsResult,
  withingsStatus,
  withingsSyncMessage,
  withingsSyncState,
}: {
  googleHealthResult?: string
  googleHealthStatus: GoogleHealthStatus
  googleHealthSyncMessage: string | null
  googleHealthSyncState: HealthSyncState
  withingsResult?: string
  withingsStatus: WithingsStatus
  withingsSyncMessage: string | null
  withingsSyncState: HealthSyncState
}) {
  const googleResultError = googleHealthResultIsError(googleHealthResult)
  const withingsResultError = withingsResultIsError(withingsResult)
  const googleMessage = googleResultError
    ? googleHealthResultMessage(googleHealthResult)!
    : googleHealthStatus.state === "scope_update_required" ? googleHealthStatusMessage(googleHealthStatus)
    : googleHealthSyncMessage
      ?? googleHealthResultMessage(googleHealthResult)
      ?? googleHealthStatusMessage(googleHealthStatus)
  const withingsMessage = withingsResultError
    ? withingsResultMessage(withingsResult)!
    : withingsSyncMessage
      ?? withingsResultMessage(withingsResult)
      ?? withingsStatusMessage(withingsStatus)

  return (
    <>
      <HealthApiButton
        disclosure={{
          description: "myDashboard liest Minutenpuls, Schritte, verbrannte Kalorien und Schlafintervalle aus Google Health. Die Daten werden nur für Michael Repolusks persönliche Verlaufsdarstellung in der privaten Dashboard-Datenbank gespeichert, nicht verkauft und nicht für Werbung verwendet.",
          title: "Google Health verbinden?",
        }}
        healthy={
          googleHealthStatus.state === "connected"
          && googleHealthSyncState !== "error"
          && !googleResultError
        }
        href="/myDashboard/google-health/connect"
        icon={<SiGoogle aria-hidden="true" data-icon="inline-start" />}
        label={`Google Health: ${googleMessage}`}
      />
      <HealthApiButton
        healthy={
          withingsStatus.state === "connected"
          && withingsSyncState !== "error"
          && !withingsResultError
        }
        href="/myDashboard/withings/connect"
        icon={<Scale aria-hidden="true" data-icon="inline-start" />}
        label={`Withings: ${withingsMessage}`}
      />
    </>
  )
}

function HealthApiButton({
  disclosure,
  healthy,
  href,
  icon,
  label,
}: {
  disclosure?: { description: string; title: string }
  healthy: boolean
  href: string
  icon: ReactNode
  label: string
}) {
  const buttonClassName = cn(
    "size-10 p-0 text-black hover:text-black sm:size-9",
    healthy
      ? "bg-primary hover:bg-primary/80"
      : "bg-destructive hover:bg-destructive/80"
  )

  if (disclosure) {
    return (
      <AlertDialog>
        <Tooltip>
          <TooltipTrigger asChild>
            <AlertDialogTrigger asChild>
              <Button aria-label={label} className={buttonClassName}>
                {icon}
              </Button>
            </AlertDialogTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={8}>
            {label}
          </TooltipContent>
        </Tooltip>
        <AlertDialogContent className="border-white/10 bg-black text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>{disclosure.title}</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              {disclosure.description}{" "}
              <a className="text-primary underline-offset-4 hover:underline" href="/datenschutz">
                Datenschutz ansehen
              </a>
              .
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel variant="outline">Abbrechen</AlertDialogCancel>
            <AlertDialogAction asChild>
              <a href={href}>Weiter zu Google</a>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    )
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          asChild
          className={buttonClassName}
        >
          <a aria-label={label} href={href}>
            {icon}
          </a>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

function GoalLine({ color, value }: { color: string; value: number }) {
  return (
    <ReferenceLine
      ifOverflow="extendDomain"
      stroke={color}
      strokeDasharray="7 6"
      strokeOpacity={0.9}
      strokeWidth={1.5}
      y={value}
    />
  )
}

function HealthChartSection({
  action,
  children,
  title,
}: {
  action: ReactNode
  children: ReactNode
  title: ReactNode
}) {
  return (
    <section className="w-full">
      <Card className={healthCardClassName}>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-0 md:px-4">
          <CardTitle className="min-w-0 text-xl font-bold tracking-[0] text-white uppercase">
            {title}
          </CardTitle>
          <div className="ml-auto max-w-full min-w-0">{action}</div>
        </CardHeader>
        <CardContent className="px-0 md:px-4">
          {children}
        </CardContent>
      </Card>
    </section>
  )
}

export function HealthEntryDialog({
  entries,
  entry = null,
  onOpenChange,
  open: controlledOpen,
}: {
  entries: HealthEntryView[]
  entry?: HealthEntryView | null
  onOpenChange?: (open: boolean) => void
  open?: boolean
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const [date, setDate] = useState(entry?.date ?? todayInputValue())
  const dialogContentRef = useRef<HTMLDivElement>(null)
  const open = controlledOpen ?? uncontrolledOpen
  const setOpen = onOpenChange ?? setUncontrolledOpen
  const selectedEntry = entries.find((candidate) => candidate.date === date)

  useEffect(() => {
    const dialogContent = dialogContentRef.current
    const viewport = window.visualViewport

    if (!open || !dialogContent || !viewport) return
    const visibleDialog = dialogContent
    const visibleViewport = viewport

    function fitDialogToVisibleViewport() {
      visibleDialog.style.top = `${visibleViewport.offsetTop + visibleViewport.height / 2}px`
      visibleDialog.style.maxHeight = `${Math.max(visibleViewport.height - 16, 0)}px`
    }

    fitDialogToVisibleViewport()
    visibleViewport.addEventListener("resize", fitDialogToVisibleViewport)
    visibleViewport.addEventListener("scroll", fitDialogToVisibleViewport)

    return () => {
      visibleViewport.removeEventListener("resize", fitDialogToVisibleViewport)
      visibleViewport.removeEventListener("scroll", fitDialogToVisibleViewport)
    }
  }, [open])

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) setDate(entry?.date ?? todayInputValue())
    setOpen(nextOpen)
  }

  async function submitEntry(formData: FormData) {
    await createOrUpdateHealthEntryAction(formData)
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {controlledOpen === undefined ? (
        <DialogTrigger asChild>
          <Button>
            <Plus data-icon="inline-start" />
            Eintrag hinzufügen
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent
        className="max-h-[calc(100dvh-1rem)] max-w-md overflow-y-auto overscroll-y-contain border-0 bg-black text-white"
        ref={dialogContentRef}
      >
        <DialogHeader>
          <DialogTitle>{selectedEntry ? "Eintrag bearbeiten" : "Eintrag hinzufügen"}</DialogTitle>
          <DialogDescription>
            {selectedEntry
              ? "Blutdruck oder Bauchumfang ergänzen oder ändern. Gewicht, Fettgehalt und Muskelmasse kommen automatisch von Withings."
              : "Blutdruck oder Bauchumfang eintragen. Gewicht, Fettgehalt und Muskelmasse kommen automatisch von Withings."}
          </DialogDescription>
        </DialogHeader>
        <form action={submitEntry} className="flex flex-col gap-4" key={`${date}-${selectedEntry?.updatedAt ?? "new"}`}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="health-date">Datum</FieldLabel>
              <DashboardDatePicker id="health-date" name="date" value={date} onChange={setDate} />
            </Field>
            <HealthNumberField defaultValue={selectedEntry?.bloodPressure1} label="Blutdruck 1 (mmHg)" name="bloodPressure1" optional />
            <HealthNumberField defaultValue={selectedEntry?.bloodPressure2} label="Blutdruck 2 (mmHg)" name="bloodPressure2" optional />
            <HealthNumberField decimal defaultValue={selectedEntry?.waistCm} label="Bauchumfang (cm)" name="waistCm" optional />
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">Abbrechen</Button>
            </DialogClose>
            <Button type="submit">Speichern</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HealthGoalDialog({
  goals,
  metric,
  title,
}: {
  goals: HealthGoalsView
  metric: HealthGoalMetric
  title: string
}) {
  const [open, setOpen] = useState(false)
  const fields = goalFields(metric, goals)

  async function submitGoal(formData: FormData) {
    await updateHealthGoalsAction(formData)
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-11 px-4 text-sm" type="button" variant="outline">
          <Target data-icon="inline-start" />
          {goalButtonLabel(metric, goals)}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm border-white/10 bg-black text-white">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Zielwert ohne Datum speichern.</DialogDescription>
        </DialogHeader>
        <form action={submitGoal} className="flex flex-col gap-4">
          <input name="metric" type="hidden" value={metric} />
          <FieldGroup>
            {fields.map((field) => (
              <HealthNumberField
                decimal={field.decimal}
                defaultValue={field.value}
                id={`goal-${metric}-${field.name}`}
                key={field.name}
                label={field.label}
                name={field.name}
              />
            ))}
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">Abbrechen</Button>
            </DialogClose>
            <Button type="submit">Speichern</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function HealthNumberField({
  decimal = false,
  defaultValue,
  id,
  label,
  name,
  optional = false,
}: {
  decimal?: boolean
  defaultValue?: number | null
  id?: string
  label: string
  name: string
  optional?: boolean
}) {
  const inputId = id ?? name

  return (
    <Field>
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <Input
        className="h-auto min-h-10 px-4 py-2 text-base sm:min-h-9 sm:text-sm/5"
        defaultValue={defaultValue ?? undefined}
        id={inputId}
        inputMode={decimal ? "decimal" : "numeric"}
        min="0"
        name={name}
        pattern={decimal ? "\\d+([\\.,]\\d)?" : "\\d*"}
        required={!optional}
        step={decimal ? "0.1" : "1"}
        type="text"
      />
    </Field>
  )
}

function goalFields(metric: HealthGoalMetric, goals: HealthGoalsView) {
  if (metric === "bloodPressure") {
    return [
      { name: "bloodPressure1", label: "Blutdruck 1 (mmHg)", value: goals.bloodPressure1, decimal: false },
      { name: "bloodPressure2", label: "Blutdruck 2 (mmHg)", value: goals.bloodPressure2, decimal: false },
    ]
  }

  const fields = {
    waistCm: { label: "Bauchumfang (cm)", decimal: true },
    bodyFatPercent: { label: "Fettgehalt (%)", decimal: true },
    muscleMassKg: { label: "Muskelmasse (kg)", decimal: true },
    weightKg: { label: "Gewicht (kg)", decimal: true },
  } as const

  return [{ name: metric, value: goals[metric], ...fields[metric] }]
}

function goalButtonLabel(metric: HealthGoalMetric, goals: HealthGoalsView) {
  if (metric === "bloodPressure") {
    return goals.bloodPressure1 !== null && goals.bloodPressure2 !== null
      ? `Ziel ${goals.bloodPressure1} / ${goals.bloodPressure2}`
      : "Zielwert"
  }

  const units = { waistCm: "cm", bodyFatPercent: "%", muscleMassKg: "kg", weightKg: "kg" }
  const value = goals[metric]
  return value === null ? "Zielwert" : `Ziel ${decimalFormatter.format(value)} ${units[metric]}`
}

function MetricCell({
  label,
  unit,
  value,
}: {
  label: string
  unit: string
  value: number | null
}) {
  return (
    <TableCell
      className="grid gap-0.5 p-0 text-left text-white/70 tabular-nums before:text-[0.625rem] before:font-medium before:tracking-[0.08em] before:text-white/40 before:uppercase before:content-[attr(data-label)] md:table-cell md:p-2 md:text-right md:before:hidden"
      data-label={label}
    >
      <span>
        {value === null ? "–" : decimalFormatter.format(value)}
        {value === null ? null : <span className="text-white/40 md:hidden"> {unit}</span>}
      </span>
    </TableCell>
  )
}

function DeleteHealthEntryDialog({ entry }: { entry: HealthEntryView }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button aria-label={`Manuelle Werte vom ${formatDate(entry.date)} löschen`} size="icon" type="button" variant="ghost">
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="border-white/10 bg-black text-white">
        <AlertDialogHeader>
          <AlertDialogTitle>Manuelle Werte löschen?</AlertDialogTitle>
          <AlertDialogDescription>
            Die manuell eingetragenen Werte vom {formatDate(entry.date)} werden entfernt.
            Withings-Messwerte bleiben erhalten.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="outline">Abbrechen</AlertDialogCancel>
          <form action={deleteHealthEntryAction}>
            <input name="id" type="hidden" value={entry.id ?? ""} />
            <AlertDialogAction type="submit" variant="destructive">Löschen</AlertDialogAction>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function formatDate(value: string) {
  return formatDashboardDate(value)
}

function formatChartDate(value: ReactNode) {
  return formatDate(String(value))
}

function formatChartAxisDate(value: string) {
  return chartDateFormatter.format(new Date(value.includes("T") ? value : `${value}T00:00:00.000Z`))
}

function formatStepsTooltip(value: ReactNode) {
  return stepsTooltipFormatter.format(new Date(`${String(value)}T00:00:00.000Z`))
}

function googleHealthStatusMessage(status: GoogleHealthStatus) {
  if (status.state === "configuration_missing") {
    return `OAuth-Konfiguration fehlt: ${status.missing.join(", ")}.`
  }
  if (status.state === "not_connected") {
    return "Verbinde einmal dein Google-Konto, danach werden neue Messwerte beim Öffnen der Seite geladen."
  }
  if (status.state === "expired") {
    return "Die Google-Health-Freigabe ist abgelaufen und muss erneuert werden."
  }
  if (status.state === "scope_update_required") {
    return "Für Puls, Schritte, verbrannte Kalorien und Schlaf sind zusätzliche Google-Health-Freigaben nötig. Bitte einmal neu verbinden."
  }
  if (status.lastSyncedAt) {
    return `Zuletzt synchronisiert: ${dateTimeFormatter.format(new Date(status.lastSyncedAt))}.`
  }
  return "Google Health ist verbunden. Die erste Synchronisierung startet automatisch."
}

function googleHealthResultMessage(result?: string) {
  if (result === "connected") return "Google Health wurde verbunden. Die erste Synchronisierung startet automatisch."
  if (result === "denied") return "Der Zugriff auf Google Health wurde nicht freigegeben."
  if (result === "invalid_state") return "Die OAuth-Sicherheitsprüfung ist abgelaufen. Bitte die Verbindung erneut starten."
  if (result === "oauth_error") return "Google OAuth konnte nicht abgeschlossen werden. Bitte erneut versuchen."
  if (result === "configuration_missing") return "Die Google-Health-Umgebungsvariablen sind noch nicht vollständig gesetzt."
  return null
}

function googleHealthResultIsError(result?: string) {
  return Boolean(result && result !== "connected")
}

function withingsStatusMessage(status: WithingsStatus) {
  if (status.state === "configuration_missing") {
    return `OAuth-Konfiguration fehlt: ${status.missing.join(", ")}.`
  }
  if (status.state === "not_connected") {
    return "Verbinde einmal dein Withings-Konto. Gewicht, Fettgehalt und Muskelmasse werden danach automatisch geladen."
  }
  if (status.state === "expired") {
    return "Die Withings-Freigabe ist abgelaufen und muss erneuert werden."
  }
  if (status.state === "scope_update_required") {
    return "Withings braucht die Freigabe für Körpermessungen. Bitte einmal neu verbinden."
  }
  if (status.lastSyncedAt) {
    return `Zuletzt synchronisiert: ${dateTimeFormatter.format(new Date(status.lastSyncedAt))}.`
  }
  return "Withings ist verbunden. Die erste Synchronisierung startet automatisch."
}

function withingsResultMessage(result?: string) {
  if (result === "connected") return "Withings wurde verbunden. Die erste Synchronisierung startet automatisch."
  if (result === "denied") return "Der Zugriff auf Withings wurde nicht freigegeben."
  if (result === "invalid_state") return "Die OAuth-Sicherheitsprüfung ist abgelaufen. Bitte die Verbindung erneut starten."
  if (result === "oauth_error") return "Withings OAuth konnte nicht abgeschlossen werden. Bitte erneut versuchen."
  if (result === "configuration_missing") return "Die Withings-Umgebungsvariablen sind noch nicht vollständig gesetzt."
  return null
}

function withingsResultIsError(result?: string) {
  return Boolean(result && result !== "connected")
}

function rangeChange<T>(entries: T[], valueForEntry: (entry: T) => number | null) {
  const values = entries.flatMap((entry) => {
    const value = valueForEntry(entry)
    return value === null ? [] : [value]
  })
  return values.length >= 2 ? values.at(-1)! - values[0] : null
}

function chartScale(values: Array<number | null | undefined>) {
  const numbers = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value))

  if (numbers.length === 0) {
    return { domain: [0, 1] as [number, number] }
  }

  const minimum = Math.max(0, Math.floor(Math.min(...numbers) * 0.98))
  const calculatedMaximum = Math.ceil(Math.max(...numbers) * 1.02)
  const maximum = calculatedMaximum > minimum ? calculatedMaximum : minimum + 1

  return { domain: [minimum, maximum] as [number, number] }
}
