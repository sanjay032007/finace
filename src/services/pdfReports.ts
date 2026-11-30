import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  BorrowerRecord,
  buildIsoDate,
  calculateBorrowerSummary,
  calculateMonthEndSummary,
  evaluateBorrowerDayCell,
  getBorrowerLoans,
  getMonthDaysArray,
} from '../utils/financeLogic';

type DocWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY: number;
  };
};

/**
 * Sanitizes text for standard jsPDF WinAnsi fonts so Unicode symbols
 * (such as ₹ or →) never render as garbled glyphs in generated PDFs.
 */
export function sanitizePdfText(value: string): string {
  return value
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/\u2192/g, ' to ')
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u00B7/g, '|')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatPdfCurrency(amount: number): string {
  return `Rs. ${Math.round(amount).toLocaleString('en-IN')}`;
}

function buildSafeFilenamePart(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'Borrower'
  );
}

function drawPageFooters(doc: jsPDF, leftLabel: string): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(12, pageHeight - 10, pageWidth - 12, pageHeight - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(leftLabel), 12, pageHeight - 6);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - 12, pageHeight - 6, { align: 'right' });
  }
}

/**
 * Generates and downloads a cleanly aligned A4 Portrait PDF statement for a single borrower
 * for the selected month and year.
 */
