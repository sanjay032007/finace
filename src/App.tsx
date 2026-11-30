import React, { useState, useEffect, useMemo } from 'react';
import { User } from 'firebase/auth';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Download,
  Plus,
  Calendar,
  Table2,
  Clock,
  Users,
  FileSpreadsheet,
} from 'lucide-react';
import {
  AdditionalLoan,
  BorrowerRecord,
  calculateBorrowerSummary,
  getCombinedTotalTaken,
  getDaysInMonth,
  getExpectedDailyAmountOnDate,
  formatLocalIsoDate,
} from './utils/financeLogic';
import { INITIAL_BORROWERS, DEFAULT_REFERENCE_DATE } from './utils/seedData';
import { initAuth, googleSignIn, logout } from './services/googleSheetsAuth';
import { downloadMonthlyExcelWorkbook } from './services/googleSheetsApi';
import {
  downloadFullMonthlySheetPdf,
  downloadSingleBorrowerMonthlyPdf,
} from './services/pdfReports';
import { MonthlyExcelGrid } from './components/MonthlyExcelGrid';
import { DailyCollectionTracker } from './components/DailyCollectionTracker';
import { PersonDuesCardsView } from './components/PersonDuesCardsView';
import { GoogleSheetsPanel } from './components/GoogleSheetsPanel';
import { AddBorrowerModal } from './components/AddBorrowerModal';
import { AddTopUpLoanModal } from './components/AddTopUpLoanModal';
import { BorrowerDuesDrawer } from './components/BorrowerDuesDrawer';
import { ReceivePaymentModal } from './components/ReceivePaymentModal';
import { ConfirmationModal } from './components/ConfirmationModal';

