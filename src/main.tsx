import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/righteous'
import App from './App.tsx'
import { startButtonConfetti } from './fun/confetti.ts'

startButtonConfetti()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
