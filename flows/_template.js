/**
 * TEMPLATE — Copy this file to `flows/04-your-feature.js`, edit it,
 * and add `<script src="flows/04-your-feature.js"></script>` in `index.html`.
 *
 * Tip: Press `G` in the browser to toggle the coordinate grid while placing nodes!
 * Tip: Edges only need `{ id, from, to }` — `engine.js` auto-routes straight arrows!
 */
registerFlow({
  // Unique slug (used in URL hash, e.g. index.html#my-feature)
  id: "my-feature",

  // Short label shown on the top navigation button
  tabLabel: "My Feature",

  // Main slide title and subtitle
  title: "Feature 000X — Your Feature Name",
  subtitle: "Short one-line description of what this flow demonstrates",

  // Metadata pills shown above the title
  feature: "Feature 000X",
  owner: "Your Name",

  // SVG canvas size (760x220 works well for most diagrams)
  viewBox: "0 0 760 220",

  // Optional dashed module boxes behind nodes:
  // frames: [{ x: 220, y: 10, w: 320, h: 120, label: "links module" }],

  // Boxes on the diagram
  nodes: [
    { id: "client", x: 30, y: 70, w: 140, h: 64, title: "Client", lines: ["POST /api/..."] },
    { id: "service", x: 290, y: 70, w: 180, h: 64, title: "MyService", lines: ["Core logic"] },
    { id: "db", x: 580, y: 70, w: 140, h: 64, title: "PostgreSQL", lines: ["Persists state"] }
  ],

  // Arrows between nodes: use { id, from, to } for automatic straight arrows
  // (or provide an explicit SVG path `d: "M x1 y1 L x2 y2"` for multi-bend arrows)
  edges: [
    { id: "client-service", from: "client", to: "service" },
    { id: "service-db", from: "service", to: "db" }
  ],

  // Optional bottom caption inside the SVG
  note: {
    x: 380,
    y: 198,
    text: "Optional summary note displayed at the bottom of the diagram"
  },

  // One or more interactive scenarios (buttons above the diagram)
  scenarios: [
    {
      label: "Happy Path",
      steps: [
        {
          title: "Step 1 — Client sends request",
          badge: "HTTP Request",
          badgeType: "primary", // "primary" | "success" | "error"
          desc: "Explain what happens in plain English during Step 1.",
          activeNodes: ["client", "service"],
          activeEdges: ["client-service"]
        },
        {
          title: "Step 2 — Persisted & completed",
          badge: "200 / 201 OK",
          badgeType: "success",
          desc: "Explain the final outcome and side effects.",
          successNodes: ["service", "db"],
          successEdges: ["service-db"]
          // You can also use: errorNodes, dimNodes, errorEdges, dimEdges
        }
      ]
    }
  ]
});
