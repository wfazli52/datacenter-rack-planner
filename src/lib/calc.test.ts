import { describe, expect, it } from 'vitest'
import { DEVICE_LIBRARY, libraryById } from '../data/library'
import { EXAMPLES } from '../data/examples'
import {
  airflowFindings,
  amps,
  assetInventoryCsv,
  btuPerHour,
  cableLabel,
  cableScheduleCsv,
  canPlace,
  computeAisles,
  coolingTons,
  csvEscape,
  deratedAmps,
  estimateCableLength,
  feedCapacityWatts,
  findFreeSlot,
  indexDevices,
  portLabel,
  rackHeat,
  rackPower,
  rackSpace,
  rackWeight,
  roundToStandardLength,
  siteSummary,
  suggestCableType,
  toCsv,
  validateConnections,
} from './calc'
import type { Layout, PowerFeed, Rack, RackDevice, Row } from './types'

const lib = libraryById(DEVICE_LIBRARY)

const dev = (id: string, modelId: string, u: number, extra: Partial<RackDevice> = {}): RackDevice => ({
  id, modelId, uPosition: u, hostname: id, assetTag: '', serial: '', ...extra,
})
const f208x30: PowerFeed = { pduModelId: 'pdu-208-30', voltage: 208, breakerAmps: 30, circuit: '' }
const f120x20: PowerFeed = { pduModelId: 'pdu-120-20', voltage: 120, breakerAmps: 20, circuit: '' }
const mkRack = (devices: RackDevice[], feedA: PowerFeed | null = f208x30, feedB: PowerFeed | null = f208x30): Rack => ({
  id: 'r1', name: 'A01', uHeight: 42, maxWeightKg: 1000, rackWeightKg: 130, devices, feedA, feedB,
})

describe('electrical basics', () => {
  it('computes single-phase amps', () => {
    expect(amps(2080, 208)).toBeCloseTo(10)
    expect(amps(1200, 120)).toBeCloseTo(10)
    expect(amps(950, 100, 0.95)).toBeCloseTo(10)
  })
  it('rejects bad inputs', () => {
    expect(() => amps(100, 0)).toThrow()
    expect(() => amps(100, 120, 1.2)).toThrow()
  })
  it('applies the 80% continuous-load rule', () => {
    expect(deratedAmps(30)).toBe(24)
    expect(deratedAmps(20)).toBe(16)
    expect(feedCapacityWatts({ voltage: 208, breakerAmps: 30 })).toBe(4992)
    expect(feedCapacityWatts({ voltage: 120, breakerAmps: 20 })).toBe(1920)
  })
  it('converts watts to BTU/hr and tons', () => {
    expect(btuPerHour(1000)).toBeCloseTo(3412)
    expect(coolingTons(3516.85)).toBeCloseTo(1, 2)
  })
})

describe('rack space', () => {
  const rack = mkRack([dev('a', 'srv-2u', 10), dev('b', 'srv-1u', 20)])
  it('detects overlaps and bounds', () => {
    expect(canPlace(rack, lib, 11, 1).ok).toBe(false)
    expect(canPlace(rack, lib, 9, 2).ok).toBe(false)
    expect(canPlace(rack, lib, 12, 1).ok).toBe(true)
    expect(canPlace(rack, lib, 42, 1).ok).toBe(true)
    expect(canPlace(rack, lib, 42, 2).ok).toBe(false)
    expect(canPlace(rack, lib, 0, 1).ok).toBe(false)
    expect(canPlace(rack, lib, 5, 0).ok).toBe(false)
  })
  it('lets a device move over its own slot', () => {
    expect(canPlace(rack, lib, 11, 2, 'a').ok).toBe(true)
  })
  it('finds free slots bottom-up and top-down', () => {
    expect(findFreeSlot(rack, lib, 2)).toBe(1)
    expect(findFreeSlot(rack, lib, 2, true)).toBe(41)
    const full = mkRack(Array.from({ length: 42 }, (_, i) => dev(`d${i}`, 'blank-1u', i + 1)))
    expect(findFreeSlot(full, lib, 1)).toBeNull()
  })
  it('summarises used/free U and gaps', () => {
    const s = rackSpace(rack, lib)
    expect(s.usedU).toBe(3)
    expect(s.freeU).toBe(39)
    expect(s.gaps).toEqual([[1, 9], [12, 19], [21, 42]])
  })
  it('recommends blanking panels when active gear has open U around it', () => {
    const f = airflowFindings(rack, lib)
    expect(f).toHaveLength(1)
    expect(f[0].message).toMatch(/^39 open U across 3 gap/)
    expect(airflowFindings(mkRack([dev('pp', 'pp-cat6a-24', 5)]), lib)).toEqual([])
  })
})

