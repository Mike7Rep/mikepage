import type { ReactNode } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function KpiCard({
  icon,
  muted = false,
  title,
  tone = 0,
  value,
}: {
  icon?: ReactNode
  muted?: boolean
  title: string
  tone?: number
  value: string
}) {
  return (
    <Card size="sm">
      <CardHeader className="flex items-center justify-between">
        <CardTitle>{title}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent className="mt-auto">
        <div
          className={cn(
            "text-[clamp(0.95rem,10cqw,2.1rem)] leading-tight font-semibold tracking-tight tabular-nums",
            muted ? "text-white/45" : tone === 0 ? "text-white" : tone > 0 ? "text-[#76e3b2]" : "text-[#ff96b6]"
          )}
        >
          {value}
        </div>
      </CardContent>
    </Card>
  )
}
