import { getDashboardSessionStatus } from "@/lib/dashboard-auth"
import { workoutMinutes, workoutThreshold, zurichDayStart } from "@/lib/fitness-score"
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
  const csv = ["Datum_Zuerich;Minute_UTC;Puls_bpm;Schlafintervall;Pulsschwelle_bpm;Level_Tagesstand;Hoechstlevel;Viertel;Ziel_min;Schlaf_noetig;Fensterende_UTC;Schlafindex_Tag;Gewicht_Tag_kg;Fett_Tag_Prozent;Muskelmasse_Tag_kg"]
  for (const { date, minutes, state } of week) {
    const body = entries.find(row => row.date === date)
    const daily = [
      workoutThreshold(date), state?.level, state?.bestLevel, state?.quarters,
      state && workoutMinutes(state.level), state && Number(state.needsSleepSince !== null),
      state?.windowEndsAt && new Date(state.windowEndsAt).toISOString(),
      sleep.find(row => row.date === date)?.sleepIndex, body?.weightKg, body?.bodyFatPercent, body?.muscleMassKg,
    ]
    if (!minutes.length) csv.push([date, "", "", "", ...daily].join(";"))
    for (const minute of minutes) {
      csv.push([date, new Date(minute.at).toISOString(), minute.bpm, Number(minute.sleeping), ...daily].join(";"))
    }
  }
  return new Response("\uFEFF" + csv.join("\r\n"), { headers: {
    ...headers, "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="Health-${week[0].date}_${week[6].date}.csv"`,
  } })
}
