# Interconnect simulator

Compare JUPITER Booster (Dragonfly+) and MareNostrum 5 ACC (Fat-tree) as the network grows, trace routes and measure how failures affect connectivity.

**[Download the project](https://github.com/gidra5/interconnect-simulator/archive/refs/heads/main.zip)**, extract the ZIP and open [index.html](index.html) in Edge, Chrome or Firefox. The file contains the interface, graph engine and experiment worker. It works locally without a server, installation or internet access. Edge was used for the automated browser checks.

<!-- full-only -->
The included `index.html` contains the offline guide and example data. To rebuild it, use Node.js 22.13 or later and run `npm install --no-save --package-lock=false marked@17.0.5`, then `node build-portable.cjs`. To run the model tests, use `node --test "tests/*.test.js"`.

The default build shows **Topology**, **Structure** and **Reliability**. For optional workspaces and their browser tests, run `node build.js --full`. Run `node build.js` to restore the report view. The same flag works with `build-portable.cjs`.
<!-- end-full-only -->

[Українська інструкція для демонстрації](DEMO_UA.md) · [Worked experiment](examples/RESULTS.md) · [Numerical results](examples/study.csv) · [Topology metrics](#topology-metrics)

<!-- full-only -->
[Upgrade study](examples/UPGRADES.md) · [Upgrade data](examples/upgrades.csv) · [Cost model and results](examples/COSTS.md) · [Cost study CSV](examples/cost-study.csv)
<!-- end-full-only -->

<!-- full-only -->
## Fault tolerance and failure kinds

Open **Synthesis → Q₃ failure demo**. The cube has eight vertices. Vertex 7 (111) is down and the probe runs from 0 to 6. Switch policies above the diagram. The three pictures show the [coarse reduction](examples/coarse.svg), [fine rerouting](examples/fine.svg) and [active spare](examples/active.svg).

| Policy | Effective graph after one failed primary | Live vertices | Edges | S | D | Installed units |
|---|---|---:|---:|---:|---:|---:|
| Coarse | Retain only 0, 2, 4, 6 | 4 | 4 | 2 | 2 | 8.24 |
| Fine | Exclude only 7 | 7 | 9 | 3 | 3 | 8.24 |
| Active | Primary and one standby | 8 | 12 | 3 | 3 | 16.48 |
| Passive | Require two matching responses from three | 8 | 12 | 3 | 3 | 24.72 |
| Hybrid | Replace one silent voter input with a spare | 8 | 12 | 3 | 3 | 32.96 |

The example protects vertices and links at 1 unit per vertex and 0.02 per link. On the standard cluster tabs choose **Faults → Recovery policy**. This changes routing, the map, reachable pairs, structural metrics and the build-cost badge. **Compare recovery** lets you restrict duplicates to vertices or links and specify how many copies one manual event affects. Apply to map commits those controls. A rebuild defaults to fine unless restoring a saved policy. The map models detected outages. Other failure kinds are statistical experiments in the comparison window.

**Coarse reduction.** A pure cube fixes the lowest address bit to keep the half with fewer failed vertices, favoring zero in a tie. The process repeats with the next bit until the retained face is healthy or exhausted. This deterministic rule may discard healthy nodes. For JUPITER and MareNostrum the modeling assumption is to isolate the entire group, island or core group containing a failed vertex. Other direct models isolate the corresponding breadth-first level. A link fault by itself disables just the link. Gray denotes healthy vertices excluded by policy. Fine rerouting keeps all functioning vertices, including those that remain unreachable.

**Hardware redundancy.** Green marks a covered manual fault. All copies represent one logical service. They add cost without changing its logical degree or bandwidth. A manual fault affects the first k copies together. A whole group outage removes every local copy. The trial model uses independent random failures per copy with shared draws across the five policies. The active design only switches on a detected outage. Passive voting needs agreement, and hybrid uses a fourth copy to replace a missing response. Incorrect answers are assumed to agree with each other. A split vote with no majority is unavailable. Detection of silence, switching and voting are ideal. The model omits controller cost, switchover time, spare capacity planning and voter failures. Cluster vertex protection replicates chassis and hosts. Link protection replicates installation, cables and port ends. Cost & upgrades ranks the base designs separately.

### Simulate a failure kind

Select **Reliability → Failure kind → Compare recovery** or **Synthesis → Simulate failures** in the cube demo. Choose affected components, probability per trial, trial count (1–2,000) and seed. **Manual only** uses the current component selections. In the study, their probabilities apply the selected kind to the configured copies. The upper preview remains an outage view. Select **Run study**, then **Study CSV** before closing. The separate standard Reliability run retains the original fine-rerouting outage experiment and playback.

| Kind | Model |
|---|---|
| Outage | The component stops responding for the trial. The router learns this before choosing paths. |
| Intermittent | Retry once independently. Probability p on each attempt gives residual outage probability p². |
| Incorrect response | A working route can silently return an incorrect value. Any unmasked wrong response on the selected path spoils the result. |
| Latent defect | A defect is sampled first. It produces a wrong answer only when activated with the chosen conditional probability. |
| Outage or wrong answer | Each affected copy has an equal chance of either behavior. |
| Network partition | One event cuts every copy of each boundary link. The boundary separates the root's cluster group, the two faces defined by the lowest cube bit or the two halves of the ID range on other direct graphs. Single-group clusters use the ID split. |
| Message loss | Loss occurs on a selected path after routing. Affected components fail to deliver the message while connectivity stays intact. |
| Delay / overload | Selected components add the configured delay. Voting waits for two responses. The shortest path uses a 64 KiB message and default link settings, independent of the Performance tab. An arrival beyond the deadline is late. |

**One route** reports one outcome per trial. **All routes** reports the share of directed host pairs with each outcome. Correct, wrong, blocked, lost and late sum to 100% before rounding. The probe follows a shortest route and does not know about hidden errors. Pair availability counts physical reachability including the effect of rerouting and failed endpoints. Root reach and complete coverage describe broadcast and gather connectivity. Correctness and deadline results use the selected route scope. The CSV includes the mean pair fraction, its standard error, effective policy, trial parameters and installed cost in units.

The [reference study](examples/recovery.csv) uses **One route** and covers both clusters, all eight kinds and the three recovery policies. Reproduce it with `node examples/recovery.js`. Each combination uses 300 trials, seed 42, probability 2%, both vertices and links protected, and no manual faults. The loss test targets links. The latent activation rate is 20%. Delay adds 50 µs with a 20 µs deadline. In the JUPITER wrong-answer experiment the graph stayed connected throughout, while the probe returned a wrong result in 59 trials with fine rerouting and 4 with passive voting. Results are simulated estimates. Everything runs offline without cluster access.

## Topology synthesis

Open **Synthesis → Tree + cubes**. The direct graph is a separate workspace. Switching tabs preserves it and the current cluster. Use **Show controls** on narrow screens.

1. Select a binary tree, path, ring or hypercube as the base. Choose an overlay, enter 2–4,095 vertices and press **Build union**. The two graphs share the same vertex IDs. A repeated undirected edge counts once. Blue-gray lines belong to the base, green to the overlay and gold to both. Purple arrows show routed messages.
2. For the tree and cube example, vertices are numbered 0–14 in breadth-first order. The smaller label gives the level and binary address. Level ℓ starts at ID 2^ℓ − 1. Tree node i has children 2i+1 and 2i+2 when present. On level ℓ the overlay joins every pair of addresses differing by one bit. Levels 0 through 3 add 0, 1, 4 and 12 edges. The **Hypercube** option instead flips bits on the whole graph's vertex IDs. A partial cube retains only edges with both endpoints present. A ring closes a path for three or more vertices.
3. Trace **7 → 14**. Try **Break route link**, then **Clear all**. Compare **No overlay** against **Hypercube per level** under a 100% outage at vertex 0. The plain tree splits in two. The augmented graph still connects the surviving vertices. Set a probability below 100% for an unreliable component. Click it again to restore it. Use **Target by vertex ID** for off-screen vertices and links.
4. Every vertex both originates and forwards messages. **Broadcast** sends out from the root and **Gather** reverses the tree. **Route details** lists transmissions and missing vertices. For more than 63 vertices, use the view menu to inspect ranges or the selected route. Large collective drawings show at most 127 reached vertices. The full graph is used for calculations.
5. In **Structural comparison**, compare the healthy base and union to the union after manual faults. Cost in units = installed vertices + unique edges × edge price. The edge price applies only to this direct graph. The cluster has its own itemized bill.
6. Set a degree limit, budget and minimum pair availability. **Search overlays → Compare** tests each listed overlay except the base itself, including no overlay. Choose the S × D criterion, lowest installed cost or highest availability. Select a row to rebuild it. Zero disables a limit. The search is finite and does not guarantee a global optimum.

**How the study works.** A seeded draw for each vertex and each possible edge in the candidate set is reused across alternatives. Each trial removes failed components, then computes connected components using union–find. Because every vertex forwards, a surviving component of k vertices contributes k(k−1)/2 reachable pairs. The denominator always includes all configured pairs. **All up** requires every configured vertex to be present and connected. Manual faults are excluded. Results are estimates. A small difference may disappear with a different seed.

| Tree + cubes | Binary tree | Tree + hypercubes |
|---|---:|---:|
| Edges | 14 | 31 |
| Maximum degree | 3 | 5 |
| Diameter | 6 | 3 |
| Mean distance | 3.504762 | 1.971429 |
| Bridges / critical nodes | 14 / 7 | 0 / 0 |
| S × D | 18 | 15 |
| Installed units at 1 per vertex and 0.02 per edge | 15.28 | 15.62 |
| Estimated reachable pairs | 87.49% | 96.83% |

The [included study](examples/synthesis-study.csv) used 300 trials, seed 42 and independent failure probabilities of 2% per vertex and 2% per edge. The [structural CSV](examples/synthesis-metrics.csv) gives exact values. **Export** in Synthesis saves a dedicated JSON project. Reopening restores the graph, manual faults, route settings, unit costs and search controls. The previous comparison remains in the file. **SVG** saves the displayed diagram. CSV exports use a blank field for an undefined metric.

**Extend a cluster.** Select a cluster and scale in **Topology** first. In **Synthesis**, build a pattern and review the preview at the bottom. **Build custom cluster** uses one pattern vertex per compute group or island, resizing the pattern to that count. Each pattern edge adds one undirected 400 Gb/s global link from the lower index group's first spine to the higher index group's second spine (first if it has only one). Existing adjacencies are skipped. The core and auxiliary groups keep their original wiring. This is an experimental extension of the modeled machines. Check peak port use before building. The **Topology**, **Structure**, **Performance**, **Reliability** and **Cost & upgrades** tabs then use the extended graph with normal switch-only forwarding. Select a preset or uncheck **Keep synthesized links** and rebuild to return to the original wiring.
<!-- end-full-only -->

## A two-minute demonstration

1. Leave **JUPITER Booster → Demo** selected. The purple route runs from N0001 to N0037. Read the five links in order under the map. Choose **Replay** to see the direction of travel.
2. Click the arrow between the two spine switches in that strip. Choose **Apply fault** at 100%. The path changes and delivery still succeeds. Click the first leaf switch on the new path and apply a second 100% fault. The source loses its only attachment. **Clear all** restores the graph.
3. Select **Custom**, change **Links / group pair** to 1 and click **Build network**. Set the inter-group link on the route to 50% outage. Compare **Fewest hops** with **Most reliable**. The former takes a risky five-hop shortcut. The latter takes a longer working route through a third group.
4. Select **Demo** again. Choose **Broadcast** and then **Gather**. Open **Details** for the transmission order. Use **Add fault** to take G02 offline. With N0001 as root, 59 of 71 other hosts remain reachable. The missing 12 are listed in Details.
5. Switch to **MareNostrum 5 ACC**. The route now crosses the core tier. Compare the two systems at **Demo** scale for equal endpoint counts, then use **Reference** for the modeled machine sizes.
6. Open **Structure** for exact graph metrics. In **Reliability**, choose **Compare all standard scenarios**, 2%, 1,000 trials and seed 42. Run each system with manual faults cleared. The comparison table retains both runs. Use **View a sampled trial on the map** to inspect a specific outage.

## Interactive exploration

Use **Show controls** on narrow screens. The topology preset menu offers both measured-size reference models plus synthetic networks for experiments.

| Preset | Compute hosts | Best use |
|---|---:|---|
| Tutorial | 18 | Trace individual switches |
| Demo | 72 | Compare topologies of equal size |
| Sparse fabric | 72 | See detours and the effect of congestion |
| Dual attachment | 72 | Keep access after one leaf fails |
| Campus | 1,024 | Study a medium network |
| Large | 8,192 | Test scalability and map aggregation |
| Reference | 5,884 or 1,120 | Use the dimensions below |
| Cost study · half or full global capacity | 5,884 or 1,120 | Compare backbone capacity |

**Enter a group** by clicking its label or aggregate circle, or by zooming toward it with the mouse wheel. The selector offers the same views. Click **← All** or zoom out to leave. The lightning button next to a selected group opens its failure controls. Hover over a group for switch and outage counts. Click a link bundle to choose an individual logical link.

**Follow a packet** with the play button or **Replay**. With Follow on, 1-to-1 playback changes views automatically for local and global hops. Pause, scrub the slider, use the previous and next buttons or adjust speed from 0.5× to 4×. During collective playback the marker moves on every visible transmission in the current round. Zoom into a group before playing to study the local part of a tree. The route icon in the map toolbar isolates the current route. The moving marker illustrates hop order. The route summary shows estimated transfer time.

**Try congestion** with the Sparse fabric preset. Select Fewest hops, then **Load link to 95%**. Compare Widest path and Lowest transfer delay. A magenta line marks an override. Click one of the links to set a load and extra delay separately from its fault probability. **Clear all** clears failures. **Clear traffic** clears individual traffic overrides. A new topology resets both and keeps global workload inputs.

**Watch experiments** in Reliability. **Watch selected trials** shows selected real trials on the topology while the worker computes every sample. Fast removes artificial pacing and can finish before the first visible sample. **Watch every trial** shows every draw, at about 0.46 seconds per draw plus computation. The sparkline shows sampled pair fractions, individually scaled for each mode. The cumulative mean includes every trial in that mode. Use Pause to freeze the drawing, inspect a group or resume. **Inspect sample** stops the study and replaces the map with its sampled hard failures. **Stop** instead restores the original network. The counter includes all modes. Displayed elapsed time includes pacing and pauses. Completed experiments support exact replay by trial number.

**One unit equals one shared reference node.** Hardware estimates use the mean of the JUPITER and ACC node estimates, ($160,600 + $138,250) ÷ 2 = $149,425. Each compute node counts as 1 unit. Identical equipment costs the same in both systems. The reference networks cost 679.37 units for JUPITER and 129.57 for MareNostrum ACC. Network cost excludes compute hosts and includes installed switch and link replicas.

<!-- full-only -->
**Network cost** shows the installed network including any selected switch and link replicas. Click it for the base network breakdown. Expand **Bill of resources** to see the total including compute hosts. The default estimate uses public server and network prices. See [Costs](examples/COSTS.md) for component sources, fibre lengths and the separate Lab 3 comparison. Choose **Edit costs** to change prices and lengths. The network-only basis excludes compute hosts. Entire cluster includes them. Hardware failures leave installed cost unchanged.

**Optimize under a budget** in Cost & upgrades. Use the expanded design set and choose minimum cost, maximum reachable pairs per unit or the [S × D criterion](#topology-metrics). Set the budget, mean pair availability, minimum probe rate, maximum probe delay, switch port limit and percentage of installed global capacity to retain. Compare designs samples the candidates. Update ranking reuses those trials. Open a design for its bill and export Study CSV before building. [Read the cost assumptions and examples](examples/COSTS.md).

**Compare alternatives** in Cost & upgrades. Choose Original upgrades to reproduce the five-design experiment. Start with Mixed at 2%, 1,000 trials and seed 42. Each matched study uses the current host ordinals. Gather and broadcast use the stored 1-to-1 target for the probe. Capacity and latency columns describe a healthy probe. The study ignores manual faults and individual traffic overrides. It uses the selected policy, substituting unconstrained minimum delay for the bounded policy. Run with a different failure mode to distinguish access and inter-group weaknesses. Save the design CSV before changing configuration. **Build** loads a design as Custom and clears the study, manual faults and link overrides.
<!-- end-full-only -->

## Using the controls

- **Demo** creates 72 compute nodes on either topology. **Reference** sets the published dimensions and the assumptions below. **Custom** starts from the current settings. Changes apply when you click **Build network**. Changing system or rebuilding clears fault settings, resets endpoints and leaves experiment history intact.
- **Source** and **Destination** take one-based numbers. Enter 37 for N0037. Click **Trace route** after typing. Click a compute node to use it as an endpoint. The root sends in broadcast and receives in gather. Click a link or switch in the map, route strip or Details to inspect or fail it.
- **Criticality heatmap** colors nodes and links by their relative share of shortest paths between active compute pairs. Blue is low and warm colors are high. Equal-length paths share traffic. Groups use their busiest member and bundles sum link usage. Each scale runs from zero to the greater of the maximum and twice the median positive load in the view. This keeps uniformly used links near the middle. The calculation combines hosts with identical live attachments and samples 512 evenly spaced source classes if there are more. During live trials heat is paused. A critical node is a node whose removal splits a connected component. Dark rings mark critical nodes or groups containing them. Small diamonds mark bridges. **Structure** lists both with page controls.
- **Add fault** opens the network map. Click a component to inspect it, or zoom into a group. A bundle opens a list of its links. An outage requires confirmation with **Apply fault**.
- Drag to pan, scroll to zoom, or use the fit and expand controls. Purple indicates the selected path or tree. A ring marks an endpoint. Red marks hard failures and amber marks risk or partial loss. A group overview merges parallel map lines to keep the drawing readable. Click a group to examine its internal wiring. A core group view shows its incident spines. Use **All** to return. The route strip and all statistics always use individual graph vertices and logical links.
- **Add fault** searches names and types. Try N0001, G01.L01, I02, spine, global or uplink. Group labels open a shared fault domain. An outage of 100% removes a node or logical link. A probability between 0 and 100% gives it a chance to fail during each operation. Restore one component or clear the list. A group outage takes precedence over individual settings until restored.
- **Reliability → Test connectivity** defaults to the average across all host pairs. Choose **One route** to track a specific source and destination alongside network reachability. A trial starts with the configured network and draws new outages. No outage carries over from a previous draw. Use the same **Seed** and settings to replay the series. **Compare all standard scenarios** runs nine separate tests, so 300 trials per scenario means 2,700 trials.
- In **What can fail? → Highest load first**, choose **Busiest switches** or **Busiest local + global links**. **Compare random vs. busiest** runs four scenarios separately from the nine standard tests. Each trial draws a failure count from the random control and removes that many components in descending order of healthy shortest-path traffic. Traffic splits across equal shortest paths. The seed breaks load ties. Counts match before any overlap with manual faults. **Expected outage share** controls the mean fraction removed. Host cables are excluded. **Internal network** samples both switches and inter-switch links independently.
- In **What can fail? → Correlated failures**, select **Rack outages**, **Regional outages** or **Whole groups**. The probability applies independently to each modeled rack, region or group per trial. A rack includes an occupied leaf and its primary hosts, including those with two access links. A region includes two consecutive compute groups or islands, with the final one alone for an odd count. Regions exclude auxiliary groups and shared cores. **Whole groups** also samples auxiliary and core groups. Use **Stress tests** to plot rack and regional outages across probabilities.
- **Manual only → Add fault** lets you pick a component on the map. One trial suffices for exact connectivity with fixed outages. Use repeated trials for sampled path statistics. For a partial probability, run many trials. To combine manual and random faults, choose a component type or **Custom failure profile** and check **Include manual faults in the test**. The baseline in a comparison includes any enabled manual faults.
- **Compare recovery** tests Coarse, Fine and Active against the same primary outages. Coarse excludes an entire group when a vertex fails. Fine excludes individual failed components. Active switches to one spare for each protected component and reroutes if both copies fail.
- **Recovery sweep** displays 12 scenarios for either reference system. The curves use the same primary outages at each probability for all policies. The sweep varies the chance per copy or per domain. A shared outage takes down all local copies. Busiest-first tests target primary components, with independently sampled standby outages. The chart counts configured host pairs exactly in each trial. Set up a sweep to use the current network, protection scope and optional manual outages. Network units exclude compute hosts. The single-point study lists total cluster units.
- **Run connectivity test** uses a background worker. Cancel stops the current experiment. Previous results remain available in the saved run selector until you close or reload the page. **View a sampled trial** replaces the map with the selected network and its realized hard failures. This also lets you try broadcast or gather on exactly the same snapshot.
- **Export** saves a PNG of the current map, a project JSON or all raw trial rows as CSV. **CSV** in Reliability saves just the selected run. JSON contains the graph, fault settings, route schedule, workload, estimates, metrics, latest available design study and stored experiments. Opening that JSON in Export rebuilds the network, routing settings, prices and budget criteria. Archived comparisons stay in the JSON file. Archived experiments remain in the file and are not imported into the session history. Save before closing the browser.

## Network model

Both generators create simple undirected graphs. Compute nodes are endpoints. Leaves, spines and core switches forward messages. A logical link represents the bundle between two adjacent vertices. Removing it removes the whole adjacency. Link capacity is specified in Gb/s. Transfer estimates use the link capacities, selected traffic and latency assumptions. Real queueing, contention scheduling, packetization, MPI runtime behavior and vendor firmware are outside this model.

| Healthy reference model | JUPITER Booster | MareNostrum 5 ACC |
|---|---:|---:|
| Compute endpoints | 5,884 | 1,120 |
| Compute groups | 25 | 7 |
| Auxiliary groups | 2 | 0 |
| Leaves / spines per group | 15 / 16 | 10 / 8 |
| Core switches | 0 | 5 × 9 |
| Total switches | 837 | 171 |
| Logical links | 17,980 | 2,800 |
| Mean compute distance | 4.9552 | 5.6890 |
| Compute diameter | 5 | 6 |
| Bridges / critical nodes | 5,884 / 375 | 1,120 / 70 |
| Switch-only bridges / critical nodes | 0 / 0 | 0 / 0 |

### JUPITER Booster

The [Jülich system configuration](https://apps.fz-juelich.de/jsc/hps/jupiter/configuration.html) describes 5,884 standard Booster nodes, 25 Booster groups, one Cluster group and one administrative group. Each full Booster group has five racks, 240 positions, 15 leaf switches and 16 spines. The [JSC deployment presentation, network diagram](https://juser.fz-juelich.de/record/1049868/files/aherten-jupiter-riken.pdf?version=1#page=12) specifies 16 links to each other group at 400 Gb/s each. [JSC's technical overview](https://www.fz-juelich.de/en/jsc/jupiter/tech) describes the full intra-group fat-tree.

The model distributes 116 vacant positions across the 375 Booster leaves, giving each 15 or 16 hosts. This placement is an assumption. Cluster and Admin (CL and AD) have assumed matching leaf and spine fabrics for transit, with their own endpoints outside the study. Login and storage systems are excluded. Every leaf connects to every spine in its group. A global link connects matching spine indices, using a rotating starting index for each group pair. This deterministic wiring gives each pair 16 distinct spine connections at reference scale. Exact port assignments are unknown.

A healthy pair sharing a leaf is two hops apart. Distinct leaves in the same group take four hops. An inter-group transfer takes five, from host to leaf, spine, remote spine, leaf and host. Routes through intermediate groups are allowed when shorter routes fail.

### MareNostrum 5 ACC

The [BSC high-speed network diagram, slide 10](https://www.hpcuserforum.com/wp-content/uploads/2024/10/Sergi-Girona-BSC_MareNostrum-5_HPC-UF-BSC-Oct-2024.pdf#page=10) shows seven ACC islands of 160 nodes each, with ten leaves, eight upper switches per island, five core groups of nine switches and 2:1 contention. The [system paper, sections 2.2 and 2.4](https://www.researchgate.net/publication/389821845_Introducing_MareNostrum5_A_European_pre-exascale_energy-efficient_system_designed_to_serve_a_broad_spectrum_of_scientific_workloads) describes the GPU interfaces and three-tier network.

Each island has a complete leaf-to-spine bipartite graph. We model only ACC and its core connections. The GPP, I/O and management endpoints are outside the model. Each spine uses four distinct switches in each core group, rotating by spine index and core group. The same assignment is repeated across islands. This assumed wiring gives 160 uplinks per island of 400 Gb/s each. Their 64 Tb/s aggregate capacity is half the 128 Tb/s endpoint capacity. A normal cross-island path takes six hops and passes through one core switch.

### Configurable sizes and capacities

| Field | Allowed values | Meaning |
|---|---|---|
| Booster groups or ACC islands | 1–48 | Compute domains |
| Leaves, spines | 1–24 each | Switch counts per domain |
| Hosts per leaf | 1–32 | Available endpoint slots per leaf |
| Vacant slots | 0 to total slots minus 2 | Distributed across leaves, alternating groups |
| Links per group pair | 1 to spine count | Distinct JUPITER inter-group links |
| Cluster and Admin | On or off | Include the two JUPITER transit groups |
| Core groups | 1–12 | MareNostrum core domains |
| Switches per core group | 1–12 | At most four distinct connections per spine per core group |
| Dual attachment | On or off | Two 400 Gb/s links to distinct leaves, requiring two or more leaves |
| Global trunk | 400, 800, 1,600 Gb/s | JUPITER global logical link capacity |
| Island contention | 1:1, 2:1, 4:1 | MareNostrum injection capacity divided by uplink capacity |

The host count is groups × leaves × slots per leaf minus vacancies, constrained to 2–20,000. The two extra transit groups add no compute hosts. Demo and Custom are synthetic. Extreme custom sizes can exceed physical switch port budgets or leave unused switches.

The reference model groups four 200 Gb/s interfaces into a single 800 Gb/s access adjacency per host. A local adjacency represents a share of 800 × slots per leaf / spine count Gb/s. With 16 slots, that gives 800 Gb/s on JUPITER (two 400 Gb/s links) and 1,600 Gb/s on MareNostrum (four 400 Gb/s links). Reference MareNostrum divides half the island's nominal injection bandwidth across its core uplinks. Cabling and correlated failures below this bundle level are outside the model. By default the four access lanes share a leaf. With dual attachment, a second 400 Gb/s bundle terminates at the next leaf in cyclic order and the original attachment drops to 400 Gb/s. One path cannot use both simultaneously. No host forwards messages for other hosts.

## Algorithms and interpretation

**Fewest hops** uses breadth-first search (BFS) on the surviving graph. **Most reliable** uses Dijkstra with additive loss cost −ln(1 − p) for each edge and each visited vertex, including both endpoints. This maximizes the product of independent survival probabilities for one path. Lower hop count breaks equal-cost ties. Hard failures are excluded before either search. All weights are nonnegative. A node with no remaining path is reported as unreachable.

**Broadcast** prunes a rooted predecessor tree to paths ending at reachable hosts. A switch forwards along the tree once per outgoing branch. **Gather** reverses those edges, with deeper levels transmitting first and intermediate switches combining results. Rounds represent dependency levels, with parallel forwarding assumed. The most reliable policy optimizes individual root paths. It gives no guarantee of a globally optimal multicast tree. Tree success multiplies each distinct used component's survival once. On partial delivery it applies only to the displayed subtree. A partial operation cannot deliver to every configured destination.

### Topology metrics

Open **Structure → Topology metrics**. Choose **Reference** and clear faults to reproduce the [reference results](examples/topology-metrics.csv). **Metrics CSV** saves the current graph at full precision. The project JSON includes the same values. The definitions follow the supplied slides on degree, diameter, cost and network parameters.

| Metric | Calculation | JUPITER | MareNostrum 5 ACC |
|---|---|---:|---:|
| N | All active vertices, including switches | 6,721 | 1,291 |
| R | Undirected logical links counted once | 17,980 | 2,800 |
| S | Maximum incident edge count | 41 | 30 |
| D | Maximum shortest distance in hops | 5 | 6 |
| D̄ | Mean distance over distinct vertex pairs | 4.586608 | 5.228707 |
| Q | 2D̄ / S | 0.223737 | 0.348580 |
| C | N × S, cost slide | 275,561 | 38,730 |
| CD | D × N × S, network parameters slide | 1,377,805 | 232,380 |
| SD | S × D | 205 | 180 |

The two slides both use C, so the program names the diameter-weighted version CD. Neither index is a monetary price. **Network cost** counts installed network hardware in node units even during outages. Switches aggregate many connections and can exceed the suggested degree of 4–6 for direct networks. S counts logical edges, while peak port usage counts 400 Gb/s units.

Distance uses unweighted shortest paths on the undirected graph. The mean is the sum over ordered pairs i ≠ j divided by N(N − 1). Counting each unordered pair once and dividing by N(N − 1)/2 gives the same mean. With a single attachment, a host cannot be an intermediate vertex, so the all-vertex routing distances can be reused. For dual attachment, the topology calculation allows any intermediate vertex. It groups vertices with identical neighbor sets, counts their mutual distance as 2, and weights each distance between groups by both group sizes. For a three-dimensional cube the result is N = 8, R = 12, S = D = 3, D̄ = 12/7 and Q = 8/7.

Hard failures remove vertices or links. Intermittent components count as present until a sampled outage removes them. If disconnected, the all-pairs distances and dependent quantities are undefined (dash in the app, blank in CSV, null in JSON). A single vertex has diameter zero and no pair average. With no vertices the degree and costs based on N × S use zero.

**Routing connectivity & distance** separately reports finite distances for compute pairs and all vertices. Here only switches forward traffic. A smaller diameter after a fault can mean distant nodes became unreachable. Check the disconnected pair count. The summary above the tabs uses reachable compute pairs.

<!-- full-only -->
To apply the S × D criterion, select **Cost & upgrades → Optimize → Lowest S × D**. Run **Compare designs** or use **Update ranking** after a study. The program filters by the same service and budget limits, excludes disconnected graphs, minimizes S × D, then minimizes the absolute difference between Q and 1. Remaining ties use lower cost in units and the existing service tie-breakers. **Topology metrics by design** and **Study CSV** show the healthy graph for each candidate. Each search compares a fixed compute count, while the number of switches can vary. The two different reference sizes alone cannot establish which design is more efficient at equal scale.
<!-- end-full-only -->

- The distance algorithm groups hosts by their surviving sets of leaf neighbors. It runs switch-only BFS from every switch and multi-source BFS from the leaves of each distinct attachment class. Host pairs in one nonempty class have distance two. Disconnected live hosts still count as isolated vertices.
- Iterative Tarjan low-link traversal finds critical nodes and bridges. The separate switch-only counts show redundancy behind the access tier. Average degree is 2E/V. The number of independent cycles is E − V + C, where C counts connected components.
- A useful optimization test is to hold compute count fixed and change the number of global links or core groups. Compare critical nodes in the switch-only graph, reachability and path length under identical outage assumptions. Extra global links cannot protect a host whose only leaf fails.

## Transfer estimates and limits

In **Topology**, expand **Transfer settings**, set the message size and optional rate or delay limits, then press **Update estimates**. In the full build, these controls are in the workload panel.

- The **available rate** in Gb/s equals nominal rate × (1 − global load fraction) × (1 − individual link load fraction). The two reservations apply in succession. Link load is independent of outage probability. A loaded link remains usable until explicitly failed.
- **Transfer delay** uses store-and-forward transmission. Link time in µs equals fixed hop overhead + extra link delay + 8.192 × payload in KiB / available Gb/s. The constant converts 1,024 bytes into bits and seconds into microseconds. The final time is the latest completion time in the dependency tree. Disjoint link transmissions may overlap. There is no contention beyond the specified loads.
- **Broadcast** replicates one payload per used link. **Gather** concatenates the uncompressed data from every sender below each edge. A gather branch therefore transmits one payload per downstream contributor and waits for all child branches. The replay groups transmissions into logical rounds. The estimate uses actual predecessor completion times without an extra barrier between rounds.
- **Rate ceiling** is the minimum available rate on the path or tree. For gather each link rate is divided by its carried contribution count, yielding a per-sender ceiling. **Payload rate** divides one payload by operation time. It measures a finite transfer. The ceiling describes the bottleneck for sustained traffic. The binding link is clickable.
- **Lowest transfer delay** uses Dijkstra with the link time of one payload. **Widest path** maximizes the minimum available rate by propagating bottleneck values. They build collective trees from individual root paths, which may be suboptimal once gathered messages grow. **Meet rate & delay** is available for 1-to-1 transfers. It removes links below the minimum rate, then finds the fastest remaining path within the deadline. It distinguishes an infeasible target from a disconnected graph. Zero disables either limit. The other strategies evaluate targets after routing. The Reliability tab always measures physical reachability after observed failures with shortest paths, independent of performance targets.
<!-- full-only -->
- The projected compute peak per host is 1,626.28 / 5,884 PFLOP/s on JUPITER and 313.32 / 1,120 on ACC, using the peak figures in the supplied slides. Root capacity scales that value by the reachable hosts including the root. In bounded mode only individually qualifying hosts count. Each is treated as homogeneous. The per-host value is an extrapolation from the system total.
- **Estimated job** uses two participants in 1-to-1 mode, or the root and reachable peers in a collective. Let W be PFLOP of work, F the per-host peak, e the efficiency fraction, s the serial fraction and n the participating hosts. Compute seconds = W × (s + (1 − s)/n) / (F × e). Add the selected number of communication operations × transfer delay in seconds. Effective PFLOP/s = W / total seconds. There is no communication overlap with compute. Partial estimates cover the surviving subtree only and cannot meet complete-delivery targets. Under failures this assumes the work can be redistributed to survivors.
<!-- end-full-only -->

## Reliability experiment

A trial samples independent component outages with the selected probability. **Compute nodes**, **Switches**, **All links** and **Global links** restrict the eligible set. Global means Dragonfly+ group links or ACC spine-to-core uplinks. **Whole groups** samples one event per group, including auxiliary or core groups, removing its members together. **Mixed** samples every vertex and logical link independently. Manual and scenario events combine by logical OR. If the same component has manual probability q and scenario probability p, the combined outage probability is 1 − (1 − q)(1 − p).

### Network stress tests

Open **Reliability → Stress tests** for both reference models. The selector switches between one measure across eight scenarios and an overview for each scenario. **Set up a sweep** runs the current topology with the chosen range, seed, number of trials and retained link rate. The reference results use 33 levels from 0 to 100%, 64 trials each, seed 42, fine rerouting and no manual faults. Each run measures all host pairs, independently of the single-route selector. Manual faults enabled in the connectivity panel are included in custom runs and sampled before the stress events. Export before running another custom test.

| Scenario | How the simulator chooses failures |
| --- | --- |
| Internal network | Independently test each switch and each switch-to-switch link. Compute hosts and their access cables are outside the random draw. Losing a leaf still disconnects its hosts. |
| Degraded local + global links | Independently slow inter-switch links to the specified fraction of nominal speed. They stay usable. The default is 10% retained. |
| Random and busiest switches | Draw a random subset with the selected probability per switch. In the matched targeted trial remove the same number in descending order of healthy traffic. |
| Random and busiest local + global links | Apply the same matched comparison to links between switches. |
| Rack outages | Independently disable each occupied leaf with all its primary hosts as a unit. |
| Regional outages | Independently disable pairs of successive compute groups or islands as units. The last region may have one group. Cores and auxiliary groups are outside these domains. |

The rack and region definitions are modeling assumptions. Both targeted scenarios rank healthy all-pairs shortest-path traffic, dividing traffic among tied shortest paths. Seeded shuffling breaks tied ranks. The ranking stays fixed during each failure event. Random and targeted sets have equal size before overlap with manual faults. The horizontal axis governs the random draw, including the size of the targeted set.

**Path inflation** measures the percentage increase in total hops across surviving ordered pairs compared with the healthy shortest paths for exactly those pairs. Each trial contributes one ratio. Trials with no communicating pairs are excluded. **Extra hops** gives the absolute increase per reachable pair.

**Local + global capacity left** sums working inter-switch link rates, counting each physical connection once, divided by the installed sum. **Demand delivered** models up to 64 simultaneous one-way transfers between disjoint pairs of seeded hosts, each requesting 400 Gb/s. The host matching is constant across levels and trials. Each transfer follows a shortest available path with a seeded preference among equal choices. Each directed link divides its rate equally among its users. The bottleneck limits each transfer and a blocked transfer delivers zero. Spare bandwidth is not redistributed. Rerouting can reduce contention. This is a fixed workload estimate, separate from maximum flow and the route settings.

**Components** counts connected pieces of the live physical graph, including isolated vertices. The live **Structure → Failure sensitivity** table also reports pieces outside the largest, components with at least two vertices, isolated hosts and isolated switches. A connected graph has one component and zero outside the largest. An empty graph has zero of both. A physical component can include a dual-attached host that cannot forward packets, so consult pair reachability separately.

Download the [reference stress data](examples/stress.csv) from the guide or use **CSV** in the plot. Run **node examples/stress-study.js** to regenerate the stress data, then **node examples/plot-sweep.js** and **node build.js** to update the offline views.

### Failure probability sweep

Open **Reliability → Probability sweep**. In the metric dropdown under **Components**, select **Connected components**, **Components outside the largest**, **Components with 2+ vertices**, **Isolated live compute nodes**, **Isolated switches** or **All isolated vertices**. Each point is a mean over topology trials. Total counts every connected component of the live graph, including individual isolated vertices. Outside largest counts the remaining components after excluding one largest component.

Open **Reliability → Probability sweep**. **Both reference systems** loads the saved [sweep data](examples/sweep.csv) without running new trials. The chart shows mean reachability across all configured pairs. Use **Inspect** or move over a curve to read every panel at the same probability. The range selector enlarges either end of the sweep. **All hosts connected** counts trials in which every configured pair can communicate. **Surviving hosts connected** requires two or more live hosts and connectivity between all survivors.

Choose **Set up a sweep** to rerun every scenario on the selected network. Set the start, end and step in percentage points, trials per probability and seed. The end is included even for a partial last step. A run accepts up to 201 levels. The sweep uses any included manual faults. Choose **One route** before opening the sweep to add route success. The worker counts reachable pairs exactly on every draw. This study measures connectivity, so it needs no path sampling. **SVG** saves the selected plot. **CSV** saves all metrics and levels. Save custom results before leaving the page or running another sweep.

The reference run used 1,000 trials per point, seed 42 and 71 levels from 0% to 100%, with extra points near both ends. No manual failures were enabled. Each scenario independently tests compute nodes, switches, all links, global links, whole groups, or all nodes and links. The same random thresholds are reused at each probability within a scenario, so adjacent points are correlated. The baseline and the separate profile (10% compute outages, fine rerouting) have no shared probability parameter. Their horizontal lines reuse one simulation each. The CSV marks these as fixed references. Reachable SE is the standard error of the mean share across trials. Each topology has its own host count, so differences in complete connectivity can reflect network size.

#### Topology metrics under failures

Use **Overview by scenario** in the plot selector to see eight measures for one scenario. Choose an individual metric to compare all scenarios. The saved graphs use the first 128 of the 1,000 trials at each level for exact topology calculations. **Topology trials** sets this count for a custom sweep, capped at the trial count. Set this to zero to skip distance calculations and average component counts over all trials. Large or dual-attached networks can take longer.

- **Live graph** counts all working vertices, including isolated ones, and working logical links between them. A link disappears when it or either endpoint fails. Independent cycles equal R − N + number of components. Switch-only bridges and critical nodes exclude host connections. C = N × S describes the live graph. Hardware expenditure stays fixed.
- **Largest connected component** supplies D, D̄, Q, load, Cᴅ and S × D because distances across disconnected components are undefined. All factors use the same component, selected by vertex count with ties resolved by the first vertex in model order. These metrics describe the whole physical graph only when it is connected. A host with two attachments can connect vertices in this graph, while routing always forbids host transit.
- **Reachable host pairs** includes the mean route length, longest shortest route and additional hops relative to the healthy shortest path for each same pair. A declining mean can reflect the loss of distant peers. A zero detour means surviving pairs used routes as short as their healthy routes.
- Each trial contributes one equally weighted value per defined metric. The CSV reports **hostTrials** for route distances and **mainTrials** for components with at least two vertices. Gaps indicate no eligible observations. Small counts at high outage probabilities give unstable means. The recorded means are estimates over simulated failures, with exact pair distances inside each snapshot.

To regenerate the reference plots from the project folder, run **node examples/sweep.js**, **node examples/structure-sweep.js**, **node examples/plot-sweep.js** and **node build.js** in that order.

### Route averages and sampling

**Reliability → Routes to test** applies to both connectivity and recovery studies. **All routes** gives equal weight to every ordered pair of distinct compute hosts. Each pair follows one shortest path, breaking ties by adjacency order. The map shows an example path during playback. Choose **One route** to measure a specific pair and compare it with network reachability.

Every trial counts reachable and blocked pairs exactly, including failed endpoints in the denominator. For outage, intermittent and partition recovery, correct delivery equals reachability. For a partition in **All routes**, the affected group belongs to a uniformly chosen host. In **One route** it belongs to the source. A one-group network uses the midpoint of the vertex list.

For hop counts, the app checks every reachable pair up to 96 hosts or the chosen source budget, whichever is larger. Larger networks use up to 16 sampled sources per trial by default. Increase **Sources per trial** for more precision. The random stream for routes is separate from the outage generator.

1. Group sources by distance in the installed graph to the nearest failed or degraded vertex or endpoint of an affected link. Distances are 0, 1, 2, 3 or 4+ hops. Hosts with no reachable peers contribute to the exact blocked share.
2. Assign at least one draw per nonempty group. Allocate the remaining draws by a priority that combines reachable pair count and proximity, halving the proximity weight per hop.
3. Within each group, use a random start and evenly spaced positions in the list of reachable ordered pairs. This samples sources in proportion to their reachable destinations. For each drawn source, check every reachable destination. Weight each group mean by its exact fraction of reachable pairs.

Mean hops and delay pool connected pairs across trials. Delivery outcomes include blocked pairs. **All connected** requires every configured pair to communicate. SE is the standard error across independent trials and is unavailable for a single trial. Route estimates can vary even with fixed failures. The weighting corrects for oversampling near faults, but a small sample may miss rare paths. To check precision, repeat with more trials or sources.

After the draw, the simulation knows the failed components and recomputes shortest paths. Single-attachment snapshots use one BFS per host-containing component, starting at the probe root. For dual attachment the engine runs a root BFS and separately labels the switch fabric. It counts a pair when the two hosts share a fabric component. If they share two components it subtracts the duplicate. Isolated hosts remain live but cannot deliver. Critical nodes, bridges, degrees and cycle counts refer to the undirected physical graph. Forwarding paths cannot use hosts as transit vertices. The displayed static path success assumes no reroute during that operation. The sampled availability assumes rerouting after failures are observed. They answer different questions.

| Reported value | Definition |
|---|---|
| Reachable pairs | Sum of k(k−1) over connected components with k live hosts, divided by N(N−1) for N configured hosts |
| Pair SE | Sample standard deviation of those trial fractions divided by √trials. Undefined for one trial |
| Probe | Fraction of trials where the selected root and target can communicate, with a 95% Wilson interval |
| Root reach | Fraction of the other N−1 configured hosts reachable from the root. Zero when the root fails |
| All reached | Fraction of trials in which a broadcast or gather includes every configured endpoint |
| Survivors connected | Fraction with at least two live hosts and a working path for every surviving pair |
| Largest host set | Average maximum number of live hosts attached to one connected switch component, or one for a lone isolated host |
| Probe hops | Mean shortest distance in successful probe trials only |
| Mean root hops | Average of each trial's mean distance from the root to reachable peers, omitting trials with none |

The graph is undirected. A broadcast and gather with the same root have identical reachability and reversed transmission order. All outages are synthetic per-operation draws. There is no measured field failure rate, time-to-repair process or claim about real system uptime.

Trials range from 1 to 10,000 per mode. Use an integer seed from 0 through 4,294,967,295. The Mulberry32 generator starts each scenario on a distinct deterministic stream. Trial replay restores its generator cursor. Repeating the same model, settings, manual-fault order and seed gives identical draws. Compare several seeds for close results. A displayed 100% observation over a finite run does not prove future success.

<!-- full-only -->
## Source and verification

The source files under `src/` are editable. The shipped HTML embeds them. Node.js 20+ can rebuild and test it without npm dependencies.

```sh
node build.js
node --test tests/engine.test.js tests/models.test.js tests/cost.test.js tests/topology-metrics.test.js tests/synthesis.test.js tests/recovery.test.js
node examples/study.js
node examples/upgrades.js
node examples/cost-study.js
```

- `engine.js` contains graph construction, shortest paths, failure sampling and metrics. It can also be imported by Node.js.
- `app.js`, `map.js`, `ui.js` and `help.js` control the browser interface. `page.html` and `style.css` supply the layout. Reload the built HTML after editing.
- Project JSON uses zero-based vertex and edge array indices. Fault keys start with v for vertices, e for edges and g for groups, followed by the index. Core groups follow the compute groups. Root and target fields at project level use the one-based host ordinals shown in the UI. Route steps and experiment option endpoints use vertex indices.
- Optional NetworkX verification checks saved JSON against a separate graph implementation, including critical nodes, bridges, connectivity, optimal routes and distances. Use Python 3.10+ with a compatible NetworkX 3.x release. The full all-pairs check on large graphs takes longer than the browser's compressed calculation.

```sh
python -m pip install "networkx>=3,<4"
python tests/networkx_check.py --full topology-J.json
```

The optional browser test requires Playwright and Microsoft Edge. It writes test exports to a directory of your choice.

```sh
npm install --no-save playwright
node tests/browser.js test-results
node tests/features.js test-results
node tests/cost-browser.js test-results
node tests/synthesis-browser.js synthesis-results
node tests/recovery-browser.js recovery-results
node tests/benchmark.js
```

The engine suite covers both reference graphs, both generators at 20,000 endpoints, hard and intermittent losses, a forced longer route, both tree directions, replay and random distance checks. The browser test exercises the portable HTML directly, including offline workers, CSV and JSON, file reopening, failure injection and a narrow screen layout.


<!-- end-full-only -->
### Shared failure profile

Open **Failure profile** from Faults or Reliability. Set five independent outage percentages. Local covers access and internal links. Global covers intergroup links and core uplinks. A group event disables all its members and local copies together. For protected resources each copy is drawn independently. Manual events affect the selected number of copies. A group event always takes precedence.

**Sample on map** applies one draw and routes around the realized failures. **Next sample** advances the draw. **End sample** returns to the manual model. **Use in Reliability** selects Failure profile for repeated trials. **Compare recovery** tests the recovery policies on matched draws. Select the same seed, rates, copy settings and manual faults to reproduce the sample sequence. The probe measures reachability and shortest hops. The map can additionally use the selected performance routing policy. Standard single-rate scenarios remain available and use fine rerouting.

**Report settings** selects 10% compute, 2% switches, 1% local, 5% global and 1% groups, seed 42 and 1,000 trials. For the report use Reference and Protect → Vertices + links. Download CSV to retain trial outcomes. The profile and active sample are saved in project JSON.


## Cluster depth and switch ports

The JUPITER model has two switching tiers inside a group. Its spine links connect directly to other groups. The ACC model has two tiers in each island and a third tier in the core. Hosts do not count as switching tiers. Reference presets retain their original wiring.

1. Open **Custom**. Select **Switch tiers**, **Ports / switch** and, for deeper networks, **Switches / bank**. Build the cluster and click a group to inspect its numbered tiers. Custom builds enforce the limit even after adding a synthesis overlay. Each end of a link needs ceil(link Gb/s ÷ 400) ports. Logical degree counts a bundle only once.
2. Each new tier joins consecutive pairs of lower banks to a bank of 1–8 parallel switches, starting with individual leaves. An unpaired bank connects to the next tier on its own. Each lower switch connects to every switch in its parent bank. The final banks connect to every spine. New local links carry 400 Gb/s each and added switches use the spine rate card. One to four extra tiers are available, stopping at a single bank. These experimental variants keep global wiring fixed. Increased depth can reduce local bandwidth.
<!-- full-only -->
3. **Compare depths** evaluates your draft even if it exceeds the port cap. Alternatively use **Synthesis → Cluster depth** for the current cluster or a Lab 3 layout. Check single and dual access to test both while preserving the number of hosts. The search varies depth and access only. Set the bank width and limits before running. Zero disables the local bandwidth floor. Enter capacity in Tb/s per group, delay in µs and availability in percent.
4. **Compare depths** ranks the least expensive qualifying network using the current unit prices for your cluster and default prices for the two Lab 3 layouts. Delay uses a healthy 64 KiB shortest-hop transfer between the first and last host. Pairs is average reachable pairs across all configured host pairs under one failure mode with fine rerouting. Manual faults, link overrides and spare replicas are excluded. Identical component IDs share the same outage draw. Local capacity is the smallest sum of link rates between adjacent local switch tiers. End-to-end throughput also depends on contention and global links.
5. Select a tier in the table for a preview. **Study CSV** records the settings and results. **Build as Custom** applies the selected design, prices and probe to the map and clears existing faults. Over-limit candidates cannot be built. The cheapest result is conditional on the tested designs and constraints. Reproduce both seeds and the port comparison with `node examples/depth.js`.
<!-- end-full-only -->

**Reading the traffic values.** D̄ is the mean shortest distance. Q = 2D̄/S. The derivation in [KPI's course notes, page 23](https://comsys.kpi.ua/wp-content/uploads/2025/02/konspekt-lekciy.pdf#page=23) substitutes NS/2 for the edge count, which holds for regular networks. The extra column or row N D̄ / R uses the actual edge count. If each vertex sends one packet to a uniformly chosen different vertex along a shortest path, this is the expected mean number of packet traversals per logical edge. It includes switches as sources and ignores physical link capacity.
