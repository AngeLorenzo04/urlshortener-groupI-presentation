registerFlow({
  id: "csv-upload",
  tabLabel: "CSV Upload",
  title: "Feature 0004 — CSV Upload",
  subtitle: "Shorten each CSV URL independently and return an annotated CSV",
  feature: "Feature 0004",
  owner: "links",
  viewBox: "0 0 980 420",

  frames: [
    { x: 420, y: 30, w: 230, h: 150, label: "links module — batch" },
    { x: 680, y: 30, w: 270, h: 260, label: "links module — create each URL" },
    { x: 20, y: 190, w: 620, h: 115, label: "per successful row" }
  ],

  nodes: [
    { id: "client", x: 30, y: 65, w: 145, h: 68, title: "Client", lines: ["multipart/form-data", "file = CSV"] },
    { id: "controller", x: 220, y: 65, w: 170, h: 68, title: "LinkCSVController", lines: ["POST /api/links/upload"] },
    { id: "csv-service", x: 450, y: 65, w: 180, h: 78, title: "LinkCSVService", lines: ["Parse + process rows", "Build result CSV"] },
    { id: "link-service", x: 710, y: 65, w: 190, h: 68, title: "LinkService", lines: ["CreateShortUrl port"] },
    { id: "validator", x: 710, y: 205, w: 190, h: 68, title: "URL checks", lines: ["Syntax + reachability", "Safe Browsing"] },
    { id: "database", x: 450, y: 205, w: 170, h: 68, title: "PostgreSQL", lines: ["Persist ShortUrl"] },
    { id: "created-event", x: 220, y: 205, w: 180, h: 68, title: "ShortUrlCreatedEvent", lines: ["Published per success"] },
    { id: "analytics", x: 30, y: 205, w: 145, h: 68, title: "Analytics", lines: ["LinkStatsListener"] },
    { id: "result", x: 450, y: 330, w: 190, h: 68, title: "Output CSV", lines: ["Original columns +", "shortUrl + status"] },
    { id: "upload-event", x: 710, y: 330, w: 220, h: 68, title: "CSVUploadedEvent", lines: ["One summary after batch", "No consumer shown"] }
  ],

  edges: [
    { id: "upload", from: "client", to: "controller" },
    { id: "invoke-batch", from: "controller", to: "csv-service" },
    { id: "create-each-url", from: "csv-service", to: "link-service" },
    { id: "validate", from: "link-service", to: "validator" },
    { id: "persist", from: "validator", to: "database" },
    { id: "publish-created", from: "database", to: "created-event" },
    { id: "consume-created", from: "created-event", to: "analytics" },
    { id: "write-result", from: "csv-service", to: "result" },
    { id: "publish-summary", from: "csv-service", to: "upload-event" }
  ],

  note: {
    x: 490,
    y: 414,
    text: "Each successful row is persisted and emits ShortUrlCreatedEvent; the completed response is a downloadable CSV."
  },

  scenarios: [
    {
      label: "Successful upload",
      steps: [
        {
          title: "Step 1 — Upload CSV",
          badge: "POST /api/links/upload",
          badgeType: "primary",
          desc: "The client sends a multipart/form-data request with the CSV in the file field. The controller delegates to LinkCSVService.",
          activeNodes: ["client", "controller", "csv-service"],
          activeEdges: ["upload", "invoke-batch"]
        },
        {
          title: "Step 2 — Parse and shorten each row",
          badge: "RFC 4180",
          badgeType: "primary",
          desc: "Commons CSV reads the header and records. For each row, the service trims its url value and calls CreateShortUrl, implemented by LinkService.",
          activeNodes: ["csv-service", "link-service"],
          activeEdges: ["create-each-url"]
        },
        {
          title: "Step 3 — Validate, persist, and publish",
          badge: "Per successful row",
          badgeType: "success",
          desc: "LinkService validates the URL, checks it with Safe Browsing, persists the ShortUrl, and publishes ShortUrlCreatedEvent. Analytics consumes that event through LinkStatsListener.",
          successNodes: ["validator", "database", "created-event", "analytics"],
          successEdges: ["validate", "persist", "publish-created", "consume-created"]
        },
        {
          title: "Step 4 — Return results and batch summary",
          badge: "text/csv",
          badgeType: "success",
          desc: "The service appends shortUrl and CREATED to successful rows, publishes one CSVUploadedEvent with row totals, and returns CSV bytes. The controller responds with a downloadable shortened-links.csv.",
          successNodes: ["csv-service", "result", "upload-event", "controller", "client"],
          successEdges: ["write-result", "publish-summary"]
        }
      ]
    },
    {
      label: "Row-level failure",
      steps: [
        {
          title: "Step 1 — A URL fails a handled check",
          badge: "Invalid / unreachable",
          badgeType: "error",
          desc: "InvalidUrlException and UrlNotReachableException are caught for that row. The output keeps its original values, leaves shortUrl empty, and marks status as ERROR.",
          errorNodes: ["link-service", "validator"],
          errorEdges: ["validate"]
        },
        {
          title: "Step 2 — Continue and finish the batch",
          badge: "Next row processed",
          badgeType: "success",
          desc: "Handled row failures do not stop later rows. Once parsing finishes, the service returns the output CSV and publishes CSVUploadedEvent with successful and failed counts.",
          successNodes: ["csv-service", "result", "upload-event"],
          successEdges: ["write-result", "publish-summary"]
        }
      ]
    },
    {
      label: "Request-level failure",
      steps: [
        {
          title: "Step 1 — CSV has no url header",
          badge: "Request error",
          badgeType: "error",
          desc: "The service requires a url column before processing records. If it is missing, processing fails before the result CSV or CSVUploadedEvent is produced.",
          errorNodes: ["controller", "csv-service"],
          errorEdges: ["invoke-batch"]
        },
        {
          title: "Step 2 — Some exceptions are not row-handled",
          badge: "Important limitation",
          badgeType: "error",
          desc: "UnsafeUrlException and other unexpected failures are not among the two exceptions caught per row; they currently propagate and can abort the upload instead of producing an ERROR row.",
          errorNodes: ["link-service", "validator", "csv-service"],
          errorEdges: ["create-each-url", "validate"]
        }
      ]
    }
  ]
});
