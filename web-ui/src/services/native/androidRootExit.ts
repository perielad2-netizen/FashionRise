/**
 * Bridge Android hardware Back at the navigation root to a React confirm dialog
 * before App.minimizeApp(). Without a listener, minimize proceeds immediately
 * (web / tests / early bootstrap).
 */

type RootExitListener = (proceed: () => void) => void

let listener: RootExitListener | null = null

export function setAndroidRootExitConfirmListener(next: RootExitListener | null): void {
  listener = next
}

export function requestAndroidRootExitConfirm(proceed: () => void): void {
  if (listener) {
    listener(proceed)
    return
  }
  proceed()
}
