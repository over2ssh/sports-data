import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Hash,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { StudentRegistration, formatGroupLabel } from '../types/sports';

type ResequenceSortOrder =
  | 'school_group_name'
  | 'group_gender_school'
  | 'created_asc'
  | 'current_bib';

interface BibManagerModalProps {
  isOpen: boolean;
  registrations: StudentRegistration[];
  currentNextBibCounter: number;
  onClose: () => void;
  onSaveBulkBibs: (
    updates: Array<{ id: string; bibNumber: number }>,
    nextCounterBib?: number
  ) => Promise<void>;
  onResetCounterOnly: (nextCounterBib: number) => Promise<void>;
}

const STARTING_BIB = 101;
const MAX_BIB = 999999;

export function BibManagerModal({
  isOpen,
  registrations,
  currentNextBibCounter,
  onClose,
  onSaveBulkBibs,
  onResetCounterOnly,
}: BibManagerModalProps) {
  const [draftBibs, setDraftBibs] = useState<Record<string, string>>({});
  const [startBibInput, setStartBibInput] = useState<string>('101');
  const [sortOrder, setSortOrder] =
    useState<ResequenceSortOrder>('school_group_name');
  const [counterInput, setCounterInput] = useState<string>(
    String(currentNextBibCounter)
  );
  const [syncCounterOnSave, setSyncCounterOnSave] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [schoolFilter, setSchoolFilter] = useState<string>('All');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const initialMap: Record<string, string> = {};
    for (const r of registrations) {
      initialMap[r.id] = r.bibNumber !== undefined ? String(r.bibNumber) : '';
    }
    setDraftBibs(initialMap);
    setStartBibInput('101');
    setCounterInput(String(currentNextBibCounter));
    setSyncCounterOnSave(true);
    setSearchTerm('');
    setSchoolFilter('All');
    setErrorMsg(null);
  }, [isOpen, registrations, currentNextBibCounter]);

  const schoolOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of registrations) {
      if (r.schoolName) set.add(r.schoolName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [registrations]);

  const sortedRegistrations = useMemo(() => {
    const copy = [...registrations];
    copy.sort((a, b) => {
      if (sortOrder === 'school_group_name') {
        return (
          a.schoolName.localeCompare(b.schoolName) ||
          a.group.localeCompare(b.group) ||
          a.gender.localeCompare(b.gender) ||
          a.studentName.localeCompare(b.studentName)
        );
      }
      if (sortOrder === 'group_gender_school') {
        return (
          a.group.localeCompare(b.group) ||
          a.gender.localeCompare(b.gender) ||
          a.schoolName.localeCompare(b.schoolName) ||
          a.studentName.localeCompare(b.studentName)
        );
      }
      if (sortOrder === 'created_asc') {
        return a.createdAt.localeCompare(b.createdAt);
      }
      return (
        (a.bibNumber ?? MAX_BIB) - (b.bibNumber ?? MAX_BIB) ||
        a.createdAt.localeCompare(b.createdAt)
      );
    });
    return copy;
  }, [registrations, sortOrder]);

  const visibleRegistrations = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return sortedRegistrations.filter((r) => {
      if (schoolFilter !== 'All' && r.schoolName !== schoolFilter) return false;
      if (!q) return true;
      const currentDraft = draftBibs[r.id] ?? '';
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.schoolName.toLowerCase().includes(q) ||
        (r.bibNumber !== undefined && String(r.bibNumber).includes(q)) ||
        currentDraft.includes(q)
      );
    });
  }, [sortedRegistrations, schoolFilter, searchTerm, draftBibs]);

  const validationSummary = useMemo(() => {
    const counts = new Map<number, number>();
    const invalidIds = new Set<string>();
    const changedUpdates: Array<{ id: string; bibNumber: number }> = [];
    let maxAssigned = STARTING_BIB - 1;

    for (const r of registrations) {
      const raw = (draftBibs[r.id] ?? '').trim();
      const parsed = Number(raw);
      if (
        !raw ||
        !Number.isInteger(parsed) ||
        parsed < STARTING_BIB ||
        parsed > MAX_BIB
      ) {
        invalidIds.add(r.id);
        continue;
      }
      counts.set(parsed, (counts.get(parsed) ?? 0) + 1);
      if (parsed > maxAssigned) {
        maxAssigned = parsed;
      }
      if (r.bibNumber !== parsed) {
        changedUpdates.push({ id: r.id, bibNumber: parsed });
      }
    }

    const duplicateBibs = new Set<number>();
    for (const [bib, count] of counts.entries()) {
      if (count > 1) {
        duplicateBibs.add(bib);
      }
    }

    return {
      invalidIds,
      duplicateBibs,
      changedUpdates,
      maxAssigned,
    };
  }, [registrations, draftBibs]);

  if (!isOpen) return null;

  const handleApplySequentialPreview = () => {
    setErrorMsg(null);
    const parsedStart = Number(startBibInput.trim());
    if (
      !startBibInput.trim() ||
      !Number.isInteger(parsedStart) ||
      parsedStart < STARTING_BIB ||
      parsedStart > MAX_BIB
    ) {
      setErrorMsg(
        `Starting BIB number must be a whole number (${STARTING_BIB} or higher).`
      );
      return;
    }

    if (parsedStart + sortedRegistrations.length > MAX_BIB) {
      setErrorMsg('BIB range exceeds maximum allowed limit.');
      return;
    }

    const nextDrafts: Record<string, string> = {};
    sortedRegistrations.forEach((r, idx) => {
      nextDrafts[r.id] = String(parsedStart + idx);
    });
    setDraftBibs(nextDrafts);
    setCounterInput(String(parsedStart + sortedRegistrations.length));
    setSyncCounterOnSave(true);
  };

  const handleCounterResetOnly = async (targetVal?: number) => {
    if (isSaving) return;
    setErrorMsg(null);
    const val = targetVal ?? Number(counterInput.trim());
    if (!Number.isInteger(val) || val < STARTING_BIB || val > MAX_BIB) {
      setErrorMsg(
        `Next BIB counter must be a whole number (${STARTING_BIB}–${MAX_BIB}).`
      );
      return;
    }

    setIsSaving(true);
    try {
      await onResetCounterOnly(val);
      setCounterInput(String(val));
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update BIB counter.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAll = async () => {
    if (isSaving) return;
    setErrorMsg(null);

    if (validationSummary.invalidIds.size > 0) {
      setErrorMsg(
        `Every candidate must have a valid BIB number (${STARTING_BIB} or higher).`
      );
      return;
    }

    if (validationSummary.duplicateBibs.size > 0) {
      const list = Array.from(validationSummary.duplicateBibs)
        .sort((a, b) => a - b)
        .map((n) => `#${n}`)
        .join(', ');
      setErrorMsg(
        `Duplicate BIB numbers detected (${list}). Ensure each candidate has a unique BIB number before saving.`
      );
      return;
    }

    let nextCounterToWrite: number | undefined;
    if (syncCounterOnSave) {
      const parsedCounter = Number(counterInput.trim());
      if (
        !counterInput.trim() ||
        !Number.isInteger(parsedCounter) ||
        parsedCounter < STARTING_BIB ||
        parsedCounter > MAX_BIB
      ) {
        setErrorMsg(
          `Next auto-allotted BIB counter must be a whole number (${STARTING_BIB} or higher).`
        );
        return;
      }
      if (parsedCounter !== currentNextBibCounter) {
        nextCounterToWrite = parsedCounter;
      }
    }

    if (
      validationSummary.changedUpdates.length === 0 &&
      nextCounterToWrite === undefined
    ) {
      onClose();
      return;
    }

    setIsSaving(true);
    try {
      await onSaveBulkBibs(
        validationSummary.changedUpdates,
        nextCounterToWrite
      );
      onClose();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save BIB updates.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bib-manager-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-[1px]"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-blue-200 bg-gradient-to-r from-blue-50 via-sky-50 to-indigo-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-700 text-white">
              <Hash className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="bib-manager-title"
                className="font-display text-base font-bold text-slate-900"
              >
                Reset &amp; Change Candidate BIB Numbers
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Re-number all candidates sequentially or manually edit individual BIB numbers before printing event sheets.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            aria-label="Close BIB manager"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-white/80 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Controls Strip */}
        <div className="grid grid-cols-1 gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4 lg:grid-cols-12">
          {/* Sequential Re-number Control */}
          <div className="rounded-lg border border-sky-200 bg-white p-3.5 lg:col-span-7">
            <p className="text-xs font-bold text-slate-800">
              1. Reset / Re-sequence All Candidate BIBs
            </p>
            <div className="mt-2.5 flex flex-wrap items-end gap-2.5">
              <div>
                <label
                  htmlFor="start-bib-input"
                  className="block text-[11px] font-semibold text-slate-600"
                >
                  Start From
                </label>
                <input
                  id="start-bib-input"
                  type="number"
                  min={STARTING_BIB}
                  max={MAX_BIB}
                  value={startBibInput}
                  onChange={(e) => setStartBibInput(e.target.value)}
                  className="mt-1 w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="min-w-[180px] flex-1">
                <label
                  htmlFor="resequence-order"
                  className="block text-[11px] font-semibold text-slate-600"
                >
                  Numbering Order
                </label>
                <select
                  id="resequence-order"
                  value={sortOrder}
                  onChange={(e) =>
                    setSortOrder(e.target.value as ResequenceSortOrder)
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="school_group_name">
                    By School, Group &amp; Student Name
                  </option>
                  <option value="group_gender_school">
                    By Group, Category &amp; School
                  </option>
                  <option value="created_asc">
                    By Registration Order (Oldest First)
                  </option>
                  <option value="current_bib">By Current BIB Number</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleApplySequentialPreview}
                disabled={registrations.length === 0 || isSaving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Re-number Preview</span>
              </button>
            </div>
          </div>

          {/* BIB Counter Control */}
          <div className="rounded-lg border border-indigo-200 bg-white p-3.5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                2. Next Auto-Allotted BIB Counter
              </p>
              <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-800">
                Current: #{currentNextBibCounter}
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-end gap-2">
              <div>
                <label
                  htmlFor="next-bib-counter-input"
                  className="block text-[11px] font-semibold text-slate-600"
                >
                  Next BIB
                </label>
                <input
                  id="next-bib-counter-input"
                  type="number"
                  min={STARTING_BIB}
                  max={MAX_BIB}
                  value={counterInput}
                  onChange={(e) => setCounterInput(e.target.value)}
                  className="mt-1 w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => handleCounterResetOnly(STARTING_BIB)}
                disabled={isSaving}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Reset to 101
              </button>

              <button
                type="button"
                onClick={() => handleCounterResetOnly()}
                disabled={isSaving}
                className="rounded-lg bg-indigo-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 whitespace-nowrap"
              >
                Save Counter
              </button>
            </div>
            <label className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-600">
              <input
                type="checkbox"
                checked={syncCounterOnSave}
                onChange={(e) => setSyncCounterOnSave(e.target.checked)}
                className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Also update Next Auto BIB when saving candidate changes</span>
            </label>
          </div>
        </div>

        {/* Search & Filter Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter candidates by name, school, or BIB..."
              aria-label="Filter candidates in BIB manager"
              className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter BIB list by school"
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Schools ({registrations.length})</option>
            {schoolOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {/* Scrollable Candidate BIB Table */}
        <div className="flex-1 overflow-y-auto">
          {registrations.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              No registered candidates found. You can still reset the Next Auto-Allotted BIB Counter above.
            </div>
          ) : visibleRegistrations.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              No candidates match your filter.
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-100 text-[11px] font-semibold text-slate-700">
                <tr>
                  <th className="py-2.5 pl-6 pr-2 whitespace-nowrap">#</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">
                    Student Name
                  </th>
                  <th className="px-3 py-2.5 whitespace-nowrap">School</th>
                  <th className="px-3 py-2.5 whitespace-nowrap">Division</th>
                  <th className="px-3 py-2.5 text-center whitespace-nowrap">
                    Current BIB
                  </th>
                  <th className="py-2.5 pl-3 pr-6 text-right whitespace-nowrap">
                    New BIB No.
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRegistrations.map((entry, idx) => {
                  const rawVal = (draftBibs[entry.id] ?? '').trim();
                  const parsed = Number(rawVal);
                  const isInvalid = validationSummary.invalidIds.has(entry.id);
                  const isDuplicate =
                    !isInvalid && validationSummary.duplicateBibs.has(parsed);
                  const isModified = !isInvalid && entry.bibNumber !== parsed;

                  return (
                    <tr
                      key={entry.id}
                      className={
                        isInvalid || isDuplicate
                          ? 'bg-red-50/70'
                          : isModified
                            ? 'bg-blue-50/60'
                            : 'hover:bg-slate-50/70'
                      }
                    >
                      <td className="py-2.5 pl-6 pr-2 font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">
                          {entry.studentName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {entry.studentClass}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">
                        {entry.schoolName}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                            entry.gender === 'Boys'
                              ? 'bg-sky-100 text-sky-900'
                              : 'bg-rose-100 text-rose-900'
                          }`}
                        >
                          {entry.gender} · {formatGroupLabel(entry.group)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-600 tabular-nums">
                        {entry.bibNumber ?? '—'}
                      </td>
                      <td className="py-2 pl-3 pr-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          <input
                            type="number"
                            min={STARTING_BIB}
                            max={MAX_BIB}
                            aria-label={`BIB number for ${entry.studentName}`}
                            value={draftBibs[entry.id] ?? ''}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setDraftBibs((prev) => ({
                                ...prev,
                                [entry.id]: nextVal,
                              }));
                              setErrorMsg(null);
                            }}
                            className={`w-24 rounded-md border px-2.5 py-1 text-right font-mono text-xs font-bold tabular-nums focus:outline-none ${
                              isInvalid || isDuplicate
                                ? 'border-red-500 bg-white text-red-700 focus:border-red-600'
                                : isModified
                                  ? 'border-blue-500 bg-white text-blue-800 focus:border-blue-700'
                                  : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600'
                            }`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          {(errorMsg || validationSummary.duplicateBibs.size > 0) && (
            <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <span>
                {errorMsg ??
                  `Duplicate BIB numbers detected: ${Array.from(
                    validationSummary.duplicateBibs
                  )
                    .sort((a, b) => a - b)
                    .map((n) => `#${n}`)
                    .join(', ')}. Each candidate must have a unique BIB number.`}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {validationSummary.changedUpdates.length}
              </span>{' '}
              {validationSummary.changedUpdates.length === 1
                ? 'candidate BIB modified'
                : 'candidate BIBs modified'}
              {validationSummary.maxAssigned >= STARTING_BIB && (
                <span className="ml-2 text-slate-500">
                  · Highest assigned:{' '}
                  <span className="font-mono font-semibold text-slate-700">
                    #{validationSummary.maxAssigned}
                  </span>
                </span>
              )}
            </p>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAll}
                disabled={
                  isSaving ||
                  validationSummary.invalidIds.size > 0 ||
                  validationSummary.duplicateBibs.size > 0
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isSaving ? 'Saving BIB Updates...' : 'Save All BIB Changes'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
