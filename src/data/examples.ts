import type { Connection, FeedSide, Layout, PowerFeed, Rack, RackDevice, Row, RowFacing } from '../lib/types'

// Compact builders so the example layouts read like a rack elevation sheet.
// IDs are deterministic (rack name + U) so the examples are stable in tests.

type Mount = [u: number, modelId: string, hostname?: string, feed?: FeedSide]

let assetSeq = 1000
function rack(name: string, mounts: Mount[], feedA: PowerFeed | null, feedB: PowerFeed | null, maxWeightKg = 1000): Rack {
  const devices: RackDevice[] = mounts.map(([u, modelId, hostname, feed]) => {
    const passive = modelId.startsWith('blank') || modelId.startsWith('cm-')
    return {
      id: `${name}-u${u}`,
      modelId,
      uPosition: u,
      hostname: hostname ?? (passive ? '' : `${name.toLowerCase()}-u${String(u).padStart(2, '0')}`),
      assetTag: passive ? '' : `AT-${++assetSeq}`,
      serial: passive ? '' : `SN${(assetSeq * 7919).toString(36).toUpperCase()}`,
      ...(feed ? { feed } : {}),
    }
  })
  return { id: `rack-${name}`, name, uHeight: 42, maxWeightKg, rackWeightKg: 130, devices, feedA, feedB }
}

const feed = (pduModelId: string, voltage: 120 | 208, breakerAmps: number, circuit: string): PowerFeed => ({
  pduModelId, voltage, breakerAmps, circuit,
})
const row = (id: string, name: string, facing: RowFacing, racks: Rack[]): Row => ({ id, name, facing, racks })

function patch(conns: Connection[], aId: string, bId: string, n: number, cableType: Connection['cableType'], start = 1, color?: string) {
  for (let p = start; p < start + n; p++) {
    conns.push({ id: `cab-${aId}-${p}-${bId}`, a: { deviceId: aId, port: p }, b: { deviceId: bId, port: p }, cableType, ...(color ? { color } : {}) })
  }
}

// ---------------------------------------------------------------------------
// Example 1: small enterprise server room, two rows, mixed 120V / 208V
// ---------------------------------------------------------------------------

function enterpriseServerRoom(): Layout {
  assetSeq = 1000
  const net = rack(
    'A01',
    [
      [42, 'pp-cat6a-24', 'a01-pp-u42'],
      [41, 'cm-1u'],
      [40, 'sw-access-48', 'a01-mgmt-sw1'],
      [39, 'cm-1u'],
      [38, 'pp-fiber-24', 'a01-fpp-u38'],
      [37, 'sw-leaf-48', 'a01-core-sw1'],
      [36, 'sw-leaf-48', 'a01-core-sw2'],
      [35, 'blank-1u'],
    ],
    feed('pdu-208-20', 208, 20, 'PP-1A CKT 1'),
    feed('pdu-208-20', 208, 20, 'PP-1B CKT 1'),
  )
  const srv = rack(
    'A02',
    [
      [40, 'srv-1u', 'esx01'],
      [39, 'srv-1u', 'esx02'],
      [38, 'srv-1u', 'esx03'],
      [37, 'srv-1u', 'esx04'],
      [33, 'srv-2u', 'sql01'],
      [31, 'srv-2u', 'sql02'],
      [10, 'srv-1u-legacy', 'badge-srv', 'A'],
      [5, 'stor-2u', 'san01'],
      [1, 'stor-4u-jbod', 'backup-jbod'],
    ],
    feed('pdu-208-30', 208, 30, 'PP-1A CKT 3'),
    feed('pdu-208-30', 208, 30, 'PP-1B CKT 3'),
  )
  const lab = rack(
    'B01',
    [
      [41, 'sw-access-48', 'lab-sw1'],
      [30, 'srv-1u-legacy', 'lab-01'],
      [29, 'srv-1u-legacy', 'lab-02'],
      [28, 'srv-1u-legacy', 'lab-03'],
      [27, 'srv-1u-legacy', 'lab-04', 'B'],
      [20, 'srv-2u', 'lab-hv01'],
    ],
    feed('pdu-120-20', 120, 20, 'PP-2 CKT 7'),
    null,
  )
  const spare = rack('B02', [], null, null)

  const connections: Connection[] = []
  patch(connections, 'A01-u42', 'A01-u40', 24, 'Cat6A', 1, 'blue')
  patch(connections, 'A01-u38', 'A01-u37', 12, 'OM4 LC-LC', 1, 'aqua')
  // Server uplinks: two 25G per host, one to each core switch.
  ;['A02-u40', 'A02-u39', 'A02-u38', 'A02-u37', 'A02-u33', 'A02-u31', 'A02-u5'].forEach((id, i) => {
    connections.push({ id: `cab-${id}-1`, a: { deviceId: id, port: 1 }, b: { deviceId: 'A01-u37', port: 13 + i }, cableType: 'DAC' })
    connections.push({ id: `cab-${id}-2`, a: { deviceId: id, port: 2 }, b: { deviceId: 'A01-u36', port: 13 + i }, cableType: 'DAC' })
  })
  connections.push({ id: 'cab-lab-up', a: { deviceId: 'B01-u41', port: 48 }, b: { deviceId: 'A01-u40', port: 25 }, cableType: 'Cat6A', color: 'yellow' })

  return {
    schemaVersion: 1,
    name: 'Enterprise server room (HQ)',
    site: 'HQ1',
    room: 'SR1',
    rows: [
      row('row-A', 'Row A', 'south', [net, srv]),
      row('row-B', 'Row B', 'north', [lab, spare]),
    ],
    connections,
  }
}

