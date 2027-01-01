import { cases } from './cases.mjs'
export function replay(id, trace, faulty = false) {
  switch (id) {
    case 'finish':
      return trace.map(
        ({ open, duration, at }) => at >= open && at - open < duration + (faulty ? 1 : 0),
      )
    case 'photo': {
      const points = { A: 0, B: 0 }
      if (!trace.length) return points
      const first = Math.min(...trace.map((v) => v.tick))
      const winners = new Set(trace.filter((v) => v.tick === first).map((v) => v.player))
      for (const who of winners) {
        points[who] = faulty ? 2 : 2 / winners.size
        if (faulty) break
      }
      return points
    }
    case 'blur': {
      let active = true,
        held = false,
        x = 0
      const positions = []
      for (const e of trace) {
        if (e === 'blur') {
          active = false
          if (!faulty) held = false
        }
        if (e === 'focus') active = true
        if (e === 'down' && active) held = true
        if (e === 'up') held = false
        if (e === 'tick') {
          if (active && held) x++
          positions.push(x)
        }
      }
      return positions
    }
    case 'resume': {
      let elapsed = 0,
        last = 0,
        active = false
      return trace.map(({ ms, event }) => {
        if (active) elapsed += ms - last
        if (event === 'start' || event === 'resume') active = true
        if (event === 'pause') active = false
        if (event !== 'resume' || !faulty) last = ms
        return elapsed
      })
    }
    case 'scale':
      return trace.map(({ left, top, width, height, x, y }) => {
        const u = x - left,
          v = y - top
        if (u < 0 || v < 0 || u >= width || v >= height) return null
        return faulty ? [u, v] : [Math.floor((u * 960) / width), Math.floor((v * 540) / height)]
      })
    case 'drift': {
      let ticks = 0,
        credit = 0
      for (const dt of trace) {
        credit += dt * 60
        ticks += Math.floor(credit / 1000000)
        credit = faulty ? 0 : credit % 1000000
      }
      return { ticks, credit }
    }
    default:
      throw Error('Unknown case')
  }
}
export function scenario(id) {
  const row = cases.find((c) => c.id === id)
  if (!row) throw Error('Unknown case')
  return { ...row, observed: replay(id, row.trace, true), corrected: replay(id, row.trace) }
}
