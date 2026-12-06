import { useMemo, useState } from 'react';
import {
  AlertCircle,
  FileDown,
  PlusCircle,
  Printer,
  School,
  Search,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  EventResultRecord,
  GROUP_DIVISIONS,
  Gender,
  GroupDivision,
  ResultPosition,
  SPORTS_EVENTS,
  SportsEventId,
  StudentRegistration,
  formatGroupLabel,
} from '../types/sports';
import {
  SchoolWiseWinnerStudent,
  generateEventResultsPdf,
  generateSchoolWiseWinnersPdf,
} from '../utils/pdfReceipt';
import {
  formatDobDisplay,
  getEventLabel,
  getEventPdfLabel,
} from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';

interface ResultsListViewProps {
  results: EventResultRecord[];
  registrations: StudentRegistration[];
  schools: string[];
  isLoading: boolean;
  loadError: string | null;
  onDeleteResult: (id: string) => Promise<void>;
  onOpenResultEntry: () => void;
}

interface ResolvedResultRow {
  id: string;
  position: ResultPosition;
  eventId: SportsEventId;
  eventLabel: string;
  pdfEventLabel: string;
  bibNumber: number;
  studentName: string;
  schoolName: string;
  dateOfBirth: string;
  gender: Gender;
  group: GroupDivision;
  fetchedLiveByBib: boolean;
}

const EVENT_ORDER = new Map<SportsEventId, number>(
  SPORTS_EVENTS.map((ev, index) => [ev.id, index])
);