describe('power budget', () => {
  it('splits dual-corded load across A and B and checks failover', () => {
    // 6 x 650 W = 3900 W. Normal: 1950 W per feed = 9.375 A. Failover: 18.75 A on 24 A usable.
    const rack = mkRack(Array.from({ length: 6 }, (_, i) => dev(`s${i}`, 'srv-2u', 1 + i * 2)))
    const p = rackPower(rack, lib)
    expect(p.totalWatts).toBe(3900)
    expect(p.feeds.A.normalAmps).toBeCloseTo(9.375)
    expect(p.feeds.B.normalAmps).toBeCloseTo(9.375)
    expect(p.feeds.A.failoverAmps).toBeCloseTo(18.75)
    expect(p.feeds.A.deratedAmps).toBe(24)
    expect(p.ampsAt208).toBeCloseTo(18.75)
    expect(p.ampsAt120).toBeCloseTo(32.5)
    expect(p.redundant).toBe(true)
    expect(p.status).toBe('ok')
  })

  it('warns when failover would exceed 80% even though normal load is fine', () => {
    // 2 GPU servers = 6400 W -> 15.4 A per feed normal, 30.8 A failover > 24 A.
    const rack = mkRack([dev('g1', 'srv-4u-gpu', 1), dev('g2', 'srv-4u-gpu', 5)])
    const p = rackPower(rack, lib)
    expect(p.feeds.A.normalAmps).toBeCloseTo(15.38, 1)
    expect(p.feeds.A.failoverAmps).toBeCloseTo(30.77, 1)
    expect(p.redundant).toBe(false)
    expect(p.status).toBe('warning')
    expect(p.findings.some((f) => /failover/.test(f.message))).toBe(true)
  })

  it('flags critical when normal load exceeds the 80% limit', () => {
    // 4 GPU = 12800 W -> 30.8 A per feed normal > 24 A derated, > 30 A breaker.
    const rack = mkRack([1, 5, 9, 13].map((u, i) => dev(`g${i}`, 'srv-4u-gpu', u)))
    const p = rackPower(rack, lib)
    expect(p.status).toBe('critical')
    expect(p.findings.some((f) => /will trip/.test(f.message))).toBe(true)
  })

  it('puts single-corded devices on their assigned feed only', () => {
    const rack = mkRack([dev('l1', 'srv-1u-legacy', 1, { feed: 'B' }), dev('s', 'srv-1u', 2)])
    const p = rackPower(rack, lib)
    expect(p.feeds.A.normalWatts).toBe(225)
    expect(p.feeds.B.normalWatts).toBe(525)
    expect(p.feeds.A.failoverWatts).toBe(450)
    expect(p.feeds.B.failoverWatts).toBe(750)
    expect(p.redundant).toBe(false)
    expect(p.singleCordedDevices.map((d) => d.id)).toEqual(['l1'])
  })

  it('treats a single feed as non-redundant and loads it fully', () => {
    const rack = mkRack([dev('s', 'srv-1u', 1), dev('t', 'srv-1u', 2)], f120x20, null)
    const p = rackPower(rack, lib)
    expect(p.feeds.A.normalAmps).toBeCloseTo(7.5)
    expect(p.feeds.B.present).toBe(false)
    expect(p.status).toBe('warning')
    expect(p.redundant).toBe(false)
  })

  it('is critical with powered gear and no PDU', () => {
    const p = rackPower(mkRack([dev('s', 'srv-1u', 1)], null, null), lib)
    expect(p.status).toBe('critical')
  })

  it('is ok for an empty rack with no PDU', () => {
    expect(rackPower(mkRack([], null, null), lib).status).toBe('ok')
  })

  it('handles 120V feeds where the same load draws more amps', () => {
    // 1800 W dual-corded on 120V/20A: 7.5 A normal, 15 A failover (16 A usable) -> ok.
    const rack = mkRack([dev('a', 'srv-1u', 1), dev('b', 'srv-1u', 2), dev('c', 'srv-1u', 3), dev('d', 'srv-1u', 4)], f120x20, f120x20)
    const p = rackPower(rack, lib)
    expect(p.feeds.A.failoverAmps).toBeCloseTo(15)
    expect(p.redundant).toBe(true)
    // One more server pushes failover to 18.75 A > 16 A.
    rack.devices.push(dev('e', 'srv-1u', 5))
    expect(rackPower(rack, lib).redundant).toBe(false)
  })
})

