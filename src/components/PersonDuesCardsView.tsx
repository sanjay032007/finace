import React from 'react';
import { IndianRupee, PlusCircle, Download } from 'lucide-react';
import {
  BorrowerRecord,
  calculateBorrowerSummary,
  getBorrowerLoans,
  getBorrowerScheduleDayNumber,
  getExpectedDailyAmountOnDate,
} from '../utils/financeLogic';

interface PersonDuesCardsViewProps {
  borrowers: BorrowerRecord[];
  viewYear: number;
  viewMonth1Indexed: number;
  referenceTodayStr: string;
  onReceivePaymentForDate: (borrowerId: string, dateStr: string, amount: number) => void;
  onOpenReceivePayment: (borrower: BorrowerRecord, dateStr: string) => void;
  onOpenAddTopUpLoan: (borrower: BorrowerRecord) => void;
  onDownloadPersonReport: (borrower: BorrowerRecord) => void;
  onInspectBorrower: (borrower: BorrowerRecord) => void;
  onOpenAddBorrower?: () => void;
}

export const PersonDuesCardsView: React.FC<PersonDuesCardsViewProps> = ({
  borrowers,
  viewYear,
  viewMonth1Indexed,
  referenceTodayStr,
  onReceivePaymentForDate,
  onOpenReceivePayment,
  onOpenAddTopUpLoan,
  onDownloadPersonReport,
  onInspectBorrower,
  onOpenAddBorrower,
}) => {
  const monthShort = new Date(Date.UTC(viewYear, viewMonth1Indexed - 1, 1)).toLocaleString(
    'en-US',
    { month: 'short', timeZone: 'UTC' }
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 sm:gap-4 sm:px-5 sm:py-3.5">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
            Separate Person-by-Person 100-Day Schedule &amp; Pending Dues
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Every borrower shows how much should be received till {referenceTodayStr}, how much has
            been received, remaining 100-day balance, and any uncleared due days.
          </p>
        </div>
        <div className="font-mono text-xs text-slate-500">
          Reference Date: {referenceTodayStr}
        </div>
      </div>

      {borrowers.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-12 text-center">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            No borrower schedules yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            Add your first 100-day daily finance borrower to generate their separate 100-day start
            and end dates, daily payment ledger, and pending dues breakdown.
          </p>
          {onOpenAddBorrower && (
            <button
              type="button"
              onClick={onOpenAddBorrower}
              className="mt-4 rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              + Add First Borrower
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {borrowers.map((borrower) => {
            const summary = calculateBorrowerSummary(
              borrower,
              viewYear,
              viewMonth1Indexed,
              referenceTodayStr
            );

            return (
              <div
                key={borrower.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-4 sm:p-5"
              >
                <div>
                  {/* Header */}
                  <div className="flex flex-col gap-3 border-b border-slate-200 pb-3.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {borrower.name}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-xs text-slate-600 tabular-nums">
                        <span>{borrower.phone}</span>
                        {borrower.notes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-slate-500">{borrower.notes}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-1.5 sm:shrink-0">
                      <button
                        type="button"
                        onClick={() => onDownloadPersonReport(borrower)}
                        title={`Download ${monthShort} ${viewYear} PDF report for ${borrower.name}`}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap sm:min-h-0 sm:px-2"
                      >
                        <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                        {monthShort} PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAddTopUpLoan(borrower)}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap sm:min-h-0 sm:px-2"
                      >
                        <PlusCircle className="h-3.5 w-3.5 text-amber-700 sm:h-3 sm:w-3" />
                        + Took Again
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenReceivePayment(borrower, referenceTodayStr)}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap sm:min-h-0"
                      >
                        <IndianRupee className="h-3.5 w-3.5 sm:h-3 sm:w-3" />
                        Enter Amount
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectBorrower(borrower)}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap sm:min-h-0"
                      >
                        100d Sheet
                      </button>
                    </div>
                  </div>

                  {/* Schedule Date Range & Progress */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-mono tabular-nums">
                    <div>
                      <span className="font-sans text-slate-500">Start:</span>{' '}
                      <strong className="text-slate-900">{summary.startDate}</strong>
                    </div>
                    <span aria-hidden="true">→</span>
                    <div>
                      <span className="font-sans text-slate-500">
                        End (Day {summary.totalCycleDays}):
                      </span>{' '}
                      <strong className="text-slate-900">{summary.endDate}</strong>
                    </div>
                    <span aria-hidden="true">·</span>
                    <div>
                      Day {summary.elapsedCycleDays} / {summary.totalCycleDays}
                    </div>
                  </div>

                  {/* Multiple Loans Taken Breakdown (when borrower took money again) */}
                  {summary.additionalLoansCount > 0 && (
                    <div className="mt-3 rounded border border-amber-200 bg-amber-50/60 px-3 py-2 text-[11px]">
                      <div className="font-semibold text-amber-950">
                        {summary.additionalLoansCount + 1} Loans Combined (Now ₹
                        {summary.dailyInstallment}/day)
                      </div>
                      <div className="mt-1 space-y-0.5 font-mono text-slate-700 tabular-nums">
                        {getBorrowerLoans(borrower).map((loan) => (
                          <div key={loan.id} className="flex items-center justify-between gap-2">
                            <span>
                              <strong className="text-slate-900">
                                ₹{loan.amount.toLocaleString('en-IN')}
                              </strong>{' '}
                              (₹{loan.dailyInstallment}/d)
                            </span>
                            <span className="text-slate-500">
                              {loan.startDate} → {loan.endDate}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Key Financial Numbers including Should Receive Till Date & Net Due */}
                  <div className="mt-3 grid grid-cols-2 gap-3 border-y border-slate-200 py-3 font-mono text-xs tabular-nums sm:grid-cols-5">
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">Total Taken</div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        ₹{summary.totalAmountTaken.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">Should Receive</div>
                      <div className="mt-0.5 font-semibold text-slate-900">
                        ₹{summary.expectedTillToday.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">Received</div>
                      <div className="mt-0.5 font-semibold text-emerald-700">
                        ₹{summary.totalPaidTillToday.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="font-sans text-[11px] text-slate-500">Pending Due</div>
                      <div
                        className={`mt-0.5 font-semibold ${
                          summary.netDueAmount > 0 ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {summary.netDueAmount > 0
                          ? `₹${summary.netDueAmount.toLocaleString('en-IN')}`
                          : summary.advancePaidAmount > 0
                          ? `+₹${summary.advancePaidAmount.toLocaleString('en-IN')}`
                          : '₹0'}
                      </div>
                    </div>
                    <div className="col-span-2 flex items-center justify-between border-t border-slate-100 pt-2 sm:col-span-1 sm:block sm:border-t-0 sm:pt-0">
                      <div className="font-sans text-[11px] text-slate-500">100d Remaining</div>
                      <div className="font-semibold text-slate-900 sm:mt-0.5">
                        ₹{summary.remainingBalance.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  {/* Pending Dues Breakdown for this Person */}
                  <div className="mt-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {summary.netDueAmount > 0
                          ? `Uncleared Due Days (${summary.effectiveDueDays}d pending):`
                          : 'Due Status:'}
                      </span>
                      {summary.netDueAmount > 0 ? (
                        <span className="font-mono font-semibold text-red-600 tabular-nums">
                          Pending Due: ₹{summary.netDueAmount.toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                          {summary.advancePaidAmount > 0
                            ? `All Dues Cleared (+₹${summary.advancePaidAmount.toLocaleString('en-IN')} ahead)`
                            : 'All Dues Cleared'}
                        </span>
                      )}
                    </div>

                    {summary.clearedMissedDates.length > 0 && (
                      <p className="mt-1 text-[11px] text-teal-700">
                        {summary.clearedMissedDates.length} earlier missed day
                        {summary.clearedMissedDates.length === 1 ? '' : 's'} already cleared by
                        multi-day catch-up payments.
                      </p>
                    )}

                    {summary.netDueAmount === 0 ? (
                      <p className="mt-2 text-xs text-emerald-700">
                        No pending dues up to {referenceTodayStr}. Expected ₹
                        {summary.expectedTillToday.toLocaleString('en-IN')} has been fully covered.
                      </p>
                    ) : (
                      <div className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded border border-slate-200">
                        {summary.missedDueDates.map((dueDate) => {
                          const cDay = getBorrowerScheduleDayNumber(borrower, dueDate);
                          const expectedOnDay =
                            getExpectedDailyAmountOnDate(borrower, dueDate) ||
                            borrower.dailyInstallment;
                          const paidSoFar = borrower.payments[dueDate] || 0;
                          const shortfall = Math.max(0, expectedOnDay - paidSoFar);
                          return (
                            <div
                              key={dueDate}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-mono sm:py-1.5"
                            >
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-800 tabular-nums">
                                <span className="font-semibold text-red-600">{dueDate}</span>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="text-slate-500">
                                  Day {cDay}/{summary.totalCycleDays}
                                </span>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="text-red-700 font-semibold">₹{shortfall}</span>
                              </div>
                              <div className="flex items-center gap-2 font-sans shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onReceivePaymentForDate(borrower.id, dueDate, expectedOnDay)
                                  }
                                  aria-label={`Receive ₹${expectedOnDay} for ${borrower.name} on ${dueDate}`}
                                  className="rounded px-1.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 hover:underline whitespace-nowrap shrink-0"
                                >
                                  Pay ₹{expectedOnDay}
                                </button>
                                <span className="text-slate-300" aria-hidden="true">
                                  |
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenReceivePayment(borrower, dueDate)}
                                  className="rounded px-1.5 py-1 text-xs text-slate-600 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
                                >
                                  Custom
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Recent Payment Notes (Cash / Other Account / Other Person) */}
                  {(() => {
                    const recentNotes = Object.entries(borrower.paymentNotes || {})
                      .filter(([, n]) => Boolean(n && n.trim()))
                      .sort(([a], [b]) => b.localeCompare(a))
                      .slice(0, 3);
                    if (recentNotes.length === 0) return null;
                    return (
                      <div className="mt-3 rounded border border-blue-200 bg-blue-50/50 px-3 py-2">
                        <div className="text-[11px] font-semibold text-blue-900">
                          Recent Payment Notes
                        </div>
                        <div className="mt-1 space-y-1 text-[11px] text-slate-700">
                          {recentNotes.map(([dStr, note]) => (
                            <div key={dStr} className="flex items-center justify-between gap-2">
                              <span className="font-mono text-slate-600 whitespace-nowrap tabular-nums">
                                {dStr} · ₹{(borrower.payments[dStr] || 0).toLocaleString('en-IN')}
                              </span>
                              <span className="truncate font-medium text-blue-800" title={note}>
                                {note}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
