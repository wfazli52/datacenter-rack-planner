import { useMemo, useState } from 'react'
import { DEVICE_LIBRARY } from '../data/library'
import type { DeviceCategory, DeviceModel } from '../lib/types'
import { CATEGORY_STYLE, type DragItem } from '../ui'

const ORDER: DeviceCategory[] = ['server', 'storage', 'switch', 'patch-panel', 'cable-manager', 'blanking', 'pdu']

interface Props {
  onDragStart: (item: DragItem) => void
  onDragEnd: () => void
  onQuickAdd: (model: DeviceModel) => void
}

export function Library({ onDragStart, onDragEnd, onQuickAdd }: Props) {
  const [q, setQ] = useState('')
  const groups = useMemo(() => {
    const s = q.toLowerCase()
    const list = DEVICE_LIBRARY.filter((m) => !s || `${m.name} ${m.category} ${m.notes ?? ''}`.toLowerCase().includes(s))
    return ORDER.map((c) => ({ c, items: list.filter((m) => m.category === c) })).filter((g) => g.items.length)
  }, [q])

  return (
    <aside className="flex h-full flex-col border-r border-slate-800 bg-slate-900/60">
      <div className="border-b border-slate-800 p-3">
        <h2 className="text-sm font-semibold tracking-wide text-slate-300 uppercase">Device library</h2>
        <p className="mt-1 text-xs text-slate-500">Drag onto a rack, or click + to add to the selected rack.</p>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter devices..."
          className="mt-2 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 text-sm outline-none focus:border-sky-500"
        />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {groups.map(({ c, items }) => (
          <section key={c}>
            <h3 className="mb-1 text-xs font-medium text-slate-400">{CATEGORY_STYLE[c].label}</h3>
            <ul className="space-y-1.5">
              {items.map((m) => (
                <li
                  key={m.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'copy'
                    e.dataTransfer.setData('text/plain', m.id)
                    onDragStart({ kind: 'model', modelId: m.id })
                  }}
                  onDragEnd={onDragEnd}
                  className={`group cursor-grab rounded border-l-4 ${CATEGORY_STYLE[m.category].border} bg-slate-800/70 px-2 py-1.5 hover:bg-slate-800 active:cursor-grabbing`}
                  title={m.notes}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm leading-tight text-slate-100">{m.name}</span>
                    <button
                      onClick={() => onQuickAdd(m)}
                      className="rounded px-1.5 text-sm text-slate-400 hover:bg-slate-700 hover:text-white"
                      aria-label={`Add ${m.name} to selected rack`}
                    >
                      +
                    </button>
                  </div>
                  <div className="mono mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-slate-400">
                    <span>{m.uHeight === 0 ? '0U' : `${m.uHeight}U`}</span>
                    {m.watts > 0 && <span>{m.watts} W</span>}
                    <span>{m.weightKg} kg</span>
                    {m.ports > 0 && <span>{m.ports}x {m.portType}</span>}
                    {m.psuCount > 0 && <span>{m.psuCount === 1 ? '1 PSU' : 'A+B PSU'}</span>}
                    {m.outlets && <span>{m.outlets} outlets</span>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </aside>
  )
}
