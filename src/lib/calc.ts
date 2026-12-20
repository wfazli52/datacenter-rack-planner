// Pure calculation logic for the rack planner. No React, no DOM: every
// function takes plain data and returns plain data so it is easy to test.

import type {
  CableType,
  Connection,
  DeviceModel,
  FeedSide,
  Layout,
  PortType,
  PowerFeed,
  Rack,
  RackDevice,
  Row,
  Voltage,
} from './types'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** NEC 210.19/210.20: continuous loads limited to 80% of breaker rating. */
export const CONTINUOUS_LOAD_FACTOR = 0.8
/** 1 W of IT load becomes 3.412 BTU/hr of heat. */
export const BTU_PER_WATT = 3.412
/** 1 ton of cooling = 12,000 BTU/hr. */
export const BTU_PER_TON = 12_000
export const KG_PER_LB = 0.45359237
/** EIA-310 rack unit = 1.75 in = 44.45 mm. */
export const RACK_UNIT_M = 0.04445
/** Standard pre-terminated patch cord lengths stocked in most DCs (metres). */
export const STANDARD_CABLE_LENGTHS_M = [0.5, 1, 1.5, 2, 3, 5, 7, 10, 15, 20, 30, 50]

export type Severity = 'ok' | 'info' | 'warning' | 'critical'

export interface Finding {
  severity: Severity
  message: string
}

type Lib = Map<string, DeviceModel>

const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp

// ---------------------------------------------------------------------------
// Electrical
// ---------------------------------------------------------------------------

/** Single-phase current: I = P / (V x PF). */
export function amps(watts: number, voltage: number, powerFactor = 1): number {
  if (voltage <= 0) throw new Error('voltage must be > 0')
  if (powerFactor <= 0 || powerFactor > 1) throw new Error('power factor must be in (0, 1]')
  return watts / (voltage * powerFactor)
}

/** Usable continuous amps on a breaker after the 80% rule. */
export function deratedAmps(breakerAmps: number): number {
  return breakerAmps * CONTINUOUS_LOAD_FACTOR
}

/** Usable continuous watts on a single-phase circuit after derating. */
export function feedCapacityWatts(feed: Pick<PowerFeed, 'voltage' | 'breakerAmps'>): number {
  return deratedAmps(feed.breakerAmps) * feed.voltage
}

export function btuPerHour(watts: number): number {
  return watts * BTU_PER_WATT
}

export function coolingTons(watts: number): number {
  return btuPerHour(watts) / BTU_PER_TON
}

export const kgToLb = (kg: number) => kg / KG_PER_LB

// ---------------------------------------------------------------------------
// Rack space
// ---------------------------------------------------------------------------

export interface PlacementResult {
  ok: boolean
  reason?: string
}

/** Rack units [lo..hi] a device occupies. */
export function occupiedUnits(uPosition: number, uHeight: number): number[] {
  return Array.from({ length: uHeight }, (_, i) => uPosition + i)
}

/**
 * Can a device of `uHeight` sit with its bottom edge at `uPosition`?
 * `ignoreDeviceId` lets a device be moved over its own current slot.
 */
export function canPlace(
  rack: Rack,
  lib: Lib,
  uPosition: number,
  uHeight: number,
  ignoreDeviceId?: string,
): PlacementResult {
  if (!Number.isInteger(uPosition) || uPosition < 1) return { ok: false, reason: 'Below U1' }
  if (uHeight < 1) return { ok: false, reason: 'Zero-U devices mount on the PDU rails' }
  const top = uPosition + uHeight - 1
  if (top > rack.uHeight) return { ok: false, reason: `Top edge U${top} is above U${rack.uHeight}` }
  for (const d of rack.devices) {
    if (d.id === ignoreDeviceId) continue
    const m = lib.get(d.modelId)
    if (!m) continue
    const dTop = d.uPosition + m.uHeight - 1
    if (uPosition <= dTop && top >= d.uPosition) {
      return { ok: false, reason: `Overlaps ${d.hostname || m.name} at U${d.uPosition}` }
    }
  }
  return { ok: true }
}

