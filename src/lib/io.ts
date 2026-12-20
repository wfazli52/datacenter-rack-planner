// Save / load layouts as JSON with structural validation so a hand-edited
// or corrupted file fails loudly instead of half-loading.

import type { Layout } from './types'

export class LayoutParseError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function req(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new LayoutParseError(msg)
}

export function serializeLayout(layout: Layout): string {
  return JSON.stringify(layout, null, 2)
}

export function parseLayout(text: string): Layout {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new LayoutParseError('File is not valid JSON')
  }
  req(isObj(data), 'Top level must be an object')
  req(data.schemaVersion === 1, `Unsupported schemaVersion ${String(data.schemaVersion)} (expected 1)`)
  req(typeof data.name === 'string', 'name must be a string')
  req(typeof data.site === 'string', 'site must be a string')
  req(typeof data.room === 'string', 'room must be a string')
  req(Array.isArray(data.rows), 'rows must be an array')
  req(Array.isArray(data.connections), 'connections must be an array')

  const ids = new Set<string>()
  data.rows.forEach((row: unknown, ri: number) => {
    req(isObj(row), `rows[${ri}] must be an object`)
    req(typeof row.id === 'string' && typeof row.name === 'string', `rows[${ri}] needs id and name`)
    req(row.facing === 'north' || row.facing === 'south', `rows[${ri}].facing must be north or south`)
    req(Array.isArray(row.racks), `rows[${ri}].racks must be an array`)
    row.racks.forEach((rack: unknown, ki: number) => {
      const at = `rows[${ri}].racks[${ki}]`
      req(isObj(rack), `${at} must be an object`)
      req(typeof rack.id === 'string' && typeof rack.name === 'string', `${at} needs id and name`)
      req(typeof rack.uHeight === 'number' && rack.uHeight > 0, `${at}.uHeight must be a positive number`)
      req(typeof rack.maxWeightKg === 'number', `${at}.maxWeightKg must be a number`)
      req(Array.isArray(rack.devices), `${at}.devices must be an array`)
      for (const side of ['feedA', 'feedB'] as const) {
        const f = rack[side]
        if (f === null || f === undefined) continue
        req(isObj(f), `${at}.${side} must be an object or null`)
        req(f.voltage === 120 || f.voltage === 208, `${at}.${side}.voltage must be 120 or 208`)
        req(typeof f.breakerAmps === 'number' && f.breakerAmps > 0, `${at}.${side}.breakerAmps must be > 0`)
      }
      rack.devices.forEach((d: unknown, di: number) => {
        req(isObj(d), `${at}.devices[${di}] must be an object`)
        req(typeof d.id === 'string' && typeof d.modelId === 'string', `${at}.devices[${di}] needs id and modelId`)
        req(typeof d.uPosition === 'number', `${at}.devices[${di}].uPosition must be a number`)
        req(!ids.has(d.id), `Duplicate device id ${d.id}`)
        ids.add(d.id)
      })
    })
  })
  data.connections.forEach((c: unknown, ci: number) => {
    req(isObj(c) && isObj(c.a) && isObj(c.b), `connections[${ci}] needs a and b ends`)
  })

  const layout = data as unknown as Layout
  // Back-fill optional fields so the UI never sees undefined.
  for (const row of layout.rows)
    for (const rack of row.racks) {
      rack.rackWeightKg ??= 130
      rack.feedA ??= null
      rack.feedB ??= null
      for (const d of rack.devices) {
        d.hostname ??= ''
        d.assetTag ??= ''
        d.serial ??= ''
      }
    }
  return layout
}
