import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Cabling } from './components/Cabling'
import { FloorPlan } from './components/FloorPlan'
import { Inventory } from './components/Inventory'
import { Library } from './components/Library'
import { RackElevation } from './components/RackElevation'
import { RackPanel } from './components/RackPanel'
import { EXAMPLES } from './data/examples'
import { DEVICE_LIBRARY, libraryById } from './data/library'
import { assetInventoryCsv, cableScheduleCsv, findFreeSlot } from './lib/calc'
import { parseLayout, serializeLayout } from './lib/io'
import * as ops from './lib/ops'
import type { DeviceModel, Layout } from './lib/types'
import { download, type DragItem } from './ui'

const STORAGE_KEY = 'dc-rack-planner:layout'
type Tab = 'racks' | 'cabling' | 'inventory'

function initialLayout(): Layout {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) return parseLayout(saved)
  } catch {
    /* fall through to example */
  }
  return EXAMPLES[1].build()
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export default function App() {
  const lib = useMemo(() => libraryById(DEVICE_LIBRARY), [])
  const [layout, setLayout] = useState<Layout>(initialLayout)
  const [rackId, setRackId] = useState<string | null>(() => layout.rows[0]?.racks[0]?.id ?? null)
  const [deviceId, setDeviceId] = useState<string | null>(null)
  const [drag, setDrag] = useState<DragItem | null>(null)
  const [tab, setTab] = useState<Tab>('racks')
  const [toast, setToast] = useState<{ msg: string; bad?: boolean } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, serializeLayout(layout))
  }, [layout])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 3500)
    return () => clearTimeout(t)
  }, [toast])

  const rack = rackId ? ops.findRack(layout, rackId) ?? null : null
  const selectedDevice = rack?.devices.find((d) => d.id === deviceId) ?? null

  // Keep a ref of the latest layout so edits can run synchronously and
  // report failures without side effects inside a state updater.
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  /** Apply an edit; surface thrown reasons as a toast instead of crashing. */
  const apply = useCallback((fn: (l: Layout) => Layout, ok?: string): boolean => {
    try {
      const next = fn(layoutRef.current)
      layoutRef.current = next
      setLayout(next)
      if (ok) setToast({ msg: ok })
      return true
    } catch (e) {
      setToast({ msg: (e as Error).message, bad: true })
      return false
    }
  }, [])

  // Delete key removes the selected device.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return
      if ((e.key === 'Delete' || e.key === 'Backspace') && deviceId) {
        apply((l) => ops.removeDevice(l, deviceId))
        setDeviceId(null)
      }
      if (e.key === 'Escape') setDeviceId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [deviceId, apply])

  const loadLayout = (l: Layout, msg: string) => {
    layoutRef.current = l
    setLayout(l)
    setRackId(l.rows[0]?.racks[0]?.id ?? null)
    setDeviceId(null)
    setToast({ msg })
  }

  const quickAdd = (m: DeviceModel) => {
    if (!rack) return setToast({ msg: 'Select a rack first', bad: true })
    if (m.category === 'pdu') {
      const side = !rack.feedA ? 'A' : 'B'
      return apply((l) => ops.setFeed(l, rack.id, side, m.id), `${m.name} installed on feed ${side}`)
    }
    const u = findFreeSlot(rack, lib, m.uHeight, true)
    if (u === null) return setToast({ msg: `No ${m.uHeight}U space left in ${rack.name}`, bad: true })
    apply((l) => ops.addDevice(l, lib, rack.id, m.id, u), `${m.name} added at U${u}`)
  }

  const onDropAt = (u: number) => {
    if (!rack || !drag) return
    if (drag.kind === 'model') apply((l) => ops.addDevice(l, lib, rack.id, drag.modelId, u))
    else if (drag.rackId === rack.id) apply((l) => ops.moveDevice(l, lib, rack.id, drag.deviceId, u))
    setDrag(null)
  }

  const onImport = async (file: File) => {
    try {
      loadLayout(parseLayout(await file.text()), `Loaded ${file.name}`)
    } catch (e) {
      setToast({ msg: `Could not load ${file.name}: ${(e as Error).message}`, bad: true })
    }
  }

  const base = `${slug(layout.site)}-${slug(layout.room)}`

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-800 bg-slate-900 px-4 py-2">
        <div className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" className="h-6 w-6" />
          <h1 className="font-semibold">DC Rack Planner</h1>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <input value={layout.name} onChange={(e) => apply((l) => ({ ...l, name: e.target.value }))} className="w-56 rounded border border-slate-700 bg-slate-950 px-1.5 py-1" aria-label="Layout name" />
          <label className="text-slate-500">Site</label>
          <input value={layout.site} onChange={(e) => apply((l) => ({ ...l, site: e.target.value.toUpperCase() }))} className="mono w-16 rounded border border-slate-700 bg-slate-950 px-1.5 py-1" />
          <label className="text-slate-500">Room</label>
          <input value={layout.room} onChange={(e) => apply((l) => ({ ...l, room: e.target.value.toUpperCase() }))} className="mono w-12 rounded border border-slate-700 bg-slate-950 px-1.5 py-1" />
        </div>
        <nav className="flex overflow-hidden rounded border border-slate-700 text-sm">
          {(['racks', 'cabling', 'inventory'] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-3 py-1 capitalize ${tab === t ? 'bg-sky-700 text-white' : 'hover:bg-slate-800'}`}>
              {t === 'racks' ? 'Racks & power' : t === 'cabling' ? `Cabling (${layout.connections.length})` : 'Inventory'}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs">
          <select
            value=""
            onChange={(e) => {
              const v = e.target.value
              if (v === 'new') loadLayout(ops.blankLayout(), 'Started a blank layout')
              const ex = EXAMPLES.find((x) => x.id === v)
              if (ex) loadLayout(ex.build(), `Loaded example: ${ex.title}`)
            }}
            className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1"
          >
            <option value="">Open example / new...</option>
            {EXAMPLES.map((ex) => (
              <option key={ex.id} value={ex.id}>{ex.title}</option>
            ))}
            <option value="new">Blank layout</option>
          </select>
          <button onClick={() => fileRef.current?.click()} className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">Load JSON</button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = '' }} />
          <button onClick={() => download(`${base}-layout.json`, serializeLayout(layout), 'application/json')} className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">Save JSON</button>
          <button onClick={() => download(`${base}-assets.csv`, assetInventoryCsv(layout, lib), 'text/csv')} className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">Assets CSV</button>
          <button onClick={() => download(`${base}-cable-schedule.csv`, cableScheduleCsv(layout, lib), 'text/csv')} className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-800">Cables CSV</button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {tab === 'racks' && (
          <div className="hidden w-64 shrink-0 md:block">
            <Library onDragStart={setDrag} onDragEnd={() => setDrag(null)} onQuickAdd={quickAdd} />
          </div>
        )}
        <main className="min-w-0 flex-1 overflow-y-auto p-4">
          {tab === 'racks' && (
            <div className="space-y-4">
              <section className="rounded border border-slate-800 bg-slate-900/40 p-3">
                <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">Floor plan: rows, racks and aisles</h2>
                <FloorPlan
                  layout={layout}
                  lib={lib}
                  selectedRackId={rackId}
                  onSelectRack={(id) => { setRackId(id); setDeviceId(null) }}
                  onAddRack={(rowId) => apply((l) => ops.addRack(l, rowId))}
                  onAddRow={() => apply(ops.addRow)}
                  onUpdateRow={(id, p) => apply((l) => ops.updateRow(l, id, p))}
                  onRemoveRow={(id) => {
                    if (confirm('Remove this row, its racks and their cables?')) apply((l) => ops.removeRow(l, id))
                  }}
                />
              </section>
              {rack ? (
                <div className="flex flex-col gap-4 lg:flex-row">
                  <section className="shrink-0">
                    <h2 className="mb-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
                      Rack {rack.name} elevation (front view, {rack.uHeight}U)
                    </h2>
                    <RackElevation
                      layout={layout}
                      rack={rack}
                      lib={lib}
                      drag={drag}
                      selectedDeviceId={deviceId}
                      onSelectDevice={setDeviceId}
                      onDragStart={setDrag}
                      onDragEnd={() => setDrag(null)}
                      onDropAt={onDropAt}
                      onDropFeed={(side) => {
                        if (drag?.kind === 'model') apply((l) => ops.setFeed(l, rack.id, side, drag.modelId), `PDU installed on feed ${side}`)
                        setDrag(null)
                      }}
                    />
                  </section>
                  <section className="min-w-0 flex-1 lg:max-w-xl">
                    <RackPanel
                      rack={rack}
                      lib={lib}
                      selectedDevice={selectedDevice}
                      onUpdateRack={(p) => apply((l) => ops.updateRack(l, rack.id, p))}
                      onSetFeed={(side, id) => apply((l) => ops.setFeed(l, rack.id, side, id))}
                      onUpdateFeed={(side, p) => apply((l) => ops.updateFeed(l, rack.id, side, p))}
                      onUpdateDevice={(id, p) => apply((l) => ops.updateDevice(l, id, p))}
                      onRemoveDevice={(id) => { apply((l) => ops.removeDevice(l, id)); setDeviceId(null) }}
                      onFillBlanks={() => apply((l) => ops.fillBlanks(l, lib, rack.id), 'Open U filled with blanking panels')}
                      onRemoveRack={() => {
                        if (!confirm(`Delete rack ${rack.name}, its devices and cables?`)) return
                        apply((l) => ops.removeRack(l, rack.id))
                        setRackId(null)
                      }}
                    />
                  </section>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Select a rack on the floor plan to see its elevation.</p>
              )}
            </div>
          )}
          {tab === 'cabling' && (
            <Cabling
              layout={layout}
              lib={lib}
              rack={rack}
              onAdd={(a, b) => apply((l) => ops.addConnection(l, lib, a, b), 'Cable added')}
              onAutoPatch={(a, b) => {
                let added = 0
                const ok = apply((l) => {
                  const r = ops.autoPatch(l, lib, a, b)
                  added = r.added
                  return r.layout
                })
                if (ok) setToast({ msg: added ? `Auto-patched ${added} cable(s)` : 'No free port pairs left', bad: !added })
              }}
              onUpdate={(id, p) => apply((l) => ops.updateConnection(l, id, p))}
              onRemove={(id) => apply((l) => ops.removeConnection(l, id))}
              onExport={() => download(`${base}-cable-schedule.csv`, cableScheduleCsv(layout, lib), 'text/csv')}
            />
          )}
          {tab === 'inventory' && (
            <Inventory
              layout={layout}
              lib={lib}
              onUpdateDevice={(id, p) => apply((l) => ops.updateDevice(l, id, p))}
              onSelect={(r, d) => { setRackId(r); setDeviceId(d); setTab('racks') }}
              onExport={() => download(`${base}-assets.csv`, assetInventoryCsv(layout, lib), 'text/csv')}
            />
          )}
        </main>
      </div>

      {toast && (
        <div role="status" className={`fixed right-4 bottom-4 z-50 max-w-sm rounded border px-3 py-2 text-sm shadow-lg ${toast.bad ? 'border-rose-600 bg-rose-950 text-rose-100' : 'border-emerald-600 bg-emerald-950 text-emerald-100'}`}>
          {toast.msg}
        </div>
      )}
    </div>
  )
}
