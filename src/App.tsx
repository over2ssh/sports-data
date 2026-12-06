/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { AdminPortalView } from './components/AdminPortalView';
import { DraftRosterPreview } from './components/DraftRosterPreview';
import { EventSheetsView } from './components/EventSheetsView';
import { PrintableReceipt } from './components/PrintableReceipt';
import {
  AddStudentResult,
  DraftStudentEntry,
  RegistrationForm,
} from './components/RegistrationForm';
import { ResultEntryView } from './components/ResultEntryView';
import { ResultsListView } from './components/ResultsListView';
import { SchoolSummaryView } from './components/SchoolSummaryView';
import { TopBar } from './components/TopBar';
import { WinnerDetailsView } from './components/WinnerDetailsView';
import {
  ADMIN_EMAIL,
  isAuthorizedAdmin,
  signInAsAdmin,
  signOutAdmin,
  subscribeToAuthState,
} from './services/firebase';
import {
  RegistrationPayloadInput,
  SaveEventResultInput,
  SaveWinnerDetailInput,
  UpdateWinnerStudentInfoInput,
  bulkUpdateBibNumbersInDb,
  deleteEventResultInDb,
  deleteRegistrationInDb,
  deleteWinnerDetailInDb,
  lookupSchoolEventSlots,
  lookupStudentMergeRecord,
  saveEventResultInDb,
  saveWinnerDetailInDb,
  setBibCounterInDb,
  submitBatchRegistrations,
  subscribeToAllRegistrations,
  subscribeToBibCounter,
  subscribeToEventResults,
  subscribeToSchoolSummaries,
  subscribeToWinnerDetails,
  syncEventResultsClassFromRegistrations,
  syncSchoolSummariesFromRegistrations,
  updateRegistrationInDb,
  updateSingleBibNumberInDb,
  updateWinnerStudentInfoInDb,
} from './services/registrationsDb';
import {
  ActiveView,
  DEFAULT_SCHOOLS,
  EventResultRecord,
  SchoolSummaryRow,
  SportsEventId,
  StudentRegistration,
  WinnerDetailRecord,
  formatGroupLabel,
  validateDateOfBirthForGroup,
} from './types/sports';
import { generateBatchStudentsPdf } from './utils/pdfReceipt';
import { exportRegistrationsToCsv, getEventLabel } from './utils/storage';
import {
  computeStudentMergeKey,
  evaluateEventMerge,
  isSameStudentIdentity,
  normalizeSchoolValue,
} from './utils/studentIdentity';

const DRAFT_QUEUE_KEY = 'trackmeet_draft_queue_v2';

interface NoticeState {
  type: 'success' | 'error';
  message: string;
}

