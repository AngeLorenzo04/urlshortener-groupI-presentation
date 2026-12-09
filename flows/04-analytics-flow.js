registerFlow({
  id: "analytics-0008",
  tabLabel: "Analytics (0008)",
  title: "Feature 0008 — Analytics Read Model",
  subtitle: "links publishes domain events; analytics consumes them asynchronously and serves GET /api/stats/{hash}",
  feature: "Feature 0008 · Level 3",
  owner: "Alejandro",
  shortcut: "8",
  viewBox: "0 0 900 270",

  nodes: [
    { id: "client", x: 8, y: 10, w: 150, h: 76, title: "Client", lines: ["POST /api/link", "GET /{hash}", "GET /api/stats/{hash}"] },
    { id: "controller", x: 172, y: 10, w: 150, h: 58, title: "LinkController", lines: ["create / redirect"] },
    { id: "links", x: 354, y: 8, w: 164, h: 64, title: "LinkService (links)", lines: ["@Transactional", "publish domain events"] },
    { id: "registry", x: 550, y: 8, w: 164, h: 64, title: "event_publication", lines: ["Modulith registry", "1 row per listener"] },
    { id: "listener", x: 746, y: 8, w: 146, h: 64, title: "LinkStatsListener", lines: ["@ApplicationModuleListener", "async · REQUIRES_NEW"] },

    { id: "statsctl", x: 172, y: 154, w: 150, h: 64, title: "AnalyticsController", lines: ["GET /api/stats/{hash}"] },
    { id: "service", x: 354, y: 154, w: 164, h: 64, title: "LinkStatsService", lines: ["onCreated · onClick", "onVisited · findByHash"] },
    { id: "store", x: 550, y: 150, w: 176, h: 72, title: "JpaLinkStatsStore", lines: ["processed dedup", "atomic upserts"] },
    { id: "db", x: 758, y: 146, w: 134, h: 84, title: "PostgreSQL", lines: ["link_stats", "unique_visitor", "click_window"] }
  ],

  edges: [
    { id: "client-controller", from: "client", to: "controller" },
    { id: "controller-links", from: "controller", to: "links" },
    { id: "links-registry", from: "links", to: "registry" },
    { id: "registry-listener", from: "registry", to: "listener" },
    { id: "listener-service", from: "listener", to: "service" },
    { id: "service-store", from: "service", to: "store" },
    { id: "store-db", from: "store", to: "db" },
    { id: "client-statsctl", from: "client", to: "statsctl" },
    { id: "statsctl-service", from: "statsctl", to: "service" }
  ],

  note: {
    x: 450,
    y: 258,
    text: "Level 3: the redirect returns before analytics writes; consumers deduplicate by eventId and use atomic upserts"
  },

  scenarios: [
    {
      label: "Create link (seed stats)",
      nodeOverrides: {
        client: { h: 58, lines: ["POST /api/link"] },
        controller: { lines: ["create(url, expiresAt)"] },
        links: { h: 84, lines: ["@Transactional", "validate + insert", "publish ShortUrlCreatedEvent"] },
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
        client: { h: 76, lines: ["GET /{hash}", "GET /api/stats/{hash}"] },
        controller: { lines: ["redirect(hash)", "SHA-256 visitorToken"] },
        links: { h: 84, lines: ["@Transactional", "publish ClickLoggedEvent", "publish LinkVisitedAnalyticsEvent"] },
        registry: { h: 84, lines: ["ClickLogged → analytics", "ClickLogged → clicks", "LinkVisited → analytics"] },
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
        client: { h: 58, lines: ["GET /{hash}"] },
        controller: { lines: ["redirect(hash)"] },
        links: { h: 84, lines: ["events already committed", "same eventId re-delivered"] },
        registry: { h: 84, lines: ["completion_date NULL", "republish on restart"] },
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
