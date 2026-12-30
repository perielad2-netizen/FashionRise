import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from '@/components/layout/ProtectedRoute'
import { isRegistrationUiEnabled } from '@/config/registrationUi'
import { useVisibleViewport } from '@/lib/useVisibleViewport'
import { GoogleAuthCompletePage } from '@/pages/GoogleAuthCompletePage'
import { AdminPage } from '@/pages/AdminPage'
import { LoginPage } from '@/pages/LoginPage'
import { PrivacyPolicyPage } from '@/pages/PrivacyPolicyPage'
import { RegisterPage } from '@/pages/RegisterPage'
import { StudioPage } from '@/pages/StudioPage'
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { VerifyEmailPage } from '@/pages/VerifyEmailPage'
import { AuthProvider, useAuth } from '@/services/auth/AuthProvider'
import { isStudioLabAllowed } from '@/studio-lab/labGate'

const DesignStudioLabPage = import.meta.env.DEV
  ? lazy(() =>
      import('@/design-lab/DesignStudioLabPage').then((m) => ({
        default: m.DesignStudioLabPage,
      })),
    )
  : null

const V4fUiLabPage = import.meta.env.DEV
  ? lazy(() =>
      import('@/design-lab/V4fUiLabPage').then((m) => ({
        default: m.V4fUiLabPage,
      })),
    )
  : null

const StudioLayoutLabPage = import.meta.env.DEV
  ? lazy(() =>
      import('@/design-lab/StudioLayoutLabPage').then((m) => ({
        default: m.StudioLayoutLabPage,
      })),
    )
  : null

const StudioLabPage =
  import.meta.env.DEV && isStudioLabAllowed(import.meta.env)
    ? lazy(() =>
        import('@/studio-lab/StudioLabPage').then((m) => ({
          default: m.StudioLabPage,
        })),
      )
    : null

function RootRedirect() {
  const { isAuthenticated, bootstrapping } = useAuth()
  if (bootstrapping) return null
  return <Navigate to={isAuthenticated ? '/studio/home' : '/login'} replace />
}

/** Remount Studio when the authenticated user changes so local canvas state cannot leak. */
function UserScopedStudio() {
  const { user } = useAuth()
  if (!user) return null
  return <StudioPage key={user.id} />
}

function AppRoutes() {
  // Keep #root height inside the visible viewport on Android PWA / Chrome.
  useVisibleViewport()

  return (
    <div className="app-root">
      <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/auth/google/complete" element={<GoogleAuthCompletePage />} />
          <Route
            path="/register"
            element={
              // Always mount RegisterPage (backend status redirects when closed).
              // Call isRegistrationUiEnabled() so assert-prod-vite-flags can prove the
              // Vite build flag still constant-folds to false in production (#136).
              <RegisterPage key={isRegistrationUiEnabled() ? 'reg-on' : 'reg-off'} />
            }
          />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          {/* Web-only admin console (not linked in native Capacitor shell). */}
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/*" element={<AdminPage />} />
          <Route
            path="/studio/*"
            element={
              <ProtectedRoute>
                <UserScopedStudio />
              </ProtectedRoute>
            }
          />
          {import.meta.env.DEV && DesignStudioLabPage ? (
            <Route
              path="/_design/studio"
              element={
                <Suspense
                  fallback={
                    <div style={{ padding: 24, color: '#f8f4f0' }}>Loading design lab…</div>
                  }
                >
                  <DesignStudioLabPage />
                </Suspense>
              }
            />
          ) : null}
          {import.meta.env.DEV && V4fUiLabPage ? (
            <Route
              path="/_design/v4f"
              element={
                <Suspense
                  fallback={
                    <div style={{ padding: 24, color: '#f8f4f0' }}>Loading V4F lab…</div>
                  }
                >
                  <V4fUiLabPage />
                </Suspense>
              }
            />
          ) : null}
          {import.meta.env.DEV && StudioLayoutLabPage ? (
            <Route
              path="/_design/studio-layout"
              element={
                <Suspense
                  fallback={
                    <div style={{ padding: 24, color: '#f8f4f0' }}>Loading Studio layout lab…</div>
                  }
                >
                  <StudioLayoutLabPage />
                </Suspense>
              }
            />
          ) : null}
          {import.meta.env.DEV && StudioLabPage ? (
            <Route
              path="/studio-lab"
              element={
                <Suspense
                  fallback={
                    <div style={{ padding: 24, color: '#f8f4f0' }}>Loading Studio Lab…</div>
                  }
                >
                  <StudioLabPage />
                </Suspense>
              }
            />
          ) : null}
          <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  )
}
