# JobPilot

A job-application tracker that reads the job description and writes the resume bullets and cover letter for you.

**Live demo:** https://jobpilot-l6k6.onrender.com

![JobPilot — AI-tailored bullets and cover letter](docs/screenshot.png)

> Free-tier hosting: the first request after idle takes ~50 seconds to wake up.

## What it does

1. Add an application — company, role, link, and the full job description.
2. Click **Tailor with AI** — Gemini returns a fit summary, five resume bullets and a cover letter written against that specific JD, saved with the application.
3. Track status — `applied → interview → offer / rejected`.
4. Do all of it from an AI agent too, through the bundled MCP server.

## Architecture

```
React (Vite) ──/api──▶ Express ──▶ MongoDB Atlas
                          │
                          └──▶ Gemini API (tailoring)

MCP client ──stdio──▶ server/mcp.js ──▶ MongoDB Atlas
                          │
                          └──▶ Gemini API (tailor_application)
```

One Render web service: Express serves both the API and the built React app.

## Tech stack

- **Frontend:** React 19, Vite
- **Backend:** Node.js, Express 5, Mongoose
- **Database:** MongoDB Atlas
- **AI:** Google Gemini (`gemini-3.5-flash-lite`, with fallback models on 429/503)
- **Agent integration:** `@modelcontextprotocol/sdk` over stdio

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/applications` | List applications |
| POST | `/api/applications` | Create an application |
| PATCH | `/api/applications/:id` | Update status / fields |
| DELETE | `/api/applications/:id` | Delete |
| POST | `/api/applications/:id/tailor` | Generate tailored bullets + cover letter |

## MCP server

`server/mcp.js` exposes the tracker to any MCP client (Claude Desktop, MCP Inspector, etc.):

| Tool | What it does |
|---|---|
| `list_applications` | List every tracked application |
| `get_application` | Full detail, including tailored output |
| `add_application` | Add a job (with optional JD) |
| `update_status` | Move between applied / interview / offer / rejected |
| `tailor_application` | Run AI tailoring and save the result |

Run it:

```bash
cd server
node mcp.js
```

Use it from Claude Desktop (`%APPDATA%\Claude\claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "jobpilot": {
      "command": "node",
      "args": ["C:/Users/Manas Adke/jobpilot/server/mcp.js"]
    }
  }
}
```

## Local setup

```bash
git clone https://github.com/manas-adke04/jobpilot-.git
cd jobpilot

# backend
cd server
npm install
npm run dev          # http://localhost:5000

# frontend (second terminal)
cd client
npm install
npm run dev          # http://localhost:5173
```

`server/.env`:

```
MONGO_URI=mongodb+srv://...
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.5-flash-lite
PORT=5000
```

## Notes and limitations

- Single user — no auth yet, so every visitor shares the same tracker.
- Gemini free tier rate-limits bursts; the server retries the next model in the chain before giving up.
- Bullets are deliberately constrained to skills the candidate actually has, to avoid fabricated resume claims.

## Roadmap

See [IDEAS.md](IDEAS.md) — auth and per-user data, kanban view, analytics, deadline reminders.
