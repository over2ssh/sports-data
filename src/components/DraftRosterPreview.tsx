import { useMemo, useState } from 'react';
import { AlertTriangle, FileCheck2, Pencil, Trash2 } from 'lucide-react';
import {
  GROUP_DIVISIONS,
  Gender,
  GroupDivision,
  formatGroupLabel,
} from '../types/sports';
import { calculateAge, formatDobDisplay, getEventLabel } from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';
import { DraftStudentEntry } from './RegistrationForm';

interface DraftRosterPreviewProps {
  draftStudents: DraftStudentEntry[];
  onEditDraft: (student: DraftStudentEntry) => void;
  onRemoveDraft: (id: string) => void;
  onClearDrafts: () => void;
  onFinalSubmit: () => void;
  isSubmitting: boolean;
}

export function DraftRosterPreview({
  draftStudents,
  onEditDraft,
  onRemoveDraft,
  onClearDrafts,
  onFinalSubmit,
  isSubmitting,
}: DraftRosterPreviewProps) {
  const [genderFilter, setGenderFilter] = useState<'All' | Gender>('All');
  const [groupFilter, setGroupFilter] = useState<'All' | GroupDivision>('All');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmFinalSubmit, setConfirmFinalSubmit] = useState(false);

  const stats = useMemo(() => {
    let boys = 0;
    let girls = 0;
    let totalEvents = 0;
    for (const s of draftStudents) {
      if (s.gender === 'Boys') boys += 1;
      else girls += 1;
      totalEvents += s.events.length;
    }
    return {
      total: draftStudents.length,
      boys,
      girls,
      totalEvents,
    };
  }, [draftStudents]);

  const filteredDrafts = useMemo(() => {
    return draftStudents.filter((s) => {
      if (genderFilter !== 'All' && s.gender !== genderFilter) return false;
      if (groupFilter !== 'All' && s.group !== groupFilter) return false;
      return true;
    });
  }, [draftStudents, genderFilter, groupFilter]);

  return (
    <section
      aria-labelledby="draft-roster-heading"
      className="flex flex-col overflow-hidden rounded-xl border border-indigo-300 bg-white"
    >
      {/* Summary Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 border-b border-indigo-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="bg-slate-100 px-5 py-4">
          <p className="text-xs font-semibold text-slate-700">Added Students</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {stats.total}
          </p>
        </div>
        <div className="bg-sky-100 px-5 py-4">
          <p className="text-xs font-semibold text-sky-900">Boys Division</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-sky-950 tabular-nums">
            {stats.boys}
          </p>
        </div>
        <div className="bg-rose-100 px-5 py-4">
          <p className="text-xs font-semibold text-rose-900">Girls Division</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-rose-950 tabular-nums">
            {stats.girls}
          </p>
        </div>
        <div className="bg-amber-100 px-5 py-4">
          <p className="text-xs font-semibold text-amber-900">Event Entries</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-950 tabular-nums">
            {stats.totalEvents}
          </p>
        </div>
      </div>

      {/* Header & Preview Filter Tabs */}
      <div className="space-y-3.5 border-b border-indigo-200 bg-indigo-100/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              id="draft-roster-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Registered Students Roster (Preview)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Review all entered students below, edit or remove any entry if needed, then click Final Submit.
            </p>
          </div>

          {draftStudents.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap"
            >
              Clear List
            </button>
          )}
          {confirmClear && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-red-700">
                Clear preview?
              </span>
              <button
                type="button"
                onClick={() => {
                  onClearDrafts();
                  setConfirmClear(false);
                }}
                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter preview by category"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(['All', 'Boys', 'Girls'] as const).map((tab) => {
              const active = genderFilter === tab;
              const label =
                tab === 'All'
                  ? `All (${stats.total})`
                  : tab === 'Boys'
                  ? `Boys (${stats.boys})`
                  : `Girls (${stats.girls})`;
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setGenderFilter(tab)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          <div
            role="tablist"
            aria-label="Filter preview by group"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={groupFilter === 'All'}
              onClick={() => setGroupFilter('All')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                groupFilter === 'All'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Groups
            </button>
            {GROUP_DIVISIONS.map((g) => (
              <button
                key={g.value}
                type="button"
                role="tab"
                aria-selected={groupFilter === g.value}
                onClick={() => setGroupFilter(g.value)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  groupFilter === g.value
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Preview Table or Empty State */}
      {draftStudents.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No students added to preview yet
          </p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500">
            Fill in a student's details on the left and click{' '}
            <span className="font-semibold text-slate-700">Add Student</span>.
            Each added student will appear here before you click Final Submit.
          </p>
        </div>
      ) : filteredDrafts.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No students match the selected Boys/Girls or Group filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setGenderFilter('All');
              setGroupFilter('All');
            }}
            className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Show All Added Students
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th scope="col" className="py-3 pl-5 pr-3 whitespace-nowrap">
                  #
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  Student &amp; Class
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  School
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  Date of Birth
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  Division
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  Events
                </th>
                <th
                  scope="col"
                  className="py-3 pl-3 pr-5 text-right whitespace-nowrap"
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDrafts.map((student, idx) => {
                const age = calculateAge(student.dateOfBirth);
                return (
                  <tr
                    key={student.id}
                    className="transition-colors duration-100 hover:bg-slate-50/80"
                  >
                    <td className="py-3.5 pl-5 pr-3 align-top font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3.5 align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {student.studentName}
                        </span>
                        {student.mergeTargetId && (
                          <span className="inline-flex items-center rounded border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            Merge · BIB #{student.bibNumber ?? '—'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {student.studentClass}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 align-top text-xs text-slate-700 max-w-[170px]">
                      <span className="line-clamp-2">{student.schoolName}</span>
                    </td>
                    <td className="px-3 py-3.5 align-top whitespace-nowrap">
                      <div className="font-mono text-xs text-slate-800 tabular-nums">
                        {formatDobDisplay(student.dateOfBirth)}
                      </div>
                      {age !== null && (
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {age} yrs
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 align-top whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-800">
                        {student.gender}
                        <span
                          className="mx-1.5 text-slate-300"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        {formatGroupLabel(student.group)}
                      </div>
                    </td>
                    <td className="px-3 py-3.5 align-top text-xs text-slate-800">
                      <div className="space-y-0.5">
                        {student.events.map((evId, evIdx) => (
                          <div key={evId} className="whitespace-nowrap">
                            <span className="mr-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                              {evIdx + 1}.
                            </span>
                            <span>{getEventLabel(evId)}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 pl-3 pr-5 align-top text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onEditDraft(student)}
                          aria-label={`Edit ${student.studentName}`}
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-600"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveDraft(student.id)}
                          aria-label={`Remove ${student.studentName}`}
                          className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pre-Final Submit Warning + Footer Bar */}
      {draftStudents.length > 0 && (
        <div className="flex items-start gap-2.5 border-t border-amber-300 bg-amber-50 px-5 py-3 text-xs font-semibold text-amber-950">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <span>
            Check Date of Birth (dd-mm-yyyy) with original Birth Certificate and verify all details carefully before Final Submit. You cannot change or modify any details after Final Submit.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-blue-200 bg-blue-100/80 px-5 py-4">
        <p className="text-xs text-slate-600">
          {draftStudents.length === 0
            ? 'Add at least 1 student to enable Final Submit.'
            : `Ready to submit ${draftStudents.length} ${
                draftStudents.length === 1 ? 'student' : 'students'
              }, allot BIB numbers (starting 101), and generate a printable PDF receipt.`}
        </p>

        <button
          type="button"
          onClick={() => setConfirmFinalSubmit(true)}
          disabled={draftStudents.length === 0 || isSubmitting}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          <FileCheck2 className="h-4 w-4" aria-hidden="true" />
          <span>
            {isSubmitting
              ? 'Submitting...'
              : draftStudents.length > 0
              ? `Final Submit (${draftStudents.length})`
              : 'Final Submit'}
          </span>
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmFinalSubmit}
        title="Confirm Final Submission"
        description={`Check Date of Birth (dd-mm-yyyy) with original Birth Certificate before Final Submit. You cannot change or modify any details after final submit. Ready to submit ${draftStudents.length} ${
          draftStudents.length === 1 ? 'student entry' : 'student entries'
        }?`}
        confirmLabel="Yes, Final Submit"
        cancelLabel="Review Details"
        isBusy={isSubmitting}
        onCancel={() => {
          if (!isSubmitting) setConfirmFinalSubmit(false);
        }}
        onConfirm={() => {
          setConfirmFinalSubmit(false);
          onFinalSubmit();
        }}
      />
    </section>
  );
}
