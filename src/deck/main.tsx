import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../theme.js'
import './deck.css'
import Deck from './Deck.js'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Deck />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js')
}
