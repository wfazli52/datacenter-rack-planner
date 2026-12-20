import { describe, expect, it } from 'vitest'
import { DEVICE_LIBRARY, libraryById } from '../data/library'
import { EXAMPLES } from '../data/examples'
import { rackSpace, validateConnections } from './calc'
import { LayoutParseError, parseLayout, serializeLayout } from './io'
import {
  addConnection,
  addDevice,
  addRack,
  addRow,
  autoPatch,
  blankLayout,
  fillBlanks,
  findRack,
  moveDevice,
  removeConnection,
  removeDevice,
  removeRack,
  setFeed,
} from './ops'

const lib = libraryById(DEVICE_LIBRARY)

describe('layout operations', () => {
  it('adds, moves and removes devices with placement checks', () => {
    let l = blankLayout()
    const rackId = l.rows[0].racks[0].id
    l = addDevice(l, lib, rackId, 'srv-2u', 10)
    expect(() => addDevice(l, lib, rackId, 'srv-1u', 11)).toThrow(/Overlaps/)
    const id = findRack(l, rackId)!.devices[0].id
    expect(findRack(l, rackId)!.devices[0].hostname).toBe('a01-srv-u10')
    l = moveDevice(l, lib, rackId, id, 11)
    expect(findRack(l, rackId)!.devices[0].uPosition).toBe(11)
    expect(() => moveDevice(l, lib, rackId, id, 42)).toThrow()
    l = removeDevice(l, id)
    expect(findRack(l, rackId)!.devices).toHaveLength(0)
  })

  it('dropping a PDU sets a feed with defaults', () => {
    let l = blankLayout()
    const rackId = l.rows[0].racks[0].id
    l = setFeed(l, rackId, 'B', 'pdu-120-20')
    expect(findRack(l, rackId)!.feedB).toMatchObject({ voltage: 120, breakerAmps: 20 })
    l = setFeed(l, rackId, 'B', null)
    expect(findRack(l, rackId)!.feedB).toBeNull()
  })

  it('auto-patches a patch panel to a switch one-for-one', () => {
    let l = blankLayout()
    const rackId = l.rows[0].racks[0].id
    l = addDevice(l, lib, rackId, 'pp-cat6a-24', 42)
    l = addDevice(l, lib, rackId, 'sw-access-48', 40)
    const [pp, sw] = findRack(l, rackId)!.devices
    const r = autoPatch(l, lib, pp.id, sw.id)
    expect(r.added).toBe(24)
    expect(validateConnections(r.layout, lib)).toEqual([])
    expect(r.layout.connections[23]).toMatchObject({ a: { port: 24 }, b: { port: 24 }, cableType: 'Cat6A' })
    // Panel is now full: nothing more to patch.
    expect(autoPatch(r.layout, lib, pp.id, sw.id).added).toBe(0)
    expect(() => addConnection(r.layout, lib, { deviceId: pp.id, port: 1 }, { deviceId: sw.id, port: 30 })).toThrow(/already patched/)
  })

  it('keeps cable numbers stable when other cables are removed', () => {
    let l = blankLayout()
    const rackId = l.rows[0].racks[0].id
    l = addDevice(l, lib, rackId, 'pp-cat6a-24', 42)
    l = addDevice(l, lib, rackId, 'sw-access-48', 40)
    const [pp, sw] = findRack(l, rackId)!.devices
    l = autoPatch(l, lib, pp.id, sw.id, 3).layout
    expect(l.connections.map((c) => c.num)).toEqual([1, 2, 3])
    l = removeConnection(l, l.connections[0].id)
    l = addConnection(l, lib, { deviceId: pp.id, port: 10 }, { deviceId: sw.id, port: 10 })
    expect(l.connections.map((c) => c.num)).toEqual([2, 3, 4])
  })

  it('removing a device or rack drops its connections', () => {
    let l = blankLayout()
    const rackId = l.rows[0].racks[0].id
    l = addDevice(l, lib, rackId, 'pp-cat6a-24', 42)
    l = addDevice(l, lib, rackId, 'sw-access-48', 40)
    const [pp, sw] = findRack(l, rackId)!.devices
    l = autoPatch(l, lib, pp.id, sw.id, 4).layout
    expect(l.connections).toHaveLength(4)
    expect(removeDevice(l, sw.id).connections).toHaveLength(0)
    expect(removeRack(l, rackId).connections).toHaveLength(0)
  })

  it('names new racks and rows sequentially and alternates row facing', () => {
    let l = blankLayout()
    l = addRack(l, l.rows[1].id)
    expect(l.rows[1].racks.map((r) => r.name)).toEqual(['B01', 'B02', 'B03'])
    l = addRow(l)
    expect(l.rows[2]).toMatchObject({ name: 'Row C', facing: 'south' })
  })

  it('fills open space with blanking panels', () => {
    let l = blankLayout()
    const rackId = l.rows[0].racks[0].id
    l = addDevice(l, lib, rackId, 'srv-2u', 20)
    l = fillBlanks(l, lib, rackId)
    const s = rackSpace(findRack(l, rackId)!, lib)
    expect(s.freeU).toBe(0)
    expect(s.blankedU).toBe(40)
  })
})

describe('JSON save/load', () => {
  it('round-trips every example', () => {
    for (const ex of EXAMPLES) {
      const l = ex.build()
      expect(parseLayout(serializeLayout(l))).toEqual(l)
    }
  })
  it('rejects malformed files with a useful message', () => {
    expect(() => parseLayout('nope')).toThrow(LayoutParseError)
    expect(() => parseLayout('{"schemaVersion":2}')).toThrow(/schemaVersion/)
    const bad = blankLayout() as unknown as { rows: { racks: { uHeight: unknown }[] }[] }
    bad.rows[0].racks[0].uHeight = 'tall'
    expect(() => parseLayout(JSON.stringify(bad))).toThrow(/uHeight/)
  })
  it('rejects duplicate device ids', () => {
    const l = EXAMPLES[0].build()
    l.rows[1].racks[1].devices.push({ ...l.rows[0].racks[0].devices[0] })
    expect(() => parseLayout(JSON.stringify(l))).toThrow(/Duplicate/)
  })
})
