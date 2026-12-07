# JobPilot — One-Day Build Guide

**Definition of done (this is the bar, nothing more):**
A live URL where anyone can: add a job application → paste a JD → click "Tailor with AI" → see tailored bullets + cover letter → change status → delete it. Plus an MCP server running on your laptop that can add/list applications, and a job added from it shows up on the live site.

Auth, analytics, reminders, drag-drop kanban = Day 2. Do not touch them today.

**Total time:** ~9–11 hours including breaks.

---

## Before you start (30–45 min)

### Install
- **Node.js LTS (22+)** — `node -v` and `npm -v` should print versions
- **VS Code**
- **Git** — `git --version`

### Accounts
1. **MongoDB Atlas** (free M0):
   - Sign up → create a **free M0 cluster** (region: Mumbai / closest)
   - **Database Access** → Add New Database User → simple username/password (no special characters in the password)
   - **Network Access** → Add IP Address → `0.0.0.0/0` (needed for Render later)
   - **Connect → Drivers** → copy the connection string
   - Add a database name before the `?`, e.g.:
     `mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/jobpilot?retryWrites=true&w=majority`
2. **Gemini API key** (free): aistudio.google.com → **Get API key** → create. Note the model name shown in the docs (default used below: `gemini-3.5-flash`).
3. **GitHub** account.

### Golden rules
1. Commit at every ✅ checkpoint: `git add -A && git commit -m "..."`
2. Two terminals: one in `server/` (`npm run dev`), one in `client/` (`npm run dev`).
3. Never commit `.env`. Create `.gitignore` before your first commit.
4. Test the API before the UI. Test the UI before deploying. Deploy before MCP.
5. Stuck 20+ minutes? Paste the **exact** error into an AI chat. Don't restart the project.
6. Type the code yourself — you must be able to explain every line in an interview.
7. Anything you think of adding today goes into `IDEAS.md`, not the codebase.

---

## Phase 0 — Project setup (15 min)

```powershell
cd "C:\Users\Manas Adke"
mkdir jobpilot
cd jobpilot
git init
```

Create `.gitignore` in `jobpilot/`:

```
node_modules/
.env
client/dist/
```

Create `IDEAS.md` (empty file is fine — one bullet per idea as they come).

```powershell
git add -A
git commit -m "chore: project setup"
```

---

## Phase 1 — Backend skeleton (45–60 min)

```powershell
mkdir server
cd server
npm init -y
npm i express mongoose cors dotenv
npm i -D nodemon
```

Open `server/package.json` and set `"type": "module"` plus scripts:

```json
{
  "name": "jobpilot-server",
  "type": "module",
  "scripts": {
    "dev": "nodemon index.js",
    "start": "node index.js"
  }
}
```

Create `server/.env`:

```
MONGO_URI=mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/jobpilot?retryWrites=true&w=majority
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-3.5-flash
PORT=5000
```

Create `server/index.js`:

```js
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import applicationsRouter from "./routes/applications.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.use("/api/applications", applicationsRouter);

// Serve the React build in production (same origin = simple deploy)
const clientDist = path.join(__dirname, "../client/dist");
app.use(express.static(clientDist));
app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api")) return next();
  res.sendFile(path.join(clientDist, "index.html"));
});

const PORT = process.env.PORT || 5000;

await mongoose.connect(process.env.MONGO_URI);
console.log("MongoDB connected");

app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
```

> `routes/applications.js` doesn't exist yet — create an empty placeholder (`export default ...`) or move to Phase 2 before starting the server. Easiest: create the real one in Phase 2 and start the server then.

### ✅ Checkpoint
`npm run dev` → open `http://localhost:5000/api/health` → `{"ok":true}` and "MongoDB connected" in the terminal.

Commit.

---

## Phase 2 — Model + CRUD API (1.5–2 h)

Create `server/models/Application.js`:

```js
import mongoose from "mongoose";

const applicationSchema = new mongoose.Schema(
  {
    company: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    link: { type: String, default: "" },
    jdText: { type: String, default: "" },
    status: {
      type: String,
      enum: ["applied", "interview", "offer", "rejected"],
      default: "applied",
    },
    tailored: {
      fitSummary: String,
      bullets: [String],
      coverLetter: String,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Application", applicationSchema);
```

Create `server/services/aiService.js` — placeholder for now, so the routes file works:

```js
export async function tailorApplication() {
  throw new Error("AI not implemented yet");
}
```

Create `server/routes/applications.js`:

