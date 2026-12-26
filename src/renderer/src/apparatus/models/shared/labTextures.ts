import * as THREE from 'three'

const textureCache = new Map<string, THREE.CanvasTexture>()

function getOrCreateTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts?: { repeat?: [number, number]; wrap?: boolean }
): THREE.CanvasTexture {
  const existing = textureCache.get(key)
  if (existing) return existing

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  draw(ctx, width, height)

  const tex = new THREE.CanvasTexture(canvas)
  tex.anisotropy = 16
  tex.colorSpace = THREE.SRGBColorSpace
  if (opts?.wrap) {
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
  }
  if (opts?.repeat) {
    tex.repeat.set(opts.repeat[0], opts.repeat[1])
  }
  tex.needsUpdate = true
  textureCache.set(key, tex)
  return tex
}

/**
 * Authentic Chinese high-school teaching meter enameled dial face (J0407 A / J0408 V / J0409 G / J0411 μA).
 * Renders crisp dual concentric scales, anti-parallax mirror band, model code, and IEC 2.5 accuracy symbols.
 */
export function getMeterDialTexture(
  symbol: 'A' | 'V' | 'G' | 'uA',
  overload = false
): THREE.CanvasTexture {
  const key = `meter-dial-${symbol}-${overload ? 'ov' : 'ok'}`
  return getOrCreateTexture(key, 1024, 768, (ctx, w, h) => {
    // Pure enameled satin-white aluminum plate with subtle recessed rim vignette
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 80, w * 0.5, h * 0.5, w * 0.65)
    if (overload) {
      bg.addColorStop(0, '#fff5f5')
      bg.addColorStop(1, '#fecaca')
    } else {
      bg.addColorStop(0, '#ffffff')
      bg.addColorStop(0.78, '#f4f6f9')
      bg.addColorStop(1, '#dfe4ec')
    }
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    // Subtle inner hairline frame shadow
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)'
    ctx.lineWidth = 8
    ctx.strokeRect(4, 4, w - 8, h - 8)

    // Pivot center matching 3D needle pivot at (0, -0.22) inside a (1.02 x 0.64) dial face
    const cx = w * 0.5
    const cy = h * 0.855
    const sweepHalf = 0.78 // matches AnalogMeter3D sweepHalf exactly!
    const aStart = -Math.PI / 2 - sweepHalf
    const aEnd = -Math.PI / 2 + sweepHalf

    // Subtle metallic silver anti-parallax mirror strip behind ticks
    const rMirrorIn = 352
    const rMirrorOut = 398
    const mirrorGrad = ctx.createLinearGradient(cx - 260, cy - 420, cx + 260, cy - 320)
    mirrorGrad.addColorStop(0, '#cbd5e1')
    mirrorGrad.addColorStop(0.32, '#f8fafc')
    mirrorGrad.addColorStop(0.55, '#94a3b8')
    mirrorGrad.addColorStop(0.78, '#f1f5f9')
    mirrorGrad.addColorStop(1, '#cbd5e1')
    ctx.beginPath()
    ctx.arc(cx, cy, rMirrorOut, aStart + 0.03, aEnd - 0.03)
    ctx.arc(cx, cy, rMirrorIn, aEnd - 0.03, aStart + 0.03, true)
    ctx.closePath()
    ctx.fillStyle = mirrorGrad
    ctx.fill()
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)'
    ctx.lineWidth = 2
    ctx.stroke()

    const rArc = 430
    // Main crisp black outer scale arc
    ctx.beginPath()
    ctx.arc(cx, cy, rArc, aStart, aEnd)
    ctx.strokeStyle = '#111827'
    ctx.lineWidth = 5
    ctx.stroke()

    // Helper to draw radial ticks & rotated upright labels along the arc
    const drawTicks = (
      count: number,
      majorEvery: number,
      midEvery: number,
      topLabels: Record<number, string>,
      bottomLabels?: Record<number, string>,
      zeroIndex?: number
    ) => {
      for (let i = 0; i <= count; i++) {
        const frac = i / count
        const a = aStart + frac * (aEnd - aStart)
        const isMajor = i % majorEvery === 0
        const isMid = !isMajor && i % midEvery === 0
        const isZero = zeroIndex !== undefined && i === zeroIndex

        const rIn = isMajor ? rArc - 34 : isMid ? rArc - 26 : rArc - 18
        const rOut = isMajor ? rArc + 34 : isMid ? rArc + 24 : rArc + 14

        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn)
        ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut)
        ctx.strokeStyle = isZero ? '#dc2626' : '#0f172a'
        ctx.lineWidth = isMajor ? 5 : isMid ? 3.5 : 2.2
        ctx.stroke()

        const tLab = topLabels[i]
        if (tLab !== undefined) {
          ctx.save()
          const rTxt = rArc + 66
          ctx.translate(cx + Math.cos(a) * rTxt, cy + Math.sin(a) * rTxt)
          ctx.rotate(a + Math.PI / 2)
          ctx.fillStyle = isZero ? '#dc2626' : '#0f172a'
          ctx.font = '700 42px "Segoe UI", "Arial", sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(tLab, 0, 0)
          ctx.restore()
        }

        const bLab = bottomLabels?.[i]
        if (bLab !== undefined) {
          ctx.save()
          const rTxt = rArc - 62
          ctx.translate(cx + Math.cos(a) * rTxt, cy + Math.sin(a) * rTxt)
          ctx.rotate(a + Math.PI / 2)
          ctx.fillStyle = '#1e293b'
          ctx.font = '600 34px "Segoe UI", "Arial", sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(bLab, 0, 0)
          ctx.restore()
        }
      }
    }

    if (symbol === 'A') {
      // J0407 Dual-range 0-3A / 0-0.6A (30 divisions)
      drawTicks(
        30,
        10,
        5,
        { 0: '0', 10: '1', 20: '2', 30: '3' },
        { 0: '0', 10: '0.2', 20: '0.4', 30: '0.6' },
        0
      )
    } else if (symbol === 'V') {
      // J0408 Dual-range 0-15V / 0-3V (30 divisions)
      drawTicks(
        30,
        10,
        5,
        { 0: '0', 10: '5', 20: '10', 30: '15' },
        { 0: '0', 10: '1', 20: '2', 30: '3' },
        0
      )
    } else if (symbol === 'G') {
      // J0409 Center-zero Galvanometer (-300..+300 μA marked -30..+30 ×10μA)
      drawTicks(
        60,
        10,
        5,
        { 0: '-30', 10: '-20', 20: '-10', 30: '0', 40: '10', 50: '20', 60: '30' },
        undefined,
        30
      )
    } else {
      // J0411 Microammeter (0-100 / 0-500 μA, 25 divisions)
      drawTicks(
        25,
        5,
        5,
        { 0: '0', 5: '100', 10: '200', 15: '300', 20: '400', 25: '500' },
        { 0: '0', 5: '20', 10: '40', 15: '60', 20: '80', 25: '100' },
        0
      )
    }

    // Center bold instrument symbol (A / V / G / μA) + DC bar beneath
    const displaySym = symbol === 'uA' ? 'μA' : symbol
    ctx.fillStyle = '#0f172a'
    ctx.font = '800 78px "Segoe UI", "Arial", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(displaySym, cx, h * 0.49)

    // DC straight bar beneath symbol
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(cx - 46, h * 0.548, 92, 6)

    // Bottom-left authentic Chinese teaching meter model code
    const modelCode =
      symbol === 'A' ? 'J0407' : symbol === 'V' ? 'J0408' : symbol === 'G' ? 'J0409' : 'J0411'
    ctx.fillStyle = '#1e293b'
    ctx.font = '700 34px "Consolas", "Segoe UI", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(modelCode, 72, h * 0.625)
    ctx.font = '700 24px "Segoe UI", sans-serif'
    ctx.fillStyle = '#475569'
    ctx.fillText('GEWU-LAB', 72, h * 0.67)

    // Bottom-right IEC magnetoelectric / inclination / test voltage / accuracy class 2.5 symbols
    ctx.textAlign = 'right'
    ctx.fillStyle = '#1e293b'
    ctx.font = '700 32px "Segoe UI Symbol", "Segoe UI", sans-serif'
    ctx.fillText('∩ ∠ ☆ 2.5', w - 68, h * 0.64)

    // Subtle recessed lower bezel shadow around mechanical pivot housing
    ctx.fillStyle = 'rgba(15, 23, 42, 0.08)'
    ctx.beginPath()
    ctx.arc(cx, cy - 16, 132, Math.PI, 0)
    ctx.fill()
  })
}

