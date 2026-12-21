# DC Rack Planner

[![CI](https://github.com/wfazli52/datacenter-rack-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/wfazli52/datacenter-rack-planner/actions/workflows/ci.yml)

A browser-based tool for planning **data center racks, power and cabling**. You lay out 42U rack elevations with drag and drop, and it checks your A+B redundant power budget against the 80% continuous-load rule. It also works out heat load and weight, and generates ANSI/TIA-606 style cable labels, with CSV exports for the cable schedule and asset inventory.

**Live demo:** [datacenter-rack-planner.vercel.app](https://datacenter-rack-planner.vercel.app)

It runs fully client-side (no backend, no account) and is built with **Vite + React + TypeScript + Tailwind CSS**. The calculation engine is a pure TypeScript module covered by **Vitest** tests.

![DC Rack Planner: floor plan with hot/cold aisles, rack elevation and power checks](docs/screenshot.jpg)

## Features

**Racks and floor plan**
- 42U rack elevation editor. Drag devices in from the library, drag them to move, and get a live green/red drop preview that explains *why* a slot is invalid ("Overlaps spine1 at U39").
- Device library: servers, GPU nodes, storage, switches, Cat6A and fiber patch panels, cable managers, blanking panels and zero-U PDUs. Each has its U height, watts, weight, port count and type, and PSU count.
- Multiple racks in rows. **Hot aisle and cold aisle labels** are worked out from which way each row faces. A row that blows exhaust into another row's intake is flagged as a *mixed aisle*.
- "Fill open U with blanking panels" button, plus an airflow check that counts open U.

**Power, cooling and weight**
- **A+B redundant feeds**: drop a PDU onto the A or B rail, then set the voltage (120/208 V), breaker size and panel circuit.
- Per-feed amps in **normal** and **failover** (other feed lost) operation, measured against the **80% continuous-load limit** (NEC 210.19/210.20).
- Rack load shown at both 208 V and 120 V. Warnings for single-corded devices, single-feed racks, failover overloads and breaker trips.
- **Heat load** in BTU/hr, kW and tons of cooling.
- **Weight check** against the rack's rated load, plus a warning for heavy gear mounted high (tip-over risk).

**Cabling**
- Port map with a clickable port grid per device (green = already patched).
- Patch individual ports, or **auto-patch** a patch panel to a switch one-for-one.
- Auto-generated **TIA-606 style labels**: `SITE-ROOM-RACK-U##-P##` (e.g. `DAL1-H2-A03-U42-P07`), near/far tag text for each end, and stable cable IDs (`DAL1-H2-C0042`).
- Suggested media (Cat6A / OM4 LC-LC / DAC) and an estimated length, rounded up to a stocked patch-cord length.
- Validation catches double-booked ports, ports that don't exist and cables to deleted devices.
- **Cable schedule CSV export**.

**Inventory and files**
- Asset inventory with editable hostname, asset tag and serial, a search box and site totals (kW, BTU/hr, tons, racks with issues).
- **Asset inventory CSV export**, including PDUs with their feed and circuit.
- **Save and load layouts as JSON** (validated on load). Your work is also autosaved to browser localStorage.
- Two example layouts ship with the app:
  - **Enterprise server room**: 4 racks, mixed 120 V/208 V, a single-feed lab rack, single-PSU legacy servers.
  - **Colo data hall with hot-aisle containment**: 11 racks in 3 rows, spine/leaf with fiber trunks, plus deliberate teaching faults (a GPU rack that overloads its feeds, a compute rack that would overload one feed if the other failed, a heavy JBOD mounted too high).

## Getting started

Requires Node 20+.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest unit tests
npm run build    # type-check + production build to dist/
```

### Deploy to Vercel (free)

Import the repository in Vercel. It detects Vite automatically (build: `npm run build`, output: `dist`), and `vercel.json` sets the same. There are no environment variables or backend.

## Project structure

```
src/
  lib/
    types.ts        Data model (Layout > Row > Rack > RackDevice, Connection)
    calc.ts         Pure calculations: power, heat, weight, space, aisles, labels, CSV
    ops.ts          Immutable layout edits (add/move/remove, auto-patch, ...)
    io.ts           JSON save/load with schema validation
    *.test.ts       Vitest tests
  data/
    library.ts      Device catalog
    examples.ts     The two example data centers
  components/       React UI (FloorPlan, RackElevation, RackPanel, Cabling, Inventory, Library)
docs/               Data center operations guide
```

## How the power check works

Dual-corded devices share load roughly 50/50 across feeds A and B. If one feed fails, the survivor carries everything. So the planner checks the **failover** load on each feed against **80% of its breaker**:

```
6 x 650 W = 3,900 W on 208 V / 30 A feeds  (24 A usable each)
normal   = 1,950 W per feed  ->  9.4 A
failover = 3,900 W on one    -> 18.8 A   OK, the rack is A+B redundant
```

The [power and cooling reference](docs/power-and-cooling-reference.md) has all the formulas.

## Operations guide

[`docs/`](docs/README.md) has a short data center operations guide:
- [Rack-and-stack checklist](docs/rack-and-stack-checklist.md)
- [Cable management standards](docs/cable-management-standards.md) (TIA-606 labeling, color code, bend radius)
- [RMA / hardware replacement SOP](docs/rma-hardware-replacement-sop.md)
- [ESD and safety](docs/esd-and-safety.md)
- [Power and cooling reference](docs/power-and-cooling-reference.md)

## Notes

Device specs are vendor-neutral, representative planning values. For a real deployment, use the vendor's nameplate ratings or power calculator and your site's standards. Electrical work belongs to licensed electricians.

## License

MIT
