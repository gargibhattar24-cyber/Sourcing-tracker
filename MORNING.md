# Saturday plan (due 1:00 PM)

Done overnight: backend API, sample data, Claude MCP server (all tested), deploy config, README.

| Time | Do this |
|---|---|
| 6:30–7:00 | Wake up, eat. Unzip `sourcing-desk.zip`. |
| 7:00–8:00 | **Fix the design with Claude.** Tell it what you don't like about the dashboard (screenshots of apps you like help). |
| 8:00–9:30 | Claude builds `frontend/` (React) on the final design, connected to this API. You draft the write-up: problem → research → information architecture → screens → data model. |
| 9:30–10:15 | **Launch.** Push to GitHub → Render (API, uses `render.yaml`) → Vercel (frontend, root `frontend`, env `VITE_API_URL`). |
| 10:15–10:45 | **MCP.** `cd mcp && npm install`, add the config to Claude Desktop (README → "Connect it to Claude Desktop"), and try the prompts below. |
| 10:45–11:30 | Record the demo (script below). |
| 11:30–12:30 | Buffer and fixes. |
| 12:30 | Submit. |

## Demo script (about 3 minutes)

1. **Problem (20 s):** changes live in WhatsApp groups and Excel sheets, nobody knows what's agreed, and delays get found too late.
2. **Dashboard (40 s):** "Six orders need you today." PO-4512 is 6 days late because bulk fabric isn't in-house, and the factory is holding it. PO-4498 is waiting on the **brand**. Point out the status is calculated from TNA dates.
3. **Order detail (30 s):** open PO-4512 and show the timeline (TNA), its changes and its activity log.
4. **Change + acknowledgement (30 s):** PO-4530 has a quantity change the factory hasn't acknowledged for 31 h. Acknowledge it and the order moves back to on track.
5. **Claude + MCP (60 s), in Claude Desktop:**
   - "Give me my morning briefing"
   - "Import ~/…/sample-data/noida-tna-update.xlsx". Claude shows proposed lines and flags the unknown PO 7777.
   - "Apply D1 and D3 as the factory"
   - Refresh the dashboard to show the new change waiting for the brand.
6. **Close (20 s):** one source of truth, nothing changes without acknowledgement, and Claude turns messy inputs into clean, approved updates.
