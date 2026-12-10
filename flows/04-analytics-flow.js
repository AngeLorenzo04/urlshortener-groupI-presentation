registerFlow({
  id: "analytics-0008",
  tabLabel: "Analytics (0008)",
  title: "Feature 0008 — Analytics Read Model",
  subtitle: "links publishes domain events; analytics consumes them asynchronously and serves GET /api/stats/{hash}",
  feature: "Feature 0008 · Level 3",
  owner: "Alejandro",
  shortcut: "8",
  viewBox: "0 0 1060 296",

  nodes: [
    { id: "client", x: 14, y: 16, w: 166, h: 84, title: "Client", lines: ["POST /api/link", "GET /{hash}", "GET /api/stats/{hash}"] },
    { id: "controller", x: 206, y: 16, w: 168, h: 84, title: "LinkController", lines: ["create / redirect"] },
    { id: "links", x: 400, y: 16, w: 224, h: 84, title: "LinkService (links)", lines: ["@Transactional", "publish domain events"] },
    { id: "registry", x: 650, y: 16, w: 186, h: 84, title: "event_publication", lines: ["Modulith registry", "1 row per listener"] },
    { id: "listener", x: 862, y: 16, w: 184, h: 84, title: "LinkStatsListener", lines: ["@ApplicationModuleListener", "async · REQUIRES_NEW"] },

    { id: "statsctl", x: 206, y: 168, w: 168, h: 84, title: "AnalyticsController", lines: ["GET /api/stats/{hash}"] },
    { id: "service", x: 400, y: 168, w: 224, h: 84, title: "LinkStatsService", lines: ["onCreated · onClick", "onVisited · findByHash"] },
    { id: "store", x: 650, y: 168, w: 186, h: 84, title: "JpaLinkStatsStore", lines: ["processed dedup", "atomic upserts"] },
    { id: "db", x: 862, y: 168, w: 184, h: 84, title: "PostgreSQL", lines: ["link_stats", "unique_visitor", "click_window"] }
  ],

  edges: [
    { id: "client-controller", from: "client", to: "controller" },
    { id: "controller-links", from: "controller", to: "links" },
    { id: "links-registry", from: "links", to: "registry" },
    { id: "registry-listener", from: "registry", to: "listener" },
    { id: "listener-service", d: "M 954 100 L 954 134 L 512 134 L 512 168" },
    { id: "service-store", from: "service", to: "store" },
    { id: "store-db", from: "store", to: "db" },
    { id: "client-statsctl", d: "M 97 100 L 97 210 L 206 210" },
    { id: "statsctl-service", from: "statsctl", to: "service" }
  ],

  note: {
    x: 530,
    y: 282,
    text: "Level 3: the redirect returns before analytics writes; consumers deduplicate by eventId and use atomic upserts"
  },

  scenarios: [
    {
      label: "Create link (seed stats)",
      nodeOverrides: {
        client: { lines: ["POST /api/link"] },
        controller: { lines: ["create(url, expiresAt)"] },
        links: { lines: ["@Transactional", "validate + insert", "publish ShortUrlCreatedEvent"] },
        registry: { lines: ["1 row for analytics"] },
        listener: { lines: ["onCreated", "async · REQUIRES_NEW"] }
      },
      steps: [
        {
          title: "Step 1 — Create the short URL",
          badge: "links · TX-A",
          badgeType: "primary",
          desc: "POST /api/link validates the URL (0009), inserts short_url and publishes ShortUrlCreatedEvent inside the same transaction.",
          activeNodes: ["client", "controller", "links"],
          activeEdges: ["client-controller", "controller-links"]
        },
        {
          title: "Step 2 — Publication recorded",
          badge: "ShortUrlCreatedEvent",
          badgeType: "primary",
          desc: "Spring Modulith writes one event_publication row for the analytics listener. The listener itself does not run yet.",
          activeNodes: ["links", "registry"],
          activeEdges: ["links-registry"]
        },
        {
          title: "Step 3 — Listener after commit",
          badge: "onCreated · async",
          badgeType: "primary",
          desc: "After the publisher commits, LinkStatsListener.onCreated runs in another thread with its own REQUIRES_NEW transaction.",
          activeNodes: ["registry", "listener", "service"],
          activeEdges: ["registry-listener", "listener-service"]
        },
        {
          title: "Step 4 — Zeroed read model",
          badge: "link_stats = 0",
          badgeType: "success",
          desc: "insertIfAbsent creates the link_stats row with zero clicks. If this listener fails, the link still exists and the event is retried later.",
          successNodes: ["service", "store", "db"],
          successEdges: ["service-store", "store-db"]
        }
      ]
    },
    {
      label: "Click updates stats",
      nodeOverrides: {
        client: { lines: ["GET /{hash}", "GET /api/stats/{hash}"] },
        controller: { lines: ["redirect(hash)", "SHA-256 visitorToken"] },
        links: { lines: ["@Transactional", "publish ClickLoggedEvent", "publish LinkVisitedAnalyticsEvent"] },
        registry: { lines: ["ClickLogged → analytics", "ClickLogged → clicks", "LinkVisited → analytics"] },
        listener: { lines: ["onClick · onVisited", "async · REQUIRES_NEW"] }
      },
      steps: [
        {
          title: "Step 1 — Redirect first, analytics later",
          badge: "307 immediately",
          badgeType: "primary",
          desc: "Client sends GET /{hash}. LinkController.redirect hashes the visitor token and calls LinkService.redirect, which publishes ClickLoggedEvent and LinkVisitedAnalyticsEvent. The 307 is returned without waiting for analytics.",
          activeNodes: ["client", "controller", "links"],
          activeEdges: ["client-controller", "controller-links"]
        },
        {
          title: "Step 2 — Three publications in TX-A",
          badge: "ClickLogged ×2 + LinkVisited",
          badgeType: "primary",
          desc: "Modulith writes three event_publication rows: ClickLoggedEvent → clicks, ClickLoggedEvent → analytics and LinkVisitedAnalyticsEvent → analytics.",
          activeNodes: ["links", "registry"],
          activeEdges: ["links-registry"]
        },
        {
          title: "Step 3 — Two analytics listeners",
          badge: "onClick + onVisited",
          badgeType: "primary",
          desc: "LinkStatsListener listens for both analytics events: onClick consumes ClickLoggedEvent and onVisited consumes LinkVisitedAnalyticsEvent. Each one runs asynchronously with its own REQUIRES_NEW transaction.",
          activeNodes: ["registry", "listener", "service"],
          activeEdges: ["registry-listener", "listener-service"]
        },
        {
          title: "Step 4 — Dedup and atomic upserts",
          badge: "processed_click_event",
          badgeType: "primary",
          desc: "Each listener inserts its eventId into processed_click_event, then increments totalClicks, advances lastClick, upserts the visitor and inserts the 60-second window row.",
          activeNodes: ["service", "store", "db"],
          activeEdges: ["service-store", "store-db"]
        },
        {
          title: "Step 5 — Stats are served",
          badge: "GET /api/stats/{hash}",
          badgeType: "success",
          desc: "AnalyticsController reads link_stats, counts unique visitors and counts the click window from the last 60 seconds.",
          successNodes: ["client", "statsctl", "service", "store", "db"],
          successEdges: ["client-statsctl", "statsctl-service", "service-store", "store-db"]
        }
      ]
    },
    {
      label: "Retry is idempotent",
      nodeOverrides: {
        client: { lines: ["GET /{hash}"] },
        controller: { lines: ["redirect(hash)"] },
        links: { lines: ["events already committed", "same eventId re-delivered"] },
        registry: { lines: ["completion_date NULL", "republish on restart"] },
        listener: { lines: ["onClick · onVisited", "REQUIRES_NEW"] }
      },
      steps: [
        {
          title: "Step 1 — Same event is delivered again",
          badge: "at-least-once",
          badgeType: "primary",
          desc: "A crash between the listener commit and the completion mark can cause Modulith to republish the same event with the same eventId.",
          activeNodes: ["registry", "listener", "service"],
          activeEdges: ["registry-listener", "listener-service"]
        },
        {
          title: "Step 2 — Dedup gate",
          badge: "processed.existsById = true",
          badgeType: "primary",
          desc: "JpaLinkStatsStore checks processed_click_event before writing. If the eventId is already there, the listener returns without touching counters.",
          activeNodes: ["service", "store", "db"],
          activeEdges: ["service-store", "store-db"]
        },
        {
          title: "Step 3 — Counters stay stable",
          badge: "No double count",
          badgeType: "success",
          desc: "The read model is unchanged. Idempotency is what makes the at-least-once delivery safe.",
          successNodes: ["db"],
          successEdges: []
        }
      ]
    }
  ]
});
