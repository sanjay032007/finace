import React, { useState, useMemo } from 'react';
import { Download } from 'lucide-react';
import {
  BorrowerRecord,
  getMonthDaysArray,
  buildIsoDate,
  evaluateBorrowerDayCell,
  calculateBorrowerSummary,
  calculateMonthEndSummary,
} from '../utils/financeLogic';

interface MonthlyExcelGridProps {
  borrowers: BorrowerRecord[];
  viewYear: number;
  viewMonth1Indexed: number;
  referenceTodayStr: string;
  onSelectDayCell: (borrower: BorrowerRecord, dateStr: string) => void;
  onInspectBorrower: (borrower: BorrowerRecord) => void;
  onOpenAddTopUpLoan: (borrower: BorrowerRecord) => void;
  onDownloadBorrowerReport: (borrower: BorrowerRecord) => void;
  onOpenAddBorrower: () => void;
  onResetFilters?: () => void;
}

export const MonthlyExcelGrid: React.FC<MonthlyExcelGridProps> = ({
  borrowers,
  viewYear,
  viewMonth1Indexed,
  referenceTodayStr,
  onSelectDayCell,
  onInspectBorrower,
  onOpenAddTopUpLoan,
  onDownloadBorrowerReport,
  onOpenAddBorrower,
  onResetFilters,
}) => {
  const [onlyActiveInMonth, setOnlyActiveInMonth] = useState<boolean>(false);

  const daysInMonth = getMonthDaysArray(viewYear, viewMonth1Indexed);
  const monthShort = new Date(Date.UTC(viewYear, viewMonth1Indexed - 1, 1)).toLocaleString(
    'en-US',
    { month: 'short', timeZone: 'UTC' }
  );
  const monthEndDateStr = buildIsoDate(viewYear, viewMonth1Indexed, daysInMonth.length);

  // Compute month-end audit summary across all active borrowers in this month
  const monthAudit = useMemo(() => {
    let activeCount = 0;
    let laterStartedCount = 0;
    let activeTotalTaken = 0;
    let totalMonthCollected = 0;
    let totalClosingBalance = 0;
    let totalExpectedByMonthEnd = 0;
    let totalDueAtMonthEnd = 0;

    for (const b of borrowers) {
      const m = calculateMonthEndSummary(b, viewYear, viewMonth1Indexed);
      if (m.isActiveInMonth) {
        activeCount++;
        activeTotalTaken += m.takenThroughMonthEnd;
        totalMonthCollected += m.paidInMonth;
        totalClosingBalance += m.closingBalanceAtMonthEnd;
        totalExpectedByMonthEnd += m.expectedThroughMonthEnd;
        totalDueAtMonthEnd += m.dueAtMonthEnd;
      } else {
        laterStartedCount++;
      }
    }

    return {
      activeCount,
      laterStartedCount,
      activeTotalTaken,
      totalMonthCollected,
      totalClosingBalance,
      totalExpectedByMonthEnd,
      totalDueAtMonthEnd,
    };
  }, [borrowers, viewYear, viewMonth1Indexed]);

  const displayedBorrowers = useMemo(() => {
    if (!onlyActiveInMonth) return borrowers;
    return borrowers.filter((b) => b.startDate <= monthEndDateStr);
  }, [borrowers, onlyActiveInMonth, monthEndDateStr]);

  // Compute column totals for the bottom footer row
  const dayTotals: number[] = daysInMonth.map((day) => {
    const dateStr = buildIsoDate(viewYear, viewMonth1Indexed, day);
    return displayedBorrowers.reduce((acc, b) => acc + (b.payments[dateStr] || 0), 0);
  });

  let grandTotalTaken = 0;
  let grandMonthPaid = 0;
  let grandMonthClosingBal = 0;
  let grandAllTimePaid = 0;
  let grandRemaining = 0;
  let grandExpectedTillDate = 0;
  let grandNetDueAmount = 0;

  return (
    <div className="space-y-3">
      {/* Month-End Closing & Verification Strip (Checks Selected Month Independently) */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">
              {monthShort} {viewYear} Closing Summary (As of {monthEndDateStr})
            </span>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span className="text-slate-600">
              {monthAudit.activeCount} active loans in {monthShort} {viewYear}
            </span>
          </div>

          {monthAudit.laterStartedCount > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 select-none">
              <input
                type="checkbox"
                checked={onlyActiveInMonth}
                onChange={(e) => setOnlyActiveInMonth(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>
                Show only {monthShort} loans (hide {monthAudit.laterStartedCount} started later)
              </span>
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-5 font-mono text-xs tabular-nums">
          <div className="bg-white px-4 py-2.5">
            <div className="font-sans text-[11px] text-slate-500">
              {monthShort} Active Loans Taken
            </div>
            <div className="mt-0.5 text-sm font-bold text-slate-900">
              ₹{monthAudit.activeTotalTaken.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="bg-white px-4 py-2.5">
            <div className="font-sans text-[11px] text-slate-500">
              {monthShort} Total Collected
            </div>
            <div className="mt-0.5 text-sm font-bold text-emerald-700">
              ₹{monthAudit.totalMonthCollected.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="bg-white px-4 py-2.5">
            <div className="font-sans text-[11px] text-slate-500">
              {monthShort} Closing Balance
            </div>
            <div className="mt-0.5 text-sm font-bold text-slate-900">
              ₹{monthAudit.totalClosingBalance.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="bg-white px-4 py-2.5">
            <div className="font-sans text-[11px] text-slate-500">
              Expected By {monthEndDateStr}
            </div>
            <div className="mt-0.5 text-sm font-bold text-slate-800">
              ₹{monthAudit.totalExpectedByMonthEnd.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="bg-white px-4 py-2.5 col-span-2 sm:col-span-1">
            <div className="font-sans text-[11px] text-slate-500">
              Due At {monthShort} End
            </div>
            <div
              className={`mt-0.5 text-sm font-bold ${
                monthAudit.totalDueAtMonthEnd > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              ₹{monthAudit.totalDueAtMonthEnd.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white">
        {/* Grid Legend & Instructions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 sm:gap-4 sm:px-4">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-semibold text-slate-900">
              {monthShort} {viewYear} Sheet (Days 1–{daysInMonth.length})
            </span>
            <span className="text-[11px] font-medium text-emerald-700 sm:hidden">
              Swipe left/right for days →
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline">
              Click any active day cell to enter received amount &amp; payment note (Cash, Other
              Account, Other Person)
            </span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="hidden sm:inline">Click a borrower&apos;s name for full 100-day history</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] sm:gap-3 sm:text-xs">
            <span className="text-emerald-700 font-semibold">Amt=Paid</span>
            <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
              <span className="inline-block h-2 w-2 rounded-full bg-blue-600" aria-hidden="true" />
              Note
            </span>
            <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
              Again
            </span>
            <span className="text-teal-700 font-semibold">CLR</span>
            <span className="text-red-600 font-semibold">DUE</span>
          </div>
        </div>

        {/* Scrollable Excel Matrix */}
        <div className="overflow-x-auto">
          <table
            className="w-full border-collapse text-left text-xs"
            aria-label={`Monthly 100-day daily finance sheet for ${monthShort} ${viewYear}`}
          >
            <thead>
              <tr className="border-b border-slate-300 bg-slate-100 text-slate-700">
                <th className="hidden sm:table-cell sm:sticky sm:left-0 z-20 min-w-[38px] border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-center font-mono font-semibold">
                  #
                </th>
                <th className="sticky left-0 sm:left-[38px] z-20 min-w-[126px] max-w-[136px] sm:min-w-[205px] sm:max-w-none border-r border-slate-200 bg-slate-100 px-2.5 sm:px-3 py-2.5 font-semibold shadow-[2px_0_6px_-3px_rgba(15,23,42,0.18)] sm:shadow-none">
                  Borrower
                </th>
                <th className="min-w-[138px] border-r border-slate-200 px-2.5 py-2.5 font-semibold whitespace-nowrap">
                  100-Day Start → End
                </th>
                <th className="min-w-[104px] border-r border-slate-200 px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">
                  Taken / Daily
                </th>
                <th className="min-w-[116px] border-r border-slate-200 px-2.5 py-2.5 text-right font-semibold whitespace-nowrap">
                  Remaining / Paid
                </th>
                <th className="min-w-[205px] border-r border-slate-300 px-2.5 py-2.5 font-semibold whitespace-nowrap">
                  Should Receive / Due
                </th>

                {/* Dynamic Month Days: 1, 2, 3, ..., 28/29/30/31 */}
                {daysInMonth.map((day) => {
                  const dateStr = buildIsoDate(viewYear, viewMonth1Indexed, day);
                  const isToday = dateStr === referenceTodayStr;
                  return (
                    <th
                      key={day}
                      className={`min-w-[54px] border-r border-slate-200 px-1 py-2 text-center font-mono font-semibold tabular-nums ${
                        isToday ? 'bg-emerald-900 text-white' : 'text-slate-700'
                      }`}
                      title={`${dateStr}${isToday ? ' (Current Reference Date)' : ''}`}
                    >
                      <div>{day}</div>
                      <div
                        className={`text-[10px] font-normal ${
                          isToday ? 'text-emerald-200' : 'text-slate-400'
                        }`}
                      >
                        {monthShort}
                      </div>
                    </th>
                  );
                })}

                {/* Month Total & Month Closing Balance Columns at Right Edge */}
                <th className="min-w-[96px] border-l border-slate-300 bg-slate-100 px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                  {monthShort} Paid
                </th>
                <th className="min-w-[112px] border-l border-slate-200 bg-slate-100 px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                  {monthShort} Closing Bal
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200">
              {displayedBorrowers.length === 0 && (
                <tr>
                  <td
                    colSpan={8 + daysInMonth.length}
                    className="bg-white px-6 py-12 text-center"
                  >
                    <div className="mx-auto max-w-md">
                      <div className="font-display text-sm font-semibold text-slate-900">
                        Blank 100-Day Daily Finance Sheet Ready
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        No borrowers match the current filter. Click &ldquo;Add Borrower&rdquo; to
                        enter a person&apos;s name, phone number, amount taken, daily payment, and
                        100-day start date.
                      </p>
                      <div className="mt-4 flex items-center justify-center gap-3">
                        {onResetFilters && (
                          <button
                            type="button"
                            onClick={onResetFilters}
                            className="rounded-md border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                          >
                            Reset Search Filter
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onOpenAddBorrower}
                          className="rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
                        >
                          + Add First Borrower
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
              {displayedBorrowers.map((borrower, idx) => {
                const summary = calculateBorrowerSummary(
                  borrower,
                  viewYear,
                  viewMonth1Indexed,
                  referenceTodayStr
                );
                const monthEnd = calculateMonthEndSummary(borrower, viewYear, viewMonth1Indexed);
                const clearedSet = new Set(summary.clearedMissedDates);

                grandTotalTaken += summary.totalAmountTaken;
                grandMonthPaid += summary.totalPaidInMonth;
                grandMonthClosingBal += monthEnd.closingBalanceAtMonthEnd;
                grandAllTimePaid += summary.totalPaidAllTime;
                grandRemaining += summary.remainingBalance;
                grandExpectedTillDate += summary.expectedTillToday;
                grandNetDueAmount += summary.netDueAmount;

                return (
                  <tr key={borrower.id} className="group hover:bg-slate-50/90">
                    {/* S.No (hidden on mobile to give day cells wide horizontal scroll room) */}
                    <td className="hidden sm:table-cell sm:sticky sm:left-0 z-10 border-r border-slate-200 bg-white px-2 py-2 text-center font-mono text-slate-500 group-hover:bg-slate-50 tabular-nums">
                      {idx + 1}
                    </td>

                    {/* Borrower Name & Phone Number */}
                    <td className="sticky left-0 sm:left-[38px] z-10 min-w-[126px] max-w-[136px] sm:min-w-[205px] sm:max-w-none border-r border-slate-200 bg-white px-2.5 sm:px-3 py-2 group-hover:bg-slate-50 shadow-[2px_0_6px_-3px_rgba(15,23,42,0.18)] sm:shadow-none">
                      <button
                        type="button"
                        onClick={() => onInspectBorrower(borrower)}
                        className="text-left font-semibold text-slate-900 hover:text-emerald-700 hover:underline block truncate max-w-[114px] sm:max-w-[190px]"
                        title={borrower.name}
                      >
                        <span className="mr-1 font-mono text-[10px] font-normal text-slate-400 sm:hidden">
                          {idx + 1}.
                        </span>
                        {borrower.name}
                      </button>
                      <div className="truncate font-mono text-[10px] sm:text-[11px] text-slate-500 tabular-nums">
                        {borrower.phone}
                      </div>
                    </td>

                    {/* 100-Day Start Date & End Date */}
                    <td className="border-r border-slate-200 px-2.5 py-2 font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                      <div>
                        <span className="text-slate-400">S:</span> {summary.startDate}
                      </div>
                      <div>
                        <span className="text-slate-400">E:</span> {summary.endDate}
                      </div>
                    </td>

                    {/* Total Amount Taken & Daily Quota */}
                    <td className="border-r border-slate-200 px-2.5 py-2 text-right font-mono whitespace-nowrap tabular-nums">
                      <div className="font-semibold text-slate-900">
                        ₹{summary.totalAmountTaken.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        ₹{summary.dailyInstallment}/day
                      </div>
                      {summary.additionalLoansCount > 0 && (
                        <div className="text-[10px] font-sans font-semibold text-amber-700">
                          {summary.additionalLoansCount + 1} loans combined
                        </div>
                      )}
                    </td>

                    {/* Remaining to be Paid & Total Paid */}
                    <td className="border-r border-slate-200 px-2.5 py-2 text-right font-mono whitespace-nowrap tabular-nums">
                      <div className="font-semibold text-slate-900">
                        ₹{summary.remainingBalance.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[11px] text-emerald-700">
                        Paid: ₹{summary.totalPaidAllTime.toLocaleString('en-IN')}
                      </div>
                    </td>

                    {/* Should Receive Till Date & Net Pending Due */}
                    <td className="border-r border-slate-300 px-2.5 py-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="font-mono text-[11px] tabular-nums">
                          {summary.netDueAmount > 0 ? (
                            <span className="font-semibold text-red-600">
                              Due ₹{summary.netDueAmount.toLocaleString('en-IN')} (
                              {summary.effectiveDueDays}d)
                            </span>
                          ) : summary.advancePaidAmount > 0 ? (
                            <span className="font-semibold text-emerald-700">
                              Cleared (+₹{summary.advancePaidAmount.toLocaleString('en-IN')})
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-700">₹0 Due</span>
                          )}
                          <div className="text-[10px] text-slate-500">
                            Exp: ₹{summary.expectedTillToday.toLocaleString('en-IN')}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onInspectBorrower(borrower)}
                              className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                            >
                              100d
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenAddTopUpLoan(borrower)}
                              title={`Add repeat loan for ${borrower.name} (took money again)`}
                              className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap"
                            >
                              +Loan
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDownloadBorrowerReport(borrower)}
                            aria-label={`Download ${monthShort} ${viewYear} monthly PDF report for ${borrower.name}`}
                            title={`Download ${monthShort} ${viewYear} PDF report for ${borrower.name}`}
                            className="inline-flex items-center justify-center gap-1 rounded border border-emerald-200 bg-emerald-50/80 px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <Download className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>{monthShort} PDF</span>
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* Dynamic Day Cells (1..28/29/30/31) */}
                    {daysInMonth.map((day) => {
                      const dateStr = buildIsoDate(viewYear, viewMonth1Indexed, day);
                      const cell = evaluateBorrowerDayCell(
                        borrower,
                        dateStr,
                        referenceTodayStr,
                        clearedSet
                      );

                      if (cell.status === 'OUTSIDE_WINDOW') {
                        return (
                          <td
                            key={day}
                            className="border-r border-slate-200 bg-slate-100/70 px-1 py-2 text-center font-mono text-slate-300 select-none"
                            title={`${dateStr}: Outside ${borrower.name}'s 100-day finance schedule (${summary.startDate} to ${summary.endDate})`}
                          >
                            -
                          </td>
                        );
                      }

                      const isPaid = cell.status === 'PAID';
                      const isMissed = cell.status === 'MISSED_DUE';
                      const isPartial = cell.status === 'PARTIAL';
                      const isClearedByCatchup = cell.status === 'CLEARED_BY_CATCHUP';

                      return (
                        <td
                          key={day}
                          className={`border-r border-slate-200 p-0 text-center font-mono tabular-nums ${
                            isPaid
                              ? 'bg-emerald-50/70 text-emerald-800'
                              : isClearedByCatchup
                              ? 'bg-teal-50/50 text-teal-700'
                              : isMissed
                              ? 'bg-red-50/90 text-red-700 font-semibold'
                              : isPartial
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-white text-slate-400'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectDayCell(borrower, dateStr)}
                            aria-label={`${borrower.name} payment on ${dateStr} (Day ${cell.cycleDayNumber} of ${summary.totalCycleDays}, quota ₹${cell.expectedAmount}): ${
                              isPaid
                                ? `Paid ${cell.amountPaid}`
                                : isClearedByCatchup
                                ? 'Cleared by catch-up payment'
                                : isMissed
                                ? 'Missed Due'
                                : isPartial
                                ? `Partial ${cell.amountPaid}`
                                : 'Upcoming'
                            }${
                              cell.topUpAmountOnDay
                                ? `, Took again ₹${cell.topUpAmountOnDay}`
                                : ''
                            }${cell.paymentNote ? `, Note: ${cell.paymentNote}` : ''}`}
                            title={`${borrower.name} · ${dateStr} (Day ${cell.cycleDayNumber}/${summary.totalCycleDays} · Quota ₹${cell.expectedAmount}/d)${
                              cell.isStartDay
                                ? ' [START DAY 1]'
                                : cell.isEndDay
                                ? ` [END DAY ${summary.totalCycleDays}]`
                                : ''
                            }${
                              isClearedByCatchup ? ' [CLEARED BY CATCH-UP PAYMENT]' : ''
                            }${
                              cell.topUpAmountOnDay
                                ? `\n+₹${cell.topUpAmountOnDay.toLocaleString('en-IN')} repeat loan taken on this date`
                                : ''
                            }${
                              cell.paymentNote ? `\nNote: ${cell.paymentNote}` : ''
                            } — Click to enter or edit amount & payment note`}
                            className="relative flex h-11 w-full flex-col items-center justify-center px-1 hover:bg-slate-900/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                          >
                            {cell.topUpAmountOnDay && (
                              <span
                                aria-hidden="true"
                                className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full bg-amber-500"
                              />
                            )}
                            {cell.paymentNote && (
                              <span
                                aria-hidden="true"
                                className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-blue-600"
                              />
                            )}
                            <span className="text-[11px] leading-none">
                              {cell.amountPaid > 0
                                ? cell.amountPaid
                                : isClearedByCatchup
                                ? 'CLR'
                                : isMissed
                                ? 'DUE'
                                : '·'}
                            </span>
                            <span className="mt-0.5 text-[9px] leading-none text-slate-400">
                              {cell.topUpAmountOnDay
                                ? `+${Math.round(cell.topUpAmountOnDay / 1000)}k`
                                : cell.isStartDay
                                ? 'D1'
                                : cell.isEndDay
                                ? `D${summary.totalCycleDays}`
                                : `d${cell.cycleDayNumber}`}
                            </span>
                          </button>
                        </td>
                      );
                    })}

                    {/* Month Paid */}
                    <td className="border-l border-slate-300 px-3 py-2 text-right font-mono font-medium text-emerald-700 whitespace-nowrap tabular-nums">
                      ₹{summary.totalPaidInMonth.toLocaleString('en-IN')}
                    </td>

                    {/* Month Closing Balance (Carried forward to next month) */}
                    <td className="border-l border-slate-200 px-3 py-2 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                      {monthEnd.isActiveInMonth
                        ? `₹${monthEnd.closingBalanceAtMonthEnd.toLocaleString('en-IN')}`
                        : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>

            {/* Bottom Sheet Totals Row */}
            <tfoot>
              <tr className="border-t-2 border-slate-300 bg-slate-100 font-mono text-xs font-semibold text-slate-900">
                <td className="hidden sm:table-cell sm:sticky sm:left-0 z-10 border-r border-slate-200 bg-slate-100 px-2 py-2.5 text-center font-sans">
                  —
                </td>
                <td className="sticky left-0 sm:left-[38px] z-10 border-r border-slate-200 bg-slate-100 px-2.5 sm:px-3 py-2.5 text-left font-sans shadow-[2px_0_6px_-3px_rgba(15,23,42,0.18)] sm:shadow-none">
                  Totals ({displayedBorrowers.length})
                </td>
                <td className="border-r border-slate-200 bg-slate-100 px-2.5 py-2.5 text-right font-sans text-[11px] font-normal text-slate-500">
                  All Active
                </td>
                <td className="border-r border-slate-200 px-2.5 py-2.5 text-right tabular-nums">
                  ₹{grandTotalTaken.toLocaleString('en-IN')}
                </td>
                <td className="border-r border-slate-200 px-2.5 py-2.5 text-right tabular-nums">
                  <div>₹{grandRemaining.toLocaleString('en-IN')}</div>
                  <div className="text-[10px] font-normal text-emerald-700">
                    Paid: ₹{grandAllTimePaid.toLocaleString('en-IN')}
                  </div>
                </td>
                <td className="border-r border-slate-300 px-2.5 py-2.5 tabular-nums">
                  <div className={grandNetDueAmount > 0 ? 'text-red-600' : 'text-emerald-700'}>
                    Due: ₹{grandNetDueAmount.toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10px] font-normal text-slate-500">
                    Exp: ₹{grandExpectedTillDate.toLocaleString('en-IN')}
                  </div>
                </td>
                {dayTotals.map((tot, idx) => (
                  <td
                    key={idx}
                    className="border-r border-slate-200 px-1 py-2.5 text-center text-[11px] text-slate-700 tabular-nums"
                  >
                    {tot > 0 ? tot : '-'}
                  </td>
                ))}
                <td className="border-l border-slate-300 px-3 py-2.5 text-right text-emerald-800 whitespace-nowrap tabular-nums">
                  ₹{grandMonthPaid.toLocaleString('en-IN')}
                </td>
                <td className="border-l border-slate-200 px-3 py-2.5 text-right text-slate-900 whitespace-nowrap tabular-nums">
                  ₹{grandMonthClosingBal.toLocaleString('en-IN')}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
