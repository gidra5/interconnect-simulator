# What does the network cost to build?

Open **Cost & upgrades** or click **Network cost**. The headline includes switches, optics, ports, cables, any installation charge and selected network replicas. The base hardware bill and CSV also list the total with compute hosts. **Edit costs** sets the prices. **Bill CSV** exports the current parts list. Changes to the prices and qualification limits recalculate the ranking without drawing new failures.

## Compute node units

One compute node costs 1 unit. For both systems, the app divides each network component price by the same reference price. It uses the arithmetic mean of the two node estimates, ($160,600 + $138,250) ÷ 2 = $149,425. A $34,555 switch costs 0.231253 units in either model. Comparing the whole clusters holds the price per host constant. This assumption isolates design differences and does not estimate an actual procurement contract.

| Reference system | Network units | Compute units | Total units |
|---|---:|---:|---:|
| JUPITER Booster | 679.37 | 5,884 | 6,563.37 |
| MareNostrum 5 ACC | 129.57 | 1,120 | 1,249.57 |

Set prices and budgets in units. Editing an item changes its relative weight. The compute price stays fixed at 1 unit. The app sums the original prices before converting totals, so small components retain their contribution. The underlying ledger rounds edited prices to the nearest source cent. The bill CSV uses units. Study CSV includes both units and original prices. When loading a project with the older default hardware prices, the app updates the node reference and retains the source prices of network parts and the original dollar budget. Lab 3 weights remain a separate illustrative model.

## Hardware estimates

The default estimate uses public USD prices for comparable equipment. The facilities' actual contracts, rack layouts and volume discounts are unknown. Power, cooling, racks, tax, support and installation labor are excluded by default. A blank installation budget means zero dollars per link. Price edits apply to the selected system for this session. Save the project JSON to keep them.

| Reference model | Price per host | Fibre length | Fibre cost | Network cost | Cluster cost |
|---|---:|---:|---:|---:|---:|
| JUPITER | $160,600 | 333,384 m | $2,550,896 | $101,514,811 | $1,046,485,211 |
| MareNostrum ACC | $138,250 | 62,720 m | $472,640 | $19,361,195 | $174,201,195 |

