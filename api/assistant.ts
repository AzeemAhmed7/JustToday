type Request = { method?: string; body?: unknown }
type Response = { status: (code: number) => Response; json: (payload: Record<string, unknown>) => unknown }

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST to ask a study question.' })
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) return res.status(503).json({ error: 'Gemini is not configured. Add GEMINI_API_KEY to this Vercel project and redeploy.' })
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body as any
    const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 5000) : ''
    if (!question) return res.status(400).json({ error: 'Type or dictate a study question first.' })
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`
    const result = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'You are a kind, accurate study tutor for a high-school student. Explain concepts clearly, use age-appropriate language, show steps for problem solving, and encourage learning rather than simply giving unexplained answers. Stay focused on education.' }] },
        contents: [{ role: 'user', parts: [{ text: question }] }],
        generationConfig: { temperature: 0.5, maxOutputTokens: 1200 },
      }),
    })
    const data = await result.json() as any
    if (!result.ok) {
      const message = String(data?.error?.message || '')
      console.error('Gemini assistant request failed:', result.status, message)
      if (result.status === 401 || message.toLowerCase().includes('api key not valid')) return res.status(502).json({ error: 'Gemini rejected the key configured in Vercel. Replace GEMINI_API_KEY with a valid Google AI Studio key, then redeploy.' })
      if (result.status === 429) return res.status(502).json({ error: 'Gemini quota or rate limit reached. Try again later.' })
      return res.status(502).json({ error: `Gemini could not answer (${result.status}). ${message || 'Please try again.'}` })
    }
    const answer = data?.candidates?.[0]?.content?.parts?.map((part: any) => part.text || '').join('').trim()
    if (!answer) return res.status(502).json({ error: 'Gemini returned an empty answer. Please try again.' })
    return res.status(200).json({ answer })
  } catch (error) {
    console.error('Study assistant failed:', error)
    return res.status(500).json({ error: 'The study assistant had a server error. Please try again.' })
  }
}
