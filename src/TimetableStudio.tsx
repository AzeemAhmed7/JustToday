import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Camera, CalendarDays, Check, ChevronDown, ChevronUp, FileText, GraduationCap, LoaderCircle, Plus, RefreshCw, Sparkles, Upload, X } from 'lucide-react'

type TimetableItem = { id: string; day: string; time: string; subject: string; chapter: string }
type ExtractedExam = { name: string; date: string | null; subject: string; chapters: string[] }
type Exam = { id: number; name: string; date: string; subject: string; syllabus: string }
type Revision = { id: string; examId: number; topic: string; subject: string; date: string; done: boolean }
type Extracted = { timetable: Omit<TimetableItem, 'id'>[]; exams: ExtractedExam[]; notes?: string }
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const read = <T,>(key: string, fallback: T): T => { try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback } catch { return fallback } }
const localDate = () => { const date = new Date(); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const save = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))

function planTopics(exam: Exam): Revision[] {
  const topics = exam.syllabus.split(/\n|,/).map(topic => topic.trim()).filter(Boolean)
  const start = new Date(`${localDate()}T12:00:00`)
  const finish = new Date(`${exam.date}T12:00:00`)
  const daysLeft = Math.max(1, Math.ceil((finish.getTime() - start.getTime()) / 86400000))
  return topics.map((topic, index) => {
    const scheduled = new Date(start)
    scheduled.setDate(scheduled.getDate() + 1 + Math.floor(index * daysLeft / Math.max(topics.length, 1)))
    if (scheduled > finish) scheduled.setTime(finish.getTime())
    return { id: `${exam.id}-${index}`, examId: exam.id, topic, subject: exam.subject, date: scheduled.toISOString().slice(0, 10), done: false }
  })
}

