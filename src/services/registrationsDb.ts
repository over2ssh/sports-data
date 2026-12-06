import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  EventResultRecord,
  GROUP_EVENTS,
  Gender,
  GroupDivision,
  MAX_EVENTS_PER_STUDENT,
  ResultPosition,
  STUDENT_CLASSES,
  SchoolSummaryRow,
  SportsEventId,
  StudentRegistration,
  WinnerDetailRecord,
  formatGroupLabel,
  isSingleOnlyEvent,
  validateDateOfBirthForGroup,
} from '../types/sports';
import {
  computeSchoolEventSlotKey,
  computeStudentMergeKey,
  evaluateEventMerge,
} from '../utils/studentIdentity';
import { getEventLabel } from '../utils/storage';
import { OperationType, db, handleFirestoreError } from './firebase';

const REGISTRATIONS_COLLECTION = 'registrations';
const SCHOOL_SUMMARIES_COLLECTION = 'schoolSummaries';
const STUDENT_MERGE_INDEX_COLLECTION = 'studentMergeIndex';
const SCHOOL_EVENT_SLOTS_COLLECTION = 'schoolEventSlots';
const EVENT_RESULTS_COLLECTION = 'eventResults';
const WINNER_DETAILS_COLLECTION = 'winnerDetails';
const COUNTERS_COLLECTION = 'counters';
const BIB_COUNTER_DOC_ID = 'bib';
const STARTING_BIB_NUMBER = 101;
const MAX_BIB_NUMBER = 999999;
const MAX_BATCH_ENTRIES = 100;

export interface RegistrationPayloadInput {
  bibNumber?: number;
  schoolName: string;
  studentName: string;
  studentClass: string;
  dateOfBirth: string;
  gender: Gender;
  group: GroupDivision;
  events: SportsEventId[];
  mergeTargetId?: string;
  mergeStudentKey?: string;
}

export interface StudentMergeRecord {
  studentKey: string;
  registrationId: string;
  schoolSummaryId: string;
  group: GroupDivision;
  gender: Gender;
  events: SportsEventId[];
  bibNumber: number;
}

export interface SchoolEventSlotRecord {
  slotKey: string;
  registrationId: string;
  schoolSummaryId: string;
  group: GroupDivision;
  gender: Gender;
  eventId: SportsEventId;
  bibNumber: number;
}

export function getSchoolSummaryDocId(schoolName: string): string {
  const normalized = schoolName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return normalized || 'school_unknown';
}

function createEmptySummary(schoolName: string): SchoolSummaryRow {
  return {
    schoolName,
    totalStudents: 0,
    boys: 0,
    girls: 0,
    groupA: 0,
    groupB: 0,
    groupC: 0,
    groupD: 0,
    groupE: 0,
    totalEventEntries: 0,
  };
}

function addEntryToSummary(
  row: SchoolSummaryRow,
  entry: { gender: Gender; group: GroupDivision; eventsCount: number },
  multiplier: 1 | -1
): SchoolSummaryRow {
  const nextTotal = Math.max(0, row.totalStudents + multiplier);
  const nextBoys = Math.max(
    0,
    row.boys + (entry.gender === 'Boys' ? multiplier : 0)
  );
  const nextGirls = Math.max(
    0,
    row.girls + (entry.gender === 'Girls' ? multiplier : 0)
  );
  const nextGroupA = Math.max(
    0,
    row.groupA + (entry.group === 'A' ? multiplier : 0)
  );
  const nextGroupB = Math.max(
    0,
    row.groupB + (entry.group === 'B' ? multiplier : 0)
  );
  const nextGroupC = Math.max(
    0,
    row.groupC + (entry.group === 'C' ? multiplier : 0)
  );
  const nextGroupD = Math.max(
    0,
    row.groupD + (entry.group === 'D' ? multiplier : 0)
  );
  const nextGroupE = Math.max(
    0,
    row.groupE + (entry.group === 'E' ? multiplier : 0)
  );
  const nextEventEntries = Math.max(
    nextTotal,
    Math.min(nextTotal * 2, row.totalEventEntries + multiplier * entry.eventsCount)
  );

  return {
    schoolName: row.schoolName,
    totalStudents: nextTotal,
    boys: nextBoys,
    girls: nextGirls,
    groupA: nextGroupA,
    groupB: nextGroupB,
    groupC: nextGroupC,
    groupD: nextGroupD,
    groupE: nextGroupE,
    totalEventEntries: nextEventEntries,
  };
}

function readSummaryFromDocData(
  fallbackSchoolName: string,
  data: Record<string, unknown> | undefined
): SchoolSummaryRow {
  if (!data) return createEmptySummary(fallbackSchoolName);
  const toCount = (val: unknown) =>
    typeof val === 'number' && Number.isInteger(val) && val >= 0 ? val : 0;

  return {
    schoolName: (
      typeof data.schoolName === 'string' && data.schoolName.trim().length >= 2
        ? data.schoolName
        : fallbackSchoolName
    )
      .trim()
      .toUpperCase(),
    totalStudents: toCount(data.totalStudents),
    boys: toCount(data.boys),
    girls: toCount(data.girls),
    groupA: toCount(data.groupA),
    groupB: toCount(data.groupB),
    groupC: toCount(data.groupC),
    groupD: toCount(data.groupD),
    groupE: toCount(data.groupE),
    totalEventEntries: toCount(data.totalEventEntries),
  };
}

function readMergeRecordFromDocData(
  studentKey: string,
  data: Record<string, unknown>
): StudentMergeRecord {
  return {
    studentKey,
    registrationId: String(data.registrationId ?? ''),
    schoolSummaryId: String(data.schoolSummaryId ?? ''),
    group: (data.group ?? 'A') as GroupDivision,
    gender: (data.gender === 'Girls' ? 'Girls' : 'Boys') as Gender,
    events: Array.isArray(data.events) ? (data.events as SportsEventId[]) : [],
    bibNumber:
      typeof data.bibNumber === 'number' && Number.isInteger(data.bibNumber)
        ? data.bibNumber
        : STARTING_BIB_NUMBER,
  };
}

function readSchoolEventSlotFromDocData(
  slotKey: string,
  data: Record<string, unknown>
): SchoolEventSlotRecord {
  return {
    slotKey,
    registrationId: String(data.registrationId ?? ''),
    schoolSummaryId: String(data.schoolSummaryId ?? ''),
    group: (data.group ?? 'A') as GroupDivision,
    gender: (data.gender === 'Girls' ? 'Girls' : 'Boys') as Gender,
    eventId: String(data.eventId ?? '') as SportsEventId,
    bibNumber:
      typeof data.bibNumber === 'number' && Number.isInteger(data.bibNumber)
        ? data.bibNumber
        : STARTING_BIB_NUMBER,
  };
}

function sanitizeRegistrationPayload(input: RegistrationPayloadInput) {
  const schoolName = input.schoolName.trim().toUpperCase().slice(0, 160);
  const studentName = input.studentName.trim().toUpperCase().slice(0, 120);
  const studentClass = input.studentClass.trim();
  const dateOfBirth = input.dateOfBirth.trim();
  const group = input.group;
  const gender: Gender =
    group === 'D' ? 'Boys' : group === 'E' ? 'Girls' : input.gender;

  if (schoolName.length < 2) {
    throw new Error('School name must be at least 2 characters.');
  }
  if (studentName.length < 1) {
    throw new Error('Student name is required.');
  }
  if (!STUDENT_CLASSES.includes(studentClass)) {
    throw new Error('Student class must be between Class PP and Class V.');
  }

  const dobError = validateDateOfBirthForGroup(dateOfBirth, group);
  if (dobError) {
    throw new Error(dobError);
  }

  const allowedForGroup = GROUP_EVENTS[group];
  const uniqueEvents = Array.from(new Set(input.events)).filter((ev) =>
    allowedForGroup.includes(ev)
  );

  if (uniqueEvents.length === 0) {
    throw new Error('At least 1 valid event must be selected.');
  }
  if (
    uniqueEvents.some((id) => isSingleOnlyEvent(id)) &&
    uniqueEvents.length > 1
  ) {
    throw new Error(
      'Yoga or Gymnastics cannot be combined with any other event.'
    );
  }
  if (uniqueEvents.length > MAX_EVENTS_PER_STUDENT) {
    throw new Error(
      `A student can participate in a maximum of ${MAX_EVENTS_PER_STUDENT} events.`
    );
  }

  return {
    schoolName,
    studentName,
    studentClass,
    dateOfBirth,
    gender,
    group,
    events: uniqueEvents,
  };
}

