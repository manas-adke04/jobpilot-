export async function tailorApplication({ company, role, jdText }) {
  const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash";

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

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${process.env.GEMINI_API_KEY}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json" },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Gemini ${response.status}: ${body.slice(0, 300)}`);
  }

  const data = await response.json();
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) throw new Error("Empty AI response");

  const cleaned = raw.trim().replace(/^```json\s*/i, "").replace(/```$/, "");
  const parsed = JSON.parse(cleaned);

  return {
    fitSummary: String(parsed.fitSummary || ""),
    bullets: Array.isArray(parsed.bullets) ? parsed.bullets.map(String).slice(0, 6) : [],
    coverLetter: String(parsed.coverLetter || ""),
  };
}