import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CanvasV2App } from '../CanvasV2App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CanvasV2App />
  </StrictMode>,
)
