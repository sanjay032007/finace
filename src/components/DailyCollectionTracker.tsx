import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar, IndianRupee } from 'lucide-react';
import {
  BorrowerRecord,
  calculateBorrowerSummary,
  addDaysIso,
  formatLocalIsoDate,
  getExpectedDailyAmountOnDate,
} from '../utils/financeLogic';

interface DailyCollectionTrackerProps {
  borrowers: BorrowerRecord[];
  viewYear: number;
  viewMonth1Indexed: number;
  referenceTodayStr: string;
  onChangeReferenceDate: (nextDateStr: string) => void;
  onOpenReceivePayment: (borrower: BorrowerRecord, dateStr: string) => void;
  onInspectBorrower: (borrower: BorrowerRecord) => void;
  onOpenAddBorrower?: () => void;
}

export const DailyCollectionTracker: React.FC<DailyCollectionTrackerProps> = ({
  borrowers,
  viewYear,
  viewMonth1Indexed,
  referenceTodayStr,
  onChangeReferenceDate,
  onOpenReceivePayment,
  onInspectBorrower,
  onOpenAddBorrower,
}) => {
  const realTodayStr = formatLocalIsoDate(new Date());

  const rows = useMemo(() => {
    return borrowers
      .map((borrower) => {
        const summary = calculateBorrowerSummary(
          borrower,
          viewYear,
          viewMonth1Indexed,
          referenceTodayStr
        );
        const activeDailyRateOnRefDate = getExpectedDailyAmountOnDate(borrower, referenceTodayStr);
        const paidOnRefDate = borrower.payments[referenceTodayStr] || 0;
        const noteOnRefDate = borrower.paymentNotes?.[referenceTodayStr]?.trim() || '';
        return {
          borrower,
          summary,
          activeDailyRateOnRefDate,
          paidOnRefDate,
          noteOnRefDate,
        };
      })
      .sort((a, b) => b.summary.netDueAmount - a.summary.netDueAmount);
  }, [borrowers, viewYear, viewMonth1Indexed, referenceTodayStr]);

  const totals = useMemo(() => {
    let dailyRateToday = 0;
    let totalExpectedTillDate = 0;
    let totalReceivedTillDate = 0;
    let totalNetPendingDue = 0;
    let totalAdvancePaid = 0;
    let totalRemaining100d = 0;
    let paidOnRefDateTotal = 0;
    let peopleWithDue = 0;
    let peopleCleared = 0;

    for (const r of rows) {
      if (r.activeDailyRateOnRefDate > 0) {
        dailyRateToday += r.activeDailyRateOnRefDate;
      }
      totalExpectedTillDate += r.summary.expectedTillToday;
      totalReceivedTillDate += r.summary.totalPaidTillToday;
      totalNetPendingDue += r.summary.netDueAmount;
      totalAdvancePaid += r.summary.advancePaidAmount;
      totalRemaining100d += r.summary.remainingBalance;
      paidOnRefDateTotal += r.paidOnRefDate;

      if (r.summary.netDueAmount > 0) {
        peopleWithDue++;
      } else {
        peopleCleared++;
      }
    }

    return {
      dailyRateToday,
      totalExpectedTillDate,
      totalReceivedTillDate,
      totalNetPendingDue,
      totalAdvancePaid,
      totalRemaining100d,
      paidOnRefDateTotal,
      peopleWithDue,
      peopleCleared,
    };
  }, [rows]);

  return (
    <div className="space-y-4">
      {/* Header & Daily Date Stepper */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
              Should Be Received Till Current Date &amp; Pending Dues
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Updates daily from each person&apos;s 100-day start date and quota. Multi-day catch-up
              payments automatically clear earlier dues.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex w-full items-center justify-between gap-1 rounded-md border border-slate-300 bg-white px-1.5 py-1 sm:w-auto sm:justify-start">
              <button
                type="button"
                onClick={() => onChangeReferenceDate(addDaysIso(referenceTodayStr, -1))}
                aria-label="Previous day"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:min-h-0 sm:min-w-0 sm:p-1"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1.5 px-2 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                <Calendar className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>As of {referenceTodayStr}</span>
              </div>
              <button
                type="button"
                onClick={() => onChangeReferenceDate(addDaysIso(referenceTodayStr, 1))}
                aria-label="Next day"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:min-h-0 sm:min-w-0 sm:p-1"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {referenceTodayStr !== realTodayStr && (
              <button
                type="button"
                onClick={() => onChangeReferenceDate(realTodayStr)}
                className="w-full rounded-md border border-emerald-700 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0 sm:w-auto sm:py-1.5"
              >
                Jump to Today ({realTodayStr})
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Till-Date Collection Summary */}
        <div className="grid grid-cols-2 gap-px bg-slate-200 lg:grid-cols-4">
          <div className="bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
            <div className="text-[11px] text-slate-500 sm:text-xs">
              Should Receive Till{' '}
              <span className="whitespace-nowrap">{referenceTodayStr}</span>
            </div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums sm:text-lg">
              ₹{totals.totalExpectedTillDate.toLocaleString('en-IN')}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
              +₹{totals.dailyRateToday.toLocaleString('en-IN')}/day
            </div>
          </div>

          <div className="bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
            <div className="text-[11px] text-slate-500 sm:text-xs">
              Received Till <span className="whitespace-nowrap">{referenceTodayStr}</span>
            </div>
            <div className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums sm:text-lg">
              ₹{totals.totalReceivedTillDate.toLocaleString('en-IN')}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
              On {referenceTodayStr}: ₹{totals.paidOnRefDateTotal.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
            <div className="text-[11px] text-slate-500 sm:text-xs">Total Pending Due (Net)</div>
            <div
              className={`mt-1 font-mono text-base font-bold tabular-nums sm:text-lg ${
                totals.totalNetPendingDue > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              ₹{totals.totalNetPendingDue.toLocaleString('en-IN')}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {totals.peopleWithDue} due · {totals.peopleCleared} cleared
            </div>
          </div>

          <div className="bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
            <div className="text-[11px] text-slate-500 sm:text-xs">Advance Paid Ahead</div>
            <div className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums sm:text-lg">
              ₹{totals.totalAdvancePaid.toLocaleString('en-IN')}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Tracked separately from dues
            </div>
          </div>
        </div>
      </div>

      {/* Per-Borrower Expected vs Received vs Due Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        {rows.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              No borrower accounts to calculate
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              Add a borrower with their amount taken, daily quota, and start date to automatically
              calculate daily expected receipts and pending dues.
            </p>
            {onOpenAddBorrower && (
              <button
                type="button"
                onClick={onOpenAddBorrower}
                className="mt-4 rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800"
              >
                + Add First Borrower
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Borrower Till-Date Cards */}
            <div className="divide-y divide-slate-200 md:hidden">
              {rows.map(({ borrower, summary, paidOnRefDate, noteOnRefDate }, idx) => {
                const hasDue = summary.netDueAmount > 0;
                const isAhead = summary.advancePaidAmount > 0;

                return (
                  <div key={borrower.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onInspectBorrower(borrower)}
                          className="text-left text-sm font-semibold text-slate-900 hover:text-emerald-700 hover:underline leading-snug"
                        >
                          <span className="mr-1 font-mono text-xs text-slate-400">{idx + 1}.</span>
                          {borrower.name}
                        </button>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {borrower.phone}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono text-[11px] tabular-nums">
                        <div className="font-semibold text-slate-900">
                          Day {summary.elapsedCycleDays}/{summary.totalCycleDays}
                        </div>
                        <div className="text-slate-500">
                          ₹{summary.dailyInstallment.toLocaleString('en-IN')}/d
                          {summary.additionalLoansCount > 0 && (
                            <span className="ml-1 font-sans font-semibold text-amber-700">
                              ({summary.additionalLoansCount + 1}L)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 font-mono text-xs tabular-nums">
                      <div>
                        <div className="font-sans text-[10px] text-slate-500">Should Recv</div>
                        <div className="mt-0.5 font-semibold text-slate-900">
                          ₹{summary.expectedTillToday.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div>
                        <div className="font-sans text-[10px] text-slate-500">Received</div>
                        <div className="mt-0.5 font-semibold text-emerald-700">
                          ₹{summary.totalPaidTillToday.toLocaleString('en-IN')}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-sans text-[10px] text-slate-500">
                          {hasDue ? 'Pending Due' : 'Status'}
                        </div>
                        {hasDue ? (
                          <div className="mt-0.5 font-semibold text-red-600">
                            ₹{summary.netDueAmount.toLocaleString('en-IN')}
                          </div>
                        ) : isAhead ? (
                          <div className="mt-0.5 font-semibold text-emerald-700">
                            +₹{summary.advancePaidAmount.toLocaleString('en-IN')}
                          </div>
                        ) : (
                          <div className="mt-0.5 font-semibold text-emerald-700">₹0 Clear</div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>
                        100d Rem: <strong className="text-slate-700">₹{summary.remainingBalance.toLocaleString('en-IN')}</strong>
                      </span>
                      {hasDue && (
                        <span className="text-red-600 font-sans font-medium">
                          {summary.effectiveDueDays}d behind
                        </span>
                      )}
                      {paidOnRefDate > 0 && (
                        <span className="text-emerald-700">
                          Today: ₹{paidOnRefDate.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>

                    {noteOnRefDate && (
                      <div className="rounded bg-blue-50 px-2.5 py-1 text-[11px] font-medium text-blue-800">
                        Note: {noteOnRefDate}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenReceivePayment(borrower, referenceTodayStr)}
                        className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          hasDue
                            ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                            : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <IndianRupee className="h-3.5 w-3.5" />
                        Enter Amount
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectBorrower(borrower)}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        100d Sheet
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Mobile Daily Totals Footer */}
              <div className="bg-slate-100 px-3.5 py-3 text-xs">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>Daily Totals ({rows.length} Borrowers)</span>
                  <span className="font-mono tabular-nums">
                    ₹{totals.dailyRateToday.toLocaleString('en-IN')}/d
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
                  <div>
                    <div className="font-sans text-[10px] text-slate-500">Expected</div>
                    <div className="font-semibold text-slate-900">
                      ₹{totals.totalExpectedTillDate.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[10px] text-slate-500">Received</div>
                    <div className="font-semibold text-emerald-700">
                      ₹{totals.totalReceivedTillDate.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-sans text-[10px] text-slate-500">Pending Due</div>
                    <div className="font-semibold text-red-600">
                      ₹{totals.totalNetPendingDue.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Desktop Full 9-Column Table */}
            <div className="hidden overflow-x-auto md:block">
              <table
                className="w-full border-collapse text-left text-xs"
                aria-label={`Expected receipts and pending dues as of ${referenceTodayStr}`}
              >
              <thead>
                <tr className="border-b border-slate-300 bg-slate-100 text-slate-700">
                  <th className="w-10 border-r border-slate-200 px-3 py-2.5 text-center font-mono font-semibold">
                    #
                  </th>
                  <th className="min-w-[195px] border-r border-slate-200 px-3 py-2.5 font-semibold">
                    Borrower Name &amp; Phone
                  </th>
                  <th className="min-w-[115px] border-r border-slate-200 px-3 py-2.5 font-semibold whitespace-nowrap">
                    Cycle Progress
                  </th>
                  <th className="min-w-[92px] border-r border-slate-200 px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Daily Quota
                  </th>
                  <th className="min-w-[140px] border-r border-slate-200 bg-slate-100 px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Should Receive Till Date
                  </th>
                  <th className="min-w-[130px] border-r border-slate-200 px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Received Till Date
                  </th>
                  <th className="min-w-[155px] border-r border-slate-200 px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Pending Due / Status
                  </th>
                  <th className="min-w-[115px] border-r border-slate-200 px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    100d Remaining
                  </th>
                  <th className="min-w-[138px] px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    Record Received
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {rows.map(({ borrower, summary, paidOnRefDate, noteOnRefDate }, idx) => {
                  const hasDue = summary.netDueAmount > 0;
                  const isAhead = summary.advancePaidAmount > 0;

                  return (
                    <tr key={borrower.id} className="hover:bg-slate-50/90">
                      <td className="border-r border-slate-200 px-3 py-2.5 text-center font-mono text-slate-500 tabular-nums">
                        {idx + 1}
                      </td>

                      <td className="border-r border-slate-200 px-3 py-2.5">
                        <button
                          type="button"
                          onClick={() => onInspectBorrower(borrower)}
                          className="text-left font-semibold text-slate-900 hover:text-emerald-700 hover:underline block"
                        >
                          {borrower.name}
                        </button>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {borrower.phone}
                        </div>
                      </td>

                      <td className="border-r border-slate-200 px-3 py-2.5 font-mono text-[11px] text-slate-700 whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-slate-900">
                          Day {summary.elapsedCycleDays} / {summary.totalCycleDays}
                        </div>
                        <div className="text-slate-500">Start: {summary.startDate}</div>
                      </td>

                      <td className="border-r border-slate-200 px-3 py-2.5 text-right font-mono font-medium text-slate-800 whitespace-nowrap tabular-nums">
                        <div>₹{summary.dailyInstallment.toLocaleString('en-IN')}/d</div>
                        {summary.additionalLoansCount > 0 && (
                          <div className="font-sans text-[10px] font-semibold text-amber-700">
                            {summary.additionalLoansCount + 1} loans active
                          </div>
                        )}
                      </td>

                      <td className="border-r border-slate-200 bg-slate-50/70 px-3 py-2.5 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        <div>₹{summary.expectedTillToday.toLocaleString('en-IN')}</div>
                        <div className="text-[10px] font-normal text-slate-500">
                          {summary.additionalLoansCount > 0
                            ? `${summary.additionalLoansCount + 1} loan schedules`
                            : `${summary.elapsedCycleDays}d × ₹${borrower.dailyInstallment}`}
                        </div>
                      </td>

                      <td className="border-r border-slate-200 px-3 py-2.5 text-right font-mono whitespace-nowrap tabular-nums">
                        <div className="font-semibold text-emerald-700">
                          ₹{summary.totalPaidTillToday.toLocaleString('en-IN')}
                        </div>
                        {paidOnRefDate > 0 && (
                          <div className="text-[10px] text-slate-500">
                            Today: ₹{paidOnRefDate.toLocaleString('en-IN')}
                          </div>
                        )}
                        {noteOnRefDate && (
                          <div
                            className="mt-0.5 font-sans text-[10px] font-medium text-blue-700 truncate max-w-[140px] ml-auto"
                            title={noteOnRefDate}
                          >
                            {noteOnRefDate}
                          </div>
                        )}
                      </td>

                      <td className="border-r border-slate-200 px-3 py-2.5 text-right font-mono whitespace-nowrap tabular-nums">
                        {hasDue ? (
                          <div>
                            <div className="font-semibold text-red-600">
                              ₹{summary.netDueAmount.toLocaleString('en-IN')} due
                            </div>
                            <div className="text-[10px] text-red-500">
                              {summary.effectiveDueDays}d behind schedule
                            </div>
                          </div>
                        ) : isAhead ? (
                          <div>
                            <div className="font-semibold text-emerald-700">Due Cleared</div>
                            <div className="text-[10px] text-emerald-600">
                              +₹{summary.advancePaidAmount.toLocaleString('en-IN')} ahead
                            </div>
                          </div>
                        ) : (
                          <div className="font-semibold text-emerald-700">₹0 (On Track)</div>
                        )}
                      </td>

                      <td className="border-r border-slate-200 px-3 py-2.5 text-right font-mono text-slate-800 whitespace-nowrap tabular-nums">
                        <div>₹{summary.remainingBalance.toLocaleString('en-IN')}</div>
                        <div className="text-[10px] text-slate-500">
                          of ₹{summary.totalAmountTaken.toLocaleString('en-IN')}
                        </div>
                      </td>

                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenReceivePayment(borrower, referenceTodayStr)}
                          className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            hasDue
                              ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <IndianRupee className="h-3 w-3" />
                          Enter Amount
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 font-mono text-xs font-semibold text-slate-900">
                  <td
                    colSpan={3}
                    className="border-r border-slate-200 px-3 py-2.5 text-right font-sans"
                  >
                    Daily Totals ({rows.length} Borrowers)
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2.5 text-right tabular-nums">
                    ₹{totals.dailyRateToday.toLocaleString('en-IN')}/d
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2.5 text-right tabular-nums">
                    ₹{totals.totalExpectedTillDate.toLocaleString('en-IN')}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2.5 text-right text-emerald-700 tabular-nums">
                    ₹{totals.totalReceivedTillDate.toLocaleString('en-IN')}
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2.5 text-right text-red-600 tabular-nums">
                    ₹{totals.totalNetPendingDue.toLocaleString('en-IN')} due
                  </td>
                  <td className="border-r border-slate-200 px-3 py-2.5 text-right tabular-nums">
                    ₹{totals.totalRemaining100d.toLocaleString('en-IN')}
                  </td>
                  <td className="px-3 py-2.5 text-right font-sans text-[11px] font-normal text-slate-500">
                    As of {referenceTodayStr}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
};