export function buildSingleBorrowerMonthlyPdfDoc(
  borrower: BorrowerRecord,
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as DocWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2; // 186mm

  const days = getMonthDaysArray(year, month1Indexed);
  const monthDate = new Date(Date.UTC(year, month1Indexed - 1, 1));
  const monthShort = monthDate.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const monthLong = monthDate.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  const monthStartStr = buildIsoDate(year, month1Indexed, 1);
  const monthEndStr = buildIsoDate(year, month1Indexed, days.length);

  const summary = calculateBorrowerSummary(borrower, year, month1Indexed, referenceTodayStr);
  const monthEnd = calculateMonthEndSummary(borrower, year, month1Indexed);
  const loans = getBorrowerLoans(borrower);
  const clearedSet = new Set(summary.clearedMissedDates);

  // 1. Top Header Banner
  doc.setFillColor(6, 95, 70); // emerald-800
  doc.rect(marginX, 9, contentWidth, 17.5, 'F');

  doc.setTextColor(209, 250, 229); // emerald-100
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('CENTURION 100-DAY DAILY FINANCE LEDGER', marginX + 4, 14);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`Monthly Statement - ${monthLong} ${year}`, marginX + 4, 20.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(236, 253, 245);
  doc.text(`Period: ${monthStartStr} to ${monthEndStr}`, pageWidth - marginX - 4, 14.8, {
    align: 'right',
  });
  doc.text(`As Of Date: ${referenceTodayStr}`, pageWidth - marginX - 4, 20.6, {
    align: 'right',
  });

  // 2. Borrower Details Box
  let cursorY = 29;
  const profileHeight = borrower.notes ? 19 : 14.5;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, cursorY, contentWidth, profileHeight, 1.5, 1.5, 'FD');

  const leftColLabelX = marginX + 4;
  const leftColValX = marginX + 34;
  const rightColLabelX = marginX + 102;
  const rightColValX = marginX + 134;

  doc.setFontSize(8.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Borrower Name:', leftColLabelX, cursorY + 5.2);
  doc.text('Phone Number:', leftColLabelX, cursorY + 10.4);
  if (borrower.notes) {
    doc.text('Account Note:', leftColLabelX, cursorY + 15.6);
  }

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(borrower.name), leftColValX, cursorY + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.text(sanitizePdfText(borrower.phone), leftColValX, cursorY + 10.4);
  if (borrower.notes) {
    doc.text(sanitizePdfText(borrower.notes).slice(0, 42), leftColValX, cursorY + 15.6);
  }

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('Schedule Dates:', rightColLabelX, cursorY + 5.2);
  doc.text('Current Quota:', rightColLabelX, cursorY + 10.4);
  if (borrower.notes) {
    doc.text('Loans Count:', rightColLabelX, cursorY + 15.6);
  }

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${summary.startDate} to ${summary.endDate} (${summary.totalCycleDays}d)`,
    rightColValX,
    cursorY + 5.2
  );
  doc.text(
    `${formatPdfCurrency(summary.dailyInstallment)}/day (${loans.length} ${
      loans.length === 1 ? 'loan' : 'loans'
    })`,
    rightColValX,
    cursorY + 10.4
  );
  if (borrower.notes) {
    doc.text(`${loans.length} active loan tranche(s)`, rightColValX, cursorY + 15.6);
  }

  cursorY += profileHeight + 2.8;

  // 3. 5-Box Financial Summary Strip (exact equal widths across 186mm)
  const kpiCards = [
    {
      label: 'Total Taken',
      value: formatPdfCurrency(summary.totalAmountTaken),
      sub: `${monthShort} Active: ${formatPdfCurrency(monthEnd.takenThroughMonthEnd)}`,
      valueColor: [15, 23, 42] as [number, number, number],
    },
    {
      label: `${monthShort} Collected`,
      value: formatPdfCurrency(summary.totalPaidInMonth),
      sub: `All-Time: ${formatPdfCurrency(summary.totalPaidAllTime)}`,
      valueColor: [4, 120, 87] as [number, number, number],
    },
    {
      label: 'Should Receive',
      value: formatPdfCurrency(summary.expectedTillToday),
      sub: `Till ${referenceTodayStr}`,
      valueColor: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'Pending Due',
      value: summary.netDueAmount > 0 ? formatPdfCurrency(summary.netDueAmount) : 'Rs. 0',
      sub:
        summary.netDueAmount > 0
          ? `${summary.effectiveDueDays}d behind`
          : summary.advancePaidAmount > 0
          ? `+${formatPdfCurrency(summary.advancePaidAmount)} adv`
          : 'Cleared',
      valueColor:
        summary.netDueAmount > 0
          ? ([185, 28, 28] as [number, number, number])
          : ([4, 120, 87] as [number, number, number]),
    },
    {
      label: 'Remaining (Total)',
      value: formatPdfCurrency(summary.remainingBalance),
      sub: `${monthShort} Close: ${formatPdfCurrency(monthEnd.closingBalanceAtMonthEnd)}`,
      valueColor: [15, 23, 42] as [number, number, number],
    },
  ];

  const cardGap = 2;
  const cardWidth = (contentWidth - cardGap * (kpiCards.length - 1)) / kpiCards.length;
  const cardHeight = 14.5;

  kpiCards.forEach((card, idx) => {
    const x = marginX + idx * (cardWidth + cardGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, cursorY, cardWidth, cardHeight, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 2.4, cursorY + 4.0);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...card.valueColor);
    doc.text(card.value, x + 2.4, cursorY + 9.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(card.sub, x + 2.4, cursorY + 12.7);
  });

  cursorY += cardHeight + 3.2;

  // 4. Loans Taken on This Account Table (always shown for full transparency, especially repeat loans)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Loans on This Account (${loans.length})`, marginX, cursorY + 2.2);
  cursorY += 3.4;

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    tableWidth: contentWidth,
    head: [['Loan', 'Amount Taken', 'Daily Quota', 'Start Date', 'End Date', 'Note']],
    body: loans.map((loan) => [
      sanitizePdfText(loan.label),
      formatPdfCurrency(loan.amount),
      `${formatPdfCurrency(loan.dailyInstallment)}/d`,
      loan.startDate,
      loan.endDate,
      loan.note ? sanitizePdfText(loan.note) : '-',
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: { top: 1.2, right: 2, bottom: 1.2, left: 2 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [51, 65, 85],
      fontStyle: 'bold',
      fontSize: 7.1,
    },
    columnStyles: {
      0: { cellWidth: 26, fontStyle: 'bold', halign: 'left' },
      1: { cellWidth: 28, halign: 'right', fontStyle: 'bold' },
      2: { cellWidth: 24, halign: 'right' },
      3: { cellWidth: 24, halign: 'center' },
      4: { cellWidth: 24, halign: 'center' },
      5: { cellWidth: 60, halign: 'left' },
    },
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 10) + 3.4;

  // 5. Day-by-Day Monthly Payments Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(`Day-by-Day Payments - ${monthLong} ${year} (${days.length} Days)`, marginX, cursorY + 2);
  cursorY += 3.2;

  let monthExpectedTotal = 0;
  let monthReceivedTotal = 0;
  let monthTopUpTotal = 0;
  let monthUnpaidDueCount = 0;

  const dayRows: string[][] = [];
  const dayStatuses: string[] = [];

  for (const day of days) {
    const dateStr = buildIsoDate(year, month1Indexed, day);
    const cell = evaluateBorrowerDayCell(borrower, dateStr, referenceTodayStr, clearedSet);
    const weekday = new Date(Date.UTC(year, month1Indexed - 1, day)).toLocaleString('en-US', {
      weekday: 'short',
      timeZone: 'UTC',
    });

    let statusText = 'Outside';
    if (cell.status === 'PAID') {
      statusText = cell.amountPaid > cell.expectedAmount ? 'Paid (Catch-Up)' : 'Paid';
    } else if (cell.status === 'CLEARED_BY_CATCHUP') {
      statusText = 'Cleared (Catch-Up)';
    } else if (cell.status === 'PARTIAL') {
      statusText = `Partial (${formatPdfCurrency(Math.max(0, cell.expectedAmount - cell.amountPaid))} left)`;
      monthUnpaidDueCount++;
    } else if (cell.status === 'MISSED_DUE') {
      statusText = 'DUE';
      monthUnpaidDueCount++;
    } else if (cell.status === 'UPCOMING') {
      statusText = 'Upcoming';
    }

    const quotaVal = cell.status === 'OUTSIDE_WINDOW' ? 0 : cell.expectedAmount;
    const topUpVal = cell.topUpAmountOnDay || 0;

    monthExpectedTotal += quotaVal;
    monthReceivedTotal += cell.amountPaid;
    monthTopUpTotal += topUpVal;

    dayStatuses.push(cell.status);
    dayRows.push([
      dateStr,
      `${String(day).padStart(2, '0')} ${monthShort} (${weekday})`,
      cell.cycleDayNumber !== null ? `D${cell.cycleDayNumber}/${summary.totalCycleDays}` : '-',
      quotaVal > 0 ? formatPdfCurrency(quotaVal) : '-',
      cell.amountPaid > 0 ? formatPdfCurrency(cell.amountPaid) : '-',
      statusText,
      topUpVal > 0 ? `+${formatPdfCurrency(topUpVal)}` : '-',
      cell.paymentNote ? sanitizePdfText(cell.paymentNote) : '-',
    ]);
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 14 },
    tableWidth: contentWidth,
    head: [
      [
        'Date',
        'Day',
        'Cycle',
        'Daily Quota',
        'Received',
        'Status',
        'Took Again',
        'Payment Note / Mode',
      ],
    ],
    body: dayRows,
    foot: [
      [
        'TOTAL',
        `${days.length} Days`,
        `${monthUnpaidDueCount} due`,
        formatPdfCurrency(monthExpectedTotal),
        formatPdfCurrency(monthReceivedTotal),
        monthEnd.dueAtMonthEnd > 0
          ? `Due: ${formatPdfCurrency(monthEnd.dueAtMonthEnd)}`
          : 'Month Cleared',
        monthTopUpTotal > 0 ? `+${formatPdfCurrency(monthTopUpTotal)}` : '-',
        '',
      ],
    ],
    showFoot: 'lastPage',
    styles: {
      font: 'helvetica',
      fontSize: 7.0,
      cellPadding: { top: 0.95, right: 1.8, bottom: 0.95, left: 1.8 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.0,
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.0,
      lineColor: [148, 163, 184],
      lineWidth: 0.3,
    },
    alternateRowStyles: {
      fillColor: [250, 252, 254],
    },
    columnStyles: {
      0: { cellWidth: 21, halign: 'center' },
      1: { cellWidth: 23, halign: 'left' },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 21, halign: 'right' },
      4: { cellWidth: 21, halign: 'right', fontStyle: 'bold' },
      5: { cellWidth: 27, halign: 'center' },
      6: { cellWidth: 21, halign: 'right' },
      7: { cellWidth: 36, halign: 'left' },
    },
    didParseCell: (data) => {
      if (data.section === 'head') {
        if (data.column.index === 1 || data.column.index === 7) data.cell.styles.halign = 'left';
        if (data.column.index === 3 || data.column.index === 4 || data.column.index === 6) {
          data.cell.styles.halign = 'right';
        }
      }
      if (data.section === 'foot') {
        if (data.column.index === 0 || data.column.index === 1 || data.column.index === 7) {
          data.cell.styles.halign = 'left';
        } else if (data.column.index === 2 || data.column.index === 5) {
          data.cell.styles.halign = 'center';
        } else {
          data.cell.styles.halign = 'right';
        }
      }
      if (data.section === 'body') {
        const rowStatus = dayStatuses[data.row.index];
        // Highlight repeat loan cell
        if (data.column.index === 6 && String(data.cell.raw).startsWith('+')) {
          data.cell.styles.fillColor = [254, 243, 199];
          data.cell.styles.textColor = [146, 64, 14];
          data.cell.styles.fontStyle = 'bold';
        }
        // Color-code Status column cleanly
        if (data.column.index === 5) {
          if (rowStatus === 'PAID') {
            data.cell.styles.textColor = [4, 120, 87];
            data.cell.styles.fontStyle = 'bold';
          } else if (rowStatus === 'CLEARED_BY_CATCHUP') {
            data.cell.styles.textColor = [15, 118, 110];
            data.cell.styles.fontStyle = 'bold';
          } else if (rowStatus === 'MISSED_DUE') {
            data.cell.styles.fillColor = [254, 242, 242];
            data.cell.styles.textColor = [185, 28, 28];
            data.cell.styles.fontStyle = 'bold';
          } else if (rowStatus === 'PARTIAL') {
            data.cell.styles.fillColor = [255, 251, 235];
            data.cell.styles.textColor = [180, 83, 9];
            data.cell.styles.fontStyle = 'bold';
          } else {
            data.cell.styles.textColor = [148, 163, 184];
          }
        }
        // Subtle green tint on received amount when paid
        if (data.column.index === 4 && String(data.cell.raw) !== '-') {
          data.cell.styles.textColor = [4, 120, 87];
        }
        // Blue tint for payment note text
        if (data.column.index === 7 && String(data.cell.raw) !== '-') {
          data.cell.styles.textColor = [30, 64, 175];
        }
      }
    },
  });

  // 6. Uncleared Pending Due Dates Callout Box (if any)
  if (summary.missedDueDates.length > 0) {
    let boxY = (doc.lastAutoTable?.finalY ?? 240) + 4;
    const dueListText = summary.missedDueDates.join(', ');
    const wrappedLines = doc.splitTextToSize(dueListText, contentWidth - 8);
    const boxHeight = 8 + wrappedLines.length * 3.8;
    const pageHeight = doc.internal.pageSize.getHeight();

    if (boxY + boxHeight > pageHeight - 14) {
      doc.addPage();
      boxY = 14;
    }

    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(252, 165, 165);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, boxY, contentWidth, boxHeight, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(185, 28, 28);
    doc.text(
      `Uncleared Pending Due Dates Up To ${referenceTodayStr} (${summary.missedDueDates.length} dates | Net Due: ${formatPdfCurrency(summary.netDueAmount)}):`,
      marginX + 3.5,
      boxY + 4.8
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(127, 29, 29);
    doc.text(wrappedLines, marginX + 3.5, boxY + 9);
  }

  drawPageFooters(
    doc,
    `Centurion Daily Finance | ${borrower.name} (${borrower.phone}) | ${monthLong} ${year} Statement`
  );

  const safeName = buildSafeFilenamePart(borrower.name);
  const filename = `${safeName}-${monthShort}-${year}-Monthly-Report.pdf`;
  return { doc, filename };
}