/** Map of U number -> device occupying it. */
export function unitMap(rack: Rack, lib: Lib): Map<number, RackDevice> {
  const map = new Map<number, RackDevice>()
  for (const d of rack.devices) {
    const m = lib.get(d.modelId)
    if (!m) continue
    for (const u of occupiedUnits(d.uPosition, m.uHeight)) map.set(u, d)
  }
  return map
}

/** Lowest free position that fits `uHeight`, searching top-down if `fromTop`. */
export function findFreeSlot(rack: Rack, lib: Lib, uHeight: number, fromTop = false): number | null {
  const positions = Array.from({ length: rack.uHeight - uHeight + 1 }, (_, i) => i + 1)
  if (fromTop) positions.reverse()
  for (const u of positions) if (canPlace(rack, lib, u, uHeight).ok) return u
  return null
}

export interface SpaceSummary {
  usedU: number
  freeU: number
  blankedU: number
  /** Contiguous runs of empty U: [bottom, top]. */
  gaps: Array<[number, number]>
}

export function rackSpace(rack: Rack, lib: Lib): SpaceSummary {
  const map = unitMap(rack, lib)
  let blankedU = 0
  for (const d of new Set(map.values())) {
    const m = lib.get(d.modelId)!
    if (m.category === 'blanking') blankedU += m.uHeight
  }
  const gaps: Array<[number, number]> = []
  let start: number | null = null
  for (let u = 1; u <= rack.uHeight + 1; u++) {
    const empty = u <= rack.uHeight && !map.has(u)
    if (empty && start === null) start = u
    if (!empty && start !== null) {
      gaps.push([start, u - 1])
      start = null
    }
  }
  return { usedU: map.size, freeU: rack.uHeight - map.size, blankedU, gaps }
}

// ---------------------------------------------------------------------------
// Power budget (A+B redundant feeds)
// ---------------------------------------------------------------------------

export interface FeedLoad {
  side: FeedSide
  present: boolean
  voltage: Voltage | null
  breakerAmps: number
  /** 80% of breaker. */
  deratedAmps: number
  /** Normal operation: both feeds healthy, dual-corded loads share 50/50. */
  normalWatts: number
  normalAmps: number
  /** If the OTHER feed fails, this feed carries every dual-corded load. */
  failoverWatts: number
  failoverAmps: number
  normalUtilization: number
  failoverUtilization: number
}

export interface PowerBudget {
  totalWatts: number
  /** Totals expressed at both common DC voltages, for comparison. */
  ampsAt208: number
  ampsAt120: number
  feeds: { A: FeedLoad; B: FeedLoad }
  redundant: boolean
  singleCordedDevices: RackDevice[]
  status: Severity
  findings: Finding[]
}

function emptyFeed(side: FeedSide, feed: PowerFeed | null): FeedLoad {
  return {
    side,
    present: !!feed,
    voltage: feed?.voltage ?? null,
    breakerAmps: feed?.breakerAmps ?? 0,
    deratedAmps: feed ? deratedAmps(feed.breakerAmps) : 0,
    normalWatts: 0,
    normalAmps: 0,
    failoverWatts: 0,
    failoverAmps: 0,
    normalUtilization: 0,
    failoverUtilization: 0,
  }
}

const worst = (a: Severity, b: Severity): Severity => {
  const order: Severity[] = ['ok', 'info', 'warning', 'critical']
  return order.indexOf(a) >= order.indexOf(b) ? a : b
}

/**
 * Compute per-feed load for a rack.
 *
 * Model:
 *  - Dual-corded devices (psuCount >= 2) split load evenly across A and B in
 *    normal operation; on loss of one feed the survivor carries 100%.
 *  - Single-corded devices draw 100% from their assigned feed (default A) and
 *    go dark if that feed fails.
 *  - If only one feed exists, everything lands on it.
 *  - Each feed must stay <= 80% of its breaker in the failover case for the
 *    rack to be truly A+B redundant.
 */
