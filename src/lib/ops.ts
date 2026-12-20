// Immutable layout edits. Each returns a new Layout (or throws with a reason
// the UI can show) so the React layer stays a thin shell.

import { PDU_DEFAULTS } from '../data/library'
import { canPlace, indexDevices, nextCableNumber, suggestCableType, usedPorts } from './calc'
import type { Connection, DeviceModel, FeedSide, Layout, Rack, RackDevice, Row, RowFacing } from './types'

type Lib = Map<string, DeviceModel>

let counter = 0
export const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

const mapRack = (layout: Layout, rackId: string, fn: (r: Rack) => Rack): Layout => ({
  ...layout,
  rows: layout.rows.map((row) => ({ ...row, racks: row.racks.map((r) => (r.id === rackId ? fn(r) : r)) })),
})

export function findRack(layout: Layout, rackId: string): Rack | undefined {
  for (const row of layout.rows) for (const r of row.racks) if (r.id === rackId) return r
  return undefined
}

const HOST_PREFIX: Record<string, string> = {
  server: 'srv',
  storage: 'stor',
  switch: 'sw',
  'patch-panel': 'pp',
  'cable-manager': 'cm',
  blanking: 'blank',
  pdu: 'pdu',
}

/** Suggested hostname: <rack>-<type>-U<nn>, lower-case. */
export function defaultHostname(rack: Rack, model: DeviceModel, u: number): string {
  return `${rack.name}-${HOST_PREFIX[model.category] ?? 'dev'}-u${String(u).padStart(2, '0')}`.toLowerCase()
}

export function addDevice(layout: Layout, lib: Lib, rackId: string, modelId: string, uPosition: number): Layout {
  const rack = findRack(layout, rackId)
  const model = lib.get(modelId)
  if (!rack || !model) throw new Error('Unknown rack or model')
  if (model.category === 'pdu') return setFeed(layout, rackId, 'A', modelId)
  const check = canPlace(rack, lib, uPosition, model.uHeight)
  if (!check.ok) throw new Error(check.reason)
  const passive = model.category === 'blanking' || model.category === 'cable-manager'
  const device: RackDevice = {
    id: newId('dev'),
    modelId,
    uPosition,
    hostname: passive ? '' : defaultHostname(rack, model, uPosition),
    assetTag: '',
    serial: '',
  }
  return mapRack(layout, rackId, (r) => ({ ...r, devices: [...r.devices, device] }))
}

export function moveDevice(layout: Layout, lib: Lib, rackId: string, deviceId: string, uPosition: number): Layout {
  const rack = findRack(layout, rackId)
  const dev = rack?.devices.find((d) => d.id === deviceId)
  const model = dev && lib.get(dev.modelId)
  if (!rack || !dev || !model) throw new Error('Unknown device')
  const check = canPlace(rack, lib, uPosition, model.uHeight, deviceId)
  if (!check.ok) throw new Error(check.reason)
  return mapRack(layout, rackId, (r) => ({
    ...r,
    devices: r.devices.map((d) => (d.id === deviceId ? { ...d, uPosition } : d)),
  }))
}

/** Remove a device and every connection that touched it. */
export function removeDevice(layout: Layout, deviceId: string): Layout {
  return {
    ...layout,
    rows: layout.rows.map((row) => ({
      ...row,
      racks: row.racks.map((r) => ({ ...r, devices: r.devices.filter((d) => d.id !== deviceId) })),
    })),
    connections: layout.connections.filter((c) => c.a.deviceId !== deviceId && c.b.deviceId !== deviceId),
  }
}

export function updateDevice(layout: Layout, deviceId: string, patch: Partial<RackDevice>): Layout {
  return {
    ...layout,
    rows: layout.rows.map((row) => ({
      ...row,
      racks: row.racks.map((r) => ({
        ...r,
        devices: r.devices.map((d) => (d.id === deviceId ? { ...d, ...patch, id: d.id } : d)),
      })),
    })),
  }
}

export function setFeed(layout: Layout, rackId: string, side: FeedSide, pduModelId: string | null): Layout {
  return mapRack(layout, rackId, (r) => {
    const key = side === 'A' ? 'feedA' : 'feedB'
    if (!pduModelId) return { ...r, [key]: null }
    const d = PDU_DEFAULTS[pduModelId] ?? { voltage: 208, breakerAmps: 30 }
    const prev = r[key]
    return {
      ...r,
      [key]: { pduModelId, voltage: d.voltage, breakerAmps: d.breakerAmps, circuit: prev?.circuit ?? '' },
    }
  })
}

export function updateFeed(layout: Layout, rackId: string, side: FeedSide, patch: Partial<NonNullable<Rack['feedA']>>): Layout {
  return mapRack(layout, rackId, (r) => {
    const key = side === 'A' ? 'feedA' : 'feedB'
    const cur = r[key]
    return cur ? { ...r, [key]: { ...cur, ...patch } } : r
  })
}

export function updateRack(layout: Layout, rackId: string, patch: Partial<Rack>): Layout {
  return mapRack(layout, rackId, (r) => ({ ...r, ...patch, id: r.id }))
}

export function emptyRack(name: string): Rack {
  return {
    id: newId('rack'),
    name,
    uHeight: 42,
    maxWeightKg: 1000,
    rackWeightKg: 130,
    devices: [],
    feedA: null,
    feedB: null,
  }
}

/** Row letter for index 0 -> A, 1 -> B, ... */
export const rowLetter = (i: number) => String.fromCharCode(65 + (i % 26))