```js
import { Router } from "express";
import Application from "../models/Application.js";
import { tailorApplication } from "../services/aiService.js";

const router = Router();

// List all
router.get("/", async (req, res) => {
  const apps = await Application.find().sort({ createdAt: -1 });
  res.json(apps);
});

// Create
router.post("/", async (req, res) => {
  try {
    const app = await Application.create(req.body);
    res.status(201).json(app);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Update (status or anything)
router.patch("/:id", async (req, res) => {
  const app = await Application.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
  });
  if (!app) return res.status(404).json({ error: "Not found" });
  res.json(app);
});

// Delete
router.delete("/:id", async (req, res) => {
  await Application.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// Tailor with AI (Phase 4)
router.post("/:id/tailor", async (req, res) => {
  try {
    const app = await Application.findById(req.params.id);
    if (!app) return res.status(404).json({ error: "Not found" });
    if (!app.jdText) return res.status(400).json({ error: "Add a job description first" });

    app.tailored = await tailorApplication(app);
    await app.save();
    res.json(app);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "AI tailoring failed. Try again." });
  }
});

export default router;
```

### ✅ Checkpoint
With the server running, test the API (PowerShell):

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/applications `
  -ContentType "application/json" `
  -Body '{"company":"Test Co","role":"Frontend Intern","jdText":"React and Node required"}'
```

Then open `http://localhost:5000/api/applications` in the browser → you should see the job JSON. Delete the test record from MongoDB Atlas later.

Commit.

---

## Phase 3 — React frontend (2–3 h)

From `jobpilot/`:

```powershell
npm create vite@latest client -- --template react
cd client
npm i
```

Edit `client/vite.config.js` so `/api` calls are proxied to the backend (avoids CORS pain):

```js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": "http://localhost:5000",
    },
  },
});
```

Replace `client/src/index.css` with:

```css
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, sans-serif;
  background: #0f1115;
  color: #e6e6e6;
}
```

Replace `client/src/App.css` with:

```css
.app { max-width: 820px; margin: 0 auto; padding: 24px; }
.card {
  background: #171a21;
  border: 1px solid #262b36;
  border-radius: 10px;
  padding: 16px;
  margin-bottom: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
input, textarea, select {
  padding: 10px;
  border-radius: 8px;
  border: 1px solid #2c3340;
  background: #0f1115;
  color: inherit;
  font: inherit;
}
button {
  padding: 10px 14px;
  border-radius: 8px;
  border: 0;
  background: #4f8cff;
  color: white;
  font-weight: 600;
  cursor: pointer;
}
button:disabled { opacity: 0.5; cursor: not-allowed; }
.error { color: #ff6b6b; }
.tailored { border-top: 1px solid #2c3340; padding-top: 10px; }
```

Replace `client/src/App.jsx`:

