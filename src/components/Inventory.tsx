import { useState } from 'react'
import { siteSummary } from '../lib/calc'
import type { DeviceModel, Layout, RackDevice } from '../lib/types'
import { fmt, fmt0 } from '../ui'

interface Props {
  layout: Layout
  lib: Map<string, DeviceModel>
  onUpdateDevice: (id: string, patch: Partial<RackDevice>) => void
  onSelect: (rackId: string, deviceId: string) => void
  onExport: () => void
}

export function Inventory({ layout, lib, onUpdateDevice, onSelect, onExport }: Props) {
  const [q, setQ] = useState('')
  const [hidePassive, setHidePassive] = useState(true)
  const s = siteSummary(layout, lib)
  const items = layout.rows.flatMap((row) =>
    row.racks.flatMap((rack) =>
      [...rack.devices]
        .sort((a, b) => b.uPosition - a.uPosition)
        .map((d) => ({ row, rack, d, m: lib.get(d.modelId) })),
    ),
  )
  const needle = q.toLowerCase()
  const shown = items.filter(({ rack, d, m }) => {
    if (hidePassive && (m?.category === 'blanking' || m?.category === 'cable-manager')) return false
    return !needle || `${rack.name} ${d.hostname} ${d.assetTag} ${d.serial} ${m?.name}`.toLowerCase().includes(needle)
  })
  const missing = items.filter(({ d, m }) => m && m.category !== 'blanking' && m.category !== 'cable-manager' && (!d.assetTag || !d.serial)).length

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
        {[
          ['Racks', s.racks],
          ['Devices', s.devices],
          ['IT load', `${fmt(s.totalWatts / 1000, 1)} kW`],
          ['Heat', `${fmt0(s.btuPerHour)} BTU/hr`],
          ['Cooling', `${fmt(s.tons, 1)} tons`],
          ['Racks w/ issues', `${s.criticalRacks} crit / ${s.warningRacks} warn`],
        ].map(([k, v]) => (
          <div key={k} className="rounded border border-slate-700 bg-slate-900 p-2">
            <div className="text-[10px] tracking-wide text-slate-500 uppercase">{k}</div>
            <div className="mono text-sm font-semibold">{v}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hostname, asset tag, serial..." className="w-64 rounded border border-slate-700 bg-slate-950 px-2 py-1" />
        <label className="flex items-center gap-1 text-slate-400">
          <input type="checkbox" checked={hidePassive} onChange={(e) => setHidePassive(e.target.checked)} /> hide blanks / cable managers
        </label>
        {missing > 0 && <span className="text-amber-300">{missing} device(s) missing asset tag or serial</span>}
        <button onClick={onExport} className="ml-auto rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">
          Export asset inventory CSV
        </button>
      </div>
      <div className="overflow-x-auto rounded border border-slate-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              {['Rack', 'U', 'Hostname', 'Asset tag', 'Serial', 'Model', 'W', 'kg', 'PSU'].map((h) => (
                <th key={h} className="px-2 py-1.5">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map(({ rack, d, m }) => (
              <tr key={d.id} className="border-t border-slate-800 hover:bg-slate-900">
                <td className="mono px-2 py-1">
                  <button onClick={() => onSelect(rack.id, d.id)} className="text-sky-300 hover:underline">{rack.name}</button>
                </td>
                <td className="mono px-2 py-1">{d.uPosition}</td>
                {(['hostname', 'assetTag', 'serial'] as const).map((k) => (
                  <td key={k} className="px-1 py-0.5">
                    <input
                      value={d[k]}
                      onChange={(e) => onUpdateDevice(d.id, { [k]: e.target.value })}
                      className={`mono w-full min-w-24 rounded border bg-transparent px-1 py-0.5 ${!d[k] && k !== 'hostname' ? 'border-amber-700/60' : 'border-transparent hover:border-slate-700'}`}
                    />
                  </td>
                ))}
                <td className="px-2 py-1 whitespace-nowrap text-slate-300">{m?.name}</td>
                <td className="mono px-2 py-1">{m?.watts}</td>
                <td className="mono px-2 py-1">{m?.weightKg}</td>
                <td className="px-2 py-1">{m?.psuCount === 1 ? `1 (${d.feed ?? 'A'})` : m?.psuCount ? 'A+B' : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
