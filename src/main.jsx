import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import "./apiClient.js"
import App from './App.jsx'
import "./professional.css"

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
