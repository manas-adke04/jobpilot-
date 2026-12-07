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
The student's real skills: JavaScript, React, Node.js, Express, MongoDB, HTML, CSS, Git.
Company: ${company}
Role: ${role}
Job description:
${jdText}

Rules:
- Use only the skills listed above. Never invent tools, libraries, employers, metrics or years of experience.
- Bullets must describe plausible student project work, not enterprise achievements.

Return ONLY valid JSON with exactly this shape:
{
  "fitSummary": "2 sentences on how well the candidate fits, honest about gaps",
  "bullets": ["5 resume bullet points tailored to this job description, using only the listed skills"],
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