export function addRack(layout: Layout, rowId: string): Layout {
  return {
    ...layout,
    rows: layout.rows.map((row, i) => {
      if (row.id !== rowId) return row
      const name = `${rowLetter(i)}${String(row.racks.length + 1).padStart(2, '0')}`
      return { ...row, racks: [...row.racks, emptyRack(name)] }
    }),
  }
}

export function removeRack(layout: Layout, rackId: string): Layout {
  const rack = findRack(layout, rackId)
  const ids = new Set(rack?.devices.map((d) => d.id) ?? [])
  return {
    ...layout,
    rows: layout.rows.map((row) => ({ ...row, racks: row.racks.filter((r) => r.id !== rackId) })),
    connections: layout.connections.filter((c) => !ids.has(c.a.deviceId) && !ids.has(c.b.deviceId)),
  }
}

export function addRow(layout: Layout): Layout {
  const i = layout.rows.length
  // Alternate facing so new rows form hot/cold aisles with the previous row.
  const prev = layout.rows[i - 1]
  const facing: RowFacing = prev ? (prev.facing === 'north' ? 'south' : 'north') : 'south'
  const row: Row = { id: newId('row'), name: `Row ${rowLetter(i)}`, facing, racks: [emptyRack(`${rowLetter(i)}01`)] }
  return { ...layout, rows: [...layout.rows, row] }
}

export function updateRow(layout: Layout, rowId: string, patch: Partial<Row>): Layout {
  return { ...layout, rows: layout.rows.map((r) => (r.id === rowId ? { ...r, ...patch, id: r.id } : r)) }
}

export function removeRow(layout: Layout, rowId: string): Layout {
  const row = layout.rows.find((r) => r.id === rowId)
  let next = layout
  for (const rack of row?.racks ?? []) next = removeRack(next, rack.id)
  return { ...next, rows: next.rows.filter((r) => r.id !== rowId) }
}

export function addConnection(layout: Layout, lib: Lib, a: Connection['a'], b: Connection['b']): Layout {
  const devices = indexDevices(layout, lib)
  const da = devices.get(a.deviceId)
  const db = devices.get(b.deviceId)
  if (!da?.model || !db?.model) throw new Error('Pick two devices')
  if (a.deviceId === b.deviceId) throw new Error('Pick two different devices')
  for (const [loc, end] of [[da, a], [db, b]] as const) {
    if (end.port < 1 || end.port > loc.model!.ports) throw new Error(`${loc.device.hostname} has no port ${end.port}`)
    if (usedPorts(layout, end.deviceId).has(end.port))
      throw new Error(`${loc.device.hostname || loc.model!.name} port ${end.port} is already patched`)
  }
  const conn: Connection = {
    id: newId('cab'),
    num: nextCableNumber(layout),
    a,
    b,
    cableType: suggestCableType(da.model.portType, db.model.portType),
  }
  return { ...layout, connections: [...layout.connections, conn] }
}

export function removeConnection(layout: Layout, id: string): Layout {
  return { ...layout, connections: layout.connections.filter((c) => c.id !== id) }
}

export function updateConnection(layout: Layout, id: string, patch: Partial<Connection>): Layout {
  return { ...layout, connections: layout.connections.map((c) => (c.id === id ? { ...c, ...patch, id: c.id } : c)) }
}

/**
 * Patch free ports on `fromId` to free ports on `toId` one-for-one, in port
 * order (e.g. patch panel ports 1-24 to switch ports 1-24). Returns the new
 * layout and how many cables were added.
 */
export function autoPatch(layout: Layout, lib: Lib, fromId: string, toId: string, count?: number): { layout: Layout; added: number } {
  const devices = indexDevices(layout, lib)
  const from = devices.get(fromId)
  const to = devices.get(toId)
  if (!from?.model || !to?.model) throw new Error('Pick two devices')
  if (fromId === toId) throw new Error('Pick two different devices')
  const usedFrom = usedPorts(layout, fromId)
  const usedTo = usedPorts(layout, toId)
  const freeFrom = Array.from({ length: from.model.ports }, (_, i) => i + 1).filter((p) => !usedFrom.has(p))
  const freeTo = Array.from({ length: to.model.ports }, (_, i) => i + 1).filter((p) => !usedTo.has(p))
  const n = Math.min(freeFrom.length, freeTo.length, count ?? Infinity)
  let next = layout
  for (let i = 0; i < n; i++) {
    next = addConnection(next, lib, { deviceId: fromId, port: freeFrom[i] }, { deviceId: toId, port: freeTo[i] })
  }
  return { layout: next, added: n }
}

export function blankLayout(): Layout {
  return {
    schemaVersion: 1,
    name: 'New data hall',
    site: 'SITE1',
    room: 'H1',
    rows: [
      { id: newId('row'), name: 'Row A', facing: 'south', racks: [emptyRack('A01'), emptyRack('A02')] },
      { id: newId('row'), name: 'Row B', facing: 'north', racks: [emptyRack('B01'), emptyRack('B02')] },
    ],
    connections: [],
  }
}

/** Fill every interior gap of a rack with 1U blanking panels. */
export function fillBlanks(layout: Layout, lib: Lib, rackId: string): Layout {
  const rack = findRack(layout, rackId)
  if (!rack) return layout
  let next = layout
  for (let u = 1; u <= rack.uHeight; u++) {
    const r = findRack(next, rackId)!
    if (canPlace(r, lib, u, 1).ok) next = addDevice(next, lib, rackId, 'blank-1u', u)
  }
  return next
}
