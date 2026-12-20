import { useMemo, useState } from 'react'
import { cableLabel, estimateCableLength, indexDevices, usedPorts, validateConnections, type DeviceLocation } from '../lib/calc'
import type { CableType, Connection, DeviceModel, Layout, Rack } from '../lib/types'
import { SEVERITY_STYLE } from '../ui'

interface Props {
  layout: Layout
  lib: Map<string, DeviceModel>
  rack: Rack | null
  onAdd: (a: Connection['a'], b: Connection['b']) => void
  onAutoPatch: (fromId: string, toId: string) => void
  onUpdate: (id: string, patch: Partial<Connection>) => void
  onRemove: (id: string) => void
  onExport: () => void
}

const CABLE_TYPES: CableType[] = ['Cat6A', 'OM4 LC-LC', 'DAC', 'AOC']
const COLORS = ['', 'blue', 'yellow', 'green', 'red', 'orange', 'white', 'black', 'aqua', 'purple']

const devLabel = (l: DeviceLocation) => `${l.rack.name} U${String(l.device.uPosition).padStart(2, '0')} ${l.device.hostname || l.model?.name}`

function PortGrid({ layout, loc, selected, onPick }: { layout: Layout; loc: DeviceLocation | undefined; selected: number; onPick: (p: number) => void }) {
  if (!loc?.model) return null
  const used = usedPorts(layout, loc.device.id)
  const n = loc.model.ports
  const cols = n > 24 ? 24 : n > 12 ? 12 : n
  return (
    <div className="mt-1">
      <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }, (_, i) => i + 1).map((p) => (
          <button
            key={p}
            onClick={() => onPick(p)}
            disabled={used.has(p)}
            title={used.has(p) ? `Port ${p}: patched` : `Port ${p}: free`}
            className={`mono h-5 rounded-[2px] text-[9px] ${
              p === selected ? 'bg-sky-400 text-black' : used.has(p) ? 'cursor-not-allowed bg-emerald-700 text-emerald-100' : 'bg-slate-700 text-slate-300 hover:bg-slate-500'
            }`}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="mt-0.5 text-[10px] text-slate-500">
        {used.size}/{n} ports patched ({loc.model.portType})
      </div>
    </div>
  )
}

