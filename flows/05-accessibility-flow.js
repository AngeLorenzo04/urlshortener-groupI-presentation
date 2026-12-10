registerFlow({
  id: "accessibility-0009",
  tabLabel: "Validation (0009)",
  title: "Feature 0009 — URL Accessibility Validation",
  subtitle: "Synchronous validation at creation: syntax, HEAD/GET reachability, timeouts and 400 ProblemDetail",
  feature: "Feature 0009 · Level 1",
  owner: "Alejandro",
  shortcut: "9",
  viewBox: "0 0 1050 310",

  nodes: [
    { id: "client", x: 14, y: 24, w: 132, h: 68, title: "Client", lines: ["POST /api/link"] },
    { id: "controller", x: 174, y: 24, w: 168, h: 68, title: "LinkController", lines: ["create(url, expiresAt)", "@ExceptionHandler"] },
    { id: "service", x: 370, y: 24, w: 176, h: 68, title: "LinkService.create", lines: ["@Transactional", "trim + require"] },
    { id: "validator", x: 574, y: 12, w: 268, h: 128, title: "HttpUrlAccessibilityValidator", lines: ["1. syntax http/https + host", "2. HEAD: accept 2xx/3xx", "3. 405/501/403 → retry GET", "4. GET: accept 2xx/3xx", "timeouts: 2 s / 3 s"] },
    { id: "target", x: 870, y: 24, w: 164, h: 84, title: "Target server", lines: ["HEAD / GET", "2xx / 3xx OK", "else → fail"] },

    { id: "error", x: 174, y: 186, w: 168, h: 76, title: "400 ProblemDetail", lines: ["Invalid URL", "Not Reachable"] },
    { id: "db", x: 370, y: 186, w: 176, h: 78, title: "PostgreSQL", lines: ["short_url", "event_publication"] },
    { id: "event", x: 578, y: 186, w: 198, h: 82, title: "ShortUrlCreatedEvent", lines: ["published by links", "delivered after commit"] },
    { id: "analytics", x: 822, y: 186, w: 188, h: 82, title: "LinkStatsListener", lines: ["analytics · onCreated", "inserts link_stats"] }
  ],

  edges: [
    { id: "client-controller", from: "client", to: "controller" },
    { id: "controller-service", from: "controller", to: "service" },
    { id: "service-validator", from: "service", to: "validator" },
    { id: "validator-target", from: "validator", to: "target" },
    { id: "service-error", d: "M 418 92 L 418 148 L 258 148 L 258 186" },
    { id: "service-db", d: "M 458 92 L 458 186" },
    { id: "service-event", d: "M 498 92 L 498 160 L 677 160 L 677 186" },
    { id: "event-analytics", from: "event", to: "analytics" }
  ],

  note: {
    x: 525,
    y: 296,
    text: "Level 1: the POST waits for the external probe; timeouts bound the wait but do not free the request thread"
  },

  scenarios: [
    {
      label: "Valid URL → 201",
      steps: [
        {
          title: "Step 1 — Create request",
          badge: "POST /api/link",
          badgeType: "primary",
          desc: "The controller receives url and optional expiresAt and calls LinkService.create through the CreateShortUrl port.",
          activeNodes: ["client", "controller", "service"],
          activeEdges: ["client-controller", "controller-service"]
        },
        {
          title: "Step 2 — Syntax first",
          badge: "Apache Commons URLValidator",
          badgeType: "primary",
          desc: "Only http/https with a host are accepted. A malformed URL would stop here, without any network call.",
          activeNodes: ["service", "validator"],
          activeEdges: ["service-validator"]
        },
        {
          title: "Step 3 — Reachability probe",
          badge: "HEAD · 2xx/3xx",
          badgeType: "primary",
          desc: "HttpClient sends HEAD with a 2s connect timeout and a 3s request timeout. A 2xx or 3xx status means the target is reachable.",
          activeNodes: ["validator", "target"],
          activeEdges: ["validator-target"]
        },
        {
          title: "Step 4 — Persist and publish",
          badge: "201 Created",
          badgeType: "success",
          desc: "LinkService inserts short_url and publishes ShortUrlCreatedEvent in TX-A; Modulith records the publication for the analytics listener. The controller returns 201 with the Location header.",
          successNodes: ["service", "db", "event"],
          successEdges: ["service-db", "service-event"]
        },
        {
          title: "Step 5 — Analytics seed (after commit)",
          badge: "ShortUrlCreatedEvent",
          badgeType: "success",
          desc: "After the commit, LinkStatsListener.onCreated consumes ShortUrlCreatedEvent in the analytics module and inserts the zeroed link_stats row.",
          successNodes: ["event", "analytics"],
          successEdges: ["event-analytics"]
        }
      ]
    },
    {
      label: "Invalid syntax → 400",
      steps: [
        {
          title: "Step 1 — Request reaches the service",
          badge: "No network yet",
          badgeType: "primary",
          desc: "The request is accepted and LinkService starts the transaction. The validator has not called the target yet.",
          activeNodes: ["client", "controller", "service"],
          activeEdges: ["client-controller", "controller-service"]
        },
        {
          title: "Step 2 — Syntax rejected",
          badge: "InvalidUrlException",
          badgeType: "error",
          desc: "A non-http scheme or a malformed URL fails the syntax check. The target is never contacted.",
          errorNodes: ["service", "validator"],
          errorEdges: ["service-validator"],
          dimNodes: ["target", "db", "event", "analytics"],
          dimEdges: ["service-db", "service-event", "event-analytics"]
        },
        {
          title: "Step 3 — 400 ProblemDetail",
          badge: "TX rollback",
          badgeType: "error",
          desc: "The exception rolls back TX-A and the controller returns 400 with title Invalid URL. Nothing is stored and no event is published.",
          errorNodes: ["service", "error"],
          errorEdges: ["service-error"],
          dimNodes: ["db", "event", "analytics"],
          dimEdges: ["service-db", "service-event", "event-analytics"]
        }
      ]
    },
    {
      label: "Dead URL → 400",
      steps: [
        {
          title: "Step 1 — Valid syntax, unreachable target",
          badge: "HEAD probe",
          badgeType: "primary",
          desc: "The URL is syntactically valid, so the validator sends HEAD to the target.",
          activeNodes: ["service", "validator", "target"],
          activeEdges: ["service-validator", "validator-target"]
        },
        {
          title: "Step 2 — 404 / 500 response",
          badge: "UrlNotReachableException",
          badgeType: "error",
          desc: "A status outside 2xx/3xx (for example 404 or 500) is a failed probe. There is no retry with GET for these codes.",
          errorNodes: ["validator", "target"],
          errorEdges: ["validator-target"],
          dimNodes: ["db", "event", "analytics"],
          dimEdges: ["service-db", "service-event", "event-analytics"]
        },
        {
          title: "Step 3 — 400 and rollback",
          badge: "targetUrl + reason",
          badgeType: "error",
          desc: "The controller returns 400 URL Not Reachable with targetUrl and reason properties. The short link is not stored.",
          errorNodes: ["service", "error"],
          errorEdges: ["service-error"],
          dimNodes: ["db", "event", "analytics"],
          dimEdges: ["service-db", "service-event", "event-analytics"]
        }
      ]
    },
    {
      label: "HEAD 405 → GET fallback",
      steps: [
        {
          title: "Step 1 — HEAD is not allowed",
          badge: "405 / 501 / 403",
          badgeType: "primary",
          desc: "Some servers reject HEAD. The validator detects 405, 501 or 403 and prepares a GET probe.",
          activeNodes: ["validator", "target"],
          activeEdges: ["validator-target"]
        },
        {
          title: "Step 2 — GET fallback succeeds",
          badge: "GET · 200",
          badgeType: "primary",
          desc: "The GET probe returns 200, so the fallback succeeds. GET errors or timeouts would still reject the URL.",
          activeNodes: ["validator", "target"],
          activeEdges: ["validator-target"]
        },
        {
          title: "Step 3 — Same 201 path",
          badge: "Accepted",
          badgeType: "success",
          desc: "The URL is stored, ShortUrlCreatedEvent is published and Modulith records the analytics publication, exactly as in the valid-URL scenario.",
          successNodes: ["service", "db", "event"],
          successEdges: ["service-db", "service-event"]
        }
      ]
    },
    {
      label: "Timeout → 400",
      steps: [
        {
          title: "Step 1 — Target does not answer",
          badge: "Connect 2s · Request 3s",
          badgeType: "primary",
          desc: "The probe is bounded by a 2-second connect timeout and a 3-second request timeout.",
          activeNodes: ["validator", "target"],
          activeEdges: ["validator-target"]
        },
        {
          title: "Step 2 — Probe fails",
          badge: "Timeout / IOException",
          badgeType: "error",
          desc: "A timeout, DNS failure or IO error becomes a failed probe. The fallback does not turn it into a success.",
          errorNodes: ["validator", "target"],
          errorEdges: ["validator-target"],
          dimNodes: ["db", "event", "analytics"],
          dimEdges: ["service-db", "service-event", "event-analytics"]
        },
        {
          title: "Step 3 — 400 after the wait",
          badge: "URL Not Reachable",
          badgeType: "error",
          desc: "The request thread was blocked during the probe; it now returns 400. This synchronous wait is why 0009 is Level 1.",
          errorNodes: ["service", "error"],
          errorEdges: ["service-error"],
          dimNodes: ["db", "event", "analytics"],
          dimEdges: ["service-db", "service-event", "event-analytics"]
        }
      ]
    }
  ]
});
