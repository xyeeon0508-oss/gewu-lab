import { useEffect, useState } from 'react'

/** Lightweight rolling FPS meter updating twice per second to avoid React overhead. */
export function useFps(): number {
  const [fps, setFps] = useState(60)

  useEffect(() => {
    let rafId = 0
    let frames = 0
    let lastSample = performance.now()

    const loop = (now: number) => {
      frames += 1
      const elapsed = now - lastSample
      if (elapsed >= 500) {
        setFps(Math.min(240, Math.round((frames * 1000) / elapsed)))
        frames = 0
        lastSample = now
      }
      rafId = requestAnimationFrame(loop)
    }

    rafId = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafId)
  }, [])

  return fps
}
