import { getDashboardSessionStatus } from "@/lib/dashboard-auth"
import { phaseLabels, zurichDayStart } from "@/lib/fitness-score"
import { getDailySleepIndexSeries, getFitnessWeek } from "@/lib/google-health"
import { getHealthEntries } from "@/lib/health-data"

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" }
  const session = await getDashboardSessionStatus()
  if (session !== "authenticated") return new Response(null, { status: session === "unavailable" ? 503 : 401, headers })

  let end = new Date()
  const date = new URL(request.url).searchParams.get("bis")
  if (date !== null) {
    const utc = Date.parse(date)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== date ||
      zurichDayStart(date) > end.getTime() || end.getTime() - utc > 366 * 86_400_000) {
      return new Response("Ungültiges Enddatum.", { status: 400, headers })
    }
    const tomorrow = new Date(utc + 86_400_000).toISOString().slice(0, 10)
    // Last millisecond of the requested local date. All completed minutes belong to that week.
    end = new Date(Math.min(end.getTime(), zurichDayStart(tomorrow) - 1))
  }
  const [week, entries, sleep] = await Promise.all([getFitnessWeek(end), getHealthEntries(), getDailySleepIndexSeries()])
  const csv = ["Datum_Zuerich;Minute_UTC;Puls_bpm;HFmax_geschaetzt;Pulszone;Phase;Schlafintervall;GAIN_sofort;Erholungspunkte;Verlust;Gesamtpunkte;Erholung_rest_min;Workout_rest_min;Trainingspunkte_pro_Messtag_42T;Schlafindex_Tag;Gewicht_Tag_kg;Fett_Tag_Prozent;Muskelmasse_Tag_kg"]
  let i = 0
  for (const date of week.dates) {
    const body = entries.find(row => row.date === date)
    const summary = week.trend.find(row => row.date === date)
    const daily = [summary?.pointsPerDay, sleep.find(row => row.date === date)?.sleepIndex,
      body?.weightKg, body?.bodyFatPercent, body?.muscleMassKg]
    const first = i
    while (week.minutes[i]?.date === date) {
      const m = week.minutes[i++]
      const values = [date, new Date(m.at).toISOString(), m.bpm, m.maxBpm, phaseLabels[m.zone],
        phaseLabels[m.phase], Number(m.sleeping), m.gain, m.recovered, m.loss, m.points, m.recoveryMinutes, m.workoutMinutes,
        ...daily]
      csv.push(values.map(v => typeof v === "number" ? Number(v.toFixed(6)) : v).join(";"))
    }
    if (first === i) csv.push([date, ...Array(9).fill(""), summary?.closingPoints, "", "", ...daily].join(";"))
  }
  return new Response("\uFEFF" + csv.join("\r\n"), { headers: {
    ...headers, "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="Health-${week.dates[0]}_${week.dates[6]}.csv"`,
  } })
}
