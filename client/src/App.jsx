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
            <h2>{app.company} — {app.role}</h2>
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