function loadDraftQueue(): DraftStudentEntry[] {
  try {
    const raw = localStorage.getItem(DRAFT_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((entry: DraftStudentEntry) => ({
      ...entry,
      schoolName: String(entry.schoolName ?? '').trim().toUpperCase(),
      studentName: String(entry.studentName ?? '').trim().toUpperCase(),
    }));
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('winner_details');
  const schools = DEFAULT_SCHOOLS;
  const [registrations, setRegistrations] = useState<StudentRegistration[]>([]);
  const [draftStudents, setDraftStudents] = useState<DraftStudentEntry[]>(() =>
    loadDraftQueue()
  );
  const [editingDraft, setEditingDraft] = useState<DraftStudentEntry | null>(
    null
  );
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [submittedReceipt, setSubmittedReceipt] = useState<
    StudentRegistration[] | null
  >(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Public winner results & additional details listeners
  const [eventResults, setEventResults] = useState<EventResultRecord[]>([]);
  const [isLoadingResults, setIsLoadingResults] = useState<boolean>(true);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [winnerDetails, setWinnerDetails] = useState<WinnerDetailRecord[]>([]);
  const [isLoadingWinnerDetails, setIsLoadingWinnerDetails] =
    useState<boolean>(true);
  const [winnerDetailsError, setWinnerDetailsError] = useState<string | null>(
    null
  );

  // Admin-only school participation summary listener
  const [schoolSummaries, setSchoolSummaries] = useState<SchoolSummaryRow[]>(
    []
  );
  const [isLoadingSummaries, setIsLoadingSummaries] = useState<boolean>(false);
  const [summariesError, setSummariesError] = useState<string | null>(null);

  // Admin Firebase Auth & Firestore listener state
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isLoadingRegistrations, setIsLoadingRegistrations] =
    useState<boolean>(false);
  const [registrationsError, setRegistrationsError] = useState<string | null>(
    null
  );
  const [nextBibCounter, setNextBibCounter] = useState<number>(101);
  const isSyncingResultClassesRef = useRef<boolean>(false);

  const isAdminUser = isAuthorizedAdmin(user);

  useEffect(() => {
    setIsLoadingResults(true);
    setIsLoadingWinnerDetails(true);

    const unsubEventResults = subscribeToEventResults(
      (items) => {
        setEventResults(items);
        setIsLoadingResults(false);
        setResultsError(null);
      },
      (errMessage) => {
        setIsLoadingResults(false);
        setResultsError(errMessage);
      }
    );

    const unsubWinnerDetails = subscribeToWinnerDetails(
      (items) => {
        setWinnerDetails(items);
        setIsLoadingWinnerDetails(false);
        setWinnerDetailsError(null);
      },
      (errMessage) => {
        setIsLoadingWinnerDetails(false);
        setWinnerDetailsError(errMessage);
      }
    );

    return () => {
      unsubEventResults();
      unsubWinnerDetails();
    };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      if (!isAuthorizedAdmin(nextUser)) {
        setActiveView('winner_details');
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !isAdminUser) {
      setRegistrations([]);
      setIsLoadingRegistrations(false);
      setRegistrationsError(null);
      setSchoolSummaries([]);
      setIsLoadingSummaries(false);
      setSummariesError(null);
      return;
    }

    setIsLoadingRegistrations(true);
    setRegistrationsError(null);
    setIsLoadingSummaries(true);
    setSummariesError(null);

    const unsubRegistrations = subscribeToAllRegistrations(
      (items) => {
        setRegistrations(items);
        setIsLoadingRegistrations(false);
        setRegistrationsError(null);
        // Reconcile/backfill non-PII school summaries when Admin loads registrations
        void syncSchoolSummariesFromRegistrations(items).catch(() => {
          // Non-fatal background sync
        });
      },
      (errMessage) => {
        setIsLoadingRegistrations(false);
        setRegistrationsError(errMessage);
      }
    );

    const unsubBibCounter = subscribeToBibCounter(
      (val) => setNextBibCounter(val),
      () => {
        // Keep current fallback if counter read fails
      }
    );

    const unsubSummaries = subscribeToSchoolSummaries(
      (items) => {
        setSchoolSummaries(items);
        setIsLoadingSummaries(false);
        setSummariesError(null);
      },
      (errMessage) => {
        setIsLoadingSummaries(false);
        setSummariesError(errMessage);
      }
    );

    return () => {
      unsubRegistrations();
      unsubBibCounter();
      unsubSummaries();
    };
  }, [authReady, isAdminUser]);

  useEffect(() => {
    if (
      !authReady ||
      !isAdminUser ||
      registrations.length === 0 ||
      eventResults.length === 0 ||
      isSyncingResultClassesRef.current
    ) {
      return;
    }

    const hasMissingClass = eventResults.some(
      (res) => !res.studentClass || !res.studentClass.trim()
    );
    if (!hasMissingClass) return;

    isSyncingResultClassesRef.current = true;
    void syncEventResultsClassFromRegistrations(registrations, eventResults)
      .catch(() => {
        // Non-fatal background class backfill
      })
      .finally(() => {
        isSyncingResultClassesRef.current = false;
      });
  }, [authReady, isAdminUser, registrations, eventResults]);

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_QUEUE_KEY, JSON.stringify(draftStudents));
    } catch {
      // Ignore storage quota errors
    }
  }, [draftStudents]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const handleAdminSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const signedInUser = await signInAsAdmin();
      if (isAuthorizedAdmin(signedInUser)) {
        setNotice({
          type: 'success',
          message: `Signed in as Admin (${signedInUser.email}). Shared submissions loaded.`,
        });
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Google Sign-In failed.';
      setAuthError(message);
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleAdminSignOut = async () => {
    await signOutAdmin();
    setAuthError(null);
    setActiveView('winner_details');
    setNotice({
      type: 'success',
      message: 'Signed out of Admin session.',
    });
  };

  const findDraftEventSlotConflict = (
    data: Omit<DraftStudentEntry, 'id'>,
    eventsToCheck: SportsEventId[],
    editingId?: string
  ): { eventId: SportsEventId; studentName: string } | null => {
    const targetSchool = normalizeSchoolValue(data.schoolName);
    for (const item of draftStudents) {
      if (item.id === editingId) continue;
      if (isSameStudentIdentity(item, data)) continue;
      if (normalizeSchoolValue(item.schoolName) !== targetSchool) continue;
      if (item.group !== data.group || item.gender !== data.gender) continue;
      for (const ev of eventsToCheck) {
        if (item.events.includes(ev)) {
          return { eventId: ev, studentName: item.studentName };
        }
      }
    }
    return null;
  };

  const handleAddStudentToRoster = async (
    data: Omit<DraftStudentEntry, 'id'>,
    editingId?: string
  ): Promise<AddStudentResult> => {
    if (!isAdminUser) {
      const errMsg = 'Only Admin can add new students.';
      setNotice({ type: 'error', message: errMsg });
      return { ok: false, error: errMsg };
    }

    const matchedDraft = draftStudents.find(
      (item) => item.id !== editingId && isSameStudentIdentity(item, data)
    );

    if (matchedDraft) {
      const mergeEval = evaluateEventMerge(matchedDraft, data);
      if (!mergeEval.canMerge) {
        const errMsg = `Duplicate entry for ${data.studentName} (${data.studentClass}, ${data.dateOfBirth}). ${mergeEval.reason} Please contact Syed Sajjad.`;
        setNotice({ type: 'error', message: errMsg });
        return { ok: false, error: errMsg };
      }

      const draftSlotConflict = findDraftEventSlotConflict(
        data,
        mergeEval.addedEvents,
        editingId
      );
      if (draftSlotConflict) {
        const errMsg = `Maximum 1 student per school is allowed for ${getEventLabel(
          draftSlotConflict.eventId
        )} (${data.gender} · ${formatGroupLabel(data.group)}). ${
          draftSlotConflict.studentName
        } is already added in the preview list for this event.`;
        setNotice({ type: 'error', message: errMsg });
        return { ok: false, error: errMsg };
      }

      try {
        const occupiedSlots = await lookupSchoolEventSlots(
          data.schoolName,
          data.group,
          data.gender,
          mergeEval.addedEvents
        );
        const conflictSlot = occupiedSlots.find(
          (slot) => slot.registrationId !== matchedDraft.mergeTargetId
        );
        if (conflictSlot) {
          const errMsg = `Maximum 1 student per school is allowed for ${getEventLabel(
            conflictSlot.eventId
          )} (${data.gender} · ${formatGroupLabel(data.group)}). Another student from ${
            data.schoolName
          } is already registered for this event (BIB #${
            conflictSlot.bibNumber
          }). Please contact Syed Sajjad.`;
          setNotice({ type: 'error', message: errMsg });
          return { ok: false, error: errMsg };
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to verify existing event entries. Please try again.';
        setNotice({ type: 'error', message: msg });
        return { ok: false, error: msg };
      }

      setDraftStudents((prev) =>
        prev
          .filter((item) => item.id !== editingId)
          .map((item) =>
            item.id === matchedDraft.id
              ? { ...item, events: mergeEval.mergedEvents }
              : item
          )
      );
      if (editingId) {
        setEditingDraft(null);
      }
      setNotice({
        type: 'success',
        message: `Duplicate student ${data.studentName} (${data.studentClass}, ${data.dateOfBirth}) merged with previous entry. Events: ${mergeEval.mergedEvents
          .map(getEventLabel)
          .join(', ')}.`,
      });
      return { ok: true };
    }

    const draftSlotConflict = findDraftEventSlotConflict(
      data,
      data.events,
      editingId
    );
    if (draftSlotConflict) {
      const errMsg = `Maximum 1 student per school is allowed for ${getEventLabel(
        draftSlotConflict.eventId
      )} (${data.gender} · ${formatGroupLabel(data.group)}). ${
        draftSlotConflict.studentName
      } is already added in the preview list for this event.`;
      setNotice({ type: 'error', message: errMsg });
      return { ok: false, error: errMsg };
    }

    let existingSubmitted = null;
    try {
      existingSubmitted = await lookupStudentMergeRecord(
        data.schoolName,
        data.studentName,
        data.studentClass,
        data.dateOfBirth
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to verify existing entries. Please try again.';
      setNotice({ type: 'error', message: msg });
      return { ok: false, error: msg };
    }

    if (existingSubmitted) {
      const mergeEval = evaluateEventMerge(existingSubmitted, data);
      if (!mergeEval.canMerge) {
        const errMsg = `Duplicate entry! ${data.studentName} (${data.studentClass}, ${data.dateOfBirth}) is already registered (BIB #${existingSubmitted.bibNumber}). ${mergeEval.reason} Please contact Syed Sajjad.`;
        setNotice({ type: 'error', message: errMsg });
        return { ok: false, error: errMsg };
      }

      try {
        const occupiedSlots = await lookupSchoolEventSlots(
          data.schoolName,
          data.group,
          data.gender,
          mergeEval.addedEvents
        );
        const conflictSlot = occupiedSlots.find(
          (slot) => slot.registrationId !== existingSubmitted.registrationId
        );
        if (conflictSlot) {
          const errMsg = `Maximum 1 student per school is allowed for ${getEventLabel(
            conflictSlot.eventId
          )} (${data.gender} · ${formatGroupLabel(data.group)}). Another student from ${
            data.schoolName
          } is already registered for this event (BIB #${
            conflictSlot.bibNumber
          }). Please contact Syed Sajjad.`;
          setNotice({ type: 'error', message: errMsg });
          return { ok: false, error: errMsg };
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to verify existing event entries. Please try again.';
        setNotice({ type: 'error', message: msg });
        return { ok: false, error: msg };
      }

      const mergedDraftFields = {
        ...data,
        events: mergeEval.mergedEvents,
        bibNumber: existingSubmitted.bibNumber,
        mergeTargetId: existingSubmitted.registrationId,
        mergeStudentKey: existingSubmitted.studentKey,
        previousEvents: existingSubmitted.events,
      };

      if (editingId) {
        setDraftStudents((prev) =>
          prev.map((item) =>
            item.id === editingId ? { ...item, ...mergedDraftFields } : item
          )
        );
        setEditingDraft(null);
      } else {
        setDraftStudents((prev) => [
          ...prev,
          {
            id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            ...mergedDraftFields,
          },
        ]);
      }

      setNotice({
        type: 'success',
        message: `Duplicate student ${data.studentName} matched previous submission (BIB #${existingSubmitted.bibNumber}) and merged events: ${mergeEval.mergedEvents
          .map(getEventLabel)
          .join(', ')}.`,
      });
      return { ok: true };
    }

    try {
      const occupiedSlots = await lookupSchoolEventSlots(
        data.schoolName,
        data.group,
        data.gender,
        data.events
      );
      if (occupiedSlots.length > 0) {
        const firstConflict = occupiedSlots[0];
        const errMsg = `Maximum 1 student per school is allowed for ${getEventLabel(
          firstConflict.eventId
        )} (${data.gender} · ${formatGroupLabel(data.group)}). Another student from ${
          data.schoolName
        } is already registered for this event (BIB #${
          firstConflict.bibNumber
        }). Please contact Syed Sajjad.`;
        setNotice({ type: 'error', message: errMsg });
        return { ok: false, error: errMsg };
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to verify existing event entries. Please try again.';
      setNotice({ type: 'error', message: msg });
      return { ok: false, error: msg };
    }

    if (editingId) {
      setDraftStudents((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                id: item.id,
                ...data,
              }
            : item
        )
      );
      setEditingDraft(null);
      setNotice({
        type: 'success',
        message: `Updated ${data.studentName} in the Registered Students Roster preview.`,
      });
      return { ok: true };
    }

    const newDraft: DraftStudentEntry = {
      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...data,
    };

    setDraftStudents((prev) => [...prev, newDraft]);
    setNotice({
      type: 'success',
      message: `Added ${data.studentName} (${data.gender} · ${formatGroupLabel(data.group)}) to the roster preview.`,
    });
    return { ok: true };
  };

  const handleEditDraft = (student: DraftStudentEntry) => {
    setEditingDraft(student);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRemoveDraft = (id: string) => {
    const target = draftStudents.find((s) => s.id === id);
    setDraftStudents((prev) => prev.filter((s) => s.id !== id));
    if (editingDraft?.id === id) {
      setEditingDraft(null);
    }
    if (target) {
      setNotice({
        type: 'success',
        message: `Removed ${target.studentName} from preview.`,
      });
    }
  };

  const handleClearDrafts = () => {
    setDraftStudents([]);
    setEditingDraft(null);
    setNotice({
      type: 'success',
      message: 'Cleared preview list.',
    });
  };

  const handleFinalSubmit = async () => {
    if (!isAdminUser) {
      setNotice({
        type: 'error',
        message: 'Only Admin can add or submit new students.',
      });
      return;
    }
    if (draftStudents.length === 0 || isSubmitting) return;

    const seenSlots = new Map<
      string,
      { studentKey: string; studentName: string }
    >();
    for (const draft of draftStudents) {
      const dobError = validateDateOfBirthForGroup(
        draft.dateOfBirth,
        draft.group
      );
      if (dobError) {
        setNotice({
          type: 'error',
          message: `${draft.studentName}: ${dobError} Please edit this entry before Final Submit.`,
        });
        return;
      }

      const studentKey = computeStudentMergeKey(
        draft.schoolName,
        draft.studentName,
        draft.studentClass,
        draft.dateOfBirth
      );
      for (const ev of draft.events) {
        const key = `${normalizeSchoolValue(draft.schoolName)}|${draft.group}|${draft.gender}|${ev}`;
        const existingOwner = seenSlots.get(key);
        if (existingOwner && existingOwner.studentKey !== studentKey) {
          setNotice({
            type: 'error',
            message: `Maximum 1 student per school is allowed for ${getEventLabel(
              ev
            )} (${draft.gender} · ${formatGroupLabel(draft.group)}). Remove or edit duplicate preview entry (${existingOwner.studentName} / ${draft.studentName}).`,
          });
          return;
        }
        seenSlots.set(key, { studentKey, studentName: draft.studentName });
      }
    }

    setIsSubmitting(true);
    try {
      const committedEntries = await submitBatchRegistrations(
        draftStudents.map((d) => ({
          schoolName: d.schoolName,
          studentName: d.studentName,
          studentClass: d.studentClass,
          dateOfBirth: d.dateOfBirth,
          gender: d.gender,
          group: d.group,
          events: d.events,
          mergeTargetId: d.mergeTargetId,
          mergeStudentKey: d.mergeStudentKey,
        }))
      );

      // Generate & download printable PDF receipt for all entered students
      generateBatchStudentsPdf(committedEntries);

      setDraftStudents([]);
      setEditingDraft(null);
      setSubmittedReceipt(committedEntries);

      const bibNums = committedEntries
        .map((e) => e.bibNumber)
        .filter((n): n is number => typeof n === 'number');
      const bibSummary =
        bibNums.length > 0
          ? bibNums.length === 1
            ? ` (BIB #${bibNums[0]})`
            : ` (BIB #${Math.min(...bibNums)}–#${Math.max(...bibNums)})`
          : '';

      const countLabel = `${committedEntries.length} ${
        committedEntries.length === 1 ? 'student' : 'students'
      }`;
      setNotice({
        type: 'success',
        message: `Submitted ${countLabel}${bibSummary} to the Sports 2026 central registry and generated printable PDF.`,
      });

      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: unknown) {
      let message =
        err instanceof Error
          ? err.message
          : 'Failed to submit entries. Please check your internet connection and try again.';
      if (message.startsWith('{')) {
        try {
          const parsed = JSON.parse(message) as { error?: string };
          if (typeof parsed.error === 'string' && parsed.error.trim()) {
            message = parsed.error;
          }
        } catch {
          // Keep original message
        }
      }
      setNotice({
        type: 'error',
        message: `Submission failed: ${message}`,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateRegistration = async (
    id: string,
    data: RegistrationPayloadInput
  ) => {
    await updateRegistrationInDb(id, data);
    setNotice({
      type: 'success',
      message: `Updated ${data.studentName} in the shared registry.`,
    });
  };

  const handleUpdateSingleBib = async (id: string, bibNumber: number) => {
    const target = registrations.find((r) => r.id === id);
    await updateSingleBibNumberInDb(id, bibNumber);
    setNotice({
      type: 'success',
      message: target
        ? `Updated ${target.studentName}'s BIB number to #${bibNumber}.`
        : `Updated BIB number to #${bibNumber}.`,
    });
  };

  const handleBulkUpdateBibs = async (
    updates: Array<{ id: string; bibNumber: number }>,
    nextCounterBib?: number
  ) => {
    await bulkUpdateBibNumbersInDb(updates, nextCounterBib);
    const parts: string[] = [];
    if (updates.length > 0) {
      parts.push(
        `updated BIB numbers for ${updates.length} ${
          updates.length === 1 ? 'candidate' : 'candidates'
        }`
      );
    }
    if (nextCounterBib !== undefined) {
      parts.push(`set Next Auto BIB counter to #${nextCounterBib}`);
    }
    setNotice({
      type: 'success',
      message:
        parts.length > 0
          ? `Successfully ${parts.join(' and ')}.`
          : 'BIB numbers are up to date.',
    });
  };

  const handleResetBibCounter = async (nextCounterBib: number) => {
    await setBibCounterInDb(nextCounterBib);
    setNotice({
      type: 'success',
      message: `Next auto-allotted BIB counter set to #${nextCounterBib}.`,
    });
  };

  const handleDeleteRegistration = async (id: string) => {
    const target = registrations.find((r) => r.id === id);
    await deleteRegistrationInDb(id);
    setNotice({
      type: 'success',
      message: target
        ? `Deleted ${target.studentName} from the shared registry.`
        : 'Deleted registration entry.',
    });
  };

  const handleSaveEventResult = async (input: SaveEventResultInput) => {
    await saveEventResultInDb(input);
    setNotice({
      type: 'success',
      message: `Saved ${input.position} place for ${getEventLabel(
        input.eventId
      )} — BIB #${input.bibNumber} (${input.studentName}).`,
    });
  };

  const handleDeleteEventResult = async (id: string) => {
    const target = eventResults.find((r) => r.id === id);
    await deleteEventResultInDb(id);
    setNotice({
      type: 'success',
      message: target
        ? `Deleted ${target.position} place result for ${getEventLabel(
            target.eventId
          )} (BIB #${target.bibNumber}).`
        : 'Deleted event result.',
    });
  };

  const handleSaveWinnerDetail = async (input: SaveWinnerDetailInput) => {
    await saveWinnerDetailInDb({
      ...input,
      isAdmin: isAdminUser,
    });
    setNotice({
      type: 'success',
      message: `Saved Father's Name and PEN (UDISE+) for ${input.studentName.trim().toUpperCase()}.`,
    });
  };

  const handleDeleteWinnerDetail = async (registrationId: string) => {
    if (!isAdminUser) {
      throw new Error('Only Admin can delete submitted winner details.');
    }
    const target = winnerDetails.find(
      (item) => item.registrationId === registrationId
    );
    await deleteWinnerDetailInDb(registrationId);
    setNotice({
      type: 'success',
      message: target
        ? `Deleted submitted winner details for ${target.studentName}.`
        : 'Deleted submitted winner details.',
    });
  };

  const handleUpdateWinnerStudentInfo = async (
    input: UpdateWinnerStudentInfoInput
  ) => {
    if (!isAdminUser) {
      throw new Error('Only Admin can edit student Class or Date of Birth.');
    }
    await updateWinnerStudentInfoInDb(input);
    setNotice({
      type: 'success',
      message: 'Updated winner student Class and Date of Birth.',
    });
  };

  const handleExportCsv = () => {
    if (!isAdminUser || registrations.length === 0) return;
    exportRegistrationsToCsv(registrations);
    setNotice({
      type: 'success',
      message: `Exported ${registrations.length} student ${
        registrations.length === 1 ? 'entry' : 'entries'
      } to CSV.`,
    });
  };

  const lockedSchoolName =
    draftStudents.length > 0 ? draftStudents[0].schoolName : null;

  const currentView: ActiveView = isAdminUser ? activeView : 'winner_details';
  const wrongAccountSignedIn = Boolean(user && !isAdminUser);

  return (
    <div className="flex min-h-screen flex-col bg-slate-100/80 text-slate-900">
      <TopBar
        activeView={currentView}
        onChangeView={(nextView) => {
          if (isAdminUser || nextView === 'winner_details') {
            setActiveView(nextView);
          }
        }}
        onExportCsv={handleExportCsv}
        totalRegistrations={isAdminUser ? registrations.length : 0}
        isAdmin={isAdminUser}
        isSigningIn={isSigningIn}
        onAdminSignIn={handleAdminSignIn}
        onAdminSignOut={handleAdminSignOut}
      />

      <main className="mx-auto w-full max-w-[1360px] flex-1 px-6 py-8 print:px-0 print:py-0">
        {(authError || wrongAccountSignedIn) && (
          <div
            role="alert"
            className="no-print mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950"
          >
            <div className="flex items-center gap-2">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <span>
                {authError
                  ? authError
                  : `Signed in as ${user?.email ?? 'non-admin account'}. Admin access requires ${ADMIN_EMAIL}.`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {wrongAccountSignedIn && (
                <button
                  type="button"
                  onClick={handleAdminSignOut}
                  className="rounded-md border border-amber-400 bg-white px-2.5 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                >
                  Sign Out
                </button>
              )}
              {authError && (
                <button
                  type="button"
                  onClick={() => setAuthError(null)}
                  aria-label="Dismiss auth error"
                  className="rounded p-0.5 text-amber-800 hover:bg-amber-100"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
        {notice && (
          <div
            role="status"
            aria-live="polite"
            className={`no-print mb-6 flex items-center justify-between gap-4 rounded-lg border px-4 py-2.5 text-xs font-medium ${
              notice.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-900'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.type === 'error' ? (
                <AlertCircle
                  className="h-4 w-4 shrink-0 text-red-700"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
              )}
              <span>{notice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              className={`rounded p-0.5 ${
                notice.type === 'error'
                  ? 'text-red-700 hover:bg-red-100'
                  : 'text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {currentView === 'winner_details' && (
          <WinnerDetailsView
            eventResults={eventResults}
            winnerDetails={winnerDetails}
            registrations={isAdminUser ? registrations : []}
            isLoading={isLoadingResults || isLoadingWinnerDetails}
            loadError={resultsError ?? winnerDetailsError}
            isAdmin={isAdminUser}
            onSaveWinnerDetail={handleSaveWinnerDetail}
            onDeleteWinnerDetail={handleDeleteWinnerDetail}
            onUpdateWinnerStudentInfo={handleUpdateWinnerStudentInfo}
          />
        )}

        {isAdminUser && currentView === 'registration' && (
          <div className="space-y-6">
            <div className="no-print rounded-xl border border-blue-300 bg-gradient-to-r from-blue-100 via-sky-100 to-indigo-100 px-6 py-5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
                Panchayet Level Sports 2026
              </h1>
              <p className="mt-1 font-display text-base font-semibold text-blue-900">
                Kumursha Anchal Level Sports
              </p>
              <p className="mt-1 text-sm text-slate-700">
                Enter each student&apos;s details and click Add Student to build your Registered Students Roster preview, then click Final Submit when done.
              </p>
            </div>

            {submittedReceipt ? (
              <PrintableReceipt
                students={submittedReceipt}
                onDownloadPdf={() =>
                  generateBatchStudentsPdf(submittedReceipt)
                }
                onPrintPdf={() => window.print()}
                onRegisterAnother={() => setSubmittedReceipt(null)}
              />
            ) : (
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <RegistrationForm
                    schools={schools}
                    onAddStudentToRoster={handleAddStudentToRoster}
                    editingStudent={editingDraft}
                    onCancelEdit={() => setEditingDraft(null)}
                    lockedSchoolName={lockedSchoolName}
                  />
                </div>

                <div className="lg:col-span-7">
                  <DraftRosterPreview
                    draftStudents={draftStudents}
                    onEditDraft={handleEditDraft}
                    onRemoveDraft={handleRemoveDraft}
                    onClearDrafts={handleClearDrafts}
                    onFinalSubmit={handleFinalSubmit}
                    isSubmitting={isSubmitting}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {isAdminUser && currentView === 'admin' && (
          <AdminPortalView
            adminEmail={user?.email ?? ''}
            registrations={registrations}
            schools={schools}
            currentNextBibCounter={nextBibCounter}
            isLoading={isLoadingRegistrations}
            loadError={registrationsError}
            onUpdateRegistration={handleUpdateRegistration}
            onUpdateSingleBib={handleUpdateSingleBib}
            onBulkUpdateBibs={handleBulkUpdateBibs}
            onResetBibCounter={handleResetBibCounter}
            onDeleteRegistration={handleDeleteRegistration}
            onSignOut={handleAdminSignOut}
          />
        )}

        {isAdminUser && currentView === 'events' && (
          <EventSheetsView
            registrations={registrations}
            schools={schools}
          />
        )}

        {isAdminUser && currentView === 'result_entry' && (
          <ResultEntryView
            registrations={registrations}
            existingResults={eventResults}
            isLoading={isLoadingRegistrations}
            loadError={registrationsError}
            onSaveResult={handleSaveEventResult}
            onOpenResultsPage={() => setActiveView('results')}
          />
        )}

        {isAdminUser && currentView === 'results' && (
          <ResultsListView
            results={eventResults}
            registrations={registrations}
            schools={schools}
            isLoading={isLoadingResults || isLoadingRegistrations}
            loadError={resultsError ?? registrationsError}
            onDeleteResult={handleDeleteEventResult}
            onOpenResultEntry={() => setActiveView('result_entry')}
          />
        )}

        {isAdminUser && currentView === 'schools' && (
          <SchoolSummaryView
            summaries={schoolSummaries}
            schools={schools}
            isLoading={isLoadingSummaries}
            loadError={summariesError}
          />
        )}
      </main>

      <footer
        className={`${
          currentView === 'events' ||
          currentView === 'admin' ||
          currentView === 'results' ||
          currentView === 'result_entry'
            ? 'no-print '
            : ''
        }border-t border-slate-300 bg-slate-200/75 px-6 py-4 text-center text-xs font-bold text-slate-800`}
      >
        Developed by - Syed Sajjad Hossen.
      </footer>
    </div>
  );
}
