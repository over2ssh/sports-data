import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Hash,
  School,
  Search,
  User,
} from 'lucide-react';
import { SaveEventResultInput } from '../services/registrationsDb';
import {
  EventResultRecord,
  GROUP_DIVISIONS,
  GROUP_EVENTS,
  Gender,
  GroupDivision,
  ResultPosition,
  SPORTS_EVENTS,
  SportsEventId,
  StudentRegistration,
  formatGroupLabel,
} from '../types/sports';
import { calculateAge, formatDobDisplay, getEventLabel } from '../utils/storage';

interface ResultEntryViewProps {
  registrations: StudentRegistration[];
  existingResults: EventResultRecord[];
  isLoading: boolean;
  loadError: string | null;
  onSaveResult: (input: SaveEventResultInput) => Promise<void>;
  onOpenResultsPage: () => void;
}

function extractReadableError(err: unknown): string {
  const raw =
    err instanceof Error ? err.message : 'Unable to save event result.';
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        return parsed.error;
      }
    } catch {
      // Keep original message
    }
  }
  return raw;
}

export function ResultEntryView({
  registrations,
  existingResults,
  isLoading,
  loadError,
  onSaveResult,
  onOpenResultsPage,
}: ResultEntryViewProps) {
  const [position, setPosition] = useState<ResultPosition>('First');
  const [eventId, setEventId] = useState<SportsEventId>(SPORTS_EVENTS[0].id);
  const [bibInput, setBibInput] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [lastSavedBanner, setLastSavedBanner] = useState<{
    position: ResultPosition;
    eventLabel: string;
    bibNumber: number;
    studentName: string;
    schoolName: string;
    dateOfBirth: string;
    divisionLabel: string;
  } | null>(null);

  const completedEventIds = useMemo(() => {
    const completed = new Set<SportsEventId>();
    if (isLoading) return completed;

    for (const ev of SPORTS_EVENTS) {
      const resultsForEvent = existingResults.filter((r) => r.eventId === ev.id);
      if (resultsForEvent.length === 0) {
        continue;
      }

      const eligibleDivisions: Array<{
        group: GroupDivision;
        gender: Gender;
      }> = [];
      for (const div of GROUP_DIVISIONS) {
        if (!GROUP_EVENTS[div.value].includes(ev.id)) continue;
        const genders: Gender[] = div.fixedGender
          ? [div.fixedGender]
          : ['Boys', 'Girls'];
        for (const gender of genders) {
          eligibleDivisions.push({ group: div.value, gender });
        }
      }

      const activeDivisions = eligibleDivisions.filter(({ group, gender }) => {
        const regCount = registrations.filter(
          (r) =>
            r.group === group &&
            r.gender === gender &&
            r.events.includes(ev.id)
        ).length;
        const hasSavedResult = resultsForEvent.some(
          (r) => r.group === group && r.gender === gender
        );
        return regCount > 0 || hasSavedResult;
      });

      if (activeDivisions.length === 0) {
        continue;
      }

      const allActiveDivisionsCompleted = activeDivisions.every(
        ({ group, gender }) => {
          const regCount = registrations.filter(
            (r) =>
              r.group === group &&
              r.gender === gender &&
              r.events.includes(ev.id)
          ).length;
          const savedForDiv = resultsForEvent.filter(
            (r) => r.group === group && r.gender === gender
          );
          if (regCount === 1) {
            return savedForDiv.length >= 1;
          }
          const hasFirst = savedForDiv.some((r) => r.position === 'First');
          const hasSecond = savedForDiv.some((r) => r.position === 'Second');
          return hasFirst && hasSecond;
        }
      );

      if (allActiveDivisionsCompleted) {
        completed.add(ev.id);
      }
    }

    return completed;
  }, [existingResults, isLoading, registrations]);

  const availableEvents = useMemo(
    () => SPORTS_EVENTS.filter((ev) => !completedEventIds.has(ev.id)),
    [completedEventIds]
  );

  useEffect(() => {
    if (
      availableEvents.length > 0 &&
      !availableEvents.some((ev) => ev.id === eventId)
    ) {
      setEventId(availableEvents[0].id);
    }
  }, [availableEvents, eventId]);

  const registrationsByBib = useMemo(() => {
    const map = new Map<number, StudentRegistration>();
    for (const reg of registrations) {
      if (typeof reg.bibNumber === 'number') {
        map.set(reg.bibNumber, reg);
      }
    }
    return map;
  }, [registrations]);

  const parsedBib = useMemo(() => {
    const trimmed = bibInput.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const num = Number(trimmed);
    return Number.isInteger(num) ? num : null;
  }, [bibInput]);

  const matchedStudent = useMemo(() => {
    if (parsedBib === null) return null;
    return registrationsByBib.get(parsedBib) ?? null;
  }, [parsedBib, registrationsByBib]);

  const isEventAllowedForGroup = useMemo(() => {
    if (!matchedStudent) return true;
    return GROUP_EVENTS[matchedStudent.group].includes(eventId);
  }, [matchedStudent, eventId]);

  const isRegisteredInSelectedEvent = useMemo(() => {
    if (!matchedStudent) return true;
    return matchedStudent.events.includes(eventId);
  }, [matchedStudent, eventId]);

  const conflictingResult = useMemo(() => {
    if (!matchedStudent) return null;
    return (
      existingResults.find(
        (res) =>
          res.eventId === eventId &&
          res.group === matchedStudent.group &&
          res.gender === matchedStudent.gender &&
          res.position === position
      ) ?? null
    );
  }, [existingResults, eventId, matchedStudent, position]);

  const sameStudentOtherPosition = useMemo(() => {
    if (!matchedStudent || parsedBib === null) return null;
    const otherPos: ResultPosition = position === 'First' ? 'Second' : 'First';
    return (
      existingResults.find(
        (res) =>
          res.eventId === eventId &&
          res.group === matchedStudent.group &&
          res.gender === matchedStudent.gender &&
          res.position === otherPos &&
          res.bibNumber === parsedBib
      ) ?? null
    );
  }, [existingResults, eventId, matchedStudent, parsedBib, position]);

  const bibRangeSummary = useMemo(() => {
    const bibs = registrations
      .map((r) => r.bibNumber)
      .filter((b): b is number => typeof b === 'number');
    if (bibs.length === 0) return null;
    return {
      min: Math.min(...bibs),
      max: Math.max(...bibs),
      count: bibs.length,
    };
  }, [registrations]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    if (parsedBib === null || parsedBib < 101) {
      setFormError('Enter a valid numeric BIB number (101 or higher).');
      return;
    }

    if (!matchedStudent) {
      setFormError(
        `No registered participant found for BIB #${parsedBib}. Check the Admin Roster.`
      );
      return;
    }

    if (!isEventAllowedForGroup) {
      setFormError(
        `${getEventLabel(eventId)} is not offered for ${formatGroupLabel(matchedStudent.group)}. Select an eligible event for this student's group.`
      );
      return;
    }

    if (conflictingResult) {
      setFormError(
        `${position} place for ${getEventLabel(
          eventId
        )} (${matchedStudent.gender} · ${formatGroupLabel(matchedStudent.group)}) is already saved for ${conflictingResult.studentName} (BIB #${conflictingResult.bibNumber}). Delete the existing result on the Results page first to reassign.`
      );
      return;
    }

    if (sameStudentOtherPosition) {
      setFormError(
        `BIB #${parsedBib} (${matchedStudent.studentName}) is already recorded as ${sameStudentOtherPosition.position} place in ${getEventLabel(eventId)}.`
      );
      return;
    }

    setIsSaving(true);
    try {
      await onSaveResult({
        position,
        eventId,
        bibNumber: parsedBib,
        registrationId: matchedStudent.id,
        studentName: matchedStudent.studentName,
        schoolName: matchedStudent.schoolName,
        studentClass: matchedStudent.studentClass,
        dateOfBirth: matchedStudent.dateOfBirth,
        gender: matchedStudent.gender,
        group: matchedStudent.group,
      });

      setLastSavedBanner({
        position,
        eventLabel: getEventLabel(eventId),
        bibNumber: parsedBib,
        studentName: matchedStudent.studentName,
        schoolName: matchedStudent.schoolName,
        dateOfBirth: matchedStudent.dateOfBirth,
        divisionLabel: `${matchedStudent.gender} · ${formatGroupLabel(matchedStudent.group)}`,
      });
      setBibInput('');
      setPosition((prev) => (prev === 'First' ? 'Second' : 'First'));
    } catch (err) {
      setFormError(extractReadableError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const matchedAge = matchedStudent
    ? calculateAge(matchedStudent.dateOfBirth)
    : null;

  const canSubmit =
    !isLoading &&
    !isSaving &&
    availableEvents.length > 0 &&
    Boolean(matchedStudent) &&
    isEventAllowedForGroup &&
    !conflictingResult &&
    !sameStudentOtherPosition;

  return (
    <div className="space-y-6">
      {/* Banner Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Result Entry
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select the position and event name, enter the winner&apos;s BIB
            number, and submit. Participant details save automatically to the
            Results page.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenResultsPage}
          className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
        >
          <span>View Results Page ({existingResults.length})</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {loadError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
          <span>{loadError}</span>
        </div>
      )}

      {lastSavedBanner && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs text-emerald-950">
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Saved {lastSavedBanner.position} Place —{' '}
                {lastSavedBanner.eventLabel} ({lastSavedBanner.divisionLabel})
              </p>
              <p className="mt-0.5 text-emerald-800">
                BIB #{lastSavedBanner.bibNumber} ·{' '}
                {lastSavedBanner.studentName} · {lastSavedBanner.schoolName} ·
                DOB: {formatDobDisplay(lastSavedBanner.dateOfBirth)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenResultsPage}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
          >
            <span>Open Results</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Entry Form */}
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-4">
            <Award className="h-5 w-5 text-blue-700" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Record Winner Position
            </h2>
          </div>

          <div className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="result-position-select"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Position
              </label>
              <select
                id="result-position-select"
                value={position}
                onChange={(e) => {
                  setPosition(e.target.value as ResultPosition);
                  setFormError(null);
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="First">First</option>
                <option value="Second">Second</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="result-event-select"
                className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Event Name
              </label>
              <select
                id="result-event-select"
                disabled={availableEvents.length === 0}
                value={
                  availableEvents.length === 0
                    ? ''
                    : availableEvents.some((ev) => ev.id === eventId)
                      ? eventId
                      : availableEvents[0].id
                }
                onChange={(e) => {
                  setEventId(e.target.value as SportsEventId);
                  setFormError(null);
                }}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
              >
                {availableEvents.length === 0 ? (
                  <option value="">All events completed</option>
                ) : (
                  availableEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.label} · {ev.category}
                    </option>
                  ))
                )}
              </select>
              {availableEvents.length === 0 ? (
                <p className="mt-1.5 text-xs font-medium text-emerald-700">
                  All events have completed results recorded. View them on the
                  Results page.
                </p>
              ) : completedEventIds.size > 0 ? (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  {completedEventIds.size} completed{' '}
                  {completedEventIds.size === 1 ? 'event' : 'events'} removed
                  from the menu.
                </p>
              ) : null}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="result-bib-input"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  BIB Number
                </label>
                {bibRangeSummary && (
                  <span className="font-mono text-[11px] text-slate-500">
                    Active BIBs: {bibRangeSummary.min}–{bibRangeSummary.max} (
                    {bibRangeSummary.count})
                  </span>
                )}
              </div>
              <div className="relative mt-1.5">
                <Hash
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="result-bib-input"
                  type="number"
                  inputMode="numeric"
                  min={101}
                  max={999999}
                  value={bibInput}
                  onChange={(e) => {
                    setBibInput(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="Enter BIB number (e.g. 101)"
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-4 font-mono text-sm font-semibold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            {formError && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
            >
              {isSaving ? 'Saving Result...' : 'Submit Result'}
            </button>
          </div>
        </form>

        {/* Live BIB Participant Preview */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Search className="h-5 w-5 text-slate-600" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Participant Lookup by BIB
              </h2>
            </div>
            {parsedBib !== null && (
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                BIB #{parsedBib}
              </span>
            )}
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading participant roster...
            </div>
          ) : bibInput.trim() === '' ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                Enter a BIB number to automatically fetch participant details.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Participant name, school name, and date of birth will appear
                here before saving.
              </p>
            </div>
          ) : parsedBib === null || parsedBib < 101 ? (
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-4 text-xs font-medium text-amber-900">
              Enter a valid numeric BIB number starting from 101.
            </div>
          ) : !matchedStudent ? (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-4 text-xs font-medium text-red-900">
              No participant found with BIB #{parsedBib}. Verify the BIB number
              in the Admin Roster.
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-blue-800">
                      Matched Participant
                    </span>
                    <h3 className="mt-0.5 flex items-center gap-2 font-display text-lg font-bold text-slate-900">
                      <User
                        className="h-4 w-4 text-blue-700"
                        aria-hidden="true"
                      />
                      <span>{matchedStudent.studentName}</span>
                    </h3>
                  </div>
                  <span className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-xs ring-1 ring-slate-200">
                    {matchedStudent.gender} · {formatGroupLabel(matchedStudent.group)}
                  </span>
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-blue-200/70 pt-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="flex items-center gap-1.5 font-medium text-slate-500">
                      <School className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>School Name</span>
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {matchedStudent.schoolName}
                    </dd>
                  </div>

                  <div>
                    <dt className="flex items-center gap-1.5 font-medium text-slate-500">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Date of Birth</span>
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                      {formatDobDisplay(matchedStudent.dateOfBirth)}
                      {matchedAge !== null ? ` (Age ${matchedAge})` : ''}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-medium text-slate-500">Class</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {matchedStudent.studentClass}
                    </dd>
                  </div>

                  <div>
                    <dt className="font-medium text-slate-500">
                      Registered Events
                    </dt>
                    <dd className="mt-0.5 font-medium text-slate-800">
                      {matchedStudent.events
                        .map((ev) => getEventLabel(ev))
                        .join(', ')}
                    </dd>
                  </div>
                </dl>
              </div>

              {!isEventAllowedForGroup && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                    aria-hidden="true"
                  />
                  <span>
                    {getEventLabel(eventId)} is not valid for{' '}
                    {formatGroupLabel(matchedStudent.group)}. Change the Event
                    Name to match this participant&apos;s group.
                  </span>
                </div>
              )}

              {isEventAllowedForGroup && !isRegisteredInSelectedEvent && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                    aria-hidden="true"
                  />
                  <span>
                    Heads up: {getEventLabel(eventId)} is not listed on this
                    participant&apos;s original entry form, though it is
                    allowed in {formatGroupLabel(matchedStudent.group)}.
                  </span>
                </div>
              )}

              {conflictingResult && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                    aria-hidden="true"
                  />
                  <span>
                    {position} place for {getEventLabel(eventId)} (
                    {matchedStudent.gender} ·{' '}
                    {formatGroupLabel(matchedStudent.group)}) is already assigned
                    to {conflictingResult.studentName} (BIB #
                    {conflictingResult.bibNumber}).
                  </span>
                </div>
              )}

              {sameStudentOtherPosition && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                    aria-hidden="true"
                  />
                  <span>
                    This participant already holds{' '}
                    {sameStudentOtherPosition.position} place in{' '}
                    {getEventLabel(eventId)} ({matchedStudent.gender} ·{' '}
                    {formatGroupLabel(matchedStudent.group)}).
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
