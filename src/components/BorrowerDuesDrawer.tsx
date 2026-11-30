import React, { useState } from 'react';
import {
  X,
  Check,
  AlertCircle,
  Edit2,
  Trash2,
  IndianRupee,
  PlusCircle,
  Download,
} from 'lucide-react';
import {
  BorrowerRecord,
  calculateBorrowerSummary,
  addDaysIso,
  getBorrowerLoans,
  getBorrowerScheduleRange,
  getExpectedDailyAmountOnDate,
  getAdditionalLoansStartingOnDate,
} from '../utils/financeLogic';

interface BorrowerDuesDrawerProps {
  borrower: BorrowerRecord | null;
  viewYear: number;
  viewMonth1Indexed: number;
  referenceTodayStr: string;
  onClose: () => void;
  onUpdatePayment: (borrowerId: string, dateStr: string, amount: number, note?: string) => void;
  onOpenReceivePayment: (borrower: BorrowerRecord, dateStr: string) => void;
  onOpenAddTopUpLoan: (borrower: BorrowerRecord) => void;
  onRemoveAdditionalLoan: (borrowerId: string, loanId: string) => void;
  onDownloadBorrowerReport: (borrower: BorrowerRecord) => void;
  onMarkAllMissedAsPaid: (borrowerId: string, dates: string[]) => void;
  onEditBorrower: (borrower: BorrowerRecord) => void;
  onRequestDeleteBorrower: (borrower: BorrowerRecord) => void;
}

