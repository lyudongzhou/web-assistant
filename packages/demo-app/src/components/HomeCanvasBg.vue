<template>
  <canvas
    ref="canvasRef"
    class="home-canvas"
    :class="{ 'is-subtle': intensity === 'subtle' }"
    aria-hidden="true"
  ></canvas>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

withDefaults(
  defineProps<{
    /** full = 首页完整流光星图；subtle = 内页克制背景，不干扰表格与文档阅读 */
    intensity?: 'full' | 'subtle'
  }>(),
  { intensity: 'full' },
)

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  color: string
  alpha: number
  phase: number
}

interface Ripple {
  x: number
  y: number
  radius: number
  maxRadius: number
  alpha: number
  color: string
}

const canvasRef = ref<HTMLCanvasElement | null>(null)

const PALETTE = [
  '37, 99, 235',   // cobalt
  '6, 182, 212',   // cyan
  '99, 102, 241',  // indigo
  '16, 185, 129',  // emerald
  '245, 158, 11',  // amber
]

let rafId = 0
let width = 0
let height = 0
let dpr = 1
let particles: Particle[] = []
const ripples: Ripple[] = []

const pointer = {
  x: -9999,
  y: -9999,
  tx: -9999,
  ty: -9999,
  active: false,
}

let reducedMotion = false
let startTime = 0

function initParticles(w: number, h: number): void {
  const count = Math.min(56, Math.max(26, Math.floor((w * h) / 26000)))
  particles = Array.from({ length: count }, (_, idx) => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.42,
    vy: (Math.random() - 0.5) * 0.42,
    radius: 1.6 + Math.random() * 2.2,
    color: PALETTE[idx % PALETTE.length],
    alpha: 0.35 + Math.random() * 0.4,
    phase: Math.random() * Math.PI * 2,
  }))
}

function drawAuroraRibbons(ctx: CanvasRenderingContext2D, t: number): void {
  const mx = pointer.active ? (pointer.x / Math.max(1, width) - 0.5) * 44 : 0
  const my = pointer.active ? (pointer.y / Math.max(1, height) - 0.5) * 28 : 0

  // Soft ambient aurora orbs
  const orbs = [
    {
      cx: width * 0.22 + Math.sin(t * 0.28) * 60 + mx * 0.6,
      cy: height * 0.22 + Math.cos(t * 0.22) * 40 + my * 0.6,
      r: Math.max(width, height) * 0.34,
      rgba: 'rgba(59, 130, 246, 0.13)',
    },
    {
      cx: width * 0.8 + Math.cos(t * 0.24) * 70 - mx * 0.5,
      cy: height * 0.28 + Math.sin(t * 0.31) * 48 + my * 0.4,
      r: Math.max(width, height) * 0.3,
      rgba: 'rgba(6, 182, 212, 0.11)',
    },
    {
      cx: width * 0.52 + Math.sin(t * 0.19) * 80 + mx * 0.3,
      cy: height * 0.84 + Math.cos(t * 0.25) * 40 - my * 0.5,
      r: Math.max(width, height) * 0.32,
      rgba: 'rgba(16, 185, 129, 0.1)',
    },
  ]

  for (const orb of orbs) {
    const grad = ctx.createRadialGradient(orb.cx, orb.cy, 0, orb.cx, orb.cy, orb.r)
    grad.addColorStop(0, orb.rgba)
    grad.addColorStop(0.55, orb.rgba.replace(/0\.\d+\)/, '0.03)'))
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, width, height)
  }

  // Flowing silk wave ribbons
  const waves = [
    { yBase: height * 0.34, amp: 34, freq: 0.0024, speed: 0.65, color: 'rgba(37, 99, 235, 0.11)', lw: 1.5 },
    { yBase: height * 0.42, amp: 28, freq: 0.0031, speed: -0.5, color: 'rgba(6, 182, 212, 0.10)', lw: 1.25 },
    { yBase: height * 0.68, amp: 38, freq: 0.0021, speed: 0.42, color: 'rgba(99, 102, 241, 0.09)', lw: 1.4 },
  ]

  for (const w of waves) {
    ctx.beginPath()
    const step = Math.max(18, Math.floor(width / 64))
    for (let x = -step; x <= width + step; x += step) {
      const y =
        w.yBase +
        Math.sin(x * w.freq + t * w.speed) * w.amp +
        Math.cos(x * w.freq * 0.55 - t * w.speed * 0.7) * (w.amp * 0.45) +
        my * 0.25
      if (x === -step) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = w.color
    ctx.lineWidth = w.lw
    ctx.stroke()
  }
}

