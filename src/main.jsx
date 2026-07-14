import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

// NOTE: StrictMode intentionally omitted. This app coordinates long-lived
// imperative resources (Web Worker engines, clock intervals, an async move
// loop) via refs; StrictMode's dev-only double-invocation of effects would
// spawn duplicates and is not worth the churn here.
createRoot(document.getElementById('root')).render(<App />)
