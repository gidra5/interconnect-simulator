# Which changes helped?

[The matched study](upgrades.csv) covers 16 combinations of machine, scale and failure assumptions. Each combination uses 1,000 draws shared across five configurations. That is 16,000 distinct outage scenarios and 80,000 design evaluations. Running `node examples/upgrades.js` regenerates the file. These are controlled simulations, with no hardware measurements.

## Protect the host connection first for mixed outages

Every vertex and logical link fails independently with probability 2% in each trial. The healthy probe uses a 64 KiB message and the default fixed delay assumptions.

| Reference system | Original reachable pairs | With two attachments | Paired change ± one SE | Added links | Healthy delay before → after |
|---|---:|---:|---:|---:|---:|
| JUPITER Booster | 88.60% | 95.75% | +7.16 ± 0.04 pp | 5,884 | 5.58 → 6.89 µs |
| MareNostrum 5 ACC | 88.65% | 95.74% | +7.09 ± 0.09 pp | 1,120 | 6.89 → 8.20 µs |

One more leaf attachment per host gave the largest observed improvement under this failure assumption. It preserved total nominal access bandwidth at 800 Gb/s by splitting each host's bundle across two leaves. The single-path transfer time increased because each access link now carries at most 400 Gb/s. This assumes two independently failing bundles and sufficient switch ports.

A rough check on the result comes from two unrelated hosts whose leaves are distinct. Ignoring the well-connected fabric behind the leaves, an endpoint needs a working host and at least one working attachment and leaf. Under 2% failure, its survival probability is 0.98 × [1 − (1 − 0.98²)²]. Squaring this for both endpoints gives approximately 95.74%.

## Increase capacity when the bottleneck is throughput

With no outages or background load, doubling JUPITER trunk capacity raised the selected probe ceiling from 400 to 800 Gb/s and reduced the delay from 5.58 to 4.93 µs. Moving ACC from 2:1 to 1:1 raised its ceiling from 400 to 800 Gb/s and reduced the delay from 6.89 to 5.58 µs. These upgrades change the provisioned bandwidth. They have no effect on binary reachability under matched outages because the component sets remain identical.

## Add global paths for severe backbone damage

This stress test removes 99% of global logical links independently. The probability is deliberately extreme to distinguish the two designs. The access links and switches stay healthy.

| Reference system | Global change | Reachable pairs before → after | Paired change ± one SE | Healthy rate before → after |
|---|---|---:|---:|---:|
| JUPITER | 16 → 24 global links per group pair and 16 → 24 spines | 96.91% → 99.61% | +2.70 ± 0.15 pp | 400 → 400 Gb/s |
| ACC | 5 → 8 core groups | 20.76% → 25.68% | +4.91 ± 0.29 pp | 400 → 250 Gb/s |

JUPITER provisions more total global capacity. ACC keeps its total island bandwidth fixed and divides it among more connections, reducing the rate per uplink. These are two different engineering choices. In the 90% global-loss study both reference systems kept all pairs connected in all trials, so the extra paths did not improve the measured pair fraction there.

## Whole-group failures need a different response

When whole domains were independently removed with 5% probability, none of the tested wiring changes improved mean pair availability in the two reference models. Both access links still terminate within one domain. A future study could place duplicate work in separate groups and measure the probability that at least one copy finishes. That would require defining task replication and recovery, which are outside the current network model.

## Reading the evidence

Each row compares the same endpoint count, topology family, seed 42, most-reliable healthy probe and failure mode. Component names identify a shared random event across variants. Extra switches or links get separate draws. Pair availability is measured after rerouting. Delay and capacity refer to the healthy probe. Root and target are N0001 and N2821 on JUPITER, N0001 and N0481 on ACC, and N0001 and N0037 in the demos.

For each trial, subtract baseline pair fraction from variant pair fraction. The mean of these differences is the reported change. Its sample standard deviation divided by √1,000 is the paired standard error (SE). The CSV stores fractions. Multiply by 100 to convert differences into percentage points (pp). The generator uses a joint component list for matched sampling, so individual draws differ from the separate single-system Reliability study even for the same seed.

The alternatives are logical designs. Real designs also require physical port, link, rack, power and cost budgets. Additional links and switches are reported as resource counts. They do not define a monetary cost or a tested deployment plan.


## Simulation speed check

The timing check used Node.js 25.9.0 on a Ryzen 7 3800XT, one warm-up and seven timed runs per engine and system. Each run used 100 trials in each of seven modes, p = 2%, seed 42 and the first and last compute hosts. The time excludes graph construction, rendering and playback. The benchmark verified that all raw trial results matched the previous engine.

| Reference graph | Previous median | Updated median | Engine speedup |
|---|---:|---:|---:|
| JUPITER | 622.3 ms | 126.9 ms | 4.90× |
| MareNostrum ACC | 76.8 ms | 23.2 ms | 3.31× |

The engine uses compact adjacency arrays and reuses traversal buffers across trials. Deterministic snapshots can reuse the first observation. These timings depend on hardware and runtime. Run `node tests/benchmark.js` for local measurements. Provide a previous engine.js file as an additional argument to check equality and benchmark both versions. The original 40,000-trial study regenerated with an identical CSV.

