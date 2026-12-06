import { Suspense } from "react"
import FeedbackSection from "@/components/site/feedback-section"
import Image from "next/image"

import Footer from "./Footer"
import HeroSection from "./HeroSection"
import StudioFilm from "./StudioFilm"
import OfferCarousel from "@/components/offer-carousel"
import ProjectsSection from "@/components/projects/projectsSection"

type QuoteItem = {
  author?: string
  portrait?: string
  quote: string
}

const quoteGroups = [
  [
    {
      quote: "Ich will nicht wissen, wie es nicht funktioniert, sondern was das beste Ergebnis wäre.",
    },
  ],
  [
    {
      quote:
        "Probleme können nicht mit der gleichen Denkweise gelöst werden, durch die sie entstanden sind.",
      author: "Albert Einstein zugeschrieben",
      portrait: "/image/quotes/einstein.jpg",
    },
    {
      quote: "Wenn ich 8h Zeit hätte, einen Baum zu fällen, würde ich 6h die Säge schärfen.",
      author: "Abraham Lincoln zugeschrieben",
      portrait: "/image/quotes/lincoln.png",
    },
    {
      quote: "Mit 20% Aufwand kann man bereits 80% des Ergebnisses erreichen.",
      author: "Vilfredo Pareto · Pareto-Prinzip",
      portrait: "/image/quotes/pareto.jpg",
    },
  ],
] satisfies readonly QuoteItem[][]

function QuoteDivider({ quotes }: { quotes: readonly QuoteItem[] }) {
  return (
    <section className="px-5 py-10 sm:px-8 md:py-16">
      <div className="mx-auto grid max-w-7xl gap-6">
        {quotes.map(({ quote, author, portrait }) => (
          <blockquote key={quote} tabIndex={portrait ? 0 : undefined} className="group relative isolate overflow-hidden px-5 py-10 text-center outline-offset-4 sm:px-12 sm:py-14">
            {portrait ? <>
              <div className="pointer-events-none absolute inset-0 m-auto size-40 sm:size-44 [mask-image:radial-gradient(ellipse_at_center,black_25%,transparent_72%)]"><Image src={portrait} alt="" fill sizes="176px" className="object-cover object-[center_30%] opacity-40 grayscale" /></div>
            </> : null}
            <p className="relative mx-auto max-w-4xl text-2xl font-semibold leading-tight text-white sm:text-3xl">
              &quot;{quote}&quot;
            </p>
            {author ? <cite className="relative mt-6 block text-xs font-semibold not-italic uppercase tracking-[0.14em] text-white/75 opacity-0 transition-opacity group-hover:opacity-100 group-focus:opacity-100 [@media(hover:none)]:opacity-100">{author}</cite> : null}
          </blockquote>
        ))}
      </div>
    </section>
  )
}

export default function Page() {
  return (
    <main className="home-page public-theme min-h-screen bg-black text-white">
      <HeroSection />

      <section id="vision" aria-labelledby="vision-title" className="studio-story">
        <StudioFilm />
        <div className="studio-copy">
          <h2 id="vision-title">Mensch und KI <span>eine perfekte Symbiose</span></h2>
          <p>
            Mit KI habe ich mich im Selbststudium zum Full-Stack-Entwickler weitergebildet.
            Daraus sind mehrere Tools entstanden, die Abläufe im Ingenieurbüro beschleunigen
            und ganze Arbeitsschritte überflüssig machen.
          </p>
        </div>
      </section>

      <QuoteDivider quotes={quoteGroups[0]} />

      <OfferCarousel />

      <QuoteDivider quotes={quoteGroups[1]} />

      <ProjectsSection />
      <Suspense fallback={null}><FeedbackSection /></Suspense>

      <Footer />
    </main>
  )
}
