import * as THREE from "three"
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js"

type Point = [number, number, number]

// Combine repeated facade elements by material for both the interactive scene and the GLB export.
function architecturalModel(name: string) {
  const surfaces = new Map<string, THREE.BufferGeometry[]>()
  function add(color: string, geometry: THREE.BufferGeometry, position: Point, angle = 0) {
    geometry.deleteAttribute("uv")
    geometry.rotateY(angle).translate(...position)
    const batch = surfaces.get(color)
    if (batch) batch.push(geometry)
    else surfaces.set(color, [geometry])
  }
  return {
    box(size: Point, position: Point, color: string, angle = 0) {
      add(color, new THREE.BoxGeometry(...size), position, angle)
    },
    round(radius: number, height: number, position: Point, color: string) {
      add(color, new THREE.CylinderGeometry(radius, radius, height, 12), position)
    },
    finish() {
      const group = new THREE.Group()
      group.name = name
      for (const [color, parts] of surfaces) {
        const geometry = mergeGeometries(parts)
        const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({color, roughness: 0.72}))
        mesh.castShadow = mesh.receiveShadow = true
        group.add(mesh)
        parts.forEach(part => part.dispose())
      }
      return group
    },
  }
}

// Schematic exterior studies based on the public project imagery. Dimensions are illustrative.
// https://wohnpark-buchholzstrasse.ch/
export function buildWohnpark() {
  const model = architecturalModel("Wohnpark_Buchholzstrasse")
  const houses = [
    [-4.2, -1.6, -.12], [-1.7, -2.15, -.25], [.85, -2.05, .06], [3.45, -1.6, .22],
    [4.15, .65, .32], [1.8, 1.7, .16], [-.8, 1.5, -.2], [-3.55, 1.1, -.12],
  ]
  for (const [x, z, yaw] of houses) {
    function part(size: Point, [dx, y, dz]: Point, color: string) {
      model.box(size, [x + dx * Math.cos(yaw) + dz * Math.sin(yaw), y, z - dx * Math.sin(yaw) + dz * Math.cos(yaw)], color, yaw)
    }
    for (let floor = 0; floor < 4; floor++) {
      const y = floor * .43
      const w = floor === 3 ? 1.74 : 2.05
      part([w, .43, 1.28], [0, y + .215, 0], "#d4d0bb")
      part([w - .18, .24, 1.30], [0, y + .24, 0], "#586f74")
      part([w + .10, .07, 1.66], [0, y + .04, .06], "#e5e0d3")
      part([w + .06, .13, .06], [0, y + .13, .87], "#b6ad98")
      for (const dx of [-.36, 0, .36]) part([.075, .32, 1.32], [dx * w, y + .22, 0], "#d1c7ac")
    }
    part([1.89, .07, 1.45], [0, 1.75, 0], "#a7ab8f")
  }
  return model.finish()
}

// https://vantage-dc.com/wp-content/uploads/2024/04/VDC_DataSheet_Zurich-I_EN.pdf
export function buildVantage() {
  const model = architecturalModel("Vantage_ZRH1")
  model.box([8.4, 2.5, 4.3], [0, 1.25, 0], "#d4d8d8")
  model.box([8.45, .10, 4.35], [0, 2.55, 0], "#b4c2a1")
  model.box([2.1, 2.3, .24], [-2.8, 1.15, 2.2], "#58686d")
  for (let i = 0; i < 26; i++) {
    model.box([.05, 2.22, .12], [-4.04 + i * .32, 1.36, 2.17], "#a1abaf")
  }
  for (let i = 0; i < 6; i++) {
    model.box([.07, .46, .52], [4.22, .67, -1.62 + i * .6], "#596970")
  }
  for (const z of [-1.15, .05, 1.25]) {
    for (let i = 0; i < 8; i++) {
      const x = -3.48 + i * .96
      model.box([.82, .28, .68], [x, 2.76, z], "#8d9ca0")
      for (const dx of [-.21, .21]) {
        model.round(.16, .055, [x + dx, 2.925, z], "#48575c")
        model.round(.065, .065, [x + dx, 2.94, z], "#839398")
      }
    }
  }
  return model.finish()
}

// https://de.gsk.com/de-de/unternehmen/at-a-glance/marburg/
export function buildGsk() {
  const model = architecturalModel("GSK_Marburg")
  function hall(x: number, z: number, w: number, d: number, h: number) {
    model.box([w, h, d], [x, h / 2, z], "#e8e6de")
    model.box([w + .04, .09, d + .04], [x, h + .045, z], "#bdc2bf")
    // Set back the glazed office frontage and accent the horizontal fascia.
    model.box([w * .82, .67, .32], [x + .1, .38, z + d / 2], "#69808a")
    model.box([w * .86, .075, .43], [x + .1, .76, z + d / 2], "#dd9c4e")
    for (let dx = -.35 * w; dx <= .37 * w; dx += .48) {
      model.box([.055, .66, .04], [x + dx, .38, z + d / 2 + .17], "#d8d9d2")
    }
    for (let dx = -.36 * w; dx < w * .4; dx += 1.25) {
      model.box([.61, .17, .38], [x + dx, h + .175, z], "#98a5a7")
    }
  }
  hall(-2.55, 1.0, 4.7, 2.7, 1.62)
  hall(-2.5, -2.1, 4.65, 2.36, 1.83)
  hall(2.55, -2.32, 3.15, 1.9, 2.18)
  hall(2.5, 1.03, 2.15, 1.22, .83)
  model.box([1.1, .34, .52], [-2.4, 1.14, -.64], "#adb9b9")
  for (const x of [-.78, -.42]) {
    model.round(.075, 1.42, [x, 2.57, -2.32], "#b9c1bd")
  }
  return model.finish()
}