describe('heat and weight', () => {
  it('computes heat load', () => {
    const h = rackHeat(mkRack([dev('a', 'srv-2u', 1), dev('b', 'srv-2u', 3)]), lib)
    expect(h.watts).toBe(1300)
    expect(h.btuPerHour).toBeCloseTo(4435.6)
    expect(h.kw).toBeCloseTo(1.3)
  })
  it('includes PDU weight and the empty rack', () => {
    const w = rackWeight(mkRack([dev('a', 'srv-2u', 1)]), lib)
    expect(w.equipmentKg).toBe(27 + 8 + 8)
    expect(w.totalKg).toBe(27 + 16 + 130)
    expect(w.totalLb).toBeCloseTo(173 / 0.45359237)
    expect(w.status).toBe('ok')
  })
  it('flags over-capacity racks', () => {
    const r = { ...mkRack([1, 5, 9, 13, 17, 21, 25, 29].map((u, i) => dev(`j${i}`, 'stor-4u-jbod', u))), maxWeightKg: 700 }
    const w = rackWeight(r, lib)
    expect(w.status).toBe('critical')
  })
  it('warns about heavy gear mounted high', () => {
    const w = rackWeight(mkRack([dev('j', 'stor-4u-jbod', 30)]), lib)
    expect(w.findings.some((f) => /bottom-up/.test(f.message))).toBe(true)
  })
})

describe('aisles', () => {
  const r = (facing: Row['facing']): Row => ({ id: facing, name: facing, facing, racks: [] })
  it('fronts facing each other make a cold aisle, backs a hot aisle', () => {
    const a = computeAisles([r('south'), r('north'), r('south')])
    expect(a.map((x) => x.type)).toEqual(['perimeter-hot', 'cold', 'hot', 'perimeter-cold'])
    expect(a[1].label).toBe('Cold Aisle 1')
    expect(a[2].label).toBe('Hot Aisle 2')
  })
  it('flags rows that blow exhaust into the next intake', () => {
    expect(computeAisles([r('south'), r('south')])[1].type).toBe('mixed')
  })
})

describe('cable labels', () => {
  it('formats ANSI/TIA-606 style port IDs', () => {
    expect(portLabel('dal1', 'h2', 'a03', 4, 7)).toBe('DAL1-H2-A03-U04-P07')
    expect(portLabel('Site 1', 'Hall-2', 'B12', 42, 48)).toBe('SITE1-HALL2-B12-U42-P48')
  })
  it('builds near/far labels for each end', () => {
    const layout: Layout = {
      schemaVersion: 1, name: 't', site: 'DAL1', room: 'H2', connections: [],
      rows: [{ id: 'r', name: 'Row A', facing: 'south', racks: [mkRack([dev('pp', 'pp-cat6a-24', 42), dev('sw', 'sw-access-48', 40)])] }],
    }
    const c = { id: 'c1', a: { deviceId: 'pp', port: 3 }, b: { deviceId: 'sw', port: 3 }, cableType: 'Cat6A' as const }
    const l = cableLabel(layout, c, indexDevices(layout, lib), 12)
    expect(l.cableId).toBe('DAL1-H2-C0012')
    expect(l.aEnd).toBe('DAL1-H2-A01-U42-P03')
    expect(l.bEnd).toBe('DAL1-H2-A01-U40-P03')
    expect(l.aEndLabel).toBe('DAL1-H2-A01-U42-P03 > DAL1-H2-A01-U40-P03')
  })
  it('suggests cable media from port types', () => {
    expect(suggestCableType('RJ45-1G', 'RJ45-10G')).toBe('Cat6A')
    expect(suggestCableType('LC-OM4', 'SFP28-25G')).toBe('OM4 LC-LC')
    expect(suggestCableType('SFP28-25G', 'SFP28-25G')).toBe('DAC')
  })
  it('rounds to stocked patch cord lengths', () => {
    expect(roundToStandardLength(0.3)).toBe(0.5)
    expect(roundToStandardLength(1.01)).toBe(1.5)
    expect(roundToStandardLength(4)).toBe(5)
    expect(roundToStandardLength(51)).toBe(55)
  })
})

