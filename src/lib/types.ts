// Core data model for the rack planner. Everything here is plain JSON so a
// layout can be saved, loaded and diffed without any custom serialization.

export type DeviceCategory =
  | 'server'
  | 'switch'
  | 'storage'
  | 'patch-panel'
  | 'cable-manager'
  | 'blanking'
  | 'pdu'

export type PortType = 'none' | 'RJ45-1G' | 'RJ45-10G' | 'SFP+-10G' | 'SFP28-25G' | 'QSFP28-100G' | 'LC-OM4'

/** A catalog entry in the device library. */
export interface DeviceModel {
  id: string
  name: string
  manufacturer: string
  category: DeviceCategory
  /** Rack units occupied. Vertical (zero-U) PDUs use 0. */
  uHeight: number
  /** Typical operating draw in watts (use nameplate for worst-case planning). */
  watts: number
  /** Weight in kilograms. */
  weightKg: number
  /** Number of front-facing data ports that can be patched. */
  ports: number
  portType: PortType
  /** Number of power supplies (2 = dual-corded, can ride A+B feeds). */
  psuCount: number
  /** PDU only: number of outlets. */
  outlets?: number
  /** Short description shown in the library. */
  notes?: string
}

export type Voltage = 120 | 208

/** One power feed (circuit + vertical PDU) to a rack. */
export interface PowerFeed {
  pduModelId: string
  voltage: Voltage
  /** Upstream breaker rating in amps (e.g. 20, 30). */
  breakerAmps: number
  /** Panel/circuit reference, e.g. "PP-1A CKT 14". */
  circuit: string
}

/** Which feed a single-corded device is plugged into. */
export type FeedSide = 'A' | 'B'

/** A device instance mounted in a rack. */
export interface RackDevice {
  id: string
  modelId: string
  /** Lowest rack unit the device occupies (1 = bottom of rack). */
  uPosition: number
  hostname: string
  assetTag: string
  serial: string
  /** For single-PSU devices: which feed it is plugged into. Defaults to A. */
  feed?: FeedSide
}

export interface Rack {
  id: string
  /** Rack location ID, e.g. "A03" (row letter + position). Used in labels. */
  name: string
  uHeight: number
  /** Rated static load capacity in kg. */
  maxWeightKg: number
  /** Empty rack (frame, doors, panels) weight in kg. */
  rackWeightKg: number
  devices: RackDevice[]
  feedA: PowerFeed | null
  feedB: PowerFeed | null
}

/**
 * Which compass side of the row the rack FRONTS face. Rows are drawn north
 * (top) to south (bottom); the space between two rows is an aisle.
 */
export type RowFacing = 'north' | 'south'

export interface Row {
  id: string
  name: string
  facing: RowFacing
  racks: Rack[]
}

export type CableType = 'Cat6A' | 'OM4 LC-LC' | 'DAC' | 'AOC' | 'Power C13-C14'

export interface PortRef {
  deviceId: string
  port: number
}

export interface Connection {
  id: string
  /** Cable number printed on the label. Stable once assigned. */
  num?: number
  a: PortRef
  b: PortRef
  cableType: CableType
  /** Optional override; otherwise the estimate is used. */
  lengthM?: number
  color?: string
}

export interface Layout {
  schemaVersion: 1
  name: string
  /** Site code used in labels, e.g. "DAL1". */
  site: string
  /** Room / data hall code used in labels, e.g. "H2". */
  room: string
  rows: Row[]
  connections: Connection[]
}
