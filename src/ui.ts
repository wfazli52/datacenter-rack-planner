import type { Severity } from './lib/calc'
import type { DeviceCategory } from './lib/types'

export const UPX = 18 // pixels per rack unit in the elevation

export const CATEGORY_STYLE: Record<DeviceCategory, { bg: string; border: string; label: string }> = {
  server: { bg: 'bg-sky-700/80', border: 'border-sky-400', label: 'Servers' },
  storage: { bg: 'bg-violet-700/80', border: 'border-violet-400', label: 'Storage' },
  switch: { bg: 'bg-emerald-700/80', border: 'border-emerald-400', label: 'Switches' },
  'patch-panel': { bg: 'bg-amber-700/80', border: 'border-amber-400', label: 'Patch panels' },
  'cable-manager': { bg: 'bg-zinc-700', border: 'border-zinc-500', label: 'Cable managers' },
  blanking: { bg: 'bg-zinc-800', border: 'border-zinc-600', label: 'Blanking panels' },
  pdu: { bg: 'bg-rose-800/80', border: 'border-rose-400', label: 'PDUs (0U, drop on A/B rail)' },
}

export const SEVERITY_STYLE: Record<Severity, string> = {
  ok: 'text-emerald-300 bg-emerald-900/40 border-emerald-700',
  info: 'text-sky-200 bg-sky-900/40 border-sky-700',
  warning: 'text-amber-200 bg-amber-900/40 border-amber-600',
  critical: 'text-rose-200 bg-rose-900/50 border-rose-600',
}

export const SEVERITY_DOT: Record<Severity, string> = {
  ok: 'bg-emerald-400',
  info: 'bg-sky-400',
  warning: 'bg-amber-400',
  critical: 'bg-rose-500',
}

export function download(filename: string, text: string, mime = 'text/plain') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const fmt = (n: number, dp = 1) => n.toLocaleString(undefined, { maximumFractionDigits: dp, minimumFractionDigits: dp })
export const fmt0 = (n: number) => Math.round(n).toLocaleString()

/** Drag payload shared between the library, elevation and rails. */
export type DragItem =
  | { kind: 'model'; modelId: string }
  | { kind: 'device'; deviceId: string; rackId: string; grabOffset: number }