export function downloadSingleBorrowerMonthlyPdf(
  borrower: BorrowerRecord,
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): void {
  const { doc, filename } = buildSingleBorrowerMonthlyPdfDoc(
    borrower,
    year,
    month1Indexed,
    referenceTodayStr
  );
  doc.save(filename);
}

/**
 * Generates and downloads a full landscape A4 PDF of the complete monthly ledger sheet
 * with all days (1..28/29/30/31) aligned cleanly within a single page width.
 */
export function buildFullMonthlySheetPdfDoc(
  borrowers: BorrowerRecord[],
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  }) as DocWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const marginX = 8;
  const contentWidth = pageWidth - marginX * 2; // 281mm

  const days = getMonthDaysArray(year, month1Indexed);
  const monthDate = new Date(Date.UTC(year, month1Indexed - 1, 1));
  const monthShort = monthDate.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const monthLong = monthDate.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });

  // Compute portfolio month audit totals
  let activeLoansTaken = 0;
  let totalMonthCollected = 0;
  let totalClosingBal = 0;
  let totalPendingDue = 0;
  const dayColumnTotals = new Array<number>(days.length).fill(0);

  const rows: string[][] = borrowers.map((b, idx) => {
    const sum = calculateBorrowerSummary(b, year, month1Indexed, referenceTodayStr);
    const mEnd = calculateMonthEndSummary(b, year, month1Indexed);
    const clearedSet = new Set(sum.clearedMissedDates);

    if (mEnd.isActiveInMonth) {
      activeLoansTaken += mEnd.takenThroughMonthEnd;
      totalClosingBal += mEnd.closingBalanceAtMonthEnd;
    }
    totalMonthCollected += sum.totalPaidInMonth;
    totalPendingDue += sum.netDueAmount;

    const dayCells = days.map((d, dIdx) => {
      const dateStr = buildIsoDate(year, month1Indexed, d);
      const cell = evaluateBorrowerDayCell(b, dateStr, referenceTodayStr, clearedSet);
      if (cell.amountPaid > 0) {
        dayColumnTotals[dIdx] += cell.amountPaid;
        return String(cell.amountPaid);
      }
      if (cell.status === 'OUTSIDE_WINDOW') return '-';
      if (cell.status === 'CLEARED_BY_CATCHUP') return 'CLR';
      if (cell.status === 'MISSED_DUE') return 'DUE';
      return '';
    });

    return [
      String(idx + 1),
      sanitizePdfText(b.name),
      `${Math.round(sum.totalAmountTaken / 1000)}k (${sum.dailyInstallment})`,
      ...dayCells,
      sum.totalPaidInMonth > 0 ? sum.totalPaidInMonth.toLocaleString('en-IN') : '0',
      mEnd.isActiveInMonth ? mEnd.closingBalanceAtMonthEnd.toLocaleString('en-IN') : '-',
      sum.netDueAmount > 0 ? sum.netDueAmount.toLocaleString('en-IN') : '0',
    ];
  });

  // Top Header Strip
  doc.setFillColor(6, 95, 70);
  doc.rect(marginX, 8, contentWidth, 14, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`CENTURION 100-DAY DAILY FINANCE SHEET - ${monthLong.toUpperCase()} ${year}`, marginX + 4, 14.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(226, 252, 240);
  doc.text(
    `Active Taken (${monthShort}): ${formatPdfCurrency(activeLoansTaken)}  |  ${monthShort} Collected: ${formatPdfCurrency(totalMonthCollected)}  |  ${monthShort} Closing Bal: ${formatPdfCurrency(totalClosingBal)}  |  Pending Due (As of ${referenceTodayStr}): ${formatPdfCurrency(totalPendingDue)}`,
    marginX + 4,
    19.5
  );

  // Exact column widths summing to 281mm
  const fixedNoW = 6;
  const fixedNameW = 28;
  const fixedTakenW = 19;
  const fixedPaidW = 15;
  const fixedCloseW = 16;
  const fixedDueW = 15;
  const remainingForDays =
    contentWidth - (fixedNoW + fixedNameW + fixedTakenW + fixedPaidW + fixedCloseW + fixedDueW);
  const dayColW = Number((remainingForDays / days.length).toFixed(3));

  const columnStyles: Record<number, { cellWidth: number; halign?: 'left' | 'center' | 'right'; fontStyle?: 'normal' | 'bold' }> = {
    0: { cellWidth: fixedNoW, halign: 'center' },
    1: { cellWidth: fixedNameW, halign: 'left', fontStyle: 'bold' },
    2: { cellWidth: fixedTakenW, halign: 'right' },
  };
  days.forEach((_, idx) => {
    columnStyles[3 + idx] = { cellWidth: dayColW, halign: 'center' };
  });
  columnStyles[3 + days.length] = { cellWidth: fixedPaidW, halign: 'right', fontStyle: 'bold' };
  columnStyles[4 + days.length] = { cellWidth: fixedCloseW, halign: 'right' };
  columnStyles[5 + days.length] = { cellWidth: fixedDueW, halign: 'right', fontStyle: 'bold' };

  autoTable(doc, {
    startY: 25,
    margin: { left: marginX, right: marginX, bottom: 13 },
    tableWidth: contentWidth,
    head: [
      [
        '#',
        'Borrower Name',
        'Taken (Rate)',
        ...days.map((d) => String(d)),
        `${monthShort} Paid`,
        'Close Bal',
        'Due',
      ],
    ],
    body: rows,
    foot: [
      [
        '',
        `TOTALS (${borrowers.length})`,
        `${Math.round(activeLoansTaken / 1000)}k`,
        ...dayColumnTotals.map((t) => (t > 0 ? String(t) : '-')),
        totalMonthCollected.toLocaleString('en-IN'),
        totalClosingBal.toLocaleString('en-IN'),
        totalPendingDue.toLocaleString('en-IN'),
      ],
    ],
    showFoot: 'lastPage',
    styles: {
      font: 'helvetica',
      fontSize: 5.7,
      cellPadding: { top: 1.2, right: 0.6, bottom: 1.2, left: 0.6 },
      lineColor: [203, 213, 225],
      lineWidth: 0.15,
      textColor: [30, 41, 59],
      valign: 'middle',
      overflow: 'ellipsize',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 5.7,
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 5.6,
      lineColor: [148, 163, 184],
      lineWidth: 0.25,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didParseCell: (data) => {
      if (data.section === 'foot') {
        if (data.column.index === 1) {
          data.cell.styles.halign = 'left';
        } else if (
          data.column.index === 2 ||
          data.column.index >= 3 + days.length
        ) {
          data.cell.styles.halign = 'right';
        } else {
          data.cell.styles.halign = 'center';
        }
      }
      if (data.section === 'body' && data.column.index >= 3 && data.column.index < 3 + days.length) {
        const txt = String(data.cell.raw || '');
        if (txt === 'DUE') {
          data.cell.styles.fillColor = [254, 242, 242];
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        } else if (txt === 'CLR') {
          data.cell.styles.fillColor = [240, 253, 250];
          data.cell.styles.textColor = [15, 118, 110];
        } else if (txt !== '-' && txt !== '') {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.textColor = [4, 120, 87];
        } else if (txt === '-') {
          data.cell.styles.textColor = [148, 163, 184];
        }
      }
      if (data.section === 'body' && data.column.index === 5 + days.length) {
        const txt = String(data.cell.raw || '0');
        data.cell.styles.textColor = txt !== '0' ? [185, 28, 28] : [4, 120, 87];
      }
    },
  });

  drawPageFooters(
    doc,
    `Centurion Daily Finance | Full Monthly Sheet - ${monthLong} ${year} | As of ${referenceTodayStr}`
  );

  const filename = `100-Day-Daily-Finance-${monthShort}-${year}.pdf`;
  return { doc, filename };
}

export function downloadFullMonthlySheetPdf(
  borrowers: BorrowerRecord[],
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): void {
  const { doc, filename } = buildFullMonthlySheetPdfDoc(
    borrowers,
    year,
    month1Indexed,
    referenceTodayStr
  );
  doc.save(filename);
}
