/**
 * Stand-alone page for the private preview. It is built by vite.studio-lab-preview.config.ts
 * and served only by deploy/studio-lab/gate.py; the FashionRise app never includes it.
 */
import { createRoot } from 'react-dom/client'
import './preview.css'
import { StudioLabPage } from '../StudioLabPage'

createRoot(document.getElementById('root')!).render(<StudioLabPage />)
