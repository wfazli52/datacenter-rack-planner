# Power and Cooling Reference

The planner's calculations live in [`src/lib/calc.ts`](../src/lib/calc.ts) and are covered by Vitest tests. These are the formulas behind them.

## Current

Single-phase: **I = P / (V x PF)**

| Load | at 120 V | at 208 V |
| --- | --- | --- |
| 1,000 W | 8.33 A | 4.81 A |
| 3,900 W | 32.5 A | 18.75 A |

At 208 V the same load draws about 42% less current than at 120 V. That is why data centers distribute 208 V (or 230/415 V).

## 80% continuous-load rule

Under NEC 210.19/210.20, a circuit carrying a continuous load (3 hours or more, which covers all IT load) may only be loaded to **80% of the breaker rating**.

| Circuit | Breaker | Usable continuous | Usable watts |
| --- | --- | --- | --- |
| 120 V 20 A | 20 A | 16 A | 1,920 W |
| 208 V 20 A | 20 A | 16 A | 3,328 W |
| 208 V 30 A | 30 A | 24 A | 4,992 W |

## A+B redundancy

Each dual-corded device splits its load across both feeds, roughly 50/50 in normal operation. If one feed fails, the other picks up **100%**.

So **the whole rack's dual-corded load must fit within 80% of ONE feed**:

```
Example: 6 x 650 W servers = 3,900 W on 208 V / 30 A feeds
  Normal:   1,950 W per feed = 9.4 A each   (39% of 24 A usable)
  Failover: 3,900 W on one   = 18.75 A      (78% of 24 A usable)  OK
```

The colo example's GPU rack (4 x 3.2 kW GPU servers plus a 550 W switch = 13.35 kW) draws 32.1 A per feed even with **both** feeds up. That is over the 24 A limit and even over the 30 A breaker, so the planner flags it as critical. A rack like that needs 3-phase or higher-amperage feeds.

Single-corded devices go dark if their feed fails. Give them an **ATS** (automatic transfer switch), or accept the risk and document it.

## Heat

All IT power ends up as heat.

- **BTU/hr = W x 3.412**
- **Tons of cooling = BTU/hr / 12,000**
- 1 kW is about 3,412 BTU/hr, or about 0.284 tons

## Weight

Total weight = equipment + PDUs + empty rack. The planner checks the **equipment weight against the rack's rated static load** (1,000 kg by default) and warns above 80%. Also check the **floor loading** (kg/m² or lb/ft²) with facilities for heavy racks, especially on raised floors.

## Rack units

1U = 1.75 in = 44.45 mm (EIA-310). A standard rack is 42U, about 1.87 m of mounting space.