export default function TimetableStudio() {
  const [opened, setOpened] = useState(false)
  const [tab, setTab] = useState<'week' | 'exams'>('week')
  const [timetable, setTimetable] = useState<TimetableItem[]>(() => read('justtoday-weekly-schedule-v1', []))
  const [exams, setExams] = useState<Exam[]>(() => read('justtoday-exams-v1', []))
  const [revisions, setRevisions] = useState<Revision[]>(() => read('justtoday-revision-sessions-v1', []))
  const [file, setFile] = useState<File | null>(null)
  const [scanBusy, setScanBusy] = useState(false)
  const [scanError, setScanError] = useState('')
  const [preview, setPreview] = useState<Extracted | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraError, setCameraError] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [manualDay, setManualDay] = useState('Monday')
  const [manualTime, setManualTime] = useState('09:00')
  const [manualSubject, setManualSubject] = useState('')
  const [manualChapter, setManualChapter] = useState('')
  const [examName, setExamName] = useState('')
  const [examDate, setExamDate] = useState('')
  const [examSubject, setExamSubject] = useState('')
  const [examSyllabus, setExamSyllabus] = useState('')

  useEffect(() => save('justtoday-weekly-schedule-v1', timetable), [timetable])
  useEffect(() => save('justtoday-exams-v1', exams), [exams])
  useEffect(() => save('justtoday-revision-sessions-v1', revisions), [revisions])
  useEffect(() => {
    const today = localDate()
    setRevisions(current => {
      let changed = false
      let next = [...current]
      const examIds = [...new Set(current.filter(item => !item.done && item.date < today).map(item => item.examId))]
      for (const examId of examIds) {
        const exam = exams.find(item => item.id === examId)
        if (!exam || exam.date < today) continue
        const unfinished = next.filter(item => item.examId === examId && !item.done)
        const from = new Date(`${today}T12:00:00`)
        const until = new Date(`${exam.date}T12:00:00`)
        const remainingDays = Math.max(1, Math.ceil((until.getTime() - from.getTime()) / 86400000))
        unfinished.forEach((topic, index) => {
          const slot = new Date(from)
          slot.setDate(slot.getDate() + 1 + Math.floor(index * remainingDays / Math.max(unfinished.length, 1)))
          if (slot > until) slot.setTime(until.getTime())
          const date = slot.toISOString().slice(0, 10)
          if (topic.date !== date) { changed = true; next = next.map(item => item.id === topic.id ? { ...item, date } : item) }
        })
      }
      return changed ? next : current
    })
  }, [exams])
  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), [])
  useEffect(() => { if (cameraOpen && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current }, [cameraOpen])

  const todaysItems = useMemo(() => timetable.filter(item => item.day === DAYS[(new Date().getDay() + 6) % 7]).sort((a, b) => a.time.localeCompare(b.time)), [timetable])
  const outstanding = useMemo(() => revisions.filter(item => !item.done).sort((a, b) => a.date.localeCompare(b.date)), [revisions])

  async function beginCamera() {
    setCameraError('')
    if (!navigator.mediaDevices?.getUserMedia) { setCameraError('Camera access is not available here. Use Upload photo/PDF instead.'); return }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      setCameraOpen(true)
    } catch { setCameraError('Camera permission was denied or unavailable. Allow camera access in your browser settings, or upload a saved photo/PDF.') }
  }
  function stopCamera() { streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null; setCameraOpen(false) }
  function capturePhoto() {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth; canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    canvas.toBlob(blob => { if (blob) { setFile(new File([blob], `school-diary-${Date.now()}.jpg`, { type: 'image/jpeg' })); setPreview(null); stopCamera() } }, 'image/jpeg', .88)
  }
  function selectFile(event: ChangeEvent<HTMLInputElement>) { setFile(event.target.files?.[0] || null); setPreview(null); setScanError('') }

  async function scan(event: FormEvent) {
    event.preventDefault()
    if (!file) return
    if (file.size > 4 * 1024 * 1024) { setScanError('Choose a file smaller than 4 MB, or enter the details manually.'); return }
    setScanBusy(true); setScanError(''); setPreview(null)
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error('Could not read the selected file. Please try another.'))
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
        reader.readAsDataURL(file)
      })
      const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')
      const response = await fetch('/api/import-schedule', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName: file.name, mimeType, data }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not extract timetable details.')
      if (!Array.isArray(result.timetable) || !Array.isArray(result.exams)) throw new Error('The scan result was incomplete. Please enter the details manually.')
      setPreview(result as Extracted)
    } catch (reason) { setScanError(reason instanceof Error ? reason.message : 'Could not scan this file.') }
    finally { setScanBusy(false) }
  }

  function importPreview() {
    if (!preview) return
    const imported = preview.timetable.filter(item => DAYS.includes(item.day) && item.subject.trim()).map((item, index) => ({ ...item, id: `scan-${Date.now()}-${index}`, time: /^\d{1,2}:\d{2}$/.test(item.time) ? item.time : '09:00' }))
    setTimetable(current => [...current, ...imported].filter((item, index, all) => all.findIndex(other => other.day === item.day && other.time === item.time && other.subject.toLowerCase() === item.subject.toLowerCase()) === index)
      .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.time.localeCompare(b.time)))
    const additions: Exam[] = preview.exams.filter(item => item.name && item.date && item.date >= localDate()).map((item, index) => ({ id: Date.now() + index, name: item.name, date: item.date!, subject: item.subject || '', syllabus: item.chapters.join('\n') }))
    if (additions.length) {
      setExams(current => [...current, ...additions].sort((a, b) => a.date.localeCompare(b.date)))
      setRevisions(current => [...current, ...additions.flatMap(planTopics)])
      setTab('exams')
    }
    setFile(null); setPreview(null)
  }
  function addTimetableItem(event: FormEvent) {
    event.preventDefault()
    if (!manualSubject.trim()) return
    setTimetable(current => [...current, { id: String(Date.now()), day: manualDay, time: manualTime, subject: manualSubject.trim(), chapter: manualChapter.trim() }].sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.time.localeCompare(b.time)))
    setManualSubject(''); setManualChapter('')
  }
  function addExam(event: FormEvent) {
    event.preventDefault()
    if (!examName.trim() || !examDate || !examSyllabus.trim()) return
    const exam = { id: Date.now(), name: examName.trim(), date: examDate, subject: examSubject.trim(), syllabus: examSyllabus.trim() }
    setExams(current => [...current, exam].sort((a, b) => a.date.localeCompare(b.date)))
    setRevisions(current => [...current, ...planTopics(exam)])
    setExamName(''); setExamDate(''); setExamSubject(''); setExamSyllabus('')
  }
  function toggleRevision(item: Revision) { setRevisions(current => current.map(topic => topic.id === item.id ? { ...topic, done: !topic.done } : topic)) }

  return <>
    <button className="timetable-launcher" onClick={() => setOpened(value => !value)} aria-label={opened ? 'Close timetable and exam planner' : 'Open timetable and exam planner'}>{opened ? <X size={19}/> : <><CalendarDays size={18}/><span>Timetable & exams</span></>}</button>
    {opened && <aside className="timetable-studio" aria-label="Timetable and exam planner">
      <header className="studio-head"><img src="/logo.svg" alt=""/><div><strong>Timetable studio</strong><small>Scan a diary or plan manually</small></div><button onClick={() => setOpened(false)} aria-label="Close planner"><X size={18}/></button></header>
      <div className="studio-tabs"><button className={tab === 'week' ? 'selected' : ''} onClick={() => setTab('week')}>Weekly timetable</button><button className={tab === 'exams' ? 'selected' : ''} onClick={() => setTab('exams')}>Exams & revision</button></div>
      <div className="studio-content">
        {tab === 'week' && <>
          <section className="scan-card"><div className="scan-title"><span><Camera size={18}/></span><div><strong>Import a printed school diary</strong><small>Take a photo or upload an image/PDF · up to 4 MB</small></div></div>
            <div className="scan-actions"><button className="studio-secondary" onClick={() => void beginCamera()}><Camera size={16}/> Take a photo</button><label className="studio-secondary upload-button"><Upload size={16}/> Upload photo/PDF<input type="file" accept="image/*,application/pdf,.pdf" onChange={selectFile}/></label></div>
            {cameraError && <p className="studio-error" role="alert">{cameraError}</p>}
            {cameraOpen && <div className="camera-view"><video ref={videoRef} autoPlay playsInline muted/><div><button className="studio-secondary" onClick={stopCamera}>Cancel</button><button className="studio-primary" onClick={capturePhoto}><Camera size={15}/> Capture photo</button></div></div>}
            {file && <form className="selected-file" onSubmit={scan}><span><FileText size={16}/>{file.name}</span><button type="button" className="remove-file" onClick={() => { setFile(null); setPreview(null) }} aria-label="Remove selected file"><X size={15}/></button><button className="studio-primary" disabled={scanBusy}>{scanBusy ? <LoaderCircle className="studio-spin" size={16}/> : <Sparkles size={16}/>} {scanBusy ? 'Reading document…' : 'Extract with AI'}</button></form>}
            {scanError && <p className="studio-error" role="alert">{scanError}</p>}
            {preview?.notes && <p className="scan-note">Please verify: {preview.notes}</p>}
            {preview && <div className="scan-preview"><strong>Review before importing</strong><span>{preview.timetable.length} timetable rows · {preview.exams.length} exam notices</span>{preview.timetable.slice(0, 6).map((item, index) => <small key={index}>{item.day} · {item.time || 'time unclear'} · {item.subject}{item.chapter ? ` · ${item.chapter}` : ''}</small>)}{preview.exams.map((exam, index) => <small key={`exam-${index}`}>{exam.name} · {exam.date || 'date unclear'} · {exam.chapters.length} chapters</small>)}<button className="studio-primary" onClick={importPreview}><Check size={16}/> Import verified details</button></div>}
          </section>
          <form className="manual-card" onSubmit={addTimetableItem}><strong><FileText size={16}/> Or enter a class manually</strong><div className="studio-fields"><label>Day<select value={manualDay} onChange={event => setManualDay(event.target.value)}>{DAYS.map(item => <option key={item}>{item}</option>)}</select></label><label>Time<input type="time" value={manualTime} onChange={event => setManualTime(event.target.value)}/></label><label>Subject<input value={manualSubject} onChange={event => setManualSubject(event.target.value)} placeholder="Physics" required/></label><label>Chapter / room<input value={manualChapter} onChange={event => setManualChapter(event.target.value)} placeholder="Optional"/></label></div><button className="studio-secondary"><Plus size={15}/> Add to timetable</button></form>
          <section className="week-preview"><div className="week-heading"><strong>Saved week</strong><span>{timetable.length} entries</span></div>{DAYS.map(weekday => { const entries = timetable.filter(item => item.day === weekday).sort((a, b) => a.time.localeCompare(b.time)); return entries.length ? <details key={weekday} open={weekday === DAYS[(new Date().getDay() + 6) % 7]}><summary>{weekday}<span>{entries.length} classes</span></summary>{entries.map(item => <div className="schedule-entry" key={item.id}><time>{item.time}</time><div><strong>{item.subject}</strong>{item.chapter && <small>{item.chapter}</small>}</div><button onClick={() => setTimetable(current => current.filter(entry => entry.id !== item.id))} aria-label={`Remove ${item.subject}`}><X size={14}/></button></div>)}</details> : null })}{!timetable.length && <p className="studio-empty">Add entries by scan or manual entry.</p>}</section>
        </>}
        {tab === 'exams' && <>
          <div className="planner-intro"><RefreshCw size={17}/><p><strong>Missed topics are redistributed automatically.</strong><span>Incomplete topics are rescheduled across the remaining days before your exam.</span></p></div>
          <form className="manual-card exam-form" onSubmit={addExam}><strong><GraduationCap size={17}/> Add an exam and its syllabus</strong><label>Exam name<input value={examName} onChange={event => setExamName(event.target.value)} placeholder="Physics unit test" required/></label><div className="studio-fields"><label>Exam date<input type="date" min={localDate()} value={examDate} onChange={event => setExamDate(event.target.value)} required/></label><label>Subject (optional)<input value={examSubject} onChange={event => setExamSubject(event.target.value)} placeholder="Physics"/></label></div><label>Syllabus · one chapter per line<textarea rows={3} value={examSyllabus} onChange={event => setExamSyllabus(event.target.value)} placeholder={'Motion in a plane\nLaws of motion'} required/></label><button className="studio-primary"><Plus size={15}/> Build revision plan</button></form>
          <section className="week-preview"><div className="week-heading"><strong>Revision plan</strong><span>{outstanding.length} topics left</span></div>{exams.map(exam => { const rows = revisions.filter(item => item.examId === exam.id).sort((a, b) => a.date.localeCompare(b.date)); return <details key={exam.id}><summary>{exam.name}<span>{exam.date}</span></summary>{rows.map(item => <label className={`revision-row ${item.done ? 'completed' : ''}`} key={item.id}><input type="checkbox" checked={item.done} onChange={() => toggleRevision(item)}/><span className="revision-check"><Check size={13}/></span><span className="revision-topic"><strong>{item.topic}</strong><small>{item.subject || exam.name} · {item.date}</small></span>{!item.done && item.date < localDate() && <em>Moving</em>}</label>)}{!rows.length && <p className="studio-empty">Add syllabus topics manually to build a revision plan.</p>}</details> })}{!exams.length && <p className="studio-empty">Add an exam date and syllabus to start planning.</p>}</section>
        </>}
      </div>
    </aside>}
  </>
}
