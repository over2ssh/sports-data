import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  FileDown,
  Hash,
  LogOut,
  Pencil,
  Printer,
  Save,
  Search,
  Ticket,
  Trash2,
  X,
} from 'lucide-react';
import { RegistrationPayloadInput } from '../services/registrationsDb';
import {
  GROUP_DIVISIONS,
  GROUP_EVENTS,
  GROUP_MIN_DOB,
  Gender,
  GroupDivision,
  MAX_EVENTS_PER_STUDENT,
  SPORTS_EVENTS,
  STUDENT_CLASSES,
  SportsEventId,
  StudentRegistration,
  formatGroupLabel,
  getAutoAllottedGroupForDob,
  getEventsForGroup,
  isSingleOnlyEvent,
  validateDateOfBirthForGroup,
} from '../types/sports';
import { calculateAge, formatDobDisplay, getEventLabel } from '../utils/storage';
import {
  CouponSheetSchoolRow,
  generateCouponDistributionSheetPdf,
  generateSchoolWiseFinalListPdf,
} from '../utils/pdfReceipt';
import { BibManagerModal } from './BibManagerModal';
import { ConfirmDialog } from './ConfirmDialog';

interface AdminPortalViewProps {
  adminEmail: string;
  registrations: StudentRegistration[];
  schools: string[];
  currentNextBibCounter: number;
  isLoading: boolean;
  loadError: string | null;
  onUpdateRegistration: (
    id: string,
    data: RegistrationPayloadInput
  ) => Promise<void>;
  onUpdateSingleBib: (id: string, bibNumber: number) => Promise<void>;
  onBulkUpdateBibs: (
    updates: Array<{ id: string; bibNumber: number }>,
    nextCounterBib?: number
  ) => Promise<void>;
  onResetBibCounter: (nextCounterBib: number) => Promise<void>;
  onDeleteRegistration: (id: string) => Promise<void>;
  onSignOut: () => void;
}

interface EditErrors {
  bibNumber?: string;
  schoolName?: string;
  studentName?: string;
  studentClass?: string;
  dateOfBirth?: string;
  events?: string;
  submit?: string;
}

