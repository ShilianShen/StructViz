window.STRUCTVIZ_DATA = {
  "vertices": [
    {
      "id": "structviz",
      "label": "StructViz",
      "attributes": {
        "description": "One structure. Many perspectives."
      }
    },
    {
      "id": "data",
      "label": "Data"
    },
    {
      "id": "tree",
      "label": "Tree",
      "weight": 4,
      "attributes": {
        "status": "available"
      }
    },
    {
      "id": "graph",
      "label": "Graph",
      "weight": 2,
      "attributes": {
        "status": "planned"
      }
    },
    {
      "id": "matrix",
      "label": "Matrix",
      "weight": 2,
      "attributes": {
        "status": "planned"
      }
    },
    {
      "id": "renderers",
      "label": "Renderers"
    },
    {
      "id": "icicle",
      "label": "Icicle",
      "weight": 3
    },
    {
      "id": "diagram",
      "label": "Tree diagram",
      "weight": 3
    },
    {
      "id": "treemap",
      "label": "Treemap",
      "weight": 2
    },
    {
      "id": "sunburst",
      "label": "Sunburst",
      "weight": 2
    },
    {
      "id": "themes",
      "label": "Themes"
    },
    {
      "id": "light",
      "label": "Light",
      "weight": 2
    },
    {
      "id": "dark",
      "label": "Dark",
      "weight": 2
    }
  ],
  "edges": [
    {
      "source": "structviz",
      "target": "data"
    },
    {
      "source": "data",
      "target": "tree"
    },
    {
      "source": "data",
      "target": "graph"
    },
    {
      "source": "data",
      "target": "matrix"
    },
    {
      "source": "structviz",
      "target": "renderers"
    },
    {
      "source": "renderers",
      "target": "icicle"
    },
    {
      "source": "renderers",
      "target": "diagram"
    },
    {
      "source": "renderers",
      "target": "treemap"
    },
    {
      "source": "renderers",
      "target": "sunburst"
    },
    {
      "source": "structviz",
      "target": "themes"
    },
    {
      "source": "themes",
      "target": "light"
    },
    {
      "source": "themes",
      "target": "dark"
    }
  ]
};
