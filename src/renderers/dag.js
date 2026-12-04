export function layoutDAG(graph) {
  const layers = [];
  const order = new Map();
  for (const node of graph.nodes) {
    const rank = graph.ranks[node.index];
    (layers[rank] ??= []).push(node);
  }
  function updateOrder() {
    for (const layer of layers) layer.forEach((node, index) => order.set(node, (index + 0.5) / layer.length));
  }
  updateOrder();
  // Alternate stable barycenter sweeps; node input order breaks ties deterministically.
  for (let pass = 0; pass < 6; pass++) {
    const downward = pass % 2 === 0;
    for (let step = 0; step < layers.length; step++) {
      const layer = layers[downward ? step : layers.length - 1 - step];
      const scores = new Map(layer.map(node => {
        const edges = downward ? node.incoming : node.outgoing;
        return [node, edges.length ? edges.reduce((sum, edge) => sum + order.get(downward ? edge.source : edge.target), 0) / edges.length : order.get(node)];
      }));
      layer.sort((a, b) => scores.get(a) - scores.get(b) || a.index - b.index);
      layer.forEach((node, index) => order.set(node, (index + 0.5) / layer.length));
    }
  }
  return layers.flatMap((layer, depth) => layer.map((node, index) => ({
    node, x: (index - (layer.length - 1) / 2) * 160, y: depth * 140,
  })));
}
