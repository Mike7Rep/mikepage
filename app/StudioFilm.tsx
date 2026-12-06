"use client"

import { useEffect, useRef } from "react"

export default function StudioFilm() {
  const film = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = film.current
    if (!video) return

    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let visible = false
    const sync = () => {
      if (visible && !document.hidden && !motion.matches) {
        if (!video.hasAttribute("src")) video.src = "/image/studio-sunset.mp4"
        void video.play().catch(() => { /* The native poster covers blocked autoplay. */ })
        return
      }

      video.pause()
      if (motion.matches && video.hasAttribute("src")) {
        video.removeAttribute("src")
        video.load()
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .01
      sync()
    }, { threshold: .01 })
    observer.observe(video)
    document.addEventListener("visibilitychange", sync)
    motion.addEventListener("change", sync)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", sync)
      motion.removeEventListener("change", sync)
      video.pause()
    }
  }, [])

  return (
    <div className="studio-film" aria-hidden="true">
      <video ref={film} className="studio-scene" poster="/image/studio-sunset.webp"
        preload="none" muted loop playsInline disablePictureInPicture />
    </div>
  )
}
