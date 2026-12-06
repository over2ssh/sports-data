import { useMemo, useState } from 'react';
import { FileDown, Printer } from 'lucide-react';
import {
  GROUP_DIVISIONS,
  Gender,
  GroupDivision,
  SPORTS_EVENTS,
  SportsEventId,
  StudentRegistration,
  formatGroupLabel,
} from '../types/sports';
import { generateEventSheetPdf } from '../utils/pdfReceipt';

interface EventSheetsViewProps {
  registrations: StudentRegistration[];
  schools: string[];
}

export function EventSheetsView({
  registrations,
  schools,
}: EventSheetsViewProps) {
  const [selectedEvent, setSelectedEvent] = useState<SportsEventId>(
    SPORTS_EVENTS[0].id
  );
  const [selectedGender, setSelectedGender] = useState<'All' | Gender>('All');
  const [selectedGroup, setSelectedGroup] = useState<'All' | GroupDivision>(
    'All'
  );
  const [selectedSchool, setSelectedSchool] = useState<string>('All');

  const eventCounts = useMemo(() => {
    const counts: Record<SportsEventId, number> = {
      shuttle_race: 0,
      '50m_race': 0,
      '75m_race': 0,
      '100m_race': 0,
      '200m_race': 0,
      long_jump: 0,
      high_jump: 0,
      yogasana: 0,
      gymnastics: 0,
      cricket_ball_throw: 0,
    };
    for (const r of registrations) {
      if (selectedGender !== 'All' && r.gender !== selectedGender) continue;
      for (const ev of r.events) {
        if (ev in counts) {
          counts[ev] += 1;
        }
      }
    }
    return counts;
  }, [registrations, selectedGender]);

  const activeEventDef = SPORTS_EVENTS.find((e) => e.id === selectedEvent)!;

  const filteredByEvent = useMemo(() => {
    return registrations.filter((r) => {
      if (!r.events.includes(selectedEvent)) return false;
      if (selectedGender !== 'All' && r.gender !== selectedGender) return false;
      if (selectedGroup !== 'All' && r.group !== selectedGroup) return false;
      if (selectedSchool !== 'All' && r.schoolName !== selectedSchool)
        return false;
      return true;
    });
  }, [
    registrations,
    selectedEvent,
    selectedGender,
    selectedGroup,
    selectedSchool,
  ]);

  const boysEntries = useMemo(
    () =>
      filteredByEvent
        .filter((r) => r.gender === 'Boys')
        .sort((a, b) => {
          const groupCmp = a.group.localeCompare(b.group);
          if (groupCmp !== 0) return groupCmp;
          return (a.bibNumber ?? 999999) - (b.bibNumber ?? 999999);
        }),
    [filteredByEvent]
  );

  const girlsEntries = useMemo(
    () =>
      filteredByEvent
        .filter((r) => r.gender === 'Girls')
        .sort((a, b) => {
          const groupCmp = a.group.localeCompare(b.group);
          if (groupCmp !== 0) return groupCmp;
          return (a.bibNumber ?? 999999) - (b.bibNumber ?? 999999);
        }),
    [filteredByEvent]
  );

  const visibleCount =
    selectedGender === 'Boys'
      ? boysEntries.length
      : selectedGender === 'Girls'
        ? girlsEntries.length
        : boysEntries.length + girlsEntries.length;

  const handleDownloadPdf = () => {
    generateEventSheetPdf({
      eventLabel: activeEventDef.pdfLabel,
      groupFilter: selectedGroup,
      schoolFilter: selectedSchool,
      genderFilter: selectedGender,
      boysEntries,
      girlsEntries,
    });
  };

  const renderDivisionSheet = (
    division: Gender,
    entries: StudentRegistration[]
  ) => (
    <div
      className={`overflow-hidden rounded-xl border bg-white ${
        division === 'Boys' ? 'border-sky-300' : 'border-rose-300'
      }`}
    >
      <div
        className={`flex items-center justify-between border-b px-5 py-4 print:px-3 print:py-1.5 ${
          division === 'Boys'
            ? 'border-sky-200 bg-sky-100'
            : 'border-rose-200 bg-rose-100'
        }`}
      >
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 print:text-sm">
            {division} Division — {activeEventDef.label}
          </h3>
          <p className="mt-0.5 text-xs text-slate-600 print:text-[11px]">
            {selectedGroup === 'All'
              ? 'All Groups (A–E)'
              : formatGroupLabel(selectedGroup)}
            <span className="mx-1.5 text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">{entries.length}</span>{' '}
            {entries.length === 1 ? 'participant' : 'participants'}
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-slate-500 print:py-4">
          No {division.toLowerCase()} registered for {activeEventDef.label}{' '}
          under the current filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm print:text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600 print:text-[11px]">
                <th scope="col" className="py-2.5 pl-5 pr-3 whitespace-nowrap print:py-1 print:pl-2.5 print:pr-1.5">
                  #
                </th>
                <th scope="col" className="px-3 py-2.5 whitespace-nowrap print:px-1.5 print:py-1">
                  BIB
                </th>
                <th scope="col" className="px-3 py-2.5 whitespace-nowrap print:px-1.5 print:py-1">
                  Student Name
                </th>
                <th scope="col" className="px-3 py-2.5 whitespace-nowrap print:px-1.5 print:py-1">
                  School
                </th>
                <th scope="col" className="px-3 py-2.5 whitespace-nowrap print:px-1.5 print:py-1">
                  Group
                </th>
                <th
                  scope="col"
                  className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap print:py-1 print:pl-1.5 print:pr-2.5"
                >
                  Position
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((entry, idx) => (
                <tr key={entry.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pl-5 pr-3 font-mono text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap print:py-1 print:pl-2.5 print:pr-1.5 print:text-[11px]">
                    {idx + 1}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap print:px-1.5 print:py-1">
                    <span className="inline-flex items-center rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-xs font-bold text-blue-900 tabular-nums print:px-1 print:py-0 print:text-[11px]">
                      {entry.bibNumber ?? '—'}
                    </span>
                  </td>
                  <td className="px-3 py-3 font-medium text-slate-900 print:px-1.5 print:py-1">
                    {entry.studentName}
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-700 print:px-1.5 print:py-1 print:text-[11px]">
                    {entry.schoolName}
                  </td>
                  <td className="px-3 py-3 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap print:px-1.5 print:py-1 print:text-[11px]">
                    {formatGroupLabel(entry.group)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap print:py-0.5 print:pl-1.5 print:pr-2.5">
                    <div
                      aria-label="Judge position entry box"
                      className="ml-auto h-7 w-20 rounded border border-slate-400 bg-white print:h-5 print:w-16 print:border-slate-800"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const downloadButtonLabel =
    selectedGender === 'Boys'
      ? 'Download Boys PDF'
      : selectedGender === 'Girls'
        ? 'Download Girls PDF'
        : 'Download Event Sheet PDF';

  return (
    <div className="space-y-6 print:space-y-2">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-blue-300 bg-gradient-to-r from-blue-100 via-sky-100 to-indigo-100 px-6 py-5 print:rounded-none print:px-4 print:py-2">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 print:text-lg">
            Event Start Lists
          </h1>
          <p className="mt-1 text-sm text-slate-600 print:mt-0 print:text-xs">
            Separate Boys and Girls official judging sheets with BIB numbers and blank Position boxes across A (বিভাগ - ক) through E (বিভাগ - ঙ).
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={visibleCount === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap shrink-0"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{downloadButtonLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print Event Sheet</span>
          </button>
        </div>
      </div>

      {/* Event Selector Tabs + Gender/Group/School Filters */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Select sports event"
          className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {SPORTS_EVENTS.map((ev) => {
            const active = selectedEvent === ev.id;
            return (
              <button
                key={ev.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedEvent(ev.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ev.label} ({eventCounts[ev.id]})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter event sheet by Boys or Girls"
            value={selectedGender}
            onChange={(e) =>
              setSelectedGender(e.target.value as 'All' | Gender)
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Divisions (Boys &amp; Girls)</option>
            <option value="Boys">Boys Only</option>
            <option value="Girls">Girls Only</option>
          </select>

          <select
            aria-label="Filter event sheet by group"
            value={selectedGroup}
            onChange={(e) =>
              setSelectedGroup(e.target.value as 'All' | GroupDivision)
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Groups (A–E)</option>
            {GROUP_DIVISIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label} ({g.subtitle})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter event sheet by school"
            value={selectedSchool}
            onChange={(e) => setSelectedSchool(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Schools</option>
            {schools.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Boys and Girls Separate Sheets */}
      {selectedGender === 'All' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {renderDivisionSheet('Boys', boysEntries)}
          {renderDivisionSheet('Girls', girlsEntries)}
        </div>
      ) : selectedGender === 'Boys' ? (
        <div>{renderDivisionSheet('Boys', boysEntries)}</div>
      ) : (
        <div>{renderDivisionSheet('Girls', girlsEntries)}</div>
      )}
    </div>
  );
}