export function AdminPortalView({
  adminEmail,
  registrations,
  schools,
  currentNextBibCounter,
  isLoading,
  loadError,
  onUpdateRegistration,
  onUpdateSingleBib,
  onBulkUpdateBibs,
  onResetBibCounter,
  onDeleteRegistration,
  onSignOut,
}: AdminPortalViewProps) {
  const [adminViewMode, setAdminViewMode] = useState<
    'submissions' | 'school_print' | 'coupon_sheet'
  >('submissions');
  const [searchQuery, setSearchQuery] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<string>('All');
  const [groupFilter, setGroupFilter] = useState<'All' | GroupDivision>('All');
  const [genderFilter, setGenderFilter] = useState<'All' | Gender>('All');
  const [eventFilter, setEventFilter] = useState<'All' | SportsEventId>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'bib_asc' | 'bib_desc'>(
    'newest'
  );
  const [printSortBy, setPrintSortBy] = useState<
    'bib_asc' | 'group_bib' | 'name'
  >('bib_asc');

  // Inline quick BIB edit state
  const [inlineBibId, setInlineBibId] = useState<string | null>(null);
  const [inlineBibValue, setInlineBibValue] = useState<string>('');
  const [inlineBibError, setInlineBibError] = useState<string | null>(null);
  const [isSavingInlineBib, setIsSavingInlineBib] = useState<boolean>(false);

  // Bulk BIB Manager modal state
  const [isBibModalOpen, setIsBibModalOpen] = useState<boolean>(false);

  // Edit modal state
  const [editingEntry, setEditingEntry] = useState<StudentRegistration | null>(
    null
  );
  const [editBibNumber, setEditBibNumber] = useState('');
  const [editSchool, setEditSchool] = useState('');
  const [editStudentName, setEditStudentName] = useState('');
  const [editClass, setEditClass] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editGroup, setEditGroup] = useState<GroupDivision>('A');
  const [editGender, setEditGender] = useState<Gender>('Boys');
  const [editEvents, setEditEvents] = useState<SportsEventId[]>([]);
  const [editErrors, setEditErrors] = useState<EditErrors>({});
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Delete confirmation state
  const [deletingEntry, setDeletingEntry] =
    useState<StudentRegistration | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const allSchoolOptions = useMemo(() => {
    const set = new Set<string>(schools);
    for (const r of registrations) {
      if (r.schoolName) set.add(r.schoolName);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [schools, registrations]);

  const stats = useMemo(() => {
    let boys = 0;
    let girls = 0;
    let eventEntries = 0;
    const uniqueSchools = new Set<string>();
    for (const r of registrations) {
      if (r.gender === 'Boys') boys += 1;
      else girls += 1;
      eventEntries += r.events.length;
      if (r.schoolName) uniqueSchools.add(r.schoolName);
    }
    return {
      total: registrations.length,
      schoolsCount: uniqueSchools.size,
      boys,
      girls,
      eventEntries,
    };
  }, [registrations]);

  const filteredRegistrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = registrations.filter((r) => {
      if (q) {
        const matchesName = r.studentName.toLowerCase().includes(q);
        const matchesSchool = r.schoolName.toLowerCase().includes(q);
        const matchesBib =
          r.bibNumber !== undefined && String(r.bibNumber).includes(q);
        if (!matchesName && !matchesSchool && !matchesBib) return false;
      }
      if (schoolFilter !== 'All' && r.schoolName !== schoolFilter) return false;
      if (groupFilter !== 'All' && r.group !== groupFilter) return false;
      if (genderFilter !== 'All' && r.gender !== genderFilter) return false;
      if (eventFilter !== 'All' && !r.events.includes(eventFilter)) return false;
      return true;
    });

    if (sortBy === 'bib_asc') {
      return [...list].sort(
        (a, b) => (a.bibNumber ?? 999999) - (b.bibNumber ?? 999999)
      );
    }
    if (sortBy === 'bib_desc') {
      return [...list].sort(
        (a, b) => (b.bibNumber ?? 0) - (a.bibNumber ?? 0)
      );
    }
    return list;
  }, [
    registrations,
    searchQuery,
    schoolFilter,
    groupFilter,
    genderFilter,
    eventFilter,
    sortBy,
  ]);

  const schoolWiseSections = useMemo(() => {
    const grouped = new Map<string, StudentRegistration[]>();
    for (const r of registrations) {
      if (schoolFilter !== 'All' && r.schoolName !== schoolFilter) continue;
      if (groupFilter !== 'All' && r.group !== groupFilter) continue;
      if (genderFilter !== 'All' && r.gender !== genderFilter) continue;
      if (eventFilter !== 'All' && !r.events.includes(eventFilter)) continue;

      const list = grouped.get(r.schoolName) ?? [];
      list.push(r);
      grouped.set(r.schoolName, list);
    }

    const sections = Array.from(grouped.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([schoolName, list]) => {
        const sorted = [...list].sort((a, b) => {
          if (printSortBy === 'group_bib') {
            const grpCmp = a.group.localeCompare(b.group);
            if (grpCmp !== 0) return grpCmp;
            return (a.bibNumber ?? 999999) - (b.bibNumber ?? 999999);
          }
          if (printSortBy === 'name') {
            return a.studentName.localeCompare(b.studentName);
          }
          return (a.bibNumber ?? 999999) - (b.bibNumber ?? 999999);
        });
        return { schoolName, students: sorted };
      });

    return sections;
  }, [
    registrations,
    schoolFilter,
    groupFilter,
    genderFilter,
    eventFilter,
    printSortBy,
  ]);

  const schoolWiseFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (groupFilter !== 'All') parts.push(formatGroupLabel(groupFilter));
    if (genderFilter !== 'All') parts.push(`${genderFilter} Division`);
    if (eventFilter !== 'All') parts.push(getEventLabel(eventFilter));
    return parts.join(' · ');
  }, [groupFilter, genderFilter, eventFilter]);

  const handleDownloadSchoolWisePdf = () => {
    generateSchoolWiseFinalListPdf({
      schoolSections: schoolWiseSections,
      filterSummary: schoolWiseFilterSummary || undefined,
    });
  };

  const couponSheetRows = useMemo<CouponSheetSchoolRow[]>(() => {
    const countsBySchool = new Map<string, number>();
    for (const r of registrations) {
      if (!r.schoolName) continue;
      countsBySchool.set(
        r.schoolName,
        (countsBySchool.get(r.schoolName) ?? 0) + 1
      );
    }

    return allSchoolOptions.map((schoolName) => ({
      schoolName,
      totalStudents: countsBySchool.get(schoolName) ?? 0,
    }));
  }, [allSchoolOptions, registrations]);

  const handleDownloadCouponSheetPdf = () => {
    generateCouponDistributionSheetPdf(couponSheetRows);
  };

  const startInlineBibEdit = (entry: StudentRegistration) => {
    setInlineBibId(entry.id);
    setInlineBibValue(
      entry.bibNumber !== undefined ? String(entry.bibNumber) : ''
    );
    setInlineBibError(null);
  };

  const cancelInlineBibEdit = () => {
    if (isSavingInlineBib) return;
    setInlineBibId(null);
    setInlineBibValue('');
    setInlineBibError(null);
  };

  const saveInlineBibEdit = async (entryId: string) => {
    if (isSavingInlineBib) return;
    const parsed = Number(inlineBibValue.trim());
    if (
      !inlineBibValue.trim() ||
      !Number.isInteger(parsed) ||
      parsed < 101 ||
      parsed > 999999
    ) {
      setInlineBibError('Must be >= 101');
      return;
    }

    const conflict = registrations.find(
      (r) => r.id !== entryId && r.bibNumber === parsed
    );
    if (conflict) {
      setInlineBibError(`Used by ${conflict.studentName}`);
      return;
    }

    setIsSavingInlineBib(true);
    try {
      await onUpdateSingleBib(entryId, parsed);
      setInlineBibId(null);
      setInlineBibValue('');
      setInlineBibError(null);
    } catch (err: unknown) {
      setInlineBibError(
        err instanceof Error ? err.message : 'Save failed'
      );
    } finally {
      setIsSavingInlineBib(false);
    }
  };

  const openEditModal = (entry: StudentRegistration) => {
    setEditingEntry(entry);
    setEditBibNumber(
      entry.bibNumber !== undefined ? String(entry.bibNumber) : ''
    );
    setEditSchool(entry.schoolName);
    setEditStudentName(entry.studentName);
    setEditClass(entry.studentClass);
    setEditDob(entry.dateOfBirth);
    setEditGroup(entry.group);
    setEditGender(entry.gender);
    setEditEvents(entry.events);
    setEditErrors({});
  };

  const closeEditModal = () => {
    if (isSavingEdit) return;
    setEditingEntry(null);
    setEditErrors({});
  };

  const handleEditDobChange = (nextDob: string) => {
    setEditDob(nextDob);
    if (!nextDob) {
      setEditErrors((prev) => ({ ...prev, dateOfBirth: undefined }));
      return;
    }
    if (editGroup === 'D' || editGroup === 'E') {
      setEditErrors((prev) => ({
        ...prev,
        dateOfBirth: validateDateOfBirthForGroup(nextDob, editGroup) ?? undefined,
      }));
      return;
    }
    const allottedGroup = getAutoAllottedGroupForDob(nextDob);
    if (allottedGroup) {
      setEditGroup(allottedGroup);
      const allowed = GROUP_EVENTS[allottedGroup];
      setEditEvents((prev) => prev.filter((id) => allowed.includes(id)));
      setEditErrors((prev) => ({
        ...prev,
        dateOfBirth: undefined,
        events: undefined,
      }));
      return;
    }
    setEditErrors((prev) => ({
      ...prev,
      dateOfBirth: validateDateOfBirthForGroup(nextDob, editGroup) ?? undefined,
    }));
  };

  const handleEditGroupChange = (nextGroup: GroupDivision) => {
    setEditGroup(nextGroup);
    const groupDef = GROUP_DIVISIONS.find((g) => g.value === nextGroup);
    if (groupDef?.fixedGender) {
      setEditGender(groupDef.fixedGender);
    }
    const allowed = GROUP_EVENTS[nextGroup];
    setEditEvents((prev) => prev.filter((id) => allowed.includes(id)));
    const nextDobErr = editDob
      ? validateDateOfBirthForGroup(editDob, nextGroup) ?? undefined
      : undefined;
    setEditErrors((prev) => ({
      ...prev,
      events: undefined,
      dateOfBirth: nextDobErr,
    }));
  };

  const handleToggleEditEvent = (eventId: SportsEventId) => {
    setEditErrors((prev) => ({ ...prev, events: undefined }));
    setEditEvents((prev) => {
      if (prev.includes(eventId)) {
        return prev.filter((id) => id !== eventId);
      }
      if (prev.some((id) => isSingleOnlyEvent(id))) {
        return prev;
      }
      if (isSingleOnlyEvent(eventId) && prev.length > 0) {
        return prev;
      }
      if (prev.length >= MAX_EVENTS_PER_STUDENT) {
        return prev;
      }
      return [...prev, eventId];
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry || isSavingEdit) return;

    const nextErrors: EditErrors = {};
    const parsedBib = Number(editBibNumber.trim());
    if (
      !editBibNumber.trim() ||
      !Number.isInteger(parsedBib) ||
      parsedBib < 101 ||
      parsedBib > 999999
    ) {
      nextErrors.bibNumber = 'BIB number must be a whole number (101 or higher).';
    }
    if (!editSchool.trim()) {
      nextErrors.schoolName = 'Please select a school.';
    }
    if (!editStudentName.trim()) {
      nextErrors.studentName = 'Student name is required.';
    }
    if (!STUDENT_CLASSES.includes(editClass)) {
      nextErrors.studentClass = 'Please select a valid class (PP to V).';
    }
    const dobErr = validateDateOfBirthForGroup(editDob, editGroup);
    if (dobErr) {
      nextErrors.dateOfBirth = dobErr;
    }
    if (editEvents.length === 0) {
      nextErrors.events = 'Select at least 1 event.';
    } else if (
      editEvents.some((id) => isSingleOnlyEvent(id)) &&
      editEvents.length > 1
    ) {
      nextErrors.events =
        'Yoga or Gymnastics cannot be combined with any other event.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setEditErrors(nextErrors);
      return;
    }

    const activeDef = GROUP_DIVISIONS.find((g) => g.value === editGroup);
    const finalGender = activeDef?.fixedGender ?? editGender;

    setIsSavingEdit(true);
    try {
      await onUpdateRegistration(editingEntry.id, {
        bibNumber: parsedBib,
        schoolName: editSchool.trim().toUpperCase(),
        studentName: editStudentName.trim().toUpperCase(),
        studentClass: editClass,
        dateOfBirth: editDob,
        gender: finalGender,
        group: editGroup,
        events: editEvents,
      });
      setEditingEntry(null);
      setEditErrors({});
    } catch (err: unknown) {
      let msg =
        err instanceof Error
          ? err.message
          : 'Failed to update registration.';
      if (msg.startsWith('{')) {
        try {
          const parsed = JSON.parse(msg) as { error?: string };
          if (typeof parsed.error === 'string' && parsed.error.trim()) {
            msg = parsed.error;
          }
        } catch {
          // Keep original message
        }
      }
      setEditErrors({
        submit: msg,
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingEntry || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDeleteRegistration(deletingEntry.id);
      setDeletingEntry(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const activeEditGroupDef = GROUP_DIVISIONS.find((g) => g.value === editGroup)!;
  const editAvailableEvents = getEventsForGroup(editGroup);
  const editMinDobRule = GROUP_MIN_DOB[editGroup];
  const editHasSingleOnlyEvent = editEvents.some((id) => isSingleOnlyEvent(id));

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-blue-300 bg-gradient-to-r from-blue-100 via-sky-100 to-indigo-100 px-6 py-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {adminViewMode === 'school_print'
              ? 'School-Wise Final List'
              : adminViewMode === 'coupon_sheet'
              ? 'Tiffin & Meal Coupon Sheet'
              : 'Admin Submissions Manager'}
          </h1>
          <p className="mt-1 text-sm text-slate-700">
            {adminViewMode === 'school_print'
              ? 'Official school-wise final participant sheets with BIB numbers, divisions, and events ready for printing or PDF download.'
              : adminViewMode === 'coupon_sheet'
              ? 'Sports Day (2nd December 2026) school-wise total student count sheet with columns to record Tiffin & Meal coupons issued.'
              : 'Central registry of all school submissions. Review, filter, edit, or delete student entries in real time.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {adminViewMode !== 'submissions' ? (
            <button
              type="button"
              onClick={() => setAdminViewMode('submissions')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Submissions</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setAdminViewMode('school_print')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>School-Wise Final List</span>
              </button>
              <button
                type="button"
                onClick={() => setAdminViewMode('coupon_sheet')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 whitespace-nowrap"
              >
                <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tiffin &amp; Meal Sheet</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setIsBibModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
          >
            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset / Change BIBs</span>
          </button>
          <div className="rounded-lg border border-blue-200 bg-white/90 px-3 py-1.5 text-xs">
            <span className="text-slate-500">Admin: </span>
            <span className="font-semibold text-slate-900">{adminEmail}</span>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      {adminViewMode === 'coupon_sheet' ? (
        <div className="space-y-6 print:space-y-0">
          {/* Coupon Sheet Action Bar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white p-4">
            <div className="text-xs text-slate-600">
              Showing all{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {couponSheetRows.length}
              </span>{' '}
              schools · Total{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {stats.total}
              </span>{' '}
              registered students for{' '}
              <span className="font-semibold text-slate-900">
                2nd December 2026
              </span>
              .
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCouponSheetPdf}
                disabled={couponSheetRows.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
              >
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download Coupon Sheet PDF</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                disabled={couponSheetRows.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Print Sheet</span>
              </button>
            </div>
          </div>

          {loadError ? (
            <div className="rounded-xl border border-red-200 bg-white px-6 py-12 text-center">
              <p className="text-sm font-semibold text-red-700">
                Failed to load shared registrations
              </p>
              <p className="mt-1 text-xs text-slate-600">{loadError}</p>
            </div>
          ) : isLoading ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-xs font-medium text-slate-500">
              Loading school student counts...
            </div>
          ) : (
            <article className="overflow-hidden rounded-xl border border-slate-300 bg-white print:rounded-none print:border-slate-500">
              <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 px-6 py-4 text-white print:bg-slate-900 print:px-4 print:py-2.5">
                <div>
                  <div className="font-display text-base font-bold tracking-tight">
                    Panchayet Level Sports 2026
                  </div>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Kumursha Anchal Level Sports · Tiffin &amp; Meal Coupon Issue Sheet
                  </p>
                </div>
                <div className="rounded-lg bg-blue-700 px-3.5 py-1.5 text-right">
                  <div className="text-[10px] font-medium uppercase tracking-wide text-blue-100">
                    Sports Day
                  </div>
                  <div className="font-display text-sm font-bold">
                    2nd December 2026
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-6 py-2.5 text-xs print:px-4 print:py-1.5">
                <span className="font-semibold text-slate-800">
                  School-Wise Student Strength &amp; Coupon Distribution Record
                </span>
                <span className="text-slate-600">
                  Total Schools:{' '}
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {couponSheetRows.length}
                  </span>{' '}
                  · Total Students:{' '}
                  <span className="font-mono font-bold text-blue-800 tabular-nums">
                    {stats.total}
                  </span>
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-100 text-[11px] font-bold text-slate-800">
                      <th
                        scope="col"
                        className="w-12 border-r border-slate-300 py-2.5 text-center print:py-1.5"
                      >
                        #
                      </th>
                      <th
                        scope="col"
                        className="border-r border-slate-300 px-3 py-2.5 print:py-1.5"
                      >
                        School Name
                      </th>
                      <th
                        scope="col"
                        className="w-32 border-r border-slate-300 px-3 py-2.5 text-center print:py-1.5"
                      >
                        Total Students
                      </th>
                      <th
                        scope="col"
                        className="w-40 border-r border-slate-300 px-3 py-2.5 text-center print:py-1.5"
                      >
                        Tiffin Coupons Issued
                      </th>
                      <th
                        scope="col"
                        className="w-40 px-3 py-2.5 text-center print:py-1.5"
                      >
                        Meal Coupons Issued
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {couponSheetRows.map((row, idx) => (
                      <tr
                        key={row.schoolName}
                        className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}
                      >
                        <td className="border-r border-slate-300 py-2.5 text-center font-mono text-slate-600 tabular-nums print:py-1.5">
                          {idx + 1}
                        </td>
                        <td className="border-r border-slate-300 px-3 py-2.5 font-semibold text-slate-900 print:py-1.5">
                          {row.schoolName}
                        </td>
                        <td className="border-r border-slate-300 px-3 py-2.5 text-center font-mono font-bold text-blue-800 tabular-nums print:py-1.5">
                          {row.totalStudents}
                        </td>
                        <td className="border-r border-slate-300 px-3 py-2.5 print:py-1.5" />
                        <td className="px-3 py-2.5 print:py-1.5" />
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-400 bg-slate-100 font-bold text-slate-900">
                      <td
                        colSpan={2}
                        className="border-r border-slate-300 px-3 py-2.5 print:py-1.5"
                      >
                        GRAND TOTAL (ALL SCHOOLS)
                      </td>
                      <td className="border-r border-slate-300 px-3 py-2.5 text-center font-mono text-sm text-blue-800 tabular-nums print:py-1.5">
                        {stats.total}
                      </td>
                      <td className="border-r border-slate-300 px-3 py-2.5 print:py-1.5" />
                      <td className="px-3 py-2.5 print:py-1.5" />
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-8 border-t border-slate-200 px-6 pb-4 pt-10 text-[11px] text-slate-600 print:px-4 print:pt-8">
                <div className="w-56 border-t border-slate-400 pt-1.5">
                  Coupon Distribution In-Charge
                </div>
                <div className="w-48 border-t border-slate-400 pt-1.5 text-right">
                  Meet Convener / Verification
                </div>
              </div>
            </article>
          )}
        </div>
      ) : adminViewMode === 'school_print' ? (
        <div className="space-y-6">
          {/* Print & Filter Controls */}
          <div className="no-print space-y-3 rounded-xl border border-indigo-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                Ready to print{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {schoolWiseSections.length}
                </span>{' '}
                {schoolWiseSections.length === 1 ? 'school' : 'schools'} (
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {schoolWiseSections.reduce(
                    (sum, s) => sum + s.students.length,
                    0
                  )}
                </span>{' '}
                students). Each school starts on a new page when printed.
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSchoolWisePdf}
                  disabled={schoolWiseSections.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 whitespace-nowrap"
                >
                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {schoolFilter === 'All'
                      ? 'Download All Schools PDF'
                      : 'Download School PDF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={schoolWiseSections.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print Final List</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                aria-label="Filter printable list by school"
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">
                  All Submitted Schools ({stats.schoolsCount})
                </option>
                {allSchoolOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter printable list by group"
                value={groupFilter}
                onChange={(e) =>
                  setGroupFilter(e.target.value as 'All' | GroupDivision)
                }
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Groups (A–E)</option>
                {GROUP_DIVISIONS.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label} ({g.subtitle})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter printable list by category"
                value={genderFilter}
                onChange={(e) =>
                  setGenderFilter(e.target.value as 'All' | Gender)
                }
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Categories (Boys &amp; Girls)</option>
                <option value="Boys">Boys Only</option>
                <option value="Girls">Girls Only</option>
              </select>

              <select
                aria-label="Sort students inside each school"
                value={printSortBy}
                onChange={(e) =>
                  setPrintSortBy(
                    e.target.value as 'bib_asc' | 'group_bib' | 'name'
                  )
                }
                className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
              >
                <option value="bib_asc">Sort: BIB No. (Low to High)</option>
                <option value="group_bib">Sort: Group (A–E) &amp; BIB</option>
                <option value="name">Sort: Student Name (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Printable School Sheets */}
          {loadError ? (
            <div className="rounded-xl border border-red-200 bg-white px-6 py-12 text-center">
              <p className="text-sm font-semibold text-red-700">
                Failed to load shared registrations
              </p>
              <p className="mt-1 text-xs text-slate-600">{loadError}</p>
            </div>
          ) : isLoading ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center text-xs font-medium text-slate-500">
              Loading submitted school registrations...
            </div>
          ) : schoolWiseSections.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-700">
                No submitted students found for the selected school or filters.
              </p>
            </div>
          ) : (
            <div className="space-y-6 print:space-y-0">
              {schoolWiseSections.map((section, secIndex) => {
                const boysCount = section.students.filter(
                  (s) => s.gender === 'Boys'
                ).length;
                const girlsCount = section.students.filter(
                  (s) => s.gender === 'Girls'
                ).length;
                const bibNums = section.students
                  .map((s) => s.bibNumber)
                  .filter((n): n is number => typeof n === 'number');
                const bibRange =
                  bibNums.length > 0
                    ? Math.min(...bibNums) === Math.max(...bibNums)
                      ? `BIB #${Math.min(...bibNums)}`
                      : `BIB #${Math.min(...bibNums)}–#${Math.max(...bibNums)}`
                    : null;

                return (
                  <article
                    key={section.schoolName}
                    className={`overflow-hidden rounded-xl border border-slate-300 bg-white print:rounded-none print:border-slate-400 ${
                      secIndex > 0 ? 'print:break-before-page' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 px-6 py-4 text-white print:bg-slate-900">
                      <div>
                        <div className="font-display text-base font-bold tracking-tight">
                          Panchayet Level Sports 2026
                        </div>
                        <p className="mt-0.5 text-xs text-slate-300">
                          Kumursha Anchal Level Sports · School-Wise Final List
                        </p>
                      </div>
                      <div className="rounded-lg bg-blue-700 px-3.5 py-1.5 text-right">
                        <div className="text-[10px] font-medium uppercase tracking-wide text-blue-100">
                          Total Students
                        </div>
                        <div className="font-mono text-base font-bold tabular-nums">
                          {section.students.length}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-6 py-3">
                      <div>
                        <h2 className="font-display text-sm font-bold text-slate-900">
                          {section.schoolName}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-600">
                          Division Summary:{' '}
                          <span className="font-mono font-semibold text-slate-800">
                            {boysCount}
                          </span>{' '}
                          Boys ·{' '}
                          <span className="font-mono font-semibold text-slate-800">
                            {girlsCount}
                          </span>{' '}
                          Girls
                          {bibRange ? ` · ${bibRange}` : ''}
                        </p>
                      </div>
                      {schoolWiseFilterSummary && (
                        <span className="text-xs font-medium text-slate-600">
                          {schoolWiseFilterSummary}
                        </span>
                      )}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-100/80 text-[11px] font-semibold text-slate-700">
                            <th scope="col" className="py-2.5 pl-6 pr-2">
                              #
                            </th>
                            <th scope="col" className="px-2.5 py-2.5">
                              BIB No.
                            </th>
                            <th scope="col" className="px-2.5 py-2.5">
                              Student Name &amp; Class
                            </th>
                            <th scope="col" className="px-2.5 py-2.5">
                              DOB (Age)
                            </th>
                            <th scope="col" className="px-2.5 py-2.5">
                              Division
                            </th>
                            <th scope="col" className="py-2.5 pl-2.5 pr-6">
                              Events
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {section.students.map((student, idx) => {
                            const age = calculateAge(student.dateOfBirth);
                            return (
                              <tr
                                key={student.id}
                                className="break-inside-avoid"
                              >
                                <td className="py-2.5 pl-6 pr-2 align-top font-mono text-slate-500 tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="px-2.5 py-2.5 align-top font-mono font-bold text-blue-800 tabular-nums whitespace-nowrap">
                                  {student.bibNumber ?? '—'}
                                </td>
                                <td className="px-2.5 py-2.5 align-top">
                                  <div className="font-semibold text-slate-900">
                                    {student.studentName}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {student.studentClass}
                                  </div>
                                </td>
                                <td className="px-2.5 py-2.5 align-top font-mono text-slate-700 tabular-nums whitespace-nowrap">
                                  {formatDobDisplay(student.dateOfBirth)}
                                  {age !== null ? ` (${age}y)` : ''}
                                </td>
                                <td className="px-2.5 py-2.5 align-top font-medium text-slate-800 whitespace-nowrap">
                                  {student.gender} · {formatGroupLabel(student.group)}
                                </td>
                                <td className="py-2.5 pl-2.5 pr-6 align-top text-slate-800">
                                  {student.events
                                    .map((ev) => getEventLabel(ev))
                                    .join(', ')}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-8 border-t border-slate-200 px-6 pb-4 pt-10 text-[11px] text-slate-600">
                      <div className="w-56 border-t border-slate-400 pt-1.5">
                        Head of Institution / Teacher-in-Charge
                      </div>
                      <div className="w-48 border-t border-slate-400 pt-1.5 text-right">
                        Meet Official / Verification
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>

      {/* Main Card */}
      <section className="overflow-hidden rounded-xl border border-indigo-300 bg-white">
        {/* Metrics Strip */}
        <div className="grid grid-cols-2 divide-y divide-slate-200 border-b border-indigo-200 sm:grid-cols-5 sm:divide-x sm:divide-y-0">
          <div className="bg-slate-100 px-5 py-4">
            <p className="text-xs font-semibold text-slate-700">
              Total Students
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.total}
            </p>
          </div>
          <div className="bg-indigo-100/80 px-5 py-4">
            <p className="text-xs font-semibold text-indigo-900">
              Schools Submitted
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-indigo-950 tabular-nums">
              {stats.schoolsCount}
            </p>
          </div>
          <div className="bg-sky-100 px-5 py-4">
            <p className="text-xs font-semibold text-sky-900">Boys Division</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-sky-950 tabular-nums">
              {stats.boys}
            </p>
          </div>
          <div className="bg-rose-100 px-5 py-4">
            <p className="text-xs font-semibold text-rose-900">
              Girls Division
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-rose-950 tabular-nums">
              {stats.girls}
            </p>
          </div>
          <div className="col-span-2 bg-amber-100 px-5 py-4 sm:col-span-1">
            <p className="text-xs font-semibold text-amber-900">
              Event Entries
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-amber-950 tabular-nums">
              {stats.eventEntries}
            </p>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="grid grid-cols-1 gap-3 border-b border-indigo-200 bg-indigo-50/70 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, school, or BIB..."
              aria-label="Search student, school, or BIB"
              className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter by school"
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Schools</option>
            {allSchoolOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by group"
            value={groupFilter}
            onChange={(e) =>
              setGroupFilter(e.target.value as 'All' | GroupDivision)
            }
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Groups (A–E)</option>
            {GROUP_DIVISIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label} ({g.subtitle})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by category"
            value={genderFilter}
            onChange={(e) =>
              setGenderFilter(e.target.value as 'All' | Gender)
            }
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Categories (Boys &amp; Girls)</option>
            <option value="Boys">Boys Only</option>
            <option value="Girls">Girls Only</option>
          </select>

          <select
            aria-label="Filter by event"
            value={eventFilter}
            onChange={(e) =>
              setEventFilter(e.target.value as 'All' | SportsEventId)
            }
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="All">All Events</option>
            {SPORTS_EVENTS.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.label}
              </option>
            ))}
          </select>
        </div>

        {/* Sort & BIB Hint Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-2.5 text-xs">
          <p className="text-slate-600">
            Showing{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {filteredRegistrations.length}
            </span>{' '}
            of{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {registrations.length}
            </span>{' '}
            entries · Next auto BIB:{' '}
            <span className="font-mono font-semibold text-blue-700">
              #{currentNextBibCounter}
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {couponSheetRows.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadCouponSheetPdf}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap"
              >
                <FileDown className="h-3 w-3" aria-hidden="true" />
                <span>Download Coupon Sheet PDF</span>
              </button>
            )}
            {schoolWiseSections.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadSchoolWisePdf}
                className="inline-flex items-center gap-1.5 rounded-md border border-blue-300 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap"
              >
                <FileDown className="h-3 w-3" aria-hidden="true" />
                <span>
                  {schoolFilter !== 'All'
                    ? 'Download School PDF'
                    : 'Download School-Wise PDF'}
                </span>
              </button>
            )}
            <label
              htmlFor="admin-sort-order"
              className="text-xs font-medium text-slate-600"
            >
              Sort:
            </label>
            <select
              id="admin-sort-order"
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'newest' | 'bib_asc' | 'bib_desc')
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="newest">Newest Submitted</option>
              <option value="bib_asc">BIB No. (Low to High)</option>
              <option value="bib_desc">BIB No. (High to Low)</option>
            </select>
          </div>
        </div>

        {/* Table / States */}
        {loadError ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-red-700">
              Failed to load shared registrations
            </p>
            <p className="mt-1 text-xs text-slate-600">{loadError}</p>
          </div>
        ) : isLoading ? (
          <div className="px-6 py-16 text-center text-xs font-medium text-slate-500">
            Loading submitted school registrations...
          </div>
        ) : registrations.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-display text-base font-semibold text-slate-900">
              No school submissions recorded yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              As soon as any school submits student entries on the Registration tab, they will appear here automatically.
            </p>
          </div>
        ) : filteredRegistrations.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              No submissions match your active search or filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSchoolFilter('All');
                setGroupFilter('All');
                setGenderFilter('All');
                setEventFilter('All');
              }}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th scope="col" className="py-3 pl-5 pr-3 whitespace-nowrap">
                    #
                  </th>
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">
                    BIB No.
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
                  <th scope="col" className="px-3 py-3 whitespace-nowrap">
                    Submitted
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
                {filteredRegistrations.map((entry, idx) => {
                  const age = calculateAge(entry.dateOfBirth);
                  return (
                    <tr
                      key={entry.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-3.5 pl-5 pr-3 align-top font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3.5 align-top whitespace-nowrap">
                        {inlineBibId === entry.id ? (
                          <div className="space-y-1">
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={101}
                                max={999999}
                                value={inlineBibValue}
                                autoFocus
                                aria-label={`New BIB number for ${entry.studentName}`}
                                onChange={(e) => {
                                  setInlineBibValue(e.target.value);
                                  setInlineBibError(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void saveInlineBibEdit(entry.id);
                                  } else if (e.key === 'Escape') {
                                    cancelInlineBibEdit();
                                  }
                                }}
                                className="w-20 rounded border border-blue-500 bg-white px-2 py-0.5 font-mono text-xs font-bold text-slate-900 focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void saveInlineBibEdit(entry.id)}
                                disabled={isSavingInlineBib}
                                aria-label="Save BIB number"
                                className="rounded bg-blue-700 p-1 text-white hover:bg-blue-800 disabled:opacity-50"
                              >
                                <Check className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelInlineBibEdit}
                                disabled={isSavingInlineBib}
                                aria-label="Cancel BIB edit"
                                className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-50"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                            {inlineBibError && (
                              <p className="text-[11px] font-medium text-red-600">
                                {inlineBibError}
                              </p>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startInlineBibEdit(entry)}
                            title="Click to quickly change BIB number"
                            aria-label={`Change BIB number ${entry.bibNumber ?? ''} for ${entry.studentName}`}
                            className="group inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-900 tabular-nums transition-colors hover:border-blue-400 hover:bg-blue-100"
                          >
                            <span>{entry.bibNumber ?? '—'}</span>
                            <Pencil
                              className="h-2.5 w-2.5 text-blue-600 opacity-60 group-hover:opacity-100"
                              aria-hidden="true"
                            />
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <div className="font-semibold text-slate-900">
                          {entry.studentName}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {entry.studentClass}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-top text-xs text-slate-700 max-w-[190px]">
                        <span>{entry.schoolName}</span>
                      </td>
                      <td className="px-3 py-3.5 align-top whitespace-nowrap">
                        <div className="font-mono text-xs text-slate-800 tabular-nums">
                          {formatDobDisplay(entry.dateOfBirth)}
                        </div>
                        {age !== null && (
                          <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                            {age} yrs
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ${
                            entry.gender === 'Boys'
                              ? 'bg-sky-100 text-sky-900'
                              : 'bg-rose-100 text-rose-900'
                          }`}
                        >
                          {entry.gender} · {formatGroupLabel(entry.group)}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 align-top text-xs text-slate-800">
                        <div className="space-y-0.5">
                          {entry.events.map((evId, evIdx) => (
                            <div key={evId} className="whitespace-nowrap">
                              <span className="mr-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                                {evIdx + 1}.
                              </span>
                              <span>{getEventLabel(evId)}</span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-top font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(entry.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(entry)}
                            aria-label={`Edit ${entry.studentName}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingEntry(entry)}
                            aria-label={`Delete ${entry.studentName}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Delete</span>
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
      </section>
        </>
      )}

      {/* Edit Modal */}
      {editingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-registration-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-sky-200 bg-sky-100 px-6 py-4">
              <div>
                <h2
                  id="edit-registration-title"
                  className="font-display text-base font-bold text-slate-900"
                >
                  Edit Submitted Student Entry
                </h2>
                <p className="mt-0.5 text-xs text-slate-700">
                  Changes save directly to the shared Sports 2026 database.
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                disabled={isSavingEdit}
                aria-label="Close edit dialog"
                className="rounded-lg p-1.5 text-slate-600 hover:bg-sky-200/70 hover:text-slate-900"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4 p-6">
              {editErrors.submit && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
                  {editErrors.submit}
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-school"
                  className="block text-xs font-semibold text-slate-700"
                >
                  School Name <span className="text-red-600">*</span>
                </label>
                <select
                  id="edit-school"
                  value={editSchool}
                  onChange={(e) => {
                    setEditSchool(e.target.value);
                    setEditErrors((prev) => ({
                      ...prev,
                      schoolName: undefined,
                    }));
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {allSchoolOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {editErrors.schoolName && (
                  <p className="mt-1 text-xs text-red-600">
                    {editErrors.schoolName}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-student-name"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Student Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="edit-student-name"
                    type="text"
                    autoCapitalize="characters"
                    value={editStudentName}
                    onChange={(e) => {
                      setEditStudentName(e.target.value.toUpperCase());
                      setEditErrors((prev) => ({
                        ...prev,
                        studentName: undefined,
                      }));
                    }}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  {editErrors.studentName && (
                    <p className="mt-1 text-xs text-red-600">
                      {editErrors.studentName}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="edit-bib-number"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    BIB No. <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="edit-bib-number"
                    type="number"
                    min={101}
                    max={999999}
                    value={editBibNumber}
                    onChange={(e) => {
                      setEditBibNumber(e.target.value);
                      setEditErrors((prev) => ({
                        ...prev,
                        bibNumber: undefined,
                      }));
                    }}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  {editErrors.bibNumber && (
                    <p className="mt-1 text-xs text-red-600">
                      {editErrors.bibNumber}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-class"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Student Class <span className="text-red-600">*</span>
                  </label>
                  <select
                    id="edit-class"
                    value={editClass}
                    onChange={(e) => {
                      setEditClass(e.target.value);
                      setEditErrors((prev) => ({
                        ...prev,
                        studentClass: undefined,
                      }));
                    }}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {STUDENT_CLASSES.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                  {editErrors.studentClass && (
                    <p className="mt-1 text-xs text-red-600">
                      {editErrors.studentClass}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="edit-dob"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Date of Birth <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="edit-dob"
                    type="date"
                    max={new Date().toISOString().split('T')[0]}
                    value={editDob}
                    onChange={(e) => handleEditDobChange(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  {editErrors.dateOfBirth ? (
                    <p className="mt-1 text-xs text-red-600">
                      {editErrors.dateOfBirth}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-500">
                      {editDob ? `DOB (dd-mm-yyyy): ${formatDobDisplay(editDob)} · ` : ''}
                      {editGroup === 'D' || editGroup === 'E'
                        ? `${activeEditGroupDef.label}: No age criteria (selected freely)`
                        : editDob && editMinDobRule
                        ? `Auto-allotted: ${activeEditGroupDef.label} (${editMinDobRule.display} or later)`
                        : 'Select any past DOB to auto-allot A (বিভাগ - ক), B (বিভাগ - খ), or C (বিভাগ - গ)'}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Group <span className="text-red-600">*</span>
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {GROUP_DIVISIONS.map((g) => {
                    const active = editGroup === g.value;
                    return (
                      <button
                        key={g.value}
                        type="button"
                        onClick={() => handleEditGroupChange(g.value)}
                        className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-blue-700 bg-blue-50 text-blue-800 font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div>{g.label}</div>
                        <div className="text-[11px] font-normal text-slate-500">
                          {g.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Category <span className="text-red-600">*</span>
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  {(['Boys', 'Girls'] as Gender[]).map((option) => {
                    const active =
                      (activeEditGroupDef.fixedGender ?? editGender) === option;
                    const disabled = Boolean(
                      activeEditGroupDef.fixedGender &&
                        activeEditGroupDef.fixedGender !== option
                    );
                    return (
                      <button
                        key={option}
                        type="button"
                        disabled={disabled}
                        onClick={() => setEditGender(option)}
                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? option === 'Boys'
                              ? 'bg-sky-600 text-white'
                              : 'bg-rose-600 text-white'
                            : disabled
                            ? 'cursor-not-allowed text-slate-400 opacity-60'
                            : 'text-slate-700 hover:text-slate-900'
                        }`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-700">
                  Events ({activeEditGroupDef.label}){' '}
                  <span className="text-red-600">*</span>
                </span>
                <div className="mt-1.5 space-y-1.5">
                  {editAvailableEvents.map((ev) => {
                    const isSelected = editEvents.includes(ev.id);
                    const isSingleOnly = isSingleOnlyEvent(ev.id);
                    const isDisabled =
                      !isSelected &&
                      (editHasSingleOnlyEvent ||
                        (isSingleOnly && editEvents.length > 0) ||
                        editEvents.length >= MAX_EVENTS_PER_STUDENT);

                    return (
                      <button
                        key={ev.id}
                        type="button"
                        disabled={isDisabled}
                        onClick={() => handleToggleEditEvent(ev.id)}
                        className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          isSelected
                            ? 'border-blue-700 bg-blue-50 text-slate-900 font-medium'
                            : isDisabled
                            ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded border ${
                              isSelected
                                ? 'border-blue-700 bg-blue-700 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isSelected && (
                              <Check className="h-3 w-3" strokeWidth={3} />
                            )}
                          </span>
                          <span>{ev.label}</span>
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {isSingleOnly ? 'Single Event Only' : ev.category}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {editErrors.events && (
                  <p className="mt-1 text-xs text-red-600">
                    {editErrors.events}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={isSavingEdit}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isSavingEdit ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deletingEntry)}
        title="Delete Student Registration?"
        description={
          deletingEntry
            ? `Permanently delete ${deletingEntry.studentName} (${deletingEntry.schoolName} · ${formatGroupLabel(deletingEntry.group)}) from the shared Sports 2026 registry?`
            : ''
        }
        confirmLabel="Delete Entry"
        isBusy={isDeleting}
        onCancel={() => {
          if (!isDeleting) setDeletingEntry(null);
        }}
        onConfirm={handleConfirmDelete}
      />

      {/* Bulk Reset & Edit BIB Numbers Modal */}
      <BibManagerModal
        isOpen={isBibModalOpen}
        registrations={registrations}
        currentNextBibCounter={currentNextBibCounter}
        onClose={() => setIsBibModalOpen(false)}
        onSaveBulkBibs={onBulkUpdateBibs}
        onResetCounterOnly={onResetBibCounter}
      />
    </div>
  );
}
