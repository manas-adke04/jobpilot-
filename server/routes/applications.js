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
    const busy = err.status === 429 || err.status === 503;
    res.status(busy ? 503 : 500).json({
      error: busy
        ? "AI is busy or rate-limited right now. Try again in a minute."
        : "AI tailoring failed. Try again.",
      ...(process.env.NODE_ENV !== "production" && { detail: err.message }),
    });
  }
});

export default router;