/**
 * Iconic Chinese physics meter cobalt-blue terminal deck nameplate (e.g. "—   0.6A   3A")
 */
export function getMeterTerminalDeckTexture(
  labels: string[],
  postNormalizedX: number[]
): THREE.CanvasTexture {
  const key = `meter-deck-${labels.join('|')}-${postNormalizedX.map((v) => v.toFixed(2)).join(',')}`
  return getOrCreateTexture(key, 1024, 256, (ctx, w, h) => {
    // Deep royal-cobalt printed enamel faceplate matching J0407/J0408/J0409
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#3658c7')
    grad.addColorStop(1, '#2642a3')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    // Crisp white perimeter silkscreen border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)'
    ctx.lineWidth = 7
    ctx.strokeRect(16, 16, w - 32, h - 32)

    // Crisp centered white legend cleanly in front of each binding post
    ctx.fillStyle = '#ffffff'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let i = 0; i < labels.length; i++) {
      const u = postNormalizedX[i] ?? (i + 0.5) / Math.max(1, labels.length)
      const x = u * w
      const text = labels[i]
      ctx.font = text.length > 3 ? '700 46px "Segoe UI", sans-serif' : '800 58px "Segoe UI", sans-serif'
      ctx.fillText(text, x, h * 0.79)
    }
  })
}

