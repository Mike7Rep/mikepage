"use client"

import { useEffect, useRef } from "react"
import Image from "next/image"
import { ArrowLeft, ArrowRight, Mail } from "lucide-react"
import { Card } from "@/components/ui/card"
import { contact } from "@/lib/profile-data"

const offers = [
  ["koordination", "BIM Koordination", "Ich führe Fachmodelle zusammen, prüfe Schnittstellen und koordiniere Kollisionen für einen abgestimmten Planungsstand."],
  ["management", "BIM Manager", "Ich strukturiere BIM-Prozesse, definiere Modellanforderungen und begleite die Zusammenarbeit über alle Projektphasen."],
  ["ausfuehrung", "Ausführungsplanung HKLS", "Ich erstelle präzise Modelle und Ausführungspläne für Heizung, Kälte, Lüftung und Sanitär – abgestimmt auf die Montage."],
  ["aussparungen", "Aussparungsplanung", "Ich plane und koordiniere Durchbrüche und Aussparungen zwischen Gebäudetechnik, Architektur und Tragwerk."],
  ["isometrien", "Isometrie Erstellung", "Ich erstelle übersichtliche Rohrleitungsisometrien als Grundlage für Vorfertigung, Materialermittlung und Montage."],
  ["projektleitung", "Projektleitung HKLS Projekte", "Ich begleite Gebäudetechnikprojekte, koordiniere die Beteiligten und behalte Qualität, Termine und Kosten im Blick."],
]

export default function OfferCarousel() {
  const section = useRef<HTMLElement>(null)

  useEffect(() => {
    const root = section.current!
    const stage = root.querySelector<HTMLElement>(".offer-stage")!
    const rail = root.querySelector<HTMLElement>(".offer-rail")!
    const [prev, next] = root.querySelectorAll<HTMLButtonElement>("button")
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let travel = 0, inset = 0, pinned = false, lastX = 0, frame = 0

    function buttons() {
      prev.disabled = rail.scrollLeft < 2
      next.disabled = rail.scrollLeft >= travel - 2
    }
    function sync() {
      frame = 0
      if (pinned) {
        const x = Math.min(travel, Math.max(0, inset - root.getBoundingClientRect().top))
        rail.scrollLeft = x
        lastX = rail.scrollLeft
      }
      buttons()
    }
    function queue() {
      if (pinned && !frame) frame = requestAnimationFrame(sync)
    }
    function measure() {
      travel = Math.max(0, rail.scrollWidth - rail.clientWidth)
      inset = parseFloat(getComputedStyle(stage).top)
      pinned = travel > 0 && !motion.matches && stage.offsetHeight + inset <= window.innerHeight + 1
      root.toggleAttribute("data-pinned", pinned)
      root.style.setProperty("--travel", pinned ? travel + "px" : "0px")
      sync()
    }
    function goTo(x: number, behavior: ScrollBehavior) {
      if (pinned) window.scrollBy({ top: root.getBoundingClientRect().top - inset + x, behavior })
      else rail.scrollTo({ left: x, behavior })
    }
    function step(event: Event) {
      const forward = event.currentTarget === next
      const cards = Array.from(rail.children, card => (card as HTMLElement).offsetLeft)
      const positions = cards.map(x => Math.min(travel, x - cards[0]))
      const x = forward ? positions.find(x => x > rail.scrollLeft + 2) : positions.reverse().find(x => x < rail.scrollLeft - 2)
      goTo(x ?? (forward ? travel : 0), motion.matches ? "instant" : "smooth")
    }
    function railScroll() {
      buttons()
      // Horizontal swipes and keyboard focus also advance the page through the pinned section.
      if (pinned && Math.abs(lastX - rail.scrollLeft) > 1) {
        const top = root.getBoundingClientRect().top
        if (top <= inset + 1 && top >= inset - travel - 1) goTo(rail.scrollLeft, "instant")
      }
    }
    function revealFocusedCard(event: FocusEvent) {
      const target = event.target
      if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return
      const card = target.closest<HTMLElement>(".offer-card")
      const first = rail.firstElementChild as HTMLElement
      if (!card) return
      const left = card.offsetLeft - rail.scrollLeft
      if (left < 0 || left + card.offsetWidth > rail.clientWidth) {
        goTo(Math.min(travel, card.offsetLeft - first.offsetLeft), "instant")
      }
    }
    const size = new ResizeObserver(measure)
    size.observe(stage)
    size.observe(rail)
    measure()
    window.addEventListener("scroll", queue, { passive: true })
    window.addEventListener("resize", measure)
    rail.addEventListener("scroll", railScroll, { passive: true })
    rail.addEventListener("focusin", revealFocusedCard)
    motion.addEventListener("change", measure)
    prev.addEventListener("click", step)
    next.addEventListener("click", step)
    return () => {
      size.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", queue)
      window.removeEventListener("resize", measure)
      rail.removeEventListener("scroll", railScroll)
      rail.removeEventListener("focusin", revealFocusedCard)
      motion.removeEventListener("change", measure)
      prev.removeEventListener("click", step)
      next.removeEventListener("click", step)
    }
  }, [])

  return <section id="angebot" ref={section} className="offer-section" aria-labelledby="offer-title">
    <div className="offer-stage">
      <div className="offer-heading">
        <h2 id="offer-title">Mein Angebot</h2>
        <div className="offer-controls">
          <button type="button" aria-label="Vorheriges Angebot" aria-controls="offer-rail" disabled><ArrowLeft /></button>
          <button type="button" aria-label="Nächstes Angebot" aria-controls="offer-rail"><ArrowRight /></button>
        </div>
      </div>
      <div id="offer-rail" className="offer-rail" role="list" aria-label="Leistungen">
        {offers.map(([image, title, description]) => <Card key={title} role="listitem" className="offer-card">
          <Image src={`/images/offers/${image}.webp`} alt="" width={880} height={500} sizes="(max-width: 600px) 82vw, (max-width: 1250px) 44vw, 510px" />
          <div className="offer-copy">
            <h3>{title}</h3>
            <p>{description}</p>
            <a className="email-cta" href={`mailto:${contact.email}?subject=${encodeURIComponent("Anfrage "+title)}`} aria-label={`Kontakt: ${title}`}><Mail aria-hidden="true" />Kontakt</a>
          </div>
        </Card>)}
      </div>
    </div>
  </section>
}