const OLD_STORAGE_KEYS = [
  'centurion_100day_finance_borrowers_v1',
  'centurion_100day_finance_borrowers_v2',
  'centurion_100day_finance_borrowers_v3',
];
const STORAGE_KEY = 'centurion_100day_finance_borrowers_v4';
const AFZAL_NOV4_MIGRATION_KEY = 'centurion_migration_afzal_nov4_v1';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export default function App() {
  // Load borrowers from localStorage (seeded with the entered Oct/Nov 2026 ledger records)
  const [borrowers, setBorrowers] = useState<BorrowerRecord[]>(() => {
    try {
      for (const oldKey of OLD_STORAGE_KEYS) {
        localStorage.removeItem(oldKey);
      }
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // One-time non-destructive migration: add M.D. Afzal's ₹50,000 repeat loan on 2026-11-04
          // while preserving 100% of the user's manually entered payments and notes.
          const alreadyMigrated = localStorage.getItem(AFZAL_NOV4_MIGRATION_KEY);
          if (!alreadyMigrated) {
            const migrated = parsed.map((b: BorrowerRecord) => {
              const isAfzal =
                b.id === 'ledger-01' || b.name.toLowerCase().includes('afzal');
              if (!isAfzal) return b;
              const existingExtras = Array.isArray(b.additionalLoans) ? b.additionalLoans : [];
              const hasNov4Loan = existingExtras.some(
                (l) => l.startDate === '2026-11-04' && l.amount === 50000
              );
              if (hasNov4Loan) return b;
              return {
                ...b,
                additionalLoans: [
                  ...existingExtras,
                  {
                    id: 'topup-afzal-2026-11-04',
                    amount: 50000,
                    dailyInstallment: 500,
                    startDate: '2026-11-04',
                    note: 'Took ₹50,000 again on 4 Nov 2026',
                  },
                ],
              };
            });
            localStorage.setItem(AFZAL_NOV4_MIGRATION_KEY, '1');
            return migrated;
          }
          return parsed;
        }
      }
    } catch {
      // ignore storage read error
    }
    try {
      localStorage.setItem(AFZAL_NOV4_MIGRATION_KEY, '1');
    } catch {
      // ignore
    }
    return INITIAL_BORROWERS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(borrowers));
    } catch {
      // ignore storage write error
    }
  }, [borrowers]);

  // Active Navigation View
  const [activeTab, setActiveTab] = useState<
    'MONTHLY_GRID' | 'TILL_DATE_DUES' | 'PERSON_DUES' | 'GOOGLE_SHEETS'
  >('MONTHLY_GRID');

  // Month & Year state (defaults to current calendar month/year)
  const initialToday = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState<number>(() => initialToday.getFullYear());
  const [viewMonth1Indexed, setViewMonth1Indexed] = useState<number>(
    () => initialToday.getMonth() + 1
  );
  const [referenceTodayStr, setReferenceTodayStr] = useState<string>(DEFAULT_REFERENCE_DATE);

  // Search and status filter
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [duesFilter, setDuesFilter] = useState<'ALL' | 'WITH_DUES' | 'NO_DUES'>('ALL');

  // Modals & Drawer state
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [editingBorrower, setEditingBorrower] = useState<BorrowerRecord | null>(null);
  const [inspectedBorrowerId, setInspectedBorrowerId] = useState<string | null>(null);
  const [borrowerPendingDelete, setBorrowerPendingDelete] = useState<BorrowerRecord | null>(null);
  const [paymentModalTarget, setPaymentModalTarget] = useState<{
    borrowerId: string;
    dateStr: string;
  } | null>(null);
  const [topUpModalBorrowerId, setTopUpModalBorrowerId] = useState<string | null>(null);

  // Google Workspace OAuth state (token cached in memory via googleSheetsAuth.ts)
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In was cancelled or failed.';
      setAuthError(msg);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
  };

  // Month switcher helpers
  const handlePrevMonth = () => {
    if (viewMonth1Indexed === 1) {
      setViewMonth1Indexed(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth1Indexed((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth1Indexed === 12) {
      setViewMonth1Indexed(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth1Indexed((m) => m + 1);
    }
  };

  // Payment mutation handlers
  const handleUpdatePayment = (
    borrowerId: string,
    dateStr: string,
    amount: number,
    note?: string
  ) => {
    setBorrowers((prev) =>
      prev.map((b) => {
        if (b.id !== borrowerId) return b;
        const updatedPayments = { ...b.payments };
        const updatedNotes = { ...(b.paymentNotes || {}) };

        if (amount <= 0) {
          delete updatedPayments[dateStr];
          if (note !== undefined && note.trim()) {
            updatedNotes[dateStr] = note.trim();
          } else {
            delete updatedNotes[dateStr];
          }
        } else {
          updatedPayments[dateStr] = amount;
          if (note !== undefined) {
            if (note.trim()) {
              updatedNotes[dateStr] = note.trim();
            } else {
              delete updatedNotes[dateStr];
            }
          }
        }

        return {
          ...b,
          payments: updatedPayments,
          paymentNotes: Object.keys(updatedNotes).length > 0 ? updatedNotes : undefined,
        };
      })
    );
  };

  const handleOpenReceivePayment = (borrower: BorrowerRecord, dateStr: string) => {
    setPaymentModalTarget({ borrowerId: borrower.id, dateStr });
  };

  const handleMarkAllMissedAsPaid = (borrowerId: string, dates: string[]) => {
    setBorrowers((prev) =>
      prev.map((b) => {
        if (b.id !== borrowerId) return b;
        const updatedPayments = { ...b.payments };
        for (const d of dates) {
          const dayExpected = getExpectedDailyAmountOnDate(b, d);
          updatedPayments[d] = dayExpected > 0 ? dayExpected : b.dailyInstallment;
        }
        return {
          ...b,
          payments: updatedPayments,
        };
      })
    );
  };

  const handleAddAdditionalLoan = (borrowerId: string, newLoan: AdditionalLoan) => {
    setBorrowers((prev) =>
      prev.map((b) => {
        if (b.id !== borrowerId) return b;
        const existing = Array.isArray(b.additionalLoans) ? b.additionalLoans : [];
        return {
          ...b,
          additionalLoans: [...existing, newLoan],
        };
      })
    );
  };

  const handleRemoveAdditionalLoan = (borrowerId: string, loanId: string) => {
    setBorrowers((prev) =>
      prev.map((b) => {
        if (b.id !== borrowerId) return b;
        const nextExtras = (b.additionalLoans || []).filter((l) => l.id !== loanId);
        return {
          ...b,
          additionalLoans: nextExtras.length > 0 ? nextExtras : undefined,
        };
      })
    );
  };

  const handleSaveBorrower = (savedRecord: BorrowerRecord) => {
    setBorrowers((prev) => {
      const exists = prev.some((b) => b.id === savedRecord.id);
      if (exists) {
        return prev.map((b) => (b.id === savedRecord.id ? savedRecord : b));
      }
      return [...prev, savedRecord];
    });
    setEditingBorrower(null);
  };

  const handleConfirmDeleteBorrower = () => {
    if (!borrowerPendingDelete) return;
    const targetId = borrowerPendingDelete.id;
    setBorrowers((prev) => prev.filter((b) => b.id !== targetId));
    if (inspectedBorrowerId === targetId) {
      setInspectedBorrowerId(null);
    }
    if (paymentModalTarget?.borrowerId === targetId) {
      setPaymentModalTarget(null);
    }
    if (topUpModalBorrowerId === targetId) {
      setTopUpModalBorrowerId(null);
    }
    setBorrowerPendingDelete(null);
  };

  // Filtered borrowers and portfolio totals
  const filteredBorrowers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return borrowers.filter((b) => {
      const hasMatchingPaymentNote =
        Boolean(q) &&
        Object.values(b.paymentNotes || {}).some((n) => n.toLowerCase().includes(q));
      const matchesQuery =
        !q ||
        b.name.toLowerCase().includes(q) ||
        b.phone.toLowerCase().includes(q) ||
        (b.notes && b.notes.toLowerCase().includes(q)) ||
        hasMatchingPaymentNote;
      if (!matchesQuery) return false;

      if (duesFilter === 'ALL') return true;
      const summary = calculateBorrowerSummary(b, viewYear, viewMonth1Indexed, referenceTodayStr);
      if (duesFilter === 'WITH_DUES') return summary.netDueAmount > 0;
      if (duesFilter === 'NO_DUES') return summary.netDueAmount === 0;
      return true;
    });
  }, [borrowers, searchQuery, duesFilter, viewYear, viewMonth1Indexed, referenceTodayStr]);

  const portfolioStats = useMemo(() => {
    let totalTaken = 0;
    let totalExpectedTillToday = 0;
    let totalPaidTillToday = 0;
    let totalPaidAllTime = 0;
    let totalPaidThisMonth = 0;
    let totalRemaining = 0;
    let totalNetPendingDue = 0;
    let totalAdvancePaid = 0;
    let activeDailyTarget = 0;
    let borrowersWithDues = 0;

    for (const b of borrowers) {
      const s = calculateBorrowerSummary(b, viewYear, viewMonth1Indexed, referenceTodayStr);
      totalTaken += s.totalAmountTaken;
      totalExpectedTillToday += s.expectedTillToday;
      totalPaidTillToday += s.totalPaidTillToday;
      totalPaidAllTime += s.totalPaidAllTime;
      totalPaidThisMonth += s.totalPaidInMonth;
      totalRemaining += s.remainingBalance;
      totalNetPendingDue += s.netDueAmount;
      totalAdvancePaid += s.advancePaidAmount;
      const activeTodayRate = getExpectedDailyAmountOnDate(b, referenceTodayStr);
      if (activeTodayRate > 0) {
        activeDailyTarget += activeTodayRate;
      }
      if (s.netDueAmount > 0) {
        borrowersWithDues++;
      }
    }

    return {
      totalTaken,
      totalExpectedTillToday,
      totalPaidTillToday,
      totalPaidAllTime,
      totalPaidThisMonth,
      totalRemaining,
      totalNetPendingDue,
      totalAdvancePaid,
      activeDailyTarget,
      borrowersWithDues,
    };
  }, [borrowers, viewYear, viewMonth1Indexed, referenceTodayStr]);

  const inspectedBorrower = useMemo(
    () => borrowers.find((b) => b.id === inspectedBorrowerId) || null,
    [borrowers, inspectedBorrowerId]
  );

  const paymentModalBorrower = useMemo(
    () =>
      paymentModalTarget
        ? borrowers.find((b) => b.id === paymentModalTarget.borrowerId) || null
        : null,
    [borrowers, paymentModalTarget]
  );

  const topUpModalBorrower = useMemo(
    () =>
      topUpModalBorrowerId
        ? borrowers.find((b) => b.id === topUpModalBorrowerId) || null
        : null,
    [borrowers, topUpModalBorrowerId]
  );

  const daysInCurrentMonth = getDaysInMonth(viewYear, viewMonth1Indexed);
  const currentMonthName = MONTH_NAMES[viewMonth1Indexed - 1];
  const liveTodayStr = formatLocalIsoDate(new Date());

  const handleQuickExportExcel = () => {
    downloadMonthlyExcelWorkbook(
      filteredBorrowers,
      viewYear,
      viewMonth1Indexed,
      referenceTodayStr
    );
  };

  const handleQuickExportPdf = () => {
    downloadFullMonthlySheetPdf(
      filteredBorrowers,
      viewYear,
      viewMonth1Indexed,
      referenceTodayStr
    );
  };

  const handleDownloadPersonMonthlyReport = (borrower: BorrowerRecord) => {
    downloadSingleBorrowerMonthlyPdf(borrower, viewYear, viewMonth1Indexed, referenceTodayStr);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-xs md:static md:gap-8 md:px-6 md:py-3.5">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('MONTHLY_GRID');
          }}
          className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-lg"
        >
          Centurion Daily Finance
        </a>

        {/* Zone 2: 4 concise single-line navigation links */}
        <nav
          aria-label="Primary Workspace Navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          <a
            href="#monthly-sheet"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('MONTHLY_GRID');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'MONTHLY_GRID'
                ? 'text-slate-900 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : 'hover:text-slate-900 hover:underline underline-offset-8'
            }`}
          >
            Monthly Sheet
          </a>
          <a
            href="#till-date-dues"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('TILL_DATE_DUES');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'TILL_DATE_DUES'
                ? 'text-slate-900 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : 'hover:text-slate-900 hover:underline underline-offset-8'
            }`}
          >
            Till-Date Expected &amp; Dues
          </a>
          <a
            href="#person-dues"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('PERSON_DUES');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'PERSON_DUES'
                ? 'text-slate-900 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : 'hover:text-slate-900 hover:underline underline-offset-8'
            }`}
          >
            Person 100d Cards
          </a>
          <a
            href="#google-sheets"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('GOOGLE_SHEETS');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'GOOGLE_SHEETS'
                ? 'text-slate-900 underline decoration-emerald-700 decoration-2 underline-offset-8'
                : 'hover:text-slate-900 hover:underline underline-offset-8'
            }`}
          >
            Google Sheets &amp; Excel
          </a>
        </nav>

        {/* Zone 3: 1 primary action button */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setEditingBorrower(null);
              setIsAddModalOpen(true);
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 sm:px-4"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Borrower
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-[1440px] px-3 py-4 pb-24 sm:px-6 sm:py-6 md:pb-8 space-y-4 sm:space-y-5">
        {/* Top Ledger Overview & Daily Expected vs Received KPI Strip */}
        <section
          className={`overflow-hidden rounded-lg border border-slate-200 bg-white ${
            activeTab === 'MONTHLY_GRID' ? '' : 'hidden md:block'
          }`}
        >
          <div className="flex flex-col justify-between gap-3.5 border-b border-slate-200 px-4 py-4 sm:px-6 lg:flex-row lg:items-center">
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold leading-snug text-slate-900 sm:text-xl">
                100-Day Daily Finance Ledger &amp; Monthly Payment Sheet
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                <span>As of {referenceTodayStr}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentMonthName} {viewYear} (1–{daysInCurrentMonth})
                </span>
                <span aria-hidden="true">·</span>
                <span>{borrowers.length} Borrowers</span>
              </div>
            </div>

            {/* Google Sign-In / Export PDF & Excel Actions */}
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {needsAuth || !user ? (
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-2.5">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={isLoggingIn}
                    className="gsi-material-button"
                  >
                    <div className="gsi-material-button-state"></div>
                    <div className="gsi-material-button-content-wrapper">
                      <div className="gsi-material-button-icon">
                        <svg
                          version="1.1"
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 48 48"
                          style={{ display: 'block' }}
                        >
                          <path
                            fill="#EA4335"
                            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                          ></path>
                          <path
                            fill="#4285F4"
                            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                          ></path>
                          <path
                            fill="#FBBC05"
                            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                          ></path>
                          <path
                            fill="#34A853"
                            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                          ></path>
                          <path fill="none" d="M0 0h48v48H0z"></path>
                        </svg>
                      </div>
                      <span className="gsi-material-button-contents">
                        {isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
                      </span>
                      <span style={{ display: 'none' }}>Sign in with Google</span>
                    </div>
                  </button>
                  <div className="flex flex-1 items-center gap-2 sm:flex-none">
                    <button
                      type="button"
                      onClick={handleQuickExportPdf}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0 sm:flex-none sm:px-3.5"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export PDF
                    </button>
                    <button
                      type="button"
                      onClick={handleQuickExportExcel}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 sm:flex-none sm:px-3.5"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export Excel (.XLSX)
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:gap-3">
                  <span className="w-full truncate text-xs text-slate-600 sm:w-auto">
                    Google Sheets Ready: <strong className="text-slate-900">{user.email}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleQuickExportPdf}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('GOOGLE_SHEETS')}
                    className="min-h-[38px] rounded-md bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    Sync to Google Sheets
                  </button>
                  <button
                    type="button"
                    onClick={handleGoogleLogout}
                    className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>

          {authError && (
            <div className="border-b border-red-200 bg-red-50 px-6 py-2 text-xs text-red-700">
              {authError}
            </div>
          )}

          {/* 5-Column Financial KPI Strip — Featuring Daily-Updating Expected Till Date & Net Pending Due */}
          <div className="grid grid-cols-2 gap-px bg-slate-200 sm:grid-cols-5">
            <div className="bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
              <div className="text-[11px] text-slate-500 sm:text-xs">Total Taken (100d)</div>
              <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums sm:text-lg">
                ₹{portfolioStats.totalTaken.toLocaleString('en-IN')}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 sm:text-xs">
                {borrowers.length} borrower accounts
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('TILL_DATE_DUES')}
              className="bg-white px-3.5 py-3 text-left hover:bg-slate-50 transition-colors sm:px-5 sm:py-3.5"
            >
              <div className="text-[11px] text-slate-500 sm:text-xs">
                Should Receive Till{' '}
                <span className="whitespace-nowrap">{referenceTodayStr}</span>
              </div>
              <div className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums sm:text-lg">
                ₹{portfolioStats.totalExpectedTillToday.toLocaleString('en-IN')}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-emerald-700 tabular-nums">
                +₹{portfolioStats.activeDailyTarget.toLocaleString('en-IN')}/day →
              </div>
            </button>

            <div className="bg-white px-3.5 py-3 sm:px-5 sm:py-3.5">
              <div className="text-[11px] text-slate-500 sm:text-xs">Received Till Date</div>
              <div className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums sm:text-lg">
                ₹{portfolioStats.totalPaidTillToday.toLocaleString('en-IN')}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                {currentMonthName}: ₹{portfolioStats.totalPaidThisMonth.toLocaleString('en-IN')}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('TILL_DATE_DUES')}
              className="bg-white px-3.5 py-3 text-left hover:bg-slate-50 transition-colors sm:px-5 sm:py-3.5"
            >
              <div className="text-[11px] text-slate-500 sm:text-xs">Pending Due Till Date</div>
              <div
                className={`mt-1 font-mono text-base font-bold tabular-nums sm:text-lg ${
                  portfolioStats.totalNetPendingDue > 0 ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                ₹{portfolioStats.totalNetPendingDue.toLocaleString('en-IN')}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                {portfolioStats.borrowersWithDues} people due
                {portfolioStats.totalAdvancePaid > 0
                  ? ` · +₹${portfolioStats.totalAdvancePaid.toLocaleString('en-IN')} adv`
                  : ''}
              </div>
            </button>

            <div className="col-span-2 flex items-center justify-between bg-white px-3.5 py-3 sm:col-span-1 sm:block sm:px-5 sm:py-3.5">
              <div>
                <div className="text-[11px] text-slate-500 sm:text-xs">Remaining to be Paid</div>
                <div className="mt-0.5 font-mono text-base font-bold text-slate-900 tabular-nums sm:mt-1 sm:text-lg">
                  ₹{portfolioStats.totalRemaining.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-500 sm:mt-0.5 sm:text-left sm:text-xs">
                Total paid: ₹{portfolioStats.totalPaidAllTime.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </section>

        {/* Workspace Controls Bar: View Switcher (Desktop), Month Day Selector, Search & Filters */}
        <section className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:gap-4 sm:p-4 lg:flex-row lg:items-center">
          {/* Left: Desktop Segmented View Switcher & Month Picker */}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {/* Segmented View Switcher — Desktop/Tablet (mobile uses thumb-zone bottom bar) */}
            <div className="hidden md:flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('MONTHLY_GRID')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'MONTHLY_GRID'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Monthly Sheet (1..{daysInCurrentMonth})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('TILL_DATE_DUES')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'TILL_DATE_DUES'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Till-Date Expected &amp; Dues
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('PERSON_DUES')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'PERSON_DUES'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Person 100d Cards ({borrowers.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('GOOGLE_SHEETS')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'GOOGLE_SHEETS'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Google Sheets &amp; Export
              </button>
            </div>

            {/* Month & Year Picker */}
            <div className="flex w-full items-center justify-between gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1 sm:w-auto sm:justify-start">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous Month"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:min-h-0 sm:min-w-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-1">
                <select
                  aria-label="Select Month"
                  value={viewMonth1Indexed}
                  onChange={(e) => setViewMonth1Indexed(Number(e.target.value))}
                  className="bg-transparent px-1.5 py-1 text-xs font-semibold text-slate-900 focus:outline-none"
                >
                  {MONTH_NAMES.map((mName, idx) => {
                    const mNum = idx + 1;
                    const dCount = getDaysInMonth(viewYear, mNum);
                    return (
                      <option key={mNum} value={mNum}>
                        {mName} (1–{dCount} days)
                      </option>
                    );
                  })}
                </select>

                <select
                  aria-label="Select Year"
                  value={viewYear}
                  onChange={(e) => setViewYear(Number(e.target.value))}
                  className="bg-transparent px-1 py-1 font-mono text-xs font-semibold text-slate-900 focus:outline-none"
                >
                  <option value={2025}>2025</option>
                  <option value={2026}>2026</option>
                  <option value={2027}>2027</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next Month"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900 sm:min-h-0 sm:min-w-0"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Right: Search, Dues Filter, Reference Date */}
          <div
            className={`flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 ${
              activeTab === 'GOOGLE_SHEETS' ? 'hidden md:flex' : 'flex'
            }`}
          >
            {/* Search Input */}
            <div className="relative w-full sm:w-auto sm:min-w-[200px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                aria-label="Search borrower by name, phone, or payment note"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, phone, or note..."
                className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none sm:min-h-0 sm:py-1.5"
              />
            </div>

            {/* Dues Status Filter */}
            <div className="grid grid-cols-3 items-center gap-1 rounded-lg bg-slate-100 p-1 sm:flex">
              <button
                type="button"
                onClick={() => setDuesFilter('ALL')}
                className={`min-h-[34px] rounded px-2 py-1 text-center text-xs font-medium transition-colors whitespace-nowrap sm:min-h-0 sm:px-2.5 ${
                  duesFilter === 'ALL'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({borrowers.length})
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter('WITH_DUES')}
                className={`min-h-[34px] rounded px-2 py-1 text-center text-xs font-medium transition-colors whitespace-nowrap sm:min-h-0 sm:px-2.5 ${
                  duesFilter === 'WITH_DUES'
                    ? 'bg-white text-red-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Due ({portfolioStats.borrowersWithDues})
              </button>
              <button
                type="button"
                onClick={() => setDuesFilter('NO_DUES')}
                className={`min-h-[34px] rounded px-2 py-1 text-center text-xs font-medium transition-colors whitespace-nowrap sm:min-h-0 sm:px-2.5 ${
                  duesFilter === 'NO_DUES'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cleared ({borrowers.length - portfolioStats.borrowersWithDues})
              </button>
            </div>

            {/* As-Of Today Date Selector for Daily Expected & Due Calculation */}
            <div className="flex w-full items-center justify-between gap-2 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs sm:w-auto sm:justify-start sm:px-2.5 sm:py-1">
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <label htmlFor="reference-today-input" className="text-slate-600 whitespace-nowrap">
                  As of:
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="reference-today-input"
                  type="date"
                  value={referenceTodayStr}
                  onChange={(e) => {
                    if (e.target.value) setReferenceTodayStr(e.target.value);
                  }}
                  className="bg-transparent font-mono text-xs font-semibold text-slate-900 focus:outline-none"
                />
                {referenceTodayStr !== liveTodayStr && (
                  <button
                    type="button"
                    onClick={() => setReferenceTodayStr(liveTodayStr)}
                    className="text-[11px] font-medium text-emerald-700 hover:underline whitespace-nowrap"
                  >
                    Today
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Active View Content */}
        {activeTab === 'MONTHLY_GRID' && (
          <MonthlyExcelGrid
            borrowers={filteredBorrowers}
            viewYear={viewYear}
            viewMonth1Indexed={viewMonth1Indexed}
            referenceTodayStr={referenceTodayStr}
            onSelectDayCell={handleOpenReceivePayment}
            onInspectBorrower={(b) => setInspectedBorrowerId(b.id)}
            onOpenAddTopUpLoan={(b) => setTopUpModalBorrowerId(b.id)}
            onDownloadBorrowerReport={handleDownloadPersonMonthlyReport}
            onOpenAddBorrower={() => {
              setEditingBorrower(null);
              setIsAddModalOpen(true);
            }}
            onResetFilters={
              searchQuery || duesFilter !== 'ALL'
                ? () => {
                    setSearchQuery('');
                    setDuesFilter('ALL');
                  }
                : undefined
            }
          />
        )}

        {activeTab === 'TILL_DATE_DUES' && (
          <DailyCollectionTracker
            borrowers={filteredBorrowers}
            viewYear={viewYear}
            viewMonth1Indexed={viewMonth1Indexed}
            referenceTodayStr={referenceTodayStr}
            onChangeReferenceDate={setReferenceTodayStr}
            onOpenReceivePayment={handleOpenReceivePayment}
            onInspectBorrower={(b) => setInspectedBorrowerId(b.id)}
            onOpenAddBorrower={() => {
              setEditingBorrower(null);
              setIsAddModalOpen(true);
            }}
          />
        )}

        {activeTab === 'PERSON_DUES' && (
          <PersonDuesCardsView
            borrowers={filteredBorrowers}
            viewYear={viewYear}
            viewMonth1Indexed={viewMonth1Indexed}
            referenceTodayStr={referenceTodayStr}
            onReceivePaymentForDate={handleUpdatePayment}
            onOpenReceivePayment={handleOpenReceivePayment}
            onOpenAddTopUpLoan={(b) => setTopUpModalBorrowerId(b.id)}
            onDownloadPersonReport={handleDownloadPersonMonthlyReport}
            onInspectBorrower={(b) => setInspectedBorrowerId(b.id)}
            onOpenAddBorrower={() => {
              setEditingBorrower(null);
              setIsAddModalOpen(true);
            }}
          />
        )}

        {activeTab === 'GOOGLE_SHEETS' && (
          <GoogleSheetsPanel
            user={user}
            needsAuth={needsAuth}
            isLoggingIn={isLoggingIn}
            onGoogleLogin={handleGoogleLogin}
            onGoogleLogout={handleGoogleLogout}
            borrowers={borrowers}
            viewYear={viewYear}
            viewMonth1Indexed={viewMonth1Indexed}
            referenceTodayStr={referenceTodayStr}
          />
        )}
      </main>

      {/* Modals & Drawers */}
      <AddBorrowerModal
        isOpen={isAddModalOpen}
        referenceTodayStr={referenceTodayStr}
        editingBorrower={editingBorrower}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingBorrower(null);
        }}
        onSave={handleSaveBorrower}
      />

      <AddTopUpLoanModal
        isOpen={Boolean(topUpModalBorrower)}
        borrower={topUpModalBorrower}
        referenceTodayStr={referenceTodayStr}
        onClose={() => setTopUpModalBorrowerId(null)}
        onAddLoan={handleAddAdditionalLoan}
      />

      <ReceivePaymentModal
        isOpen={Boolean(paymentModalTarget && paymentModalBorrower)}
        borrower={paymentModalBorrower}
        initialDateStr={paymentModalTarget?.dateStr || referenceTodayStr}
        viewYear={viewYear}
        viewMonth1Indexed={viewMonth1Indexed}
        referenceTodayStr={referenceTodayStr}
        onClose={() => setPaymentModalTarget(null)}
        onSavePayment={handleUpdatePayment}
      />

      <BorrowerDuesDrawer
        borrower={inspectedBorrower}
        viewYear={viewYear}
        viewMonth1Indexed={viewMonth1Indexed}
        referenceTodayStr={referenceTodayStr}
        onClose={() => setInspectedBorrowerId(null)}
        onUpdatePayment={handleUpdatePayment}
        onOpenReceivePayment={handleOpenReceivePayment}
        onOpenAddTopUpLoan={(b) => setTopUpModalBorrowerId(b.id)}
        onRemoveAdditionalLoan={handleRemoveAdditionalLoan}
        onDownloadBorrowerReport={handleDownloadPersonMonthlyReport}
        onMarkAllMissedAsPaid={handleMarkAllMissedAsPaid}
        onEditBorrower={(b) => {
          setEditingBorrower(b);
          setIsAddModalOpen(true);
        }}
        onRequestDeleteBorrower={(b) => setBorrowerPendingDelete(b)}
      />

      <ConfirmationModal
        isOpen={Boolean(borrowerPendingDelete)}
        title={`Delete Borrower "${borrowerPendingDelete?.name || ''}"?`}
        description="Are you sure you want to remove this borrower and their 100-day daily payment records from the ledger? This action cannot be undone."
        AffectedItemsSummary={
          borrowerPendingDelete
            ? [
                `Borrower: ${borrowerPendingDelete.name} (${borrowerPendingDelete.phone})`,
                `Total Taken: ₹${getCombinedTotalTaken(borrowerPendingDelete).toLocaleString('en-IN')}`,
                `Start Date: ${borrowerPendingDelete.startDate}`,
              ]
            : []
        }
        confirmLabel="Delete Borrower"
        isDestructive={true}
        onConfirm={handleConfirmDeleteBorrower}
        onCancel={() => setBorrowerPendingDelete(null)}
      />

      {/* Mobile Bottom Tab Bar (Thumb-Zone Navigation Anchor, <15% Sticky Cap) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-4 items-center border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => {
            setActiveTab('MONTHLY_GRID');
            window.scrollTo({ top: 0 });
          }}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            activeTab === 'MONTHLY_GRID'
              ? 'text-emerald-700 font-semibold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Table2 className="h-4 w-4" aria-hidden="true" />
          <span>Sheet</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('TILL_DATE_DUES');
            window.scrollTo({ top: 0 });
          }}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            activeTab === 'TILL_DATE_DUES'
              ? 'text-emerald-700 font-semibold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Clock className="h-4 w-4" aria-hidden="true" />
          <span>Till-Date</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('PERSON_DUES');
            window.scrollTo({ top: 0 });
          }}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            activeTab === 'PERSON_DUES'
              ? 'text-emerald-700 font-semibold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          <span>Cards</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('GOOGLE_SHEETS');
            window.scrollTo({ top: 0 });
          }}
          className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
            activeTab === 'GOOGLE_SHEETS'
              ? 'text-emerald-700 font-semibold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
          <span>Export</span>
        </button>
      </nav>
    </div>
  );
}