/**
 * Matte-black phenolic lab module top deck with crisp white silkscreened IEC symbol + label.
 */
export function getBakeliteDeckTexture(
  kind: 'resistor' | 'switch' | 'bulb' | 'spdt' | 'phototube',
  subtitle = ''
): THREE.CanvasTexture {
  const key = `bakelite-deck-${kind}-${subtitle}`
  const cw = kind === 'phototube' ? 720 : 512
  const ch = kind === 'phototube' ? 160 : 256
  return getOrCreateTexture(key, cw, ch, (ctx, w, h) => {
    // Rich dark phenolic bakelite satin background
    ctx.fillStyle = '#1b1f26'
    ctx.fillRect(0, 0, w, h)

    // Very subtle micro-grain speckles for tactile molded-bakelite realism
    ctx.fillStyle = 'rgba(255,255,255,0.025)'
    for (let i = 0; i < 600; i++) {
      const rx = ((i * 7919) % w)
      const ry = ((i * 6271) % h)
      ctx.fillRect(rx, ry, 2, 2)
    }

    // Crisp recessed border hairline
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'
    ctx.lineWidth = 4
    ctx.strokeRect(14, 14, w - 28, h - 28)

    ctx.strokeStyle = '#e2e8f0'
    ctx.fillStyle = '#e2e8f0'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'

    if (kind === 'resistor') {
      // IEC resistor symbol + resistance value along front apron
      const y = h * 0.8
      ctx.beginPath()
      ctx.moveTo(116, y)
      ctx.lineTo(192, y)
      ctx.moveTo(320, y)
      ctx.lineTo(396, y)
      ctx.stroke()
      ctx.strokeRect(192, y - 16, 128, 32)
      if (subtitle) {
        ctx.font = '700 32px "Consolas", "Segoe UI", sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(subtitle, w / 2, h * 0.22)
      }
    } else if (kind === 'switch') {
      // SPST knife switch IEC symbol printed on front edge
      const y = h * 0.82
      ctx.beginPath()
      ctx.moveTo(116, y)
      ctx.lineTo(205, y)
      ctx.moveTo(307, y)
      ctx.lineTo(396, y)
      ctx.moveTo(212, y)
      ctx.lineTo(298, y - 30)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(208, y, 7, 0, Math.PI * 2)
      ctx.arc(304, y, 7, 0, Math.PI * 2)
      ctx.fill()
    } else if (kind === 'bulb') {
      // Bulb IEC symbol (circle with X) along front apron
      const cx = w / 2
      const cy = h * 0.8
      ctx.beginPath()
      ctx.moveTo(148, cy)
      ctx.lineTo(cx - 24, cy)
      ctx.moveTo(cx + 24, cy)
      ctx.lineTo(364, cy)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(cx, cy, 24, 0, Math.PI * 2)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx - 16, cy - 16)
      ctx.lineTo(cx + 16, cy + 16)
      ctx.moveTo(cx + 16, cy - 16)
      ctx.lineTo(cx - 16, cy + 16)
      ctx.stroke()
    } else if (kind === 'phototube') {
      // Phototube silkscreened legend strip (K cathode — label — A anode)
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(0, 0, w, h)
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)'
      ctx.lineWidth = 4
      ctx.strokeRect(8, 8, w - 16, h - 16)

      ctx.fillStyle = '#93c5fd'
      ctx.font = '800 54px "Segoe UI", sans-serif'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText('K (-)', 32, h * 0.5)

      ctx.fillStyle = '#fca5a5'
      ctx.textAlign = 'right'
      ctx.fillText('A (+)', w - 32, h * 0.5)

      ctx.fillStyle = '#f8fafc'
      ctx.font = '700 40px "Segoe UI", sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(subtitle || '光电管实验座', w * 0.5, h * 0.5)
    }
  })
}

