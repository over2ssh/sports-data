import { User } from 'firebase/auth';
import { Lock, LogOut, ShieldAlert } from 'lucide-react';
import { ADMIN_EMAIL } from '../services/firebase';

interface AdminAuthGateProps {
  user: User | null;
  isSigningIn: boolean;
  authError: string | null;
  sectionTitle: string;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function AdminAuthGate({
  user,
  isSigningIn,
  authError,
  sectionTitle,
  onSignIn,
  onSignOut,
}: AdminAuthGateProps) {
  const wrongAccountSignedIn = Boolean(user);

  return (
    <section
      aria-labelledby="admin-gate-heading"
      className="mx-auto max-w-xl overflow-hidden rounded-xl border border-blue-300 bg-white shadow-xs"
    >
      <div className="border-b border-blue-200 bg-gradient-to-r from-blue-100 via-sky-100 to-indigo-100 px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h1
              id="admin-gate-heading"
              className="font-display text-lg font-bold text-slate-900"
            >
              Admin Access Required — {sectionTitle}
            </h1>
            <p className="mt-0.5 text-xs text-slate-700">
              Adding new students, managing the roster, event sheets, and results require Admin sign-in. School Summary remains publicly viewable.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-6">
        {wrongAccountSignedIn ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <div className="flex items-start gap-2.5">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold">
                  Signed in as {user?.email ?? 'another account'}
                </p>
                <p className="text-amber-900">
                  Only the authorized admin account ({ADMIN_EMAIL}) can view and modify all submitted school registrations.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-700">
            Sign in with your Admin Google account (<span className="font-mono text-xs font-semibold text-slate-900">{ADMIN_EMAIL}</span>) to add new students, view, edit, delete, print Event Sheets, enter results, and export all school records.
          </p>
        )}

        {authError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
            {authError}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="gsi-material-button"
          >
            <div className="gsi-material-button-state" />
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                <svg
                  version="1.1"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 48 48"
                  style={{ display: 'block' }}
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
              </div>
              <span className="gsi-material-button-contents">
                {isSigningIn
                  ? 'Signing in...'
                  : wrongAccountSignedIn
                  ? 'Switch Google Account'
                  : 'Sign in as Admin'}
              </span>
            </div>
          </button>

          {wrongAccountSignedIn && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
