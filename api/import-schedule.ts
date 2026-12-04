type Request = { method?: string; body?: unknown }
type Response = { status: (code: number) => Response; json: (payload: Record<string, unknown>) => unknown }
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST to import a timetable.' })
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) return res.status(503).json({ error: 'AI extraction is not configured. Add GEMINI_API_KEY to Vercel or use manual entry.' })
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body as any
    const data = typeof body?.data === 'string' ? body.data : ''
    const mimeType = String(body?.mimeType || '')
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'].includes(mimeType)) return res.status(400).json({ error: 'Use a JPEG, PNG, WebP, HEIC photo, or PDF.' })
    if (!data || data.length > 5_800_000) return res.status(413).json({ error: 'Choose a file under 4 MB. Manual entry is also available.' })
    const prompt = `Read this school timetable, diary page, or exam notice. Extract only details clearly visible; never guess. Normalize weekday to ${days.join(', ')}; time to 24h HH:MM or empty string if unclear. Dates only in ISO YYYY-MM-DD when unambiguous including year; otherwise null. Extract weekly rows (day, time, subject, chapter or room) and exams (exam name, date, subject, exact chapter names). Return only JSON: {"timetable":[{"day":"Monday","time":"09:00","subject":"Physics","chapter":"Chapter 2"}],"exams":[{"name":"Unit test","date":"2026-12-20","subject":"Physics","chapters":["Motion"]}],"notes":"Uncertain details to verify, or empty string"}. Use empty arrays if not present; state if the file is unreadable.`
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`
    const result = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }, { inline_data: { mime_type: mimeType, data } }] }], generationConfig: { responseMimeType: 'application/json', temperature: .1, maxOutputTokens: 5000 } }) })
    const payload = await result.json() as any
    if (!result.ok) {
      const message = String(payload?.error?.message || '')
      console.error('Gemini timetable extraction failed:', result.status, message)
      if (result.status === 401 || message.toLowerCase().includes('api key not valid')) return res.status(502).json({ error: 'Gemini rejected the Vercel key. Replace GEMINI_API_KEY or use manual entry.' })
      if (result.status === 429) return res.status(502).json({ error: 'Gemini quota reached. Try later or enter the timetable manually.' })
      return res.status(502).json({ error: `AI extraction failed (${result.status}). ${message || 'Try manual entry.'}` })
    }
    const text = payload?.candidates?.[0]?.content?.parts?.map((part: any) => part.text || '').join('') || '{}'
    const parsed = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''))
    const timetable = Array.isArray(parsed.timetable) ? parsed.timetable.filter((item: any) => item && days.includes(item.day) && typeof item.subject === 'string').map((item: any) => ({ day: item.day, time: typeof item.time === 'string' ? item.time.slice(0, 5) : '', subject: item.subject.slice(0, 120), chapter: typeof item.chapter === 'string' ? item.chapter.slice(0, 200) : '' })).slice(0, 200) : []
    const exams = Array.isArray(parsed.exams) ? parsed.exams.filter((item: any) => item && typeof item.name === 'string').map((item: any) => ({ name: item.name.slice(0, 160), date: /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') ? item.date : null, subject: typeof item.subject === 'string' ? item.subject.slice(0, 120) : '', chapters: Array.isArray(item.chapters) ? item.chapters.filter((chapter: unknown) => typeof chapter === 'string').map((chapter: string) => chapter.slice(0, 200)).slice(0, 100) : [] })).slice(0, 50) : []
    return res.status(200).json({ timetable, exams, notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 500) : '' })
  } catch (error) {
    console.error('Timetable import failed:', error)
    return res.status(502).json({ error: 'Could not read this file. Try a clearer image/PDF or enter details manually.' })
  }
}