```jsx
import { useEffect, useState } from "react";
import "./App.css";

const emptyForm = { company: "", role: "", link: "", jdText: "" };
const statuses = ["applied", "interview", "offer", "rejected"];

export default function App() {
  const [apps, setApps] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loadingId, setLoadingId] = useState(null);
  const [error, setError] = useState("");

  async function loadApps() {
    const res = await fetch("/api/applications");
    setApps(await res.json());
  }

  useEffect(() => {
    loadApps();
  }, []);

  async function addApp(e) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (!res.ok) {
      setError("Could not save. Check the fields.");
      return;
    }
    setForm(emptyForm);
    loadApps();
  }

  async function updateStatus(id, status) {
    await fetch(`/api/applications/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    loadApps();
  }

  async function removeApp(id) {
    await fetch(`/api/applications/${id}`, { method: "DELETE" });
    loadApps();
  }

  async function tailor(app) {
    setError("");
    setLoadingId(app._id);
    const res = await fetch(`/api/applications/${app._id}/tailor`, { method: "POST" });
    setLoadingId(null);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || "AI request failed");
      return;
    }
    loadApps();
  }

  return (
    <main className="app">
      <h1>JobPilot</h1>
      {error && <p className="error">{error}</p>}

      <form onSubmit={addApp} className="card">
        <input
          placeholder="Company"
          value={form.company}
          onChange={(e) => setForm({ ...form, company: e.target.value })}
          required
        />
        <input
          placeholder="Role"
          value={form.role}
          onChange={(e) => setForm({ ...form, role: e.target.value })}
          required
        />
        <input
          placeholder="Job link (optional)"
          value={form.link}
          onChange={(e) => setForm({ ...form, link: e.target.value })}
        />
        <textarea
          placeholder="Paste the job description here..."
          rows={5}
          value={form.jdText}
          onChange={(e) => setForm({ ...form, jdText: e.target.value })}
        />
        <button type="submit">Add application</button>
      </form>

      <section>
        {apps.map((app) => (
          <article key={app._id} className="card">
            <h2>
              {app.company} — {app.role}
            </h2>
            <div>
              <select
                value={app.status}
                onChange={(e) => updateStatus(app._id, e.target.value)}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>{" "}
              <button onClick={() => removeApp(app._id)}>Delete</button>{" "}
              <button
                onClick={() => tailor(app)}
                disabled={loadingId === app._id || !app.jdText}
              >
                {loadingId === app._id ? "Tailoring..." : "Tailor with AI"}
              </button>
            </div>

            {app.tailored?.fitSummary && (
              <div className="tailored">
                <p><strong>Fit:</strong> {app.tailored.fitSummary}</p>
                <ul>
                  {app.tailored.bullets.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
                <p>{app.tailored.coverLetter}</p>
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
```

### ✅ Checkpoint
With **both** terminals running (`server`: `npm run dev`, `client`: `npm run dev`) → open `http://localhost:5173` → add a job → it appears in the list → refresh the page → it's still there.

Commit.

---

## Phase 4 — AI tailoring (1.5–2 h)

Replace `server/services/aiService.js`:

```js
const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_MODELS = ["gemini-flash-lite-latest", "gemini-3.6-flash"];
const TIMEOUT_MS = 25000;

async function callGemini(model, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const body = await response.text();
      const err = new Error(`Gemini ${model} ${response.status}: ${body.slice(0, 300)}`);
      err.status = response.status;
      throw err;
    }

    const data = await response.json();
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!raw) throw new Error(`Empty AI response from ${model}`);
    return raw;
  } finally {
    clearTimeout(timer);
  }
}

export async function tailorApplication({ company, role, jdText }) {
  const prompt = `You are helping a final-year web development student apply for a job.
Company: ${company}
Role: ${role}
Job description:
${jdText}

Return ONLY valid JSON with exactly this shape:
{
  "fitSummary": "2 sentences on how well the candidate fits, honest about gaps",
  "bullets": ["5 resume bullet points tailored to this job description, using only React/Node/Express/MongoDB skills"],
  "coverLetter": "a 120-150 word cover letter, no placeholders like [your name]"
}`;

  const primary = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const models = [primary, ...FALLBACK_MODELS.filter((m) => m !== primary)];

  let raw;
  let lastError;
  for (const model of models) {
    try {
      raw = await callGemini(model, prompt);
      break;
    } catch (err) {
      lastError = err;
      const retryable = !err.status || err.status === 429 || err.status >= 500;
      console.error(`Gemini ${model} failed (${err.status || err.name}): ${err.message.slice(0, 120)}`);
      if (!retryable) break;
    }
  }
  if (!raw) throw lastError || new Error("No AI model responded");

  const cleaned = raw.trim().replace(/^```json\s*/i, "").replace(/```$/, "");
  const parsed = JSON.parse(cleaned);

  return {
    fitSummary: String(parsed.fitSummary || ""),
    bullets: Array.isArray(parsed.bullets) ? parsed.bullets.map(String).slice(0, 6) : [],
    coverLetter: String(parsed.coverLetter || ""),
  };
}
```

Restart the server (nodemon should do it automatically).

### ✅ Checkpoint
Open the app → add a real job with a real JD → click **Tailor with AI** → bullets and cover letter appear → refresh → still there.

If you get `404 model not found`, copy the current model name from AI Studio docs into `GEMINI_MODEL` in `.env`. If `429`/`503`, the model is rate-limited or busy — the code automatically retries the next model in the chain; if all fail, wait a minute and try again.

Commit.

---

## Phase 5 — Deploy (1–1.5 h)

1. Push to GitHub:

```powershell
cd "C:\Users\Manas Adke\jobpilot"
git add -A
git commit -m "feat: JobPilot core with AI tailoring"
git remote add origin https://github.com/YOUR_USERNAME/jobpilot.git
git branch -M main
git push -u origin main
```

2. **Atlas → Network Access → + Add IP Address → `0.0.0.0/0`** (Render's IPs change, so the whole range is needed; it's a dev project, revisit before storing anything real).
3. **Render** → New → **Blueprint** → connect the repo (picks up `render.yaml`), or New → **Web Service** with:
   - **Build Command:** `npm --prefix server install && npm --prefix client install --include=dev && npm run build --prefix client`
   - **Start Command:** `node server/index.js`
   - **Root Directory:** leave empty
   - **Note:** `--include=dev` is required — Render sets `NODE_ENV=production`, which makes `npm install` skip devDependencies like `vite`, and the build then fails with `vite: not found`.
4. **Environment variables** (Blueprint asks for the two marked `sync: false`): `MONGO_URI`, `GEMINI_API_KEY`. `GEMINI_MODEL` and `NODE_ENV` come from `render.yaml`.
5. Deploy. Render auto-detects `PORT`, which you already handle.

### ✅ Checkpoint
Open the Render URL → add a job → tailor it → works exactly like local.

> Render free tier sleeps after inactivity — first load can take ~50 seconds. That's normal.

Commit/push any fixes.

---

## Phase 6 — MCP server (1 h, only after deploy works)

```powershell
cd "C:\Users\Manas Adke\jobpilot\server"
npm i @modelcontextprotocol/sdk zod
```

Create `server/mcp.js`:

```js
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import Application from "./models/Application.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

await mongoose.connect(process.env.MONGO_URI);

const server = new McpServer({ name: "jobpilot", version: "1.0.0" });

server.registerTool(
  "list_applications",
  {
    title: "List job applications",
    description: "List all job applications with company, role and status",
  },
  async () => {
    const apps = await Application.find().sort({ createdAt: -1 }).lean();
    const text = apps.length
      ? apps.map((a) => `- ${a.company} — ${a.role} [${a.status}] (id: ${a._id})`).join("\n")
      : "No applications yet.";
    return { content: [{ type: "text", text }] };
  }
);

server.registerTool(
  "add_application",
  {
    title: "Add job application",
    description: "Add a new job application to the tracker",
    inputSchema: {
      company: z.string().min(1),
      role: z.string().min(1),
      link: z.string().optional(),
      jdText: z.string().optional(),
    },
  },
  async ({ company, role, link, jdText }) => {
    const app = await Application.create({ company, role, link, jdText });
    return {
      content: [
        { type: "text", text: `Added: ${app.company} — ${app.role} (id: ${app._id})` },
      ],
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("JobPilot MCP server running");
```

**Critical:** in this file use only `console.error` for logs, never `console.log`. Writing to stdout breaks the MCP protocol.

The committed `server/mcp.js` follows the same pattern but exposes five tools: `list_applications`, `get_application`, `add_application`, `update_status`, `tailor_application` (the last one reuses `tailorApplication` from the service layer).

If `zod` causes a schema error, downgrade: `npm i zod@3`.

Test with the MCP Inspector:

```powershell
cd "C:\Users\Manas Adke\jobpilot\server"
npx @modelcontextprotocol/inspector node mcp.js
```

In the Inspector UI (opens in your browser): list tools → run `add_application` with a test company → then refresh your **deployed app** and see the job there.

Optional — use it from Claude Desktop. `%APPDATA%\Claude\claude_desktop_config.json`:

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

Restart Claude Desktop, then say: *"Add an application for Razorpay — Frontend Intern."*

### ✅ Checkpoint
A job added from the MCP Inspector/Claude appears on your deployed website. That's the wow demo.

Commit.

---

## Phase 7 — README + demo (45 min)

1. `README.md` at root:
   - One-liner: what it is and why (you use it for your own job hunt)
   - Live demo link
   - Screenshot/GIF of the flow
   - Architecture: React → Express API → MongoDB; Express → Gemini; MCP server → same MongoDB
   - Local setup steps
   - MCP config snippet
2. Record a **90-second demo**: add job → tailor → open Claude/Inspector → add a job → refresh website → it's there.
3. Pin the repo on GitHub. Add the live link to your resume/LinkedIn.

---

## If you're behind schedule

- **Hour 6 and AI isn't working?** Skip MCP for today. Ship the deployed core.
- **Hour 7 and deploy is failing?** Go back to the Render logs, fix env vars first. Everything else waits.
- **Hour 8 and UI looks rough?** Fine. Ship it. Rough-but-working beats pretty-but-local.
- **Never cut:** the AI tailoring and the deploy. Those are the demo.

---

## Day 2 backlog (put these in IDEAS.md, not in today's code)

- Auth (JWT) + per-user data
- Drag-and-drop kanban
- Analytics: response rate, interview conversion
- Deadline reminders
- Resume upload + parsing
- Streaming AI responses
- Vector search over past JDs
- More MCP tools (`tailor_application`, `update_status`)

---

## Common errors and fixes

| Error | Fix |
|---|---|
| `MongoServerError: bad auth` | Wrong password in URI, or special characters. Use a simple password. |
| `querySrv ENOTFOUND` | Typo in the connection string. Re-copy from Atlas. |
| CORS error in browser | Call `/api/...` (relative), not `http://localhost:5000/...`; keep the Vite proxy. |
| Gemini `404 model not found` | Model name changed. Copy the current one from AI Studio into `GEMINI_MODEL`. |
| Gemini `429` | Free-tier limit. Wait 60s and retry. |
| `EADDRINUSE :5000` | Another process uses the port. Close the old terminal or change `PORT`. |
| MCP server disconnects immediately | You used `console.log` in `mcp.js`, or `.env` wasn't found (must load from the script's folder). |
| Render app crashes on start | Check env vars are set in Render, and the Start Command is `node server/index.js`. |
| Render first load ~50s | Free tier cold start. Normal. |

---

## Final checklist

- [ ] Live URL works end-to-end (add → tailor → status → delete)
- [ ] `.env` not in the repo
- [ ] README has live link + screenshot + setup
- [ ] MCP server adds a job that shows on the live site
- [ ] 90-second demo recorded
- [ ] Repo pinned, link on resume
