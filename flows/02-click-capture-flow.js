registerFlow({
  id: "click-capture",
  tabLabel: "Click Capture",
  title: "Feature 0007 — Click Capture Pipeline",
  subtitle: "From HTTP redirect (GET /{hash}) in links to RabbitMQ fan-out via clicks & Spring Modulith outbox",
  feature: "Feature 0007",
  owner: "Angelo",
  viewBox: "0 0 820 238",

  nodes: [
    { id: "user", x: 12, y: 14, w: 96, h: 64, title: "User", lines: ["GET /1001"] },
    { id: "ctrl", x: 136, y: 14, w: 142, h: 64, title: "LinkController", lines: ["IP -> SHA-256"] },
    { id: "svc", x: 306, y: 12, w: 170, h: 68, title: "LinkService (links)", lines: ["DB + expiry check", "307 or 410 Gone"] },
    { id: "analytics", x: 526, y: 14, w: 282, h: 64, title: "analytics (0008 — parallel)", lines: ["ClickLogged + LinkVisitedEvent"] },
    { id: "expired", x: 12, y: 138, w: 146, h: 64, title: "410 Gone / 404", lines: ["Stop: no click"] },
    { id: "recorder", x: 186, y: 138, w: 142, h: 64, title: "ClickRecorder", lines: ["clicks · listener"] },
    { id: "recsvc", x: 356, y: 138, w: 152, h: 64, title: "RecordClickService", lines: ["Idempotency check"] },
    { id: "postgres", x: 536, y: 138, w: 144, h: 64, title: "Postgres + Outbox", lines: ["click + publication"] },
    { id: "rabbitmq", x: 708, y: 138, w: 100, h: 64, title: "RabbitMQ", lines: ["Fanout"] }
  ],

  edges: [
    { id: "user-ctrl", d: "M 108 46 L 136 46" },
    { id: "ctrl-svc", d: "M 278 46 L 306 46" },
    { id: "svc-analytics", d: "M 476 46 L 526 46" },
    { id: "svc-expired", d: "M 354 80 L 354 100 L 85 100 L 85 138" },
    { id: "svc-recorder", d: "M 426 80 L 426 116 L 257 116 L 257 138" },
    { id: "rec-service", d: "M 328 170 L 356 170" },
    { id: "service-pg", d: "M 508 170 L 536 170" },
    { id: "pg-rmq", d: "M 680 170 L 708 170" }
  ],

  note: {
    x: 410,
    y: 226,
    text: "307 Redirect returns immediately to the User while clicks and analytics process in the background"
  },

  scenarios: [
    {
      label: "Valid Link (307)",
      steps: [
        {
          title: "Step 1 — Click arrives (GET /1001)",
          badge: "links · LinkController",
          badgeType: "primary",
          desc: "A user opens the short link. LinkController receives the request and hashes the client IP with SHA-256 for GDPR privacy.",
          activeNodes: ["user", "ctrl"],
          activeEdges: ["user-ctrl"]
        },
        {
          title: "Step 2 — Database & expiry check (LinkService)",
          badge: "Existence + expiry check",
          badgeType: "primary",
          desc: "LinkService looks up 1001 in PostgreSQL and verifies that it exists and has not expired.",
          activeNodes: ["ctrl", "svc"],
          activeEdges: ["ctrl-svc"]
        },
        {
          title: "Step 3 — Immediate 307 Redirect + ClickLoggedEvent",
          badge: "307 Redirect immediately!",
          badgeType: "primary",
          desc: "The link is valid! LinkService returns 307 Temporary Redirect immediately (zero latency penalty) and publishes ClickLoggedEvent (plus LinkVisitedAnalyticsEvent for analytics) in the background.",
          activeNodes: ["svc", "analytics", "recorder"],
          activeEdges: ["svc-analytics", "svc-recorder"]
        },
        {
          title: "Step 4 — Capture & idempotent persistence (clicks)",
          badge: "Idempotent on eventId",
          badgeType: "primary",
          desc: "ClickRecorder (@ApplicationModuleListener) receives ClickLoggedEvent and calls RecordClickService, which checks eventId to prevent duplicates and persists the click into PostgreSQL.",
          activeNodes: ["recorder", "recsvc", "postgres"],
          activeEdges: ["rec-service", "service-pg"]
        },
        {
          title: "Step 5 — LiveClickEvent -> Transactional Outbox -> RabbitMQ",
          badge: "Ready for SSE Fan-Out",
          badgeType: "success",
          desc: "In the same DB transaction, RecordClickService publishes LiveClickEvent (with sourceReplica). Spring Modulith persists it in the Outbox (event_publication) and externalizes it to RabbitMQ's FanoutExchange.",
          successNodes: ["recsvc", "postgres", "rabbitmq"],
          successEdges: ["service-pg", "pg-rmq"]
        }
      ]
    },
    {
      label: "Expired Link (410)",
      steps: [
        {
          title: "Step 1 — Request arrives (GET /1001)",
          badge: "Feature 0006 · URL Expiration",
          badgeType: "primary",
          desc: "A user opens a short link whose expiresAt timestamp has already passed (Feature 0006).",
          activeNodes: ["user", "ctrl", "svc"],
          activeEdges: ["user-ctrl", "ctrl-svc"]
        },
        {
          title: "Step 2 — Rejected with 410 Gone — no click captured",
          badge: "No events emitted",
          badgeType: "error",
          desc: "LinkService rejects the redirect with HTTP 410 Gone (ProblemDetail). Neither ClickLoggedEvent nor LiveClickEvent is published, so no false clicks reach the DB or SSE stream.",
          errorNodes: ["svc", "expired"],
          dimNodes: ["analytics", "recorder", "recsvc", "postgres", "rabbitmq"],
          errorEdges: ["svc-expired"],
          dimEdges: ["svc-analytics", "svc-recorder", "rec-service", "service-pg", "pg-rmq"]
        }
      ]
    }
  ]
});
