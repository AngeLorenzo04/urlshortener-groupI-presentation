# Group I — Interactive Architecture & Feature Flows

Zero-build, **100% offline-capable** interactive diagrams for the **Web Engineering 2026–2027** group project (`urlshortener-groupI`).

Works directly by opening `index.html` in any browser (`file://`) or hosted on GitHub Pages.

## Quick Start

1. Open `index.html` in your browser.
2. Switch between diagrams using the top navigation tabs or keys `1`–`9`.
3. Step through scenarios with `Prev` / `Next` / `Play` or keyboard shortcuts:
   - `←` / `→`: previous / next step
   - `Space`: play / pause auto-advance
   - `1`–`9`: jump to flow N
   - `8` / `9`: abren directamente los flows de 0008 y 0009 (`shortcut` explícito)
   - `6` / `7`: open URL Expiration and Google Safe Browsing
   - `G`: toggle coordinate grid (helpful when designing a new flow)
   - `F`: toggle fullscreen
   - `Dark Mode` button: switch between projector-friendly Light Mode and Dark Mode

## Included Flows

| # | File | Feature | Owner |
| --- | --- | --- | --- |
| 1 | `flows/01-all-features-architecture.js` | All Features (`0004`–`0009`) | Group I |
| 2 | `flows/02-click-capture-flow.js` | Feature `0007` (Click Capture) | Angelo |
| 3 | `flows/03-live-click-stream-flow.js` | Feature `0007` (Live Click Stream L4) | Angelo |
| 4 | `flows/04-analytics-flow.js` | Feature `0008` (Analytics Read Model, L3) | Alejandro |
| 5 | `flows/05-accessibility-flow.js` | Feature `0009` (URL Accessibility, L1) | Alejandro |
| 6 | `flows/06-url-expiration-flow.js` | Feature `0006` (URL Expiration, L3) | Group I |
| 7 | `flows/07-google-safe-browsing-flow.js` | Feature `0005` (Google Safe Browsing) | Group I |

## How to Add Your Feature Flow (3 Steps)

Each teammate can add an interactive diagram for their own feature (`0004`, `0005`, `0006`, `0008`, `0009`) without touching any engine or CSS code:

1. **Copy the template:**
   ```bash
   cp flows/_template.js flows/04-my-feature.js
   ```
2. **Edit `flows/04-my-feature.js`:**
   - Set a unique `id`, `tabLabel`, `title`, `subtitle`, `feature`, and `owner`.
   - Define your `nodes` (`x`, `y`, `w`, `h`, `title`, `lines`). Press **`G`** in the browser to display the 50px coordinate grid while positioning boxes.
   - Define your `edges` simply with `{ id, from, to }` — `engine.js` automatically draws clean straight arrows between node borders (or pass an explicit SVG `d` path for multi-bend routing).
   - Add one or more `scenarios`, highlighting `activeNodes`, `successNodes`, `errorNodes`, `dimNodes` and `activeEdges`, `successEdges`, `errorEdges`, `dimEdges` at each step.
3. **Register it in `index.html`:**
   Add one `<script>` line inside the `<!-- TEAM FLOWS -->` section:
   ```html
   <script src="flows/04-my-feature.js"></script>
   ```

### Optional Validation

If you have Node.js installed, run the validator before pushing to catch typos or missing node/edge IDs:

```bash
node scripts/validate-flows.js
```

## Publishing to GitHub & GitHub Pages

```bash
git remote add origin https://github.com/<your-org-or-user>/urlshortener-groupI-presentation.git
git push -u origin main
```

To share a live link with the team and class, enable **Settings → Pages → Deploy from a branch (`main` / `(root)`)**.
