export interface AdditionalLoan {
  id: string;
  amount: number;
  dailyInstallment: number;
  startDate: string; // YYYY-MM-DD (Day 1 of this additional 100-day loan)
  note?: string;
}

export interface LoanTranche {
  id: string;
  label: string;
  amount: number;
  dailyInstallment: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (100th inclusive day)
  isInitial: boolean;
  note?: string;
}

export interface BorrowerRecord {
  id: string;
  name: string;
  phone: string;
  totalAmountTaken: number;
  dailyInstallment: number;
  startDate: string; // YYYY-MM-DD
  /**
   * Keyed by YYYY-MM-DD -> amount paid on that date.
   * Payments larger than daily expected amount automatically cover/clear earlier missed dues (FIFO).
   */
  payments: Record<string, number>;
  /**
   * Optional payment note/mode keyed by YYYY-MM-DD (e.g. "Cash", "Sent to HDFC account", "Paid to Ravi").
   */
  paymentNotes?: Record<string, string>;
  /**
   * Optional additional 100-day loans taken again by the same person on later dates.
   */
  additionalLoans?: AdditionalLoan[];
  notes?: string;
}

export interface DayCellStatus {
  dateStr: string; // YYYY-MM-DD
  dayOfMonth: number;
  cycleDayNumber: number | null; // 1..totalSpanDays if active on this date, else null
  status:
    | 'OUTSIDE_WINDOW'
    | 'PAID'
    | 'PARTIAL'
    | 'MISSED_DUE'
    | 'CLEARED_BY_CATCHUP'
    | 'UPCOMING';
  isStartDay: boolean;
  isEndDay: boolean;
  amountPaid: number;
  expectedAmount: number;
  paymentNote?: string;
  topUpAmountOnDay?: number;
  topUpLoansOnDay?: AdditionalLoan[];
}

export interface BorrowerSummary {
  borrowerId: string;
  startDate: string;
  endDate: string; // Latest 100th day inclusive across all loans
  totalCycleDays: number; // 100 for single loan, extended when additional loans are taken later
  totalAmountTaken: number; // Combined total across initial + all additional loans
  initialAmountTaken: number;
  additionalLoansCount: number;
  additionalLoansTotal: number;
  dailyInstallment: number; // Active combined daily quota on referenceTodayStr (or latest active rate)
  totalPaidAllTime: number;
  totalPaidTillToday: number; // Cumulative received up to referenceTodayStr
  totalPaidInMonth: number;
  remainingBalance: number;
  elapsedCycleDays: number; // Active scheduled days elapsed up to referenceTodayStr (changes daily)
  daysRemainingInCycle: number;
  expectedTillToday: number; // How much amount SHOULD be received till referenceTodayStr (changes daily)
  netDueAmount: number; // Actual pending due after accounting for next-day/lump-sum catch-up payments
  advancePaidAmount: number; // Amount received ahead of schedule till referenceTodayStr
  effectiveDueDays: number; // Net due expressed in current daily-installment days
  paidDaysCount: number; // Days with payment received
  missedDueDates: string[]; // Uncleared due dates up to referenceTodayStr (after FIFO catch-up clearing)
  clearedMissedDates: string[]; // Earlier unpaid dates that were subsequently cleared by catch-up payments
  unpaidCalendarDates: string[]; // Raw active calendar dates up to referenceTodayStr where 0 was received
  missedDuesInMonth: number[]; // Uncleared due day numbers (1..31) in the viewed month
  missedAmountTotal: number; // Alias of netDueAmount for backward compatibility
  completionPercentage: number;
}

export const TOTAL_FINANCE_DAYS = 100;

/**
 * Parses YYYY-MM-DD into a UTC Date at 00:00:00Z to avoid any local timezone DST shifts.
 */
