registerFlow({
  id: "live-click-stream",
  tabLabel: "Live Click Stream (L4)",
  title: "Feature 0007 — Live Click Stream (Level 4)",
  subtitle: "Cross-replica real-time SSE fan-out across app1 and app2 behind Nginx",
  feature: "Feature 0007",
  owner: "Angelo",
  viewBox: "0 0 800 232",

  nodes: [
    { id: "clientA", x: 12, y: 14, w: 132, h: 64, title: "Client A", lines: ["Listening SSE"] },
    { id: "clientB", x: 12, y: 122, w: 132, h: 64, title: "Client B", lines: ["Clicks /{hash}"] },
    { id: "nginx", x: 184, y: 40, w: 132, h: 112, title: "Nginx (:8080)", lines: ["Round-robin", "buffering off"] },
    { id: "app1", x: 358, y: 14, w: 176, h: 66, title: "app1 (streaming)", lines: ["SSE in RAM"] },
    { id: "app2", x: 358, y: 118, w: 176, h: 66, title: "app2 (links + clicks)", lines: ["Records click"] },
    { id: "rabbitmq", x: 576, y: 14, w: 212, h: 76, title: "RabbitMQ (Fanout)", lines: ["Exchange: live-clicks", "Queues: app1 & app2"] },
    { id: "postgres", x: 576, y: 118, w: 212, h: 76, title: "PostgreSQL", lines: ["Click + Outbox", "(event_publication)"] }
  ],

  edges: [
    { id: "ca-nginx", d: "M 144 36 L 184 56" },
    { id: "nginx-app1", d: "M 316 56 L 358 36" },
    { id: "cb-nginx", d: "M 144 154 L 184 134" },
    { id: "nginx-app2", d: "M 316 134 L 358 154" },
    { id: "app2-pg", d: "M 534 154 L 576 154" },
    { id: "pg-rmq", d: "M 682 118 L 682 90" },
    { id: "rmq-app1", d: "M 576 38 L 534 38" },
    { id: "rmq-app2", d: "M 576 68 L 555 68 L 555 134 L 534 134" },
    { id: "app1-nginx", d: "M 358 56 L 316 76" },
    { id: "nginx-ca", d: "M 184 76 L 144 56" }
  ],

  blockedIndicator: {
    d: "M 446 118 L 446 80",
    cx: 446,
    cy: 99
  },

  note: {
    x: 400,
    y: 220,
    text: "All traffic on http://localhost:8080 enters through Nginx"
  },

  scenarios: [
    {
      label: "With RabbitMQ (Level 4)",
      steps: [
        {
          title: "Step 1 — Open SSE stream",
          badge: "GET /api/streaming/clicks",
          badgeType: "primary",
          desc: "Client A calls GET /api/streaming/clicks. Nginx routes it to app1 and keeps the connection open (proxy_buffering off, 3600s timeout). app1 holds the SseEmitter in its local RAM.",
          activeNodes: ["clientA", "nginx", "app1"],
          activeEdges: ["ca-nginx", "nginx-app1"]
        },
        {
          title: "Step 2 — A click hits the other replica",
          badge: "GET /{hash} -> 307",
          badgeType: "primary",
          desc: "Client B opens GET /{hash}. Nginx round-robins the request to app2, which immediately responds with 307 Temporary Redirect.",
          activeNodes: ["clientB", "nginx", "app2"],
          activeEdges: ["cb-nginx", "nginx-app2"]
        },
        {
          title: "Step 3 — Persistence + Transactional Outbox (PostgreSQL)",
          badge: "Single DB transaction",
          badgeType: "primary",
          desc: "app2 (RecordClickService) saves the click in PostgreSQL and, in the same transaction, writes LiveClickEvent into the Modulith Outbox (event_publication) so no event is ever lost.",
          activeNodes: ["app2", "postgres"],
          activeEdges: ["app2-pg"]
        },
        {
          title: "Step 4 — RabbitMQ Fan-Out Broadcast",
          badge: "live-clicks -> replica queues",
          badgeType: "primary",
          desc: "Spring Modulith externalizes LiveClickEvent to RabbitMQ (FanoutExchange: live-clicks), which broadcasts a copy to both app1's and app2's exclusive queues.",
          activeNodes: ["postgres", "rabbitmq", "app1", "app2"],
          activeEdges: ["pg-rmq", "rmq-app1", "rmq-app2"]
        },
        {
          title: "Step 5 — app1 consumes & deduplicates",
          badge: "Unique eventId",
          badgeType: "primary",
          desc: "app1 (RabbitLiveClickListener) consumes the event from its queue, deduplicates by eventId, and forwards it to LiveClickStreamService.",
          activeNodes: ["rabbitmq", "app1"],
          activeEdges: ["rmq-app1"]
        },
        {
          title: "Step 6 — Real-time cross-replica SSE delivery",
          badge: "sourceReplica: app2 -> servedBy: app1",
          badgeType: "success",
          desc: "app1 (StreamingController) pushes the SSE frame to Client A: {\"sourceReplica\": \"app2\", \"servedBy\": \"app1\"}. Real-time click delivered across replicas!",
          successNodes: ["app1", "nginx", "clientA"],
          successEdges: ["app1-nginx", "nginx-ca"]
        }
      ]
    },
    {
      label: "Without Broker",
      steps: [
        {
          title: "Step 1 — Open SSE stream",
          badge: "GET /api/streaming/clicks",
          badgeType: "primary",
          desc: "Client A calls GET /api/streaming/clicks. Nginx routes it to app1, which stores the SseEmitter in its local RAM.",
          activeNodes: ["clientA", "nginx", "app1"],
          dimNodes: ["rabbitmq"],
          activeEdges: ["ca-nginx", "nginx-app1"],
          dimEdges: ["pg-rmq", "rmq-app1", "rmq-app2"]
        },
        {
          title: "Step 2 — A click hits the other replica",
          badge: "GET /{hash} -> 307",
          badgeType: "primary",
          desc: "Client B opens GET /{hash}. Nginx round-robins the request to app2, which returns 307 Temporary Redirect.",
          activeNodes: ["clientB", "nginx", "app2"],
          dimNodes: ["rabbitmq"],
          activeEdges: ["cb-nginx", "nginx-app2"],
          dimEdges: ["pg-rmq", "rmq-app1", "rmq-app2"]
        },
        {
          title: "Step 3 — Saved only in PostgreSQL",
          badge: "No broker delivery",
          badgeType: "primary",
          desc: "app2 saves the click in PostgreSQL and publishes LiveClickEvent only in local memory (no broker profile active).",
          activeNodes: ["app2", "postgres"],
          dimNodes: ["rabbitmq"],
          activeEdges: ["app2-pg"],
          dimEdges: ["pg-rmq", "rmq-app1", "rmq-app2"]
        },
        {
          title: "Step 4 — Trapped inside app2's RAM",
          badge: "In-process only",
          badgeType: "error",
          desc: "Without a broker, app2 only notifies subscribers inside its own JVM. app1 is never notified!",
          errorNodes: ["app2"],
          dimNodes: ["rabbitmq"],
          dimEdges: ["pg-rmq", "rmq-app1", "rmq-app2"],
          blocked: true
        },
        {
          title: "Step 5 — app1 remains unaware",
          badge: "No event received",
          badgeType: "error",
          desc: "app1 stays idle and receives nothing because its JVM memory is isolated from app2.",
          errorNodes: ["app1"],
          dimNodes: ["rabbitmq"],
          dimEdges: ["pg-rmq", "rmq-app1", "rmq-app2"],
          blocked: true
        },
        {
          title: "Step 6 — Client A misses the click!",
          badge: "Click lost for Client A",
          badgeType: "error",
          desc: "Client A never sees the click handled by app2 — this is why Level 4 requires an external RabbitMQ fan-out broker.",
          errorNodes: ["clientA", "app1"],
          dimNodes: ["rabbitmq"],
          dimEdges: ["pg-rmq", "rmq-app1", "rmq-app2"],
          blocked: true
        }
      ]
    }
  ]
});
