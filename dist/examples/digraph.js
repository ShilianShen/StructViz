window.STRUCTVIZ_DATA = {
  "vertices": [
    {
      "id": "client",
      "label": "Client"
    },
    {
      "id": "gateway",
      "label": "Gateway"
    },
    {
      "id": "auth",
      "label": "Auth"
    },
    {
      "id": "catalog",
      "label": "Catalog"
    },
    {
      "id": "orders",
      "label": "Orders"
    },
    {
      "id": "events",
      "label": "Events"
    }
  ],
  "edges": [
    {
      "source": "client",
      "target": "gateway",
      "label": "request"
    },
    {
      "source": "gateway",
      "target": "client",
      "label": "response"
    },
    {
      "source": "gateway",
      "target": "auth"
    },
    {
      "source": "gateway",
      "target": "catalog"
    },
    {
      "source": "gateway",
      "target": "orders"
    },
    {
      "source": "orders",
      "target": "events"
    },
    {
      "source": "events",
      "target": "catalog"
    },
    {
      "source": "events",
      "target": "events",
      "label": "retry"
    }
  ]
};
