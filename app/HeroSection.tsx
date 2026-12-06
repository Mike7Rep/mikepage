"use client"

import { useEffect, useRef } from "react"

// Coordinates follow the silhouette in the original 2731 × 4096 portrait.
const silhouette = "M385 2900 C325 2680 380 2410 510 2100 S800 1735 1000 1680 Q1240 1610 1100 1320 Q980 1080 1110 810 Q1190 500 1450 495 Q1775 480 1790 860 Q1870 1100 1770 1445 Q1750 1580 1870 1660 Q2240 1825 2260 2210"

const portraitShader = `#version 300 es
precision highp float;
uniform sampler2D portrait;
uniform vec4 camera;
uniform vec3 lowTone, midTone, highTone;
in vec2 viewPosition;
out vec4 color;

void main() {
  vec2 p = camera.xy + viewPosition * camera.zw;
  vec2 uv = p / vec2(2731., 4096.);
  vec4 person = texture(portrait, uv);
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) person.a = 0.;
  vec2 a = (p - vec2(800., 1000.)) / vec2(950., 1200.);
  vec2 b = (p - vec2(2180., 1560.)) / vec2(980., 1150.);
  vec3 studio = mix(lowTone, midTone, .45 + .35 * exp(-dot(a,a)) + .16 * exp(-dot(b,b)));
  float light = dot(person.rgb, vec3(.23,.66,.11));
  vec3 skin = mix(lowTone * .53, midTone * .92, smoothstep(.018,.62,light));
  skin = mix(skin, highTone, smoothstep(.25,.88,light) * .87);
  color = vec4(mix(studio, skin, person.a), 1.);
}`

// Shadow, midtone and highlight RGB triplets for each of the three studio colours.
const tones = [
  [.095,.012,.235, .66,.023,.87, 1,.42,.99],
  [.008,.029,.19, .025,.36,1, .31,.91,1],
  [.085,.074,.033, .88,.82,.09, 1,.99,.65],
]

function createPortraitRenderer(surface: HTMLCanvasElement, photo: HTMLImageElement) {
  const gl = surface.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false })
  if (!gl) return null
  const program = gl.createProgram()
  if (!program) return null
  const vertex = `#version 300 es
    out vec2 viewPosition;
    void main() {
      vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
      viewPosition = p * vec2(.5, -.5);
      gl_Position = vec4(p, 0., 1.);
    }`
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, portraitShader]] as const) {
    const shader = gl.createShader(type)
    if (!shader) { gl.deleteProgram(program); return null }
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null }
  gl.useProgram(program)
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo)
  if (gl.getError() !== gl.NO_ERROR) {
    gl.deleteTexture(texture)
    gl.deleteProgram(program)
    return null
  }
  const camera = gl.getUniformLocation(program, "camera")
  const lights = ["lowTone", "midTone", "highTone"].map(name => gl.getUniformLocation(program, name))
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path")
  path.setAttribute("d", silhouette)
  const length = path.getTotalLength()
  const contourPeriod = 35.5 + Math.random()
  const zoomPeriod = 42 + Math.random() * 3
  return {
    draw(seconds: number) {
      const travel = (1 - Math.cos(seconds * 2 * Math.PI / contourPeriod)) / 2
      const wide = (1 - Math.cos(seconds * 2 * Math.PI / zoomPeriod)) / 2
      const focus = path.getPointAtLength(travel * length)
      const width = 995 * (6460 / 995) ** wide
      const aspect = surface.width / surface.height
      gl.viewport(0, 0, surface.width, surface.height)
      gl.uniform4f(camera, focus.x + (1305 - focus.x) * wide, focus.y + (1900 - focus.y) * wide,
        width * Math.min(1, aspect / 1.5), width * Math.min(1 / aspect, 1 / 1.5))
      const index = Math.floor(seconds / 3) % tones.length
      const from = tones[index], to = tones[(index + 1) % tones.length]
      const t = Math.max(0, (seconds % 3 - 1.8) / 1.2)
      const fade = t * t * (3 - 2 * t)
      const mix = (i: number) => from[i] + (to[i] - from[i]) * fade
      lights.forEach((location, i) => gl.uniform3f(location, mix(i * 3), mix(i * 3 + 1), mix(i * 3 + 2)))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() { gl.deleteTexture(texture); gl.deleteProgram(program) },
  }
}

