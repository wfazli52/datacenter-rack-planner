# Rack-and-Stack Checklist

Use this for every new device install. Do not skip steps because a job is "only one server". Most outages caused by installs come from skipped checks.

## 1. Before you go on the floor

- [ ] An **approved change ticket or work order** exists, and you are inside the change window.
- [ ] The **rack elevation** shows the exact rack, U position and front/rear orientation. Check it against the planner: space is free, and the power and weight checks pass.
- [ ] The **power budget** is confirmed. With the new device added, each feed stays at or under **80% of breaker** even if the other feed fails.
- [ ] The **port assignments** (switch, patch panel, OOB/iDRAC/iLO) are reserved, and cable labels are printed from the cable schedule.
- [ ] Rails, screws, cage nuts, power cords (C13/C14 or C19/C20, right length) and patch cords are staged.
- [ ] Tools: cage-nut tool, #2 Phillips, label printer, flashlight, ESD wrist strap, velcro, cable tester or light meter.

## 2. Receiving and unboxing

- [ ] Check the packing slip against the PO: model, serial numbers and quantity. Photograph any shipping damage **before** opening.
- [ ] Unbox in the staging or build room, not on the data hall floor. Cardboard dust clogs filters and is a fire load.
- [ ] Let equipment **acclimate** (usually up to 24 h if it arrived cold or humid) so condensation can't form.
- [ ] Record the serial and asset tag in inventory (the planner's Inventory tab, then export the assets CSV to the CMDB).

## 3. Mounting

- [ ] Wear an ESD strap and follow [ESD and safety](esd-and-safety.md).
- [ ] **Load the rack bottom-up**: heavy gear (storage shelves, UPS, GPU nodes) goes low. Extend the anti-tip foot or stabilizer before you slide out any rail.
- [ ] Count U from the bottom and match the elevation exactly. Mark the top and bottom U with a pencil or tape before you fit rails.
- [ ] Use **two people** for anything over about 23 kg / 50 lb, or use a server lift.
- [ ] Install the rails level and fully seated front and rear, and engage the rail latches.
- [ ] Put the device in with **front = cold aisle**. Check the airflow direction on the PSUs and fans (port-side intake or exhaust on switches).
- [ ] Secure it with the front screws or latches, and fit the cable management arm if one is used.

## 4. Power

- [ ] Plug **PSU1 into PDU A and PSU2 into PDU B**. Never put both cords on the same PDU.
- [ ] Use outlets on the correct PDU bank or phase so the load stays balanced.
- [ ] Use cord retention clips or locking cords.
- [ ] Power on and confirm both PSUs show healthy (LEDs and BMC). Read the PDU's per-outlet or per-bank amps and compare with the planner.

## 5. Cabling

- [ ] Follow the [cable management standards](cable-management-standards.md): labels on **both ends**, within 30 cm (12 in) of the connector.
- [ ] Patch exactly as the cable schedule says (A-end label to B-end label). Use the right media: Cat6A, OM4 LC-LC, DAC or AOC.
- [ ] Clean and inspect fiber end-faces before every mate.
- [ ] Route cables through the horizontal managers to the vertical managers. Don't block PSU or fan removal, and keep power and data on opposite sides where you can.
- [ ] Check link lights and speed or duplex. Confirm the switch port description matches the label.

## 6. Close-out

- [ ] Install **blanking panels** in every open U (use the planner's "Fill open U" button to count them) and close the side gaps.
- [ ] Remove all packaging and spare screws from the rack and floor. Close the rack doors.
- [ ] Update the documentation: elevation, asset inventory, cable schedule and IPAM or DCIM.
- [ ] Hand over to the requester or NOC with photos (front and rear) and the out-of-band IP. Close the ticket.