export function rackPower(rack: Rack, lib: Lib): PowerBudget {
  const A = emptyFeed('A', rack.feedA)
  const B = emptyFeed('B', rack.feedB)
  const findings: Finding[] = []
  const singleCorded: RackDevice[] = []
  let total = 0

  for (const d of rack.devices) {
    const m = lib.get(d.modelId)
    if (!m || m.watts <= 0) continue
    total += m.watts
    const dual = m.psuCount >= 2
    if (!dual) singleCorded.push(d)

    if (A.present && B.present) {
      if (dual) {
        A.normalWatts += m.watts / 2
        B.normalWatts += m.watts / 2
        A.failoverWatts += m.watts
        B.failoverWatts += m.watts
      } else {
        const side = d.feed ?? 'A'
        const f = side === 'A' ? A : B
        f.normalWatts += m.watts
        f.failoverWatts += m.watts
        // Survivor keeps its own single-corded loads; the other side's go dark.
      }
    } else {
      const f = A.present ? A : B.present ? B : null
      if (f) {
        f.normalWatts += m.watts
        f.failoverWatts += m.watts
      }
    }
  }

  for (const f of [A, B]) {
    if (!f.present || !f.voltage) continue
    f.normalAmps = amps(f.normalWatts, f.voltage)
    f.failoverAmps = amps(f.failoverWatts, f.voltage)
    f.normalUtilization = f.deratedAmps ? f.normalAmps / f.deratedAmps : 0
    f.failoverUtilization = f.deratedAmps ? f.failoverAmps / f.deratedAmps : 0
  }

  let status: Severity = 'ok'
  const add = (severity: Severity, message: string) => {
    findings.push({ severity, message })
    status = worst(status, severity)
  }

  if (!A.present && !B.present) {
    if (total > 0) add('critical', 'No PDU installed: rack has powered equipment but no feed')
  } else if (!A.present || !B.present) {
    add('warning', `Only feed ${A.present ? 'A' : 'B'} installed: no A+B redundancy`)
  }

  for (const f of [A, B]) {
    if (!f.present) continue
    const label = `Feed ${f.side} (${f.voltage}V/${f.breakerAmps}A, ${round(f.deratedAmps, 1)}A usable)`
    if (f.normalAmps > f.breakerAmps) {
      add('critical', `${label}: ${round(f.normalAmps, 1)}A exceeds breaker rating, will trip`)
    } else if (f.normalAmps > f.deratedAmps) {
      add('critical', `${label}: ${round(f.normalAmps, 1)}A exceeds 80% continuous-load limit`)
    } else if (A.present && B.present && f.failoverAmps > f.deratedAmps) {
      add(
        'warning',
        `${label}: failover load ${round(f.failoverAmps, 1)}A exceeds 80% limit, losing feed ${
          f.side === 'A' ? 'B' : 'A'
        } would overload it`,
      )
    } else if (f.normalUtilization > 0.9) {
      add('info', `${label}: ${Math.round(f.normalUtilization * 100)}% of derated capacity in use`)
    }
  }

  if (singleCorded.length > 0 && A.present && B.present) {
    add(
      'info',
      `${singleCorded.length} single-corded device(s) lose power if their feed fails (consider an ATS)`,
    )
  }

  const redundant =
    A.present &&
    B.present &&
    A.failoverAmps <= A.deratedAmps &&
    B.failoverAmps <= B.deratedAmps &&
    singleCorded.length === 0

  return {
    totalWatts: total,
    ampsAt208: amps(total, 208),
    ampsAt120: amps(total, 120),
    feeds: { A, B },
    redundant,
    singleCordedDevices: singleCorded,
    status,
    findings,
  }
}

// ---------------------------------------------------------------------------
// Heat & weight
// ---------------------------------------------------------------------------

export interface HeatLoad {
  watts: number
  btuPerHour: number
  tons: number
  kw: number
}

export function rackHeat(rack: Rack, lib: Lib): HeatLoad {
  const watts = rack.devices.reduce((s, d) => s + (lib.get(d.modelId)?.watts ?? 0), 0)
  return { watts, btuPerHour: btuPerHour(watts), tons: coolingTons(watts), kw: watts / 1000 }
}

