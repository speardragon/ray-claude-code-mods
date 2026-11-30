// How long the main thread has worked: the turn in progress, by the second, and the session's sum of
// finished turns. A subagent's turns are not counted.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Timer } from 'claude-code'

import type { Work } from '../types'

const workAtom = atom({ plugin: 'status-line', key: 'work' } as const, { doneMs: 0 } as Work)

const SECOND_MS = 1000

// The second-by-second tick runs only while a turn is in progress: idle, nothing redraws.
export type WorkTicker = { timer?: Timer }

async function tick($: EngineInterface): Promise<void> {
  const [work, now] = await Promise.all([read($, workAtom), $.clock.now()])
  if (work.startedAt === undefined) return
  const seconds = Math.max(0, Math.floor((now - work.startedAt) / SECOND_MS))
  if (seconds !== work.seconds) await update($, workAtom, current => ({ ...current, seconds }))
}

function startTicking($: EngineInterface, ticker: WorkTicker): void {
  ticker.timer?.cancel()
  ticker.timer = $.clock.every(SECOND_MS, () => void tick($))
}

export function stopTicking(ticker: WorkTicker): void {
  ticker.timer?.cancel()
  delete ticker.timer
}

export async function startTurn($: EngineInterface, ticker: WorkTicker): Promise<void> {
  const now = await $.clock.now()
  await update($, workAtom, work => ({ doneMs: work.doneMs, startedAt: now, seconds: 0 }))
  startTicking($, ticker)
}

// The engine's own measure of the turn, so the sum matches the `Baked for 3s` lines.
export async function endTurn($: EngineInterface, ticker: WorkTicker, durationMs: number): Promise<void> {
  stopTicking(ticker)
  await update($, workAtom, work => ({ doneMs: work.doneMs + Math.max(0, durationMs) }))
}

// A reload drops the module's timer while a turn is still in progress: the time moves on again.
export async function resumeTurn($: EngineInterface, ticker: WorkTicker): Promise<void> {
  if ((await read($, workAtom)).startedAt !== undefined) startTicking($, ticker)
}
