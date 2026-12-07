import { useEffect, useRef, useState } from 'react'
import { ConfirmDialog } from '@/components/studio/ConfirmDialog'
import { setAndroidRootExitConfirmListener } from '@/services/native/androidRootExit'

/** Registers the Android root-Back confirm while the authenticated shell is mounted. */
export function AndroidRootExitConfirm() {
  const [open, setOpen] = useState(false)
  const proceedRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    setAndroidRootExitConfirmListener((proceed) => {
      proceedRef.current = proceed
      setOpen(true)
    })
    return () => {
      setAndroidRootExitConfirmListener(null)
      proceedRef.current = null
    }
  }, [])

  if (!open) return null

  const dismiss = () => {
    setOpen(false)
    proceedRef.current = null
  }

  return (
    <ConfirmDialog
      title="Leave FashionRise?"
      onEscape={dismiss}
      actions={[
        { label: 'Stay', onClick: dismiss, variant: 'ghost' },
        {
          label: 'Leave',
          variant: 'primary',
          onClick: () => {
            const proceed = proceedRef.current
            dismiss()
            proceed?.()
          },
        },
      ]}
    >
      <p>The app will move to the background. You can open it again anytime.</p>
    </ConfirmDialog>
  )
}
