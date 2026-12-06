"use client"

import {Button} from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Briefcase, FileText, FolderKanban, GraduationCap, Mail, Menu, PackageOpen } from "lucide-react"

const navLinks = [
  { href: "/bildung", label: "Bildung", icon: GraduationCap },
  { href: "/berufe", label: "Beruf", icon: Briefcase },
  { href: "/#angebot", label: "Angebot", icon: PackageOpen },
  { href: "/projekte", label: "Projekte", icon: FolderKanban },
  { href: "/cv", label: "CV", icon: FileText },
]

export default function Navigation() {
  const styleLink = "text-sm uppercase tracking-[0.08em] text-white/60 transition-colors hover:text-white"

  const pathname = usePathname()
  const home = pathname === "/"
  const links = home ? navLinks.map(item => item.href === "/projekte" ? { ...item, href: "/#projekte" } : item) : navLinks

  if (pathname.includes("print") || pathname.startsWith("/myDashboard")) {
    return null
  }

  return (
    <nav aria-label="Hauptnavigation" data-home={home || undefined} className="public-theme fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-black/40 px-6 py-6 backdrop-blur-xl md:px-12">

      <div className="relative flex items-center">

        {/* LEFT */}
        <Link
          href="/"
          aria-label="Michael Repolusk – Startseite"
          className="nav-name max-w-36 truncate text-sm font-bold tracking-[0] uppercase sm:max-w-none sm:text-xl">
          {home ? <><span className="sm:hidden">M.R.</span><span className="hidden sm:inline">Michael Repolusk</span></> : "Michael Repolusk"}
        </Link>

        {/* CENTER */}
        <div className="absolute left-1/2 hidden -translate-x-1/2 gap-6 lg:flex xl:gap-10">
          {links.map((item) => (
            <a key={item.href} href={item.href} className={styleLink}>
              {item.label}
            </a>
          ))}
        </div>

        {/* RIGHT */}
        <div className="ml-auto flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="text-white/75 hover:bg-white/10 hover:text-white lg:hidden" aria-label="Navigation öffnen">
                <Menu />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 border-white/10 bg-black text-white">
              <DropdownMenuGroup>
                {links.map((item) => {
                  const Icon = item.icon

                  return (
                    <DropdownMenuItem key={item.href} asChild className="focus:bg-white/10 focus:text-white">
                      <a href={item.href}>
                        <Icon />
                        {item.label}
                      </a>
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button asChild className="email-cta">
            <Link href={"mailto:michael.repolusk@sirego.ch?subject=Anfrage"} aria-label="Kontakt">
              <Mail data-icon="inline-start" />
              <span>Kontakt</span>
            </Link>
          </Button>
        </div>

      </div>

    </nav>
  )
}
