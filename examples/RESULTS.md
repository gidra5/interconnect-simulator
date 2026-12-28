# What survives a network failure?

The accompanying [CSV](study.csv) contains 40 summaries of 1,000 simulated snapshots each. Reproduce them with `node examples/study.js` from the project directory, or use the Reliability tab with seed 42, the default probe, and no manual faults. Each system runs at Demo and Reference scale.

## A 2% outage probability

Each eligible component has a 2% chance of being offline in a given trial. The table shows the average fraction of all configured compute pairs that could still communicate after rerouting.

| Scenario | JUPITER demo | MareNostrum demo | JUPITER reference | MareNostrum reference |
|---|---:|---:|---:|---:|
| Healthy baseline | 100% | 100% | 100% | 100% |
| Compute nodes | 96.05% | 96.05% | 96.02% | 96.00% |
| Switches | 96.14% | 96.07% | 96.00% | 96.07% |
| All logical links | 95.94% | 96.10% | 96.03% | 96.00% |
| Global links only | 100% | 100% | 100% | 100% |
| Whole domains | 96.76% | 96.58% | 96.27% | 96.84% |
| All vertices and links | 88.82% | 88.65% | 88.62% | 88.56% |

**A consistency check.** With only compute failures, both endpoints of a pair must survive. The theoretical probability is 0.98² = 96.04%. Both reference estimates fall within 0.02 percentage points of that value.

**Where failures matter.** A host depends on its own access bundle and leaf. For endpoints on distinct leaves, six components must work before paths through the redundant fabric can help. The survival probability of those six alone is 0.98⁶ ≈ 88.58%, close to the mixed results. Two hosts on the same leaf share that dependency. Neither reference model showed complete delivery in any mixed trial. A large share of working pairs can coexist with zero observations of a successful all-host collective.

**Why small differences deserve caution.** Mixed pair availability differed by roughly 0.06 percentage points. The estimated standard errors were 0.042 and 0.103 percentage points respectively. This run gives little reason to rank the two systems by mixed resilience.

## Stressing the global links

Here only links between groups or from island spines to the core are eligible. These deliberately extreme loss probabilities help expose structural differences.

| Outage probability | JUPITER reference pairs | MareNostrum reference pairs | JUPITER successful probe hops | MareNostrum successful probe hops |
|---|---:|---:|---:|---:|
| 50% | 100% | 100% | 5.00 | 6.00 |
| 90% | 100% | 100% | 5.21 | 6.01 |
| 99% | 96.78% | 20.51% | 8.91 | 7.24 |

At 90% loss, every pair in these reference trials remained reachable even though some transfers needed more hops. At 99% loss, JUPITER still had 68% complete delivery, while MareNostrum had none in this sample. Only 68 of the 1,000 MareNostrum probe attempts succeeded, so its mean of 7.24 hops describes those 68 successes.

This result depends heavily on the assumed wiring and redundancy budget. The JUPITER graph starts with 5,616 inter-group links and the ACC model has 1,120 core uplinks. The reference graphs differ in size as well. In the equal-host demos at 90% global loss, the order reverses, with 43.22% of pairs reachable for JUPITER and 61.65% for MareNostrum. These experiments characterize the configured models. They cannot establish the real machines' relative uptime.

## A controlled optimization exercise

1. Select JUPITER Demo and open Custom. Set links per group pair to 1. Keep all other dimensions fixed.
2. Run Global links with 50% probability, seed 42 and 1,000 trials. Repeat with 2 and 3 links per pair.
3. Compare pair availability, mean probe hops and all-reached probability against total logical links. Repeat with other seeds to assess sampling error.
4. Repeat the three configurations with Compute nodes as the only failure mode. The additional global links cannot recover a failed endpoint.