export default function HeroSection() {
  const hero = useRef<HTMLElement>(null)

  useEffect(() => {
    const section = hero.current
    const surface = section?.querySelector<HTMLCanvasElement>(".hero-camera")
    if (!section || !surface) return
    const glass = Array.from(section.querySelectorAll<HTMLCanvasElement>("h1 canvas"), canvas => canvas.getContext("2d"))
      .filter(context => context !== null)
    const photo = new window.Image()
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let renderer: ReturnType<typeof createPortraitRenderer> = null
    let visible = false, failed = false, elapsed = 0
    let frame = 0, previous = 0

    const paint = (now: number) => {
      if (now - previous >= 1000 / 32 || !previous) {
        elapsed += previous ? (now - previous) / 1000 : 0
        previous = now
        renderer?.draw(elapsed)
        for (const ctx of glass) ctx.drawImage(surface, 0, 0, ctx.canvas.width, ctx.canvas.height)
        surface.style.visibility = "visible"
      }
      frame = requestAnimationFrame(paint)
    }
    const sync = () => {
      cancelAnimationFrame(frame)
      previous = 0
      if (motion.matches || failed) {
        surface.style.visibility = "hidden"
        for (const ctx of glass) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
        section.dataset.still = ""
        return
      }
      if (!visible || document.hidden) return
      delete section.dataset.still
      if (renderer) frame = requestAnimationFrame(paint)
      else if (!photo.src) photo.src = "/image/hero-source.webp"
    }
    const prepare = () => {
      renderer = createPortraitRenderer(surface, photo)
      failed = !renderer
      sync()
    }
    const lost = (event: Event) => {
      event.preventDefault()
      renderer = null
      failed = true
      sync()
    }
    photo.onload = prepare
    photo.onerror = () => { failed = true; sync() }
    const resize = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (!width || !height) return
      const density = Math.min(devicePixelRatio, 1.5, 1800 / width, 1440 / height)
      surface.width = Math.max(1, Math.round(width * density))
      surface.height = Math.max(1, Math.round(height * density))
      for (const ctx of glass) {
        ctx.canvas.width = Math.ceil(surface.width / 2)
        ctx.canvas.height = Math.ceil(surface.height / 2)
      }
    })
    const view = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync() })
    resize.observe(section)
    view.observe(section)
    motion.addEventListener("change", sync)
    document.addEventListener("visibilitychange", sync)
    surface.addEventListener("webglcontextlost", lost)
    surface.addEventListener("webglcontextrestored", prepare)
    return () => {
      view.disconnect()
      resize.disconnect()
      cancelAnimationFrame(frame)
      photo.onload = photo.onerror = null
      motion.removeEventListener("change", sync)
      document.removeEventListener("visibilitychange", sync)
      surface.removeEventListener("webglcontextlost", lost)
      surface.removeEventListener("webglcontextrestored", prepare)
      renderer?.dispose()
    }
  }, [])

  return (
    <section ref={hero} className="hero-portrait relative isolate h-dvh overflow-hidden">
      <canvas aria-hidden="true" className="hero-camera pointer-events-none invisible absolute inset-0 size-full" />
      <h1 className="hero-name">
        <span className="sr-only">Michael Repolusk</span>
        <span aria-hidden="true" className="hero-glass-face">
          <canvas width="900" height="600" />
        </span>
        <span aria-hidden="true" className="hero-glass-rim">
          <canvas width="900" height="600" />
        </span>
        <svg className="relative" aria-hidden="true" focusable="false" width="100%" height="100%" fill="none" textAnchor="middle">
          <defs>
            <linearGradient id="hero-glass" x1="0" y1=".1" x2=".8" y2="1">
              <stop stopColor="#d6f8ff" stopOpacity=".36" />
              <stop offset=".29" stopColor="#b4d4ff" stopOpacity=".12" />
              <stop offset=".46" stopColor="#f1d9ff" stopOpacity=".03" />
              <stop offset=".72" stopColor="#aedbff" stopOpacity=".16" />
              <stop offset="1" stopColor="#e2ecff" stopOpacity=".24" />
            </linearGradient>
            <g id="hero-letters">
              <g className="hero-full-name">
                <text x="50%" y="50%">MICHAEL</text>
                <text x="50%" y="50%">REPOLUSK</text>
              </g>
              <text className="hero-initials" x="50%" y="50%">M.R.</text>
            </g>
            <use id="hero-solid" href="#hero-letters" fill="white" stroke="white" strokeWidth="20" strokeLinejoin="round" />
            <mask id="hero-face" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
              <use href="#hero-solid" />
            </mask>
            <filter id="hero-edge">
              <feMorphology in="SourceAlpha" operator="erode" radius="7" result="interior" />
              <feComposite in="SourceGraphic" in2="interior" operator="out" />
            </filter>
            <mask id="hero-rim" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
              <use href="#hero-solid" filter="url(#hero-edge)" />
            </mask>
            <filter id="hero-polish" colorInterpolationFilters="sRGB">
              <feGaussianBlur in="SourceAlpha" stdDeviation="2.3" />
              <feSpecularLighting surfaceScale="5" specularConstant=".95" specularExponent="13" lightingColor="#aeedff">
                <feDistantLight azimuth="225" elevation="43" />
              </feSpecularLighting>
            </filter>
          </defs>
          <g mask="url(#hero-rim)">
            <rect width="100%" height="100%" fill="url(#hero-glass)" />
            <use href="#hero-solid" filter="url(#hero-polish)" />
          </g>
        </svg>
      </h1>
    </section>
  )
}