export function ResultsListView({
  results,
  registrations,
  schools,
  isLoading,
  loadError,
  onDeleteResult,
  onOpenResultEntry,
}: ResultsListViewProps) {
  const [selectedEvent, setSelectedEvent] = useState<'All' | SportsEventId>(
    'All'
  );
  const [selectedGroup, setSelectedGroup] = useState<'All' | GroupDivision>(
    'All'
  );
  const [selectedGender, setSelectedGender] = useState<'All' | Gender>('All');
  const [selectedPosition, setSelectedPosition] = useState<
    'All' | ResultPosition
  >('All');
  const [selectedSchool, setSelectedSchool] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [viewMode, setViewMode] = useState<'entries' | 'school_wise'>(
    'entries'
  );
  const [pendingDelete, setPendingDelete] = useState<ResolvedResultRow | null>(
    null
  );
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const registrationsByBib = useMemo(() => {
    const map = new Map<number, StudentRegistration>();
    for (const reg of registrations) {
      if (typeof reg.bibNumber === 'number') {
        map.set(reg.bibNumber, reg);
      }
    }
    return map;
  }, [registrations]);

  const resolvedRows = useMemo<ResolvedResultRow[]>(() => {
    return results
      .map((res) => {
        const liveStudent = registrationsByBib.get(res.bibNumber);
        return {
          id: res.id,
          position: res.position,
          eventId: res.eventId,
          eventLabel: getEventLabel(res.eventId),
          pdfEventLabel: getEventPdfLabel(res.eventId),
          bibNumber: res.bibNumber,
          studentName: liveStudent?.studentName ?? res.studentName,
          schoolName: liveStudent?.schoolName ?? res.schoolName,
          dateOfBirth: liveStudent?.dateOfBirth ?? res.dateOfBirth,
          gender: liveStudent?.gender ?? res.gender,
          group: liveStudent?.group ?? res.group,
          fetchedLiveByBib: Boolean(liveStudent),
        };
      })
      .sort((a, b) => {
        const evDiff =
          (EVENT_ORDER.get(a.eventId) ?? 999) -
          (EVENT_ORDER.get(b.eventId) ?? 999);
        if (evDiff !== 0) return evDiff;
        const grpDiff = a.group.localeCompare(b.group);
        if (grpDiff !== 0) return grpDiff;
        if (a.gender !== b.gender) return a.gender === 'Boys' ? -1 : 1;
        if (a.position !== b.position) return a.position === 'First' ? -1 : 1;
        return a.bibNumber - b.bibNumber;
      });
  }, [results, registrationsByBib]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return resolvedRows.filter((row) => {
      if (selectedEvent !== 'All' && row.eventId !== selectedEvent) return false;
      if (selectedGroup !== 'All' && row.group !== selectedGroup) return false;
      if (selectedGender !== 'All' && row.gender !== selectedGender)
        return false;
      if (selectedPosition !== 'All' && row.position !== selectedPosition)
        return false;
      if (selectedSchool !== 'All' && row.schoolName !== selectedSchool)
        return false;
      if (q) {
        const haystack =
          `${row.bibNumber} ${row.studentName} ${row.schoolName} ${row.eventLabel}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    resolvedRows,
    selectedEvent,
    selectedGroup,
    selectedGender,
    selectedPosition,
    selectedSchool,
    searchTerm,
  ]);

  const schoolOptions = useMemo(() => {
    const set = new Set<string>(schools);
    for (const row of resolvedRows) {
      if (row.schoolName) set.add(row.schoolName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [schools, resolvedRows]);

  const firstCount = filteredRows.filter((r) => r.position === 'First').length;
  const secondCount = filteredRows.filter(
    (r) => r.position === 'Second'
  ).length;

  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    parts.push(
      selectedEvent === 'All' ? 'All Events' : getEventLabel(selectedEvent)
    );
    parts.push(
      selectedGroup === 'All' ? 'All Groups' : formatGroupLabel(selectedGroup)
    );
    parts.push(selectedGender === 'All' ? 'Boys & Girls' : selectedGender);
    parts.push(
      selectedPosition === 'All'
        ? 'First & Second'
        : `${selectedPosition} Place`
    );
    if (selectedSchool !== 'All') {
      parts.push(selectedSchool);
    }
    return parts.join(' · ');
  }, [
    selectedEvent,
    selectedGroup,
    selectedGender,
    selectedPosition,
    selectedSchool,
  ]);

  const schoolWiseWinnerSections = useMemo(() => {
    const bySchool = new Map<
      string,
      Map<
        number,
        SchoolWiseWinnerStudent & {
          winKeys: Set<string>;
          winsWithEventId: Array<{
            eventId: SportsEventId;
            eventLabel: string;
            pdfEventLabel: string;
            position: ResultPosition;
          }>;
        }
      >
    >();

    for (const row of filteredRows) {
      const schoolKey = row.schoolName.trim() || 'Unknown School';
      let winnersByBib = bySchool.get(schoolKey);
      if (!winnersByBib) {
        winnersByBib = new Map();
        bySchool.set(schoolKey, winnersByBib);
      }

      let studentEntry = winnersByBib.get(row.bibNumber);
      if (!studentEntry) {
        const liveStudent = registrationsByBib.get(row.bibNumber);
        studentEntry = {
          bibNumber: row.bibNumber,
          studentName: row.studentName,
          studentClass: liveStudent?.studentClass,
          dateOfBirth: row.dateOfBirth,
          gender: row.gender,
          group: row.group,
          wins: [],
          winKeys: new Set<string>(),
          winsWithEventId: [],
        };
        winnersByBib.set(row.bibNumber, studentEntry);
      }

      const winKey = `${row.eventId}_${row.position}`;
      if (!studentEntry.winKeys.has(winKey)) {
        studentEntry.winKeys.add(winKey);
        studentEntry.winsWithEventId.push({
          eventId: row.eventId,
          eventLabel: row.eventLabel,
          pdfEventLabel: row.pdfEventLabel,
          position: row.position,
        });
      }
    }

    return Array.from(bySchool.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([schoolName, winnersByBib]) => {
        const winners: SchoolWiseWinnerStudent[] = Array.from(
          winnersByBib.values()
        )
          .map((entry) => {
            const sortedWins = [...entry.winsWithEventId].sort((a, b) => {
              if (a.position !== b.position) {
                return a.position === 'First' ? -1 : 1;
              }
              return (
                (EVENT_ORDER.get(a.eventId) ?? 999) -
                (EVENT_ORDER.get(b.eventId) ?? 999)
              );
            });
            return {
              bibNumber: entry.bibNumber,
              studentName: entry.studentName,
              studentClass: entry.studentClass,
              dateOfBirth: entry.dateOfBirth,
              gender: entry.gender,
              group: entry.group,
              wins: sortedWins.map(
                ({ eventLabel, pdfEventLabel, position }) => ({
                  eventLabel,
                  pdfEventLabel,
                  position,
                })
              ),
            };
          })
          .sort((a, b) => {
            if (a.bibNumber !== b.bibNumber) return a.bibNumber - b.bibNumber;
            return a.studentName.localeCompare(b.studentName);
          });

        return {
          schoolName,
          winners,
        };
      });
  }, [filteredRows, registrationsByBib]);

  const totalUniqueWinners = useMemo(
    () =>
      schoolWiseWinnerSections.reduce(
        (sum, sec) => sum + sec.winners.length,
        0
      ),
    [schoolWiseWinnerSections]
  );

  const pdfFilterSummary = useMemo(() => {
    const parts: string[] = [];
    parts.push(
      selectedEvent === 'All' ? 'All Events' : getEventPdfLabel(selectedEvent)
    );
    parts.push(
      selectedGroup === 'All' ? 'All Groups' : `Group-${selectedGroup}`
    );
    parts.push(selectedGender === 'All' ? 'Boys & Girls' : selectedGender);
    parts.push(
      selectedPosition === 'All'
        ? 'First & Second'
        : `${selectedPosition} Place`
    );
    if (selectedSchool !== 'All') {
      parts.push(selectedSchool);
    }
    return parts.join(' · ');
  }, [
    selectedEvent,
    selectedGroup,
    selectedGender,
    selectedPosition,
    selectedSchool,
  ]);

  const handleDownloadPdf = () => {
    generateEventResultsPdf({
      rows: filteredRows.map((r) => ({
        position: r.position,
        eventLabel: r.pdfEventLabel,
        bibNumber: r.bibNumber,
        studentName: r.studentName,
        schoolName: r.schoolName,
        dateOfBirth: r.dateOfBirth,
        gender: r.gender,
        group: r.group,
      })),
      filterSummary: pdfFilterSummary,
    });
  };

  const handleDownloadSchoolWisePdf = () => {
    generateSchoolWiseWinnersPdf({
      schoolSections: schoolWiseWinnerSections,
      filterSummary: pdfFilterSummary,
    });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await onDeleteResult(pendingDelete.id);
      setPendingDelete(null);
    } catch (err) {
      const raw =
        err instanceof Error ? err.message : 'Unable to delete event result.';
      let readable = raw;
      if (raw.startsWith('{')) {
        try {
          const parsed = JSON.parse(raw) as { error?: string };
          if (typeof parsed.error === 'string' && parsed.error.trim()) {
            readable = parsed.error;
          }
        } catch {
          // Keep original message
        }
      }
      setDeleteError(readable);
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Screen Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Saved Event Results
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Winners saved from Result Entry with participant name, school name,
            and date of birth automatically fetched by BIB number.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenResultEntry}
            className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
          >
            <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Result</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSchoolWisePdf}
            disabled={schoolWiseWinnerSections.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
          >
            <School className="h-3.5 w-3.5" aria-hidden="true" />
            <span>School-Wise Winners PDF</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Results</span>
          </button>
        </div>
      </div>

      {/* Print-Only Header */}
      <div className="hidden border-b-2 border-slate-900 pb-3 print:block">
        <div className="flex items-end justify-between">
          <div>
            <h1 className="font-display text-lg font-bold uppercase tracking-tight text-slate-900">
              Panchayet Level Sports 2026
            </h1>
            <p className="text-xs font-semibold text-slate-700">
              Kumursha Anchal Level Sports · Official Event Winners &amp;
              Results
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              {filterSummaryText}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-600">
            <p className="font-semibold text-slate-900">
              Total Entries: {filteredRows.length}
            </p>
            <p>
              First: {firstCount} · Second: {secondCount}
            </p>
          </div>
        </div>
      </div>

      {(loadError || deleteError) && (
        <div className="no-print flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
          <span>{deleteError ?? loadError}</span>
        </div>
      )}

      {/* Filters Bar */}
      <div className="no-print rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label
              htmlFor="results-filter-event"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Event
            </label>
            <select
              id="results-filter-event"
              value={selectedEvent}
              onChange={(e) =>
                setSelectedEvent(e.target.value as 'All' | SportsEventId)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Events</option>
              {SPORTS_EVENTS.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="results-filter-group"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Group
            </label>
            <select
              id="results-filter-group"
              value={selectedGroup}
              onChange={(e) =>
                setSelectedGroup(e.target.value as 'All' | GroupDivision)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Groups</option>
              {GROUP_DIVISIONS.map((grp) => (
                <option key={grp.value} value={grp.value}>
                  {grp.label} ({grp.subtitle})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="results-filter-gender"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Division
            </label>
            <select
              id="results-filter-gender"
              value={selectedGender}
              onChange={(e) =>
                setSelectedGender(e.target.value as 'All' | Gender)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">Boys &amp; Girls</option>
              <option value="Boys">Boys</option>
              <option value="Girls">Girls</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="results-filter-position"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Position
            </label>
            <select
              id="results-filter-position"
              value={selectedPosition}
              onChange={(e) =>
                setSelectedPosition(e.target.value as 'All' | ResultPosition)
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">First &amp; Second</option>
              <option value="First">First Only</option>
              <option value="Second">Second Only</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="results-filter-school"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              School
            </label>
            <select
              id="results-filter-school"
              value={selectedSchool}
              onChange={(e) => setSelectedSchool(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Schools</option>
              {schoolOptions.map((sch) => (
                <option key={sch} value={sch}>
                  {sch}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="results-filter-search"
              className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500"
            >
              Search BIB / Name
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="results-filter-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="BIB or student..."
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Results Table / School-Wise Merged View */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Trophy className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>
                {viewMode === 'entries'
                  ? `Showing ${filteredRows.length} of ${resolvedRows.length} saved results`
                  : `${totalUniqueWinners} winning ${
                      totalUniqueWinners === 1 ? 'student' : 'students'
                    } across ${schoolWiseWinnerSections.length} ${
                      schoolWiseWinnerSections.length === 1
                        ? 'school'
                        : 'schools'
                    }`}
              </span>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('entries')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'entries'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Event Entries
              </button>
              <button
                type="button"
                onClick={() => setViewMode('school_wise')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                  viewMode === 'school_wise'
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                School-Wise (Merged)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-4 font-mono">
            <span>First: {firstCount}</span>
            <span>Second: {secondCount}</span>
          </div>
        </div>

        {isLoading ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            Loading saved results...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              {resolvedRows.length === 0
                ? 'No event results have been submitted yet.'
                : 'No results match the selected filters.'}
            </p>
            {resolvedRows.length === 0 && (
              <button
                type="button"
                onClick={onOpenResultEntry}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800"
              >
                <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Go to Result Entry</span>
              </button>
            )}
          </div>
        ) : viewMode === 'school_wise' ? (
          <div className="divide-y divide-slate-200">
            {schoolWiseWinnerSections.map((section) => (
              <section
                key={section.schoolName}
                className="p-5 print:break-inside-avoid print:px-0 print:py-3"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {section.schoolName}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {section.winners.length} winning{' '}
                      {section.winners.length === 1 ? 'student' : 'students'}{' '}
                      (two-event winners merged into one row)
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-sm print:text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                        <th scope="col" className="py-2.5 pl-4 pr-3">
                          #
                        </th>
                        <th scope="col" className="px-3 py-2.5">
                          BIB No.
                        </th>
                        <th scope="col" className="px-3 py-2.5">
                          Winner Name
                        </th>
                        <th scope="col" className="px-3 py-2.5">
                          Division
                        </th>
                        <th
                          scope="col"
                          className="px-3 py-2.5 whitespace-nowrap"
                        >
                          Date of Birth
                        </th>
                        <th scope="col" className="py-2.5 pl-3 pr-4">
                          Won Events &amp; Positions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {section.winners.map((winner, idx) => (
                        <tr
                          key={`${section.schoolName}_${winner.bibNumber}`}
                          className="hover:bg-slate-50/70"
                        >
                          <td className="py-2.5 pl-4 pr-3 font-mono text-xs text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs font-bold text-blue-700 whitespace-nowrap">
                            #{winner.bibNumber}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {winner.studentName}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-slate-700 whitespace-nowrap">
                            {winner.gender} · {formatGroupLabel(winner.group)}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {formatDobDisplay(winner.dateOfBirth)}
                          </td>
                          <td className="py-2.5 pl-3 pr-4">
                            <div className="flex flex-wrap gap-1.5">
                              {winner.wins.map((win) => (
                                <span
                                  key={`${win.eventLabel}_${win.position}`}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                                    win.position === 'First'
                                      ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300'
                                      : 'bg-slate-100 text-slate-800 ring-1 ring-slate-300'
                                  }`}
                                >
                                  <span>{win.eventLabel}</span>
                                  <span>({win.position})</span>
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm print:text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <th scope="col" className="py-3 pl-5 pr-3">
                    #
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Event Name
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Division
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Position
                  </th>
                  <th scope="col" className="px-3 py-3">
                    BIB No.
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Participant Name
                  </th>
                  <th scope="col" className="px-3 py-3">
                    School Name
                  </th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">
                    Date of Birth
                  </th>
                  <th
                    scope="col"
                    className="no-print py-3 pl-3 pr-5 text-right"
                  >
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRows.map((row, idx) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="py-3 pl-5 pr-3 font-mono text-xs text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-900">
                      {row.eventLabel}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-700 whitespace-nowrap">
                      {row.gender} · {formatGroupLabel(row.group)}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${
                          row.position === 'First'
                            ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300'
                            : 'bg-slate-100 text-slate-800 ring-1 ring-slate-300'
                        }`}
                      >
                        {row.position}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs font-bold text-blue-700 whitespace-nowrap">
                      #{row.bibNumber}
                    </td>
                    <td className="px-3 py-3 font-semibold text-slate-900">
                      {row.studentName}
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {row.schoolName}
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {formatDobDisplay(row.dateOfBirth)}
                    </td>
                    <td className="no-print py-3 pl-3 pr-5 text-right">
                      <button
                        type="button"
                        onClick={() => setPendingDelete(row)}
                        aria-label={`Delete ${row.position} result for ${row.studentName}`}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Delete Saved Result"
        description={
          pendingDelete
            ? `Remove ${pendingDelete.position} place for ${pendingDelete.eventLabel} (${pendingDelete.gender} · ${formatGroupLabel(pendingDelete.group)}) assigned to ${pendingDelete.studentName} (BIB #${pendingDelete.bibNumber})?`
            : ''
        }
        confirmLabel="Delete Result"
        isBusy={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!isDeleting) setPendingDelete(null);
        }}
      />
    </div>
  );
}
