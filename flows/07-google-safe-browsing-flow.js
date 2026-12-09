registerFlow({
  id: "google-safe-browsing-0005",
  tabLabel: "Safe Browsing (0005)",
  title: "Feature 0005 - Google Safe Browsing",
  subtitle: "Link creation checks Google Safe Browsing, caches safe results, and fails open when the service is unavailable",
  feature: "Feature 0005 | Weight 8",
  owner: "Group I",
  shortcut: "7",
  viewBox: "0 0 1100 330",

  nodes: [
    { id: "request", x: 10, y: 25, w: 150, h: 82, title: "Client / LinkController", lines: ["POST /api/link", "returns CompletableFuture", "maps unsafe to 400"] },
    { id: "asyncCreate", x: 190, y: 25, w: 160, h: 82, title: "AsyncLinkCreation", lines: ["@Async executor", "calls CreateShortUrl"] },
    { id: "linkService", x: 380, y: 25, w: 160, h: 82, title: "LinkService.create", lines: ["@Transactional", "URL validation then check"] },
    { id: "checker", x: 570, y: 25, w: 170, h: 82, title: "GoogleSafeBrowsingUrlChecker", lines: ["check(url)", "maps verdict to outcome"] },
    { id: "cache", x: 770, y: 25, w: 160, h: 82, title: "Safe result cache", lines: ["CachedSafeBrowsingLookup", "SAFE only; cleared every 5 min"] },
    { id: "google", x: 960, y: 25, w: 130, h: 82, title: "Google API v4", lines: ["threatMatches:find"] },

    { id: "unsafe", x: 570, y: 155, w: 170, h: 72, title: "UNSAFE", lines: ["UnsafeUrlException", "400 ProblemDetail"] },
    { id: "result", x: 770, y: 155, w: 160, h: 78, title: "Lookup result", lines: ["match: UNSAFE", "empty: SAFE", "failure: UNAVAILABLE"] },
    { id: "allowed", x: 770, y: 250, w: 160, h: 55, title: "SAFE / UNAVAILABLE", lines: ["continue creation", "unavailable is fail-open"] },
    { id: "created", x: 570, y: 250, w: 170, h: 55, title: "Link stored + 201", lines: ["short_url + CreatedEvent"] }
  ],

  edges: [
    { id: "request-async", from: "request", to: "asyncCreate" },
    { id: "async-service", from: "asyncCreate", to: "linkService" },
    { id: "service-checker", from: "linkService", to: "checker" },
    { id: "checker-cache", from: "checker", to: "cache" },
    { id: "cache-google", from: "cache", to: "google" },
    { id: "google-result", from: "google", to: "result" },
    { id: "cache-result", from: "cache", to: "result" },
    { id: "result-unsafe", from: "result", to: "unsafe" },
    { id: "result-allowed", from: "result", to: "allowed" },
    { id: "allowed-created", from: "allowed", to: "created" }
  ],

  note: {
    x: 500,
    y: 325,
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
