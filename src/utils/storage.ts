import {
  DEFAULT_SCHOOLS,
  GroupDivision,
  SPORTS_EVENTS,
  SportsEventId,
  StudentRegistration,
  formatGroupLabel,
} from '../types/sports';

const SCHOOLS_KEY = 'trackmeet_schools_v2';

export function loadSchools(): string[] {
  try {
    const raw = localStorage.getItem(SCHOOLS_KEY);
    if (!raw) {
      localStorage.setItem(SCHOOLS_KEY, JSON.stringify(DEFAULT_SCHOOLS));
      return DEFAULT_SCHOOLS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((item) => String(item).trim().toUpperCase());
    }
    return DEFAULT_SCHOOLS;
  } catch {
    return DEFAULT_SCHOOLS;
  }
}

export function saveSchools(schools: string[]): void {
  try {
    localStorage.setItem(SCHOOLS_KEY, JSON.stringify(schools));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function calculateAge(dobString: string): number | null {
  if (!dobString) return null;
  const dob = new Date(dobString + 'T00:00:00');
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDiff = today.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 100 ? age : null;
}

export function formatDobDisplay(dobString: string): string {
  const trimmed = dobString.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return trimmed;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function getEventLabel(eventId: SportsEventId): string {
  const match = SPORTS_EVENTS.find((e) => e.id === eventId);
  if (match) return match.label;
  if ((eventId as string) === 'yogasana_gymnastics') {
    return 'Yoga / Gymnastics';
  }
  if ((eventId as string) === 'football_throw') {
    return 'Football Throw';
  }
  return eventId;
}

export function getEventPdfLabel(eventId: SportsEventId): string {
  const match = SPORTS_EVENTS.find((e) => e.id === eventId);
  if (match) return match.pdfLabel;
  if ((eventId as string) === 'yogasana_gymnastics') {
    return 'Yoga / Gymnastics';
  }
  if ((eventId as string) === 'football_throw') {
    return 'Football Throw';
  }
  return eventId;
}

export function exportRegistrationsToCsv(registrations: StudentRegistration[]): void {
  const headers = [
    'BIB No.',
    'School Name',
    'Student Name',
    'Class',
    'Date of Birth',
    'Age',
    'Category',
    'Group',
    'Event 1',
    'Event 2',
    'Submitted At',
  ];

  const escapeCell = (value: string): string => {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  const rows = registrations.map((r) => {
    const age = calculateAge(r.dateOfBirth);
    const event1 = r.events[0] ? getEventLabel(r.events[0]) : '';
    const event2 = r.events[1] ? getEventLabel(r.events[1]) : '';
    return [
      r.bibNumber !== undefined ? String(r.bibNumber) : '',
      r.schoolName.trim().toUpperCase(),
      r.studentName.trim().toUpperCase(),
      r.studentClass,
      formatDobDisplay(r.dateOfBirth),
      age !== null ? String(age) : '',
      r.gender,
      formatGroupLabel(r.group),
      event1,
      event2,
      new Date(r.createdAt).toLocaleString(),
    ]
      .map(escapeCell)
      .join(',');
  });

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `school-sports-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface WinnerDetailCsvRow {
  schoolName: string;
  bibNumber: number;
  studentName: string;
  studentClass: string;
  dateOfBirth: string;
  gender: string;
  group: string;
  wonEventsText: string;
  fatherName: string;
  penNumber: string;
}

export function exportWinnerDetailsToCsv(rows: WinnerDetailCsvRow[]): void {
  const headers = [
    'School Name',
    'BIB No.',
    'Winner Name',
    'Class',
    'Date of Birth',
    'Category',
    'Group',
    'Won Event(s) & Position',
    "Father's Name",
    'PEN (UDISE+)',
  ];

  const escapeCell = (value: string): string => {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  };

  const dataRows = rows.map((r) =>
    [
      r.schoolName.trim().toUpperCase(),
      String(r.bibNumber),
      r.studentName.trim().toUpperCase(),
      r.studentClass,
      formatDobDisplay(r.dateOfBirth),
      r.gender,
      formatGroupLabel(r.group as GroupDivision),
      r.wonEventsText,
      r.fatherName.trim().toUpperCase(),
      r.penNumber,
    ]
      .map(escapeCell)
      .join(',')
  );

  const csvContent = '\uFEFF' + [headers.join(','), ...dataRows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `winner-student-details-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