export const BorrowerDuesDrawer: React.FC<BorrowerDuesDrawerProps> = ({
  borrower,
  viewYear,
  viewMonth1Indexed,
  referenceTodayStr,
  onClose,
  onUpdatePayment,
  onOpenReceivePayment,
  onOpenAddTopUpLoan,
  onRemoveAdditionalLoan,
  onDownloadBorrowerReport,
  onMarkAllMissedAsPaid,
  onEditBorrower,
  onRequestDeleteBorrower,
}) => {
  const [filterMode, setFilterMode] = useState<
    'ALL_100_DAYS' | 'MISSED_ONLY' | 'PAID_ONLY' | 'WITH_NOTES'
  >('ALL_100_DAYS');

  if (!borrower) return null;

  const summary = calculateBorrowerSummary(
    borrower,
    viewYear,
    viewMonth1Indexed,
    referenceTodayStr
  );

  const clearedSet = new Set(summary.clearedMissedDates);
  const unclearedSet = new Set(summary.missedDueDates);
  const borrowerLoans = getBorrowerLoans(borrower);
  const scheduleRange = getBorrowerScheduleRange(borrower);
  const monthShort = new Date(Date.UTC(viewYear, viewMonth1Indexed - 1, 1)).toLocaleString(
    'en-US',
    { month: 'short', timeZone: 'UTC' }
  );

  // Build all active days across original + any additional loans
  const allScheduledDays = Array.from({ length: scheduleRange.totalSpanDays }, (_, idx) => {
    const cycleDay = idx + 1;
    const dateStr = addDaysIso(scheduleRange.startDate, idx);
    const expectedAmount = getExpectedDailyAmountOnDate(borrower, dateStr);
    if (expectedAmount <= 0) return null;

    const amountPaid = borrower.payments[dateStr] || 0;
    const paymentNote = borrower.paymentNotes?.[dateStr]?.trim() || '';
    const topUpLoans = getAdditionalLoansStartingOnDate(borrower, dateStr);
    const topUpAmount = topUpLoans.reduce((sum, l) => sum + l.amount, 0);
    const isPastOrToday = dateStr <= referenceTodayStr;
    const isClearedByCatchup = isPastOrToday && amountPaid === 0 && clearedSet.has(dateStr);
    const isMissed = unclearedSet.has(dateStr);
    const isPaid = amountPaid >= expectedAmount || (amountPaid > 0 && clearedSet.has(dateStr));
    const isPartial = amountPaid > 0 && amountPaid < expectedAmount && !clearedSet.has(dateStr);

    return {
      cycleDay,
      dateStr,
      expectedAmount,
      amountPaid,
      paymentNote,
      topUpAmount,
      isPastOrToday,
      isClearedByCatchup,
      isMissed,
      isPaid,
      isPartial,
    };
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  const notesCount = allScheduledDays.filter((d) => Boolean(d.paymentNote)).length;

  const filteredDays = allScheduledDays.filter((d) => {
    if (filterMode === 'MISSED_ONLY') return d.isMissed;
    if (filterMode === 'PAID_ONLY') return d.amountPaid > 0 || d.isClearedByCatchup;
    if (filterMode === 'WITH_NOTES') return Boolean(d.paymentNote);
    return true;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-borrower-title"
    >
      <div className="flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-xl">
        {/* Drawer Header — Always cleanly aligned with Close X pinned top-right */}
        <div className="shrink-0 border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="drawer-borrower-title"
                className="truncate font-display text-lg font-bold text-slate-900 sm:text-xl"
              >
                {borrower.name}
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-slate-600 sm:text-xs">
                <span>{borrower.phone}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {summary.startDate} → {summary.endDate} ({summary.totalCycleDays}d)
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close borrower 100-day ledger"
              className="flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-800 sm:border-0 sm:bg-transparent"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenReceivePayment(borrower, referenceTodayStr)}
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap sm:flex-none"
            >
              <IndianRupee className="h-3.5 w-3.5" />
              Enter Amount
            </button>
            <button
              type="button"
              onClick={() => onDownloadBorrowerReport(borrower)}
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap sm:flex-none"
              title={`Download ${monthShort} ${viewYear} PDF report for ${borrower.name}`}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {monthShort} PDF
            </button>
            <button
              type="button"
              onClick={() => onOpenAddTopUpLoan(borrower)}
              className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap"
            >
              <PlusCircle className="h-3.5 w-3.5 text-amber-700" />
              + Took Again
            </button>
            <button
              type="button"
              onClick={() => onEditBorrower(borrower)}
              className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Edit2 className="h-3.5 w-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => onRequestDeleteBorrower(borrower)}
              aria-label={`Delete ${borrower.name}`}
              className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>

        {/* Unified Scrollable Drawer Body so mobile users never get trapped above the day list */}
        <div className="flex-1 overflow-y-auto">
        {/* Financial Summary Strip */}
        <div className="grid grid-cols-2 gap-px border-b border-slate-200 bg-slate-200 sm:grid-cols-4">
          <div className="bg-white px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="text-[11px] text-slate-500 sm:text-xs">Should Receive</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
              ₹{summary.expectedTillToday.toLocaleString('en-IN')}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500">
              {summary.elapsedCycleDays}d · ₹{summary.dailyInstallment}/d
            </div>
          </div>

          <div className="bg-white px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="text-[11px] text-slate-500 sm:text-xs">Received Till Date</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-emerald-700 tabular-nums">
              ₹{summary.totalPaidTillToday.toLocaleString('en-IN')}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500">
              All-time: ₹{summary.totalPaidAllTime.toLocaleString('en-IN')}
            </div>
          </div>

          <div className="bg-white px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="text-[11px] text-slate-500 sm:text-xs">Pending Due</div>
            <div
              className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                summary.netDueAmount > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {summary.netDueAmount > 0
                ? `₹${summary.netDueAmount.toLocaleString('en-IN')}`
                : '₹0 (Cleared)'}
            </div>
            <div
              className={`mt-0.5 font-mono text-[11px] tabular-nums ${
                summary.netDueAmount > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {summary.netDueAmount > 0
                ? `${summary.effectiveDueDays}d behind`
                : summary.advancePaidAmount > 0
                ? `+₹${summary.advancePaidAmount.toLocaleString('en-IN')} ahead`
                : 'On schedule'}
            </div>
          </div>

          <div className="bg-white px-3.5 py-2.5 sm:px-4 sm:py-3">
            <div className="text-[11px] text-slate-500 sm:text-xs">Remaining (Total)</div>
            <div className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
              ₹{summary.remainingBalance.toLocaleString('en-IN')}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500">
              of ₹{summary.totalAmountTaken.toLocaleString('en-IN')} ({summary.completionPercentage}
              %)
            </div>
          </div>
        </div>

        {/* Loan Tranches Breakdown (shown when person took money again) */}
        {borrowerLoans.length > 1 && (
          <div className="border-b border-amber-200 bg-amber-50/60 px-6 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-950">
                Loans Taken on This Account ({borrowerLoans.length} loans · Total ₹
                {summary.totalAmountTaken.toLocaleString('en-IN')})
              </span>
              <button
                type="button"
                onClick={() => onOpenAddTopUpLoan(borrower)}
                className="text-xs font-semibold text-amber-800 hover:underline whitespace-nowrap"
              >
                + Add Another Loan
              </button>
            </div>
            <div className="mt-2 space-y-1.5">
              {borrowerLoans.map((loan) => (
                <div
                  key={loan.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-200/80 bg-white px-3 py-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                    <span className="font-sans font-semibold text-slate-800">{loan.label}:</span>
                    <strong className="text-slate-900">
                      ₹{loan.amount.toLocaleString('en-IN')}
                    </strong>
                    <span className="text-slate-500">(₹{loan.dailyInstallment}/d)</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-600">
                      {loan.startDate} → {loan.endDate}
                    </span>
                    {loan.note && (
                      <span className="font-sans text-[11px] text-slate-500">· {loan.note}</span>
                    )}
                  </div>
                  {!loan.isInitial && (
                    <button
                      type="button"
                      onClick={() => onRemoveAdditionalLoan(borrower.id, loan.id)}
                      className="text-[11px] font-medium text-red-600 hover:underline whitespace-nowrap"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Dedicated Pending Dues Callout per Person */}
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-800">
              Uncleared Due Dates Up To {referenceTodayStr} ({summary.missedDueDates.length} dates):
            </div>
            {summary.missedDueDates.length > 0 && (
              <button
                type="button"
                onClick={() => onMarkAllMissedAsPaid(borrower.id, summary.missedDueDates)}
                className="rounded border border-emerald-700 bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                Clear All Pending Dues
              </button>
            )}
          </div>

          {summary.missedDueDates.length === 0 ? (
            <p className="mt-1.5 text-xs text-emerald-700">
              All dues up to {referenceTodayStr} are cleared!
              {summary.clearedMissedDates.length > 0
                ? ` (${summary.clearedMissedDates.length} earlier skipped day${
                    summary.clearedMissedDates.length === 1 ? '' : 's'
                  } covered by multi-day catch-up payments.)`
                : ''}
            </p>
          ) : (
            <p className="mt-1.5 max-h-20 overflow-y-auto font-mono text-[11px] leading-relaxed text-red-700 sm:max-h-none sm:text-xs">
              {summary.missedDueDates.join(' · ')}
            </p>
          )}
        </div>

        {/* Filter Bar for Full Schedule */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 sm:px-6 sm:py-3">
          <div className="grid w-full grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <button
              type="button"
              onClick={() => setFilterMode('ALL_100_DAYS')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:px-3 sm:py-1 ${
                filterMode === 'ALL_100_DAYS'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Days ({allScheduledDays.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('MISSED_ONLY')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:px-3 sm:py-1 ${
                filterMode === 'MISSED_ONLY'
                  ? 'bg-white text-red-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pending ({summary.missedDueDates.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('PAID_ONLY')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:px-3 sm:py-1 ${
                filterMode === 'PAID_ONLY'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Paid ({summary.paidDaysCount + summary.clearedMissedDates.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('WITH_NOTES')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap sm:px-3 sm:py-1 ${
                filterMode === 'WITH_NOTES'
                  ? 'bg-white text-blue-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Notes ({notesCount})
            </button>
          </div>

          <div className="hidden text-xs text-slate-500 sm:block">
            Click Edit / Note to add Cash or Account note
          </div>
        </div>

        {/* Mobile Card List for Full Schedule (< md) */}
        <div className="divide-y divide-slate-100 px-4 py-2 md:hidden">
          {filteredDays.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No matching days in this filter.
            </div>
          ) : (
            filteredDays.map((item) => (
              <div
                key={item.dateStr}
                className={`py-3 ${item.topUpAmount > 0 ? 'bg-amber-50/40 -mx-4 px-4' : ''}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                      <span className="font-semibold text-slate-900">Day {item.cycleDay}</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-700">{item.dateStr}</span>
                    </div>
                    <div className="mt-1 text-xs">
                      {item.isPaid ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          {item.amountPaid > item.expectedAmount
                            ? 'Received (Catch-up)'
                            : 'Received'}
                        </span>
                      ) : item.isClearedByCatchup ? (
                        <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                          <Check className="h-3.5 w-3.5" />
                          Cleared by Catch-Up
                        </span>
                      ) : item.isPartial ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Partial (₹{item.expectedAmount - item.amountPaid} left)
                        </span>
                      ) : item.isMissed ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                          <AlertCircle className="h-3.5 w-3.5" />
                          DUE ₹{item.expectedAmount}
                        </span>
                      ) : (
                        <span className="text-slate-400">Upcoming (₹{item.expectedAmount}/d)</span>
                      )}
                    </div>
                  </div>

                  <div className="text-right font-mono text-sm font-bold text-slate-900 tabular-nums">
                    ₹{item.amountPaid.toLocaleString('en-IN')}
                  </div>
                </div>

                {item.topUpAmount > 0 && (
                  <div className="mt-1.5 inline-block rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                    +₹{item.topUpAmount.toLocaleString('en-IN')} Taken Again
                  </div>
                )}

                {item.paymentNote && (
                  <div className="mt-1.5 text-xs font-medium text-blue-800">
                    Note: {item.paymentNote}
                  </div>
                )}

                <div className="mt-2 flex items-center gap-2">
                  {item.amountPaid > 0 ? (
                    <button
                      type="button"
                      onClick={() => onUpdatePayment(borrower.id, item.dateStr, 0)}
                      className="min-h-[34px] flex-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700"
                    >
                      Mark ₹0
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdatePayment(borrower.id, item.dateStr, item.expectedAmount)
                      }
                      className="min-h-[34px] flex-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"
                    >
                      Pay ₹{item.expectedAmount}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenReceivePayment(borrower, item.dateStr)}
                    className="min-h-[34px] flex-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    {item.paymentNote || item.amountPaid > 0 ? 'Edit / Note' : 'Amount / Note'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop 100-Day Ledger Table (md+) */}
        <div className="hidden px-6 py-3 md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Day #</th>
                <th className="py-2 px-3 font-medium">Date</th>
                <th className="py-2 px-3 font-medium">Status</th>
                <th className="py-2 px-3 font-medium">Payment Note / Mode</th>
                <th className="py-2 px-3 text-right font-medium">Amount</th>
                <th className="py-2 pl-3 text-right font-medium">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {filteredDays.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center font-sans text-xs text-slate-500">
                    No matching days in this filter.
                  </td>
                </tr>
              ) : (
                filteredDays.map((item) => (
                  <tr
                    key={item.dateStr}
                    className={
                      item.topUpAmount > 0 ? 'bg-amber-50/40 hover:bg-amber-50/70' : 'hover:bg-slate-50'
                    }
                  >
                    <td className="py-2.5 pr-3 font-semibold text-slate-700 whitespace-nowrap tabular-nums">
                      Day {item.cycleDay}
                      {item.cycleDay === 1 && (
                        <span className="ml-1 font-sans text-[11px] font-normal text-slate-500">
                          (Start)
                        </span>
                      )}
                      {item.cycleDay === summary.totalCycleDays && (
                        <span className="ml-1 font-sans text-[11px] font-normal text-slate-500">
                          (End)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-800 whitespace-nowrap tabular-nums">
                      <div>{item.dateStr}</div>
                      {item.topUpAmount > 0 && (
                        <div className="mt-0.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-900">
                          +₹{item.topUpAmount.toLocaleString('en-IN')} Taken Again
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-sans whitespace-nowrap">
                      {item.isPaid ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <Check className="h-3.5 w-3.5" />
                          {item.amountPaid > item.expectedAmount
                            ? 'Received (Catch-up)'
                            : 'Received'}
                        </span>
                      ) : item.isClearedByCatchup ? (
                        <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                          <Check className="h-3.5 w-3.5" />
                          Cleared by Catch-Up
                        </span>
                      ) : item.isPartial ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Partial (₹{item.expectedAmount - item.amountPaid} left)
                        </span>
                      ) : item.isMissed ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Not Received (DUE ₹{item.expectedAmount})
                        </span>
                      ) : (
                        <span className="text-slate-400">Upcoming (₹{item.expectedAmount}/d)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-sans max-w-[180px]">
                      {item.paymentNote ? (
                        <span
                          className="inline-block truncate max-w-[170px] rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800 border border-blue-200"
                          title={item.paymentNote}
                        >
                          {item.paymentNote}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                      ₹{item.amountPaid.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-sans">
                      <div className="flex items-center justify-end gap-2">
                        {item.amountPaid > 0 ? (
                          <button
                            type="button"
                            onClick={() => onUpdatePayment(borrower.id, item.dateStr, 0)}
                            className="text-xs font-medium text-red-600 hover:underline whitespace-nowrap shrink-0"
                          >
                            Mark ₹0
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePayment(borrower.id, item.dateStr, item.expectedAmount)
                            }
                            className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                          >
                            Pay ₹{item.expectedAmount}
                          </button>
                        )}
                        <span className="text-slate-300" aria-hidden="true">
                          |
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenReceivePayment(borrower, item.dateStr)}
                          className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                        >
                          {item.paymentNote || item.amountPaid > 0 ? 'Edit / Note' : 'Amount / Note'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        </div>
      </div>
    </div>
  );
};