// ---------------------------------------------------------------------------
// Example 2: colocation data hall, three rows with hot-aisle containment
// ---------------------------------------------------------------------------

function computeRack(name: string, panel: string, hosts: number, circuitNo: number): Rack {
  const mounts: Mount[] = [
    [42, 'pp-fiber-24', `${name.toLowerCase()}-fpp`],
    [41, 'sw-leaf-48', `${name.toLowerCase()}-leaf1`],
    [40, 'sw-leaf-48', `${name.toLowerCase()}-leaf2`],
    [39, 'sw-access-48', `${name.toLowerCase()}-oob`],
    [38, 'cm-1u'],
  ]
  for (let i = 0; i < hosts; i++) mounts.push([37 - i * 2 - 1, 'srv-2u', `${name.toLowerCase()}-node${String(i + 1).padStart(2, '0')}`])
  return rack(
    name,
    mounts,
    feed('pdu-208-30', 208, 30, `${panel}-A CKT ${circuitNo}`),
    feed('pdu-208-30', 208, 30, `${panel}-B CKT ${circuitNo}`),
  )
}

function coloDataHall(): Layout {
  assetSeq = 5000
  const spine = rack(
    'A01',
    [
      [42, 'pp-fiber-24', 'a01-fpp1'],
      [41, 'pp-fiber-24', 'a01-fpp2'],
      [40, 'cm-1u'],
      [39, 'sw-spine-32', 'spine1'],
      [38, 'sw-spine-32', 'spine2'],
      [37, 'cm-1u'],
      [36, 'sw-access-48', 'oob-agg1'],
    ],
    feed('pdu-208-20', 208, 20, 'RPP-1A CKT 1'),
    feed('pdu-208-20', 208, 20, 'RPP-1B CKT 1'),
  )
  const a02 = computeRack('A02', 'RPP-1', 6, 3)
  const a03 = computeRack('A03', 'RPP-1', 6, 5)
  const a04 = computeRack('A04', 'RPP-1', 4, 7)

  const b01 = computeRack('B01', 'RPP-2', 6, 1)
  // B02 is deliberately over-built: fine on A+B, but one feed can't carry it alone.
  const b02 = computeRack('B02', 'RPP-2', 9, 3)
  // GPU rack: 4x 3.2 kW on 30A/208V feeds - fine in normal operation but
  // a single feed cannot carry it on failover. Intentional teaching example.
  const b03 = rack(
    'B03',
    [
      [42, 'pp-fiber-24', 'b03-fpp'],
      [41, 'sw-spine-32', 'b03-gpu-leaf'],
      [17, 'srv-4u-gpu', 'gpu01'],
      [13, 'srv-4u-gpu', 'gpu02'],
      [9, 'srv-4u-gpu', 'gpu03'],
      [5, 'srv-4u-gpu', 'gpu04'],
    ],
    feed('pdu-208-30', 208, 30, 'RPP-2A CKT 5'),
    feed('pdu-208-30', 208, 30, 'RPP-2B CKT 5'),
  )
  const b04 = rack(
    'B04',
    [
      [40, 'stor-2u', 'array01'],
      [38, 'stor-2u', 'array02'],
      [30, 'stor-4u-jbod', 'jbod-high'],
      [5, 'stor-4u-jbod', 'jbod01'],
      [1, 'stor-4u-jbod', 'jbod02'],
    ],
    feed('pdu-208-30', 208, 30, 'RPP-2A CKT 7'),
    feed('pdu-208-30', 208, 30, 'RPP-2B CKT 7'),
  )

  const c01 = computeRack('C01', 'RPP-3', 5, 1)
  const c02 = computeRack('C02', 'RPP-3', 5, 3)
  const c03 = rack('C03', [], null, null)

  // Blank the open space in the finished compute racks.
  for (const r of [a02, a03, a04, b01, b02, c01, c02]) {
    const used = new Set<number>()
    for (const d of r.devices) {
      const h = d.modelId === 'srv-2u' ? 2 : 1
      for (let i = 0; i < h; i++) used.add(d.uPosition + i)
    }
    for (let u = 1; u <= 42; u++)
      if (!used.has(u)) r.devices.push({ id: `${r.name}-u${u}`, modelId: 'blank-1u', uPosition: u, hostname: '', assetTag: '', serial: '' })
  }

  const connections: Connection[] = []
  // Leaf uplinks: each leaf -> fiber panel at top of its rack (structured cabling to spine row).
  for (const r of [a02, a03, a04, b01, b02, c01, c02]) {
    const n = r.name
    patch(connections, `${n}-u41`, `${n}-u42`, 2, 'OM4 LC-LC', 1, 'aqua')
    connections.push({ id: `cab-${n}-l2`, a: { deviceId: `${n}-u40`, port: 1 }, b: { deviceId: `${n}-u42`, port: 3 }, cableType: 'OM4 LC-LC', color: 'aqua' })
    connections.push({ id: `cab-${n}-l2b`, a: { deviceId: `${n}-u40`, port: 2 }, b: { deviceId: `${n}-u42`, port: 4 }, cableType: 'OM4 LC-LC', color: 'aqua' })
  }
  // Spine side: fiber panel in A01 -> spine ports.
  patch(connections, 'A01-u42', 'A01-u39', 16, 'OM4 LC-LC', 1, 'aqua')
  patch(connections, 'A01-u41', 'A01-u38', 16, 'OM4 LC-LC', 1, 'aqua')
  // Inter-rack trunks (one representative fiber per rack panel to the spine panel).
  ;['A02', 'A03', 'A04', 'B01', 'B02', 'C01', 'C02'].forEach((n, i) => {
    connections.push({
      id: `cab-trunk-${n}`,
      a: { deviceId: `${n}-u42`, port: 24 },
      b: { deviceId: 'A01-u42', port: 17 + i },
      cableType: 'OM4 LC-LC',
      color: 'aqua',
    })
  })

  return {
    schemaVersion: 1,
    name: 'Colo data hall with hot-aisle containment',
    site: 'DAL1',
    room: 'H2',
    rows: [
      row('row-A', 'Row A', 'south', [spine, a02, a03, a04]),
      row('row-B', 'Row B', 'north', [b01, b02, b03, b04]),
      row('row-C', 'Row C', 'south', [c01, c02, c03]),
    ],
    connections,
  }
}

/** Give every example cable a fixed label number. */
function numbered(l: Layout): Layout {
  l.connections.forEach((c, i) => (c.num = i + 1))
  return l
}

export interface ExampleLayout {
  id: string
  title: string
  description: string
  build: () => Layout
}

export const EXAMPLES: ExampleLayout[] = [
  {
    id: 'enterprise',
    title: 'Enterprise server room',
    description: '4 racks, mixed 120V/208V, a single-feed lab rack and a legacy single-PSU server',
    build: () => numbered(enterpriseServerRoom()),
  },
  {
    id: 'colo',
    title: 'Colo data hall (hot-aisle containment)',
    description: '11 racks in 3 rows, spine/leaf, an overloaded GPU rack, a rack that fails the failover check and a JBOD mounted too high',
    build: () => numbered(coloDataHall()),
  },
]
