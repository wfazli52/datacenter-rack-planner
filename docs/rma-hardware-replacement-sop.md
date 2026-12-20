# SOP: RMA and Hardware Replacement

**Scope:** replacing failed field-replaceable units (FRUs) such as disks, PSUs, fans, DIMMs, NICs and optics, or a whole chassis, and returning the failed part under RMA.

## 1. Triage and approval

1. Take the alert or ticket from the NOC or monitoring and confirm the **hostname, rack and U position** against the asset inventory.
2. Collect the evidence: BMC or iDRAC/iLO SEL log, SMART data, error codes and a screenshot of the failed component.
3. Open a **vendor case** with the serial number and logs. Record the case number and RMA number in the ticket.
4. Decide whether the part is **hot-swappable** (disk, PSU, fan, most optics) or needs downtime (DIMM, CPU, motherboard, most NICs).
5. For anything that needs downtime or touches a production service, get an **approved change**, and get the system owner to drain or migrate the workload (vMotion, cordon or drain, failover).

## 2. Prepare

- [ ] The replacement part is on site and matches the part number, firmware family and capacity.
- [ ] You have confirmed the **exact location**: rack, U, and slot or bay. Turn on the **locate/UID LED** from the BMC.
- [ ] For disks: confirm the RAID or storage pool can tolerate the removal (rebuilds aren't already running, and only one disk has failed).
- [ ] For PSUs: confirm the **other PSU is healthy** and that its feed can carry the full load. Use the planner's failover column.
- [ ] Wear an ESD strap. Have an ESD bag ready for the failed part.

## 3. Replace

**Hot-swap parts (disk, PSU, fan, optic):**

1. Check the UID LED and the bay or slot label again. **Two-person check**: say the slot out loud before you pull anything.
2. For a PSU, unplug its power cord first, then release the latch and pull.
3. Insert the new part firmly until it latches. For a PSU, reconnect it to the **same PDU feed** (A or B) it came from.
4. Wait for the LED to go green or for the rebuild to start. Confirm in the BMC or OS.

**Cold-swap parts (DIMM, NIC, CPU, board):**

1. Confirm the workload is drained, then shut down gracefully from the OS. Never use a hard power-off unless the system owner approves it.
2. Label and photograph every cable, then disconnect power (both PSUs), then data.
3. Slide the server out on its rails, or remove it to a bench for heavy work. Use two people over 23 kg / 50 lb.
4. Replace the part following the vendor's service guide and DIMM population rules.
5. Re-rack, reconnect cables **exactly as labeled**, then power. Boot and check POST, the BMC health status and the OS.

## 4. Verify

- [ ] All health indicators are green. No new SEL errors.
- [ ] RAID rebuild complete, or progressing and monitored.
- [ ] Links up at the expected speed. Both PSUs redundant.
- [ ] The system owner confirms the service is restored. Monitoring alert cleared.

## 5. RMA return

1. Put the failed part in the replacement's **ESD bag and box**.
2. **Data security:** failed drives follow site policy. Usually they are kept and destroyed on site (shredded or degaussed, with a certificate of destruction) and never shipped back. Use the vendor's "keep your drive" option where you have it.
3. Fill in the RMA paperwork, attach the prepaid label and log the tracking number in the ticket.
4. Update the **asset inventory**: the new serial number replaces the old one against the same asset tag or slot. Note the RMA number.

## 6. Close-out

- Update the ticket with the root cause, part numbers, old and new serials, the RMA and tracking numbers, and timestamps.
- If the same failure keeps coming back (for example a third PSU in the same rack), escalate it as a problem ticket. Check the feed quality and the PDU outlet.
