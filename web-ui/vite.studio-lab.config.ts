import { defineConfig, mergeConfig } from 'vite'
import baseConfig from './vite.config'

/** Development server with the experimental /studio-lab route switched on. */
export default mergeConfig(
  baseConfig,
  defineConfig({
    define: { 'import.meta.env.VITE_STUDIO_LAB_ENABLED': JSON.stringify('true') },
  }),
)
