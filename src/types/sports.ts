export type Gender = 'Boys' | 'Girls';

export type GroupDivision = 'A' | 'B' | 'C' | 'D' | 'E';

export type SportsEventId =
  | 'shuttle_race'
  | '50m_race'
  | '75m_race'
  | '100m_race'
  | '200m_race'
  | 'long_jump'
  | 'high_jump'
  | 'yogasana'
  | 'gymnastics'
  | 'cricket_ball_throw';

export interface SportsEventDefinition {
  id: SportsEventId;
  label: string;
  pdfLabel: string;
  category: 'Track' | 'Field' | 'Individual Skill';
}

export interface StudentRegistration {
  id: string;
  bibNumber?: number;
  schoolName: string;
  studentName: string;
  studentClass: string;
  dateOfBirth: string;
  gender: Gender;
  group: GroupDivision;
  events: SportsEventId[];
  submissionBatchId?: string;
  createdAt: string;
}

export interface SchoolSummaryRow {
  schoolName: string;
  totalStudents: number;
  boys: number;
  girls: number;
  groupA: number;
  groupB: number;
  groupC: number;
  groupD: number;
  groupE: number;
  totalEventEntries: number;
}

export type ResultPosition = 'First' | 'Second';

export interface EventResultRecord {
  id: string;
  position: ResultPosition;
  eventId: SportsEventId;
  bibNumber: number;
  registrationId: string;
  studentName: string;
  schoolName: string;
  rawStudentName?: string;
  rawSchoolName?: string;
  studentClass?: string;
  dateOfBirth: string;
  gender: Gender;
  group: GroupDivision;
  createdAt: string;
}

export interface WinnerDetailRecord {
  id: string;
  registrationId: string;
  eventResultId: string;
  bibNumber: number;
  schoolName: string;
  studentName: string;
  fatherName: string;
  penNumber: string;
  createdAt: string;
  updatedAt: string;
}

export type ActiveView =
  | 'winner_details'
  | 'registration'
  | 'admin'
  | 'events'
  | 'schools'
  | 'result_entry'
  | 'results';

export const SPORTS_EVENTS: SportsEventDefinition[] = [
  {
    id: 'shuttle_race',
    label: 'Shuttle Race (আলু দৌড়)',
    pdfLabel: 'Shuttle Race',
    category: 'Track',
  },
  {
    id: '50m_race',
    label: '50 Meters Run (৫০ মিটার দৌড়)',
    pdfLabel: '50 Meters Run',
    category: 'Track',
  },
  {
    id: '75m_race',
    label: '75 Meters Run (৭৫ মিটার দৌড়)',
    pdfLabel: '75 Meters Run',
    category: 'Track',
  },
  {
    id: '100m_race',
    label: '100 Meters Run (১০০ মিটার দৌড়)',
    pdfLabel: '100 Meters Run',
    category: 'Track',
  },
  {
    id: '200m_race',
    label: '200 Meters Run (২০০ মিটার দৌড়)',
    pdfLabel: '200 Meters Run',
    category: 'Track',
  },
  {
    id: 'long_jump',
    label: 'Long Jump (দীর্ঘ লম্ফন)',
    pdfLabel: 'Long Jump',
    category: 'Field',
  },
  {
    id: 'high_jump',
    label: 'High Jump (উচ্চ লম্ফন)',
    pdfLabel: 'High Jump',
    category: 'Field',
  },
  {
    id: 'yogasana',
    label: 'Yoga (যোগ ব্যায়াম)',
    pdfLabel: 'Yoga',
    category: 'Individual Skill',
  },
  {
    id: 'gymnastics',
    label: 'Gymnastics (জিমন্যাস্টিক)',
    pdfLabel: 'Gymnastics',
    category: 'Individual Skill',
  },
  {
    id: 'cricket_ball_throw',
    label: 'Cricket Ball Throw (ক্রিকেট বল ছোড়া)',
    pdfLabel: 'Cricket Ball Throw',
    category: 'Field',
  },
];

export const SINGLE_ONLY_EVENT_IDS: SportsEventId[] = ['yogasana', 'gymnastics'];

export function isSingleOnlyEvent(eventId: SportsEventId): boolean {
  return SINGLE_ONLY_EVENT_IDS.includes(eventId);
}

export const MAX_EVENTS_PER_STUDENT = 2;

export const GROUP_DIVISIONS: {
  value: GroupDivision;
  label: string;
  subtitle: string;
  fixedGender?: Gender;
}[] = [
  { value: 'A', label: 'A (বিভাগ - ক)', subtitle: 'Boys & Girls' },
  { value: 'B', label: 'B (বিভাগ - খ)', subtitle: 'Boys & Girls' },
  { value: 'C', label: 'C (বিভাগ - গ)', subtitle: 'Boys & Girls' },
  {
    value: 'D',
    label: 'D (বিভাগ - ঘ)',
    subtitle: 'CWSN Boys',
    fixedGender: 'Boys',
  },
  {
    value: 'E',
    label: 'E (বিভাগ - ঙ)',
    subtitle: 'CWSN Girls',
    fixedGender: 'Girls',
  },
];