export function parseIsoDateUTC(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

/**
 * Formats a UTC Date object into YYYY-MM-DD.
 */
export function formatIsoDateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Formats a local calendar Date object into YYYY-MM-DD (matches user's current local day).
 */
export function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds `days` to a YYYY-MM-DD string and returns YYYY-MM-DD.
 */
export function addDaysIso(dateStr: string, days: number): string {
  const dt = parseIsoDateUTC(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDateUTC(dt);
}

/**
 * Returns inclusive calendar day difference between two ISO dates (end - start).
 */
export function diffDaysIso(startDateStr: string, targetDateStr: string): number {
  const startMs = parseIsoDateUTC(startDateStr).getTime();
  const targetMs = parseIsoDateUTC(targetDateStr).getTime();
  return Math.round((targetMs - startMs) / (1000 * 60 * 60 * 24));
}

/**
 * Calculates the 100-day finance end date.
 * Because day 1 is the start date itself, a 100-day finance cycle ends on startDate + 99 days.
 */
export function calculate100DayEndDate(startDateStr: string): string {
  return addDaysIso(startDateStr, TOTAL_FINANCE_DAYS - 1);
}

/**
 * Returns the exact number of days in a given year and 1-indexed month (1 = Jan, 12 = Dec).
 * E.g. (2026, 2) -> 28, (2024, 2) -> 29, (2026, 11) -> 30, (2026, 12) -> 31.
 */
export function getDaysInMonth(year: number, month1Indexed: number): number {
  return new Date(Date.UTC(year, month1Indexed, 0)).getUTCDate();
}

/**
 * Returns an array [1, 2, ..., daysInMonth] for the specified year and 1-indexed month.
 */
export function getMonthDaysArray(year: number, month1Indexed: number): number[] {
  const count = getDaysInMonth(year, month1Indexed);
  return Array.from({ length: count }, (_, idx) => idx + 1);
}

/**
 * Builds YYYY-MM-DD from year, 1-indexed month, and day of month.
 */
export function buildIsoDate(year: number, month1Indexed: number, day: number): string {
  const m = String(month1Indexed).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

/**
 * Returns 1..100 if targetDateStr falls within a single loan's 100-day window [startDate, endDate],
 * or null if outside.
 */
export function getCycleDayNumber(startDateStr: string, targetDateStr: string): number | null {
  const diffDays = diffDaysIso(startDateStr, targetDateStr);
  if (diffDays < 0 || diffDays >= TOTAL_FINANCE_DAYS) {
    return null;
  }
  return diffDays + 1;
}

/**
 * Returns all loan tranches (Original Loan + any Additional Loans taken later) sorted by start date.
 */
export function getBorrowerLoans(borrower: BorrowerRecord): LoanTranche[] {
  const initial: LoanTranche = {
    id: 'initial',
    label: 'Original Loan',
    amount: borrower.totalAmountTaken,
    dailyInstallment: borrower.dailyInstallment,
    startDate: borrower.startDate,
    endDate: calculate100DayEndDate(borrower.startDate),
    isInitial: true,
    note: borrower.notes,
  };

  const extras: LoanTranche[] = (borrower.additionalLoans || [])
    .slice()
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((loan, idx) => ({
      id: loan.id,
      label: `Loan #${idx + 2}`,
      amount: loan.amount,
      dailyInstallment: loan.dailyInstallment,
      startDate: loan.startDate,
      endDate: calculate100DayEndDate(loan.startDate),
      isInitial: false,
      note: loan.note,
    }));

  return [initial, ...extras];
}

/**
 * Returns combined amount taken across all loans (or only loans started on or before `asOfDateStr`).
 */
export function getCombinedTotalTaken(borrower: BorrowerRecord, asOfDateStr?: string): number {
  const loans = getBorrowerLoans(borrower);
  let total = 0;
  for (const loan of loans) {
    if (!asOfDateStr || loan.startDate <= asOfDateStr) {
      total += loan.amount;
    }
  }
  return total;
}

/**
 * Returns the overall startDate, latest endDate, and total span days across all loans for this borrower.
 */
export function getBorrowerScheduleRange(borrower: BorrowerRecord): {
  startDate: string;
  endDate: string;
  totalSpanDays: number;
} {
  const loans = getBorrowerLoans(borrower);
  let minStart = loans[0].startDate;
  let maxEnd = loans[0].endDate;

  for (const loan of loans) {
    if (loan.startDate < minStart) minStart = loan.startDate;
    if (loan.endDate > maxEnd) maxEnd = loan.endDate;
  }

  const totalSpanDays = diffDaysIso(minStart, maxEnd) + 1;
  return {
    startDate: minStart,
    endDate: maxEnd,
    totalSpanDays,
  };
}

/**
 * Returns the exact expected daily payment amount on `dateStr` by summing dailyInstallment
 * for all active loans whose 100-day window includes `dateStr`.
 */
export function getExpectedDailyAmountOnDate(borrower: BorrowerRecord, dateStr: string): number {
  const loans = getBorrowerLoans(borrower);
  let expected = 0;
  for (const loan of loans) {
    if (getCycleDayNumber(loan.startDate, dateStr) !== null) {
      expected += loan.dailyInstallment;
    }
  }
  return expected;
}

/**
 * Returns any additional (repeat/top-up) loans that started on `dateStr`.
 */
export function getAdditionalLoansStartingOnDate(
  borrower: BorrowerRecord,
  dateStr: string
): AdditionalLoan[] {
  return (borrower.additionalLoans || []).filter((l) => l.startDate === dateStr);
}

/**
 * Returns the borrower's combined active daily installment on `dateStr`,
 * falling back to the borrower's base/combined quota if `dateStr` is outside active windows.
 */
export function getDisplayDailyInstallment(borrower: BorrowerRecord, dateStr: string): number {
  const activeOnDate = getExpectedDailyAmountOnDate(borrower, dateStr);
  if (activeOnDate > 0) return activeOnDate;
  return borrower.dailyInstallment;
}

/**
 * Returns the overall schedule day number (1..totalSpanDays) if any loan is active on `targetDateStr`,
 * or null if no loan is active on `targetDateStr`.
 */
export function getBorrowerScheduleDayNumber(
  borrower: BorrowerRecord,
  targetDateStr: string
): number | null {
  if (getExpectedDailyAmountOnDate(borrower, targetDateStr) <= 0) {
    return null;
  }
  const { startDate } = getBorrowerScheduleRange(borrower);
  return diffDaysIso(startDate, targetDateStr) + 1;
}

/**
 * Computes FIFO catch-up clearing across all active elapsed days up to referenceTodayStr,
 * accounting for original + any additional (repeat) loans whose daily quota starts on their own startDate.
 */
export function computeBorrowerCatchupStatus(
  borrower: BorrowerRecord,
  referenceTodayStr: string
): {
  elapsedCycleDays: number;
  expectedTillToday: number;
  totalPaidTillToday: number;
  netDueAmount: number;
  advancePaidAmount: number;
  clearedMissedDates: Set<string>;
  unclearedDueDates: string[];
  unclearedShortfallByDate: Record<string, number>;
  unpaidCalendarDates: string[];
} {
  let totalPaidTillToday = 0;
  let surplusPool = 0;

  // Sum all payments made on or before referenceTodayStr
  for (const [dStr, amt] of Object.entries(borrower.payments)) {
    if (typeof amt !== 'number' || Number.isNaN(amt) || amt <= 0) continue;
    if (dStr <= referenceTodayStr) {
      totalPaidTillToday += amt;
      const dayExpected = getExpectedDailyAmountOnDate(borrower, dStr);
      if (dayExpected > 0) {
        if (amt > dayExpected) {
          surplusPool += amt - dayExpected;
        }
      } else {
        // Payment outside scheduled days still contributes to cumulative catch-up credit
        surplusPool += amt;
      }
    }
  }

  const { startDate, totalSpanDays } = getBorrowerScheduleRange(borrower);
  let elapsedCycleDays = 0;
  let rawExpectedTillToday = 0;
  const clearedMissedDates = new Set<string>();
  const unclearedDueDates: string[] = [];
  const unclearedShortfallByDate: Record<string, number> = {};
  const unpaidCalendarDates: string[] = [];

  for (let i = 0; i < totalSpanDays; i++) {
    const cycleDateStr = addDaysIso(startDate, i);
    if (cycleDateStr > referenceTodayStr) {
      break;
    }

    const dayExpected = getExpectedDailyAmountOnDate(borrower, cycleDateStr);
    if (dayExpected <= 0) {
      continue;
    }

    elapsedCycleDays++;
    rawExpectedTillToday += dayExpected;

    const paid = borrower.payments[cycleDateStr] || 0;
    if (paid === 0) {
      unpaidCalendarDates.push(cycleDateStr);
    }

    if (paid < dayExpected) {
      const shortfall = dayExpected - paid;
      if (surplusPool >= shortfall) {
        surplusPool -= shortfall;
        clearedMissedDates.add(cycleDateStr);
      } else {
        const remainingShortfall = shortfall - surplusPool;
        surplusPool = 0;
        unclearedDueDates.push(cycleDateStr);
        unclearedShortfallByDate[cycleDateStr] = remainingShortfall;
      }
    }
  }

  const maxTakenTillToday = getCombinedTotalTaken(borrower, referenceTodayStr);
  const expectedTillToday = Math.min(maxTakenTillToday, rawExpectedTillToday);
  const netDueAmount = Math.max(0, expectedTillToday - totalPaidTillToday);
  const advancePaidAmount = Math.max(0, totalPaidTillToday - expectedTillToday);

  return {
    elapsedCycleDays,
    expectedTillToday,
    totalPaidTillToday,
    netDueAmount,
    advancePaidAmount,
    clearedMissedDates,
    unclearedDueDates,
    unclearedShortfallByDate,
    unpaidCalendarDates,
  };
}

/**
 * Evaluates a single day cell for a borrower in a given month view.
 * Automatically adjusts expectedAmount when an additional loan starts on or before `dateStr`.
 */
export function evaluateBorrowerDayCell(
  borrower: BorrowerRecord,
  dateStr: string,
  referenceTodayStr: string,
  clearedMissedDates?: Set<string>
): DayCellStatus {
  const [, , dStr] = dateStr.split('-');
  const dayOfMonth = Number(dStr);
  const { startDate, endDate } = getBorrowerScheduleRange(borrower);
  const expectedAmount = getExpectedDailyAmountOnDate(borrower, dateStr);
  const cycleDayNumber = expectedAmount > 0 ? diffDaysIso(startDate, dateStr) + 1 : null;
  const amountPaid = borrower.payments[dateStr] || 0;
  const paymentNote = borrower.paymentNotes?.[dateStr]?.trim() || undefined;
  const topUpLoansOnDay = getAdditionalLoansStartingOnDate(borrower, dateStr);
  const topUpAmountOnDay =
    topUpLoansOnDay.length > 0
      ? topUpLoansOnDay.reduce((sum, l) => sum + l.amount, 0)
      : undefined;
  const isStartDay = dateStr === startDate;
  const isEndDay = dateStr === endDate;

  if (cycleDayNumber === null || expectedAmount <= 0) {
    return {
      dateStr,
      dayOfMonth,
      cycleDayNumber: null,
      status: 'OUTSIDE_WINDOW',
      isStartDay: false,
      isEndDay: false,
      amountPaid,
      expectedAmount: 0,
      paymentNote,
      topUpAmountOnDay,
      topUpLoansOnDay: topUpLoansOnDay.length > 0 ? topUpLoansOnDay : undefined,
    };
  }

  const clearedSet =
    clearedMissedDates ??
    computeBorrowerCatchupStatus(borrower, referenceTodayStr).clearedMissedDates;

  let status: DayCellStatus['status'];
  if (amountPaid >= expectedAmount) {
    status = 'PAID';
  } else if (amountPaid > 0 && amountPaid < expectedAmount) {
    status = clearedSet.has(dateStr) ? 'PAID' : 'PARTIAL';
  } else if (dateStr <= referenceTodayStr) {
    status = clearedSet.has(dateStr) ? 'CLEARED_BY_CATCHUP' : 'MISSED_DUE';
  } else {
    status = 'UPCOMING';
  }

  return {
    dateStr,
    dayOfMonth,
    cycleDayNumber,
    status,
    isStartDay,
    isEndDay,
    amountPaid,
    expectedAmount,
    paymentNote,
    topUpAmountOnDay,
    topUpLoansOnDay: topUpLoansOnDay.length > 0 ? topUpLoansOnDay : undefined,
  };
}

export interface MonthEndSummary {
  monthEndDateStr: string;
  isActiveInMonth: boolean;
  takenThroughMonthEnd: number;
  paidInMonth: number;
  paidThroughMonthEnd: number;
  expectedThroughMonthEnd: number;
  dueAtMonthEnd: number;
  advanceAtMonthEnd: number;
  closingBalanceAtMonthEnd: number;
}

/**
 * Calculates exact month-end verification totals as of the last day of the viewed month
 * (e.g. 2026-10-31 for October 2026), ignoring loans or top-ups that only started in a later month.
 */
export function calculateMonthEndSummary(
  borrower: BorrowerRecord,
  viewYear: number,
  viewMonth1Indexed: number
): MonthEndSummary {
  const daysInMonth = getDaysInMonth(viewYear, viewMonth1Indexed);
  const monthEndDateStr = buildIsoDate(viewYear, viewMonth1Indexed, daysInMonth);
  const monthPrefix = `${viewYear}-${String(viewMonth1Indexed).padStart(2, '0')}-`;
  const takenThroughMonthEnd = getCombinedTotalTaken(borrower, monthEndDateStr);
  const isActiveInMonth = takenThroughMonthEnd > 0;

  let paidInMonth = 0;
  let paidThroughMonthEnd = 0;

  for (const [dStr, amt] of Object.entries(borrower.payments)) {
    if (typeof amt !== 'number' || Number.isNaN(amt) || amt <= 0) continue;
    if (dStr.startsWith(monthPrefix)) {
      paidInMonth += amt;
    }
    if (dStr <= monthEndDateStr) {
      paidThroughMonthEnd += amt;
    }
  }

  if (!isActiveInMonth) {
    return {
      monthEndDateStr,
      isActiveInMonth: false,
      takenThroughMonthEnd: 0,
      paidInMonth,
      paidThroughMonthEnd,
      expectedThroughMonthEnd: 0,
      dueAtMonthEnd: 0,
      advanceAtMonthEnd: 0,
      closingBalanceAtMonthEnd: 0,
    };
  }

  const catchupAtMonthEnd = computeBorrowerCatchupStatus(borrower, monthEndDateStr);
  const closingBalanceAtMonthEnd = Math.max(0, takenThroughMonthEnd - paidThroughMonthEnd);

  return {
    monthEndDateStr,
    isActiveInMonth: true,
    takenThroughMonthEnd,
    paidInMonth,
    paidThroughMonthEnd,
    expectedThroughMonthEnd: catchupAtMonthEnd.expectedTillToday,
    dueAtMonthEnd: catchupAtMonthEnd.netDueAmount,
    advanceAtMonthEnd: catchupAtMonthEnd.advancePaidAmount,
    closingBalanceAtMonthEnd,
  };
}

/**
 * Computes full financial metrics, expected till current date, cumulative catch-up due clearing,
 * remaining balance, and uncleared due dates across initial + any additional loans.
 */
export function calculateBorrowerSummary(
  borrower: BorrowerRecord,
  viewYear: number,
  viewMonth1Indexed: number,
  referenceTodayStr: string
): BorrowerSummary {
  const { startDate, endDate, totalSpanDays } = getBorrowerScheduleRange(borrower);
  const additionalLoans = borrower.additionalLoans || [];
  const additionalLoansTotal = additionalLoans.reduce((sum, l) => sum + l.amount, 0);
  const combinedTotalTaken = borrower.totalAmountTaken + additionalLoansTotal;
  const activeDailyInstallment = getDisplayDailyInstallment(borrower, referenceTodayStr);

  // Sum all payments made by this borrower across all dates
  let totalPaidAllTime = 0;
  for (const amt of Object.values(borrower.payments)) {
    if (typeof amt === 'number' && !Number.isNaN(amt) && amt > 0) {
      totalPaidAllTime += amt;
    }
  }

  const catchup = computeBorrowerCatchupStatus(borrower, referenceTodayStr);

  // Sum payments in viewed month & track uncleared missed dues in viewed month
  const monthDays = getMonthDaysArray(viewYear, viewMonth1Indexed);
  let totalPaidInMonth = 0;
  const missedDuesInMonth: number[] = [];

  for (const day of monthDays) {
    const dateStr = buildIsoDate(viewYear, viewMonth1Indexed, day);
    const amt = borrower.payments[dateStr] || 0;
    totalPaidInMonth += amt;

    const cell = evaluateBorrowerDayCell(
      borrower,
      dateStr,
      referenceTodayStr,
      catchup.clearedMissedDates
    );
    if (cell.status === 'MISSED_DUE' || cell.status === 'PARTIAL') {
      missedDuesInMonth.push(day);
    }
  }

  // Count active scheduled days and paid days across full span
  let totalActiveScheduledDays = 0;
  let paidDaysCount = 0;
  for (let i = 0; i < totalSpanDays; i++) {
    const cycleDateStr = addDaysIso(startDate, i);
    if (getExpectedDailyAmountOnDate(borrower, cycleDateStr) > 0) {
      totalActiveScheduledDays++;
      const paid = borrower.payments[cycleDateStr] || 0;
      if (paid > 0) {
        paidDaysCount++;
      }
    }
  }

  const remainingBalance = Math.max(0, combinedTotalTaken - totalPaidAllTime);
  const daysRemainingInCycle = Math.max(0, totalActiveScheduledDays - catchup.elapsedCycleDays);
  const effectiveDueDays =
    activeDailyInstallment > 0 && catchup.netDueAmount > 0
      ? Number((catchup.netDueAmount / activeDailyInstallment).toFixed(1))
      : 0;

  const completionPercentage =
    combinedTotalTaken > 0
      ? Math.min(100, Math.round((totalPaidAllTime / combinedTotalTaken) * 100))
      : 0;

  return {
    borrowerId: borrower.id,
    startDate,
    endDate,
    totalCycleDays: totalActiveScheduledDays,
    totalAmountTaken: combinedTotalTaken,
    initialAmountTaken: borrower.totalAmountTaken,
    additionalLoansCount: additionalLoans.length,
    additionalLoansTotal,
    dailyInstallment: activeDailyInstallment,
    totalPaidAllTime,
    totalPaidTillToday: catchup.totalPaidTillToday,
    totalPaidInMonth,
    remainingBalance,
    elapsedCycleDays: catchup.elapsedCycleDays,
    daysRemainingInCycle,
    expectedTillToday: catchup.expectedTillToday,
    netDueAmount: catchup.netDueAmount,
    advancePaidAmount: catchup.advancePaidAmount,
    effectiveDueDays,
    paidDaysCount,
    missedDueDates: catchup.unclearedDueDates,
    clearedMissedDates: Array.from(catchup.clearedMissedDates),
    unpaidCalendarDates: catchup.unpaidCalendarDates,
    missedDuesInMonth,
    missedAmountTotal: catchup.netDueAmount,
    completionPercentage,
  };
}

/**
 * Generates a 2D array of rows suitable for Google Sheets values.update or native Excel (.xlsx) export
 * for the selected month and year.
 */
export function buildMonthlySpreadsheetMatrix(
  borrowers: BorrowerRecord[],
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): (string | number)[][] {
  const days = getMonthDaysArray(year, month1Indexed);
  const monthName = new Date(Date.UTC(year, month1Indexed - 1, 1)).toLocaleString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  });

  const headerRow: (string | number)[] = [
    'S.No',
    'Borrower Name',
    'Phone Number',
    'Start Date (Day 1)',
    'End Date (Final Day)',
    'Daily Quota',
    ...days.map((d) => `${d} ${monthName}`),
    `${monthName} Collected`,
    'Total Amount Taken',
    `Should Receive Till ${referenceTodayStr}`,
    'Total Paid (All Time)',
    'Pending Due Till Date',
    'Remaining to be Paid',
    `${monthName} Unpaid Due Days`,
    'Pending Due Days',
    `${monthName} Payment Notes`,
  ];

  const rows: (string | number)[][] = [headerRow];

  borrowers.forEach((b, idx) => {
    const summary = calculateBorrowerSummary(b, year, month1Indexed, referenceTodayStr);
    const clearedSet = new Set(summary.clearedMissedDates);
    const monthNoteParts: string[] = [];

    const dayValues: (string | number)[] = days.map((d) => {
      const dateStr = buildIsoDate(year, month1Indexed, d);
      const cell = evaluateBorrowerDayCell(b, dateStr, referenceTodayStr, clearedSet);
      if (cell.topUpAmountOnDay) {
        monthNoteParts.push(
          `${d} ${monthName}: +₹${cell.topUpAmountOnDay.toLocaleString('en-IN')} loan taken`
        );
      }
      if (cell.paymentNote) {
        monthNoteParts.push(`${d} ${monthName}: ${cell.paymentNote}`);
      }
      if (cell.status === 'OUTSIDE_WINDOW') {
        return '-';
      }
      if (cell.amountPaid > 0) {
        return cell.amountPaid;
      }
      if (cell.status === 'CLEARED_BY_CATCHUP') {
        return 'CLR';
      }
      if (cell.status === 'MISSED_DUE') {
        return 'DUE';
      }
      return '';
    });

    const missedMonthLabel =
      summary.missedDuesInMonth.length > 0
        ? summary.missedDuesInMonth.map((d) => `${d} ${monthName}`).join(', ')
        : 'Cleared';

    rows.push([
      idx + 1,
      b.name,
      b.phone,
      summary.startDate,
      summary.endDate,
      summary.dailyInstallment,
      ...dayValues,
      summary.totalPaidInMonth,
      summary.totalAmountTaken,
      summary.expectedTillToday,
      summary.totalPaidAllTime,
      summary.netDueAmount,
      summary.remainingBalance,
      missedMonthLabel,
      summary.effectiveDueDays,
      monthNoteParts.join(' | '),
    ]);
  });

  return rows;
}

/**
 * Builds a chronological Payment Notes & Modes log across all borrowers for Excel (.xlsx)
 * and Google Sheets export (e.g. Cash, Other Account, Other Person).
 */
export function buildPaymentNotesLogMatrix(borrowers: BorrowerRecord[]): (string | number)[][] {
  const headers: (string | number)[] = [
    'Date',
    'Borrower Name',
    'Phone Number',
    'Cycle Day',
    'Amount Received',
    'Payment Note / Mode',
  ];

  const entries: {
    dateStr: string;
    name: string;
    phone: string;
    cycleDay: string;
    amount: number;
    note: string;
  }[] = [];

  for (const b of borrowers) {
    const { totalSpanDays } = getBorrowerScheduleRange(b);
    const notesMap = b.paymentNotes || {};
    for (const [dateStr, rawNote] of Object.entries(notesMap)) {
      const note = rawNote.trim();
      if (!note) continue;
      const cDay = getBorrowerScheduleDayNumber(b, dateStr);
      entries.push({
        dateStr,
        name: b.name,
        phone: b.phone,
        cycleDay: cDay !== null ? `Day ${cDay}/${totalSpanDays}` : 'Outside Schedule',
        amount: b.payments[dateStr] || 0,
        note,
      });
    }
  }

  entries.sort((a, b) => a.dateStr.localeCompare(b.dateStr) || a.name.localeCompare(b.name));

  return [
    headers,
    ...entries.map((e) => [e.dateStr, e.name, e.phone, e.cycleDay, e.amount, e.note]),
  ];
}

export interface SingleBorrowerMonthlyReportMatrices {
  monthlyStatementMatrix: (string | number)[][];
  fullScheduleMatrix: (string | number)[][];
  monthShort: string;
  monthLong: string;
}

/**
 * Builds structured Excel sheets for a single borrower's monthly report:
 * 1. Monthly Statement: borrower profile, loan tranches, monthly & till-date summary,
 *    and day-by-day rows for the selected month (with daily quota, received amount, status,
 *    repeat loan top-ups, and payment notes).
 * 2. Full Schedule: complete day-by-day history across the borrower's full active schedule.
 */
export function buildSingleBorrowerMonthlyReportMatrices(
  borrower: BorrowerRecord,
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): SingleBorrowerMonthlyReportMatrices {
  const days = getMonthDaysArray(year, month1Indexed);
  const monthDate = new Date(Date.UTC(year, month1Indexed - 1, 1));
  const monthShort = monthDate.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
  const monthLong = monthDate.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });

  const summary = calculateBorrowerSummary(borrower, year, month1Indexed, referenceTodayStr);
  const monthEnd = calculateMonthEndSummary(borrower, year, month1Indexed);
  const loans = getBorrowerLoans(borrower);
  const clearedSet = new Set(summary.clearedMissedDates);

  const monthlyStatementMatrix: (string | number)[][] = [
    [`Single Person Monthly Finance Report - ${monthLong} ${year}`],
    [],
    ['Borrower Name', borrower.name, 'Phone Number', borrower.phone],
    [
      'Schedule Start (Day 1)',
      summary.startDate,
      `Schedule End (Day ${summary.totalCycleDays})`,
      summary.endDate,
    ],
    ['Statement Month', `${monthLong} ${year}`, 'As Of Date', referenceTodayStr],
    ['Account Notes', borrower.notes || '-', 'Loans on Account', loans.length],
    [],
    ['Loans Taken on This Account'],
    ['Loan Label', 'Amount Taken (₹)', 'Daily Quota (₹/day)', 'Start Date', 'End Date', 'Note'],
    ...loans.map((loan) => [
      loan.label,
      loan.amount,
      loan.dailyInstallment,
      loan.startDate,
      loan.endDate,
      loan.note || '-',
    ]),
    [],
    [`${monthLong} ${year} & Till-Date Summary`],
    [
      `Active Loans Taken (Through ${monthEnd.monthEndDateStr})`,
      monthEnd.takenThroughMonthEnd,
      'Combined Total Taken (All Loans)',
      summary.totalAmountTaken,
    ],
    [
      `Collected in ${monthShort} ${year}`,
      summary.totalPaidInMonth,
      `Total Paid Through ${monthEnd.monthEndDateStr}`,
      monthEnd.paidThroughMonthEnd,
    ],
    [
      `Closing Balance (${monthEnd.monthEndDateStr})`,
      monthEnd.closingBalanceAtMonthEnd,
      `Due at ${monthShort} End`,
      monthEnd.dueAtMonthEnd,
    ],
    [
      `Should Receive Till ${referenceTodayStr}`,
      summary.expectedTillToday,
      `Received Till ${referenceTodayStr}`,
      summary.totalPaidTillToday,
    ],
    [
      'Pending Due Till Date',
      summary.netDueAmount,
      'Pending Due Days',
      summary.effectiveDueDays,
    ],
    [
      'Advance Paid Till Date',
      summary.advancePaidAmount,
      'Remaining Balance (All Loans)',
      summary.remainingBalance,
    ],
    [],
    [`Day-by-Day Payments for ${monthLong} ${year}`],
    [
      'Date',
      'Day',
      'Cycle Day',
      'Daily Quota (₹)',
      'Amount Received (₹)',
      'Status',
      'Repeat Loan Taken (₹)',
      'Payment Note / Mode',
    ],
  ];

  let monthExpectedQuotaTotal = 0;
  let monthReceivedTotal = 0;
  let monthTopUpTotal = 0;
  let monthUnpaidDueCount = 0;

  for (const day of days) {
    const dateStr = buildIsoDate(year, month1Indexed, day);
    const cell = evaluateBorrowerDayCell(borrower, dateStr, referenceTodayStr, clearedSet);
    const weekday = new Date(Date.UTC(year, month1Indexed - 1, day)).toLocaleString('en-US', {
      weekday: 'short',
      timeZone: 'UTC',
    });

    let statusLabel = 'Outside Schedule';
    if (cell.status === 'PAID') {
      statusLabel = cell.amountPaid > cell.expectedAmount ? 'Received (Catch-Up)' : 'Received';
    } else if (cell.status === 'CLEARED_BY_CATCHUP') {
      statusLabel = 'Cleared by Catch-Up';
    } else if (cell.status === 'PARTIAL') {
      statusLabel = `Partial (₹${Math.max(0, cell.expectedAmount - cell.amountPaid)} left)`;
      monthUnpaidDueCount++;
    } else if (cell.status === 'MISSED_DUE') {
      statusLabel = 'DUE (Unpaid)';
      monthUnpaidDueCount++;
    } else if (cell.status === 'UPCOMING') {
      statusLabel = 'Upcoming';
    }

    const quotaVal = cell.status === 'OUTSIDE_WINDOW' ? 0 : cell.expectedAmount;
    const topUpVal = cell.topUpAmountOnDay || 0;

    monthExpectedQuotaTotal += quotaVal;
    monthReceivedTotal += cell.amountPaid;
    monthTopUpTotal += topUpVal;

    monthlyStatementMatrix.push([
      dateStr,
      `${day} ${monthShort} (${weekday})`,
      cell.cycleDayNumber !== null ? `Day ${cell.cycleDayNumber}/${summary.totalCycleDays}` : '-',
      quotaVal,
      cell.amountPaid,
      statusLabel,
      topUpVal > 0 ? topUpVal : '',
      cell.paymentNote || '',
    ]);
  }

  monthlyStatementMatrix.push([
    'MONTH TOTAL',
    `${days.length} Days`,
    `${monthUnpaidDueCount} unpaid due day${monthUnpaidDueCount === 1 ? '' : 's'}`,
    monthExpectedQuotaTotal,
    monthReceivedTotal,
    monthEnd.dueAtMonthEnd > 0
      ? `Month-End Due: ₹${monthEnd.dueAtMonthEnd.toLocaleString('en-IN')}`
      : 'No Month-End Due',
    monthTopUpTotal > 0 ? monthTopUpTotal : '',
    '',
  ]);

  // Sheet 2: Complete active schedule history across all loans
  const scheduleRange = getBorrowerScheduleRange(borrower);
  const fullScheduleMatrix: (string | number)[][] = [
    [
      'Cycle Day',
      'Date',
      'Daily Quota (₹)',
      'Amount Received (₹)',
      'Status',
      'Repeat Loan Taken (₹)',
      'Payment Note / Mode',
    ],
  ];

  for (let i = 0; i < scheduleRange.totalSpanDays; i++) {
    const dateStr = addDaysIso(scheduleRange.startDate, i);
    const expected = getExpectedDailyAmountOnDate(borrower, dateStr);
    if (expected <= 0) continue;

    const cell = evaluateBorrowerDayCell(borrower, dateStr, referenceTodayStr, clearedSet);
    let statusLabel = 'Upcoming';
    if (cell.status === 'PAID') {
      statusLabel = cell.amountPaid > cell.expectedAmount ? 'Received (Catch-Up)' : 'Received';
    } else if (cell.status === 'CLEARED_BY_CATCHUP') {
      statusLabel = 'Cleared by Catch-Up';
    } else if (cell.status === 'PARTIAL') {
      statusLabel = `Partial (₹${Math.max(0, cell.expectedAmount - cell.amountPaid)} left)`;
    } else if (cell.status === 'MISSED_DUE') {
      statusLabel = 'DUE (Unpaid)';
    }

    fullScheduleMatrix.push([
      `Day ${i + 1}/${summary.totalCycleDays}`,
      dateStr,
      expected,
      cell.amountPaid,
      statusLabel,
      cell.topUpAmountOnDay ? cell.topUpAmountOnDay : '',
      cell.paymentNote || '',
    ]);
  }

  return {
    monthlyStatementMatrix,
    fullScheduleMatrix,
    monthShort,
    monthLong,
  };
}

