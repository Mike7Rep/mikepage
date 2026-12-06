import * as THREE from "three"
import { createNovartisModel } from "./sirego/NovartisModel"
import { createMaisonModel } from "./sirego/MaisonModel"
import { createHyattModel } from "./sirego/HyattModel"
import { createSnfModel } from "./sirego/SnfModel"
import { createWacheNordModel } from "./sirego/WacheNordModel"
import { createRocketTigerliModel } from "./sirego/RocketTigerliModel"
import { createAreonModel } from "./sirego/AreonModel"
import { createBrickModel } from "./sirego/BrickModel"
import { createUnterwasserModel } from "./sirego/UnterwasserModel"
import { createTheilerhausModel } from "./sirego/TheilerhausModel"
import { buildGsk, buildVantage, buildWohnpark } from "./sirego/CampusModels"

import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"

export type StreetStop = { id: string; image: string | null }

const models: Record<string, () => THREE.Group> = {
  novartis: createNovartisModel, "maison-de-la-sante": createMaisonModel, "hotel-hyatt": createHyattModel,
  snf: createSnfModel, "wache-nord": createWacheNordModel, "rocket-tigerli": createRocketTigerliModel,
  "areon-chur": createAreonModel, "the-brick-80": createBrickModel, "talstation-unterwasser": createUnterwasserModel,
  "theilerhaus-zug": createTheilerhausModel, "wohnpark-buchholzstrasse": buildWohnpark,
  "vantage-zrh1": buildVantage, "gsk-pharmacenter": buildGsk,
}
const spacing = 25
const roadX = (d: number) => 5.2 * Math.sin(d / 14)
const verge = 7.6
const near = .3, far = 88
const sky = 0x1c2530

// Offset both edges along the curve normal so the lanes keep their width around each bend.
function roadPoint(d: number, offset: number, y = 0) {
  const slope = 5.2 / 14 * Math.cos(d / 14)
  const scale = offset / Math.hypot(1, slope)
  return new THREE.Vector3(roadX(d) + scale, y, -d + slope * scale)
}

function ribbon(from: number, to: number, left: number, right: number, y: number, color: number, dashed = false) {
  const points: number[] = [], indices: number[] = [], uv: number[] = []
  for (let d = from; d <= to; d += .25) {
    const i = points.length / 3
    points.push(...roadPoint(d, left, y).toArray(), ...roadPoint(d, right, y).toArray())
    uv.push(left / 2, d / 2, right / 2, d / 2)
    if (i && (!dashed || (d - from) % 4 < 2)) indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3))
  geometry.setIndex(indices)
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }))
}

// Keep the focal plane intact. Depth-aware taps avoid pulling a sharp silhouette
// into the blurred background as the camera travels between stations.
const focusFragment = `
uniform sampler2D street, depth;
uniform vec2 texel;
uniform float focus;
varying vec2 vUv;
float distanceAt(vec2 uv) {
  float z = texture2D(depth, uv).r;
  return ${near.toFixed(1)} * ${far.toFixed(1)} / (${far.toFixed(1)} - z * ${(far-near).toFixed(1)});
}
void main() {
  float distance = distanceAt(vUv);
  float defocus = 1.0 - focus / distance;
  float radius = 7.5 * smoothstep(.18, .78, defocus) + 1.6 * smoothstep(.35, 1.4, -defocus);
  vec3 color = texture2D(street, vUv).rgb;
  if (radius > .35) {
    float weight = 1.0;
    float lod = log2(1.0 + radius * .32);
    for (int i = 0; i < 10; i++) {
      float angle = float(i) * 2.399963;
      vec2 disc = vec2(cos(angle),sin(angle)) * sqrt((float(i)+.5) / 10.0);
      vec2 uv = vUv + texel * radius * disc;
      float w = smoothstep(-4.0, -.5, distanceAt(uv) - distance);
      color += textureLod(street, uv, lod).rgb * w;
      weight += w;
    }
    color /= weight;
  }
  gl_FragColor = vec4(color,1.0);
  #include <colorspace_fragment>
}`