/** Crisp dark enameled spec nameplate (e.g. "20Ω 2A" on rheostat slider or "800 匝" on solenoid) */
export function getSpecNameplateTexture(
  text: string,
  bgColor = '#171b22',
  fgColor = '#f8fafc',
  borderColor = 'rgba(255,255,255,0.45)'
): THREE.CanvasTexture {
  const key = `plate-${text}-${bgColor}-${fgColor}`
  return getOrCreateTexture(key, 512, 192, (ctx, w, h) => {
    ctx.fillStyle = bgColor
    ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = borderColor
    ctx.lineWidth = 8
    ctx.strokeRect(10, 10, w - 20, h - 20)
    ctx.fillStyle = fgColor
    ctx.font = text.length > 7 ? '700 66px "Consolas", "Segoe UI", sans-serif' : '800 84px "Consolas", "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, w / 2, h / 2 + 4)
  })
}

/** High-DPI brushed aluminum DC power supply faceplate silkscreen */
export function getPsuFaceplateTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('psu-faceplate-v1', 1024, 576, (ctx, w, h) => {
    // Satin brushed aluminum horizontal sheen
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#e5ebf2')
    grad.addColorStop(0.5, '#d8e0ea')
    grad.addColorStop(1, '#ccd6e3')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    // Subtle horizontal brushed-metal lines
    ctx.fillStyle = 'rgba(255,255,255,0.18)'
    for (let y = 0; y < h; y += 4) {
      ctx.fillRect(0, y, w, 1)
    }

    // Header brand strip
    ctx.fillStyle = '#1e3a5f'
    ctx.fillRect(28, 18, w - 56, 44)
    ctx.fillStyle = '#f8fafc'
    ctx.font = '700 26px "Segoe UI", sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText('GEWU-LAB  J1202 学生直流稳压电源', 48, 40)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#93c5fd'
    ctx.font = '700 22px "Consolas", sans-serif'
    ctx.fillText('DC 0–15V / 3A', w - 48, 40)

    // Section labels below displays and knobs
    ctx.fillStyle = '#1e293b'
    ctx.font = '700 24px "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('输出电压 (V)', w * 0.27, h * 0.425)
    ctx.fillText('输出电流 (A)', w * 0.69, h * 0.425)
    ctx.fillText('电源开关', w * 0.11, h * 0.72)
    ctx.fillText('电压粗调', w * 0.645, h * 0.895)
    ctx.fillText('电压微调', w * 0.865, h * 0.895)

    // Output terminal box legend
    ctx.strokeStyle = '#334155'
    ctx.lineWidth = 3
    ctx.strokeRect(w * 0.125, h * 0.60, w * 0.39, h * 0.32)
    ctx.fillStyle = '#475569'
    ctx.font = '700 22px "Segoe UI", sans-serif'
    ctx.fillText('直流稳压输出', w * 0.32, h * 0.635)
  })
}

