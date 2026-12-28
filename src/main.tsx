import '@fontsource-variable/outfit/wght.css'
import '@fontsource-variable/doto/full.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { hideBroken, loadScenes } from './pictures'
import './theme'
import './theme.css'

hideBroken()
loadScenes()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