// Light from the adjacent softboxes rolls across the bevels of the aluminium shell.
function monitor(image: string, reflections: THREE.Texture, anisotropy: number, ready: () => void, fail: () => void) {
  const model = new THREE.Group()
  const metal = new THREE.MeshStandardMaterial({ color: 0xbfc4cb, metalness: .92, roughness: .31, envMap: reflections })
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x090b0e, roughness: .23, metalness: .15, clearcoat: .9,
    clearcoatRoughness: .16, envMap: reflections, envMapIntensity: .45 })
  function panel(width: number, height: number, radius: number) {
    const x = width / 2, y = height / 2, r = radius
    const shape = new THREE.Shape()
    shape.moveTo(-x+r, -y)
    shape.lineTo(x-r, -y); shape.quadraticCurveTo(x,-y,x,-y+r)
    shape.lineTo(x, y-r); shape.quadraticCurveTo(x,y,x-r,y)
    shape.lineTo(-x+r, y); shape.quadraticCurveTo(-x,y,-x,y-r)
    shape.lineTo(-x, -y+r); shape.quadraticCurveTo(-x,-y,-x+r,-y)
    return shape
  }
  function shell(shape: THREE.Shape, depth: number, bevel: number, material: THREE.Material, y: number, z: number) {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 12,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(0, y, z)
    model.add(mesh)
    return mesh
  }
  const foot = shell(panel(2.25, 1.45, .13), .05, .037, metal, .04, -.05)
  foot.rotation.x = -Math.PI / 2
  const upright = panel(.79, 1.86, .12)
  const opening = new THREE.Path()
  opening.absellipse(0, -.04, .175, .235, 0, Math.PI * 2, true, 0)
  upright.holes.push(opening)
  shell(upright, .12, .046, metal, 1.05, -.33)
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .78, 48), metal)
  hinge.rotation.z = Math.PI / 2
  hinge.position.set(0, 1.90, -.13)
  model.add(hinge)

  shell(panel(6.16, 3.92, .12), .105, .036, metal, 3.05, -.025)
  shell(panel(6.11, 3.87, .105), .011, .014, glass, 3.05, .111)
  const lens = new THREE.Mesh(new THREE.CircleGeometry(.023, 32), new THREE.MeshStandardMaterial({
    color: 0x101a29, metalness: .6, roughness: .12, envMap: reflections,
  }))
  lens.position.set(0, 4.949, .14)
  model.add(lens)

  const face = new THREE.ShapeGeometry(panel(6, 3.75, .045), 12)
  const positions = face.getAttribute("position"), uv = face.getAttribute("uv")
  for (let i = 0; i < positions.count; i++) uv.setXY(i, positions.getX(i)/6 + .5, positions.getY(i)/3.75 + .5)
  const screen = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))
  screen.position.set(0, 3.045, .14)
  screen.visible = false
  model.add(screen)
  const texture = new THREE.TextureLoader().load(image, loaded => {
    const aspect = loaded.image.width / loaded.image.height
    screen.scale.set(Math.min(1, aspect / 1.6), Math.min(1, 1.6 / aspect), 1)
    screen.visible = true
    ready()
  }, undefined, fail)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  screen.material.map = texture
  return model
}

function academicModel(id: string) {
  const model = new THREE.Group()
  const ink = new THREE.MeshStandardMaterial({ color: 0x223451, roughness: .55 })
  const paper = new THREE.MeshStandardMaterial({ color: 0xf4e8cd, roughness: .85 })
  const brass = new THREE.MeshStandardMaterial({ color: 0xddad56, metalness: .48, roughness: .4 })
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    model.add(mesh)
    return mesh
  }
  if (id.startsWith("cas-")) {
    // A rolled certificate and its ribbon, resting above a bound volume.
    part(new THREE.BoxGeometry(4.4, .24, 2.7), ink, 0, .12, 0)
    part(new THREE.BoxGeometry(4.25, .36, 2.55), paper, 0, .4, 0)
    part(new THREE.BoxGeometry(4.4, .14, 2.7), ink, 0, .65, 0)
    part(new THREE.CylinderGeometry(.48, .48, 4.6, 40), paper, 0, 1.2, 0).rotation.z = Math.PI / 2
    part(new THREE.CylinderGeometry(.5, .5, .48, 40), brass, 0, 1.2, 0).rotation.z = Math.PI / 2
  } else {
    // Mortarboard, tassel and one or two volumes for the two degrees.
    const books = id === "master" ? 2 : 1
    for (let i = 0; i < books; i++) {
      part(new THREE.BoxGeometry(3.6, .45, 2.75), paper, 0, i * .55 + .25, 0)
      part(new THREE.BoxGeometry(3.8, .13, 2.9), ink, 0, i * .55 + .5, 0)
    }
    const y = books * .55
    part(new THREE.CylinderGeometry(1.24, 1.08, .85, 40), ink, 0, y + .47, 0)
    part(new THREE.BoxGeometry(3.45, .16, 3.45), ink, 0, y + .93, 0).rotation.y = .53
    part(new THREE.CylinderGeometry(.035, .035, 1.75), brass, .83, y + 1.04, 0).rotation.z = Math.PI / 2
    part(new THREE.CylinderGeometry(.045, .06, .65), brass, 1.69, y + .72, 0)
    part(new THREE.ConeGeometry(.13, .38, 16), brass, 1.69, y + .33, 0)
  }
  return model
}

