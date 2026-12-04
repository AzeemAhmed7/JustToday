import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertTriangle, Bell, BookOpen, CalendarDays, Check, ChevronRight, Clock3, Flame, GraduationCap, ListChecks, LoaderCircle, LockKeyhole, MessageCircle, Mic, Plus, Send, Sparkles, Target, X } from 'lucide-react'

type Task = { id: number; title: string; subject: string; priority: 'High' | 'Medium'; done: boolean; dueAt: string; quizRequired: boolean; source?: 'lagging' }
type Question = { question: string; options: string[]; answer: number; explanation: string; difficulty?: string }
type Exam = { id: number; name: string; date: string; syllabus: string }
type ChatMessage = { role: 'user' | 'assistant'; text: string }
type Screen = 'today' | 'tasks' | 'lagging' | 'exams'

const initialTasks: Task[] = [
  { id: 1, title: 'Complete Physics numericals', subject: 'Physics · Gravitation', priority: 'High', done: false, dueAt: '', quizRequired: true },
  { id: 2, title: 'Revise Organic Chemistry reactions', subject: 'Chemistry · Organic reactions', priority: 'High', done: false, dueAt: '', quizRequired: true },
  { id: 3, title: 'Solve 20 Maths examples', subject: 'Mathematics · Quadratic equations', priority: 'Medium', done: false, dueAt: '', quizRequired: true },
]
const readStore = <T,>(key: string, fallback: T): T => {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback } catch { return fallback }
}
const writeStore = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
const dateToday = () => new Date().toISOString().slice(0, 10)