export interface WeightCheck {
  equipmentKg: number
  totalKg: number
  totalLb: number
  capacityKg: number
  utilization: number
  status: Severity
  findings: Finding[]
}

export function rackWeight(rack: Rack, lib: Lib): WeightCheck {
  let equipmentKg = rack.devices.reduce((s, d) => s + (lib.get(d.modelId)?.weightKg ?? 0), 0)
  for (const f of [rack.feedA, rack.feedB]) if (f) equipmentKg += lib.get(f.pduModelId)?.weightKg ?? 0
  const totalKg = equipmentKg + rack.rackWeightKg
  const utilization = rack.maxWeightKg > 0 ? equipmentKg / rack.maxWeightKg : 0
  const findings: Finding[] = []
  let status: Severity = 'ok'
  if (utilization > 1) {
    status = 'critical'
    findings.push({
      severity: 'critical',
      message: `Equipment weight ${round(equipmentKg, 1)} kg exceeds rack rating ${rack.maxWeightKg} kg`,
    })
  } else if (utilization > 0.8) {
    status = 'warning'
    findings.push({ severity: 'warning', message: `Rack loaded to ${Math.round(utilization * 100)}% of weight rating` })
  }

  // Tip-over risk: heavy gear should be low in the rack.
  const mid = rack.uHeight / 2
  for (const d of rack.devices) {
    const m = lib.get(d.modelId)
    if (m && m.weightKg >= 40 && d.uPosition > mid) {
      findings.push({
        severity: 'warning',
        message: `${d.hostname || m.name} (${m.weightKg} kg) is mounted above U${Math.floor(mid)}: load heavy gear bottom-up`,
      })
      status = worst(status, 'warning')
    }
  }
  return { equipmentKg, totalKg, totalLb: kgToLb(totalKg), capacityKg: rack.maxWeightKg, utilization, status, findings }
}

// ---------------------------------------------------------------------------
// Airflow / rack hygiene
// ---------------------------------------------------------------------------

export function airflowFindings(rack: Rack, lib: Lib): Finding[] {
  const { gaps } = rackSpace(rack, lib)
  const hasActive = rack.devices.some((d) => (lib.get(d.modelId)?.watts ?? 0) > 0)
  if (!hasActive) return []
  // Any open U in a rack with running gear lets hot exhaust recirculate from
  // the hot aisle back to the equipment intakes.
  const openU = gaps.reduce((s, [lo, hi]) => s + (hi - lo + 1), 0)
  if (openU === 0) return []
  return [
    {
      severity: 'info',
      message: `${openU} open U across ${gaps.length} gap(s): install blanking panels to stop hot-air recirculation`,
    },
  ]
}

// ---------------------------------------------------------------------------
// Rows & aisles (hot aisle / cold aisle)
// ---------------------------------------------------------------------------

export type AisleType = 'cold' | 'hot' | 'mixed' | 'perimeter-cold' | 'perimeter-hot'

export interface Aisle {
  /** Index in the visual stack: aisle i sits above row i (aisle rows.length is below the last row). */
  index: number
  type: AisleType
  label: string
}

/** What a row presents to its north and south sides. */
const sides = (r: Row) =>
  r.facing === 'north' ? { north: 'front', south: 'back' } : { north: 'back', south: 'front' }

/**
 * Derive aisle types from row orientations. Fronts facing each other make a
 * cold aisle; backs facing each other make a hot aisle; a front facing a back
 * means exhaust blows into the next row's intake (flagged as 'mixed').
 */
