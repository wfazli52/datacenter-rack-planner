import { useState } from 'react'
import { canPlace, usedPorts } from '../lib/calc'
import type { DeviceModel, FeedSide, Layout, Rack } from '../lib/types'
import { CATEGORY_STYLE, UPX, type DragItem } from '../ui'

interface Props {
  layout: Layout
  rack: Rack
  lib: Map<string, DeviceModel>
  drag: DragItem | null
  selectedDeviceId: string | null
  onSelectDevice: (id: string | null) => void
  onDragStart: (item: DragItem) => void
  onDragEnd: () => void
  onDropAt: (uPosition: number) => void
  onDropFeed: (side: FeedSide) => void
}

export function RackElevation({ layout, rack, lib, drag, selectedDeviceId, onSelectDevice, onDragStart, onDragEnd, onDropAt, onDropFeed }: Props) {
  const [hoverU, setHoverU] = useState<number | null>(null)
  const [railHover, setRailHover] = useState<FeedSide | null>(null)
  const height = rack.uHeight * UPX

  const dragModel =
    drag?.kind === 'model' ? lib.get(drag.modelId) : drag?.kind === 'device' ? lib.get(rack.devices.find((d) => d.id === drag.deviceId)?.modelId ?? '') : undefined
  const isPduDrag = dragModel?.category === 'pdu'

  // Translate pointer position to the bottom U the dragged device would occupy.
  const targetBottom = (clientY: number, el: HTMLElement): number | null => {
    if (!dragModel || dragModel.uHeight < 1) return null
    const y = clientY - el.getBoundingClientRect().top
    const pointerU = rack.uHeight - Math.floor(y / UPX)
    const grab = drag?.kind === 'device' ? drag.grabOffset : dragModel.uHeight - 1 // new devices hang from the pointer
    return pointerU - grab
  }

  const preview = (() => {
    if (hoverU === null || !dragModel || dragModel.uHeight < 1) return null
    const ignore = drag?.kind === 'device' ? drag.deviceId : undefined
    const res = canPlace(rack, lib, hoverU, dragModel.uHeight, ignore)
    return { bottom: hoverU, h: dragModel.uHeight, ...res }
  })()

  const Rail = ({ side }: { side: FeedSide }) => {
    const feed = side === 'A' ? rack.feedA : rack.feedB
    const m = feed && lib.get(feed.pduModelId)
    const active = railHover === side
    return (
      <div
        onDragOver={(e) => {
          if (!isPduDrag) return
          e.preventDefault()
          setRailHover(side)
        }}
        onDragLeave={() => setRailHover(null)}
        onDrop={(e) => {
          e.preventDefault()
          setRailHover(null)
          onDropFeed(side)
        }}
        className={`flex w-7 flex-col items-center justify-center rounded border text-[10px] transition ${
          active
            ? 'border-emerald-400 bg-emerald-900/40'
            : isPduDrag
              ? 'border-dashed border-rose-400 bg-rose-950/40'
              : feed
                ? `${side === 'A' ? 'border-rose-500/60 bg-rose-900/30' : 'border-blue-500/60 bg-blue-900/30'}`
                : 'border-dashed border-slate-700 bg-slate-900'
        }`}
        style={{ height }}
        title={feed ? `${m?.name} - ${feed.voltage}V ${feed.breakerAmps}A ${feed.circuit}` : `Drop a PDU here for feed ${side}`}
      >
        <span className="font-bold">{side}</span>
        <span className="mt-1 [writing-mode:vertical-rl] text-slate-300">
          {feed ? `${feed.voltage}V ${feed.breakerAmps}A PDU` : 'no PDU'}
        </span>
      </div>
    )
  }

  return (
    <div className="flex select-none gap-1.5">
      <Rail side="A" />
      {/* U numbers */}
      <div className="mono flex flex-col text-right text-[10px] text-slate-500" style={{ height }}>
        {Array.from({ length: rack.uHeight }, (_, i) => (
          <div key={i} style={{ height: UPX, lineHeight: `${UPX}px` }}>
            {rack.uHeight - i}
          </div>
        ))}
      </div>
      <div
        className="relative w-72 rounded-sm border-x-4 border-slate-600 bg-slate-950"
        style={{ height, backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${UPX - 1}px, rgb(30 41 59) ${UPX - 1}px ${UPX}px)` }}
        onDragOver={(e) => {
          const u = targetBottom(e.clientY, e.currentTarget)
          if (u === null) return
          e.preventDefault()
          e.dataTransfer.dropEffect = drag?.kind === 'device' ? 'move' : 'copy'
          if (u !== hoverU) setHoverU(u)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setHoverU(null)
        }}
        onDrop={(e) => {
          e.preventDefault()
          const u = targetBottom(e.clientY, e.currentTarget)
          setHoverU(null)
          if (u !== null) onDropAt(u)
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onSelectDevice(null)
        }}
      >
        {rack.devices.map((d) => {
          const m = lib.get(d.modelId)
          if (!m) return null
          const top = (rack.uHeight - (d.uPosition + m.uHeight - 1)) * UPX
          const st = CATEGORY_STYLE[m.category]
          const sel = d.id === selectedDeviceId
          const dragging = drag?.kind === 'device' && drag.deviceId === d.id
          const patched = m.ports > 0 ? usedPorts(layout, d.id).size : 0
          return (
            <div
              key={d.id}
              draggable
              onDragStart={(e) => {
                const y = e.clientY - e.currentTarget.getBoundingClientRect().top
                const fromTop = Math.floor(y / UPX)
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', d.id)
                onDragStart({ kind: 'device', deviceId: d.id, rackId: rack.id, grabOffset: m.uHeight - 1 - fromTop })
              }}
              onDragEnd={onDragEnd}
              onClick={() => onSelectDevice(d.id)}
              className={`absolute inset-x-0.5 flex cursor-grab items-center gap-2 overflow-hidden rounded-[2px] border px-1.5 text-[11px] ${st.bg} ${st.border} ${
                sel ? 'z-10 ring-2 ring-white' : ''
              } ${dragging ? 'opacity-30' : ''}`}
              style={{ top: top + 1, height: m.uHeight * UPX - 2 }}
              title={`${d.hostname || m.name}\n${m.name}\nU${d.uPosition}${m.uHeight > 1 ? `-U${d.uPosition + m.uHeight - 1}` : ''} | ${m.watts} W | ${m.weightKg} kg`}
            >
              {m.category === 'blanking' ? (
                <span className="w-full text-center text-slate-500">blank</span>
              ) : (
                <>
                  <span className="truncate font-medium text-white">{d.hostname || m.name}</span>
                  <span className="mono ml-auto shrink-0 text-white/70">
                    {m.ports > 0 && `${patched}/${m.ports}p `}
                    {m.watts > 0 && `${m.watts}W`}
                  </span>
                  {m.psuCount === 1 && (
                    <span className="shrink-0 rounded bg-amber-500/80 px-1 text-[9px] font-bold text-black" title="Single PSU">
                      1PSU
                    </span>
                  )}
                </>
              )}
            </div>
          )
        })}
        {preview && (
          <div
            className={`pointer-events-none absolute inset-x-0.5 z-20 rounded-[2px] border-2 border-dashed text-[11px] ${
              preview.ok ? 'border-emerald-400 bg-emerald-400/20 text-emerald-200' : 'border-rose-500 bg-rose-500/20 text-rose-200'
            }`}
            style={{ top: (rack.uHeight - (preview.bottom + preview.h - 1)) * UPX, height: preview.h * UPX }}
          >
            <span className="px-1">{preview.ok ? `U${preview.bottom}` : preview.reason}</span>
          </div>
        )}
      </div>
      <div className="mono flex flex-col text-[10px] text-slate-500" style={{ height }}>
        {Array.from({ length: rack.uHeight }, (_, i) => (
          <div key={i} style={{ height: UPX, lineHeight: `${UPX}px` }}>
            {rack.uHeight - i}
          </div>
        ))}
      </div>
      <Rail side="B" />
    </div>
  )
}