function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

export async function lookupStudentMergeRecord(
  schoolName: string,
  studentName: string,
  studentClass: string,
  dateOfBirth: string
): Promise<StudentMergeRecord | null> {
  const studentKey = computeStudentMergeKey(
    schoolName,
    studentName,
    studentClass,
    dateOfBirth
  );
  const path = `${STUDENT_MERGE_INDEX_COLLECTION}/${studentKey}`;
  try {
    const snap = await getDoc(doc(db, STUDENT_MERGE_INDEX_COLLECTION, studentKey));
    if (!snap.exists()) return null;
    return readMergeRecordFromDocData(studentKey, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupSchoolEventSlots(
  schoolName: string,
  group: GroupDivision,
  gender: Gender,
  events: SportsEventId[]
): Promise<SchoolEventSlotRecord[]> {
  const uniqueEvents = Array.from(new Set(events));
  if (uniqueEvents.length === 0) return [];
  try {
    const results = await Promise.all(
      uniqueEvents.map(async (eventId) => {
        const slotKey = computeSchoolEventSlotKey(
          schoolName,
          group,
          gender,
          eventId
        );
        const snap = await getDoc(
          doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, slotKey)
        );
        if (!snap.exists()) return null;
        return readSchoolEventSlotFromDocData(slotKey, snap.data());
      })
    );
    return results.filter(
      (item): item is SchoolEventSlotRecord => item !== null
    );
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.GET,
      SCHOOL_EVENT_SLOTS_COLLECTION
    );
  }
}

export async function submitBatchRegistrations(
  entries: RegistrationPayloadInput[]
): Promise<StudentRegistration[]> {
  if (entries.length === 0) {
    return [];
  }
  if (entries.length > MAX_BATCH_ENTRIES) {
    throw new Error(
      `A single submission can include at most ${MAX_BATCH_ENTRIES} students. Please submit in smaller batches.`
    );
  }

  const batchTimestamp = Date.now();
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const submissionBatchId = `batch_${batchTimestamp}_${randomSuffix}`;
  const submittedIso = new Date().toISOString();

  const preparedItems = entries.map((entry) => {
    const sanitized = sanitizeRegistrationPayload(entry);
    const studentKey = computeStudentMergeKey(
      sanitized.schoolName,
      sanitized.studentName,
      sanitized.studentClass,
      sanitized.dateOfBirth
    );
    const schoolId = getSchoolSummaryDocId(sanitized.schoolName);
    const eventSlots = sanitized.events.map((eventId) => ({
      eventId,
      slotKey: computeSchoolEventSlotKey(
        sanitized.schoolName,
        sanitized.group,
        sanitized.gender,
        eventId
      ),
    }));
    return {
      sanitized,
      studentKey,
      schoolId,
      eventSlots,
      mergeTargetId: entry.mergeTargetId,
    };
  });

  const uniqueSchoolIds = Array.from(
    new Set(preparedItems.map((i) => i.schoolId))
  );
  const uniqueStudentKeys = Array.from(
    new Set(preparedItems.map((i) => i.studentKey))
  );
  const uniqueSlotKeys = Array.from(
    new Set(preparedItems.flatMap((i) => i.eventSlots.map((s) => s.slotKey)))
  );

  // Max possible writes: 1 counter + registrations + merge index + event slots (<=2/student) + school summaries
  if (
    preparedItems.length * 4 + uniqueSchoolIds.length + 1 >
    495
  ) {
    throw new Error(
      'Batch exceeds transaction write limit. Please submit fewer entries at once (max 100 per batch).'
    );
  }

  try {
    const createdRecords = await runTransaction(db, async (transaction) => {
      const counterRef = doc(db, COUNTERS_COLLECTION, BIB_COUNTER_DOC_ID);
      const summaryRefs = uniqueSchoolIds.map((schoolId) =>
        doc(db, SCHOOL_SUMMARIES_COLLECTION, schoolId)
      );
      const mergeIndexRefs = uniqueStudentKeys.map((studentKey) =>
        doc(db, STUDENT_MERGE_INDEX_COLLECTION, studentKey)
      );
      const slotRefs = uniqueSlotKeys.map((slotKey) =>
        doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, slotKey)
      );

      // All reads MUST execute before any writes in a Firestore transaction
      const [counterSnap, ...otherSnaps] = await Promise.all([
        transaction.get(counterRef),
        ...summaryRefs.map((ref) => transaction.get(ref)),
        ...mergeIndexRefs.map((ref) => transaction.get(ref)),
        ...slotRefs.map((ref) => transaction.get(ref)),
      ]);

      const summarySnaps = otherSnaps.slice(0, summaryRefs.length);
      const mergeIndexSnaps = otherSnaps.slice(
        summaryRefs.length,
        summaryRefs.length + mergeIndexRefs.length
      );
      const slotSnaps = otherSnaps.slice(
        summaryRefs.length + mergeIndexRefs.length
      );

      const liveMergeByKey = new Map<string, StudentMergeRecord>();
      uniqueStudentKeys.forEach((key, idx) => {
        const snap = mergeIndexSnaps[idx];
        if (snap.exists()) {
          liveMergeByKey.set(key, readMergeRecordFromDocData(key, snap.data()));
        }
      });

      const liveSlotByKey = new Map<string, SchoolEventSlotRecord>();
      uniqueSlotKeys.forEach((key, idx) => {
        const snap = slotSnaps[idx];
        if (snap.exists()) {
          liveSlotByKey.set(
            key,
            readSchoolEventSlotFromDocData(key, snap.data())
          );
        }
      });

      const liveSummaryBySchoolId = new Map<string, SchoolSummaryRow | null>();
      uniqueSchoolIds.forEach((sid, idx) => {
        const snap = summarySnaps[idx];
        liveSummaryBySchoolId.set(
          sid,
          snap.exists() ? readSummaryFromDocData(sid, snap.data()) : null
        );
      });

      // Classify items against live Firestore state (new vs merge) and enforce max 1 student per (school, group, gender, event)
      const newItemsToCreate: typeof preparedItems = [];
      const mergeUpdates: Array<{
        sanitized: (typeof preparedItems)[number]['sanitized'];
        studentKey: string;
        schoolId: string;
        existingRecord: StudentMergeRecord;
        mergedEvents: SportsEventId[];
        addedEvents: SportsEventId[];
      }> = [];
      const claimedSlotsInBatch = new Map<string, string>();

      for (const item of preparedItems) {
        const liveExisting = liveMergeByKey.get(item.studentKey);
        if (liveExisting) {
          const mergeEval = evaluateEventMerge(liveExisting, item.sanitized);
          if (!mergeEval.canMerge) {
            throw new Error(
              `Duplicate entry for ${item.sanitized.studentName} (${item.sanitized.studentClass}, ${item.sanitized.dateOfBirth}). ${mergeEval.reason} Please contact Syed Sajjad.`
            );
          }

          for (const eventId of mergeEval.addedEvents) {
            const slotKey = computeSchoolEventSlotKey(
              item.sanitized.schoolName,
              item.sanitized.group,
              item.sanitized.gender,
              eventId
            );
            const existingSlot = liveSlotByKey.get(slotKey);
            if (
              existingSlot &&
              existingSlot.registrationId !== liveExisting.registrationId
            ) {
              throw new Error(
                `Maximum 1 student per school is allowed for ${getEventLabel(
                  eventId
                )} (${item.sanitized.gender} · ${formatGroupLabel(
                  item.sanitized.group
                )}). Already registered under BIB #${existingSlot.bibNumber}.`
              );
            }
            const batchOwner = claimedSlotsInBatch.get(slotKey);
            if (batchOwner && batchOwner !== item.studentKey) {
              throw new Error(
                `Maximum 1 student per school is allowed for ${getEventLabel(
                  eventId
                )} (${item.sanitized.gender} · ${formatGroupLabel(
                  item.sanitized.group
                )}).`
              );
            }
            claimedSlotsInBatch.set(slotKey, item.studentKey);
          }

          mergeUpdates.push({
            sanitized: item.sanitized,
            studentKey: item.studentKey,
            schoolId: item.schoolId,
            existingRecord: liveExisting,
            mergedEvents: mergeEval.mergedEvents,
            addedEvents: mergeEval.addedEvents,
          });
        } else {
          for (const { eventId, slotKey } of item.eventSlots) {
            const existingSlot = liveSlotByKey.get(slotKey);
            if (existingSlot) {
              throw new Error(
                `Maximum 1 student per school is allowed for ${getEventLabel(
                  eventId
                )} (${item.sanitized.gender} · ${formatGroupLabel(
                  item.sanitized.group
                )}). Already registered under BIB #${existingSlot.bibNumber}.`
              );
            }
            const batchOwner = claimedSlotsInBatch.get(slotKey);
            if (batchOwner) {
              throw new Error(
                `Maximum 1 student per school is allowed for ${getEventLabel(
                  eventId
                )} (${item.sanitized.gender} · ${formatGroupLabel(
                  item.sanitized.group
                )}).`
              );
            }
            claimedSlotsInBatch.set(slotKey, item.studentKey);
          }
          newItemsToCreate.push(item);
        }
      }

      // Compute School Summary deltas
      const schoolDeltas = new Map<string, SchoolSummaryRow>();
      for (const item of newItemsToCreate) {
        const current =
          schoolDeltas.get(item.schoolId) ??
          createEmptySummary(item.sanitized.schoolName);
        schoolDeltas.set(
          item.schoolId,
          addEntryToSummary(
            current,
            {
              gender: item.sanitized.gender,
              group: item.sanitized.group,
              eventsCount: item.sanitized.events.length,
            },
            1
          )
        );
      }

      for (const m of mergeUpdates) {
        const current =
          schoolDeltas.get(m.schoolId) ??
          createEmptySummary(m.sanitized.schoolName);
        schoolDeltas.set(m.schoolId, {
          ...current,
          totalEventEntries: current.totalEventEntries + m.addedEvents.length,
        });
      }

      // Allocate sequential BIB numbers only for genuinely new students
      let startBib = STARTING_BIB_NUMBER;
      if (newItemsToCreate.length > 0) {
        if (counterSnap.exists()) {
          const counterData = counterSnap.data();
          if (
            typeof counterData?.nextBibNumber === 'number' &&
            Number.isInteger(counterData.nextBibNumber) &&
            counterData.nextBibNumber >= STARTING_BIB_NUMBER
          ) {
            startBib = counterData.nextBibNumber;
          }
        }

        const nextBibAfterBatch = startBib + newItemsToCreate.length;
        if (nextBibAfterBatch > MAX_BIB_NUMBER) {
          throw new Error('BIB number limit reached.');
        }

        if (counterSnap.exists()) {
          transaction.update(counterRef, {
            nextBibNumber: nextBibAfterBatch,
            updatedAt: serverTimestamp(),
          });
        } else {
          transaction.set(counterRef, {
            nextBibNumber: nextBibAfterBatch,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Update School Summaries
      for (const [schoolId, delta] of schoolDeltas.entries()) {
        if (delta.totalStudents === 0 && delta.totalEventEntries === 0) continue;
        const summaryRef = doc(db, SCHOOL_SUMMARIES_COLLECTION, schoolId);
        const existingSummary = liveSummaryBySchoolId.get(schoolId) ?? null;

        if (existingSummary) {
          transaction.update(summaryRef, {
            totalStudents: existingSummary.totalStudents + delta.totalStudents,
            boys: existingSummary.boys + delta.boys,
            girls: existingSummary.girls + delta.girls,
            groupA: existingSummary.groupA + delta.groupA,
            groupB: existingSummary.groupB + delta.groupB,
            groupC: existingSummary.groupC + delta.groupC,
            groupD: existingSummary.groupD + delta.groupD,
            groupE: existingSummary.groupE + delta.groupE,
            totalEventEntries:
              existingSummary.totalEventEntries + delta.totalEventEntries,
            updatedAt: serverTimestamp(),
          });
        } else {
          transaction.set(summaryRef, {
            ...delta,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const batchRecords: StudentRegistration[] = [];

      // Create new registrations, merge index entries, and event slot locks
      newItemsToCreate.forEach((item, index) => {
        const bibNumber = startBib + index;
        const docId = `reg_${batchTimestamp}_${index}_${Math.random()
          .toString(36)
          .slice(2, 7)}`;
        const regRef = doc(db, REGISTRATIONS_COLLECTION, docId);
        const mergeRef = doc(
          db,
          STUDENT_MERGE_INDEX_COLLECTION,
          item.studentKey
        );

        transaction.set(regRef, {
          ...item.sanitized,
          bibNumber,
          submissionBatchId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        transaction.set(mergeRef, {
          registrationId: docId,
          schoolSummaryId: item.schoolId,
          group: item.sanitized.group,
          gender: item.sanitized.gender,
          events: item.sanitized.events,
          bibNumber,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const { eventId, slotKey } of item.eventSlots) {
          transaction.set(doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, slotKey), {
            registrationId: docId,
            schoolSummaryId: item.schoolId,
            group: item.sanitized.group,
            gender: item.sanitized.gender,
            eventId,
            bibNumber,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        batchRecords.push({
          id: docId,
          bibNumber,
          ...item.sanitized,
          submissionBatchId,
          createdAt: submittedIso,
        });
      });

      // Apply additive event merges into existing registrations, merge index, and new slot locks
      for (const m of mergeUpdates) {
        const regRef = doc(
          db,
          REGISTRATIONS_COLLECTION,
          m.existingRecord.registrationId
        );
        const mergeRef = doc(db, STUDENT_MERGE_INDEX_COLLECTION, m.studentKey);

        transaction.update(regRef, {
          events: m.mergedEvents,
          updatedAt: serverTimestamp(),
        });

        transaction.update(mergeRef, {
          events: m.mergedEvents,
          updatedAt: serverTimestamp(),
        });

        for (const eventId of m.addedEvents) {
          const slotKey = computeSchoolEventSlotKey(
            m.sanitized.schoolName,
            m.sanitized.group,
            m.sanitized.gender,
            eventId
          );
          if (!liveSlotByKey.has(slotKey)) {
            transaction.set(doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, slotKey), {
              registrationId: m.existingRecord.registrationId,
              schoolSummaryId: m.schoolId,
              group: m.sanitized.group,
              gender: m.sanitized.gender,
              eventId,
              bibNumber: m.existingRecord.bibNumber,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }

        batchRecords.push({
          id: m.existingRecord.registrationId,
          bibNumber: m.existingRecord.bibNumber,
          ...m.sanitized,
          events: m.mergedEvents,
          submissionBatchId,
          createdAt: submittedIso,
        });
      }

      return batchRecords;
    });

    return createdRecords;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, REGISTRATIONS_COLLECTION);
  }
}

export function subscribeToAllRegistrations(
  onData: (registrations: StudentRegistration[]) => void,
  onError: (message: string) => void
): () => void {
  const registrationsQuery = query(
    collection(db, REGISTRATIONS_COLLECTION),
    orderBy('createdAt', 'desc')
  );

  return onSnapshot(
    registrationsQuery,
    (snapshot) => {
      const items: StudentRegistration[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          bibNumber:
            typeof data.bibNumber === 'number' ? data.bibNumber : undefined,
          schoolName: String(data.schoolName ?? '').trim().toUpperCase(),
          studentName: String(data.studentName ?? '').trim().toUpperCase(),
          studentClass: String(data.studentClass ?? ''),
          dateOfBirth: String(data.dateOfBirth ?? ''),
          gender: (data.gender === 'Girls' ? 'Girls' : 'Boys') as Gender,
          group: (data.group ?? 'A') as GroupDivision,
          events: Array.isArray(data.events)
            ? (data.events as SportsEventId[])
            : [],
          submissionBatchId:
            typeof data.submissionBatchId === 'string'
              ? data.submissionBatchId
              : undefined,
          createdAt: toIsoString(data.createdAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.LIST,
          REGISTRATIONS_COLLECTION
        );
      } catch (wrappedError) {
        const msg =
          wrappedError instanceof Error
            ? wrappedError.message
            : 'Unable to load shared registrations.';
        onError(msg);
      }
    }
  );
}

export function subscribeToSchoolSummaries(
  onData: (summaries: SchoolSummaryRow[]) => void,
  onError: (message: string) => void
): () => void {
  const summariesQuery = query(
    collection(db, SCHOOL_SUMMARIES_COLLECTION),
    where('totalStudents', '>=', 0)
  );

  return onSnapshot(
    summariesQuery,
    (snapshot) => {
      const items: SchoolSummaryRow[] = snapshot.docs.map((docSnap) =>
        readSummaryFromDocData(docSnap.id, docSnap.data())
      );
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.LIST,
          SCHOOL_SUMMARIES_COLLECTION
        );
      } catch (wrappedError) {
        const msg =
          wrappedError instanceof Error
            ? wrappedError.message
            : 'Unable to load school participation summary.';
        onError(msg);
      }
    }
  );
}

export async function syncSchoolSummariesFromRegistrations(
  registrations: StudentRegistration[]
): Promise<void> {
  const targetBySchoolId = new Map<string, SchoolSummaryRow>();
  const targetMergeByKey = new Map<string, StudentMergeRecord>();
  const targetSlotByKey = new Map<string, SchoolEventSlotRecord>();

  for (const reg of registrations) {
    const schoolName = reg.schoolName.trim();
    if (schoolName.length < 2) continue;
    const schoolId = getSchoolSummaryDocId(schoolName);
    const current =
      targetBySchoolId.get(schoolId) ?? createEmptySummary(schoolName);
    targetBySchoolId.set(
      schoolId,
      addEntryToSummary(
        current,
        {
          gender: reg.gender,
          group: reg.group,
          eventsCount: reg.events.length,
        },
        1
      )
    );

    const studentKey = computeStudentMergeKey(
      reg.schoolName,
      reg.studentName,
      reg.studentClass,
      reg.dateOfBirth
    );
    if (!targetMergeByKey.has(studentKey)) {
      targetMergeByKey.set(studentKey, {
        studentKey,
        registrationId: reg.id,
        schoolSummaryId: schoolId,
        group: reg.group,
        gender: reg.gender,
        events: reg.events,
        bibNumber: reg.bibNumber ?? STARTING_BIB_NUMBER,
      });
    }

    for (const eventId of reg.events) {
      const slotKey = computeSchoolEventSlotKey(
        reg.schoolName,
        reg.group,
        reg.gender,
        eventId
      );
      if (!targetSlotByKey.has(slotKey)) {
        targetSlotByKey.set(slotKey, {
          slotKey,
          registrationId: reg.id,
          schoolSummaryId: schoolId,
          group: reg.group,
          gender: reg.gender,
          eventId,
          bibNumber: reg.bibNumber ?? STARTING_BIB_NUMBER,
        });
      }
    }
  }

  try {
    const [existingSummarySnap, existingMergeSnap, existingSlotSnap] =
      await Promise.all([
        getDocs(
          query(
            collection(db, SCHOOL_SUMMARIES_COLLECTION),
            where('totalStudents', '>=', 0)
          )
        ),
        getDocs(collection(db, STUDENT_MERGE_INDEX_COLLECTION)),
        getDocs(collection(db, SCHOOL_EVENT_SLOTS_COLLECTION)),
      ]);

    const existingSummaryById = new Map<string, SchoolSummaryRow>();
    for (const docSnap of existingSummarySnap.docs) {
      existingSummaryById.set(
        docSnap.id,
        readSummaryFromDocData(docSnap.id, docSnap.data())
      );
    }

    const summaryKeys = new Set<string>([
      ...targetBySchoolId.keys(),
      ...existingSummaryById.keys(),
    ]);

    type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;
    const ops: BatchOp[] = [];

    for (const schoolId of summaryKeys) {
      const existing = existingSummaryById.get(schoolId);
      const target =
        targetBySchoolId.get(schoolId) ??
        (existing ? createEmptySummary(existing.schoolName) : null);

      if (!target) continue;

      const isIdentical =
        existing &&
        existing.schoolName === target.schoolName &&
        existing.totalStudents === target.totalStudents &&
        existing.boys === target.boys &&
        existing.girls === target.girls &&
        existing.groupA === target.groupA &&
        existing.groupB === target.groupB &&
        existing.groupC === target.groupC &&
        existing.groupD === target.groupD &&
        existing.groupE === target.groupE &&
        existing.totalEventEntries === target.totalEventEntries;

      if (!isIdentical) {
        ops.push((batch) =>
          batch.set(doc(db, SCHOOL_SUMMARIES_COLLECTION, schoolId), {
            ...target,
            updatedAt: serverTimestamp(),
          })
        );
      }
    }

    const existingMergeByKey = new Map<string, StudentMergeRecord>();
    for (const docSnap of existingMergeSnap.docs) {
      existingMergeByKey.set(
        docSnap.id,
        readMergeRecordFromDocData(docSnap.id, docSnap.data())
      );
    }

    for (const [key, target] of targetMergeByKey.entries()) {
      const existing = existingMergeByKey.get(key);
      const eventsMatch =
        existing &&
        existing.events.length === target.events.length &&
        existing.events.every((ev, idx) => ev === target.events[idx]);
      const isSame =
        existing &&
        existing.registrationId === target.registrationId &&
        existing.schoolSummaryId === target.schoolSummaryId &&
        existing.group === target.group &&
        existing.gender === target.gender &&
        existing.bibNumber === target.bibNumber &&
        eventsMatch;

      if (!isSame) {
        const ref = doc(db, STUDENT_MERGE_INDEX_COLLECTION, key);
        if (existing) {
          ops.push((batch) =>
            batch.update(ref, {
              registrationId: target.registrationId,
              schoolSummaryId: target.schoolSummaryId,
              group: target.group,
              gender: target.gender,
              events: target.events,
              bibNumber: target.bibNumber,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          ops.push((batch) =>
            batch.set(ref, {
              registrationId: target.registrationId,
              schoolSummaryId: target.schoolSummaryId,
              group: target.group,
              gender: target.gender,
              events: target.events,
              bibNumber: target.bibNumber,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    }

    for (const key of existingMergeByKey.keys()) {
      if (!targetMergeByKey.has(key)) {
        ops.push((batch) =>
          batch.delete(doc(db, STUDENT_MERGE_INDEX_COLLECTION, key))
        );
      }
    }

    const existingSlotByKey = new Map<string, SchoolEventSlotRecord>();
    for (const docSnap of existingSlotSnap.docs) {
      existingSlotByKey.set(
        docSnap.id,
        readSchoolEventSlotFromDocData(docSnap.id, docSnap.data())
      );
    }

    for (const [key, target] of targetSlotByKey.entries()) {
      const existing = existingSlotByKey.get(key);
      const isSame =
        existing &&
        existing.registrationId === target.registrationId &&
        existing.schoolSummaryId === target.schoolSummaryId &&
        existing.group === target.group &&
        existing.gender === target.gender &&
        existing.eventId === target.eventId &&
        existing.bibNumber === target.bibNumber;

      if (!isSame) {
        const ref = doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, key);
        if (existing) {
          ops.push((batch) =>
            batch.update(ref, {
              registrationId: target.registrationId,
              schoolSummaryId: target.schoolSummaryId,
              group: target.group,
              gender: target.gender,
              eventId: target.eventId,
              bibNumber: target.bibNumber,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          ops.push((batch) =>
            batch.set(ref, {
              registrationId: target.registrationId,
              schoolSummaryId: target.schoolSummaryId,
              group: target.group,
              gender: target.gender,
              eventId: target.eventId,
              bibNumber: target.bibNumber,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    }

    for (const key of existingSlotByKey.keys()) {
      if (!targetSlotByKey.has(key)) {
        ops.push((batch) =>
          batch.delete(doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, key))
        );
      }
    }

    const CHUNK_SIZE = 400;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const applyOp of ops.slice(i, i + CHUNK_SIZE)) {
        applyOp(batch);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      SCHOOL_SUMMARIES_COLLECTION
    );
  }
}

export async function updateRegistrationInDb(
  id: string,
  input: RegistrationPayloadInput
): Promise<void> {
  const sanitized = sanitizeRegistrationPayload(input);
  const bibNumber = input.bibNumber;
  if (
    typeof bibNumber !== 'number' ||
    !Number.isInteger(bibNumber) ||
    bibNumber < STARTING_BIB_NUMBER ||
    bibNumber > MAX_BIB_NUMBER
  ) {
    throw new Error(
      `BIB number must be a whole number starting from ${STARTING_BIB_NUMBER}.`
    );
  }

  const path = `${REGISTRATIONS_COLLECTION}/${id}`;
  try {
    await runTransaction(db, async (transaction) => {
      const regRef = doc(db, REGISTRATIONS_COLLECTION, id);
      const regSnap = await transaction.get(regRef);
      if (!regSnap.exists()) {
        throw new Error('Registration entry not found.');
      }

      const oldData = regSnap.data();
      const oldSchoolName = String(oldData.schoolName ?? sanitized.schoolName);
      const oldStudentName = String(
        oldData.studentName ?? sanitized.studentName
      );
      const oldStudentClass = String(
        oldData.studentClass ?? sanitized.studentClass
      );
      const oldDateOfBirth = String(
        oldData.dateOfBirth ?? sanitized.dateOfBirth
      );
      const oldGender: Gender = oldData.gender === 'Girls' ? 'Girls' : 'Boys';
      const oldGroup: GroupDivision = (oldData.group ?? 'A') as GroupDivision;
      const oldEvents: SportsEventId[] = Array.isArray(oldData.events)
        ? (oldData.events as SportsEventId[])
        : [];
      const oldEventsCount = oldEvents.length || 1;

      const oldSchoolId = getSchoolSummaryDocId(oldSchoolName);
      const newSchoolId = getSchoolSummaryDocId(sanitized.schoolName);
      const oldSummaryRef = doc(db, SCHOOL_SUMMARIES_COLLECTION, oldSchoolId);
      const newSummaryRef = doc(db, SCHOOL_SUMMARIES_COLLECTION, newSchoolId);

      const oldStudentKey = computeStudentMergeKey(
        oldSchoolName,
        oldStudentName,
        oldStudentClass,
        oldDateOfBirth
      );
      const newStudentKey = computeStudentMergeKey(
        sanitized.schoolName,
        sanitized.studentName,
        sanitized.studentClass,
        sanitized.dateOfBirth
      );
      const oldMergeRef = doc(db, STUDENT_MERGE_INDEX_COLLECTION, oldStudentKey);
      const newMergeRef = doc(db, STUDENT_MERGE_INDEX_COLLECTION, newStudentKey);

      const oldSlotKeys = oldEvents.map((eventId) =>
        computeSchoolEventSlotKey(oldSchoolName, oldGroup, oldGender, eventId)
      );
      const newSlotEntries = sanitized.events.map((eventId) => ({
        eventId,
        slotKey: computeSchoolEventSlotKey(
          sanitized.schoolName,
          sanitized.group,
          sanitized.gender,
          eventId
        ),
      }));
      const allUniqueSlotKeys = Array.from(
        new Set([...oldSlotKeys, ...newSlotEntries.map((s) => s.slotKey)])
      );

      const [
        oldSummarySnap,
        newSummarySnap,
        oldMergeSnap,
        newMergeSnap,
        ...slotSnaps
      ] = await Promise.all([
        transaction.get(oldSummaryRef),
        oldSchoolId === newSchoolId
          ? Promise.resolve(null)
          : transaction.get(newSummaryRef),
        transaction.get(oldMergeRef),
        oldStudentKey === newStudentKey
          ? Promise.resolve(null)
          : transaction.get(newMergeRef),
        ...allUniqueSlotKeys.map((slotKey) =>
          transaction.get(doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, slotKey))
        ),
      ]);

      const slotSnapByKey = new Map(
        allUniqueSlotKeys.map((key, idx) => [key, slotSnaps[idx]])
      );

      for (const { eventId, slotKey } of newSlotEntries) {
        const snap = slotSnapByKey.get(slotKey);
        if (snap?.exists()) {
          const existingSlot = readSchoolEventSlotFromDocData(
            slotKey,
            snap.data()
          );
          if (existingSlot.registrationId !== id) {
            throw new Error(
              `Maximum 1 student per school is allowed for ${getEventLabel(
                eventId
              )} (${sanitized.gender} · ${formatGroupLabel(
                sanitized.group
              )}). Already assigned to BIB #${existingSlot.bibNumber}.`
            );
          }
        }
      }

      transaction.update(regRef, {
        ...sanitized,
        bibNumber,
        updatedAt: serverTimestamp(),
      });

      if (oldSchoolId === newSchoolId) {
        const base = oldSummarySnap.exists()
          ? readSummaryFromDocData(sanitized.schoolName, oldSummarySnap.data())
          : createEmptySummary(sanitized.schoolName);
        const afterRemove = addEntryToSummary(
          base,
          { gender: oldGender, group: oldGroup, eventsCount: oldEventsCount },
          -1
        );
        const afterAdd = addEntryToSummary(
          { ...afterRemove, schoolName: sanitized.schoolName },
          {
            gender: sanitized.gender,
            group: sanitized.group,
            eventsCount: sanitized.events.length,
          },
          1
        );
        transaction.set(oldSummaryRef, {
          ...afterAdd,
          updatedAt: serverTimestamp(),
        });
      } else {
        if (oldSummarySnap.exists()) {
          const oldBase = readSummaryFromDocData(
            oldSchoolName,
            oldSummarySnap.data()
          );
          const decremented = addEntryToSummary(
            oldBase,
            { gender: oldGender, group: oldGroup, eventsCount: oldEventsCount },
            -1
          );
          transaction.set(oldSummaryRef, {
            ...decremented,
            updatedAt: serverTimestamp(),
          });
        }

        const resolvedNewSnap = newSummarySnap ?? oldSummarySnap;
        const newBase = resolvedNewSnap.exists()
          ? readSummaryFromDocData(sanitized.schoolName, resolvedNewSnap.data())
          : createEmptySummary(sanitized.schoolName);
        const incremented = addEntryToSummary(
          { ...newBase, schoolName: sanitized.schoolName },
          {
            gender: sanitized.gender,
            group: sanitized.group,
            eventsCount: sanitized.events.length,
          },
          1
        );
        transaction.set(newSummaryRef, {
          ...incremented,
          updatedAt: serverTimestamp(),
        });
      }

      if (oldStudentKey !== newStudentKey && oldMergeSnap.exists()) {
        transaction.delete(oldMergeRef);
      }

      const targetMergeExists =
        oldStudentKey === newStudentKey
          ? oldMergeSnap.exists()
          : Boolean(newMergeSnap?.exists());
      if (targetMergeExists) {
        transaction.update(newMergeRef, {
          registrationId: id,
          schoolSummaryId: newSchoolId,
          group: sanitized.group,
          gender: sanitized.gender,
          events: sanitized.events,
          bibNumber,
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.set(newMergeRef, {
          registrationId: id,
          schoolSummaryId: newSchoolId,
          group: sanitized.group,
          gender: sanitized.gender,
          events: sanitized.events,
          bibNumber,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const newSlotKeySet = new Set(newSlotEntries.map((s) => s.slotKey));
      for (const oldKey of oldSlotKeys) {
        if (!newSlotKeySet.has(oldKey)) {
          const snap = slotSnapByKey.get(oldKey);
          if (snap?.exists() && snap.data().registrationId === id) {
            transaction.delete(doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, oldKey));
          }
        }
      }

      for (const { eventId, slotKey } of newSlotEntries) {
        const snap = slotSnapByKey.get(slotKey);
        const slotRef = doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, slotKey);
        if (snap?.exists()) {
          transaction.update(slotRef, {
            registrationId: id,
            schoolSummaryId: newSchoolId,
            group: sanitized.group,
            gender: sanitized.gender,
            eventId,
            bibNumber,
            updatedAt: serverTimestamp(),
          });
        } else {
          transaction.set(slotRef, {
            registrationId: id,
            schoolSummaryId: newSchoolId,
            group: sanitized.group,
            gender: sanitized.gender,
            eventId,
            bibNumber,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });

    // Keep linked eventResults and winnerDetails synchronized after Admin registration edits
    const [resultsSnap, winnerSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, EVENT_RESULTS_COLLECTION),
          where('bibNumber', '>=', STARTING_BIB_NUMBER)
        )
      ),
      getDoc(doc(db, WINNER_DETAILS_COLLECTION, id)),
    ]);

    const matchingResultDocs = resultsSnap.docs.filter(
      (docSnap) => docSnap.data()?.registrationId === id
    );
    if (matchingResultDocs.length > 0 || winnerSnap.exists()) {
      const syncBatch = writeBatch(db);
      for (const resDoc of matchingResultDocs) {
        const resData = resDoc.data();
        const existingEventId = String(resData.eventId ?? '') as SportsEventId;
        const canSyncDivision = GROUP_EVENTS[sanitized.group].includes(
          existingEventId
        );
        syncBatch.update(resDoc.ref, {
          bibNumber,
          studentName: sanitized.studentName,
          schoolName: sanitized.schoolName,
          studentClass: sanitized.studentClass,
          dateOfBirth: sanitized.dateOfBirth,
          ...(canSyncDivision
            ? { gender: sanitized.gender, group: sanitized.group }
            : {}),
          updatedAt: serverTimestamp(),
        });
      }
      if (winnerSnap.exists()) {
        syncBatch.update(winnerSnap.ref, {
          bibNumber,
          schoolName: sanitized.schoolName,
          studentName: sanitized.studentName,
          updatedAt: serverTimestamp(),
        });
      }
      await syncBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRegistrationInDb(id: string): Promise<void> {
  const path = `${REGISTRATIONS_COLLECTION}/${id}`;
  try {
    await runTransaction(db, async (transaction) => {
      const regRef = doc(db, REGISTRATIONS_COLLECTION, id);
      const regSnap = await transaction.get(regRef);
      if (!regSnap.exists()) {
        return;
      }

      const oldData = regSnap.data();
      const schoolName = String(oldData.schoolName ?? '');
      const studentName = String(oldData.studentName ?? '');
      const studentClass = String(oldData.studentClass ?? '');
      const dateOfBirth = String(oldData.dateOfBirth ?? '');
      const gender: Gender = oldData.gender === 'Girls' ? 'Girls' : 'Boys';
      const group: GroupDivision = (oldData.group ?? 'A') as GroupDivision;
      const oldEvents: SportsEventId[] = Array.isArray(oldData.events)
        ? (oldData.events as SportsEventId[])
        : [];
      const eventsCount = oldEvents.length || 1;

      const schoolId = getSchoolSummaryDocId(schoolName);
      const summaryRef = doc(db, SCHOOL_SUMMARIES_COLLECTION, schoolId);
      const studentKey = computeStudentMergeKey(
        schoolName,
        studentName,
        studentClass,
        dateOfBirth
      );
      const mergeRef = doc(db, STUDENT_MERGE_INDEX_COLLECTION, studentKey);
      const slotKeys = oldEvents.map((eventId) =>
        computeSchoolEventSlotKey(schoolName, group, gender, eventId)
      );

      const [summarySnap, mergeSnap, ...slotSnaps] = await Promise.all([
        transaction.get(summaryRef),
        transaction.get(mergeRef),
        ...slotKeys.map((slotKey) =>
          transaction.get(doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, slotKey))
        ),
      ]);

      transaction.delete(regRef);

      if (mergeSnap.exists()) {
        transaction.delete(mergeRef);
      }

      slotKeys.forEach((slotKey, idx) => {
        const snap = slotSnaps[idx];
        if (snap?.exists() && snap.data().registrationId === id) {
          transaction.delete(doc(db, SCHOOL_EVENT_SLOTS_COLLECTION, slotKey));
        }
      });

      if (summarySnap.exists()) {
        const existing = readSummaryFromDocData(
          schoolName,
          summarySnap.data()
        );
        const decremented = addEntryToSummary(
          existing,
          { gender, group, eventsCount },
          -1
        );
        transaction.set(summaryRef, {
          ...decremented,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function validateBibNumber(bibNumber: number): void {
  if (
    typeof bibNumber !== 'number' ||
    !Number.isInteger(bibNumber) ||
    bibNumber < STARTING_BIB_NUMBER ||
    bibNumber > MAX_BIB_NUMBER
  ) {
    throw new Error(
      `BIB number must be a whole number between ${STARTING_BIB_NUMBER} and ${MAX_BIB_NUMBER}.`
    );
  }
}

export function subscribeToBibCounter(
  onData: (nextBibNumber: number) => void,
  onError: (message: string) => void
): () => void {
  const counterRef = doc(db, COUNTERS_COLLECTION, BIB_COUNTER_DOC_ID);

  return onSnapshot(
    counterRef,
    (docSnap) => {
      if (!docSnap.exists()) {
        onData(STARTING_BIB_NUMBER);
        return;
      }
      const data = docSnap.data();
      const val =
        typeof data?.nextBibNumber === 'number' &&
        Number.isInteger(data.nextBibNumber) &&
        data.nextBibNumber >= STARTING_BIB_NUMBER
          ? data.nextBibNumber
          : STARTING_BIB_NUMBER;
      onData(val);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.GET,
          `${COUNTERS_COLLECTION}/${BIB_COUNTER_DOC_ID}`
        );
      } catch (wrappedError) {
        const msg =
          wrappedError instanceof Error
            ? wrappedError.message
            : 'Unable to read BIB counter.';
        onError(msg);
      }
    }
  );
}

export async function setBibCounterInDb(nextBibNumber: number): Promise<void> {
  validateBibNumber(nextBibNumber);
  const path = `${COUNTERS_COLLECTION}/${BIB_COUNTER_DOC_ID}`;
  try {
    await runTransaction(db, async (transaction) => {
      const counterRef = doc(db, COUNTERS_COLLECTION, BIB_COUNTER_DOC_ID);
      const snap = await transaction.get(counterRef);
      if (snap.exists()) {
        transaction.update(counterRef, {
          nextBibNumber,
          updatedAt: serverTimestamp(),
        });
      } else {
        transaction.set(counterRef, {
          nextBibNumber,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSingleBibNumberInDb(
  id: string,
  bibNumber: number
): Promise<void> {
  validateBibNumber(bibNumber);
  const path = `${REGISTRATIONS_COLLECTION}/${id}`;
  try {
    await updateDoc(doc(db, REGISTRATIONS_COLLECTION, id), {
      bibNumber,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function bulkUpdateBibNumbersInDb(
  updates: Array<{ id: string; bibNumber: number }>,
  nextCounterBib?: number
): Promise<void> {
  for (const item of updates) {
    validateBibNumber(item.bibNumber);
  }
  if (nextCounterBib !== undefined) {
    validateBibNumber(nextCounterBib);
  }

  try {
    const CHUNK_SIZE = 450;
    for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
      const chunk = updates.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(doc(db, REGISTRATIONS_COLLECTION, item.id), {
          bibNumber: item.bibNumber,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    if (nextCounterBib !== undefined) {
      await setBibCounterInDb(nextCounterBib);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, REGISTRATIONS_COLLECTION);
  }
}

export interface SaveEventResultInput {
  position: ResultPosition;
  eventId: SportsEventId;
  bibNumber: number;
  registrationId: string;
  studentName: string;
  schoolName: string;
  studentClass?: string;
  dateOfBirth: string;
  gender: Gender;
  group: GroupDivision;
}

export function subscribeToEventResults(
  onData: (results: EventResultRecord[]) => void,
  onError: (message: string) => void
): () => void {
  const resultsQuery = query(
    collection(db, EVENT_RESULTS_COLLECTION),
    where('bibNumber', '>=', STARTING_BIB_NUMBER)
  );

  return onSnapshot(
    resultsQuery,
    (snapshot) => {
      const items: EventResultRecord[] = snapshot.docs
        .map((docSnap) => {
          const data = docSnap.data();
          const rawStudentName = String(data.studentName ?? '');
          const rawSchoolName = String(data.schoolName ?? '');
          const rawClass =
            typeof data.studentClass === 'string' &&
            STUDENT_CLASSES.includes(data.studentClass)
              ? data.studentClass
              : undefined;
          return {
            id: docSnap.id,
            position: (data.position === 'Second'
              ? 'Second'
              : 'First') as ResultPosition,
            eventId: String(data.eventId ?? '100m_race') as SportsEventId,
            bibNumber:
              typeof data.bibNumber === 'number' ? data.bibNumber : 0,
            registrationId: String(data.registrationId ?? ''),
            studentName: rawStudentName.trim().toUpperCase(),
            schoolName: rawSchoolName.trim().toUpperCase(),
            rawStudentName,
            rawSchoolName,
            ...(rawClass ? { studentClass: rawClass } : {}),
            dateOfBirth: String(data.dateOfBirth ?? ''),
            gender: (data.gender === 'Girls' ? 'Girls' : 'Boys') as Gender,
            group: (data.group ?? 'A') as GroupDivision,
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.LIST,
          EVENT_RESULTS_COLLECTION
        );
      } catch (wrappedError) {
        const msg =
          wrappedError instanceof Error
            ? wrappedError.message
            : 'Unable to load saved event results.';
        onError(msg);
      }
    }
  );
}

export async function saveEventResultInDb(
  input: SaveEventResultInput
): Promise<EventResultRecord> {
  validateBibNumber(input.bibNumber);

  const trimmedName = input.studentName.trim().toUpperCase().slice(0, 120);
  const trimmedSchool = input.schoolName.trim().toUpperCase().slice(0, 160);
  const trimmedClass = input.studentClass?.trim();
  const trimmedDob = input.dateOfBirth.trim();
  const trimmedRegId = input.registrationId.trim();

  if (trimmedName.length < 1) {
    throw new Error('Participant name is required.');
  }
  if (trimmedSchool.length < 2) {
    throw new Error('Participant school name is required.');
  }
  if (trimmedClass && !STUDENT_CLASSES.includes(trimmedClass)) {
    throw new Error('Student class must be between Class PP and Class V.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedDob)) {
    throw new Error('Participant date of birth must be in YYYY-MM-DD format.');
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmedRegId)) {
    throw new Error('Invalid registration reference ID.');
  }
  if (input.group === 'D' && input.gender !== 'Boys') {
    throw new Error(`${formatGroupLabel('D')} only allows Boys division.`);
  }
  if (input.group === 'E' && input.gender !== 'Girls') {
    throw new Error(`${formatGroupLabel('E')} only allows Girls division.`);
  }
  if (!GROUP_EVENTS[input.group].includes(input.eventId)) {
    throw new Error(
      `${getEventLabel(input.eventId)} is not a valid event for ${formatGroupLabel(input.group)}.`
    );
  }

  const resultId = `${input.eventId}_${input.group}_${input.gender}_${input.position}`;
  const otherPosition: ResultPosition =
    input.position === 'First' ? 'Second' : 'First';
  const otherResultId = `${input.eventId}_${input.group}_${input.gender}_${otherPosition}`;
  const path = `${EVENT_RESULTS_COLLECTION}/${resultId}`;

  try {
    await runTransaction(db, async (transaction) => {
      const resultRef = doc(db, EVENT_RESULTS_COLLECTION, resultId);
      const otherRef = doc(db, EVENT_RESULTS_COLLECTION, otherResultId);
      const [existingSnap, otherSnap] = await Promise.all([
        transaction.get(resultRef),
        transaction.get(otherRef),
      ]);

      if (existingSnap.exists()) {
        const existingData = existingSnap.data();
        const existingName = String(
          existingData?.studentName ?? 'another participant'
        );
        const existingBib =
          existingData?.bibNumber !== undefined
            ? ` (BIB #${existingData.bibNumber})`
            : '';
        throw new Error(
          `${input.position} place for ${getEventLabel(
            input.eventId
          )} (${input.gender} · ${formatGroupLabel(input.group)}) is already saved for ${existingName}${existingBib}. Delete the existing entry on the Results page first to reassign.`
        );
      }

      if (otherSnap.exists() && otherSnap.data()?.bibNumber === input.bibNumber) {
        throw new Error(
          `BIB #${input.bibNumber} (${trimmedName}) already holds ${otherPosition} place for ${getEventLabel(
            input.eventId
          )} (${input.gender} · ${formatGroupLabel(input.group)}).`
        );
      }

      transaction.set(resultRef, {
        position: input.position,
        eventId: input.eventId,
        bibNumber: input.bibNumber,
        registrationId: trimmedRegId,
        studentName: trimmedName,
        schoolName: trimmedSchool,
        ...(trimmedClass ? { studentClass: trimmedClass } : {}),
        dateOfBirth: trimmedDob,
        gender: input.gender,
        group: input.group,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    return {
      id: resultId,
      position: input.position,
      eventId: input.eventId,
      bibNumber: input.bibNumber,
      registrationId: trimmedRegId,
      studentName: trimmedName,
      schoolName: trimmedSchool,
      ...(trimmedClass ? { studentClass: trimmedClass } : {}),
      dateOfBirth: trimmedDob,
      gender: input.gender,
      group: input.group,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncEventResultsClassFromRegistrations(
  registrations: StudentRegistration[],
  eventResults: EventResultRecord[]
): Promise<void> {
  if (registrations.length === 0 || eventResults.length === 0) return;

  const regById = new Map<string, StudentRegistration>();
  const regByBib = new Map<number, StudentRegistration>();
  for (const reg of registrations) {
    regById.set(reg.id, reg);
    if (typeof reg.bibNumber === 'number') {
      regByBib.set(reg.bibNumber, reg);
    }
  }

  const updates: Array<{ resultId: string; studentClass: string }> = [];
  for (const res of eventResults) {
    if (res.studentClass && STUDENT_CLASSES.includes(res.studentClass)) {
      continue;
    }
    const matchedReg =
      regById.get(res.registrationId) ?? regByBib.get(res.bibNumber);
    if (matchedReg && STUDENT_CLASSES.includes(matchedReg.studentClass)) {
      updates.push({
        resultId: res.id,
        studentClass: matchedReg.studentClass,
      });
    }
  }

  if (updates.length === 0) return;

  try {
    const CHUNK_SIZE = 400;
    for (let i = 0; i < updates.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const item of updates.slice(i, i + CHUNK_SIZE)) {
        batch.update(doc(db, EVENT_RESULTS_COLLECTION, item.resultId), {
          studentClass: item.studentClass,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, EVENT_RESULTS_COLLECTION);
  }
}

export async function deleteEventResultInDb(id: string): Promise<void> {
  const path = `${EVENT_RESULTS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, EVENT_RESULTS_COLLECTION, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface SaveWinnerDetailInput {
  registrationId: string;
  eventResultId: string;
  bibNumber: number;
  schoolName: string;
  studentName: string;
  group?: GroupDivision;
  fatherName: string;
  penNumber: string;
  isAdmin?: boolean;
}

export interface UpdateWinnerStudentInfoInput {
  registrationId: string;
  studentClass: string;
  dateOfBirth: string;
}

export function subscribeToWinnerDetails(
  onData: (details: WinnerDetailRecord[]) => void,
  onError: (message: string) => void
): () => void {
  const detailsQuery = query(
    collection(db, WINNER_DETAILS_COLLECTION),
    where('bibNumber', '>=', STARTING_BIB_NUMBER)
  );

  return onSnapshot(
    detailsQuery,
    (snapshot) => {
      const items: WinnerDetailRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          registrationId: String(data.registrationId ?? docSnap.id),
          eventResultId: String(data.eventResultId ?? ''),
          bibNumber:
            typeof data.bibNumber === 'number'
              ? data.bibNumber
              : STARTING_BIB_NUMBER,
          schoolName: String(data.schoolName ?? '').trim().toUpperCase(),
          studentName: String(data.studentName ?? '').trim().toUpperCase(),
          fatherName: String(data.fatherName ?? '').trim().toUpperCase(),
          penNumber: String(data.penNumber ?? ''),
          createdAt: toIsoString(data.createdAt),
          updatedAt: toIsoString(data.updatedAt),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(
          error,
          OperationType.LIST,
          WINNER_DETAILS_COLLECTION
        );
      } catch (wrappedError) {
        const msg =
          wrappedError instanceof Error
            ? wrappedError.message
            : 'Unable to load winner details.';
        onError(msg);
      }
    }
  );
}

export async function saveWinnerDetailInDb(
  input: SaveWinnerDetailInput
): Promise<WinnerDetailRecord> {
  validateBibNumber(input.bibNumber);

  const trimmedRegId = input.registrationId.trim();
  const trimmedEventResultId = input.eventResultId.trim();
  const exactSchool = input.schoolName.trim().slice(0, 160);
  const exactStudent = input.studentName.trim().slice(0, 120);
  const trimmedFather = input.fatherName
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase()
    .slice(0, 120);
  const normalizedPen = input.penNumber.trim().replace(/\s+/g, '');

  if (!/^[a-zA-Z0-9_-]+$/.test(trimmedRegId)) {
    throw new Error('Invalid student registration reference.');
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmedEventResultId)) {
    throw new Error('Invalid event result reference.');
  }
  if (trimmedFather.length < 2) {
    throw new Error("Father's Name must be at least 2 characters.");
  }
  if (!/^\d{11}$/.test(normalizedPen)) {
    throw new Error(
      'PEN (as per UDISE+) Number must be an exact 11-digit numerical number.'
    );
  }

  const path = `${WINNER_DETAILS_COLLECTION}/${trimmedRegId}`;
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (transaction) => {
      const detailRef = doc(db, WINNER_DETAILS_COLLECTION, trimmedRegId);
      const existingSnap = await transaction.get(detailRef);

      if (existingSnap.exists()) {
        if (!input.isAdmin) {
          throw new Error(
            'Details for this student have already been submitted. Only Admin can edit or delete after Final Submit.'
          );
        }

        const updatePayload: Record<string, unknown> = {
          fatherName: trimmedFather,
          penNumber: normalizedPen,
          updatedAt: serverTimestamp(),
        };

        if (existingSnap.data()?.cwsnCertificateDataUrl !== undefined) {
          updatePayload.cwsnCertificateDataUrl = deleteField();
          updatePayload.cwsnCertificateName = deleteField();
          updatePayload.cwsnCertificateMimeType = deleteField();
          updatePayload.cwsnCertificateSize = deleteField();
        }

        transaction.update(detailRef, updatePayload);
      } else {
        const createPayload: Record<string, unknown> = {
          registrationId: trimmedRegId,
          eventResultId: trimmedEventResultId,
          bibNumber: input.bibNumber,
          schoolName: exactSchool,
          studentName: exactStudent,
          fatherName: trimmedFather,
          penNumber: normalizedPen,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        transaction.set(detailRef, createPayload);
      }
    });

    return {
      id: trimmedRegId,
      registrationId: trimmedRegId,
      eventResultId: trimmedEventResultId,
      bibNumber: input.bibNumber,
      schoolName: exactSchool.toUpperCase(),
      studentName: exactStudent.toUpperCase(),
      fatherName: trimmedFather,
      penNumber: normalizedPen,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateWinnerStudentInfoInDb(
  input: UpdateWinnerStudentInfoInput
): Promise<void> {
  const regId = input.registrationId.trim();
  const nextClass = input.studentClass.trim();
  const nextDob = input.dateOfBirth.trim();

  if (!/^[a-zA-Z0-9_-]+$/.test(regId)) {
    throw new Error('Invalid student registration reference.');
  }
  if (!STUDENT_CLASSES.includes(nextClass)) {
    throw new Error('Student class must be between Class PP and Class V.');
  }

  const regPath = `${REGISTRATIONS_COLLECTION}/${regId}`;
  let regSnap;
  try {
    regSnap = await getDoc(doc(db, REGISTRATIONS_COLLECTION, regId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, regPath);
  }

  if (!regSnap.exists()) {
    throw new Error('Student registration record not found.');
  }

  const data = regSnap.data();
  const group = (data.group ?? 'A') as GroupDivision;
  const dobErr = validateDateOfBirthForGroup(nextDob, group);
  if (dobErr) {
    throw new Error(dobErr);
  }

  await updateRegistrationInDb(regId, {
    bibNumber:
      typeof data.bibNumber === 'number'
        ? data.bibNumber
        : STARTING_BIB_NUMBER,
    schoolName: String(data.schoolName ?? ''),
    studentName: String(data.studentName ?? ''),
    studentClass: nextClass,
    dateOfBirth: nextDob,
    gender: (data.gender === 'Girls' ? 'Girls' : 'Boys') as Gender,
    group,
    events: Array.isArray(data.events)
      ? (data.events as SportsEventId[])
      : [],
  });
}

export async function deleteWinnerDetailInDb(
  registrationId: string
): Promise<void> {
  const trimmedId = registrationId.trim();
  const path = `${WINNER_DETAILS_COLLECTION}/${trimmedId}`;
  try {
    await deleteDoc(doc(db, WINNER_DETAILS_COLLECTION, trimmedId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