describe('examples', () => {
  for (const ex of EXAMPLES) {
    describe(ex.title, () => {
      const layout = ex.build()
      it('places every device in bounds without overlap', () => {
        for (const row of layout.rows)
          for (const rack of row.racks)
            for (const d of rack.devices) {
              const m = lib.get(d.modelId)
              expect(m, d.modelId).toBeDefined()
              expect(canPlace(rack, lib, d.uPosition, m!.uHeight, d.id).ok, `${rack.name} ${d.id}`).toBe(true)
            }
      })
      it('has no invalid or double-booked connections', () => {
        expect(validateConnections(layout, lib)).toEqual([])
      })
      it('exports a cable schedule with one row per connection', () => {
        const csv = cableScheduleCsv(layout, lib)
        const lines = csv.trim().split('\r\n')
        expect(lines).toHaveLength(layout.connections.length + 1)
        expect(lines[1]).toMatch(new RegExp(`^${layout.site}-${layout.room}-C0001,`))
      })
      it('exports an asset inventory', () => {
        const csv = assetInventoryCsv(layout, lib)
        const devices = layout.rows.flatMap((r) => r.racks.flatMap((k) => k.devices)).length
        const pdus = layout.rows.flatMap((r) => r.racks.flatMap((k) => [k.feedA, k.feedB])).filter(Boolean).length
        expect(csv.trim().split('\r\n')).toHaveLength(1 + devices + pdus)
      })
    })
  }

  it('colo example demonstrates the GPU failover and high-JBOD findings', () => {
    const layout = EXAMPLES.find((e) => e.id === 'colo')!.build()
    const racks = layout.rows.flatMap((r) => r.racks)
    const gpu = racks.find((r) => r.name === 'B03')!
    expect(rackPower(gpu, lib).status).toBe('critical')
    const stor = racks.find((r) => r.name === 'B04')!
    expect(rackWeight(stor, lib).findings.some((f) => /bottom-up/.test(f.message))).toBe(true)
    expect(computeAisles(layout.rows).map((a) => a.type)).toEqual(['perimeter-hot', 'cold', 'hot', 'perimeter-cold'])
    const s = siteSummary(layout, lib)
    expect(s.racks).toBe(11)
    expect(s.criticalRacks).toBeGreaterThanOrEqual(1)
  })

  it('estimates longer cables between rows than within a rack', () => {
    const layout = EXAMPLES.find((e) => e.id === 'colo')!.build()
    const idx = indexDevices(layout, lib)
    const same = estimateCableLength(idx.get('A02-u41')!, idx.get('A02-u42')!)
    const cross = estimateCableLength(idx.get('C02-u42')!, idx.get('A01-u42')!)
    expect(same).toBe(1)
    expect(cross).toBeGreaterThan(same)
  })
})

describe('validation and CSV', () => {
  it('detects double-booked and out-of-range ports', () => {
    const layout: Layout = {
      schemaVersion: 1, name: 't', site: 'S', room: 'R',
      rows: [{ id: 'r', name: 'A', facing: 'south', racks: [mkRack([dev('pp', 'pp-cat6a-24', 42), dev('sw', 'sw-access-48', 40)])] }],
      connections: [
        { id: 'c1', a: { deviceId: 'pp', port: 1 }, b: { deviceId: 'sw', port: 1 }, cableType: 'Cat6A' },
        { id: 'c2', a: { deviceId: 'pp', port: 1 }, b: { deviceId: 'sw', port: 2 }, cableType: 'Cat6A' },
        { id: 'c3', a: { deviceId: 'pp', port: 25 }, b: { deviceId: 'gone', port: 1 }, cableType: 'Cat6A' },
      ],
    }
    const issues = validateConnections(layout, lib)
    expect(issues.map((i) => i.connectionId)).toEqual(['c2', 'c3', 'c3'])
  })
  it('escapes CSV per RFC 4180', () => {
    expect(csvEscape('plain')).toBe('plain')
    expect(csvEscape('a,b')).toBe('"a,b"')
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""')
    expect(csvEscape(null)).toBe('')
    expect(toCsv(['a', 'b'], [[1, 'x,y']])).toBe('a,b\r\n1,"x,y"\r\n')
  })
})
