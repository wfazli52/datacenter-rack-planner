# Cable Management Standards

Good cabling is faster to troubleshoot, keeps airflow open and survives audits. These rules follow the intent of **ANSI/TIA-606** (administration and labeling), **TIA-568** (structured cabling) and **TIA-942** (data center infrastructure).

## Labeling (TIA-606 style)

Every port, panel and cable gets an identifier built from a fixed hierarchy:

```
SITE - ROOM - RACK - U## - P##
DAL1 - H2   - A03  - U42 - P07
```

| Field | Meaning | Example |
| --- | --- | --- |
| SITE | Building or campus code | `DAL1` |
| ROOM | Data hall or telecom room | `H2` |
| RACK | Row letter + rack position (cabinet ID) | `A03` |
| U## | Bottom rack unit of the panel or device | `U42` |
| P## | Port number on that device | `P07` |

Rules:

- **Label both ends** of every cable, within 30 cm (12 in) of the connector, readable without unplugging anything.
- Each label shows the **near end, then the far end**: `DAL1-H2-A03-U42-P07 > DAL1-H2-A01-U40-P07`. The planner prints this as "A-End Tag Text" and "B-End Tag Text" in the cable schedule CSV.
- Give each cable a **unique cable ID** (`DAL1-H2-C0042`) that never changes or gets reused, even after other cables are removed.
- Use machine-printed, wrap-around or flag labels. No handwriting.
- Label panels and devices on the front with the rack-unit ID, and label each PDU with its feed (A or B) and panel/circuit (`RPP-2A CKT 5`).

## Color code (example convention; your site's standard comes first)

| Color | Use |
| --- | --- |
| Blue | General data / server access |
| Yellow | Out-of-band management (iDRAC/iLO/console) |
| Green | Cross-connects / crossover |
| Red | Critical links, security or firewall |
| Orange / Aqua | Multimode fiber (OM1-2 orange, OM3-4 aqua) |
| Yellow jacket fiber | Single-mode fiber (OS2) |
| Power cords | A feed and B feed in different colors (e.g. red = A, blue = B) |

## Routing

- Run cables from the device to the **horizontal manager** to the **vertical manager**, then up to the overhead tray or down to the underfloor tray. Don't run them diagonally across other equipment.
- Keep **power and data on opposite sides** of the rack where you can. If they must cross, cross at 90 degrees.
- **Don't block** PSU, fan or drive removal, or rack-door closing. Hot-swap parts must come out without unplugging other cables.
- Keep slack in the managers or slack loops. Never coil it at the back of a device where it blocks the exhaust.
- Use **velcro**, never zip ties, on data cables. Zip ties crush the pairs and change their impedance.

## Bend radius and handling

- **Cat6A UTP**: at least 4x the cable diameter when installed. Don't pull harder than about 110 N (25 lbf).
- **Fiber patch cords**: at least 10x the cable diameter installed, 20x while under pull load. Bend-insensitive fiber helps, but doesn't excuse tight bends.
- **DAC**: rigid; respect the vendor's minimum bend radius and keep lengths short (usually 5 m or less).
- **Clean and inspect every fiber connector** before you mate it. Use a scope, and click-clean if it's dirty. Fit dust caps on every unused port and connector.

## Lengths

- Order patch cords to the **nearest stocked length**, not "long enough". The planner rounds estimates up to stock sizes (0.5, 1, 1.5, 2, 3, 5, 7, 10, 15, 20, 30 m).
- Inside a rack: the distance between U positions plus about 0.5 m of slack.
- Between racks: rise to the tray in each rack, the horizontal run (about 0.6 m per rack pitch), aisle crossings, and slack.

## Documentation

- The **cable schedule** (CSV from the planner) is the source of truth. Update it **in the same change** as the physical work.
- Audit regularly: pick a rack, trace 10 random cables, and compare them with the schedule and the switch port descriptions.
- Remove abandoned cables. Dead cable blocks airflow and causes confusion.