/** Subtle matte charcoal laboratory phenolic benchtop micro-texture (zero distracting tiling) */
export function getLabBenchTexture(darkRoom: boolean): THREE.CanvasTexture {
  const key = `lab-bench-${darkRoom ? 'dark' : 'studio'}`
  return getOrCreateTexture(
    key,
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = darkRoom ? '#0f1624' : '#252b34'
      ctx.fillRect(0, 0, w, h)

      // Deterministic fine epoxy lab tabletop grain
      let seed = darkRoom ? 1337 : 4242
      const nextRand = () => {
        seed = (seed * 16807) % 2147483647
        return (seed - 1) / 2147483646
      }
      for (let i = 0; i < 6500; i++) {
        const x = nextRand() * w
        const y = nextRand() * h
        const light = nextRand() > 0.5
        ctx.fillStyle = light
          ? darkRoom
            ? 'rgba(148, 163, 184, 0.035)'
            : 'rgba(226, 232, 240, 0.042)'
          : 'rgba(0, 0, 0, 0.065)'
        ctx.fillRect(x, y, 2, 2)
      }
    },
    { wrap: true, repeat: [6, 4] }
  )
}

/**
 * Animated segmented current-flow cable jacket texture (inspired by HE Physics Lab):
 * crisp directional luminous pulses glide along the entire TubeGeometry UV when energized.
 */
export function createWireFlowTexture(baseColor: string, isAc: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 32
  const ctx = canvas.getContext('2d')!

  // Rich PVC base insulation
  ctx.fillStyle = baseColor
  ctx.fillRect(0, 0, 256, 32)

  // Crisp bright directional current dash band with soft leading taper
  const pulseCol = isAc ? '#7dd3fc' : '#ffffff'
  const glowCol = isAc ? 'rgba(56, 189, 248, 0.35)' : 'rgba(254, 240, 138, 0.45)'

  for (const offset of [0, 128]) {
    const grad = ctx.createLinearGradient(offset, 0, offset + 76, 0)
    grad.addColorStop(0, 'rgba(255,255,255,0)')
    grad.addColorStop(0.45, glowCol)
    grad.addColorStop(0.72, pulseCol)
    grad.addColorStop(0.92, pulseCol)
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(offset, 0, 78, 32)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

/** Crisp painted N/S bar-magnet top face texture */
export function getMagnetPoleTexture(pole: 'N' | 'S'): THREE.CanvasTexture {
  const key = `magnet-pole-${pole}`
  return getOrCreateTexture(key, 256, 128, (ctx, w, h) => {
    ctx.fillStyle = pole === 'N' ? '#dc2626' : '#2563eb'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#ffffff'
    ctx.font = '800 84px "Segoe UI", "Arial", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(pole, w / 2, h / 2 + 4)
  })
}

/**
 * High-DPI tightly-wound metallic constantan resistance-wire drum texture for SlideRheostat3D.
 * Renders 140 ultra-crisp fine metallic turns wrapped cleanly around the cylinder without jagged polygon facets.
 */
export function getRheostatCoilTexture(): THREE.CanvasTexture {
  return getOrCreateTexture('rheostat-coil-v1', 512, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#2d333d'
    ctx.fillRect(0, 0, w, h)

    // CylinderGeometry maps V (y) along the axial length of the drum (rotated PI/2 around Z)
    const turns = 128
    const pitch = h / turns
    for (let i = 0; i < turns; i++) {
      const y0 = i * pitch
      const wireGrad = ctx.createLinearGradient(0, y0, 0, y0 + pitch)
      wireGrad.addColorStop(0.0, '#1a1e26')
      wireGrad.addColorStop(0.22, '#5a6475')
      wireGrad.addColorStop(0.48, '#9aa5b6')
      wireGrad.addColorStop(0.66, '#697487')
      wireGrad.addColorStop(0.92, '#222731')
      wireGrad.addColorStop(1.0, '#14171e')
      ctx.fillStyle = wireGrad
      ctx.fillRect(0, y0, w, pitch)
    }

    // Subtle burnished bright brushed contact strip along the top wiper line
    const stripGrad = ctx.createLinearGradient(w * 0.44, 0, w * 0.56, 0)
    stripGrad.addColorStop(0, 'rgba(226, 232, 240, 0)')
    stripGrad.addColorStop(0.5, 'rgba(241, 245, 249, 0.42)')
    stripGrad.addColorStop(1, 'rgba(226, 232, 240, 0)')
    ctx.fillStyle = stripGrad
    ctx.fillRect(w * 0.44, 0, w * 0.12, h)
  })
}
