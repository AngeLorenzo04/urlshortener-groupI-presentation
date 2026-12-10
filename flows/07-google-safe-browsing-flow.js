registerFlow({
  id: "google-safe-browsing-0005",
  tabLabel: "Safe Browsing (0005)",
  title: "Feature 0005 - Google Safe Browsing",
  subtitle: "Link creation checks Google Safe Browsing, caches safe results, and fails open when the service is unavailable",
  feature: "Feature 0005 | Weight 8",
  owner: "Group I",
  shortcut: "7",
  viewBox: "0 0 1140 316",

  nodes: [
    { id: "request", x: 12, y: 16, w: 176, h: 86, title: "Client / LinkController", lines: ["POST /api/link", "returns CompletableFuture", "maps unsafe to 400"] },
    { id: "asyncCreate", x: 208, y: 16, w: 150, h: 86, title: "AsyncLinkCreation", lines: ["@Async executor", "calls CreateShortUrl"] },
    { id: "linkService", x: 378, y: 16, w: 168, h: 86, title: "LinkService.create", lines: ["@Transactional", "URL validation then check"] },
    { id: "checker", x: 566, y: 16, w: 210, h: 86, title: "GoogleSafeBrowsingUrlChecker", lines: ["check(url)", "maps verdict to outcome"] },
    { id: "cache", x: 796, y: 16, w: 190, h: 86, title: "Safe result cache", lines: ["CachedSafeBrowsingLookup", "SAFE only; cleared every 5 min"] },
    { id: "google", x: 1006, y: 16, w: 122, h: 86, title: "Google API v4", lines: ["threatMatches:find"] },

    { id: "unsafe", x: 12, y: 160, w: 176, h: 86, title: "UNSAFE", lines: ["UnsafeUrlException", "400 ProblemDetail"] },
    { id: "created", x: 378, y: 160, w: 184, h: 86, title: "Link stored + 201", lines: ["short_url + CreatedEvent"] },
    { id: "allowed", x: 604, y: 160, w: 204, h: 86, title: "SAFE / UNAVAILABLE", lines: ["continue creation", "unavailable is fail-open"] },
    { id: "result", x: 850, y: 160, w: 278, h: 86, title: "Lookup result", lines: ["match: UNSAFE", "empty: SAFE", "failure: UNAVAILABLE"] }
  ],

  edges: [
    { id: "request-async", from: "request", to: "asyncCreate" },
    { id: "async-service", from: "asyncCreate", to: "linkService" },
    { id: "service-checker", from: "linkService", to: "checker" },
    { id: "checker-cache", from: "checker", to: "cache" },
    { id: "cache-google", from: "cache", to: "google" },
    { id: "google-result", d: "M 1067 102 L 1067 160" },
    { id: "cache-result", d: "M 918 102 L 918 160" },
    { id: "result-unsafe", d: "M 989 246 L 989 272 L 100 272 L 100 246" },
    { id: "result-allowed", d: "M 850 203 L 808 203" },
    { id: "allowed-created", d: "M 604 203 L 562 203" }
  ],

  note: {
    x: 570,
    y: 300,
    text: "MVC releases its request thread; the @Async worker still waits for Google's response before creation completes"
  },

  scenarios: [
    {
      label: "Safe URL -> stored",
      steps: [
        {
          title: "Step 1 - Link creation starts the check",
          badge: "POST /api/link",
          badgeType: "primary",
          desc: "LinkController returns a CompletableFuture. AsyncLinkCreation runs the existing CreateShortUrl use case on Spring's async executor; the HTTP request stays open for its final response.",
          activeNodes: ["request", "asyncCreate", "linkService"],
          activeEdges: ["request-async", "async-service"]
        },
        {
          title: "Step 2 - Check the safe-result cache",
          badge: "@Cacheable",
          badgeType: "primary",
          desc: "LinkService validates the URL, then the checker consults CachedSafeBrowsingLookup. A cached SAFE verdict is reused; on a cache miss the worker calls Google. The cache is cleared every five minutes.",
          activeNodes: ["checker", "cache", "google"],
          activeEdges: ["checker-cache", "cache-google"]
        },
        {
          title: "Step 3 - No threat match",
          badge: "SAFE",
          badgeType: "success",
          desc: "An empty matches array means SAFE. This result is cached, and LinkService continues creating the short URL.",
          successNodes: ["google", "result", "cache", "allowed"],
          successEdges: ["google-result", "result-allowed"]
        },
        {
          title: "Step 4 - Store and return the link",
          badge: "201 Created",
          badgeType: "success",
          desc: "LinkService inserts the short URL, publishes ShortUrlCreatedEvent, and the controller returns the new short link.",
          successNodes: ["allowed", "created"],
          successEdges: ["allowed-created"]
        }
      ]
    },
    {
      label: "Unsafe URL -> 400",
      steps: [
        {
          title: "Step 1 - Google finds a threat match",
          badge: "UNSAFE",
          badgeType: "error",
          desc: "A non-empty matches array is UNSAFE. Unsafe results are not cached, and the async operation completes with UnsafeUrlException.",
          errorNodes: ["checker", "cache", "google", "result"],
          errorEdges: ["checker-cache", "cache-google", "google-result"]
        },
        {
          title: "Step 2 - Reject without storing",
          badge: "400 ProblemDetail",
          badgeType: "error",
          desc: "The checker throws UnsafeUrlException. LinkController returns 400, and LinkService never inserts the short URL or publishes ShortUrlCreatedEvent.",
          errorNodes: ["result", "unsafe", "request"],
          errorEdges: ["result-unsafe"]
        }
      ]
    },
    {
      label: "Google unavailable -> fail open",
      steps: [
        {
          title: "Step 1 - Lookup is unavailable",
          badge: "UNAVAILABLE",
          badgeType: "primary",
          desc: "A blank API key, non-200 response, network error, interrupted request, or unreadable response becomes UNAVAILABLE. The async worker returns normally, and unavailable results are not cached.",
          activeNodes: ["checker", "result", "allowed"],
          activeEdges: ["result-allowed"]
        },
        {
          title: "Step 2 - Creation continues",
          badge: "Fail-open",
          badgeType: "success",
          desc: "For UNAVAILABLE, the checker returns normally. LinkService continues to store the URL, publish ShortUrlCreatedEvent, and return 201.",
          successNodes: ["result", "allowed", "created"],
          successEdges: ["result-allowed", "allowed-created"]
        }
      ]
    }
  ]
});