function drawTactileDotGrid(ctx: CanvasRenderingContext2D): void {
  const gap = 42
  const maxDist = 170
  const cols = Math.ceil(width / gap)
  const rows = Math.ceil(height / gap)

  for (let r = 0; r <= rows; r++) {
    const y = r * gap
    for (let c = 0; c <= cols; c++) {
      const x = c * gap
      let radius = 0.85
      let alpha = 0.085
      if (pointer.active) {
        const dx = x - pointer.x
        const dy = y - pointer.y
        const dist = Math.hypot(dx, dy)
        if (dist < maxDist) {
          const factor = 1 - dist / maxDist
          radius = 0.85 + factor * 1.45
          alpha = 0.085 + factor * 0.28
        }
      }
      ctx.fillStyle = `rgba(37, 99, 235, ${alpha.toFixed(3)})`
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }
}

function drawConstellation(ctx: CanvasRenderingContext2D, t: number): void {
  const linkDist = 152
  const cursorDist = 185

  for (const p of particles) {
    if (!reducedMotion) {
      p.x += p.vx
      p.y += p.vy

      if (pointer.active) {
        const dx = pointer.x - p.x
        const dy = pointer.y - p.y
        const dist = Math.hypot(dx, dy)
        if (dist > 28 && dist < cursorDist) {
          const pull = (1 - dist / cursorDist) * 0.022
          p.vx += (dx / dist) * pull
          p.vy += (dy / dist) * pull
        }
      }

      // Gentle damping
      p.vx *= 0.992
      p.vy *= 0.992
      const speed = Math.hypot(p.vx, p.vy)
      if (speed < 0.12) {
        p.vx += (Math.random() - 0.5) * 0.04
        p.vy += (Math.random() - 0.5) * 0.04
      } else if (speed > 1.25) {
        p.vx = (p.vx / speed) * 1.25
        p.vy = (p.vy / speed) * 1.25
      }

      if (p.x < -20) p.x = width + 20
      else if (p.x > width + 20) p.x = -20
      if (p.y < -20) p.y = height + 20
      else if (p.y > height + 20) p.y = -20
    }
  }

  // Draw links between nearby nodes
  for (let i = 0; i < particles.length; i++) {
    const a = particles[i]
    for (let j = i + 1; j < particles.length; j++) {
      const b = particles[j]
      const dx = a.x - b.x
      const dy = a.y - b.y
      const dist = Math.hypot(dx, dy)
      if (dist < linkDist) {
        const opacity = (1 - dist / linkDist) * 0.2
        const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
        grad.addColorStop(0, `rgba(${a.color}, ${opacity.toFixed(3)})`)
        grad.addColorStop(1, `rgba(${b.color}, ${opacity.toFixed(3)})`)
        ctx.strokeStyle = grad
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }

    // Cursor tether beam
    if (pointer.active) {
      const dx = a.x - pointer.x
      const dy = a.y - pointer.y
      const dist = Math.hypot(dx, dy)
      if (dist < cursorDist) {
        const opacity = (1 - dist / cursorDist) * 0.28
        ctx.strokeStyle = `rgba(${a.color}, ${opacity.toFixed(3)})`
        ctx.lineWidth = 1.15
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(pointer.x, pointer.y)
        ctx.stroke()
      }
    }
  }

  // Draw glowing nodes
  for (const p of particles) {
    const pulse = 0.8 + 0.2 * Math.sin(t * 2.2 + p.phase)
    const r = p.radius * pulse
    // Soft outer halo
    ctx.fillStyle = `rgba(${p.color}, ${(p.alpha * 0.24).toFixed(3)})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, r * 3.1, 0, Math.PI * 2)
    ctx.fill()
    // Crisp core
    ctx.fillStyle = `rgba(${p.color}, ${(p.alpha * 0.92).toFixed(3)})`
    ctx.beginPath()
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawCursorAndRipples(ctx: CanvasRenderingContext2D): void {
  if (pointer.active) {
    const grad = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 160)
    grad.addColorStop(0, 'rgba(37, 99, 235, 0.085)')
    grad.addColorStop(0.5, 'rgba(6, 182, 212, 0.035)')
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(pointer.x, pointer.y, 160, 0, Math.PI * 2)
    ctx.fill()
  }

  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i]
    r.radius += 3.6
    r.alpha *= 0.945
    if (r.alpha < 0.01 || r.radius > r.maxRadius) {
      ripples.splice(i, 1)
      continue
    }
    ctx.strokeStyle = `rgba(${r.color}, ${r.alpha.toFixed(3)})`
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function renderFrame(now: number): void {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  if (!startTime) startTime = now
  const t = (now - startTime) * 0.001

  // Smooth cursor interpolation
  if (pointer.active) {
    pointer.x += (pointer.tx - pointer.x) * 0.14
    pointer.y += (pointer.ty - pointer.y) * 0.14
  }

  ctx.clearRect(0, 0, width, height)
  drawAuroraRibbons(ctx, t)
  drawTactileDotGrid(ctx)
  drawConstellation(ctx, t)
  drawCursorAndRipples(ctx)

  if (!reducedMotion && !document.hidden) {
    rafId = requestAnimationFrame(renderFrame)
  }
}

function resize(): void {
  const canvas = canvasRef.value
  if (!canvas) return
  width = window.innerWidth
  height = window.innerHeight
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.floor(width * dpr)
  canvas.height = Math.floor(height * dpr)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const ctx = canvas.getContext('2d')
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  initParticles(width, height)
  if (reducedMotion) renderFrame(performance.now())
}

function onPointerMove(e: PointerEvent): void {
  if (!pointer.active) {
    pointer.x = e.clientX
    pointer.y = e.clientY
  }
  pointer.tx = e.clientX
  pointer.ty = e.clientY
  pointer.active = true
}

function onPointerLeave(): void {
  pointer.active = false
}

function onPointerDown(e: PointerEvent): void {
  if (reducedMotion) return
  ripples.push({
    x: e.clientX,
    y: e.clientY,
    radius: 6,
    maxRadius: 190,
    alpha: 0.42,
    color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
  })
}

function onVisibilityChange(): void {
  if (!document.hidden && !reducedMotion) {
    cancelAnimationFrame(rafId)
    rafId = requestAnimationFrame(renderFrame)
  }
}

onMounted(() => {
  reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  resize()
  window.addEventListener('resize', resize, { passive: true })
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerdown', onPointerDown, { passive: true })
  document.addEventListener('mouseleave', onPointerLeave, { passive: true })
  document.addEventListener('visibilitychange', onVisibilityChange)
  rafId = requestAnimationFrame(renderFrame)
})

onUnmounted(() => {
  cancelAnimationFrame(rafId)
  window.removeEventListener('resize', resize)
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('mouseleave', onPointerLeave)
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<style scoped>
.home-canvas {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  pointer-events: none;
  z-index: -1;
  opacity: 1;
  transition: opacity 0.45s cubic-bezier(0.16, 1, 0.3, 1);
}
.home-canvas.is-subtle {
  opacity: 0.52;
}
</style>