export const GROUP_EVENTS: Record<GroupDivision, SportsEventId[]> = {
  A: ['shuttle_race', '75m_race', 'long_jump', 'yogasana'],
  B: [
    '100m_race',
    '200m_race',
    'long_jump',
    'high_jump',
    'yogasana',
    'gymnastics',
  ],
  C: [
    '100m_race',
    '200m_race',
    'long_jump',
    'high_jump',
    'yogasana',
    'gymnastics',
  ],
  D: ['50m_race', 'cricket_ball_throw'],
  E: ['50m_race', 'cricket_ball_throw'],
};

export const GROUP_MIN_DOB: Record<
  GroupDivision,
  {
    iso: string;
    maxExclusiveIso?: string;
    display: string;
    rangeDisplay: string;
  } | null
> = {
  A: {
    iso: '2019-01-01',
    display: '01/01/2019',
    rangeDisplay: 'DOB ≥ 01/01/2019',
  },
  B: {
    iso: '2017-01-01',
    maxExclusiveIso: '2019-01-01',
    display: '01/01/2017',
    rangeDisplay: '01/01/2017 – 31/12/2018',
  },
  C: {
    iso: '2015-01-01',
    maxExclusiveIso: '2017-01-01',
    display: '01/01/2015',
    rangeDisplay: '01/01/2015 – 31/12/2016',
  },
  D: null,
  E: null,
};

export function getAutoAllottedGroupForDob(
  dateOfBirth: string
): 'A' | 'B' | 'C' | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null;
  const dob = new Date(dateOfBirth + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (Number.isNaN(dob.getTime()) || dob >= today) return null;

  if (dateOfBirth >= '2019-01-01') return 'A';
  if (dateOfBirth >= '2017-01-01') return 'B';
  if (dateOfBirth >= '2015-01-01') return 'C';
  return null;
}

export function validateDateOfBirthForGroup(
  dateOfBirth: string,
  group: GroupDivision
): string | null {
  if (!dateOfBirth) {
    return 'Date of birth is required.';
  }
  const dob = new Date(dateOfBirth + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (Number.isNaN(dob.getTime()) || dob >= today) {
    return 'Enter a valid past date of birth.';
  }
  if (group === 'D' || group === 'E') {
    return null;
  }
  if (dateOfBirth < '2015-01-01') {
    return `DOB before 01/01/2015 is outside A/B/C limits. Select ${formatGroupLabel('D')} or ${formatGroupLabel('E')} manually if CWSN.`;
  }
  const autoGroup = getAutoAllottedGroupForDob(dateOfBirth);
  if (autoGroup && autoGroup !== group) {
    return `DOB auto-allots to ${formatGroupLabel(autoGroup)}, not ${formatGroupLabel(group)}.`;
  }
  return null;
}

export function getEventsForGroup(group: GroupDivision): SportsEventDefinition[] {
  const allowedIds = GROUP_EVENTS[group];
  return allowedIds
    .map((id) => SPORTS_EVENTS.find((ev) => ev.id === id)!)
    .filter(Boolean);
}

export function formatGroupLabel(group: GroupDivision): string {
  const def = GROUP_DIVISIONS.find((g) => g.value === group);
  if (!def) return group;
  return def.label;
}

export const STUDENT_CLASSES: string[] = [
  'Class PP',
  'Class I',
  'Class II',
  'Class III',
  'Class IV',
  'Class V',
];

export const DEFAULT_SCHOOLS: string[] = [
  'KUMURSHA CHARU CHANDRA',
  'BALIBELA PRIMARY SCHOOL',
  'DHULEPUR BOARD PRIMARY SCHOOL',
  'CHAKHARI PRIMARY SCHOOL',
  'SHYAMBATI PRIMARY SCHOOL',
  'JOYKRISHNAPUR PRIMARY SCHOOL',
  'PATULSARA PRIMARY SCHOOL',
  'KHORDA KANPUR PRIMARY SCHOOL',
  'ULLASPUR JADUBANSHI PRIMARY SCHOOL',
  'MATHURA PRIMARY SCHOOL',
  'HARIHARPUR PRIMARY SCHOOL',
  'PURBA AMARPUR PRIMARY SCHOOL',
  'TELIGRAM PRIMARY SCHOOL',
  'BADLA PRIMARY SCHOOL',
  'KUMURSHA PURBA PRY. SCHOOL',
  'BAGAJAL PRIMARY SCHOOL',
  'BAYUGRAM PRIMARY SCHOOL',
  'RAIPUKUR M.A. PRIMARY SCHOOL',
  'PALUIPUKUR PRIMARY SCHOOL',
  'KUMURSHA NOKURPAL SSK',
  'PATULSARA SSK',
  'VIKDAS SSK',
];
