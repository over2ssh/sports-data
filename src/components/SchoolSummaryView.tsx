import { useMemo } from 'react';
import { SchoolSummaryRow } from '../types/sports';

interface SchoolSummaryViewProps {
  summaries: SchoolSummaryRow[];
  schools: string[];
  isLoading: boolean;
  loadError: string | null;
}

export function SchoolSummaryView({
  summaries,
  schools,
  isLoading,
  loadError,
}: SchoolSummaryViewProps) {
  const schoolRows = useMemo<SchoolSummaryRow[]>(() => {
    const map = new Map<string, SchoolSummaryRow>();

    for (const s of schools) {
      map.set(s, {
        schoolName: s,
        totalStudents: 0,
        boys: 0,
        girls: 0,
        groupA: 0,
        groupB: 0,
        groupC: 0,
        groupD: 0,
        groupE: 0,
        totalEventEntries: 0,
      });
    }

    for (const item of summaries) {
      map.set(item.schoolName, item);
    }

    return Array.from(map.values()).sort(
      (a, b) =>
        b.totalStudents - a.totalStudents ||
        a.schoolName.localeCompare(b.schoolName)
    );
  }, [summaries, schools]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-blue-300 bg-gradient-to-r from-blue-100 via-sky-100 to-indigo-100 px-6 py-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          School Participation Summary
        </h1>
        <p className="mt-1 text-sm text-slate-700">
          Public overview of athlete counts per school across Boys and Girls divisions, A (বিভাগ - ক) through E (বিভাগ - ঙ), and total event entries.
        </p>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-xs font-medium text-red-900"
        >
          Unable to load live school participation counts: {loadError}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-sky-300 bg-white">
        {isLoading && summaries.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            Loading school participation summary...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-sky-200 bg-sky-100/90 text-xs font-semibold text-slate-800">
                  <th
                    scope="col"
                    className="py-3.5 pl-6 pr-3 whitespace-nowrap"
                  >
                    School Name
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3.5 text-right whitespace-nowrap"
                  >
                    Students
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3.5 text-right whitespace-nowrap"
                  >
                    Boys
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3.5 text-right whitespace-nowrap"
                  >
                    Girls
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3.5 text-right whitespace-nowrap"
                  >
                    A (বিভাগ - ক)
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3.5 text-right whitespace-nowrap"
                  >
                    B (বিভাগ - খ)
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3.5 text-right whitespace-nowrap"
                  >
                    C (বিভাগ - গ)
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3.5 text-right whitespace-nowrap"
                  >
                    D (বিভাগ - ঘ)
                  </th>
                  <th
                    scope="col"
                    className="px-3 py-3.5 text-right whitespace-nowrap"
                  >
                    E (বিভাগ - ঙ)
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap"
                  >
                    Event Entries
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {schoolRows.map((row) => (
                  <tr key={row.schoolName} className="hover:bg-slate-50/70">
                    <td className="py-3.5 pl-6 pr-3 font-medium text-slate-900">
                      {row.schoolName}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {row.totalStudents}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {row.boys}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {row.girls}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {row.groupA}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {row.groupB}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {row.groupC}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {row.groupD}
                    </td>
                    <td className="px-3 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                      {row.groupE}
                    </td>
                    <td className="py-3.5 pl-3 pr-6 text-right font-mono text-xs font-semibold text-blue-700 tabular-nums">
                      {row.totalEventEntries}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