export function computeAisles(rows: Row[]): Aisle[] {
  const aisles: Aisle[] = []
  let cold = 0
  let hot = 0
  const name = (t: 'cold' | 'hot') => (t === 'cold' ? `Cold Aisle ${++cold}` : `Hot Aisle ${++hot}`)
  for (let i = 0; i <= rows.length; i++) {
    const above = i > 0 ? sides(rows[i - 1]).south : null
    const below = i < rows.length ? sides(rows[i]).north : null
    let type: AisleType
    let label: string
    if (above && below) {
      if (above === 'front' && below === 'front') {
        type = 'cold'
        label = name('cold')
      } else if (above === 'back' && below === 'back') {
        type = 'hot'
        label = name('hot')
      } else {
        type = 'mixed'
        label = 'Mixed aisle: exhaust faces intake'
      }
    } else {
      const s = (above ?? below)!
      type = s === 'front' ? 'perimeter-cold' : 'perimeter-hot'
      label = s === 'front' ? name('cold') + ' (perimeter)' : name('hot') + ' (perimeter)'
    }
    aisles.push({ index: i, type, label })
  }
  return aisles
}

// ---------------------------------------------------------------------------
// Device lookup across the whole layout
// ---------------------------------------------------------------------------

export interface DeviceLocation {
  device: RackDevice
  model: DeviceModel | undefined
  rack: Rack
  row: Row
  rowIndex: number
  rackIndex: number
}

export function indexDevices(layout: Layout, lib: Lib): Map<string, DeviceLocation> {
  const map = new Map<string, DeviceLocation>()
  layout.rows.forEach((row, rowIndex) =>
    row.racks.forEach((rack, rackIndex) =>
      rack.devices.forEach((device) =>
        map.set(device.id, { device, model: lib.get(device.modelId), rack, row, rowIndex, rackIndex }),
      ),
    ),
  )
  return map
}

// ---------------------------------------------------------------------------
// Cable labelling (ANSI/TIA-606 style)
// ---------------------------------------------------------------------------

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const clean = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '')

/**
 * Port identifier in the form SITE-ROOM-RACK-U##-P##, e.g. DAL1-H2-A03-U42-P07.
 * Hierarchy mirrors TIA-606: site > space > cabinet > panel position > port.
 */
export function portLabel(site: string, room: string, rack: string, u: number, port: number): string {
  return [clean(site), clean(room), clean(rack), `U${pad(u)}`, `P${pad(port)}`].join('-')
}

export interface CableLabel {
  /** Unique cable ID printed on both ends. */
  cableId: string
  aEnd: string
  bEnd: string
  /** Text for the label applied at the A end ("near / far"). */
  aEndLabel: string
  /** Text for the label applied at the B end. */
  bEndLabel: string
}

export function cableLabel(layout: Layout, conn: Connection, devices: Map<string, DeviceLocation>, seq: number): CableLabel {
  const end = (ref: Connection['a']) => {
    const loc = devices.get(ref.deviceId)
    if (!loc) return '?'
    return portLabel(layout.site, layout.room, loc.rack.name, loc.device.uPosition, ref.port)
  }
  const aEnd = end(conn.a)
  const bEnd = end(conn.b)
  return {
    cableId: `${clean(layout.site)}-${clean(layout.room)}-C${pad(conn.num ?? seq, 4)}`,
    aEnd,
    bEnd,
    aEndLabel: `${aEnd} > ${bEnd}`,
    bEndLabel: `${bEnd} > ${aEnd}`,
  }
}

/** Next free cable number (labels must not change when other cables are removed). */
export function nextCableNumber(layout: Layout): number {
  return layout.connections.reduce((m, c, i) => Math.max(m, c.num ?? i + 1), 0) + 1
}

const FIBER: PortType[] = ['LC-OM4']
const HIGH_SPEED: PortType[] = ['SFP+-10G', 'SFP28-25G', 'QSFP28-100G']

/** Suggest a cable type for two port types. */
export function suggestCableType(a: PortType, b: PortType): CableType {
  if (FIBER.includes(a) || FIBER.includes(b)) return 'OM4 LC-LC'
  if (a.startsWith('RJ45') || b.startsWith('RJ45')) return 'Cat6A'
  if (HIGH_SPEED.includes(a) && HIGH_SPEED.includes(b)) return 'DAC'
  return 'Cat6A'
}

