"use client"

import { useEffect, useRef, type ReactNode } from "react"
import type { StreetScene, StreetStop } from "./streetScene"

export default function ProjectStreet({ stops, children }: { stops: StreetStop[]; children: ReactNode }) {
  const walk = useRef<HTMLDivElement>(null)
  const camera = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = walk.current!, host = camera.current!
    const firstStop = root.querySelector<HTMLElement>("article")!
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let scene: StreetScene | undefined
    let visible = false, active = true, loading = false, failed = false, frame = 0

    function stop() {
      cancelAnimationFrame(frame)
      frame = 0
      scene?.dispose()
      scene = undefined
      delete root.dataset.rendered
    }
    function fallback() {
      failed = true
      stop()
    }
    function draw() {
      frame = 0
      if (!scene || !visible || document.hidden) return
      const distance = -root.getBoundingClientRect().top / Math.max(1, firstStop.offsetHeight)
      try {
        scene.draw(Math.max(0, Math.min(stops.length - 1, distance)))
      } catch {
        fallback()
      }
    }
    function queue() {
      if (visible && scene && !frame && !document.hidden) frame = requestAnimationFrame(draw)
    }
    async function sync() {
      if (motion.matches) { stop(); return }
      if (!visible || document.hidden || failed || loading) return
      if (scene) { queue(); return }
      loading = true
      try {
        const { createStreetScene } = await import("./streetScene")
        if (!active || motion.matches || !visible) return
        scene = createStreetScene(host, stops, queue, fallback)
        root.dataset.rendered = ""
        draw()
      } catch {
        if (active) fallback()
      } finally {
        loading = false
      }
    }
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; void sync() })
    const size = new ResizeObserver(queue)
    observer.observe(root)
    size.observe(host)
    window.addEventListener("scroll", queue, {passive: true})
    document.addEventListener("visibilitychange", sync)
    motion.addEventListener("change", sync)
    return () => {
      active = false
      observer.disconnect()
      size.disconnect()
      window.removeEventListener("scroll", queue)
      document.removeEventListener("visibilitychange", sync)
      motion.removeEventListener("change", sync)
      stop()
    }
  }, [stops])

  return <div className="life-street" ref={walk}>
    <div className="street-layer" aria-hidden="true"><div className="street-camera" ref={camera} /></div>
    {children}
  </div>
}