export function Cabling({ layout, lib, rack, onAdd, onAutoPatch, onUpdate, onRemove, onExport }: Props) {
  const devices = useMemo(() => indexDevices(layout, lib), [layout, lib])
  const patchable = useMemo(() => [...devices.values()].filter((l) => (l.model?.ports ?? 0) > 0), [devices])
  const issues = useMemo(() => validateConnections(layout, lib), [layout, lib])
  const [aId, setAId] = useState('')
  const [bId, setBId] = useState('')
  const [aPort, setAPort] = useState(0)
  const [bPort, setBPort] = useState(0)
  const [scope, setScope] = useState<'rack' | 'all'>(rack ? 'rack' : 'all')

  const rows = layout.connections
    .map((c, i) => ({ c, seq: i + 1 }))
    .filter(({ c }) => {
      if (scope === 'all' || !rack) return true
      return devices.get(c.a.deviceId)?.rack.id === rack.id || devices.get(c.b.deviceId)?.rack.id === rack.id
    })

  const Picker = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded border border-slate-700 bg-slate-950 px-1 py-1 text-xs">
      <option value="">Select device...</option>
      {layout.rows.flatMap((row) =>
        row.racks.map((r) => (
          <optgroup key={r.id} label={`Rack ${r.name}`}>
            {patchable
              .filter((l) => l.rack.id === r.id)
              .sort((x, y) => y.device.uPosition - x.device.uPosition)
              .map((l) => (
                <option key={l.device.id} value={l.device.id}>
                  {devLabel(l)} ({l.model?.ports}p)
                </option>
              ))}
          </optgroup>
        )),
      )}
    </select>
  )

  return (
    <div className="space-y-4">
      <section className="rounded border border-slate-700 bg-slate-900/60 p-3">
        <h3 className="text-sm font-semibold">Patch a connection</h3>
        <p className="mb-2 text-xs text-slate-400">
          Pick two devices and a free port on each (green = already patched). Labels follow ANSI/TIA-606 style{' '}
          <code className="mono text-slate-300">SITE-ROOM-RACK-U##-P##</code>.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-semibold text-slate-400">A end (e.g. patch panel)</div>
            <Picker value={aId} onChange={(v) => { setAId(v); setAPort(0) }} />
            <PortGrid layout={layout} loc={devices.get(aId)} selected={aPort} onPick={setAPort} />
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-slate-400">B end (e.g. switch)</div>
            <Picker value={bId} onChange={(v) => { setBId(v); setBPort(0) }} />
            <PortGrid layout={layout} loc={devices.get(bId)} selected={bPort} onPick={setBPort} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <button
            disabled={!aId || !bId || !aPort || !bPort}
            onClick={() => {
              onAdd({ deviceId: aId, port: aPort }, { deviceId: bId, port: bPort })
              setAPort(0)
              setBPort(0)
            }}
            className="rounded bg-sky-600 px-3 py-1 font-medium text-white enabled:hover:bg-sky-500 disabled:opacity-40"
          >
            Add cable {aPort ? `P${aPort}` : ''} {bPort ? `> P${bPort}` : ''}
          </button>
          <button
            disabled={!aId || !bId}
            onClick={() => onAutoPatch(aId, bId)}
            className="rounded border border-slate-600 px-3 py-1 enabled:hover:bg-slate-800 disabled:opacity-40"
            title="Connect free ports one-for-one in port order"
          >
            Auto-patch all free ports 1:1
          </button>
        </div>
      </section>

      <section>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold">Cable schedule</h3>
          <div className="flex overflow-hidden rounded border border-slate-700 text-xs">
            {rack && (
              <button onClick={() => setScope('rack')} className={`px-2 py-0.5 ${scope === 'rack' ? 'bg-slate-700' : ''}`}>
                Rack {rack.name}
              </button>
            )}
            <button onClick={() => setScope('all')} className={`px-2 py-0.5 ${scope === 'all' || !rack ? 'bg-slate-700' : ''}`}>
              All ({layout.connections.length})
            </button>
          </div>
          {issues.length > 0 && <span className={`rounded border px-2 py-0.5 text-xs ${SEVERITY_STYLE.critical}`}>{issues.length} cabling issue(s)</span>}
          <button onClick={onExport} className="ml-auto rounded border border-slate-600 px-2 py-1 text-xs hover:bg-slate-800">
            Export cable schedule CSV
          </button>
        </div>
        <div className="overflow-x-auto rounded border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-900 text-slate-400">
              <tr>
                <th className="px-2 py-1.5">Cable ID</th>
                <th className="px-2 py-1.5">A-end label</th>
                <th className="px-2 py-1.5">A device</th>
                <th className="px-2 py-1.5">B-end label</th>
                <th className="px-2 py-1.5">B device</th>
                <th className="px-2 py-1.5">Media</th>
                <th className="px-2 py-1.5">Length</th>
                <th className="px-2 py-1.5">Color</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-2 py-4 text-center text-slate-500">
                    No cables yet.
                  </td>
                </tr>
              )}
              {rows.map(({ c, seq }) => {
                const lbl = cableLabel(layout, c, devices, seq)
                const a = devices.get(c.a.deviceId)
                const b = devices.get(c.b.deviceId)
                const est = a && b ? estimateCableLength(a, b) : undefined
                const bad = issues.filter((i) => i.connectionId === c.id)
                return (
                  <tr key={c.id} className={`border-t border-slate-800 ${bad.length ? 'bg-rose-950/40' : 'hover:bg-slate-900'}`} title={bad.map((i) => i.message).join('\n')}>
                    <td className="mono px-2 py-1 whitespace-nowrap text-slate-300">{lbl.cableId}</td>
                    <td className="mono px-2 py-1 whitespace-nowrap">{lbl.aEnd}</td>
                    <td className="px-2 py-1 whitespace-nowrap text-slate-400">{a?.device.hostname || a?.model?.name} :{c.a.port}</td>
                    <td className="mono px-2 py-1 whitespace-nowrap">{lbl.bEnd}</td>
                    <td className="px-2 py-1 whitespace-nowrap text-slate-400">{b?.device.hostname || b?.model?.name} :{c.b.port}</td>
                    <td className="px-2 py-1">
                      <select value={c.cableType} onChange={(e) => onUpdate(c.id, { cableType: e.target.value as CableType })} className="rounded border border-slate-700 bg-slate-950">
                        {CABLE_TYPES.map((t) => <option key={t}>{t}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-1">
                      <input
                        type="number"
                        step={0.5}
                        min={0}
                        value={c.lengthM ?? ''}
                        placeholder={est !== undefined ? `${est} m` : ''}
                        onChange={(e) => onUpdate(c.id, { lengthM: e.target.value === '' ? undefined : Number(e.target.value) })}
                        className="mono w-16 rounded border border-slate-700 bg-slate-950 px-1"
                        title="Blank = estimated from rack positions, rounded up to a stock length"
                      />
                    </td>
                    <td className="px-2 py-1">
                      <select value={c.color ?? ''} onChange={(e) => onUpdate(c.id, { color: e.target.value || undefined })} className="rounded border border-slate-700 bg-slate-950">
                        {COLORS.map((t) => <option key={t} value={t}>{t || '-'}</option>)}
                      </select>
                    </td>
                    <td className="px-2 py-1 text-right">
                      <button onClick={() => onRemove(c.id)} className="text-slate-500 hover:text-rose-400" aria-label="Remove cable">
                        &times;
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
