# LinkedIn and Resume Copy

## LinkedIn: Projects section

**Project name:** DC Rack Planner: Data Center Rack, Power and Cabling Planner

**Skills:** Data Center Operations · Rack and Stack · Power Distribution · Structured Cabling · ANSI/TIA-606 · TypeScript · React

**Description (paste as-is):**

> I built a browser-based planning tool for the work a data center technician does before a rack-and-stack: laying out 42U rack elevations, sizing power, and documenting cabling.
>
> • Drag-and-drop 42U rack elevations, with servers, switches, patch panels, blanking panels and zero-U PDUs, laid out in rows with hot and cold aisles worked out from rack orientation
> • A+B redundant power budgeting at 120 V and 208 V. It checks each feed against the NEC 80% continuous-load limit in both normal and failover operation, and flags single-corded gear
> • Heat load (BTU/hr, tons of cooling), rack weight against rated capacity, and a check for heavy gear mounted high
> • Port mapping from patch panels to switches, with auto-generated ANSI/TIA-606 style labels (SITE-ROOM-RACK-U-PORT) and cable-length estimates rounded to stock sizes
> • CSV exports for the cable schedule and asset inventory, JSON save/load, and two example data halls
> • Comes with an operations guide: rack-and-stack checklist, cable management standards, RMA/hardware replacement SOP, and ESD and safety
>
> Built with React, TypeScript and Tailwind. The power, heat, labeling and validation logic is a pure TypeScript module covered by 49 unit tests. Fully client-side and hosted free on Vercel.

**Link:** https://datacenter-rack-planner.vercel.app (code: https://github.com/wfazli52/datacenter-rack-planner)

## Resume bullets

- Built a data center rack planning web app (React/TypeScript) that models 42U rack elevations, A+B redundant power feeds and hot/cold aisle layouts. It flags circuits over the NEC 80% continuous-load limit in failover, so overloaded racks are caught before deployment.
- Automated ANSI/TIA-606 style cable labeling (site-room-rack-U-port) and produced CSV cable schedules and asset inventories for rack-and-stack work, instead of hand-maintained spreadsheets.
- Wrote data center operations documentation: a rack-and-stack checklist, cable management standards, an RMA/hardware replacement SOP and ESD/safety procedures. Backed the power, heat (BTU/hr) and weight calculations with 49 automated unit tests.
