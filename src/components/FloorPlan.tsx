import { computeAisles, rackHeat, rackPower, rackSpace, rackStatus, type AisleType } from '../lib/calc'
import type { DeviceModel, Layout, Row } from '../lib/types'
import { SEVERITY_DOT, fmt } from '../ui'

interface Props {
  layout: Layout
  lib: Map<string, DeviceModel>
  selectedRackId: string | null
  onSelectRack: (id: string) => void
  onAddRack: (rowId: string) => void
  onAddRow: () => void
  onUpdateRow: (rowId: string, patch: Partial<Row>) => void
  onRemoveRow: (rowId: string) => void
}

const AISLE_STYLE: Record<AisleType, string> = {
  cold: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
  'perimeter-cold': 'bg-sky-500/10 text-sky-300/80 border-sky-500/30',
  hot: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  'perimeter-hot': 'bg-rose-500/10 text-rose-300/80 border-rose-500/30',
  mixed: 'bg-amber-500/20 text-amber-200 border-amber-500/60',
}

export function FloorPlan({ layout, lib, selectedRackId, onSelectRack, onAddRack, onAddRow, onUpdateRow, onRemoveRow }: Props) {
  const aisles = computeAisles(layout.rows)

  const Aisle = ({ i }: { i: number }) => {
    const a = aisles[i]
    return (
      <div className={`rounded border border-dashed px-3 py-1 text-center text-[11px] font-semibold tracking-widest uppercase ${AISLE_STYLE[a.type]}`}>
        {a.type.includes('cold') ? '\u2744 ' : a.type.includes('hot') ? '\u2668 ' : '\u26A0 '}
        {a.label}
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      {layout.rows.map((row, i) => (
        <div key={row.id} className="space-y-1.5">
          <Aisle i={i} />
          <div className="flex items-stretch gap-2">
            <div className="flex w-28 shrink-0 flex-col justify-center gap-1 text-xs">
              <input
                value={row.name}
                onChange={(e) => onUpdateRow(row.id, { name: e.target.value })}
                className="w-full rounded bg-transparent px-1 font-semibold text-slate-200 outline-none hover:bg-slate-800 focus:bg-slate-800"
              />
              <button
                onClick={() => onUpdateRow(row.id, { facing: row.facing === 'north' ? 'south' : 'north' })}
                className="rounded border border-slate-700 px-1 py-0.5 text-left text-slate-400 hover:border-slate-500 hover:text-slate-200"
                title="Toggle which side the rack fronts (cold-air intakes) face"
              >
                Fronts face {row.facing === 'north' ? '\u2191 N' : '\u2193 S'}
              </button>
              <button onClick={() => onRemoveRow(row.id)} className="text-left text-slate-600 hover:text-rose-400">
                remove row
              </button>
            </div>
            <div className="flex flex-1 gap-2 overflow-x-auto pb-1">
              {row.racks.map((rack) => {
                const p = rackPower(rack, lib)
                const h = rackHeat(rack, lib)
                const s = rackSpace(rack, lib)
                const st = rackStatus(rack, lib)
                const sel = rack.id === selectedRackId
                return (
                  <button
                    key={rack.id}
                    onClick={() => onSelectRack(rack.id)}
                    className={`relative w-28 shrink-0 rounded border px-2 py-1.5 text-left transition ${
                      sel ? 'border-sky-400 bg-sky-950/60 ring-1 ring-sky-400' : 'border-slate-700 bg-slate-900 hover:border-slate-500'
                    }`}
                  >
                    {/* front-edge marker shows which side is the cold-aisle front */}
                    <div
                      className={`absolute inset-x-1 h-0.5 rounded bg-sky-400/70 ${row.facing === 'north' ? 'top-0' : 'bottom-0'}`}
                    />
                    <div className="flex items-center justify-between">
                      <span className="mono text-sm font-semibold">{rack.name}</span>
                      <span className={`h-2.5 w-2.5 rounded-full ${SEVERITY_DOT[st]}`} title={`Status: ${st}`} />
                    </div>
                    <div className="mono mt-0.5 text-[11px] leading-tight text-slate-400">
                      <div>{fmt(h.kw, 2)} kW</div>
                      <div>{s.usedU}/{rack.uHeight}U used</div>
                      <div>{p.feeds.A.present && p.feeds.B.present ? 'A+B' : p.feeds.A.present || p.feeds.B.present ? 'single feed' : 'no PDU'}</div>
                    </div>
                    <div className="mt-1 h-1 overflow-hidden rounded bg-slate-800" title="Worst-case feed utilisation vs 80% derated limit">
                      <div
                        className={`h-full ${p.status === 'critical' ? 'bg-rose-500' : p.status === 'warning' ? 'bg-amber-400' : 'bg-emerald-400'}`}
                        style={{ width: `${Math.min(100, Math.max(p.feeds.A.failoverUtilization, p.feeds.B.failoverUtilization) * 100)}%` }}
                      />
                    </div>
                  </button>
                )
              })}
              <button
                onClick={() => onAddRack(row.id)}
                className="w-16 shrink-0 rounded border border-dashed border-slate-700 text-xs text-slate-500 hover:border-slate-500 hover:text-slate-300"
              >
                + rack
              </button>
            </div>
          </div>
        </div>
      ))}
      <Aisle i={layout.rows.length} />
      <button onClick={onAddRow} className="text-xs text-slate-500 hover:text-slate-300">
        + add row
      </button>
    </div>
  )
}
