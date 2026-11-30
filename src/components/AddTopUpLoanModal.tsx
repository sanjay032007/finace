import React, { useState, useEffect } from 'react';
import { X, PlusCircle } from 'lucide-react';
import {
  AdditionalLoan,
  BorrowerRecord,
  calculate100DayEndDate,
  getBorrowerLoans,
  getCombinedTotalTaken,
  getExpectedDailyAmountOnDate,
  TOTAL_FINANCE_DAYS,
} from '../utils/financeLogic';

interface AddTopUpLoanModalProps {
  isOpen: boolean;
  borrower: BorrowerRecord | null;
  referenceTodayStr: string;
  onClose: () => void;
  onAddLoan: (borrowerId: string, newLoan: AdditionalLoan) => void;
}

export const AddTopUpLoanModal: React.FC<AddTopUpLoanModalProps> = ({
  isOpen,
  borrower,
  referenceTodayStr,
  onClose,
  onAddLoan,
}) => {
  const [amountInput, setAmountInput] = useState('');
  const [dailyInput, setDailyInput] = useState('');
  const [startDate, setStartDate] = useState(referenceTodayStr);
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && borrower) {
      setAmountInput('');
      setDailyInput('');
      setStartDate(referenceTodayStr);
      setNote('');
      setErrorMsg(null);
    }
  }, [isOpen, borrower, referenceTodayStr]);

  if (!isOpen || !borrower) return null;

  const existingLoans = getBorrowerLoans(borrower);
  const currentTotalTaken = getCombinedTotalTaken(borrower);
  const parsedAmount = Number(amountInput);
  const parsedDaily = Number(dailyInput);
  const validAmount = !Number.isNaN(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
  const validDaily = !Number.isNaN(parsedDaily) && parsedDaily > 0 ? parsedDaily : 0;

  const newLoanEndDate =
    startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)
      ? calculate100DayEndDate(startDate)
      : '';

  const activeDailyOnStartDate =
    startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)
      ? getExpectedDailyAmountOnDate(borrower, startDate)
      : borrower.dailyInstallment;

  const handleAmountChange = (val: string) => {
    setAmountInput(val);
    const num = Number(val);
    if (!Number.isNaN(num) && num > 0) {
      setDailyInput(String(Math.round(num / TOTAL_FINANCE_DAYS)));
    } else {
      setDailyInput('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Please enter an additional loan amount greater than 0.');
      return;
    }
    if (Number.isNaN(parsedDaily) || parsedDaily <= 0) {
      setErrorMsg('Daily installment for this loan must be greater than 0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setErrorMsg('Please select a valid date when the additional money was taken.');
      return;
    }

    const newLoan: AdditionalLoan = {
      id: `topup-${Date.now()}`,
      amount: parsedAmount,
      dailyInstallment: parsedDaily,
      startDate,
      note: note.trim() || undefined,
    };

    onAddLoan(borrower.id, newLoan);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-topup-loan-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:max-h-[92vh] sm:rounded-lg">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2
              id="add-topup-loan-title"
              className="flex items-center gap-2 font-display text-base font-bold text-slate-900"
            >
              <PlusCircle className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
              <span>Add Repeat Loan (Took Money Again)</span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              <strong className="text-slate-900">{borrower.name}</strong> ·{' '}
              <span className="font-mono tabular-nums">{borrower.phone}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close repeat loan dialog"
            className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:min-h-0 sm:min-w-0 sm:p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Existing Loans Summary */}
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Existing Loans on This Account ({existingLoans.length})
          </div>
          <div className="mt-1.5 space-y-1 font-mono text-xs tabular-nums">
            {existingLoans.map((loan) => (
              <div key={loan.id} className="flex flex-wrap items-center justify-between gap-2 text-slate-700">
                <span>
                  <strong className="text-slate-900">
                    ₹{loan.amount.toLocaleString('en-IN')}
                  </strong>{' '}
                  (₹{loan.dailyInstallment}/day)
                </span>
                <span className="text-[11px] text-slate-500">
                  {loan.startDate} → {loan.endDate}
                </span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5">
          {errorMsg && (
            <div
              role="alert"
              className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="topup-amount-input"
                className="block text-xs font-medium text-slate-700"
              >
                New Amount Taken (₹)
              </label>
              <input
                id="topup-amount-input"
                type="number"
                min="1"
                step="1"
                required
                value={amountInput}
                onChange={(e) => handleAmountChange(e.target.value)}
                placeholder="e.g. 50000"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="topup-daily-input"
                className="block text-xs font-medium text-slate-700"
              >
                Extra Daily Quota (₹ / day)
              </label>
              <input
                id="topup-daily-input"
                type="number"
                min="1"
                step="1"
                required
                value={dailyInput}
                onChange={(e) => setDailyInput(e.target.value)}
                placeholder="Auto (Amount ÷ 100)"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="topup-start-date"
                className="block text-xs font-medium text-slate-700"
              >
                Date Taken (Day 1 of New 100d)
              </label>
              <input
                id="topup-start-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="topup-end-date"
                className="block text-xs font-medium text-slate-700"
              >
                100th End Date (Auto)
              </label>
              <input
                id="topup-end-date"
                type="text"
                readOnly
                value={newLoanEndDate}
                placeholder="Select start date"
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-800"
              />
            </div>
          </div>

          <div>
            <label htmlFor="topup-note-input" className="block text-xs font-medium text-slate-700">
              Note (Optional)
            </label>
            <input
              id="topup-note-input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Took again in Cash, Sent via SBI"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {/* Live Impact Preview */}
          <div className="rounded-md border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950">
            <div className="font-semibold">Schedule Impact Preview</div>
            <div className="mt-1 grid grid-cols-1 gap-1.5 font-mono text-[11px] tabular-nums sm:grid-cols-2 sm:gap-2">
              <div>
                <span className="font-sans text-slate-600">New Total Taken:</span>{' '}
                <strong>₹{(currentTotalTaken + validAmount).toLocaleString('en-IN')}</strong>
              </div>
              <div>
                <span className="font-sans text-slate-600">Daily Quota From {startDate}:</span>{' '}
                <strong>₹{(activeDailyOnStartDate + validDaily).toLocaleString('en-IN')}/day</strong>
              </div>
            </div>
            <p className="mt-1 text-[11px] text-emerald-800">
              Earlier months before {startDate} stay completely unaffected; daily expected receipts
              increase automatically starting on {startDate}.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-4 sm:flex sm:items-center sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:min-h-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 sm:min-h-0"
            >
              Add Repeat Loan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
