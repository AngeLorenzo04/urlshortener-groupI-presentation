registerFlow({
  id: "url-expiration-0006",
  tabLabel: "URL Expiration (0006)",
  title: "Feature 0006 - URL Expiration Sweep",
  subtitle: "A scheduled, ShedLock-protected sweep removes expired links and lets Analytics retain their expiry data",
  feature: "Feature 0006 | Weight 13",
  owner: "Group I",
  shortcut: "6",
  viewBox: "0 0 1000 280",

  nodes: [
    { id: "sweep", x: 10, y: 25, w: 160, h: 72, title: "ExpiredShortUrlSweep", lines: ["daily @Scheduled", "ShedLock"] },
    { id: "deleteService", x: 205, y: 25, w: 175, h: 72, title: "DeleteExpiredShortUrlsService", lines: ["transactional use case", "find -> publish -> delete"] },
    { id: "urlPersistence", x: 415, y: 25, w: 175, h: 72, title: "Short URL persistence", lines: ["JpaShortUrlStore + repository", "find expired / delete by hash"] },
    { id: "urlDb", x: 625, y: 25, w: 140, h: 72, title: "PostgreSQL", lines: ["short_url"] },

    { id: "event", x: 205, y: 155, w: 175, h: 72, title: "ShortUrlExpiredEvent", lines: ["hash + expiresAt", "Modulith publication"] },
    { id: "analytics", x: 415, y: 155, w: 175, h: 72, title: "Analytics event handling", lines: ["LinkStatsListener", "LinkStatsService.onExpired"] },
    { id: "statsPersistence", x: 625, y: 155, w: 175, h: 72, title: "Analytics persistence", lines: ["JpaLinkStatsStore + repository", "mark expiry in link_stats"] },
    { id: "statsDb", x: 835, y: 155, w: 140, h: 72, title: "PostgreSQL", lines: ["link_stats retained"] }
  ],

  edges: [
    { id: "sweep-service", from: "sweep", to: "deleteService" },
    { id: "service-persistence", from: "deleteService", to: "urlPersistence" },
    { id: "persistence-db", from: "urlPersistence", to: "urlDb" },
    { id: "service-event", from: "deleteService", to: "event" },
    { id: "event-analytics", from: "event", to: "analytics" },
    { id: "analytics-persistence", from: "analytics", to: "statsPersistence" },
    { id: "stats-persistence-db", from: "statsPersistence", to: "statsDb" }
  ],

  note: {
    x: 500,
    y: 270,
    text: "The event carries expiresAt so Analytics can retain it after the short_url row is deleted"
  },

  scenarios: [
    {
      label: "Daily expiration sweep",
      steps: [
        {
          title: "Step 1 - Schedule and lock",
          badge: "Daily at midnight",
          badgeType: "primary",
          desc: "ExpiredShortUrlSweep runs daily. ShedLock lets one replica perform the sweep while other replicas skip that invocation.",
          activeNodes: ["sweep", "deleteService"],
          activeEdges: ["sweep-service"]
        },
        {
          title: "Step 2 - Find expired links",
          badge: "expiresAt <= now",
          badgeType: "primary",
          desc: "DeleteExpiredShortUrlsService asks the persistence adapter for short URLs whose expiresAt is at or before the current time. Active and non-expiring URLs are not selected.",
          activeNodes: ["deleteService", "urlPersistence", "urlDb"],
          activeEdges: ["service-persistence", "persistence-db"]
        },
        {
          title: "Step 3 - Publish event and delete link",
          badge: "One transaction",
          badgeType: "primary",
          desc: "For each matching URL, the service publishes ShortUrlExpiredEvent with its hash and expiresAt, then deletes the short_url row.",
          activeNodes: ["deleteService", "urlPersistence", "urlDb", "event"],
          activeEdges: ["service-persistence", "persistence-db", "service-event"]
        },
        {
          title: "Step 4 - Analytics records expiry",
          badge: "After commit - async listener",
          badgeType: "success",
          desc: "After the transaction commits, Analytics handles the event and updates the link_stats record with expiresAt. The stats remain available after the short URL is removed.",
          successNodes: ["event", "analytics", "statsPersistence", "statsDb"],
          successEdges: ["event-analytics", "analytics-persistence", "stats-persistence-db"]
        }
      ]
    }
  ]
});
