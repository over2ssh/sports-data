import { jsPDF } from 'jspdf';
import {
  Gender,
  GroupDivision,
  ResultPosition,
  StudentRegistration,
} from '../types/sports';
import { calculateAge, formatDobDisplay, getEventPdfLabel } from './storage';

export function generateBatchStudentsPdf(
  students: StudentRegistration[]
): void {
  if (students.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  const schoolName = students[0].schoolName.toUpperCase();
  const submittedAt = new Date(students[0].createdAt).toLocaleString();
  const boysCount = students.filter((s) => s.gender === 'Boys').length;
  const girlsCount = students.filter((s) => s.gender === 'Girls').length;
  const bibNumbers = students
    .map((s) => s.bibNumber)
    .filter((n): n is number => typeof n === 'number');
  const bibRangeText =
    bibNumbers.length > 0
      ? Math.min(...bibNumbers) === Math.max(...bibNumbers)
        ? `BIB No: ${Math.min(...bibNumbers)}`
        : `BIB No: ${Math.min(...bibNumbers)} - ${Math.max(...bibNumbers)}`
      : null;

  let y = 18;

  // Top Header Band
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('PANCHAYET LEVEL SPORTS 2026', margin + 6, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text('Kumursha Anchal Level Sports · Sports Data Entry Receipt', margin + 6, y + 15.5);

  doc.setFillColor(29, 78, 216);
  doc.rect(pageWidth - margin - 42, y + 4, 37, 14, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('TOTAL STUDENTS', pageWidth - margin - 23.5, y + 9, { align: 'center' });
  doc.setFontSize(11);
  doc.text(String(students.length), pageWidth - margin - 23.5, y + 15, {
    align: 'center',
  });

  y += 29;

  // School & Submission Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(schoolName, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Submitted: ${submittedAt}`, pageWidth - margin, y, { align: 'right' });

  y += 5.5;
  doc.text(
    `Division Summary: ${boysCount} Boys  ·  ${girlsCount} Girls${
      bibRangeText ? `  ·  ${bibRangeText}` : ''
    }`,
    margin,
    y
  );

  doc.text(
    'Saved to Sports 2026 Central Registry',
    pageWidth - margin,
    y,
    { align: 'right' }
  );

  y += 5;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  // Table column coordinates
  const colX = {
    num: margin + 2,
    bib: margin + 9,
    name: margin + 23,
    cls: margin + 60,
    dob: margin + 78,
    div: margin + 104,
    events: margin + 130,
  };

  const drawTableHeader = (currentY: number): number => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, currentY, contentWidth, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('#', colX.num, currentY + 5.3);
    doc.text('BIB No.', colX.bib, currentY + 5.3);
    doc.text('Student Name', colX.name, currentY + 5.3);
    doc.text('Class', colX.cls, currentY + 5.3);
    doc.text('DOB (Age)', colX.dob, currentY + 5.3);
    doc.text('Division', colX.div, currentY + 5.3);
    doc.text('Events (Max 2)', colX.events, currentY + 5.3);
    return currentY + 8;
  };

  y = drawTableHeader(y);

  students.forEach((student, index) => {
    const eventsText = student.events.map((ev) => getEventPdfLabel(ev)).join(', ');
    const eventLines = doc.splitTextToSize(eventsText, contentWidth - 132);
    const nameLines = doc.splitTextToSize(student.studentName.toUpperCase(), 35);
    const rowLines = Math.max(eventLines.length, nameLines.length, 1);
    const rowHeight = Math.max(9, rowLines * 4.5 + 4);

    if (y + rowHeight > pageHeight - 36) {
      doc.addPage();
      y = 18;
      y = drawTableHeader(y);
    }

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    const textY = y + 5.3;
    const age = calculateAge(student.dateOfBirth);
    const formattedDob = formatDobDisplay(student.dateOfBirth);
    const dobText = age !== null ? `${formattedDob} (${age})` : formattedDob;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(String(index + 1), colX.num, textY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(29, 78, 216);
    doc.text(
      student.bibNumber !== undefined ? String(student.bibNumber) : '-',
      colX.bib,
      textY
    );

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(nameLines, colX.name, textY);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(student.studentClass, colX.cls, textY);
    doc.text(dobText, colX.dob, textY);
    doc.text(`${student.gender} · Group-${student.group}`, colX.div, textY);
    doc.text(eventLines, colX.events, textY);

    y += rowHeight;
  });

  // Signatures near bottom of last page
  const sigY = Math.max(y + 18, pageHeight - 30);
  if (sigY > pageHeight - 16) {
    doc.addPage();
  }
  const finalSigY = Math.min(Math.max(y + 20, pageHeight - 28), pageHeight - 20);

  doc.setDrawColor(148, 163, 184);
  doc.line(margin, finalSigY, margin + 62, finalSigY);
  doc.line(pageWidth - margin - 62, finalSigY, pageWidth - margin, finalSigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('School Coach / Principal Signature', margin, finalSigY + 4.5);
  doc.text('Meet Official Verification', pageWidth - margin - 62, finalSigY + 4.5);

  const safeSchool = schoolName
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`${safeSchool || 'School'}_Sports_Entry_${dateStamp}.pdf`);
}

export interface EventSheetPdfOptions {
  eventLabel: string;
  groupFilter: 'All' | GroupDivision;
  schoolFilter: string;
  genderFilter: 'All' | Gender;
  boysEntries: StudentRegistration[];
  girlsEntries: StudentRegistration[];
}

export function generateEventSheetPdf({
  eventLabel,
  groupFilter,
  schoolFilter,
  genderFilter,
  boysEntries,
  girlsEntries,
}: EventSheetPdfOptions): void {
  const divisionsToRender: Array<{
    division: Gender;
    entries: StudentRegistration[];
  }> = [];

  if (genderFilter === 'All' || genderFilter === 'Boys') {
    if (boysEntries.length > 0 || genderFilter === 'Boys') {
      divisionsToRender.push({ division: 'Boys', entries: boysEntries });
    }
  }
  if (genderFilter === 'All' || genderFilter === 'Girls') {
    if (girlsEntries.length > 0 || genderFilter === 'Girls') {
      divisionsToRender.push({ division: 'Girls', entries: girlsEntries });
    }
  }

  if (divisionsToRender.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const topMargin = 6;
  const bottomMargin = 6;
  const signatureReserve = 12;
  const contentWidth = pageWidth - margin * 2; // 190mm

  const groupText =
    groupFilter === 'All' ? 'All Groups (A-E)' : `Group-${groupFilter}`;
  const schoolText = schoolFilter === 'All' ? 'All Schools' : schoolFilter;

  const colX = {
    num: margin + 2,
    bib: margin + 10,
    name: margin + 25,
    school: margin + 78,
    group: margin + 144,
    posBox: margin + 164,
  };
  const posBoxWidth = 24;

  const drawDivisionSection = (
    division: Gender,
    entries: StudentRegistration[],
    isFirstSection: boolean
  ) => {
    if (!isFirstSection) {
      doc.addPage();
    }

    let y = topMargin;

    // Compact Header Band
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 15, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('PANCHAYET LEVEL SPORTS 2026', margin + 4, y + 6.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text(
      'Kumursha Anchal Level Sports · Official Event Judging Sheet',
      margin + 4,
      y + 11.8
    );

    // Division Box on Header Right
    if (division === 'Boys') {
      doc.setFillColor(29, 78, 216);
    } else {
      doc.setFillColor(190, 18, 60);
    }
    doc.rect(pageWidth - margin - 38, y + 2, 34, 11, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('DIVISION', pageWidth - margin - 21, y + 5.8, {
      align: 'center',
    });
    doc.setFontSize(10);
    doc.text(division.toUpperCase(), pageWidth - margin - 21, y + 10.8, {
      align: 'center',
    });

    y += 19.5;

    // Event Title & Filter Subtitle
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${eventLabel} — ${division} Division`, margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Total Candidates: ${entries.length}`,
      pageWidth - margin,
      y,
      { align: 'right' }
    );

    y += 4.2;
    doc.text(`Group: ${groupText}  ·  School: ${schoolText}`, margin, y);

    y += 2.8;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, y, pageWidth - margin, y);
    y += 3.2;

    const drawHeader = (currentY: number): number => {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, currentY, contentWidth, 6.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text('#', colX.num, currentY + 4.4);
      doc.text('BIB No.', colX.bib, currentY + 4.4);
      doc.text('Student Name', colX.name, currentY + 4.4);
      doc.text('School Name', colX.school, currentY + 4.4);
      doc.text('Group', colX.group, currentY + 4.4);
      doc.text('Position', colX.posBox + posBoxWidth / 2, currentY + 4.4, {
        align: 'center',
      });
      return currentY + 6.5;
    };

    y = drawHeader(y);

    // Dynamically compact row metrics when many candidates exist so all fit on 1 page
    const isDenseList = entries.length > 24;
    const isUltraDenseList = entries.length > 32;
    const rowFontSize = isUltraDenseList ? 7 : isDenseList ? 7.5 : 8;
    const baseRowHeight = isUltraDenseList ? 5.6 : isDenseList ? 6.4 : 7.5;
    const lineStep = isUltraDenseList ? 3.2 : isDenseList ? 3.5 : 3.9;
    const rowPadY = isUltraDenseList ? 2.2 : isDenseList ? 2.6 : 3.2;

    if (entries.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `No ${division.toLowerCase()} candidates registered for ${eventLabel} under the current filters.`,
        margin + contentWidth / 2,
        y + 10,
        { align: 'center' }
      );
      y += 18;
    } else {
      entries.forEach((entry, index) => {
        const nameLines = doc.splitTextToSize(entry.studentName.toUpperCase(), 51);
        const schoolLines = doc.splitTextToSize(entry.schoolName.toUpperCase(), 64);
        const rowLines = Math.max(nameLines.length, schoolLines.length, 1);
        const rowHeight = Math.max(
          baseRowHeight,
          rowLines * lineStep + rowPadY
        );

        if (y + rowHeight > pageHeight - bottomMargin - signatureReserve) {
          doc.addPage();
          y = topMargin;
          y = drawHeader(y);
        }

        if (index % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(margin, y, contentWidth, rowHeight, 'F');
        }

        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

        const textY =
          y + (rowLines === 1 ? rowHeight * 0.66 : lineStep + rowPadY * 0.4);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(rowFontSize);
        doc.setTextColor(71, 85, 105);
        doc.text(String(index + 1), colX.num, textY);

        doc.setFont('helvetica', 'bold');
        doc.setTextColor(29, 78, 216);
        doc.text(
          entry.bibNumber !== undefined ? String(entry.bibNumber) : '-',
          colX.bib,
          textY
        );

        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(nameLines, colX.name, textY);

        doc.setFont('helvetica', 'normal');
        doc.setTextColor(51, 65, 85);
        doc.text(schoolLines, colX.school, textY);

        doc.setFont('helvetica', 'bold');
        doc.setTextColor(30, 41, 59);
        doc.text(`Group-${entry.group}`, colX.group, textY);

        // Blank bordered box for Judges to write candidate position
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.3);
        const boxPad = isUltraDenseList ? 0.8 : 1.0;
        doc.rect(
          colX.posBox,
          y + boxPad,
          posBoxWidth,
          rowHeight - boxPad * 2,
          'FD'
        );

        y += rowHeight;
      });
    }

    // Compact Judges' signature footer near bottom margin
    if (y + 11 > pageHeight - bottomMargin) {
      doc.addPage();
      y = topMargin + 8;
    }
    const finalSigY = Math.min(
      Math.max(y + 8, pageHeight - bottomMargin - 6),
      pageHeight - bottomMargin - 5
    );

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(margin, finalSigY, margin + 62, finalSigY);
    doc.line(pageWidth - margin - 62, finalSigY, pageWidth - margin, finalSigY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text("Judges' Signature", margin, finalSigY + 3.8);
    doc.text(
      'Event Convener / Meet Official',
      pageWidth - margin - 62,
      finalSigY + 3.8
    );
  };

  divisionsToRender.forEach((sec, idx) => {
    drawDivisionSection(sec.division, sec.entries, idx === 0);
  });

  const safeEvent = eventLabel
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const genderSuffix = genderFilter === 'All' ? 'Boys_and_Girls' : genderFilter;
  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`${safeEvent || 'Event'}_${genderSuffix}_Sheet_${dateStamp}.pdf`);
}

export interface SchoolWiseFinalListPdfOptions {
  schoolSections: Array<{
    schoolName: string;
    students: StudentRegistration[];
  }>;
  filterSummary?: string;
}

export function generateSchoolWiseFinalListPdf({
  schoolSections,
  filterSummary,
}: SchoolWiseFinalListPdfOptions): void {
  const nonEmptySections = schoolSections.filter((s) => s.students.length > 0);
  if (nonEmptySections.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;

  const colX = {
    num: margin + 2,
    bib: margin + 9,
    name: margin + 23,
    cls: margin + 60,
    dob: margin + 78,
    div: margin + 104,
    events: margin + 130,
  };

  const drawTableHeader = (currentY: number): number => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, currentY, contentWidth, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('#', colX.num, currentY + 5.3);
    doc.text('BIB No.', colX.bib, currentY + 5.3);
    doc.text('Student Name', colX.name, currentY + 5.3);
    doc.text('Class', colX.cls, currentY + 5.3);
    doc.text('DOB (Age)', colX.dob, currentY + 5.3);
    doc.text('Division', colX.div, currentY + 5.3);
    doc.text('Events', colX.events, currentY + 5.3);
    return currentY + 8;
  };

  nonEmptySections.forEach((section, secIndex) => {
    if (secIndex > 0) {
      doc.addPage();
    }

    const { schoolName, students } = section;
    const boysCount = students.filter((s) => s.gender === 'Boys').length;
    const girlsCount = students.filter((s) => s.gender === 'Girls').length;
    const bibNumbers = students
      .map((s) => s.bibNumber)
      .filter((n): n is number => typeof n === 'number');
    const bibRangeText =
      bibNumbers.length > 0
        ? Math.min(...bibNumbers) === Math.max(...bibNumbers)
          ? `BIB No: ${Math.min(...bibNumbers)}`
          : `BIB No: ${Math.min(...bibNumbers)} - ${Math.max(...bibNumbers)}`
        : null;

    let y = 16;

    // Header Band
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 22, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.text('PANCHAYET LEVEL SPORTS 2026', margin + 6, y + 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(
      'Kumursha Anchal Level Sports · School-Wise Final Participant List',
      margin + 6,
      y + 15.5
    );

    doc.setFillColor(29, 78, 216);
    doc.rect(pageWidth - margin - 42, y + 4, 37, 14, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('TOTAL STUDENTS', pageWidth - margin - 23.5, y + 9, {
      align: 'center',
    });
    doc.setFontSize(11);
    doc.text(String(students.length), pageWidth - margin - 23.5, y + 15, {
      align: 'center',
    });

    y += 28;

    // School & Division Metadata
    const schoolNameUpper = schoolName.toUpperCase();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(schoolNameUpper, margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    if (filterSummary) {
      doc.text(filterSummary, pageWidth - margin, y, { align: 'right' });
    }

    y += 5.5;
    doc.text(
      `Division Summary: ${boysCount} Boys  ·  ${girlsCount} Girls${
        bibRangeText ? `  ·  ${bibRangeText}` : ''
      }`,
      margin,
      y
    );

    doc.text(
      `Printed: ${new Date().toLocaleDateString()}`,
      pageWidth - margin,
      y,
      { align: 'right' }
    );

    y += 5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(margin, y, pageWidth - margin, y);
    y += 6;

    y = drawTableHeader(y);

    students.forEach((student, index) => {
      const eventsText = student.events
        .map((ev) => getEventPdfLabel(ev))
        .join(', ');
      const eventLines = doc.splitTextToSize(eventsText, contentWidth - 132);
      const nameLines = doc.splitTextToSize(student.studentName.toUpperCase(), 35);
      const rowLines = Math.max(eventLines.length, nameLines.length, 1);
      const rowHeight = Math.max(9, rowLines * 4.5 + 4);

      if (y + rowHeight > pageHeight - 34) {
        doc.addPage();
        y = 16;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text(`${schoolNameUpper} (contd.)`, margin, y);
        y += 5;
        y = drawTableHeader(y);
      }

      if (index % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, rowHeight, 'F');
      }

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

      const textY = y + 5.3;
      const age = calculateAge(student.dateOfBirth);
      const formattedDob = formatDobDisplay(student.dateOfBirth);
      const dobText = age !== null ? `${formattedDob} (${age})` : formattedDob;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(String(index + 1), colX.num, textY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(29, 78, 216);
      doc.text(
        student.bibNumber !== undefined ? String(student.bibNumber) : '-',
        colX.bib,
        textY
      );

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(nameLines, colX.name, textY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(student.studentClass, colX.cls, textY);
      doc.text(dobText, colX.dob, textY);
      doc.text(`${student.gender} · Group-${student.group}`, colX.div, textY);
      doc.text(eventLines, colX.events, textY);

      y += rowHeight;
    });

    if (y + 24 > pageHeight - 10) {
      doc.addPage();
      y = 20;
    }
    const finalSigY = Math.min(
      Math.max(y + 18, pageHeight - 28),
      pageHeight - 18
    );

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.line(margin, finalSigY, margin + 65, finalSigY);
    doc.line(pageWidth - margin - 65, finalSigY, pageWidth - margin, finalSigY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Head of Institution / Teacher-in-Charge',
      margin,
      finalSigY + 4.5
    );
    doc.text(
      'Meet Official / Verification',
      pageWidth - margin - 65,
      finalSigY + 4.5
    );
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  if (nonEmptySections.length === 1) {
    const safeSchool = nonEmptySections[0].schoolName
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    doc.save(`${safeSchool || 'School'}_Final_List_${dateStamp}.pdf`);
  } else {
    doc.save(`All_Schools_Final_List_${dateStamp}.pdf`);
  }
}

export interface CouponSheetSchoolRow {
  schoolName: string;
  totalStudents: number;
}

export function generateCouponDistributionSheetPdf(
  schoolRows: CouponSheetSchoolRow[]
): void {
  if (schoolRows.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 10;
  const topMargin = 8;
  const bottomMargin = 8;
  const contentWidth = pageWidth - margin * 2; // 190mm

  const totalStudentsAll = schoolRows.reduce(
    (sum, r) => sum + r.totalStudents,
    0
  );

  // Column layout: # | School Name | Total Students | Tiffin Coupons | Meal Coupons
  const colX = {
    num: margin,
    school: margin + 10,
    students: margin + 96,
    tiffin: margin + 122,
    meal: margin + 156,
    end: margin + contentWidth,
  };
  const colW = {
    num: colX.school - colX.num,
    school: colX.students - colX.school,
    students: colX.tiffin - colX.students,
    tiffin: colX.meal - colX.tiffin,
    meal: colX.end - colX.meal,
  };

  let y = topMargin;

  // Header Band
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 18, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text('PANCHAYET LEVEL SPORTS 2026', margin + 5, y + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'Kumursha Anchal Level Sports · Tiffin & Meal Coupon Issue Sheet',
    margin + 5,
    y + 13.5
  );

  // Date Box on Header Right
  doc.setFillColor(29, 78, 216);
  doc.rect(pageWidth - margin - 45, y + 2.5, 41, 13, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('SPORTS DAY', pageWidth - margin - 24.5, y + 6.8, {
    align: 'center',
  });
  doc.setFontSize(9);
  doc.text('2nd December 2026', pageWidth - margin - 24.5, y + 12.2, {
    align: 'center',
  });

  y += 22.5;

  // Subtitle Metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    'School-Wise Student Strength & Tiffin / Meal Coupon Record',
    margin,
    y
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Total Schools: ${schoolRows.length}  ·  Total Students: ${totalStudentsAll}`,
    pageWidth - margin,
    y,
    { align: 'right' }
  );

  y += 3.5;

  const drawTableHeader = (currentY: number): number => {
    const headerH = 9;
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.35);
    doc.rect(margin, currentY, contentWidth, headerH, 'FD');

    // Vertical column dividers
    doc.line(colX.school, currentY, colX.school, currentY + headerH);
    doc.line(colX.students, currentY, colX.students, currentY + headerH);
    doc.line(colX.tiffin, currentY, colX.tiffin, currentY + headerH);
    doc.line(colX.meal, currentY, colX.meal, currentY + headerH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text('#', colX.num + colW.num / 2, currentY + 5.8, {
      align: 'center',
    });
    doc.text('School Name', colX.school + 2.5, currentY + 5.8);
    doc.text(
      'Total Students',
      colX.students + colW.students / 2,
      currentY + 5.8,
      { align: 'center' }
    );
    doc.text('Tiffin Coupons', colX.tiffin + colW.tiffin / 2, currentY + 5.8, {
      align: 'center',
    });
    doc.text('Meal Coupons', colX.meal + colW.meal / 2, currentY + 5.8, {
      align: 'center',
    });
    return currentY + headerH;
  };

  y = drawTableHeader(y);

  // Adaptive row height so typical ~22 schools fit comfortably on 1 A4 page
  const isDense = schoolRows.length > 24;
  const baseRowHeight = isDense ? 7.6 : 9.2;
  const rowFontSize = isDense ? 8 : 8.5;

  schoolRows.forEach((row, idx) => {
    const schoolLines = doc.splitTextToSize(
      row.schoolName.toUpperCase(),
      colW.school - 5
    );
    const rowHeight = Math.max(baseRowHeight, schoolLines.length * 4 + 4);

    if (y + rowHeight > pageHeight - bottomMargin - 20) {
      doc.addPage();
      y = topMargin;
      y = drawTableHeader(y);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    // Outer & inner grid borders so Tiffin & Meal Coupon cells are crisp writable boxes
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.28);
    doc.rect(margin, y, contentWidth, rowHeight);
    doc.line(colX.school, y, colX.school, y + rowHeight);
    doc.line(colX.students, y, colX.students, y + rowHeight);
    doc.line(colX.tiffin, y, colX.tiffin, y + rowHeight);
    doc.line(colX.meal, y, colX.meal, y + rowHeight);

    const textY =
      schoolLines.length === 1 ? y + rowHeight * 0.64 : y + 4.8;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(rowFontSize);
    doc.setTextColor(71, 85, 105);
    doc.text(String(idx + 1), colX.num + colW.num / 2, textY, {
      align: 'center',
    });

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(schoolLines, colX.school + 2.5, textY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(rowFontSize + 0.5);
    doc.setTextColor(29, 78, 216);
    doc.text(
      String(row.totalStudents),
      colX.students + colW.students / 2,
      textY,
      { align: 'center' }
    );

    y += rowHeight;
  });

  // Grand Total row
  const totalRowH = 9;
  if (y + totalRowH + 16 > pageHeight - bottomMargin) {
    doc.addPage();
    y = topMargin;
  }

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.rect(margin, y, contentWidth, totalRowH, 'FD');
  doc.line(colX.students, y, colX.students, y + totalRowH);
  doc.line(colX.tiffin, y, colX.tiffin, y + totalRowH);
  doc.line(colX.meal, y, colX.meal, y + totalRowH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('GRAND TOTAL (ALL SCHOOLS)', colX.school + 2.5, y + 5.8);
  doc.setFontSize(9.5);
  doc.setTextColor(29, 78, 216);
  doc.text(
    String(totalStudentsAll),
    colX.students + colW.students / 2,
    y + 5.9,
    { align: 'center' }
  );

  y += totalRowH;

  // Signatures near bottom
  const finalSigY = Math.min(
    Math.max(y + 13, pageHeight - bottomMargin - 7),
    pageHeight - bottomMargin - 5
  );

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(margin, finalSigY, margin + 62, finalSigY);
  doc.line(pageWidth - margin - 62, finalSigY, pageWidth - margin, finalSigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Coupon Distribution In-Charge', margin, finalSigY + 4);
  doc.text(
    'Meet Convener / Verification',
    pageWidth - margin - 62,
    finalSigY + 4
  );

  doc.save('Sports_Day_02_Dec_2026_Tiffin_Meal_Coupon_Sheet.pdf');
}

export interface EventResultPdfRow {
  position: ResultPosition;
  eventLabel: string;
  bibNumber: number;
  studentName: string;
  schoolName: string;
  dateOfBirth: string;
  gender: Gender;
  group: GroupDivision;
}

export interface EventResultsPdfOptions {
  rows: EventResultPdfRow[];
  filterSummary?: string;
}

export function generateEventResultsPdf({
  rows,
  filterSummary,
}: EventResultsPdfOptions): void {
  if (rows.length === 0) return;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const margin = 12;
  const topMargin = 10;
  const bottomMargin = 10;
  const contentWidth = pageWidth - margin * 2; // 273mm

  let y = topMargin;

  // Header Band
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 18, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('PANCHAYET LEVEL SPORTS 2026', margin + 5, y + 7.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    'Kumursha Anchal Level Sports · Official Event Winners & Results Sheet',
    margin + 5,
    y + 13.5
  );

  doc.setFillColor(29, 78, 216);
  doc.rect(pageWidth - margin - 42, y + 2.5, 38, 13, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('SAVED RESULTS', pageWidth - margin - 23, y + 6.5, {
    align: 'center',
  });
  doc.setFontSize(11);
  doc.text(String(rows.length), pageWidth - margin - 23, y + 12.2, {
    align: 'center',
  });

  y += 23;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    filterSummary || 'All Events · All Groups · First & Second Positions',
    margin,
    y
  );
  doc.text(
    `Generated: ${new Date().toLocaleDateString()}`,
    pageWidth - margin,
    y,
    { align: 'right' }
  );

  y += 3.5;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 3.5;

  const colX = {
    num: margin + 2,
    event: margin + 10,
    div: margin + 58,
    pos: margin + 90,
    bib: margin + 110,
    name: margin + 128,
    school: margin + 182,
    dob: margin + 247,
  };

  const drawHeader = (currentY: number): number => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, currentY, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('#', colX.num, currentY + 5);
    doc.text('Event Name', colX.event, currentY + 5);
    doc.text('Division / Group', colX.div, currentY + 5);
    doc.text('Position', colX.pos, currentY + 5);
    doc.text('BIB No.', colX.bib, currentY + 5);
    doc.text('Participant Name', colX.name, currentY + 5);
    doc.text('School Name', colX.school, currentY + 5);
    doc.text('Date of Birth', colX.dob, currentY + 5);
    return currentY + 7.5;
  };

  y = drawHeader(y);

  rows.forEach((row, idx) => {
    const eventLines = doc.splitTextToSize(row.eventLabel, 45);
    const nameLines = doc.splitTextToSize(row.studentName.toUpperCase(), 51);
    const schoolLines = doc.splitTextToSize(row.schoolName.toUpperCase(), 62);
    const rowLines = Math.max(
      eventLines.length,
      nameLines.length,
      schoolLines.length,
      1
    );
    const rowHeight = Math.max(8, rowLines * 4 + 3.6);

    if (y + rowHeight > pageHeight - bottomMargin - 16) {
      doc.addPage();
      y = topMargin;
      y = drawHeader(y);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

    const textY = y + (rowLines === 1 ? rowHeight * 0.65 : 4.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(String(idx + 1), colX.num, textY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(eventLines, colX.event, textY);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(`${row.gender} · Group-${row.group}`, colX.div, textY);

    doc.setFont('helvetica', 'bold');
    if (row.position === 'First') {
      doc.setTextColor(180, 83, 9);
    } else {
      doc.setTextColor(51, 65, 85);
    }
    doc.text(row.position, colX.pos, textY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(29, 78, 216);
    doc.text(String(row.bibNumber), colX.bib, textY);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(nameLines, colX.name, textY);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(schoolLines, colX.school, textY);

    doc.text(formatDobDisplay(row.dateOfBirth), colX.dob, textY);

    y += rowHeight;
  });

  const finalSigY = Math.min(
    Math.max(y + 14, pageHeight - bottomMargin - 7),
    pageHeight - bottomMargin - 5
  );
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(margin, finalSigY, margin + 62, finalSigY);
  doc.line(pageWidth - margin - 62, finalSigY, pageWidth - margin, finalSigY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Result Tabulation In-Charge', margin, finalSigY + 4);
  doc.text(
    'Meet Convener / Verification',
    pageWidth - margin - 62,
    finalSigY + 4
  );

  const dateStamp = new Date().toISOString().slice(0, 10);
  doc.save(`Panchayet_Sports_2026_Event_Results_${dateStamp}.pdf`);
}

export interface SchoolWiseWinnerEntry {
  eventLabel: string;
  pdfEventLabel?: string;
  position: ResultPosition;
}

export interface SchoolWiseWinnerStudent {
  bibNumber: number;
  studentName: string;
  studentClass?: string;
  dateOfBirth: string;
  gender: Gender;
  group: GroupDivision;
  wins: SchoolWiseWinnerEntry[];
}

export interface SchoolWiseWinnersPdfOptions {
  schoolSections: Array<{
    schoolName: string;
    winners: SchoolWiseWinnerStudent[];
  }>;
  filterSummary?: string;
}

export function generateSchoolWiseWinnersPdf({
  schoolSections,
  filterSummary,
}: SchoolWiseWinnersPdfOptions): void {
  const nonEmptySections = schoolSections.filter((s) => s.winners.length > 0);
  if (nonEmptySections.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 12;
  const contentWidth = pageWidth - margin * 2; // 186mm

  const colX = {
    num: margin + 2,
    bib: margin + 10,
    name: margin + 25,
    dob: margin + 68,
    div: margin + 94,
    wins: margin + 122,
  };
  const nameColWidth = 41;
  const winsColWidth = contentWidth - 124; // 62mm

  const drawTableHeader = (currentY: number): number => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, currentY, contentWidth, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text('#', colX.num, currentY + 5.3);
    doc.text('BIB No.', colX.bib, currentY + 5.3);
    doc.text('Winner Name', colX.name, currentY + 5.3);
    doc.text('DOB', colX.dob, currentY + 5.3);
    doc.text('Division', colX.div, currentY + 5.3);
    doc.text('Won Events & Position', colX.wins, currentY + 5.3);
    return currentY + 8;
  };

  nonEmptySections.forEach((section, secIndex) => {
    if (secIndex > 0) {
      doc.addPage();
    }

    const { schoolName, winners } = section;
    let firstCount = 0;
    let secondCount = 0;
    for (const w of winners) {
      for (const win of w.wins) {
        if (win.position === 'First') firstCount += 1;
        else secondCount += 1;
      }
    }
    const totalPositions = firstCount + secondCount;

    let y = 14;

    // Header Band
    doc.setFillColor(15, 23, 42);
    doc.rect(margin, y, contentWidth, 21, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('PANCHAYET LEVEL SPORTS 2026', margin + 5, y + 8.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      'Kumursha Anchal Level Sports · School-Wise Winner Students List',
      margin + 5,
      y + 15
    );

    doc.setFillColor(29, 78, 216);
    doc.rect(pageWidth - margin - 41, y + 3.5, 37, 14, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('WINNERS', pageWidth - margin - 22.5, y + 8.5, {
      align: 'center',
    });
    doc.setFontSize(11);
    doc.text(String(winners.length), pageWidth - margin - 22.5, y + 14.5, {
      align: 'center',
    });

    y += 27;

    // School & Medal Summary
    const schoolNameUpper = schoolName.toUpperCase();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(schoolNameUpper, margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    if (filterSummary) {
      doc.text(filterSummary, pageWidth - margin, y, { align: 'right' });
    }

    y += 5.5;
    doc.text(
      `Winning Students: ${winners.length}  ·  Total Prizes: ${totalPositions} (${firstCount} First, ${secondCount} Second)`,
      margin,
      y
    );

    doc.text(
      `Printed: ${new Date().toLocaleDateString()}`,
      pageWidth - margin,
      y,
      { align: 'right' }
    );

    y += 4.5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5.5;

    y = drawTableHeader(y);

    winners.forEach((winner, index) => {
      const nameLines = doc.splitTextToSize(
        winner.studentName.toUpperCase(),
        nameColWidth
      );
      const winLines: string[] = [];
      for (const win of winner.wins) {
        const wrapped = doc.splitTextToSize(
          `${win.pdfEventLabel ?? win.eventLabel} (${win.position})`,
          winsColWidth
        );
        winLines.push(...wrapped);
      }
      const rowLines = Math.max(nameLines.length, winLines.length, 1);
      const rowHeight = Math.max(9, rowLines * 4.4 + 3.8);

      if (y + rowHeight > pageHeight - 32) {
        doc.addPage();
        y = 14;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text(`${schoolNameUpper} — Winners (contd.)`, margin, y);
        y += 5;
        y = drawTableHeader(y);
      }

      if (index % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, rowHeight, 'F');
      }

      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);

      const textY = y + 5.3;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      doc.text(String(index + 1), colX.num, textY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(29, 78, 216);
      doc.text(String(winner.bibNumber), colX.bib, textY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(nameLines, colX.name, textY);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(formatDobDisplay(winner.dateOfBirth), colX.dob, textY);
      doc.text(`${winner.gender} · Group-${winner.group}`, colX.div, textY);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(winLines, colX.wins, textY);

      y += rowHeight;
    });

    if (y + 24 > pageHeight - 10) {
      doc.addPage();
      y = 20;
    }
    const finalSigY = Math.min(
      Math.max(y + 18, pageHeight - 28),
      pageHeight - 18
    );

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.line(margin, finalSigY, margin + 65, finalSigY);
    doc.line(pageWidth - margin - 65, finalSigY, pageWidth - margin, finalSigY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('School Representative Signature', margin, finalSigY + 4.5);
    doc.text(
      'Meet Convener / Prize Verification',
      pageWidth - margin - 65,
      finalSigY + 4.5
    );
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  if (nonEmptySections.length === 1) {
    const safeSchool = nonEmptySections[0].schoolName
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    doc.save(`${safeSchool || 'School'}_Winners_List_${dateStamp}.pdf`);
  } else {
    doc.save(`School_Wise_Winners_List_2026_${dateStamp}.pdf`);
  }
}



