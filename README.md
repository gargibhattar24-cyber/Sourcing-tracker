# Sourcing Desk

One place for brands, sourcing teams and factories to track apparel orders, instead of WhatsApp groups and scattered Excel sheets.

Order status is **calculated** from each order's time-and-action (TNA) calendar, so nobody has to type "delayed". Every change (quantity, colour, ex-factory date, price, tech pack) is a tracked record that the other side has to **acknowledge**. A **Claude MCP server** lets Claude read the dashboard, turn messy Excel sheets or WhatsApp messages into proposed changes, and apply them once a person approves.

```
sourcing-desk/
├── backend/        Node + Express API, sample data, business rules
├── mcp/            Claude MCP server (stdio) that talks to the API
├── frontend/       React app (Home, Orders, Order detail, Changes, Approvals, Scorecards, Import)
├── sample-data/    A messy factory Excel sheet for the import demo
└── render.yaml     One-click deploy config for the API
```

## Run it locally

Requires Node 18 or newer.

```bash
cd frontend && npm install && npm run build   # builds the app into frontend/dist
cd ../backend && npm install && npm start     # app + API on http://localhost:4000
```

Open http://localhost:4000 for the app, or http://localhost:4000/api for every endpoint. For frontend development with hot reload, run `npm run dev` in `frontend/`. It proxies `/api` to the backend on port 4000.

The sample data (40 orders, 3 brands, 4 factories) is regenerated around **today's date** every time the server starts. The demo therefore always shows live delays, today's production starts and pending changes. `POST /api/reset` restores it.

## How status is worked out

Each order gets a 14-step TNA calendar (lab dip → fit → fabric in-house → PP sample → cutting → sewing → inspections → ex-factory). Steps marked critical are the ones whose delay pushes the ex-factory date.

| Status | Rule |
|---|---|
| **Delayed** | A critical-path milestone is past its due date and not done |
| **At risk** | A non-critical milestone is overdue, a change has gone 24 h+ without acknowledgement, an inspection failed, or a submitted approval is due within 7 days |
| **On track** | None of the above |
| **Shipped** | Ex-factory milestone has an actual date |

Each problem records **who is holding it** (brand, factory or sourcing), so factories aren't blamed for approvals the brand hasn't given.

**KPIs:** OTIF (shipped by the agreed ex-factory date, within ±5% of quantity), average change-acknowledgement time, TNA on-time %, first-time-right samples, inspection pass rate and capacity loading. Brand-side metrics cover late changes, approval turnaround and delays caused by the brand.

## Change workflow

`raised` → `acknowledged` (by the **other** side, optionally with impact) → `applied` or `rejected`

Applying an ex-factory change shifts every open TNA milestone by the same number of days. Changes are never deleted.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/dashboard?brand=&factory=` | Today strip, needs-action list, next 14 days, recent changes, KPIs |
| GET | `/api/orders?status=&brand=&factory=&search=` | Orders with calculated health |
| GET | `/api/orders/:idOrPo` | One order: TNA, changes, approvals, inspections, shipment, activity |
| GET/POST | `/api/changes` | List / raise change requests |
| PATCH | `/api/changes/:id` | `{action: acknowledge \| apply \| reject, side, by}` |
| GET/PATCH | `/api/approvals[/:id]` | Pending samples / approve or reject |
| PATCH | `/api/milestones/:id` | `{actual}` or `{revised}` |
| GET | `/api/factories`, `/api/brands` | Scorecards |
| POST | `/api/import/preview` | Upload `.xlsx`/`.csv` (field `file`) or `{rows}` → proposed changes, nothing written |
| POST | `/api/import/apply` | `{diffs, side, by}` → approved lines become change requests |

The importer recognises the column names factories actually use, such as `PO No.`, `Ex-Fty`, `XF date`, `Order Qty`, `Colour/Color`, `Fabric In-house` and `PCD`. It finds the header row even when there are title rows above it, and it handles dates like `05/03/2027`, `28-Feb-27` or Excel serial numbers.

## Claude MCP server

The MCP server has 13 tools and 1 prompt:

- `get_dashboard`, `list_orders`, `get_order`
- `list_changes`, `raise_change`, `respond_to_change`
- `update_milestone`
- `list_pending_approvals`, `decide_approval`
- `factory_scorecards`
- `preview_import` (rows Claude pulled out of pasted text or a WhatsApp message), `preview_import_file` (reads an Excel/CSV file on your computer), `apply_import`
- The `morning_briefing` prompt

Claude never writes imported data directly. It previews the changes, the person approves specific lines, and only those are applied.

The same tools are available in two ways:

- **Public (remote):** the deployed app serves them at `https://<your-app>.onrender.com/mcp` (Streamable HTTP, no login). `preview_import_file` is left out there because it reads files on the user's own computer, so the public server has 12 tools.
- **Local (stdio):** `mcp/src/index.js`, for Claude Desktop, with all 13 tools.

The tools are defined once in `mcp/src/tools.js`. `mcp/src/http.js` is the HTTP transport mounted by the backend, and `backend/package.json` installs the `mcp/` dependencies on `npm install` (postinstall) so Render picks them up.

### Connect the public server to Claude

1. In Claude, open Settings → Connectors → **Add custom connector**.
2. Name it "Sourcing Desk" and set the URL to `https://sourcing-desk-ang3.onrender.com/mcp`. Leave authentication empty.
3. Enable the connector in a chat from the tools menu and try the prompts below.

The public server has no login and uses seeded demo data, which resets whenever the service restarts (`RESEED_ON_START=true`).

### Connect the local server to Claude Desktop

1. `cd mcp && npm install`
2. Open Claude Desktop → Settings → Developer → Edit Config. Paste the block from `mcp/claude_desktop_config.example.json` and fix two things:
   - the absolute path to `mcp/src/index.js`
   - `SOURCING_API_URL`: `http://localhost:4000` locally, or your Render URL
3. Restart Claude Desktop. "sourcing-desk" should appear under the tools (🔨) icon.

Try:
- "Give me my morning briefing"
- "Which orders are delayed and who is holding them?"
- "Import ~/sourcing-desk/sample-data/noida-tna-update.xlsx" → approve D1 and D3
- "Acknowledge change C6 as the brand"

## Deploy

**One service on Render (free).** The backend serves both the app and the API, so there is a single URL.

1. Push this folder to a new GitHub repo.
2. In Render choose New → Blueprint and pick the repo. It reads `render.yaml`, builds the frontend, and starts the server.
3. After 3–5 minutes you'll get a URL like `https://sourcing-desk.onrender.com`.

Free instances sleep after about 15 minutes of no traffic, so open the URL once, about a minute before you demo.

## Data model

Brand · Factory (capacity, certificates) · Style (tech pack version) · Order (PO line: colour, sizes, qty, FOB, original and current ex-factory) · TNA milestone (planned / revised / actual, owner, critical) · Change · Approval (type, round, who must act) · Inspection (inline / final AQL) · Shipment · Activity log.

Storage is a JSON file behind `store.js`. Every read and write goes through that one module, so moving to Postgres later doesn't touch the API or the MCP server.
