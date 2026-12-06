import { FormEvent, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  GraduationCap,
  Pencil,
  Plus,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  SaveWinnerDetailInput,
  UpdateWinnerStudentInfoInput,
} from '../services/registrationsDb';
import {
  EventResultRecord,
  Gender,
  GroupDivision,
  ResultPosition,
  SPORTS_EVENTS,
  STUDENT_CLASSES,
  SportsEventId,
  StudentRegistration,
  WinnerDetailRecord,
  formatGroupLabel,
  validateDateOfBirthForGroup,
} from '../types/sports';
import {
  exportWinnerDetailsToCsv,
  formatDobDisplay,
  getEventLabel,
} from '../utils/storage';
import { ConfirmDialog } from './ConfirmDialog';

interface WinnerDetailsViewProps {
  eventResults: EventResultRecord[];
  winnerDetails: WinnerDetailRecord[];
  registrations?: StudentRegistration[];
  isLoading: boolean;
  loadError: string | null;
  isAdmin: boolean;
  onSaveWinnerDetail: (input: SaveWinnerDetailInput) => Promise<void>;
  onDeleteWinnerDetail: (registrationId: string) => Promise<void>;
  onUpdateWinnerStudentInfo: (
    input: UpdateWinnerStudentInfoInput
  ) => Promise<void>;
}

interface MergedWinnerStudent {
  registrationId: string;
  primaryEventResultId: string;
  bibNumber: number;
  studentName: string;
  schoolName: string;
  rawStudentName: string;
  rawSchoolName: string;
  studentClass: string;
  dateOfBirth: string;
  gender: Gender;
  group: GroupDivision;
  wins: Array<{
    eventId: SportsEventId;
    eventLabel: string;
    position: ResultPosition;
  }>;
  detail: WinnerDetailRecord | null;
}

type EditorMode = 'add_details' | 'admin_edit_all' | 'admin_edit_info';

const EVENT_ORDER = new Map<SportsEventId, number>(
  SPORTS_EVENTS.map((ev, index) => [ev.id, index])
);

function isCwsnGroup(group: GroupDivision): boolean {
  return group === 'D' || group === 'E';
}

function extractReadableError(err: unknown): string {
  const raw =
    err instanceof Error ? err.message : 'Unable to save student details.';
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        return parsed.error;
      }
    } catch {
      // Keep raw message
    }
  }
  return raw;
}

