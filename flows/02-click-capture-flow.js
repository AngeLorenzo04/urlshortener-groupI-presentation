registerFlow({
  id: "click-capture",
  tabLabel: "Click Capture",
  title: "Feature 0007 — Click Capture Pipeline",
  subtitle: "From HTTP redirect (GET /{hash}) in links to RabbitMQ fan-out via clicks & Spring Modulith outbox",
  feature: "Feature 0007",
  owner: "Angelo",
  viewBox: "0 0 760 218",

  nodes: [
    { id: "user", x: 8, y: 10, w: 94, h: 58, title: "User", lines: ["GET /1001"] },
    { id: "ctrl", x: 126, y: 10, w: 136, h: 58, title: "LinkController", lines: ["IP -> SHA-256"] },
    { id: "svc", x: 288, y: 8, w: 158, h: 64, title: "LinkService (links)", lines: ["DB + expiry check", "307 or 410 Gone"] },
    { id: "analytics", x: 494, y: 8, w: 258, h: 58, title: "analytics (0008 — parallel)", lines: ["ClickLogged + LinkVisitedEvent"] },
    { id: "expired", x: 8, y: 124, w: 140, h: 58, title: "410 Gone / 404", lines: ["Stop: no click"] },
    { id: "recorder", x: 172, y: 124, w: 134, h: 58, title: "ClickRecorder", lines: ["clicks · listener"] },
    { id: "recsvc", x: 328, y: 124, w: 142, h: 58, title: "RecordClickService", lines: ["Idempotency check"] },
    { id: "postgres", x: 492, y: 124, w: 136, h: 58, title: "Postgres + Outbox", lines: ["click + publication"] },
    { id: "rabbitmq", x: 648, y: 124, w: 104, h: 58, title: "RabbitMQ", lines: ["Fanout"] }
  ],

  edges: [
    { id: "user-ctrl", d: "M 102 38 L 126 38" },
    { id: "ctrl-svc", d: "M 262 38 L 288 38" },
    { id: "svc-analytics", d: "M 446 36 L 494 36" },
    { id: "svc-expired", d: "M 332 72 L 332 98 L 78 98 L 78 124" },
    { id: "svc-recorder", d: "M 384 72 L 384 98 L 239 98 L 239 124" },
    { id: "rec-service", d: "M 306 154 L 328 154" },
    { id: "service-pg", d: "M 470 154 L 492 154" },
    { id: "pg-rmq", d: "M 628 154 L 648 154" }
  ],

  note: {
    x: 380,
    y: 208,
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
