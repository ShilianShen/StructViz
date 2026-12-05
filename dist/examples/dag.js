window.STRUCTVIZ_DATA = {
  "vertices": [
    {
      "id": "source",
      "label": "Source"
    },
    {
      "id": "parse",
      "label": "Parse"
    },
    {
      "id": "assets",
      "label": "Assets"
    },
    {
      "id": "validate",
      "label": "Validate"
    },
    {
      "id": "compile",
      "label": "Compile"
    },
    {
      "id": "bundle",
      "label": "Bundle"
    },
    {
      "id": "test",
      "label": "Test"
    },
    {
      "id": "publish",
      "label": "Publish"
    }
  ],
  "edges": [
    {
      "source": "source",
      "target": "parse"
    },
    {
      "source": "source",
      "target": "assets"
    },
    {
      "source": "parse",
      "target": "validate"
    },
    {
      "source": "validate",
      "target": "compile"
    },
    {
      "source": "compile",
      "target": "bundle"
    },
    {
      "source": "assets",
      "target": "bundle"
    },
    {
      "source": "compile",
      "target": "test"
    },
    {
      "source": "bundle",
      "target": "publish"
    },
    {
      "source": "test",
      "target": "publish"
    }
  ]
};