- [JUPITER](https://apps.fz-juelich.de/jsc/hps/jupiter/configuration.html) has four GH200 chips per standard node. The model uses four times the [single GH200 server starting price](https://gatewellusa.com/ai-compute/p/nvidia-gh200-grace-hopper-server) of $40,150. Scaling whole servers can overstate chassis costs.
- [MareNostrum ACC](https://res2.bsc.es/en/about-res/nodes/marenostrum-5-bsc) has four Hopper GPUs per node. The estimate halves the [eight-H100 system starting price](https://gatewellusa.com/ai-compute/p/nvidia-hgx-h100-8gpu) of $276,500. CPU, GPU memory and chassis configurations differ.
- Each switching tier uses the [$34,555 QM9700](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idproduct=4163) as its 64-port benchmark. Set a 64-port cap when requiring this physical switch. Larger custom switches retain the same price until you change it.
- Add one [$1,535 host optic](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idcategory=25&idproduct=4271) per 400 Gb/s access channel and one [$2,125 twin optic](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idproduct=4272) per two 400 Gb/s switch channels, rounding up separately on each switch. Extra port charges default to zero. This all-optical approximation converts actual network interfaces to equivalent 400 Gb/s channels.

In **Edit costs**, choose the assumed cable length for each link class. Each choice loads a complete MFP7E10 assembly price. You can then override the price. Defaults use [3 m at $70](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idproduct=4220) for access, [10 m at $83](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idproduct=4223) within groups and [30 m at $116](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idcategory=2&idproduct=4227) between groups or to cores. The longest option is [50 m at $156](https://www.colfaxdirect.com/store/pc/viewPrd.asp?idproduct=4230). USD per metre equals the price per run divided by its selected length. Total metres sum all runs, including parallel cables. The lengths are planning assumptions independent of the drawing scale.

Run `node examples/hardware.js` to regenerate the [hardware comparison](hardware.csv). The USD table above retains the original system-specific host prices used for Table 9 of the report. The CSV includes those prices and totals under originalHostUSD and originalClusterUSD, alongside the shared reference results. The network USD totals are unchanged.

## Lab 3 weights

For the original controlled cost comparison below, select **Edit costs → Lab 3 weights → Save and recalculate**. This price set uses illustrative values for all hardware and installation. The two named Lab 3 depth layouts load those weights automatically. For a depth study at current prices choose **Current cluster**.

| Item | Unit cost (USD) | JUPITER reference quantity | ACC reference quantity |
|---|---:|---:|---:|
| Compute host including accelerators | 100 | 5,884 | 1,120 |
| Leaf chassis | 18 | 405 | 70 |
| Spine chassis | 24 | 432 | 56 |
| Core chassis | 36 | 0 | 45 |
| 400 Gb/s port end | 0.50 | 60,688 | 11,200 |
| Logical connection installation | 0.25 | 17,980 | 2,800 |
| Access cable unit | 0.25 | 11,768 | 2,240 |
| Local cable unit | 0.50 | 12,960 | 2,240 |
| Global cable unit | 2.00 | 5,616 | 1,120 |
| **Network subtotal (USD)** | | **73,151** | **14,444** |
| **Cluster total (USD)** | | **661,551** | **126,444** |

Quantities come from the installed graph, including JUPITER's two assumed transit fabrics. A failed asset remains paid for. The network subtotal includes the port ends on compute hosts. The compute price excludes interfaces. If an equipment price includes ports, adjust the separate port price to avoid charging twice.

For a logical link of capacity B Gb/s, the model buys ceil(B / 400) cable units and twice that many port ends. It charges one installation per logical link. For example, one 800 Gb/s access adjacency consumes two cable units and four ends. Two 400 Gb/s access links to different switches keep those four ends but add one installation. Quantities round up separately for each adjacency. Port units describe capacity provisioning. They do not certify a compatible physical connector, chassis or cable layout.

Each line costs quantity × unit price. The cluster total adds the compute hosts to the network subtotal. Use zero for a network component to omit its cost. Costs are accumulated in cents.

## Optimize a topology

1. Choose **Reference** and the default workload. Open **Cost & upgrades**. Leave the expanded design set selected. Use Mixed, 2% outage probability, 1,000 trials and seed 42.
2. Set the cost basis to **Network only** to study interconnect changes or **Entire cluster** to include hosts. Set **Budget** to the most you can spend on that basis. Zero disables a limit. The price and limit settings persist across topology changes in this session and in new project JSON exports.
3. **Half capacity** and **Full capacity** both set a minimum of 95% mean reachable pairs, a 400 Gb/s healthy probe, at most 10 µs transfer time and at most 64 equivalent ports per switch. They differ in whether 50% or 100% of the current sum of global link rates must remain installed. They leave the budget and cost basis unchanged. The sum is a capacity proxy, not a measure of concurrent application throughput.
4. Select **Compare designs**. The engine holds the compute count and endpoints fixed and samples the same outages on matching components. **Update ranking** changes the limits without rerunning the experiment. Compare failure modes separately to see whether a design is robust to a different fault model.
5. The default objective selects the lowest qualifying cost. **Most reachable pairs per unit** selects the highest expected reachable pair count divided by cost, among qualified designs. The table shows pairs per node unit. Expected pair count equals mean pair fraction × N(N−1)/2. Use this score for equal-sized networks. It grows with the number of possible pairs. A free design with positive service outranks finite ratios and its ratio is shown as a dash.
6. Review the reasons for rejection, then open any design name for a detailed bill. Frontier marks designs undominated in cost and mean pair availability among the qualifying options. **Study CSV** includes costs, quantities, prices, targets and qualification results. **Build winner** opens the selected graph as Custom and clears manual faults and the comparison. Export before rebuilding.

The candidates include the original upgrades, narrower backbones, fewer spines, compact hierarchies, dual attachment and variants with more bandwidth per trunk or fewer shared core switches. Equivalent configurations are deduplicated in the additional search. This is a finite comparison. It does not prove a global minimum over all possible networks. The actual port maximum is checked on every switch. Site-specific physical design rules are outside the model.

## Matched study results

The following examples use Lab 3 weights. The original data file uses a compute weight of 100. Divide original costs by 100 to obtain the values displayed in the app.

[Download the complete study](cost-study.csv). Regenerate it with `node examples/cost-study.js`. Each reference system has one joint set of 1,000 mixed-outage trials per candidate. The five ranking cases reuse the same draws. The JUPITER probe connects N0001 to N2821. The ACC probe connects N0001 to N0481. Both use 64 KiB, the most reliable policy, no manual faults, and no background load. The response-time and rate limits apply to the healthy probe. Reliability uses mean pair availability across outage trials, with failed hosts in the denominator. It is an estimate, not a guaranteed service level.

| System and design | Network units | Total units | Mean pairs | Global capacity | Probe ceiling | Delay |
|---|---:|---:|---:|---:|---:|---:|
| JUPITER reference | 731.51 | 6615.51 | 88.60% | 100% | 400 Gb/s | 5.58 µs |
| JUPITER half capacity | 654.96 | 6538.96 | 95.75% | 50% | 400 Gb/s | 6.89 µs |
| JUPITER full capacity | 735.69 | 6619.69 | 95.75% | 100% | 400 Gb/s | 5.91 µs |
| ACC reference | 144.44 | 1264.44 | 88.53% | 100% | 400 Gb/s | 6.89 µs |
| ACC half capacity | 129.12 | 1249.12 | 95.73% | 50% | 400 Gb/s | 7.67 µs |
| ACC full capacity | 138.24 | 1258.24 | 95.73% | 100% | 400 Gb/s | 8.20 µs |

**When the site can give up half the total global bandwidth**, the chosen designs saved 10.46% of JUPITER network cost and 10.61% of ACC network cost. Including unchanged compute hardware reduces the savings to 1.16% and 1.21% respectively. Both split each host's access across two leaves. JUPITER uses eight global links per group pair. ACC uses two groups of nine core switches and 4:1 contention. The healthy single-probe rate remains 400 Gb/s, but many concurrent transfers can contend for the reduced capacity.

**When all global capacity must be preserved**, ACC can retain five core groups but consolidate from nine core switches to four per group. The model saves 25 core chassis and pays for 1,120 extra access installations, for a net saving of 6.20 units (4.29% of network cost). JUPITER can bundle sixteen 400 Gb/s trunks into four logical 1,600 Gb/s trunks per group pair. It saves 4,212 installations globally but adds 5,884 access installations. The net increase is 4.18 units (0.57%). A whole bundle is one failure event, so this change also alters fault granularity. Both reference designs missed the 95% pair target in this study.

**With no minimum probe rate**, the default ACC search picks a cheaper alternative at 120.80 network units. Its healthy rate is only 333.33 Gb/s. Setting the rate target explicitly rules it out.

Use **Cost study · half global capacity** or **Cost study · full global capacity** in the preset selector to open the corresponding designs directly. These are fixed examples from the table. Run a new comparison from Reference after editing prices or requirements. Changing the candidate set also changes the joint random stream, so the results can differ slightly from the earlier five-design study.

