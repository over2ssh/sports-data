import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, RotateCcw, UserPlus, X } from 'lucide-react';
import {
  GROUP_DIVISIONS,
  GROUP_EVENTS,
  GROUP_MIN_DOB,
  Gender,
  GroupDivision,
  MAX_EVENTS_PER_STUDENT,
  STUDENT_CLASSES,
  SportsEventId,
  StudentRegistration,
  getAutoAllottedGroupForDob,
  getEventsForGroup,
  isSingleOnlyEvent,
  validateDateOfBirthForGroup,
} from '../types/sports';
import { calculateAge } from '../utils/storage';

export type DraftStudentEntry = Omit<StudentRegistration, 'createdAt'> & {
  mergeTargetId?: string;
  mergeStudentKey?: string;
  previousEvents?: SportsEventId[];
};

export interface AddStudentResult {
  ok: boolean;
  error?: string;
}

interface RegistrationFormProps {
  schools: string[];
  onAddStudentToRoster: (
    data: Omit<DraftStudentEntry, 'id'>,
    editingId?: string
  ) => Promise<AddStudentResult>;
  editingStudent: DraftStudentEntry | null;
  onCancelEdit: () => void;
  lockedSchoolName?: string | null;
}

interface FormErrors {
  schoolName?: string;
  studentName?: string;
  studentClass?: string;
  dateOfBirth?: string;
  events?: string;
  duplicate?: string;
}

