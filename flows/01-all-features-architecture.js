registerFlow({
  id: "all-features",
  tabLabel: "All Features",
  title: "Group I — How All 6 Grown Features Work Together",
  subtitle: "Closed Spring Modulith modules (links, clicks, analytics, streaming) communicating solely via domain events",
  feature: "All Features (0004–0009)",
  owner: "Group I",
  viewBox: "0 0 780 236",

  frames: [
    { x: 156, y: 8, w: 336, h: 110, label: "links module (bounded context)" }
  ],

  nodes: [
    { id: "clients", x: 8, y: 12, w: 124, h: 62, title: "Clients", lines: ["HTTP · CSV · SSE"] },
    { id: "nginx", x: 8, y: 112, w: 124, h: 88, title: "Nginx LB (:8080)", lines: ["app1 & app2", "SSE buffering off"] },
    { id: "entry", x: 166, y: 32, w: 100, h: 76, title: "0004 CSV", lines: ["POST /upload", "& /api/link"] },
    { id: "validation", x: 274, y: 32, w: 102, h: 76, title: "0009 + 0005", lines: ["Reachability", "Safe Browsing"] },
    { id: "expiry", x: 384, y: 32, w: 98, h: 76, title: "0006 Expiry", lines: ["410 Gone &", "ShedLock"] },
    { id: "clicks", x: 156, y: 138, w: 146, h: 72, title: "clicks module", lines: ["RecordClick", "Idempotent log"] },
    { id: "postgres", x: 324, y: 138, w: 168, h: 72, title: "PostgreSQL + Outbox", lines: ["links · clicks · stats", "shedlock · outbox"] },
    { id: "analytics", x: 520, y: 8, w: 252, h: 66, title: "analytics module (0008)", lines: ["GET /api/stats/{hash} · Read model", "SHA-256 unique visitors · 60s rate"] },
    { id: "rabbitmq", x: 520, y: 94, w: 122, h: 76, title: "RabbitMQ", lines: ["Fanout", "live-clicks"] },
    { id: "streaming", x: 654, y: 94, w: 118, h: 116, title: "0007 streaming", lines: ["SSE Fan-Out", "/api/streaming", "app1 & app2"] }
  ],

  edges: [
    { id: "clients-nginx", d: "M 54 74 L 54 112" },
    { id: "nginx-clients", d: "M 86 112 L 86 74" },
    { id: "nginx-links", d: "M 132 142 L 145 142 L 145 70 L 166 70" },
    { id: "nginx-expiry", d: "M 132 162 L 150 162 L 150 124 L 414 124 L 414 108" },
    { id: "entry-validation", d: "M 266 70 L 274 70" },
    { id: "validation-expiry", d: "M 376 70 L 384 70" },
    { id: "expiry-postgres", d: "M 454 108 L 454 138" },
    { id: "links-analytics", d: "M 492 40 L 520 40" },
    { id: "links-clicks", d: "M 402 108 L 402 126 L 229 126 L 229 138" },
    { id: "clicks-postgres", d: "M 302 174 L 324 174" },
    { id: "analytics-postgres", d: "M 554 74 L 554 84 L 505 84 L 505 154 L 492 154" },
    { id: "postgres-rabbitmq", d: "M 492 182 L 512 182 L 512 132 L 520 132" },
    { id: "rabbitmq-streaming", d: "M 642 132 L 654 132" },
    { id: "streaming-nginx", d: "M 713 210 L 713 226 L 70 226 L 70 200" }
  ],

  scenarios: [
    {
      label: "Create (0004+0009+0005+0006)",
      steps: [
        {
          title: "Step 1 — Entry (Single Link or Batch CSV)",
          badge: "0004 CSV Upload -> CreateShortUrl",
          badgeType: "primary",
          desc: "A client calls POST /api/link (with optional expiresAt from 0006) or uploads a CSV to POST /api/links/upload (0004), which processes each row via CreateShortUrl.",
          activeNodes: ["clients", "nginx", "entry"],
          activeEdges: ["clients-nginx", "nginx-links"]
        },
        {
          title: "Step 2 — Validation Pipeline (0009 -> 0005)",
          badge: "HEAD/GET + Safe Browsing",
          badgeType: "primary",
          desc: "Before storing, 0009 probes URL reachability (HEAD with GET fallback) and 0005 checks Google Safe Browsing API v4 (cached SAFE, fail-open if unavailable). Invalid or unsafe URLs return 400 ProblemDetail.",
          activeNodes: ["entry", "validation"],
          activeEdges: ["entry-validation"]
        },
        {
          title: "Step 3 — Persist in PostgreSQL",
          badge: "Base62 + optional expiresAt",
          badgeType: "primary",
          desc: "Valid URLs receive a Base62 code from short_url_seq and are saved in PostgreSQL with optional expiresAt (0006).",
          activeNodes: ["validation", "expiry", "postgres"],
          activeEdges: ["validation-expiry", "expiry-postgres"]
        },
        {
          title: "Step 4 — Seed Event -> analytics",
          badge: "ShortUrlCreatedEvent (+ CSVUploadedEvent)",
          badgeType: "success",
          desc: "links publishes ShortUrlCreatedEvent (and CSVUploadedEvent for batch uploads). analytics initializes a zeroed LinkStats read model row for 0008.",
          successNodes: ["expiry", "analytics", "postgres"],
          successEdges: ["links-analytics", "analytics-postgres"]
        }
      ]
    },
    {
      label: "Redirect (0006+0008+0007)",
      steps: [
        {
          title: "Step 1 — Expiry Guard & Privacy Hash",
          badge: "0006 + 0008 SHA-256",
          badgeType: "primary",
          desc: "On GET /{hash}, LinkController hashes the client IP with SHA-256 (visitorToken). LinkService checks 0006 expiry — expired links stop with 410 Gone (ProblemDetail) and emit no events.",
          activeNodes: ["clients", "nginx", "expiry", "postgres"],
          activeEdges: ["clients-nginx", "nginx-expiry", "expiry-postgres"]
        },
        {
          title: "Step 2 — 307 Redirect + Domain Events",
          badge: "307 immediately + async events",
          badgeType: "primary",
          desc: "For valid links, links immediately returns 307 Temporary Redirect and publishes LinkVisitedAnalyticsEvent (0008) and ClickLoggedEvent asynchronously.",
          activeNodes: ["expiry", "analytics", "clicks"],
          activeEdges: ["links-analytics", "links-clicks"]
        },
        {
          title: "Step 3 — Parallel Processing (analytics & clicks)",
          badge: "Read model + Outbox",
          badgeType: "primary",
          desc: "analytics (0008) updates totalClicks, uniqueVisitors, lastClick, and recentClickRate via atomic upserts. In parallel, clicks persists the click idempotently and writes LiveClickEvent to the Postgres Outbox.",
          activeNodes: ["analytics", "clicks", "postgres"],
          activeEdges: ["analytics-postgres", "clicks-postgres"]
        },
        {
          title: "Step 4 — Cross-Replica SSE Fan-Out (0007)",
          badge: "RabbitMQ Fanout -> app1 & app2",
          badgeType: "success",
          desc: "Spring Modulith externalizes LiveClickEvent to RabbitMQ FanoutExchange, delivering a copy to app1 and app2 so streaming (0007) pushes the click live via SSE through Nginx.",
          successNodes: ["postgres", "rabbitmq", "streaming", "nginx", "clients"],
          successEdges: ["postgres-rabbitmq", "rabbitmq-streaming", "streaming-nginx", "nginx-clients"]
        }
      ]
    },
    {
      label: "Expiry Sweep (0006 -> 0008)",
      steps: [
        {
          title: "Step 1 — Distributed Lock (ShedLock)",
          badge: "Single-leader execution",
          badgeType: "primary",
          desc: "On schedule, both app1 and app2 wake up, but ShedLock (shedlock table in Postgres) ensures only ONE replica runs the expiration sweep (0006).",
          activeNodes: ["expiry", "postgres"],
          dimNodes: ["entry", "validation", "clicks", "rabbitmq", "streaming"],
          activeEdges: ["expiry-postgres"]
        },
        {
          title: "Step 2 — Delete Expired & Emit Event",
          badge: "ShortUrlExpiredEvent",
          badgeType: "primary",
          desc: "DeleteExpiredShortUrlsService removes expired rows from links and publishes the new domain event ShortUrlExpiredEvent.",
          activeNodes: ["expiry", "postgres", "analytics"],
          dimNodes: ["entry", "validation", "clicks", "rabbitmq", "streaming"],
          activeEdges: ["expiry-postgres", "links-analytics"]
        },
        {
          title: "Step 3 — Sync Analytics Read Model",
          badge: "Preserves click history",
          badgeType: "success",
          desc: "analytics (0008) consumes ShortUrlExpiredEvent via @ApplicationModuleListener and records expiresAt while preserving historical click counters.",
          successNodes: ["analytics", "postgres"],
          dimNodes: ["entry", "validation", "clicks", "rabbitmq", "streaming"],
          successEdges: ["analytics-postgres"]
        }
      ]
    }
  ]
});
