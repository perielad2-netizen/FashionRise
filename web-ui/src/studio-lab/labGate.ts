/**
 * Studio Lab is an unreleased prototype. It needs a development build and an
 * explicit opt-in, and it is never part of a native shell. Production builds fold
 * `DEV` to false, which drops the route and its code from the bundle.
 *
 * This is build-time isolation, not access control. Before any production exposure
 * the server has to authorize the user. See docs/STUDIO-LAB-PHASE-0.md.
 */
export function isStudioLabAllowed(env: {
  DEV: boolean
  VITE_STUDIO_LAB_ENABLED?: string
  VITE_NATIVE_SHELL?: string
}): boolean {
  return env.DEV && env.VITE_STUDIO_LAB_ENABLED === 'true' && env.VITE_NATIVE_SHELL !== 'true'
}
