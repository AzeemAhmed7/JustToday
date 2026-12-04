import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import TimetableStudio from './TimetableStudio'
import './styles.css'
import './timetable-studio.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><><App /><TimetableStudio /></></React.StrictMode>
)
