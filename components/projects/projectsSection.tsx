import Image from "next/image"
import { ArrowUpRight, GraduationCap, ScrollText } from "lucide-react"
import ProjectStreet from "./ProjectStreet"
import stops from "./sirego-projects.json"
import "./street.css"

export default function ProjectsSection() {
  return <section id="projekte" aria-labelledby="street-title">
    <h2 id="street-title" className="mx-auto max-w-7xl px-5 pb-10 pt-16 text-4xl font-bold sm:px-8 sm:text-5xl">Projekte &amp; Meilensteine</h2>
    <ProjectStreet stops={stops}>
      {stops.map(stop => <article className="street-stop" key={stop.id}>
        <div className="street-still" data-monitor={stop.image?.startsWith("/images/projects/screens/") || undefined} aria-hidden="true">
          {stop.image
            ? <Image src={stop.image} alt="" width={720} height={480} sizes="(max-width: 650px) 50vw, 43vw" />
            : stop.id.startsWith("cas-") ? <ScrollText /> : <GraduationCap />}
        </div>
        <h3><a href={stop.href}>{stop.title}<span className="sr-only">, {stop.year}</span><ArrowUpRight aria-hidden="true" /></a></h3>
      </article>)}
    </ProjectStreet>
  </section>
}
