import { CheckCircle2, Download, Plus, Printer } from 'lucide-react';
import { StudentRegistration, formatGroupLabel } from '../types/sports';
import { calculateAge, formatDobDisplay, getEventLabel } from '../utils/storage';

interface PrintableReceiptProps {
  students: StudentRegistration[];
  onDownloadPdf: () => void;
  onPrintPdf: () => void;
  onRegisterAnother: () => void;
}

export function PrintableReceipt({
  students,
  onDownloadPdf,
  onPrintPdf,
  onRegisterAnother,
}: PrintableReceiptProps) {
  if (students.length === 0) return null;

  const schoolName = students[0].schoolName;
  const submittedAt = new Date(students[0].createdAt).toLocaleString();
  const boysCount = students.filter((s) => s.gender === 'Boys').length;
  const girlsCount = students.filter((s) => s.gender === 'Girls').length;
  const bibNumbers = students
    .map((s) => s.bibNumber)
    .filter((n): n is number => typeof n === 'number');
  const bibRangeLabel =
    bibNumbers.length > 0
      ? Math.min(...bibNumbers) === Math.max(...bibNumbers)
        ? String(Math.min(...bibNumbers))
        : `${Math.min(...bibNumbers)} – ${Math.max(...bibNumbers)}`
      : null;

  return (
    <section
      aria-labelledby="receipt-heading"
      className="mx-auto max-w-4xl space-y-5"
    >
      {/* Action Bar (hidden when printing) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700"
            aria-hidden="true"
          />
          <div>
            <h2
              id="receipt-heading"
              className="font-display text-base font-semibold text-slate-900"
            >
              Submission Confirmed &amp; Printable PDF Ready
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Saved {students.length}{' '}
              {students.length === 1 ? 'student' : 'students'} to the Sports 2026 central registry. Download or print your official confirmation below.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={onPrintPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Print / Save PDF</span>
          </button>

          <button
            type="button"
            onClick={onRegisterAnother}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Submission</span>
          </button>
        </div>
      </div>

      {/* Printable Official Entry Slip */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white print:rounded-none print:border-slate-300">
        {/* Slip Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 px-6 py-5 text-white print:bg-slate-900">
          <div>
            <div className="font-display text-lg font-bold tracking-tight">
              Panchayet Level Sports 2026
            </div>
            <p className="mt-0.5 text-xs text-slate-300">
              Kumursha Anchal Level Sports · Sports Data Entry Receipt
            </p>
          </div>

          <div className="rounded-lg bg-blue-700 px-4 py-2 text-right">
            <div className="text-[11px] font-medium text-blue-100">
              Students Entered
            </div>
            <div className="font-mono text-lg font-bold tabular-nums">
              {students.length}
            </div>
          </div>
        </div>

        {/* School & Submission Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-y-1">
            <span className="text-slate-500">School:&nbsp;</span>
            <span className="font-semibold text-slate-900">{schoolName}</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-slate-700 tabular-nums">
              {boysCount} Boys · {girlsCount} Girls
            </span>
            {bibRangeLabel && (
              <>
                <span className="mx-2 text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center rounded bg-blue-100 px-2 py-0.5 font-mono text-xs font-bold text-blue-900 tabular-nums">
                  BIB No: {bibRangeLabel}
                </span>
              </>
            )}
          </div>
          <span className="font-mono text-slate-600 tabular-nums">
            Submitted: {submittedAt}
          </span>
        </div>

        {/* Submitted Students Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-xs font-semibold text-slate-600">
                <th scope="col" className="py-3 pl-6 pr-3 whitespace-nowrap">
                  #
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  BIB No.
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  Student Name
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  Class
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  Date of Birth
                </th>
                <th scope="col" className="px-3 py-3 whitespace-nowrap">
                  Division
                </th>
                <th scope="col" className="py-3 pl-3 pr-6 whitespace-nowrap">
                  Events (Max 2)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {students.map((student, idx) => {
                const age = calculateAge(student.dateOfBirth);
                return (
                  <tr key={student.id}>
                    <td className="py-3.5 pl-6 pr-3 align-top font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3.5 align-top whitespace-nowrap">
                      <span className="inline-flex items-center rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-900 tabular-nums">
                        {student.bibNumber ?? '—'}
                      </span>
                    </td>
                    <td className="px-3 py-3.5 align-top font-semibold text-slate-900">
                      {student.studentName}
                    </td>
                    <td className="px-3 py-3.5 align-top text-xs text-slate-700 whitespace-nowrap">
                      {student.studentClass}
                    </td>
                    <td className="px-3 py-3.5 align-top font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDobDisplay(student.dateOfBirth)}
                      {age !== null && (
                        <span className="ml-1.5 font-sans text-slate-500">
                          ({age} yrs)
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 align-top text-xs font-medium text-slate-800 whitespace-nowrap">
                      {student.gender}
                      <span className="mx-1.5 text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      {formatGroupLabel(student.group)}
                    </td>
                    <td className="py-3.5 pl-3 pr-6 align-top text-xs text-slate-800">
                      <div className="space-y-0.5">
                        {student.events.map((evId, evIdx) => (
                          <div key={evId} className="whitespace-nowrap">
                            <span className="mr-1.5 font-mono text-[11px] text-slate-400 tabular-nums">
                              {evIdx + 1}.
                            </span>
                            <span>{getEventLabel(evId)}</span>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Signature Footer */}
        <div className="grid grid-cols-1 gap-8 border-t border-slate-200 px-6 py-8 sm:grid-cols-2">
          <div>
            <div className="h-8 border-b border-slate-300" />
            <p className="mt-2 text-xs text-slate-500">
              School Coach / Principal Signature
            </p>
          </div>
          <div>
            <div className="h-8 border-b border-slate-300" />
            <p className="mt-2 text-xs text-slate-500">
              Meet Official Verification
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
