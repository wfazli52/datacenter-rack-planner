import { feedCapacityWatts, rackFindings, rackHeat, rackPower, rackSpace, rackWeight, type FeedLoad, type Finding } from '../lib/calc'
import { DEVICE_LIBRARY } from '../data/library'
import type { DeviceModel, FeedSide, PowerFeed, Rack, RackDevice } from '../lib/types'
import { SEVERITY_STYLE, fmt, fmt0 } from '../ui'

interface Props {
  rack: Rack
  lib: Map<string, DeviceModel>
  selectedDevice: RackDevice | null
  onUpdateRack: (patch: Partial<Rack>) => void
  onSetFeed: (side: FeedSide, pduModelId: string | null) => void
  onUpdateFeed: (side: FeedSide, patch: Partial<PowerFeed>) => void
  onUpdateDevice: (id: string, patch: Partial<RackDevice>) => void
  onRemoveDevice: (id: string) => void
  onFillBlanks: () => void
  onRemoveRack: () => void
}

const PDUS = DEVICE_LIBRARY.filter((m) => m.category === 'pdu')

function Bar({ value, warnAt = 0.8, label }: { value: number; warnAt?: number; label: string }) {
  const pct = Math.min(100, value * 100)
  const color = value > 1 ? 'bg-rose-500' : value > warnAt ? 'bg-amber-400' : 'bg-emerald-400'
  return (
    <div title={label}>
      <div className="h-2 overflow-hidden rounded bg-slate-800">
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function FeedCard({ load, feed, side, onSet, onUpdate }: { load: FeedLoad; feed: PowerFeed | null; side: FeedSide; onSet: (id: string | null) => void; onUpdate: (p: Partial<PowerFeed>) => void }) {
  return (
    <div className={`rounded border p-2 ${side === 'A' ? 'border-rose-800/70' : 'border-blue-800/70'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold">Feed {side}</span>
        <select
          value={feed?.pduModelId ?? ''}
          onChange={(e) => onSet(e.target.value || null)}
          className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-1 py-0.5 text-xs"
        >
          <option value="">No PDU</option>
          {PDUS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      {feed && (
        <>
          <div className="mt-1.5 grid grid-cols-3 gap-1 text-[11px]">
            <label className="flex flex-col text-slate-500">
              Volts
              <select value={feed.voltage} onChange={(e) => onUpdate({ voltage: Number(e.target.value) as 120 | 208 })} className="rounded border border-slate-700 bg-slate-950 text-slate-200">
                <option value={208}>208</option>
                <option value={120}>120</option>
              </select>
            </label>
            <label className="flex flex-col text-slate-500">
              Breaker A
              <select value={feed.breakerAmps} onChange={(e) => onUpdate({ breakerAmps: Number(e.target.value) })} className="rounded border border-slate-700 bg-slate-950 text-slate-200">
                {[15, 20, 30, 40, 50, 60].map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col text-slate-500">
              Circuit
              <input value={feed.circuit} onChange={(e) => onUpdate({ circuit: e.target.value })} placeholder="PP-1A 14" className="rounded border border-slate-700 bg-slate-950 px-1 text-slate-200" />
            </label>
          </div>
          <div className="mono mt-2 space-y-1 text-[11px] text-slate-300">
            <div className="flex justify-between">
              <span>Normal</span>
              <span>{fmt(load.normalAmps)} A / {fmt(load.deratedAmps)} A usable</span>
            </div>
            <Bar value={load.normalUtilization} label="Normal load vs 80% derated" />
            <div className="flex justify-between">
              <span>Failover (other feed lost)</span>
              <span>{fmt(load.failoverAmps)} A</span>
            </div>
            <Bar value={load.failoverUtilization} label="Failover load vs 80% derated" />
            <div className="text-slate-500">
              Capacity {fmt0(feedCapacityWatts(feed))} W continuous ({feed.breakerAmps} A x 80% x {feed.voltage} V)
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export function Findings({ items }: { items: Finding[] }) {
  if (!items.length)
    return <div className={`rounded border px-2 py-1 text-xs ${SEVERITY_STYLE.ok}`}>No issues: power, weight and airflow checks pass.</div>
  return (
    <ul className="space-y-1">
      {items.map((f, i) => (
        <li key={i} className={`rounded border px-2 py-1 text-xs ${SEVERITY_STYLE[f.severity]}`}>
          <span className="font-semibold uppercase">{f.severity}</span> {f.message}
        </li>
      ))}
    </ul>
  )
}

export function RackPanel({ rack, lib, selectedDevice, onUpdateRack, onSetFeed, onUpdateFeed, onUpdateDevice, onRemoveDevice, onFillBlanks, onRemoveRack }: Props) {
  const power = rackPower(rack, lib)
  const heat = rackHeat(rack, lib)
  const weight = rackWeight(rack, lib)
  const space = rackSpace(rack, lib)
  const findings = rackFindings(rack, lib)
  const selModel = selectedDevice ? lib.get(selectedDevice.modelId) : undefined

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <label className="text-xs text-slate-500">Rack ID</label>
        <input value={rack.name} onChange={(e) => onUpdateRack({ name: e.target.value.toUpperCase() })} className="mono w-20 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-sm font-semibold" />
        <label className="ml-auto text-xs text-slate-500" title="Rated static load">Rating kg</label>
        <input type="number" value={rack.maxWeightKg} onChange={(e) => onUpdateRack({ maxWeightKg: Number(e.target.value) || 0 })} className="mono w-20 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-sm" />
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat label="IT load" value={`${fmt(heat.kw, 2)} kW`} sub={`${fmt(power.ampsAt208)} A @208V | ${fmt(power.ampsAt120)} A @120V`} />
        <Stat label="Heat" value={`${fmt0(heat.btuPerHour)}`} sub={`BTU/hr | ${fmt(heat.tons, 2)} tons`} />
        <Stat label="Weight" value={`${fmt0(weight.totalKg)} kg`} sub={`${fmt0(weight.totalLb)} lb | ${Math.round(weight.utilization * 100)}% of rating`} />
      </div>
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          Space: <span className="mono text-slate-200">{space.usedU}U used, {space.freeU}U free</span>, {space.blankedU}U blanked
        </span>
        <span className={power.redundant ? 'text-emerald-300' : 'text-amber-300'}>{power.redundant ? 'A+B redundant' : 'Not fully redundant'}</span>
      </div>

      <section>
        <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">Checks</h3>
        <Findings items={findings} />
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold tracking-wide text-slate-400 uppercase">Power feeds</h3>
        <FeedCard side="A" feed={rack.feedA} load={power.feeds.A} onSet={(id) => onSetFeed('A', id)} onUpdate={(p) => onUpdateFeed('A', p)} />
        <FeedCard side="B" feed={rack.feedB} load={power.feeds.B} onSet={(id) => onSetFeed('B', id)} onUpdate={(p) => onUpdateFeed('B', p)} />
      </section>

      <section>
        <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">Selected device</h3>
        {selectedDevice && selModel ? (
          <div className="space-y-1.5 rounded border border-slate-700 p-2 text-xs">
            <div className="font-medium text-slate-200">{selModel.name}</div>
            <div className="mono text-slate-400">
              U{selectedDevice.uPosition}
              {selModel.uHeight > 1 && `-U${selectedDevice.uPosition + selModel.uHeight - 1}`} | {selModel.watts} W | {selModel.weightKg} kg | {fmt0(selModel.watts * 3.412)} BTU/hr
            </div>
            {(['hostname', 'assetTag', 'serial'] as const).map((k) => (
              <label key={k} className="flex items-center gap-2">
                <span className="w-16 text-slate-500">{k === 'assetTag' ? 'Asset tag' : k === 'serial' ? 'Serial' : 'Hostname'}</span>
                <input value={selectedDevice[k]} onChange={(e) => onUpdateDevice(selectedDevice.id, { [k]: e.target.value })} className="mono flex-1 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5" />
              </label>
            ))}
            {selModel.psuCount === 1 && (
              <label className="flex items-center gap-2">
                <span className="w-16 text-slate-500">Feed</span>
                <select value={selectedDevice.feed ?? 'A'} onChange={(e) => onUpdateDevice(selectedDevice.id, { feed: e.target.value as FeedSide })} className="rounded border border-slate-700 bg-slate-950 px-1">
                  <option value="A">A</option>
                  <option value="B">B</option>
                </select>
                <span className="text-amber-300">single PSU</span>
              </label>
            )}
            <button onClick={() => onRemoveDevice(selectedDevice.id)} className="rounded border border-rose-700 px-2 py-0.5 text-rose-300 hover:bg-rose-900/40">
              Remove device (Del)
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Click a device in the elevation to edit hostname, asset tag and serial. Drag it to move.</p>
        )}
      </section>

      <div className="flex gap-2 text-xs">
        <button onClick={onFillBlanks} className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">Fill open U with blanking panels</button>
        <button onClick={onRemoveRack} className="ml-auto rounded border border-rose-800 px-2 py-1 text-rose-300 hover:bg-rose-900/40">Delete rack</button>
      </div>
    </div>
  )
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded border border-slate-700 bg-slate-900 p-2">
      <div className="text-[10px] tracking-wide text-slate-500 uppercase">{label}</div>
      <div className="mono text-base font-semibold">{value}</div>
      <div className="text-[10px] leading-tight text-slate-400">{sub}</div>
    </div>
  )
}