export function WinnerDetailsView({
  eventResults,
  winnerDetails,
  registrations = [],
  isLoading,
  loadError,
  isAdmin,
  onSaveWinnerDetail,
  onDeleteWinnerDetail,
  onUpdateWinnerStudentInfo,
}: WinnerDetailsViewProps) {
  const [selectedSchool, setSelectedSchool] = useState<string>('');
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>('add_details');
  const [fatherNameInput, setFatherNameInput] = useState<string>('');
  const [penNumberInput, setPenNumberInput] = useState<string>('');
  const [editClassInput, setEditClassInput] = useState<string>('');
  const [editDobInput, setEditDobInput] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedStudentId, setSavedStudentId] = useState<string | null>(null);
  const [confirmFinalSubmitStudent, setConfirmFinalSubmitStudent] =
    useState<MergedWinnerStudent | null>(null);
  const [pendingDeleteStudent, setPendingDeleteStudent] =
    useState<MergedWinnerStudent | null>(null);
  const [isDeletingDetail, setIsDeletingDetail] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const detailsByRegId = useMemo(() => {
    const map = new Map<string, WinnerDetailRecord>();
    for (const item of winnerDetails) {
      map.set(item.registrationId, item);
    }
    return map;
  }, [winnerDetails]);

  const registrationsLookup = useMemo(() => {
    const byId = new Map<string, StudentRegistration>();
    const byBib = new Map<number, StudentRegistration>();
    for (const reg of registrations) {
      byId.set(reg.id, reg);
      if (typeof reg.bibNumber === 'number') {
        byBib.set(reg.bibNumber, reg);
      }
    }
    return { byId, byBib };
  }, [registrations]);

  const allMergedWinners = useMemo<MergedWinnerStudent[]>(() => {
    const byKey = new Map<string, MergedWinnerStudent>();

    for (const res of eventResults) {
      const studentKey = res.registrationId || `bib_${res.bibNumber}`;
      const upperStudent = res.studentName.trim().toUpperCase();
      const upperSchool = res.schoolName.trim().toUpperCase();
      const matchedReg =
        registrationsLookup.byId.get(res.registrationId) ??
        registrationsLookup.byBib.get(res.bibNumber);
      const resolvedClass =
        (res.studentClass ?? '').trim() ||
        (matchedReg?.studentClass ?? '').trim();

      let entry = byKey.get(studentKey);
      if (!entry) {
        entry = {
          registrationId: res.registrationId,
          primaryEventResultId: res.id,
          bibNumber: res.bibNumber,
          studentName: upperStudent,
          schoolName: upperSchool,
          rawStudentName: res.rawStudentName ?? res.studentName,
          rawSchoolName: res.rawSchoolName ?? res.schoolName,
          studentClass: resolvedClass,
          dateOfBirth: res.dateOfBirth,
          gender: res.gender,
          group: res.group,
          wins: [],
          detail: detailsByRegId.get(res.registrationId) ?? null,
        };
        byKey.set(studentKey, entry);
      } else if (!entry.studentClass && resolvedClass) {
        entry.studentClass = resolvedClass;
      }

      const alreadyHasWin = entry.wins.some(
        (w) => w.eventId === res.eventId && w.position === res.position
      );
      if (!alreadyHasWin) {
        entry.wins.push({
          eventId: res.eventId,
          eventLabel: getEventLabel(res.eventId),
          position: res.position,
        });
      }
    }

    return Array.from(byKey.values())
      .map((entry) => ({
        ...entry,
        wins: [...entry.wins].sort((a, b) => {
          if (a.position !== b.position) {
            return a.position === 'First' ? -1 : 1;
          }
          return (
            (EVENT_ORDER.get(a.eventId) ?? 999) -
            (EVENT_ORDER.get(b.eventId) ?? 999)
          );
        }),
      }))
      .sort(
        (a, b) =>
          a.schoolName.localeCompare(b.schoolName) ||
          a.bibNumber - b.bibNumber ||
          a.studentName.localeCompare(b.studentName)
      );
  }, [eventResults, detailsByRegId, registrationsLookup]);

  const winnerSchools = useMemo(() => {
    const set = new Set<string>();
    for (const w of allMergedWinners) {
      if (w.schoolName) set.add(w.schoolName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allMergedWinners]);

  const effectiveSelectedSchool = useMemo(() => {
    if (selectedSchool && winnerSchools.includes(selectedSchool)) {
      return selectedSchool;
    }
    return '';
  }, [selectedSchool, winnerSchools]);

  const schoolWinners = useMemo(() => {
    if (!effectiveSelectedSchool) return [];
    return allMergedWinners
      .filter((w) => w.schoolName === effectiveSelectedSchool)
      .sort(
        (a, b) =>
          a.bibNumber - b.bibNumber ||
          a.studentName.localeCompare(b.studentName)
      );
  }, [allMergedWinners, effectiveSelectedSchool]);

  const savedCountForSchool = useMemo(
    () => schoolWinners.filter((w) => Boolean(w.detail)).length,
    [schoolWinners]
  );

  const openEditorForStudent = (
    student: MergedWinnerStudent,
    mode: EditorMode
  ) => {
    if (!isAdmin && student.detail) {
      return;
    }
    setEditingStudentId(student.registrationId);
    setEditorMode(mode);
    setEditClassInput(
      STUDENT_CLASSES.includes(student.studentClass)
        ? student.studentClass
        : STUDENT_CLASSES[0]
    );
    setEditDobInput(student.dateOfBirth);
    setFatherNameInput((student.detail?.fatherName ?? '').toUpperCase());
    setPenNumberInput(
      (student.detail?.penNumber ?? '').replace(/\D/g, '').slice(0, 11)
    );
    setFormError(null);
    setDeleteError(null);
    setSavedStudentId(null);
  };

  const resetEditorState = () => {
    setEditingStudentId(null);
    setFatherNameInput('');
    setPenNumberInput('');
    setEditClassInput('');
    setEditDobInput('');
    setFormError(null);
  };

  const closeEditor = () => {
    if (isSaving) return;
    resetEditorState();
  };

  const executeStudentSave = async (student: MergedWinnerStudent) => {
    const trimmedFather = fatherNameInput
      .trim()
      .replace(/\s+/g, ' ')
      .toUpperCase();
    const normalizedPen = penNumberInput.trim().replace(/\s+/g, '');

    setIsSaving(true);
    setFormError(null);
    try {
      if (isAdmin) {
        const classChanged =
          Boolean(editClassInput) && editClassInput !== student.studentClass;
        const dobChanged =
          Boolean(editDobInput) && editDobInput !== student.dateOfBirth;
        if (
          editorMode === 'admin_edit_info' ||
          classChanged ||
          dobChanged
        ) {
          await onUpdateWinnerStudentInfo({
            registrationId: student.registrationId,
            studentClass: editClassInput,
            dateOfBirth: editDobInput,
          });
        }
      }

      if (editorMode !== 'admin_edit_info') {
        await onSaveWinnerDetail({
          registrationId: student.registrationId,
          eventResultId: student.primaryEventResultId,
          bibNumber: student.bibNumber,
          schoolName: student.rawSchoolName,
          studentName: student.rawStudentName,
          group: student.group,
          fatherName: trimmedFather,
          penNumber: normalizedPen,
        });
      }

      resetEditorState();
      setSavedStudentId(student.registrationId);
    } catch (err) {
      setFormError(extractReadableError(err));
    } finally {
      setIsSaving(false);
      setConfirmFinalSubmitStudent(null);
    }
  };

  const handleSubmitStudentDetail = async (
    e: FormEvent<HTMLFormElement>,
    student: MergedWinnerStudent
  ) => {
    e.preventDefault();
    setFormError(null);

    if (isAdmin) {
      if (!STUDENT_CLASSES.includes(editClassInput)) {
        setFormError('Please select a valid Class (PP to V).');
        return;
      }
      const dobError = validateDateOfBirthForGroup(editDobInput, student.group);
      if (dobError) {
        setFormError(dobError);
        return;
      }
    }

    if (editorMode === 'admin_edit_info') {
      await executeStudentSave(student);
      return;
    }

    const trimmedFather = fatherNameInput
      .trim()
      .replace(/\s+/g, ' ')
      .toUpperCase();
    const normalizedPen = penNumberInput.trim().replace(/\s+/g, '');

    if (trimmedFather.length < 2) {
      setFormError("Please enter Father's Name (at least 2 characters).");
      return;
    }
    if (!/^\d{11}$/.test(normalizedPen)) {
      setFormError(
        'PEN (as per UDISE+) Number must be an exact 11-digit numerical number.'
      );
      return;
    }

    if (editorMode === 'add_details') {
      setConfirmFinalSubmitStudent(student);
      return;
    }

    await executeStudentSave(student);
  };

  const handleConfirmDeleteDetail = async () => {
    if (!pendingDeleteStudent || !isAdmin || isDeletingDetail) return;
    setIsDeletingDetail(true);
    setDeleteError(null);
    try {
      await onDeleteWinnerDetail(pendingDeleteStudent.registrationId);
      if (editingStudentId === pendingDeleteStudent.registrationId) {
        resetEditorState();
      }
      setPendingDeleteStudent(null);
    } catch (err) {
      setDeleteError(extractReadableError(err));
      setPendingDeleteStudent(null);
    } finally {
      setIsDeletingDetail(false);
    }
  };

  const handleExportCsv = () => {
    const sourceRows =
      effectiveSelectedSchool && schoolWinners.length > 0
        ? schoolWinners
        : allMergedWinners;
    if (sourceRows.length === 0) return;

    exportWinnerDetailsToCsv(
      sourceRows.map((w) => ({
        schoolName: w.schoolName,
        bibNumber: w.bibNumber,
        studentName: w.studentName,
        studentClass: w.studentClass,
        dateOfBirth: w.dateOfBirth,
        gender: w.gender,
        group: w.group,
        wonEventsText: w.wins
          .map((win) => `${win.eventLabel} (${win.position})`)
          .join('; '),
        fatherName: w.detail?.fatherName ?? '',
        penNumber: w.detail?.penNumber ?? '',
      }))
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-blue-700">
              Kumursha Anchal Level Sports
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
              Panchayet Level Sports 2026 — Winner Student Details
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Select a winning school from the drop-down menu to review winning
              students&apos; Class and Date of Birth (dd-mm-yyyy), and enter
              Father&apos;s Name and 11-digit PEN (as per UDISE+) Number.
            </p>
          </div>

          {isAdmin && allMergedWinners.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {effectiveSelectedSchool
                  ? 'Export School Winners CSV'
                  : 'Export All Winner Details CSV'}
              </span>
            </button>
          )}
        </div>
      </section>

      {(loadError || deleteError) && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-5 py-3.5 text-xs font-medium text-red-900"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
          <span>{deleteError ?? loadError}</span>
        </div>
      )}

      {/* Winner School Dropdown */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full max-w-xl">
            <label
              htmlFor="winner-school-select"
              className="block text-sm font-semibold text-slate-800"
            >
              Select Winner School
            </label>
            <select
              id="winner-school-select"
              value={effectiveSelectedSchool}
              onChange={(e) => {
                setSelectedSchool(e.target.value);
                resetEditorState();
                setSavedStudentId(null);
              }}
              disabled={isLoading || winnerSchools.length === 0}
              className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold uppercase text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            >
              <option value="">
                {isLoading
                  ? 'Loading winner schools...'
                  : winnerSchools.length === 0
                    ? 'No winner schools recorded yet'
                    : '-- SELECT A WINNER SCHOOL --'}
              </option>
              {winnerSchools.map((school) => (
                <option key={school} value={school}>
                  {school}
                </option>
              ))}
            </select>
          </div>

          <div className="font-mono text-xs text-slate-600 tabular-nums">
            {effectiveSelectedSchool ? (
              <p>
                <span>{schoolWinners.length}</span>{' '}
                {schoolWinners.length === 1
                  ? 'winning student'
                  : 'winning students'}
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-slate-900">
                  {savedCountForSchool} of {schoolWinners.length}
                </span>{' '}
                submitted
              </p>
            ) : (
              <p>
                <span>{winnerSchools.length}</span>{' '}
                {winnerSchools.length === 1
                  ? 'winner school'
                  : 'winner schools'}
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span>{allMergedWinners.length}</span>{' '}
                {allMergedWinners.length === 1
                  ? 'winning student'
                  : 'winning students'}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Winning Students List */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {isLoading && eventResults.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-slate-500">
            Loading winner list...
          </div>
        ) : winnerSchools.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Trophy
              className="mx-auto h-8 w-8 text-slate-300"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-semibold text-slate-800">
              No competition winners published yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Winner schools and students will appear here as soon as event
              results are recorded.
            </p>
          </div>
        ) : !effectiveSelectedSchool ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Choose a winner school above
            </p>
            <p className="mt-1 text-xs text-slate-500">
              All winning students from that school will appear here so you can
              verify their Class and Date of Birth (dd-mm-yyyy) and add
              Father&apos;s Name and 11-digit PEN (as per UDISE+) Number.
            </p>
          </div>
        ) : (
          <div>
            <div className="border-b border-slate-200 bg-slate-50/70 px-6 py-4">
              <h2 className="font-display text-lg font-bold uppercase text-slate-900">
                {effectiveSelectedSchool}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                Verify each student&apos;s Class and Date of Birth (dd-mm-yyyy)
                with their original Birth Certificate before{' '}
                <span className="font-semibold text-slate-800">
                  Final Submit
                </span>
                .{' '}
                {isAdmin
                  ? 'Admin controls enabled: you can Edit or Delete submitted records.'
                  : 'Submitted entries are locked and can only be edited or deleted by Admin.'}
              </p>
            </div>

            <div className="divide-y divide-slate-200">
              {schoolWinners.map((student, index) => {
                const isEditing =
                  editingStudentId === student.registrationId;
                const justSaved = savedStudentId === student.registrationId;
                const hasDetails = Boolean(student.detail);
                const cwsnEligible = isCwsnGroup(student.group);
                const activeDobDisplay =
                  isEditing && isAdmin && editDobInput
                    ? formatDobDisplay(editDobInput)
                    : formatDobDisplay(student.dateOfBirth);

                return (
                  <div
                    key={student.registrationId || student.bibNumber}
                    className="px-6 py-5 transition-colors hover:bg-slate-50/50"
                  >
                    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                      {/* Read-only Winner Identity, Class, Highlighted DOB & Won Events */}
                      <div className="space-y-2.5 lg:col-span-6">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                            {String(index + 1).padStart(2, '0')}.
                          </span>
                          <h3 className="font-display text-base font-bold uppercase text-slate-900">
                            {student.studentName}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-6 text-xs text-slate-600">
                          {student.studentClass && (
                            <>
                              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                                <GraduationCap
                                  className="h-3.5 w-3.5 text-slate-600"
                                  aria-hidden="true"
                                />
                                <span>{student.studentClass}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>{student.gender}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {formatGroupLabel(student.group)}
                            {cwsnEligible ? ' · CWSN' : ''}
                          </span>
                        </div>

                        <div className="pl-6">
                          <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5">
                            <Calendar
                              className="h-3.5 w-3.5 shrink-0 text-amber-800"
                              aria-hidden="true"
                            />
                            <span className="text-xs font-semibold text-amber-900">
                              Date of Birth:
                            </span>
                            <span className="font-mono text-sm font-bold tracking-wide text-amber-950 tabular-nums">
                              {formatDobDisplay(student.dateOfBirth)}
                            </span>
                          </div>
                        </div>

                        <div className="pl-6 pt-1">
                          <p className="text-xs font-medium text-slate-500">
                            Won Event{student.wins.length > 1 ? 's' : ''}
                          </p>
                          <ul className="mt-1 space-y-1">
                            {student.wins.map((win) => (
                              <li
                                key={`${win.eventId}_${win.position}`}
                                className="text-sm font-medium text-slate-800"
                              >
                                <span>{win.eventLabel}</span>
                                <span
                                  className="mx-1.5 text-slate-300"
                                  aria-hidden="true"
                                >
                                  —
                                </span>
                                <span
                                  className={
                                    win.position === 'First'
                                      ? 'font-semibold text-amber-700'
                                      : 'font-semibold text-slate-700'
                                  }
                                >
                                  {win.position} Place
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* Additional Details Display + Actions */}
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center lg:col-span-6">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div>
                            <span className="text-xs font-medium text-slate-500">
                              Father&apos;s Name:{' '}
                            </span>
                            <span
                              className={`text-sm uppercase ${
                                student.detail?.fatherName
                                  ? 'font-semibold text-slate-900'
                                  : 'normal-case text-slate-400'
                              }`}
                            >
                              {student.detail?.fatherName || 'Not added yet'}
                            </span>
                          </div>

                          <div>
                            <span className="text-xs font-medium text-slate-500">
                              PEN (UDISE+):{' '}
                            </span>
                            <span
                              className={`font-mono text-sm tabular-nums ${
                                student.detail?.penNumber
                                  ? 'font-semibold text-slate-900'
                                  : 'font-sans text-slate-400'
                              }`}
                            >
                              {student.detail?.penNumber || 'Not added yet'}
                            </span>
                          </div>

                          {justSaved && !isEditing && (
                            <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                              <Check
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Saved successfully</span>
                            </p>
                          )}
                        </div>

                        {!isEditing && (
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            {!hasDetails ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEditorForStudent(student, 'add_details')
                                  }
                                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                                >
                                  <Plus
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>Add Details</span>
                                </button>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openEditorForStudent(
                                        student,
                                        'admin_edit_info'
                                      )
                                    }
                                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                                  >
                                    <Pencil
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>Edit Class / DOB</span>
                                  </button>
                                )}
                              </>
                            ) : isAdmin ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEditorForStudent(
                                      student,
                                      'admin_edit_all'
                                    )
                                  }
                                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                                >
                                  <Pencil
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingDeleteStudent(student)
                                  }
                                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>Delete</span>
                                </button>
                              </>
                            ) : (
                              <span className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 whitespace-nowrap">
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Submitted</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Inline Form */}
                    {isEditing && (
                      <form
                        onSubmit={(e) => handleSubmitStudentDetail(e, student)}
                        className="mt-4 rounded-lg border border-blue-200 bg-blue-50/50 p-4"
                      >
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold text-slate-800">
                              {editorMode === 'admin_edit_info'
                                ? `Edit Class & Date of Birth for ${student.studentName}`
                                : editorMode === 'admin_edit_all'
                                  ? `Admin Edit Details for ${student.studentName}`
                                  : `Additional Details for ${student.studentName}`}
                            </p>
                            {student.studentClass && (
                              <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                {student.studentClass}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={closeEditor}
                            disabled={isSaving}
                            aria-label="Close details form"
                            className="rounded p-1 text-slate-500 hover:bg-white hover:text-slate-800"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        {isAdmin && (
                          <div className="mb-4 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-white p-3.5 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={`winner-class-${student.registrationId}`}
                                className="block text-xs font-semibold text-slate-700"
                              >
                                Student Class (Admin Edit){' '}
                                <span className="text-red-600">*</span>
                              </label>
                              <select
                                id={`winner-class-${student.registrationId}`}
                                value={editClassInput}
                                onChange={(e) => {
                                  setEditClassInput(e.target.value);
                                  setFormError(null);
                                }}
                                className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              >
                                {STUDENT_CLASSES.map((cls) => (
                                  <option key={cls} value={cls}>
                                    {cls}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`winner-dob-${student.registrationId}`}
                                  className="block text-xs font-semibold text-slate-700"
                                >
                                  Date of Birth (Admin Edit){' '}
                                  <span className="text-red-600">*</span>
                                </label>
                                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                                  {editDobInput
                                    ? formatDobDisplay(editDobInput)
                                    : ''}
                                </span>
                              </div>
                              <input
                                id={`winner-dob-${student.registrationId}`}
                                type="date"
                                max={new Date().toISOString().split('T')[0]}
                                value={editDobInput}
                                onChange={(e) => {
                                  setEditDobInput(e.target.value);
                                  setFormError(null);
                                }}
                                required
                                className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              />
                            </div>
                          </div>
                        )}

                        {editorMode !== 'admin_edit_info' && (
                          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor={`father-name-${student.registrationId}`}
                                className="block text-xs font-semibold text-slate-700"
                              >
                                Father&apos;s Name{' '}
                                <span className="text-red-600">*</span>
                              </label>
                              <input
                                id={`father-name-${student.registrationId}`}
                                type="text"
                                autoCapitalize="characters"
                                value={fatherNameInput}
                                onChange={(e) => {
                                  setFatherNameInput(
                                    e.target.value.toUpperCase()
                                  );
                                  setFormError(null);
                                }}
                                placeholder="ENTER FATHER'S FULL NAME"
                                maxLength={120}
                                required
                                autoFocus={!isAdmin}
                                className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium uppercase text-slate-900 placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              />
                              <p className="mt-1 text-xs text-slate-500">
                                Automatically converted to CAPITAL LETTERS
                              </p>
                            </div>

                            <div>
                              <div className="flex items-center justify-between">
                                <label
                                  htmlFor={`pen-number-${student.registrationId}`}
                                  className="block text-xs font-semibold text-slate-700"
                                >
                                  PEN (as per UDISE+) Number{' '}
                                  <span className="text-red-600">*</span>
                                </label>
                                <span
                                  className={`font-mono text-[11px] font-semibold tabular-nums ${
                                    penNumberInput.length === 11
                                      ? 'text-emerald-700'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {penNumberInput.length}/11 digits
                                </span>
                              </div>
                              <input
                                id={`pen-number-${student.registrationId}`}
                                type="text"
                                inputMode="numeric"
                                pattern="\d{11}"
                                value={penNumberInput}
                                onChange={(e) => {
                                  const digitsOnly = e.target.value
                                    .replace(/\D/g, '')
                                    .slice(0, 11);
                                  setPenNumberInput(digitsOnly);
                                  setFormError(null);
                                }}
                                placeholder="Enter 11-digit numeric PEN"
                                maxLength={11}
                                required
                                className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 tabular-nums placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              />
                              <p className="mt-1 text-xs text-slate-500">
                                Must be exactly 11 numeric digits (0–9)
                              </p>
                            </div>
                          </div>
                        )}

                        {/* Highlighted Date of Birth Birth-Certificate verification warning */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5">
                          <div className="flex items-center gap-2 text-xs font-semibold text-amber-950">
                            <AlertTriangle
                              className="h-4 w-4 shrink-0 text-amber-800"
                              aria-hidden="true"
                            />
                            <span>
                              Check Date of Birth with original Birth
                              Certificate before Final Submit (dd-mm-yyyy):
                            </span>
                          </div>
                          <span className="font-mono text-sm font-bold tracking-wide text-amber-950 tabular-nums">
                            {activeDobDisplay}
                          </span>
                        </div>

                        {formError && (
                          <div
                            role="alert"
                            className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-900"
                          >
                            <AlertCircle
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700"
                              aria-hidden="true"
                            />
                            <span>{formError}</span>
                          </div>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-2.5">
                          <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                          >
                            {isSaving
                              ? 'Saving...'
                              : editorMode === 'add_details'
                                ? 'Final Submit'
                                : 'Save Changes'}
                          </button>
                          <button
                            type="button"
                            onClick={closeEditor}
                            disabled={isSaving}
                            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Final Submit Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(confirmFinalSubmitStudent)}
        title="Confirm Final Submit"
        description={
          confirmFinalSubmitStudent
            ? `Check Date of Birth (${formatDobDisplay(
                isAdmin && editDobInput
                  ? editDobInput
                  : confirmFinalSubmitStudent.dateOfBirth
              )}) for ${confirmFinalSubmitStudent.studentName}${
                confirmFinalSubmitStudent.studentClass
                  ? ` (${confirmFinalSubmitStudent.studentClass})`
                  : ''
              } with original Birth Certificate before Final Submit. Once submitted, only Admin can edit or delete.`
            : ''
        }
        confirmLabel="Yes, Final Submit"
        cancelLabel="Review Again"
        isBusy={isSaving}
        onCancel={() => {
          if (!isSaving) setConfirmFinalSubmitStudent(null);
        }}
        onConfirm={() => {
          if (confirmFinalSubmitStudent) {
            void executeStudentSave(confirmFinalSubmitStudent);
          }
        }}
      />

      {/* Admin Delete Submitted Winner Details Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(pendingDeleteStudent)}
        title="Delete Submitted Winner Details?"
        description={
          pendingDeleteStudent
            ? `Remove submitted Father's Name and PEN (UDISE+) Number for ${pendingDeleteStudent.studentName} (${pendingDeleteStudent.schoolName})?`
            : ''
        }
        confirmLabel="Delete Details"
        isBusy={isDeletingDetail}
        onCancel={() => {
          if (!isDeletingDetail) setPendingDeleteStudent(null);
        }}
        onConfirm={() => void handleConfirmDeleteDetail()}
      />
    </div>
  );
}