export type StreetScene = { draw: (progress: number) => void; dispose: () => void }

export function createStreetScene(host: HTMLElement, stops: StreetStop[], requestDraw: () => void, onFailure: () => void): StreetScene {
  let dirty = true, disposed = false
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "default" })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene()
  const skyColor = new THREE.Color(sky)
  scene.background = skyColor
  scene.fog = new THREE.FogExp2(sky, .026)
  const camera = new THREE.PerspectiveCamera(45, 1, near, far)
  scene.add(new THREE.HemisphereLight(0xf7fbff, 0xb3b8b1, 2.8))
  const sun = new THREE.DirectionalLight(0xfff4df, 2.6)
  sun.position.set(-5, 12, 9)
  scene.add(sun)
  const end = stops.length * spacing + far
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(210, end + 80), new THREE.MeshBasicMaterial({ color: 0x293640 }))
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, -.02, -end / 2)
  // Fine aggregate on the carriageway. Mipmaps soften it naturally into the distance.
  const grain = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < grain.length; i += 4) {
    const value = 162 + Math.floor(Math.random() * 88)
    grain.set([value, value, value, 255], i)
  }
  const asphaltMap = new THREE.DataTexture(grain, 256, 256)
  asphaltMap.wrapS = asphaltMap.wrapT = THREE.RepeatWrapping
  asphaltMap.generateMipmaps = true
  asphaltMap.magFilter = THREE.LinearFilter
  asphaltMap.minFilter = THREE.LinearMipmapLinearFilter
  asphaltMap.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  asphaltMap.needsUpdate = true
  const pavement = ribbon(-40, end, -2.83, 2.83, .014, 0x47535c)
  pavement.material.map = asphaltMap
  const street = new THREE.Group()
  street.add(ground, ribbon(-40, end, -3.26, 3.26, 0, 0x5e6970), pavement,
    ribbon(-40, end, -3.27, -3.19, .012, 0x899398),
    ribbon(-40, end, 3.19, 3.27, .012, 0x899398),
    ribbon(-40, end, -2.65, -2.6, .022, 0x8d9ba2),
    ribbon(-40, end, 2.6, 2.65, .022, 0x8d9ba2),
    ribbon(-40, end, -.048, .048, .024, 0xb8c5ca, true))
  // Road markers give the bends scale as they pass the camera.
  const count = Math.ceil((end + 28) / 11)
  const markers = new THREE.InstancedMesh(new RoundedBoxGeometry(.10, .55, .13, 2, .027), new THREE.MeshBasicMaterial({color: 0xb6c9d4}), count)
  const marker = new THREE.Matrix4()
  for (let i = 0; i < count; i++) {
    marker.makeTranslation(roadPoint(i * 11 - 28, 3.1, .26))
    markers.setMatrixAt(i, marker)
  }
  street.add(markers)
  scene.add(street)

  const room = new RoomEnvironment()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const reflections = pmrem.fromScene(room, .02, .1, 100, {size: 128})
  room.dispose()
  pmrem.dispose()
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8)
  const baseMaterial = new THREE.MeshStandardMaterial({ color: 0x586975, roughness: .84 })
  const baseGeometry = new RoundedBoxGeometry(1, 1, 1, 3, .045)
  const shadowCanvas = document.createElement("canvas")
  shadowCanvas.width = shadowCanvas.height = 128
  const ctx = shadowCanvas.getContext("2d")!
  const fade = ctx.createRadialGradient(64, 64, 2, 64, 64, 63)
  fade.addColorStop(0, "rgba(0,0,0,.62)")
  fade.addColorStop(.47, "rgba(0,0,0,.34)")
  fade.addColorStop(1, "rgba(0,0,0,0)")
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 128, 128)
  const shadowMaterial = new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false})
  const shadowGeometry = new THREE.PlaneGeometry(1, 1)
  const built = new Map<number, THREE.Group>()
  function exhibit(index: number) {
    if (built.has(index)) return
    const { id, image } = stops[index]
    const isMonitor = !models[id] && !!image
    let model: THREE.Group
    if (models[id]) model = models[id]()
    else if (image) model = monitor(image, reflections.texture, anisotropy, () => {
      if (!disposed) { dirty = true; requestDraw() }
    }, () => { if (!disposed) onFailure() })
    else model = academicModel(id)
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3())
    const s = 6.35 / Math.max(size.x, size.y, size.z)
    model.scale.setScalar(s)
    model.position.set(-center.x * s, (isMonitor ? 0 : .16) - box.min.y * s, -center.z * s)
    const lot = new THREE.Group()
    lot.position.copy(roadPoint(index * spacing, -verge))
    if (isMonitor) {
      const eye = roadPoint(index * spacing - 13.5, .15)
      lot.rotation.y = Math.atan2(eye.x - lot.position.x, eye.z - lot.position.z)
    } else {
      lot.rotation.y = -.42
      const plinth = new THREE.Mesh(baseGeometry, baseMaterial)
      plinth.scale.set(size.x * s + .35, .16, size.z * s + .35)
      plinth.position.y = .08
      lot.add(plinth)
    }
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
    shadow.rotation.x = -Math.PI / 2
    shadow.scale.set(isMonitor ? 4.0 : size.x * s + 2, size.z * s + 1.8, 1)
    shadow.position.y = -.008
    lot.add(model, shadow)
    lot.visible = false
    scene.add(lot)
    built.set(index, lot)
  }

  const target = new THREE.WebGLRenderTarget(1, 1, {
    samples: Math.min(4, renderer.capabilities.maxSamples), depthTexture: new THREE.DepthTexture(1, 1),
  })
  target.texture.generateMipmaps = true
  target.texture.minFilter = THREE.LinearMipmapLinearFilter
  const screen = new THREE.Scene()
  const material = new THREE.ShaderMaterial({
    uniforms: { street: { value: target.texture }, depth: { value: target.depthTexture }, texel: { value: new THREE.Vector2() }, focus: { value: 16 } },
    vertexShader: "varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.0,1.0);}",
    fragmentShader: focusFragment, depthTest: false, depthWrite: false,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  screen.add(quad)
  const screenCamera = new THREE.Camera()
  const canvas = renderer.domElement
  host.prepend(canvas)
  function contextLost(event: Event) { event.preventDefault(); onFailure() }
  canvas.addEventListener("webglcontextlost", contextLost)
  let width = 0, height = 0, previous = -1
  let cancelWarmup: (() => void) | undefined
  function warmNext(index: number) {
    cancelWarmup?.()
    if (index < 0 || index >= stops.length || built.has(index)) return
    const prepare = () => {
      if (!document.hidden) exhibit(index)
    }
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(prepare)
      cancelWarmup = () => window.cancelIdleCallback(handle)
    } else {
      const handle = window.setTimeout(prepare, 180)
      cancelWarmup = () => window.clearTimeout(handle)
    }
  }

  function draw(progress: number) {
    const w = host.clientWidth, h = host.clientHeight
    if (!w || !h || (!dirty && width === w && height === h && previous === progress)) return
    dirty = false
    if (width !== w || height !== h) {
      width = w; height = h
      const pixelRatio = Math.min(devicePixelRatio, 2, Math.sqrt(4_000_000 / (w*h)))
      renderer.setSize(Math.round(w*pixelRatio), Math.round(h*pixelRatio), false)
      target.setSize(canvas.width, canvas.height)
      material.uniforms.texel.value.set(1 / w, 1 / h)
      camera.aspect = w / h
      camera.setViewOffset(w, h, w * .24, 0, w, h)
    }
    const d = progress * spacing
    const position = roadPoint(d - 13.5, .15, 5.5)
    const focus = roadPoint(d, -verge, 2.35)
    camera.position.copy(position)
    camera.lookAt(focus)
    const depth = position.distanceTo(focus)
    // Keep a whole building in the left half even in a narrow portrait viewport.
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(17.5 / camera.aspect, 10.5) / (2 * depth)))
    camera.updateProjectionMatrix()
    material.uniforms.focus.value = depth
    const index = Math.floor(progress)
    if (Math.floor(previous) !== index) {
      const start = Math.max(0, index - 1), end = Math.min(stops.length - 1, index + 2)
      for (let i = start; i <= end; i++) exhibit(i)
      warmNext(progress >= previous ? end + 1 : start - 1)
    }
    previous = progress
    built.forEach((group, i) => { group.visible = i >= index - 1 && i <= index + 2 })
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(screen, screenCamera)
  }

  return { draw, dispose() {
    disposed = true
    cancelWarmup?.()
    canvas.removeEventListener("webglcontextlost", contextLost)
    const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>()
    scene.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      geometries.add(object.geometry)
      for (const m of Array.isArray(object.material) ? object.material : [object.material]) materials.add(m)
      if (object instanceof THREE.InstancedMesh) object.dispose()
    })
    geometries.forEach(g => g.dispose())
    materials.forEach(m => {
      if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose()
      m.dispose()
    })
    quad.geometry.dispose()
    material.dispose()
    reflections.dispose()
    target.dispose()
    renderer.dispose()
    canvas.remove()
  } }
}