export default function App() {
  const [screen, setScreen] = useState<Screen>('today')
  const [tasks, setTasks] = useState<Task[]>(() => readStore('justtoday-tasks-v1', initialTasks))
  const [exams, setExams] = useState<Exam[]>(() => readStore('justtoday-exams-v1', []))
  const [streak, setStreak] = useState(() => readStore('justtoday-streak-v1', 0))
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(() => typeof Notification === 'undefined' ? 'denied' : Notification.permission)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskSubject, setTaskSubject] = useState('')
  const [taskDue, setTaskDue] = useState('')
  const [laggingTitle, setLaggingTitle] = useState('')
  const [laggingSubject, setLaggingSubject] = useState('')
  const [examName, setExamName] = useState('')
  const [examDate, setExamDate] = useState('')
  const [examSyllabus, setExamSyllabus] = useState('')
  const [quizTask, setQuizTask] = useState<Task | null>(null)
  const [quizQuestions, setQuizQuestions] = useState<Question[]>([])
  const [quizIndex, setQuizIndex] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const [answered, setAnswered] = useState(false)
  const [allCorrect, setAllCorrect] = useState(true)
  const [quizLoading, setQuizLoading] = useState(false)
  const [error, setError] = useState('')
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [questionText, setQuestionText] = useState('')
  const [chat, setChat] = useState<ChatMessage[]>([])
  const [chatLoading, setChatLoading] = useState(false)
  const [listening, setListening] = useState(false)

  const completeCount = tasks.filter(task => task.done).length
  const percent = tasks.length ? Math.round(completeCount / tasks.length * 100) : 0
  const overdue = tasks.filter(task => !task.done && task.dueAt && new Date(task.dueAt).getTime() < Date.now())
  const laggingTasks = tasks.filter(task => task.source === 'lagging' && !task.done)
  const upcomingExams = useMemo(() => [...exams].sort((a, b) => a.date.localeCompare(b.date)), [exams])

  useEffect(() => { writeStore('justtoday-tasks-v1', tasks) }, [tasks])
  useEffect(() => { writeStore('justtoday-exams-v1', exams) }, [exams])
  useEffect(() => { writeStore('justtoday-streak-v1', streak) }, [streak])

  // Browser reminders work while this app is open. Daily markers prevent notification spam.
  useEffect(() => {
    const remind = () => {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
      const today = dateToday()
      tasks.filter(task => !task.done && task.dueAt && new Date(task.dueAt).getTime() <= Date.now()).forEach(task => {
        const key = `justtoday-task-reminder-${task.id}-${today}`
        if (!localStorage.getItem(key)) {
          new Notification('Task reminder · JustToday', { body: `Still to do: ${task.title} (${task.subject})` })
          localStorage.setItem(key, 'sent')
        }
      })
      exams.forEach(exam => {
        const days = Math.ceil((new Date(`${exam.date}T23:59:00`).getTime() - Date.now()) / 86400000)
        if (days === 7 || days === 1 || days === 0) {
          const key = `justtoday-exam-reminder-${exam.id}-${today}`
          if (!localStorage.getItem(key)) {
            new Notification(`Exam ${days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`} · JustToday`, { body: `${exam.name}: review your saved syllabus.` })
            localStorage.setItem(key, 'sent')
          }
        }
      })
    }
    remind()
    const timer = window.setInterval(remind, 60_000)
    return () => window.clearInterval(timer)
  }, [tasks, exams])

  async function enableNotifications() {
    if (typeof Notification === 'undefined') { setError('This browser does not support desktop notifications.'); return }
    const permission = await Notification.requestPermission()
    setNotificationPermission(permission)
    if (permission === 'granted') new Notification('Reminders are on', { body: 'JustToday will remind you about overdue tasks and upcoming exams while the app is open.' })
  }

  function addTask(event: FormEvent) {
    event.preventDefault()
    if (!taskTitle.trim() || !taskSubject.trim()) return
    setTasks(current => [...current, { id: Date.now(), title: taskTitle.trim(), subject: taskSubject.trim(), priority: 'Medium', done: false, dueAt: taskDue, quizRequired: true }])
    setTaskTitle(''); setTaskSubject(''); setTaskDue('')
  }

  function addLaggingTopic(event: FormEvent) {
    event.preventDefault()
    if (!laggingTitle.trim() || !laggingSubject.trim()) return
    setTasks(current => [...current, { id: Date.now(), title: laggingTitle.trim(), subject: laggingSubject.trim(), priority: 'High', done: false, dueAt: '', quizRequired: false, source: 'lagging' }])
    setLaggingTitle(''); setLaggingSubject('')
  }

  function addExam(event: FormEvent) {
    event.preventDefault()
    if (!examName.trim() || !examDate || !examSyllabus.trim()) return
    setExams(current => [...current, { id: Date.now(), name: examName.trim(), date: examDate, syllabus: examSyllabus.trim() }].sort((a, b) => a.date.localeCompare(b.date)))
    setExamName(''); setExamDate(''); setExamSyllabus('')
  }

  function markDone(task: Task) {
    setTasks(current => current.map(item => item.id === task.id ? { ...item, done: true } : item))
    const afterCount = tasks.filter(item => item.done || item.id === task.id).length
    if (tasks.length && afterCount / tasks.length >= .85) setStreak(value => value + 1)
  }

  async function startQuiz(task: Task) {
    setQuizTask(task); setQuizLoading(true); setError(''); setQuizQuestions([])
    try {
      const response = await fetch('/api/quiz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task: { title: task.title, subject: task.subject } }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || `Quiz generation failed (${response.status}).`)
      if (!Array.isArray(data.questions) || data.questions.length !== 10) throw new Error('The quiz service returned an incomplete quiz. Please retry.')
      setQuizQuestions(data.questions)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Quiz generation failed.') }
    finally { setQuizLoading(false) }
  }

  function answerQuiz() {
    if (!quizTask || choice === null || answered) return
    const isRight = choice === quizQuestions[quizIndex]?.answer
    setAllCorrect(value => value && isRight)
    setAnswered(true)
  }
  function advanceQuiz() {
    if (!quizTask || !answered) return
    if (quizIndex < quizQuestions.length - 1) { setQuizIndex(index => index + 1); setChoice(null); setAnswered(false); return }
    if (allCorrect && choice === quizQuestions[quizIndex]?.answer) setStreak(value => value)
    markDone(quizTask)
    setQuizTask(null); setQuizQuestions([]); setQuizIndex(0); setChoice(null); setAnswered(false); setAllCorrect(true)
  }

  async function askAssistant(event: FormEvent) {
    event.preventDefault()
    const prompt = questionText.trim()
    if (!prompt || chatLoading) return
    setChat(current => [...current, { role: 'user', text: prompt }]); setQuestionText(''); setChatLoading(true)
    try {
      const response = await fetch('/api/assistant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: prompt }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Assistant could not respond.')
      setChat(current => [...current, { role: 'assistant', text: data.answer }])
    } catch (reason) { setChat(current => [...current, { role: 'assistant', text: reason instanceof Error ? reason.message : 'Assistant unavailable. Please try again.' }]) }
    finally { setChatLoading(false) }
  }

  function dictate() {
    const speechWindow = window as any
    const SpeechRecognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (!SpeechRecognition) { setChat(current => [...current, { role: 'assistant', text: 'Voice dictation is not supported by this browser. Try a current version of Chrome or Edge.' }]); return }
    const recognition = new SpeechRecognition()
    recognition.lang = 'en-IN'; recognition.interimResults = false
    recognition.onresult = (event: any) => setQuestionText(current => `${current}${current ? ' ' : ''}${event.results[0][0].transcript}`)
    recognition.onend = () => setListening(false)
    recognition.onerror = () => setListening(false)
    setListening(true); recognition.start()
  }

  const tabs: { id: Screen; label: string; icon: typeof BookOpen }[] = [
    { id: 'today', label: 'Today', icon: BookOpen }, { id: 'tasks', label: 'Tasks', icon: ListChecks },
    { id: 'lagging', label: 'Catch up', icon: Target }, { id: 'exams', label: 'Exams', icon: GraduationCap },
  ]

  return <main className="app-shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark"><BookOpen size={22}/></span><strong>JustToday</strong><small>STUDY, ONE DAY AT A TIME</small></div>
      <div className="top-actions"><button className={`notification-toggle ${notificationPermission === 'granted' ? 'enabled' : ''}`} onClick={() => void enableNotifications()}><Bell size={18}/><span>{notificationPermission === 'granted' ? 'Reminders on' : 'Turn reminders on'}</span><i /></button><div className="streak-pill"><Flame size={18}/><strong>{streak}</strong><span>day streak</span></div></div>
    </header>

    <nav className="main-nav" aria-label="Main navigation">{tabs.map(({ id, label, icon: Icon }) => <button key={id} className={screen === id ? 'active' : ''} onClick={() => setScreen(id)}><Icon size={19}/><span>{label}</span>{id === 'lagging' && laggingTasks.length > 0 && <b>{laggingTasks.length}</b>}</button>)}</nav>

    <section className="welcome-row"><div><p className="eyebrow">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase()}</p><h1>{screen === 'today' ? 'Make today count.' : screen === 'tasks' ? 'Your study plan' : screen === 'lagging' ? 'Catch up with confidence.' : 'Get exam-ready.'}</h1><p className="welcome-subtitle">{screen === 'today' ? 'A clear plan makes room for your best work.' : screen === 'tasks' ? 'Small steps, steady progress, no last-minute rush.' : screen === 'lagging' ? 'Keep tricky topics visible and give them focused time.' : 'Add your syllabus and deadline; we’ll help you stay on track.'}</p></div><div className="progress-card"><div className="progress-copy"><span>TODAY'S PROGRESS</span><strong>{completeCount}<small> / {tasks.length} tasks</small></strong></div><div className="progress-track"><i style={{ width: `${percent}%` }}/></div><span className="progress-hint">{percent}% complete · 85% earns your streak</span></div></section>

    {error && !quizTask && <div className="inline-error" role="alert"><AlertTriangle size={18}/>{error}<button onClick={() => setError('')} aria-label="Dismiss message"><X size={16}/></button></div>}
    {overdue.length > 0 && <div className="overdue-banner"><Bell size={20}/><div><strong>{overdue.length} task{overdue.length === 1 ? '' : 's'} past its reminder time</strong><span>{overdue.map(task => task.title).join(' · ')}</span></div><button onClick={() => setScreen('tasks')}>Review tasks<ChevronRight size={16}/></button></div>}

    {screen === 'today' && <section className="content-grid">
      <article className="panel day-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR NEXT STEPS</span><h2>Today’s focus</h2></div><button className="soft-icon" onClick={() => setScreen('tasks')} aria-label="Open all tasks"><ChevronRight size={19}/></button></div>
        {tasks.filter(task => !task.done).slice(0, 4).map(task => <div className="focus-row" key={task.id}><span className="focus-dot"/><div><strong>{task.title}</strong><small>{task.subject}</small></div><span className={`priority-tag ${task.priority.toLowerCase()}`}>{task.source === 'lagging' ? 'Catch up' : task.priority}</span></div>)}
        {!tasks.some(task => !task.done) && <div className="empty-state"><Sparkles size={24}/><strong>All caught up!</strong><span>Enjoy the breathing room—you earned it.</span></div>}
        <button className="primary-button full-button" onClick={() => setScreen('tasks')}>Open my tasks<ChevronRight size={17}/></button>
      </article>
      <article className="panel day-panel"><div className="panel-heading"><div><span className="eyebrow">UP NEXT</span><h2>Upcoming exams</h2></div><button className="soft-icon" onClick={() => setScreen('exams')} aria-label="Open exams"><CalendarDays size={18}/></button></div>
        {upcomingExams.slice(0, 3).map(exam => { const days = Math.ceil((new Date(`${exam.date}T23:59:00`).getTime() - Date.now()) / 86400000); return <div className="exam-preview" key={exam.id}><div className="exam-date"><strong>{days < 0 ? 'Past' : days === 0 ? 'Today' : `${days}d`}</strong><small>{new Date(`${exam.date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small></div><div><strong>{exam.name}</strong><small>{exam.syllabus.split('\n').filter(Boolean).length} syllabus items</small></div><ChevronRight size={17}/></div> })}
        {upcomingExams.length === 0 && <div className="empty-state"><CalendarDays size={24}/><strong>No exams added yet</strong><span>Add the date and syllabus to plan ahead.</span></div>}
        <button className="secondary-button full-button" onClick={() => setScreen('exams')}>Plan an exam<Plus size={17}/></button>
      </article>
      <article className="panel wide-panel"><div className="panel-heading"><div><span className="eyebrow">PACK SMART</span><h2>School bag checklist</h2></div><BookOpen size={20}/></div><p className="muted-copy">Tap an item to mark it packed.</p><div className="packing-chips">{['Physics notes', 'Maths workbook', 'Chemistry notebook'].map((book, index) => <label key={book}><input type="checkbox" defaultChecked={index !== 1}/><span className="toggle-check"><Check size={15}/></span>{book}</label>)}</div></article>
    </section>}

    {screen === 'tasks' && <section className="page-section"><div className="page-title"><div><span className="eyebrow">PRIORITIES & DEADLINES</span><h2>Tasks that move you forward</h2><p>Set a reminder for unfinished work. Quiz tasks unlock when you’re ready to finish them.</p></div><div className="mini-stat"><Check size={18}/>{completeCount} done</div></div>
      <form className="composer panel" onSubmit={addTask}><label>Task title<input value={taskTitle} onChange={event => setTaskTitle(event.target.value)} placeholder="e.g. Review chapter 4" required/></label><label>Subject<input value={taskSubject} onChange={event => setTaskSubject(event.target.value)} placeholder="e.g. Biology · Cell division" required/></label><label>Reminder time<input type="datetime-local" value={taskDue} onChange={event => setTaskDue(event.target.value)}/></label><button className="primary-button"><Plus size={18}/> Add task</button></form>
      <div className="task-list">{tasks.map((task, index) => <article className={`task-item panel ${task.done ? 'is-done' : ''}`} key={task.id}><span className="task-index">{String(index + 1).padStart(2, '0')}</span><button className={`task-check ${task.done ? 'checked' : ''}`} onClick={() => task.done ? undefined : task.quizRequired ? void startQuiz(task) : markDone(task)} aria-label={task.done ? 'Task complete' : task.quizRequired ? 'Start task quiz to complete' : 'Mark topic complete'}>{task.done ? <Check size={19}/> : task.quizRequired ? <LockKeyhole size={17}/> : <Check size={19}/>}</button><div className="task-copy"><strong>{task.title}</strong><span>{task.subject}</span><small>{task.dueAt ? `Reminder ${new Date(task.dueAt).toLocaleString()}` : 'No reminder set'}{task.dueAt && new Date(task.dueAt).getTime() < Date.now() && !task.done ? ' · Overdue' : ''}</small></div><span className={`task-kind ${task.quizRequired ? 'quiz-kind' : 'topic-kind'}`}>{task.quizRequired ? 'Quiz task' : 'Catch-up · no quiz'}</span>{!task.done && <button className="task-action" onClick={() => task.quizRequired ? void startQuiz(task) : markDone(task)}>{task.quizRequired ? 'Start quiz' : 'Mark done'}<ChevronRight size={16}/></button>}</article>)}</div>
    </section>}

    {screen === 'lagging' && <section className="page-section"><div className="page-title"><div><span className="eyebrow">NO QUIZ · JUST PROGRESS</span><h2>Topics to catch up on</h2><p>Add a topic here to include it in your tasks without requiring a quiz.</p></div><div className="mini-stat coral-stat"><Target size={18}/>{laggingTasks.length} to revisit</div></div>
      <form className="composer panel catchup-form" onSubmit={addLaggingTopic}><label>Topic to revisit<input value={laggingTitle} onChange={event => setLaggingTitle(event.target.value)} placeholder="e.g. Understand trigonometric identities" required/></label><label>Subject<input value={laggingSubject} onChange={event => setLaggingSubject(event.target.value)} placeholder="e.g. Mathematics" required/></label><button className="primary-button"><Plus size={18}/> Add to tasks</button></form>
      <div className="topic-note"><Sparkles size={20}/><p><strong>A gentler way to get current.</strong><span>Catch-up topics appear in your task list, can be checked off directly, and never trigger a quiz. Your other study tasks still use their quizzes.</span></p></div>
      <div className="task-list">{tasks.filter(task => task.source === 'lagging').map(task => <article className={`task-item panel ${task.done ? 'is-done' : ''}`} key={task.id}><span className="topic-icon"><Target size={18}/></span><div className="task-copy"><strong>{task.title}</strong><span>{task.subject}</span></div><span className="task-kind topic-kind">No quiz</span>{!task.done ? <button className="primary-button compact-button" onClick={() => markDone(task)}><Check size={16}/> Caught up</button> : <span className="caught-up"><Check size={16}/> Up to date</span>}</article>)}</div>
      {tasks.filter(task => task.source === 'lagging').length === 0 && <div className="empty-large panel"><Target size={30}/><h3>Your catch-up list is clear</h3><p>Add topics you want to revisit. They’ll show up in Tasks without a quiz.</p></div>}
    </section>}

    {screen === 'exams' && <section className="page-section"><div className="page-title"><div><span className="eyebrow">PREPARE BEFORE THE DEADLINE</span><h2>Your exam roadmap</h2><p>Enter the syllabus yourself so your revision plan matches what you’ll actually be tested on.</p></div><div className="mini-stat"><GraduationCap size={18}/>{exams.length} planned</div></div>
      <form className="exam-composer panel" onSubmit={addExam}><label>Exam name<input value={examName} onChange={event => setExamName(event.target.value)} placeholder="e.g. Physics unit test" required/></label><label>Exam date<input type="date" min={dateToday()} value={examDate} onChange={event => setExamDate(event.target.value)} required/></label><label className="syllabus-field">Syllabus · one chapter or topic per line<textarea value={examSyllabus} onChange={event => setExamSyllabus(event.target.value)} placeholder={'Chapter 1: Physical world\nChapter 2: Units and measurements\nImportant numericals'} required rows={4}/></label><button className="primary-button"><Plus size={18}/> Save exam plan</button></form>
      <div className="exam-grid">{upcomingExams.map(exam => { const days = Math.ceil((new Date(`${exam.date}T23:59:00`).getTime() - Date.now()) / 86400000); return <article className="exam-card panel" key={exam.id}><div className="exam-card-top"><span className="exam-icon"><GraduationCap size={20}/></span><button className="remove-exam" onClick={() => setExams(current => current.filter(item => item.id !== exam.id))} aria-label={`Remove ${exam.name}`}><X size={17}/></button></div><span className="eyebrow">{new Date(`${exam.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span><h3>{exam.name}</h3><p className="exam-countdown">{days < 0 ? 'Exam date passed' : days === 0 ? 'Exam day is here' : `${days} days to prepare`}</p><div className="syllabus-list"><strong>Your syllabus</strong>{exam.syllabus.split('\n').filter(Boolean).map((topic, index) => <label key={`${exam.id}-${index}`}><input type="checkbox"/><span className="toggle-check"><Check size={14}/></span>{topic}</label>)}</div></article> })}</div>
      {exams.length === 0 && <div className="empty-large panel"><CalendarDays size={30}/><h3>No exam plans yet</h3><p>Add an exam date and your own syllabus. JustToday will remind you 7 days before, the day before, and on the exam date.</p></div>}
    </section>}

    <button className={`assistant-launcher ${assistantOpen ? 'opened' : ''}`} onClick={() => setAssistantOpen(value => !value)} aria-label={assistantOpen ? 'Close AI study assistant' : 'Open AI study assistant'}>{assistantOpen ? <X size={23}/> : <><Sparkles size={21}/><span>Ask AI</span></>}</button>
    {assistantOpen && <aside className="assistant-panel"><div className="assistant-head"><span className="assistant-avatar"><Sparkles size={18}/></span><div><strong>Study assistant</strong><small>Gemini · ask a study question</small></div><button onClick={() => setAssistantOpen(false)} aria-label="Close assistant"><X size={18}/></button></div><div className="chat-messages">{chat.length === 0 && <div className="assistant-welcome"><MessageCircle size={25}/><strong>What are you working through?</strong><span>Ask for an explanation, an example, or a hint.</span></div>}{chat.map((message, index) => <div key={index} className={`chat-bubble ${message.role}`}>{message.text}</div>)}{chatLoading && <div className="chat-bubble assistant"><LoaderCircle className="spin" size={17}/> Thinking…</div>}</div><form className="chat-form" onSubmit={event => void askAssistant(event)}><input value={questionText} onChange={event => setQuestionText(event.target.value)} placeholder="Ask a study question…" aria-label="Ask a study question"/><button type="button" className={`voice-button ${listening ? 'listening' : ''}`} onClick={dictate} aria-label={listening ? 'Listening' : 'Dictate question'}><Mic size={18}/></button><button className="send-button" disabled={!questionText.trim() || chatLoading} aria-label="Send question"><Send size={17}/></button></form></aside>}

    {quizTask && <div className="quiz-backdrop"><section className="quiz-modal panel" role="dialog" aria-modal="true" aria-labelledby="quiz-title"><div className="quiz-head"><div><span className="eyebrow">FOCUS CHECK · REQUIRED</span><h2 id="quiz-title">{quizTask.title}</h2><p>{quizTask.subject}</p></div><button className="soft-icon" onClick={() => { setQuizTask(null); setError('') }} aria-label="Close quiz"><X size={19}/></button></div>{quizLoading && <div className="empty-state"><LoaderCircle className="spin" size={28}/><strong>Building your quiz…</strong><span>Ten questions, tailored to this task.</span></div>}{error && <div className="inline-error"><AlertTriangle size={18}/>{error}<button className="secondary-button" onClick={() => void startQuiz(quizTask)}>Retry</button></div>}{quizQuestions.length > 0 && <><div className="quiz-progress-line"><i style={{ width: `${(quizIndex + 1) / quizQuestions.length * 100}%` }}/></div><div className="quiz-meta"><span>Question {quizIndex + 1} of {quizQuestions.length}</span>{quizQuestions[quizIndex]?.difficulty && <span className="task-kind quiz-kind">{quizQuestions[quizIndex].difficulty}</span>}</div><h3 className="quiz-prompt">{quizQuestions[quizIndex]?.question}</h3><div className="answer-options">{quizQuestions[quizIndex]?.options.map((option, index) => <button key={index} className={`${choice === index ? 'selected ' : ''}${answered && index === quizQuestions[quizIndex].answer ? 'correct' : ''}${answered && choice === index && index !== quizQuestions[quizIndex].answer ? 'incorrect' : ''}`} disabled={answered} onClick={() => setChoice(index)}><b>{String.fromCharCode(65 + index)}</b>{option}</button>)}</div>{answered && <p className="answer-explanation">{choice === quizQuestions[quizIndex].answer ? 'That’s right. ' : 'Not quite. '}{quizQuestions[quizIndex].explanation}</p>}<button className="primary-button full-button" disabled={choice === null} onClick={answered ? advanceQuiz : answerQuiz}>{answered ? quizIndex === quizQuestions.length - 1 ? 'Finish and complete task' : 'Next question' : 'Check answer'}<ChevronRight size={17}/></button></>}</section></div>}
  </main>
}
