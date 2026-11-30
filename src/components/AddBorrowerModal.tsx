import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import {
  BorrowerRecord,
  calculate100DayEndDate,
  addDaysIso,
  TOTAL_FINANCE_DAYS,
} from '../utils/financeLogic';

interface AddBorrowerModalProps {
  isOpen: boolean;
  referenceTodayStr: string;
  editingBorrower?: BorrowerRecord | null;
  onClose: () => void;
  onSave: (borrower: BorrowerRecord) => void;
}

export const AddBorrowerModal: React.FC<AddBorrowerModalProps> = ({
  isOpen,
  referenceTodayStr,
  editingBorrower,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [totalAmountTaken, setTotalAmountTaken] = useState('');
  const [dailyInstallment, setDailyInstallment] = useState('');
  const [startDate, setStartDate] = useState('');
  const [notes, setNotes] = useState('');
  const [prefillPaidUpToToday, setPrefillPaidUpToToday] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (editingBorrower) {
      setName(editingBorrower.name);
      setPhone(editingBorrower.phone);
      setTotalAmountTaken(String(editingBorrower.totalAmountTaken));
      setDailyInstallment(String(editingBorrower.dailyInstallment));
      setStartDate(editingBorrower.startDate);
      setNotes(editingBorrower.notes || '');
      setPrefillPaidUpToToday(false);
      setErrorMsg(null);
    } else {
      setName('');
      setPhone('');
      setTotalAmountTaken('');
      setDailyInstallment('');
      setStartDate('');
      setNotes('');
      setPrefillPaidUpToToday(false);
      setErrorMsg(null);
    }
  }, [editingBorrower, isOpen]);

  if (!isOpen) return null;

  const endDate =
    startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? calculate100DayEndDate(startDate) : '';

  const handleTotalChange = (val: string) => {
    setTotalAmountTaken(val);
    const num = Number(val);
    if (!Number.isNaN(num) && num > 0) {
      setDailyInstallment(String(Math.round(num / TOTAL_FINANCE_DAYS)));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const totalNum = Number(totalAmountTaken);
    const dailyNum = Number(dailyInstallment);

    if (!trimmedName) {
      setErrorMsg('Please enter the borrower name.');
      return;
    }
    if (!trimmedPhone) {
      setErrorMsg('Please enter the borrower phone number.');
      return;
    }
    if (Number.isNaN(totalNum) || totalNum <= 0) {
      setErrorMsg('Total amount taken must be greater than 0.');
      return;
    }
    if (Number.isNaN(dailyNum) || dailyNum <= 0) {
      setErrorMsg('Daily payment installment must be greater than 0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setErrorMsg('Please select a valid start date.');
      return;
    }

    let payments: Record<string, number> = editingBorrower
      ? { ...editingBorrower.payments }
      : {};

    if (!editingBorrower && prefillPaidUpToToday) {
      payments = {};
      for (let i = 0; i < TOTAL_FINANCE_DAYS; i++) {
        const dStr = addDaysIso(startDate, i);
        if (dStr > referenceTodayStr) break;
        payments[dStr] = dailyNum;
      }
    }

    const record: BorrowerRecord = {
      id: editingBorrower ? editingBorrower.id : `brw-${Date.now()}`,
      name: trimmedName,
      phone: trimmedPhone,
      totalAmountTaken: totalNum,
      dailyInstallment: dailyNum,
      startDate,
      payments,
      paymentNotes: editingBorrower?.paymentNotes
        ? { ...editingBorrower.paymentNotes }
        : undefined,
      additionalLoans: editingBorrower?.additionalLoans
        ? [...editingBorrower.additionalLoans]
        : undefined,
      notes: notes.trim(),
    };

    onSave(record);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-borrower-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-2xl border border-slate-200 bg-white p-4 shadow-lg sm:max-h-[92vh] sm:rounded-lg sm:p-6">
        <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3.5 sm:pb-4">
          <div className="min-w-0">
            <h2
              id="add-borrower-modal-title"
              className="font-display text-base font-semibold text-slate-900 sm:text-lg"
            >
              {editingBorrower ? 'Edit 100-Day Finance Account' : 'Add New 100-Day Finance Borrower'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              End date is automatically calculated for a 100-day daily repayment schedule.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close borrower form"
            className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 sm:min-h-0 sm:min-w-0 sm:p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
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
                htmlFor="borrower-name-input"
                className="block text-xs font-medium text-slate-700"
              >
                Borrower Full Name
              </label>
              <input
                id="borrower-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. K. Suryanarayana"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="borrower-phone-input"
                className="block text-xs font-medium text-slate-700"
              >
                Phone Number
              </label>
              <input
                id="borrower-phone-input"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +91 98480 12345"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="borrower-total-input"
                className="block text-xs font-medium text-slate-700"
              >
                Total Amount Taken (₹)
              </label>
              <input
                id="borrower-total-input"
                type="number"
                min="1"
                step="1"
                value={totalAmountTaken}
                onChange={(e) => handleTotalChange(e.target.value)}
                placeholder="Enter total amount"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="borrower-daily-input"
                className="block text-xs font-medium text-slate-700"
              >
                Daily Payment Quota (₹ / day)
              </label>
              <input
                id="borrower-daily-input"
                type="number"
                min="1"
                step="1"
                value={dailyInstallment}
                onChange={(e) => setDailyInstallment(e.target.value)}
                placeholder="Auto-calculated (Total ÷ 100)"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-md border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="borrower-start-date"
                className="block text-xs font-medium text-slate-700"
              >
                Start Date (Day 1 Taken)
              </label>
              <input
                id="borrower-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="borrower-end-date"
                className="block text-xs font-medium text-slate-700 whitespace-nowrap"
              >
                End Date (100th Day Auto)
              </label>
              <input
                id="borrower-end-date"
                type="text"
                readOnly
                value={endDate}
                placeholder="Select start date"
                className="mt-1 w-full rounded-md border border-slate-200 bg-slate-100 px-3 py-1.5 font-mono text-sm font-semibold text-emerald-800"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="borrower-notes-input"
              className="block text-xs font-medium text-slate-700"
            >
              Shop / Business Location Note (Optional)
            </label>
            <input
              id="borrower-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Market Road Shop #8"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>

          {!editingBorrower && (
            <div className="flex items-center gap-2 pt-1">
              <input
                id="prefill-paid-checkbox"
                type="checkbox"
                checked={prefillPaidUpToToday}
                onChange={(e) => setPrefillPaidUpToToday(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <label htmlFor="prefill-paid-checkbox" className="text-xs text-slate-700">
                Mark elapsed days up to today ({referenceTodayStr}) as paid automatically
              </label>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-4 sm:flex sm:items-center sm:justify-end sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap sm:min-h-0 sm:shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 whitespace-nowrap sm:min-h-0 sm:shrink-0"
            >
              {editingBorrower ? 'Save Changes' : 'Add to Finance Sheet'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
