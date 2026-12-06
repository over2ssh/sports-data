import { Download, LogIn, LogOut } from 'lucide-react';
import { ActiveView } from '../types/sports';

interface TopBarProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onExportCsv: () => void;
  totalRegistrations: number;
  isAdmin: boolean;
  isSigningIn: boolean;
  onAdminSignIn: () => void;
  onAdminSignOut: () => void;
}

const ADMIN_NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'winner_details', label: 'Winner Details' },
  { id: 'result_entry', label: 'Result Entry' },
  { id: 'registration', label: 'Registration' },
  { id: 'admin', label: 'Admin Roster' },
  { id: 'events', label: 'Event Sheets' },
  { id: 'results', label: 'Results' },
  { id: 'schools', label: 'School Summary' },
];

export function TopBar({
  activeView,
  onChangeView,
  onExportCsv,
  totalRegistrations,
  isAdmin,
  isSigningIn,
  onAdminSignIn,
  onAdminSignOut,
}: TopBarProps) {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-6 px-6 py-3.5">
        <button
          type="button"
          onClick={() => onChangeView('winner_details')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
        >
          Panchayet Level Sports 2026
        </button>

        {isAdmin ? (
          <>
            <nav
              aria-label="Primary sections"
              className="flex items-center gap-6 overflow-x-auto text-sm font-medium"
            >
              {ADMIN_NAV_ITEMS.map((item) => {
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangeView(item.id)}
                    className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 ${
                      isActive
                        ? 'text-blue-700 font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onExportCsv}
                disabled={totalRegistrations === 0}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={onAdminSignOut}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onAdminSignIn}
              disabled={isSigningIn}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isSigningIn ? 'Signing in...' : 'Admin Sign In'}</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
