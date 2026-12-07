import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import Application from "./models/Application.js";
import { tailorApplication } from "./services/aiService.js";

// stdout is reserved for the MCP protocol — log only to stderr in this file.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

await mongoose.connect(process.env.MONGO_URI);
console.error("MCP connected to MongoDB");

const STATUSES = ["applied", "interview", "offer", "rejected"];

const ok = (text) => ({ content: [{ type: "text", text }] });
const fail = (text) => ({ content: [{ type: "text", text }], isError: true });

function summarize(app) {
  const lines = [
    `${app.company} — ${app.role} [${app.status}]`,
    `id: ${app._id}`,
  ];
  if (app.link) lines.push(`link: ${app.link}`);
  if (app.tailored?.fitSummary) {
    lines.push(`fit: ${app.tailored.fitSummary}`);
    lines.push("bullets:");
    lines.push(...app.tailored.bullets.map((b) => `  - ${b}`));
    lines.push(`cover letter: ${app.tailored.coverLetter}`);
  }
  return lines.join("\n");
}

const server = new McpServer({ name: "jobpilot", version: "1.0.0" });

server.registerTool(
  "list_applications",
  {
    title: "List job applications",
    description: "List every tracked job application with its status and id.",
  },
  async () => {
    const apps = await Application.find().sort({ createdAt: -1 }).lean();
    if (!apps.length) return ok("No applications yet.");
    return ok(
      apps
        .map((a) => `- ${a.company} — ${a.role} [${a.status}] (id: ${a._id})`)
        .join("\n")
    );
  }
);

server.registerTool(
  "get_application",
  {
    title: "Get one application",
    description: "Show full details of an application, including AI-tailored bullets and cover letter.",
    inputSchema: { id: z.string().describe("Application id") },
  },
  async ({ id }) => {
    try {
      const app = await Application.findById(id).lean();
      if (!app) return fail(`No application with id ${id}`);
      return ok(summarize(app));
    } catch (err) {
      return fail(`Lookup failed: ${err.message}`);
    }
  }
);

server.registerTool(
  "add_application",
  {
    title: "Add job application",
    description: "Add a new job application to the tracker. Paste the job description to enable AI tailoring later.",
    inputSchema: {
      company: z.string().min(1).describe("Company name"),
      role: z.string().min(1).describe("Job title"),
      link: z.string().optional().describe("Job posting URL"),
      jdText: z.string().optional().describe("Full job description text"),
    },
  },
  async ({ company, role, link, jdText }) => {
    try {
      const app = await Application.create({ company, role, link, jdText });
      return ok(`Added: ${app.company} — ${app.role} (id: ${app._id})`);
    } catch (err) {
      return fail(`Could not add: ${err.message}`);
    }
  }
);

server.registerTool(
  "update_status",
  {
    title: "Update application status",
    description: "Move an application to applied, interview, offer or rejected.",
    inputSchema: {
      id: z.string().describe("Application id"),
      status: z.enum(STATUSES).describe("New status"),
    },
  },
  async ({ id, status }) => {
    try {
      const app = await Application.findByIdAndUpdate(id, { status }, { new: true });
      if (!app) return fail(`No application with id ${id}`);
      return ok(`${app.company} — ${app.role} is now [${app.status}]`);
    } catch (err) {
      return fail(`Update failed: ${err.message}`);
    }
  }
);

server.registerTool(
  "tailor_application",
  {
    title: "Tailor with AI",
    description: "Generate tailored resume bullets, a fit summary and a cover letter from the stored job description, then save them.",
    inputSchema: { id: z.string().describe("Application id") },
  },
  async ({ id }) => {
    try {
      const app = await Application.findById(id);
      if (!app) return fail(`No application with id ${id}`);
      if (!app.jdText) return fail("This application has no job description saved.");

      app.tailored = await tailorApplication(app);
      await app.save();
      return ok(`Tailored for ${app.company} — ${app.role}\n\n${summarize(app)}`);
    } catch (err) {
      return fail(`AI tailoring failed: ${err.message}`);
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error("JobPilot MCP server running on stdio");
