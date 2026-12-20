import type { DeviceModel } from '../lib/types'

// Vendor-neutral device classes with representative planning values.
// Watts are typical operating draw; always confirm against the vendor
// nameplate / power calculator before a real deployment.
export const DEVICE_LIBRARY: DeviceModel[] = [
  // ---- Servers ----
  {
    id: 'srv-1u', name: '1U Compute Server', manufacturer: 'Generic', category: 'server',
    uHeight: 1, watts: 450, weightKg: 18, ports: 4, portType: 'SFP28-25G', psuCount: 2,
    notes: 'Dual-socket, 2x 800W PSU, 4x 25G',
  },
  {
    id: 'srv-2u', name: '2U Compute Server', manufacturer: 'Generic', category: 'server',
    uHeight: 2, watts: 650, weightKg: 27, ports: 4, portType: 'SFP28-25G', psuCount: 2,
    notes: 'Dual-socket, 2x 1100W PSU, 4x 25G',
  },
  {
    id: 'srv-4u-gpu', name: '4U GPU Server', manufacturer: 'Generic', category: 'server',
    uHeight: 4, watts: 3200, weightKg: 54, ports: 2, portType: 'QSFP28-100G', psuCount: 2,
    notes: '8x GPU, 4x 2400W PSU (2+2)',
  },
  {
    id: 'srv-1u-legacy', name: '1U Legacy Server (single PSU)', manufacturer: 'Generic', category: 'server',
    uHeight: 1, watts: 300, weightKg: 15, ports: 2, portType: 'RJ45-1G', psuCount: 1,
    notes: 'Single-corded: no feed redundancy',
  },
  // ---- Storage ----
  {
    id: 'stor-2u', name: '2U Storage Array (24 SFF)', manufacturer: 'Generic', category: 'storage',
    uHeight: 2, watts: 700, weightKg: 30, ports: 4, portType: 'SFP28-25G', psuCount: 2,
    notes: 'Dual controller, 24x 2.5" bays',
  },
  {
    id: 'stor-4u-jbod', name: '4U JBOD (60 LFF)', manufacturer: 'Generic', category: 'storage',
    uHeight: 4, watts: 900, weightKg: 95, ports: 2, portType: 'SFP+-10G', psuCount: 2,
    notes: 'Heavy: mount at bottom of rack',
  },
  // ---- Network ----
  {
    id: 'sw-access-48', name: '48-port 1G Access Switch', manufacturer: 'Generic', category: 'switch',
    uHeight: 1, watts: 150, weightKg: 5, ports: 48, portType: 'RJ45-1G', psuCount: 2,
    notes: 'Out-of-band / management network',
  },
  {
    id: 'sw-leaf-48', name: '48x25G Leaf Switch', manufacturer: 'Generic', category: 'switch',
    uHeight: 1, watts: 450, weightKg: 10, ports: 48, portType: 'SFP28-25G', psuCount: 2,
    notes: '48x 25G + 8x 100G uplinks',
  },
  {
    id: 'sw-spine-32', name: '32x100G Spine Switch', manufacturer: 'Generic', category: 'switch',
    uHeight: 1, watts: 550, weightKg: 11, ports: 32, portType: 'QSFP28-100G', psuCount: 2,
  },
  // ---- Passive ----
  {
    id: 'pp-cat6a-24', name: '24-port Cat6A Patch Panel', manufacturer: 'Generic', category: 'patch-panel',
    uHeight: 1, watts: 0, weightKg: 1.5, ports: 24, portType: 'RJ45-10G', psuCount: 0,
  },
  {
    id: 'pp-cat6a-48', name: '48-port Cat6A Patch Panel', manufacturer: 'Generic', category: 'patch-panel',
    uHeight: 2, watts: 0, weightKg: 3, ports: 48, portType: 'RJ45-10G', psuCount: 0,
  },
  {
    id: 'pp-fiber-24', name: '24-port LC Fiber Panel', manufacturer: 'Generic', category: 'patch-panel',
    uHeight: 1, watts: 0, weightKg: 2, ports: 24, portType: 'LC-OM4', psuCount: 0,
    notes: 'OM4 multimode, LC duplex',
  },
  {
    id: 'cm-1u', name: '1U Horizontal Cable Manager', manufacturer: 'Generic', category: 'cable-manager',
    uHeight: 1, watts: 0, weightKg: 1, ports: 0, portType: 'none', psuCount: 0,
  },
  {
    id: 'cm-2u', name: '2U Horizontal Cable Manager', manufacturer: 'Generic', category: 'cable-manager',
    uHeight: 2, watts: 0, weightKg: 2, ports: 0, portType: 'none', psuCount: 0,
  },
  {
    id: 'blank-1u', name: '1U Blanking Panel', manufacturer: 'Generic', category: 'blanking',
    uHeight: 1, watts: 0, weightKg: 0.3, ports: 0, portType: 'none', psuCount: 0,
    notes: 'Stops hot-aisle air recirculating to the front',
  },
  {
    id: 'blank-2u', name: '2U Blanking Panel', manufacturer: 'Generic', category: 'blanking',
    uHeight: 2, watts: 0, weightKg: 0.5, ports: 0, portType: 'none', psuCount: 0,
  },
  // ---- Power (zero-U vertical PDUs, drop onto the A or B rail) ----
  {
    id: 'pdu-208-30', name: '0U PDU 208V 30A', manufacturer: 'Generic', category: 'pdu',
    uHeight: 0, watts: 0, weightKg: 8, ports: 0, portType: 'none', psuCount: 0, outlets: 30,
    notes: 'L6-30P, 24x C13 + 6x C19, metered',
  },
  {
    id: 'pdu-208-20', name: '0U PDU 208V 20A', manufacturer: 'Generic', category: 'pdu',
    uHeight: 0, watts: 0, weightKg: 6, ports: 0, portType: 'none', psuCount: 0, outlets: 24,
    notes: 'L6-20P, 24x C13, metered',
  },
  {
    id: 'pdu-120-20', name: '0U PDU 120V 20A', manufacturer: 'Generic', category: 'pdu',
    uHeight: 0, watts: 0, weightKg: 5, ports: 0, portType: 'none', psuCount: 0, outlets: 16,
    notes: 'L5-20P, 16x 5-20R, metered',
  },
]

export const PDU_DEFAULTS: Record<string, { voltage: 120 | 208; breakerAmps: number }> = {
  'pdu-208-30': { voltage: 208, breakerAmps: 30 },
  'pdu-208-20': { voltage: 208, breakerAmps: 20 },
  'pdu-120-20': { voltage: 120, breakerAmps: 20 },
}

export const libraryById = (lib: DeviceModel[] = DEVICE_LIBRARY): Map<string, DeviceModel> =>
  new Map(lib.map((m) => [m.id, m]))
