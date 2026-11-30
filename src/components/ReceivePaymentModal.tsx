import React, { useState, useEffect, useRef } from 'react';
import { X, CheckCircle2, AlertCircle, StickyNote } from 'lucide-react';
import {
  BorrowerRecord,
  calculateBorrowerSummary,
  getBorrowerScheduleDayNumber,
  getExpectedDailyAmountOnDate,
} from '../utils/financeLogic';

interface ReceivePaymentModalProps {
  isOpen: boolean;
  borrower: BorrowerRecord | null;
  initialDateStr: string;
  viewYear: number;
  viewMonth1Indexed: number;
  referenceTodayStr: string;
  onClose: () => void;
  onSavePayment: (borrowerId: string, dateStr: string, amount: number, note?: string) => void;
}

export const ReceivePaymentModal: React.FC<ReceivePaymentModalProps> = ({
  isOpen,
  borrower,
  initialDateStr,
  viewYear,
  viewMonth1Indexed,
  referenceTodayStr,
  onClose,
  onSavePayment,
}) => {
  const [dateStr, setDateStr] = useState(initialDateStr);
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen && borrower) {
      setDateStr(initialDateStr);
      const existing = borrower.payments[initialDateStr] || 0;
      const existingNote = borrower.paymentNotes?.[initialDateStr] || '';
      const quotaForDate =
        getExpectedDailyAmountOnDate(borrower, initialDateStr) || borrower.dailyInstallment;
      setAmountInput(existing > 0 ? String(existing) : String(quotaForDate));
      setNoteInput(existingNote);
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 20);
    }
  }, [isOpen, borrower, initialDateStr]);

  if (!isOpen || !borrower) return null;

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return;
    setDateStr(nextDate);
    const existingOnDate = borrower.payments[nextDate] || 0;
    const existingNoteOnDate = borrower.paymentNotes?.[nextDate] || '';
    const quotaForDate =
      getExpectedDailyAmountOnDate(borrower, nextDate) || borrower.dailyInstallment;
    setAmountInput(existingOnDate > 0 ? String(existingOnDate) : String(quotaForDate));
    setNoteInput(existingNoteOnDate);
  };

  const handleQuickNote = (preset: string, focusForDetails = false) => {
    setNoteInput(preset);
    if (focusForDetails) {
      setTimeout(() => {
        const el = noteInputRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(preset.length, preset.length);
        }
      }, 10);
    }
  };

  const currentSummary = calculateBorrowerSummary(
    borrower,
    viewYear,
    viewMonth1Indexed,
    referenceTodayStr
  );

  const existingAmountOnDate = borrower.payments[dateStr] || 0;
  const parsedAmount = Number(amountInput);
  const validAmount = !Number.isNaN(parsedAmount) && parsedAmount >= 0 ? parsedAmount : 0;

  // Simulate updated borrower state to preview exact new Pending Due & Remaining Balance
  const simulatedPayments = { ...borrower.payments };
  if (validAmount <= 0) {
    delete simulatedPayments[dateStr];
  } else {
    simulatedPayments[dateStr] = validAmount;
  }
  const previewSummary = calculateBorrowerSummary(
    { ...borrower, payments: simulatedPayments },
    viewYear,
    viewMonth1Indexed,
    referenceTodayStr
  );

  const dayQuota = getExpectedDailyAmountOnDate(borrower, dateStr) || borrower.dailyInstallment;
  const cycleDay = getBorrowerScheduleDayNumber(borrower, dateStr);
  // How much to enter on `dateStr` so that Pending Due becomes exactly ₹0
  const amountToClearAllDue =
    dateStr <= referenceTodayStr
      ? existingAmountOnDate + currentSummary.netDueAmount
      : dayQuota;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (Number.isNaN(parsedAmount) || parsedAmount < 0) return;
    onSavePayment(borrower.id, dateStr, parsedAmount, noteInput.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receive-payment-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:max-h-[92vh] sm:rounded-lg">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2
              id="receive-payment-modal-title"
              className="font-display text-base font-bold text-slate-900"
            >
              Enter Received Amount &amp; Note
            </h2>
            <div className="mt-0.5 text-xs text-slate-600">
              <strong className="text-slate-900">{borrower.name}</strong> ·{' '}
              <span className="font-mono tabular-nums">{borrower.phone}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment entry dialog"
            className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:min-h-0 sm:min-w-0 sm:p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Current Till-Date Status Strip */}
        <div className="grid grid-cols-3 gap-px border-b border-slate-200 bg-slate-200 font-mono text-xs tabular-nums">
          <div className="bg-slate-50 px-3.5 py-2.5">
            <div className="font-sans text-[11px] text-slate-500">Should Receive</div>
            <div className="mt-0.5 font-semibold text-slate-900">
              ₹{currentSummary.expectedTillToday.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="bg-slate-50 px-3.5 py-2.5">
            <div className="font-sans text-[11px] text-slate-500">Received Till Date</div>
            <div className="mt-0.5 font-semibold text-emerald-700">
              ₹{currentSummary.totalPaidTillToday.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="bg-slate-50 px-3.5 py-2.5">
            <div className="font-sans text-[11px] text-slate-500">Current Due</div>
            <div
              className={`mt-0.5 font-semibold ${
                currentSummary.netDueAmount > 0 ? 'text-red-600' : 'text-emerald-700'
              }`}
            >
              {currentSummary.netDueAmount > 0
                ? `₹${currentSummary.netDueAmount.toLocaleString('en-IN')}`
                : '₹0 (Cleared)'}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4 sm:p-5">
          {/* Payment Date */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="payment-entry-date"
                className="block text-xs font-medium text-slate-700"
              >
                Payment Date
              </label>
              <input
                id="payment-entry-date"
                type="date"
                value={dateStr}
                onChange={(e) => handleDateChange(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-700">Schedule Day &amp; Quota</div>
              <div className="mt-1 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 tabular-nums">
                {cycleDay !== null
                  ? `Day ${cycleDay}/${currentSummary.totalCycleDays}`
                  : 'Outside schedule'}{' '}
                · ₹{dayQuota}/d
              </div>
            </div>
          </div>

          {/* Amount Received Input */}
          <div>
            <label
              htmlFor="payment-entry-amount"
              className="block text-xs font-medium text-slate-700"
            >
              Amount Received on {dateStr} (₹)
            </label>
            <input
              ref={inputRef}
              id="payment-entry-amount"
              type="number"
              min="0"
              step="1"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={`e.g. ${dayQuota} or ${dayQuota * 2}`}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 font-mono text-base font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Enter combined multi-day payments (e.g. 2 days = ₹
              {(dayQuota * 2).toLocaleString('en-IN')}) to automatically clear
              previous missed dues. Enter 0 to mark unpaid.
            </p>
          </div>

          {/* Quick-Fill Catch-Up Shortcuts */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-slate-500">Quick Fill Amount:</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setAmountInput(String(dayQuota))}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                1 Day (₹{dayQuota.toLocaleString('en-IN')})
              </button>
              <button
                type="button"
                onClick={() => setAmountInput(String(dayQuota * 2))}
                className="rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                2 Days (₹{(dayQuota * 2).toLocaleString('en-IN')})
              </button>
              {currentSummary.netDueAmount > 0 && dateStr <= referenceTodayStr && (
                <button
                  type="button"
                  onClick={() => setAmountInput(String(amountToClearAllDue))}
                  className="rounded border border-emerald-700 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                >
                  Clear Full Due (₹{amountToClearAllDue.toLocaleString('en-IN')})
                </button>
              )}
              {existingAmountOnDate > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setAmountInput('0');
                    setNoteInput('');
                  }}
                  className="rounded border border-red-200 bg-red-50 px-2.5 py-1 font-mono text-xs font-medium text-red-700 hover:bg-red-100 whitespace-nowrap"
                >
                  Mark ₹0
                </button>
              )}
            </div>
          </div>

          {/* Payment Note / Mode (Cash, Other Account, Other Person) */}
          <div className="space-y-1.5 border-t border-slate-200 pt-3.5">
            <label
              htmlFor="payment-entry-note"
              className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
            >
              <StickyNote className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              <span>Payment Note / Mode (Optional)</span>
            </label>
            <input
              ref={noteInputRef}
              id="payment-entry-note"
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="e.g. Cash, Sent to other account (SBI), Paid to Ravi"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => handleQuickNote('Cash')}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  noteInput === 'Cash'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Cash
              </button>
              <button
                type="button"
                onClick={() => handleQuickNote('UPI / Own Account')}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  noteInput === 'UPI / Own Account'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                UPI / Own Account
              </button>
              <button
                type="button"
                onClick={() => handleQuickNote('Sent to other account: ', true)}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  noteInput.toLowerCase().startsWith('sent to other account')
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Other Account
              </button>
              <button
                type="button"
                onClick={() => handleQuickNote('Sent to other person: ', true)}
                className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  noteInput.toLowerCase().startsWith('sent to other person')
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Other Person
              </button>
              {noteInput && (
                <button
                  type="button"
                  onClick={() => setNoteInput('')}
                  className="rounded px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Live Due Impact Preview */}
          <div
            className={`rounded-md border px-3.5 py-2.5 text-xs ${
              previewSummary.netDueAmount === 0
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-slate-50 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium">
                {previewSummary.netDueAmount === 0 ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                )}
                After saving ₹{validAmount.toLocaleString('en-IN')}:
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  previewSummary.netDueAmount === 0 ? 'text-emerald-800' : 'text-red-600'
                }`}
              >
                {previewSummary.netDueAmount === 0
                  ? previewSummary.advancePaidAmount > 0
                    ? `Due Cleared (+₹${previewSummary.advancePaidAmount.toLocaleString('en-IN')} ahead)`
                    : 'Due Cleared (₹0)'
                  : `₹${previewSummary.netDueAmount.toLocaleString('en-IN')} due left`}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-600 tabular-nums">
              <span>New Total Paid: ₹{previewSummary.totalPaidAllTime.toLocaleString('en-IN')}</span>
              <span>
                100d Remaining: ₹{previewSummary.remainingBalance.toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          {/* Footer Actions */}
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
              Save Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