/** Round up to the next stocked patch-cord length. */
export function roundToStandardLength(m: number): number {
  for (const l of STANDARD_CABLE_LENGTHS_M) if (m <= l) return l
  return Math.ceil(m / 5) * 5
}

/** Rack width (600 mm) plus tolerance, centre-to-centre in a row. */
export const RACK_PITCH_M = 0.6
/** Up to the overhead tray, across, and back down: allowance per end. */
export const TRAY_DROP_M = 1.0
export const SLACK_M = 0.5

/**
 * Estimate patch length. Same rack: vertical distance between U positions
 * plus slack. Different racks: route via overhead tray (rise to top of each
 * rack + horizontal run along the row, + aisle crossing between rows).
 */
export function estimateCableLength(a: DeviceLocation, b: DeviceLocation, aisleWidthM = 1.2): number {
  if (a.rack.id === b.rack.id) {
    const vertical = Math.abs(a.device.uPosition - b.device.uPosition) * RACK_UNIT_M
    return roundToStandardLength(vertical + SLACK_M)
  }
  const riseA = (a.rack.uHeight - a.device.uPosition) * RACK_UNIT_M + TRAY_DROP_M
  const riseB = (b.rack.uHeight - b.device.uPosition) * RACK_UNIT_M + TRAY_DROP_M
  const horizontal =
    Math.abs(a.rackIndex - b.rackIndex) * RACK_PITCH_M + Math.abs(a.rowIndex - b.rowIndex) * (aisleWidthM + 1.2)
  return roundToStandardLength(riseA + riseB + horizontal + SLACK_M)
}

export interface ConnectionIssue {
  connectionId: string
  severity: Severity
  message: string
}

/** Validate every connection: dangling devices, out-of-range ports, double-booked ports. */
export function validateConnections(layout: Layout, lib: Lib): ConnectionIssue[] {
  const devices = indexDevices(layout, lib)
  const issues: ConnectionIssue[] = []
  const used = new Map<string, string>()
  for (const c of layout.connections) {
    for (const end of [c.a, c.b]) {
      const loc = devices.get(end.deviceId)
      if (!loc) {
        issues.push({ connectionId: c.id, severity: 'critical', message: `Device ${end.deviceId} no longer exists` })
        continue
      }
      const max = loc.model?.ports ?? 0
      if (end.port < 1 || end.port > max) {
        issues.push({
          connectionId: c.id,
          severity: 'critical',
          message: `${loc.device.hostname || loc.model?.name} has no port ${end.port} (1-${max})`,
        })
      }
      const key = `${end.deviceId}:${end.port}`
      const prev = used.get(key)
      if (prev && prev !== c.id) {
        issues.push({
          connectionId: c.id,
          severity: 'critical',
          message: `${loc.device.hostname || loc.model?.name} port ${end.port} is already patched`,
        })
      }
      used.set(key, c.id)
    }
    if (c.a.deviceId === c.b.deviceId && c.a.port === c.b.port) {
      issues.push({ connectionId: c.id, severity: 'critical', message: 'Port connected to itself' })
    }
  }
  return issues
}

/** Ports on a device that are already patched. */
export function usedPorts(layout: Layout, deviceId: string): Set<number> {
  const s = new Set<number>()
  for (const c of layout.connections) {
    if (c.a.deviceId === deviceId) s.add(c.a.port)
    if (c.b.deviceId === deviceId) s.add(c.b.port)
  }
  return s
}

// ---------------------------------------------------------------------------
// CSV export
// ---------------------------------------------------------------------------

/** RFC 4180 CSV field escaping. */
export function csvEscape(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((r) => r.map(csvEscape).join(',')).join('\r\n') + '\r\n'
}