export function RegistrationForm({
  schools,
  onAddStudentToRoster,
  editingStudent,
  onCancelEdit,
  lockedSchoolName,
}: RegistrationFormProps) {
  const [schoolName, setSchoolName] = useState<string>('');
  const [studentName, setStudentName] = useState<string>('');
  const [studentClass, setStudentClass] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState<string>('');
  const [gender, setGender] = useState<Gender>('Boys');
  const [group, setGroup] = useState<GroupDivision>('A');
  const [selectedEvents, setSelectedEvents] = useState<SportsEventId[]>([]);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isCheckingEntry, setIsCheckingEntry] = useState<boolean>(false);

  useEffect(() => {
    if (lockedSchoolName && !editingStudent && !schoolName) {
      setSchoolName(lockedSchoolName);
    }
  }, [lockedSchoolName, editingStudent, schoolName]);

  useEffect(() => {
    if (editingStudent) {
      setSchoolName(editingStudent.schoolName);
      setStudentName(editingStudent.studentName);
      setStudentClass(
        STUDENT_CLASSES.includes(editingStudent.studentClass)
          ? editingStudent.studentClass
          : ''
      );
      setDateOfBirth(editingStudent.dateOfBirth);
      setGender(editingStudent.gender);
      setGroup(editingStudent.group);
      setSelectedEvents(editingStudent.events);
      setErrors({});
    }
  }, [editingStudent]);

  const hasDob = Boolean(dateOfBirth);
  const activeGroupDef = GROUP_DIVISIONS.find((g) => g.value === group)!;
  const fixedGender = activeGroupDef.fixedGender;
  const availableEvents = getEventsForGroup(group);
  const minDobRule = GROUP_MIN_DOB[group];

  const hasSingleOnlyEvent = selectedEvents.some((id) => isSingleOnlyEvent(id));
  const selectedSingleEventLabel = selectedEvents.includes('yogasana')
    ? 'Yoga'
    : selectedEvents.includes('gymnastics')
    ? 'Gymnastics'
    : null;
  const hasOtherEvent = selectedEvents.some((id) => !isSingleOnlyEvent(id));
  const effectiveMaxEvents = hasSingleOnlyEvent ? 1 : MAX_EVENTS_PER_STUDENT;
  const atEventLimit = selectedEvents.length >= effectiveMaxEvents;

  const calculatedAge = calculateAge(dateOfBirth);

  const isCwsnManualGroup = group === 'D' || group === 'E';
  const autoGroupFromDob = getAutoAllottedGroupForDob(dateOfBirth);

  const handleDateOfBirthChange = (nextDob: string) => {
    setDateOfBirth(nextDob);
    if (!nextDob) {
      setErrors((prev) => ({ ...prev, dateOfBirth: undefined }));
      return;
    }

    if (group === 'D' || group === 'E') {
      setErrors((prev) => ({
        ...prev,
        dateOfBirth: validateDateOfBirthForGroup(nextDob, group) ?? undefined,
      }));
      return;
    }

    const allottedGroup = getAutoAllottedGroupForDob(nextDob);
    if (allottedGroup) {
      setGroup(allottedGroup);
      const allowedIds = GROUP_EVENTS[allottedGroup];
      setSelectedEvents((prev) => prev.filter((id) => allowedIds.includes(id)));
      setErrors((prev) => ({
        ...prev,
        dateOfBirth: undefined,
        events: undefined,
      }));
      return;
    }

    setErrors((prev) => ({
      ...prev,
      dateOfBirth: validateDateOfBirthForGroup(nextDob, group) ?? undefined,
    }));
  };

  const handleResetToDobAutoGroup = () => {
    const allotted = getAutoAllottedGroupForDob(dateOfBirth) ?? 'A';
    setGroup(allotted);
    const allowedIds = GROUP_EVENTS[allotted];
    setSelectedEvents((prev) => prev.filter((id) => allowedIds.includes(id)));
    const nextDobError = dateOfBirth
      ? validateDateOfBirthForGroup(dateOfBirth, allotted) ?? undefined
      : undefined;
    setErrors((prev) => ({
      ...prev,
      events: undefined,
      dateOfBirth: nextDobError,
    }));
  };

  const handleSelectGroup = (nextGroup: GroupDivision) => {
    if (nextGroup !== 'D' && nextGroup !== 'E') {
      // Once Date of Birth is entered, Group A/B/C cannot be altered manually
      if (hasDob) {
        return;
      }
      setGroup(nextGroup);
      const allowedIds = GROUP_EVENTS[nextGroup];
      setSelectedEvents((prev) => prev.filter((id) => allowedIds.includes(id)));
      setErrors((prev) => ({ ...prev, events: undefined }));
      return;
    }

    // Clicking the active D or E button again switches back to DOB auto-allotment
    if (group === nextGroup) {
      handleResetToDobAutoGroup();
      return;
    }

    setGroup(nextGroup);
    const nextGroupDef = GROUP_DIVISIONS.find((g) => g.value === nextGroup);
    if (nextGroupDef?.fixedGender) {
      setGender(nextGroupDef.fixedGender);
    }
    const allowedIds = GROUP_EVENTS[nextGroup];
    setSelectedEvents((prev) => prev.filter((id) => allowedIds.includes(id)));
    const nextDobError = dateOfBirth
      ? validateDateOfBirthForGroup(dateOfBirth, nextGroup) ?? undefined
      : undefined;
    setErrors((prev) => ({
      ...prev,
      events: undefined,
      dateOfBirth: nextDobError,
    }));
  };

  const handleToggleEvent = (eventId: SportsEventId) => {
    setErrors((prev) => ({ ...prev, events: undefined }));
    setSelectedEvents((prev) => {
      if (prev.includes(eventId)) {
        return prev.filter((id) => id !== eventId);
      }
      // If Yogasana or Gymnastics is already selected, no other event allowed
      if (prev.some((id) => isSingleOnlyEvent(id))) {
        return prev;
      }
      // If another event is already selected, cannot select Yogasana or Gymnastics
      if (isSingleOnlyEvent(eventId) && prev.length > 0) {
        return prev;
      }
      if (prev.length >= MAX_EVENTS_PER_STUDENT) {
        return prev;
      }
      return [...prev, eventId];
    });
  };

  const handleReset = () => {
    if (!lockedSchoolName) {
      setSchoolName('');
    }
    setStudentName('');
    setStudentClass('');
    setDateOfBirth('');
    setGender('Boys');
    setGroup('A');
    setSelectedEvents([]);
    setErrors({});
    if (editingStudent) {
      onCancelEdit();
    }
  };

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!schoolName) {
      nextErrors.schoolName = 'Please select a school from the drop-down menu.';
    }
    if (!studentName.trim()) {
      nextErrors.studentName = 'Student full name is required.';
    }
    if (!studentClass) {
      nextErrors.studentClass = 'Please select the student class (PP to V).';
    }
    const dobError = validateDateOfBirthForGroup(dateOfBirth, group);
    if (dobError) {
      nextErrors.dateOfBirth = dobError;
    }
    if (selectedEvents.length === 0) {
      nextErrors.events = 'Select at least 1 event for this student.';
    } else if (
      selectedEvents.some((id) => isSingleOnlyEvent(id)) &&
      selectedEvents.length > 1
    ) {
      nextErrors.events =
        'Students participating in Yoga or Gymnastics cannot participate in any other event.';
    } else if (selectedEvents.length > MAX_EVENTS_PER_STUDENT) {
      nextErrors.events = `A student can participate in a maximum of ${MAX_EVENTS_PER_STUDENT} events.`;
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCheckingEntry || !validate()) return;

    const finalGender = fixedGender ?? gender;

    setIsCheckingEntry(true);
    try {
      const result = await onAddStudentToRoster(
        {
          schoolName: schoolName.trim().toUpperCase(),
          studentName: studentName.trim().toUpperCase(),
          studentClass,
          dateOfBirth,
          gender: finalGender,
          group,
          events: selectedEvents,
        },
        editingStudent?.id
      );

      if (!result.ok) {
        setErrors((prev) => ({
          ...prev,
          duplicate:
            result.error ??
            'Duplicate entry detected. Please contact Syed Sajjad.',
        }));
        return;
      }

      // Keep selected school name so the user can enter the next student rapidly
      setStudentName('');
      setStudentClass('');
      setDateOfBirth('');
      setGroup('A');
      setGender('Boys');
      setSelectedEvents([]);
      setErrors({});
    } finally {
      setIsCheckingEntry(false);
    }
  };

  return (
    <section
      aria-labelledby="registration-form-heading"
      className="overflow-hidden rounded-xl border border-sky-300 bg-white"
    >
      <div className="flex items-start justify-between gap-4 border-b border-sky-200 bg-sky-100 px-6 py-4">
        <div>
          <h2
            id="registration-form-heading"
            className="font-display text-lg font-semibold text-slate-900"
          >
            {editingStudent ? 'Edit Student Entry' : 'Add Student Details'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-700">
            Enter student details and click Add Student to preview them in the roster before Final Submit.
          </p>
        </div>
        {editingStudent && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel edit</span>
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 p-6">
        {/* Section 1: School & Student Info */}
        <div className="space-y-4 rounded-lg border border-sky-200 bg-sky-50/90 p-4">
        {/* School Name Dropdown */}
        <div>
          <label
            htmlFor="school-select"
            className="block text-xs font-semibold text-slate-700"
          >
            School Name <span className="text-red-600">*</span>
          </label>

          <select
            id="school-select"
            value={schoolName}
            onChange={(e) => {
              setSchoolName(e.target.value);
              setErrors((prev) => ({
                ...prev,
                schoolName: undefined,
                duplicate: undefined,
              }));
            }}
            aria-invalid={Boolean(errors.schoolName)}
            className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 ${
              errors.schoolName ? 'border-red-500' : 'border-slate-300'
            }`}
          >
            <option value="">Select school name...</option>
            {schools.map((school) => (
              <option key={school} value={school}>
                {school}
              </option>
            ))}
          </select>

          {errors.schoolName && (
            <p className="mt-1 text-xs text-red-600">{errors.schoolName}</p>
          )}
        </div>

        {/* Student Name */}
        <div>
          <label
            htmlFor="student-name"
            className="block text-xs font-semibold text-slate-700"
          >
            Student Name <span className="text-red-600">*</span>
          </label>
          <input
            id="student-name"
            type="text"
            autoCapitalize="characters"
            value={studentName}
            onChange={(e) => {
              setStudentName(e.target.value.toUpperCase());
              setErrors((prev) => ({
                ...prev,
                studentName: undefined,
                duplicate: undefined,
              }));
            }}
            placeholder="e.g. AARAV SHARMA"
            aria-invalid={Boolean(errors.studentName)}
            className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 ${
              errors.studentName ? 'border-red-500' : 'border-slate-300'
            }`}
          />
          {errors.studentName && (
            <p className="mt-1 text-xs text-red-600">{errors.studentName}</p>
          )}
        </div>

        {/* Student Class (Class PP to Class V) + Date of Birth */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="student-class"
              className="block text-xs font-semibold text-slate-700"
            >
              Student Class <span className="text-red-600">*</span>
            </label>
            <select
              id="student-class"
              value={studentClass}
              onChange={(e) => {
                setStudentClass(e.target.value);
                setErrors((prev) => ({
                  ...prev,
                  studentClass: undefined,
                  duplicate: undefined,
                }));
              }}
              aria-invalid={Boolean(errors.studentClass)}
              className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 ${
                errors.studentClass ? 'border-red-500' : 'border-slate-300'
              }`}
            >
              <option value="">Select class...</option>
              {STUDENT_CLASSES.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
            {errors.studentClass && (
              <p className="mt-1 text-xs text-red-600">{errors.studentClass}</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="student-dob"
                className="block text-xs font-semibold text-slate-700"
              >
                Date of Birth <span className="text-red-600">*</span>
              </label>
              {calculatedAge !== null && (
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  Age {calculatedAge} yrs
                </span>
              )}
            </div>
            <input
              id="student-dob"
              type="date"
              max={new Date().toISOString().split('T')[0]}
              value={dateOfBirth}
              onChange={(e) => handleDateOfBirthChange(e.target.value)}
              aria-invalid={Boolean(errors.dateOfBirth)}
              className={`mt-1.5 block w-full rounded-lg border bg-white px-3 py-2.5 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 ${
                errors.dateOfBirth ? 'border-red-500' : 'border-slate-300'
              }`}
            />
            {errors.dateOfBirth ? (
              <p className="mt-1 text-xs font-medium text-red-600">
                {errors.dateOfBirth}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-600">
                {isCwsnManualGroup
                  ? `${activeGroupDef.label}: No age criteria (selected manually)`
                  : autoGroupFromDob && minDobRule
                  ? `Auto-allotted: ${activeGroupDef.label} (${minDobRule.rangeDisplay})`
                  : 'Select DOB to auto-allot A (বিভাগ - ক), B (বিভাগ - খ), or C (বিভাগ - গ)'}
              </p>
            )}
          </div>
        </div>

        </div>

        {/* Section 2: Group & Category Division */}
        <div className="space-y-4 rounded-lg border border-indigo-200 bg-indigo-100/70 p-4">
          {/* Group Selection (Click A/B/C before DOB to view events; locked to DOB once DOB is entered; D/E manual) */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="block text-xs font-semibold text-slate-800">
                Group <span className="text-red-600">*</span>
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-indigo-800">
                  {isCwsnManualGroup
                    ? `${activeGroupDef.label} selected manually`
                    : autoGroupFromDob
                    ? `Auto-allotted from DOB (${activeGroupDef.label})`
                    : 'A/B/C auto-allot from DOB · Only D/E manual'}
                </span>
                {isCwsnManualGroup && (
                  <button
                    type="button"
                    onClick={handleResetToDobAutoGroup}
                    className="rounded border border-indigo-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-800 transition-colors hover:bg-indigo-50"
                  >
                    Use DOB Group
                  </button>
                )}
              </div>
            </div>
          <div
            role="radiogroup"
            aria-label="Group selection"
            className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3"
          >
            {GROUP_DIVISIONS.map((g) => {
              const isManualOption = g.value === 'D' || g.value === 'E';
              const isDisabled = !isManualOption && hasDob;
              const active = isManualOption
                ? group === g.value
                : !isCwsnManualGroup &&
                  (hasDob ? autoGroupFromDob === g.value : group === g.value);
              const groupMinDob = GROUP_MIN_DOB[g.value];
              return (
                <button
                  key={g.value}
                  type="button"
                  role="radio"
                  disabled={isDisabled}
                  aria-checked={active}
                  onClick={() => handleSelectGroup(g.value)}
                  className={`flex flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    active
                      ? `border-blue-700 bg-blue-50 text-blue-900 ring-1 ring-blue-700/20 ${
                          isDisabled ? 'cursor-not-allowed' : 'cursor-pointer'
                        }`
                      : isDisabled
                      ? 'cursor-not-allowed border-slate-200/80 bg-slate-100/80 text-slate-500'
                      : 'cursor-pointer border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span className="text-xs font-semibold whitespace-nowrap">
                    {g.label}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-500 whitespace-nowrap">
                    {g.subtitle}
                  </span>
                  <span className="mt-0.5 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                    {groupMinDob ? groupMinDob.rangeDisplay : 'No age criteria'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Category (Boys / Girls separate option) */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-semibold text-slate-700">
              Category (Separate Division){' '}
              <span className="text-red-600">*</span>
            </span>
            {fixedGender && (
              <span className="text-[11px] font-medium text-blue-700">
                {activeGroupDef.label} is {activeGroupDef.subtitle}
              </span>
            )}
          </div>
          <div
            role="radiogroup"
            aria-label="Student category"
            className="mt-1.5 grid grid-cols-2 gap-2 rounded-lg bg-white/90 border border-indigo-100 p-1"
          >
            {(['Boys', 'Girls'] as Gender[]).map((option) => {
              const active = (fixedGender ?? gender) === option;
              const disabled = Boolean(fixedGender && fixedGender !== option);
              const activeStyle =
                option === 'Boys'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'bg-rose-600 text-white shadow-xs';
              return (
                <button
                  key={option}
                  type="button"
                  role="radio"
                  disabled={disabled}
                  aria-checked={active}
                  onClick={() => setGender(option)}
                  className={`rounded-md px-3 py-2 text-sm font-semibold transition-all duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    active
                      ? activeStyle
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
        </div>

        {/* Section 3: Events (Filtered by Group; Yogasana / Gymnastics single-event rule) */}
        <div className="rounded-lg border border-amber-300/80 bg-amber-100/65 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="block text-xs font-semibold text-slate-800">
              {activeGroupDef.label} Events{' '}
              <span className="text-red-600">*</span>
            </span>
            <span
              className={`font-mono text-xs tabular-nums ${
                atEventLimit ? 'font-semibold text-blue-700' : 'text-slate-500'
              }`}
            >
              {hasSingleOnlyEvent
                ? `1/1 (${selectedSingleEventLabel} only)`
                : `${selectedEvents.length}/${MAX_EVENTS_PER_STUDENT} selected`}
            </span>
          </div>

          <div className="mt-2 space-y-2">
            {availableEvents.map((ev) => {
              const isSelected = selectedEvents.includes(ev.id);
              const isSingleOnly = isSingleOnlyEvent(ev.id);
              const isDisabled =
                !isSelected &&
                (hasSingleOnlyEvent ||
                  (isSingleOnly && selectedEvents.length > 0) ||
                  selectedEvents.length >= MAX_EVENTS_PER_STUDENT);

              return (
                <button
                  key={ev.id}
                  type="button"
                  disabled={isDisabled}
                  aria-pressed={isSelected}
                  onClick={() => handleToggleEvent(ev.id)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                    isSelected
                      ? 'border-blue-700 bg-blue-50/60 text-slate-900'
                      : isDisabled
                      ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        isSelected
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : isDisabled
                          ? 'border-slate-200 bg-slate-100'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isSelected && (
                        <Check className="h-3 w-3" strokeWidth={3} />
                      )}
                    </span>
                    <span className="text-sm font-medium">{ev.label}</span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {isSingleOnly ? 'Single Event Only' : ev.category}
                  </span>
                </button>
              );
            })}
          </div>

          {hasSingleOnlyEvent && (
            <p className="mt-1.5 text-xs text-blue-700">
              {selectedSingleEventLabel} selected: student cannot participate in any other event.
            </p>
          )}
          {!hasSingleOnlyEvent && hasOtherEvent && (
            <p className="mt-1.5 text-xs text-slate-600">
              {selectedEvents.length >= MAX_EVENTS_PER_STUDENT
                ? 'Maximum 2 events selected. Deselect an event to choose another.'
                : group === 'A'
                ? 'You can select up to 1 more event (excluding Yoga).'
                : 'You can select up to 1 more event (excluding Yoga and Gymnastics).'}
            </p>
          )}
          {errors.events && (
            <p className="mt-1.5 text-xs text-red-600">{errors.events}</p>
          )}
        </div>

        {errors.duplicate && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <span>{errors.duplicate}</span>
          </div>
        )}

        {/* Add Student / Reset */}
        <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={isCheckingEntry}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>
              {isCheckingEntry
                ? 'Checking...'
                : editingStudent
                ? 'Update Student'
                : 'Add Student'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={isCheckingEntry}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </form>
    </section>
  );
}
