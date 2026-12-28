"""Cross-check topology project exports using NetworkX. Python 3.10+."""
import argparse
import json
import math
from pathlib import Path

import networkx as nx


def verify(path, full=False):
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    nodes, edges = data["nodes"], data["edges"]
    graph = nx.Graph()
    faults = dict(data["faults"])
    # Reconstruct logical service from the exported physical fault controls.
    protection = data.get("recovery", {})
    rule = protection.get("rule", "fine")
    scope = protection.get("scope", "both")
    tolerance = {"active": 1, "passive": 1, "hybrid": 2}.get(rule, 0)
    if protection.get("hit", 1) <= tolerance:
        for key in list(faults):
            if (key.startswith("v") and scope != "links") or (key.startswith("e") and scope != "vertices"):
                del faults[key]
    if rule == "coarse":
        for v, node in enumerate(nodes):
            if faults.get(f"v{v}") == 1:
                domain = node["group"]
                if domain < 0:
                    domain = data["config"]["groups"] - 1 - domain
                faults[f"g{domain}"] = 1
    hosts = [v for v, n in enumerate(nodes) if n["kind"] == "compute"]
    for v, n in enumerate(nodes):
        domain = n["group"]
        if domain < 0:
            domain = data["config"]["groups"] - 1 - domain
        failure = faults.get(f"v{v}", 0)
        if failure < 1 and not faults.get(f"g{domain}"):
            graph.add_node(v, risk=-math.log1p(-failure))
    for i, e in enumerate(edges):
        u, v = e["a"], e["b"]
        loss = faults.get(f"e{i}", 0)
        if loss < 1 and u in graph and v in graph:
            assert not graph.has_edge(u, v)
            graph.add_edge(u, v, risk=-math.log1p(-loss), index=i)
    m = data["metrics"]
    assert graph.number_of_nodes() == m["active"]
    assert graph.number_of_edges() == m["links"]
    if "lecture" in m:
        a = m["lecture"]
        n, r = len(graph), graph.number_of_edges()
        s = max((degree for _, degree in graph.degree()), default=0)
        assert (a["N"], a["R"], a["S"], a["C"]) == (n, r, s, n*s)
        if full or n <= 1500:
            if n > 1 and nx.is_connected(graph):
                ds = nx.average_shortest_path_length(graph)
                diameter = nx.diameter(graph, usebounds=True)
                assert (a["D"], a["CD"], a["SD"]) == (diameter, diameter*n*s, s*diameter)
                assert math.isclose(ds, a["Ds"])
                assert a["Q"] == a["T"] and math.isclose(2*ds/s, a["T"])
            elif n != 1:
                assert all(a[k] is None for k in ("D", "Ds", "T", "Q", "CD", "SD"))
    for key, net in [("full", graph), ("fabric", graph.subgraph(set(graph) - set(hosts)))]:
        assert nx.number_connected_components(net) == m[key]["components"]
        assert set(nx.articulation_points(net)) == set(m[key].get("criticalNodes", m[key].get("cut", [])))
        assert set(map(frozenset, nx.bridges(net))) == set(map(frozenset, m[key]["bridges"]))
    host_set = set(hosts)
    # Split each compute endpoint into a source and sink. No host forwards traffic.
    network = nx.DiGraph()
    gates = data.get("settings", {})
    network.add_nodes_from(graph)
    for v in host_set.intersection(graph):
        network.add_node(~v)
    for a, b, attrs in graph.edges(data=True):
        edge = edges[attrs["index"]]
        over = gates.get("overrides", {}).get(str(attrs["index"]), {})
        rate = edge["gbps"] * (1 - gates.get("load", 0) / 100) * (1 - over.get("load", 0) / 100)
        remote = edge["kind"] in ("global", "uplink")
        base = gates.get("remote", .65) if remote else gates.get("hop", .25)
        delay = base + over.get("delay", 0) + gates.get("kib", 64) * 8192 / (1000 * rate)
        for u, v in ((a, b), (b, a)):
            network.add_edge(~u if u in host_set else u, v,
                             risk=attrs["risk"] + graph.nodes[v]["risk"], delay=delay, rate=rate)
    backbone = graph.subgraph(set(graph) - host_set)
    sizes = [len({x for v in component for x in graph[v] if x in host_set})
             for component in nx.connected_components(backbone)]
    assert max(sizes + [int(bool(host_set.intersection(graph)))]) == m["largest"]
    if not data["config"].get("dual"):
        assert sum(k * (k - 1) // 2 for k in sizes) == m["hosts"]["pairs"]
    if full or len(graph) <= 1500:
        totals = {"all": [0, 0, None], "hosts": [0, 0, None]}
        for v in graph:
            distances = nx.single_source_shortest_path_length(network, ~v if v in host_set else v)
            for u, hops in distances.items():
                if u <= v:
                    continue
                for key in (["all", "hosts"] if v in host_set and u in host_set else ["all"]):
                    row = totals[key]
                    row[0] += 1
                    row[1] += hops
                    row[2] = max(hops, row[2] or 0)
        for k, values in totals.items():
            assert values == [m[k]["pairs"], m[k]["sum"], m[k]["diameter"]]
    root, target = hosts[data["root"] - 1], hosts[data["target"] - 1]
    route = data["route"]
    destinations = {target} if data["mode"] == "unicast" else set(hosts) - {root}
    policy = data.get("policy", "safe" if data["safe"] else "short")
    reachable = nx.descendants(network, ~root) if root in graph else set()
    if policy == "bounded" and root in graph:
        active = network
        network = nx.subgraph_view(active, filter_edge=lambda u, v: active[u][v]["rate"] >= gates["limit"])
        lengths = nx.single_source_dijkstra_path_length(network, ~root, weight="delay")
        reachable = {v for v, delay in lengths.items() if not gates["deadline"] or delay <= gates["deadline"]}
    assert set(route["missing"]) == destinations - reachable
    tree = nx.DiGraph()
    for t in route["paths"]:
        u, v = t["from"], t["to"]
        assert graph[u][v]["index"] == t["e"]
        if data["mode"] == "gather":
            u, v = v, u
        tree.add_edge(u, v, risk=graph[u][v]["risk"])
    if tree:
        assert nx.is_arborescence(tree)
        assert all(v == root or v not in host_set or tree.out_degree(v) == 0 for v in tree)
        for u, v in tree.edges():
            tree[u][v].update(network[~u if u == root else u][v])
        if policy == "wide":
            # A wider alternative exists iff a path survives a strict threshold.
            thresholds = {}
            for v in destinations & reachable:
                sequence = nx.shortest_path(tree, root, v)
                limit = min(tree[a][b]["rate"] for a, b in zip(sequence, sequence[1:]))
                if limit not in thresholds:
                    net = nx.subgraph_view(network, filter_edge=lambda a, b: network[a][b]["rate"] > limit)
                    thresholds[limit] = nx.descendants(net, ~root)
                assert v not in thresholds[limit]
        else:
            weight = {"short": None, "safe": "risk", "delay": "delay", "bounded": "delay"}[policy]
            optimal = nx.single_source_dijkstra_path_length(network, ~root, weight=weight)
            actual = nx.single_source_dijkstra_path_length(tree, root, weight=weight)
            for v in destinations & reachable:
                assert math.isclose(optimal[v], actual[v], abs_tol=1e-12)
        total = sum(graph.nodes[v]["risk"] for v in tree)
        total += sum(graph[u][v]["risk"] for u, v in tree.edges())
        assert math.isclose(math.exp(-total), route["success"], abs_tol=1e-12)
    else:
        assert not destinations.intersection(reachable)
    print(f"PASS {path.name}  {len(graph)} online vertices, {graph.size()} links")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("projects", nargs="+", type=Path)
    parser.add_argument("--full", action="store_true", help="Check all distances even above 1500 vertices")
    args = parser.parse_args()
    for project in args.projects:
        verify(project, args.full)

