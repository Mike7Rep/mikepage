import { connection } from "next/server"
import { Suspense } from "react"

import { getDashboardSessionStatus } from "@/lib/dashboard-auth"
import { prisma } from "@/lib/prisma"
import { CashFlowContent } from "../_components/cashflow-content"
import { DashboardError } from "../_components/dashboard-error"
import { DashboardLoadingFrame } from "../_components/dashboard-loading-frame"
import { LoginPanel } from "../_components/login-panel"

export const metadata = {
  title: "CashFlow | myDashboard",
  robots: { index: false, follow: false },
}

export default function CashFlowPage() {
  return (
    <Suspense fallback={<DashboardLoadingFrame activeSection="cashflow" />}>
      <CashFlowData />
    </Suspense>
  )
}

async function CashFlowData() {
  await connection()
  const status = await getDashboardSessionStatus()
  if (status !== "authenticated") {
    return <LoginPanel nextPath="/myDashboard/cashflow" loginError={status === "unavailable" ? "unavailable" : undefined} />
  }

  const rows = await prisma.cashFlowMonth.findMany({
    where: { partial: false },
    orderBy: { month: "asc" },
  }).catch(() => null)
  if (!rows) {
    return <DashboardError title="CashFlow konnte nicht geladen werden" help="Bitte versuche es später erneut." />
  }

  const currentMonth = new Intl.DateTimeFormat("sv-SE", {
    year: "numeric", month: "2-digit", timeZone: "Europe/Zurich",
  }).format(new Date())
  const entries = rows.map(row => ({
    ...row, incomeRappen: Number(row.incomeRappen), expensesRappen: Number(row.expensesRappen),
  }))
  return <CashFlowContent entries={entries} currentMonth={currentMonth} />
}