export function cableScheduleCsv(layout: Layout, lib: Lib): string {
  const devices = indexDevices(layout, lib)
  const headers = [
    'Cable ID', 'A-End Label', 'A Device', 'A Port', 'B-End Label', 'B Device', 'B Port',
    'Cable Type', 'Length (m)', 'Color', 'A-End Tag Text', 'B-End Tag Text',
  ]
  const rows = layout.connections.map((c, i) => {
    const lbl = cableLabel(layout, c, devices, i + 1)
    const a = devices.get(c.a.deviceId)
    const b = devices.get(c.b.deviceId)
    const len = c.lengthM ?? (a && b ? estimateCableLength(a, b) : '')
    return [
      lbl.cableId, lbl.aEnd, a?.device.hostname ?? '', c.a.port, lbl.bEnd, b?.device.hostname ?? '', c.b.port,
      c.cableType, len, c.color ?? '', lbl.aEndLabel, lbl.bEndLabel,
    ]
  })
  return toCsv(headers, rows)
}

export function assetInventoryCsv(layout: Layout, lib: Lib): string {
  const headers = [
    'Site', 'Room', 'Row', 'Rack', 'U Position', 'U Height', 'Hostname', 'Asset Tag', 'Serial',
    'Category', 'Manufacturer', 'Model', 'Watts', 'Weight (kg)', 'PSUs', 'Feed',
  ]
  const rows: unknown[][] = []
  for (const row of layout.rows) {
    for (const rack of row.racks) {
      for (const f of [['A', rack.feedA], ['B', rack.feedB]] as const) {
        const [side, feed] = f
        if (!feed) continue
        const m = lib.get(feed.pduModelId)
        rows.push([
          layout.site, layout.room, row.name, rack.name, '0U', 0, `${rack.name}-PDU-${side}`, '', '',
          'pdu', m?.manufacturer ?? '', m?.name ?? feed.pduModelId, 0, m?.weightKg ?? '', '', `${side} (${feed.circuit})`,
        ])
      }
      const sorted = [...rack.devices].sort((x, y) => y.uPosition - x.uPosition)
      for (const d of sorted) {
        const m = lib.get(d.modelId)
        rows.push([
          layout.site, layout.room, row.name, rack.name, d.uPosition, m?.uHeight ?? '', d.hostname, d.assetTag, d.serial,
          m?.category ?? '', m?.manufacturer ?? '', m?.name ?? d.modelId, m?.watts ?? '', m?.weightKg ?? '',
          m?.psuCount ?? '', m && m.psuCount >= 2 ? 'A+B' : m && m.psuCount === 1 ? (d.feed ?? 'A') : '',
        ])
      }
    }
  }
  return toCsv(headers, rows)
}

// ---------------------------------------------------------------------------
// Site totals
// ---------------------------------------------------------------------------

export interface SiteSummary {
  racks: number
  devices: number
  totalWatts: number
  btuPerHour: number
  tons: number
  totalKg: number
  criticalRacks: number
  warningRacks: number
}

export function siteSummary(layout: Layout, lib: Lib): SiteSummary {
  const s: SiteSummary = {
    racks: 0, devices: 0, totalWatts: 0, btuPerHour: 0, tons: 0, totalKg: 0, criticalRacks: 0, warningRacks: 0,
  }
  for (const row of layout.rows) {
    for (const rack of row.racks) {
      s.racks++
      s.devices += rack.devices.length
      const p = rackPower(rack, lib)
      const w = rackWeight(rack, lib)
      s.totalWatts += p.totalWatts
      s.totalKg += w.totalKg
      const st = worst(p.status, w.status)
      if (st === 'critical') s.criticalRacks++
      else if (st === 'warning') s.warningRacks++
    }
  }
  s.btuPerHour = btuPerHour(s.totalWatts)
  s.tons = coolingTons(s.totalWatts)
  return s
}

/** Combined findings for a rack, most severe first. */
export function rackFindings(rack: Rack, lib: Lib): Finding[] {
  const order: Severity[] = ['critical', 'warning', 'info', 'ok']
  return [...rackPower(rack, lib).findings, ...rackWeight(rack, lib).findings, ...airflowFindings(rack, lib)].sort(
    (a, b) => order.indexOf(a.severity) - order.indexOf(b.severity),
  )
}

export function rackStatus(rack: Rack, lib: Lib): Severity {
  return rackFindings(rack, lib).reduce<Severity>((s, f) => worst(s, f.severity), 'ok')
}
