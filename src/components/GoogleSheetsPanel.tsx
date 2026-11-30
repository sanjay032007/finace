import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  FileSpreadsheet,
  UploadCloud,
  Download,
  ExternalLink,
  RefreshCw,
  LogOut,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { BorrowerRecord } from '../utils/financeLogic';
import {
  SheetMetadata,
  createAndPopulateFinanceSpreadsheet,
  fetchSpreadsheetMetadata,
  syncMonthlyGridToExistingSheet,
  readSheetTabPreview,
  downloadMonthlyExcelWorkbook,
  downloadDuesLedgerExcelWorkbook,
} from '../services/googleSheetsApi';
import {
  downloadFullMonthlySheetPdf,
  downloadSingleBorrowerMonthlyPdf,
} from '../services/pdfReports';
import { ConfirmationModal } from './ConfirmationModal';

interface GoogleSheetsPanelProps {
  user: User | null;
  needsAuth: boolean;
  isLoggingIn: boolean;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  borrowers: BorrowerRecord[];
  viewYear: number;
  viewMonth1Indexed: number;
  referenceTodayStr: string;
}

export const GoogleSheetsPanel: React.FC<GoogleSheetsPanelProps> = ({
  user,
  needsAuth,
  isLoggingIn,
  onGoogleLogin,
  onGoogleLogout,
  borrowers,
  viewYear,
  viewMonth1Indexed,
  referenceTodayStr,
}) => {
  const monthLabel = new Date(Date.UTC(viewYear, viewMonth1Indexed - 1, 1)).toLocaleString(
    'en-US',
    { month: 'long', year: 'numeric', timeZone: 'UTC' }
  );

  const [newSheetTitle, setNewSheetTitle] = useState(
    `100-Day Daily Finance Tracker - ${monthLabel}`
  );
  const [existingSheetInput, setExistingSheetInput] = useState('');
  const [connectedSheet, setConnectedSheet] = useState<SheetMetadata | null>(null);
  const [selectedTabTitle, setSelectedTabTitle] = useState<string>('');
  const [sheetPreviewRows, setSheetPreviewRows] = useState<string[][] | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState<string>(() => borrowers[0]?.id || '');

  const [isBusy, setIsBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Mandatory Confirmation Modal state before overwriting/updating an existing Google Sheet tab
  const [isConfirmSyncOpen, setIsConfirmSyncOpen] = useState(false);

  const handleCreateNewSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSheetTitle.trim()) return;
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const meta = await createAndPopulateFinanceSpreadsheet(
        newSheetTitle.trim(),
        borrowers,
        viewYear,
        viewMonth1Indexed,
        referenceTodayStr
      );
      setConnectedSheet(meta);
      if (meta.sheets.length > 0) {
        setSelectedTabTitle(meta.sheets[0].title);
      }
      setStatusMessage({
        type: 'success',
        text: `Created Google Sheet "${meta.title}" with ${borrowers.length} borrower accounts and daily columns for ${monthLabel}.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create Google Sheet.';
      setStatusMessage({ type: 'error', text: msg });
    } finally {
      setIsBusy(false);
    }
  };

  const handleConnectExistingSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingSheetInput.trim()) return;
    setIsBusy(true);
    setStatusMessage(null);
    setSheetPreviewRows(null);
    try {
      const meta = await fetchSpreadsheetMetadata(existingSheetInput);
      setConnectedSheet(meta);
      const firstTab = meta.sheets[0]?.title || '';
      setSelectedTabTitle(firstTab);
      setStatusMessage({
        type: 'success',
        text: `Connected to "${meta.title}" (${meta.sheets.length} tabs found).`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not load Google Sheet metadata.';
      setStatusMessage({ type: 'error', text: msg });
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmPushUpdate = async () => {
    if (!connectedSheet || !selectedTabTitle) return;
    setIsBusy(true);
    setStatusMessage(null);
    try {
      await syncMonthlyGridToExistingSheet(
        connectedSheet.spreadsheetId,
        selectedTabTitle,
        borrowers,
        viewYear,
        viewMonth1Indexed,
        referenceTodayStr
      );
      setIsConfirmSyncOpen(false);
      setStatusMessage({
        type: 'success',
        text: `Updated tab "${selectedTabTitle}" in "${connectedSheet.title}" with ${borrowers.length} borrower rows for ${monthLabel}.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update Google Sheet.';
      setIsConfirmSyncOpen(false);
      setStatusMessage({ type: 'error', text: msg });
    } finally {
      setIsBusy(false);
    }
  };

  const handleReadPreview = async () => {
    if (!connectedSheet || !selectedTabTitle) return;
    setIsBusy(true);
    setStatusMessage(null);
    try {
      const rows = await readSheetTabPreview(connectedSheet.spreadsheetId, selectedTabTitle);
      setSheetPreviewRows(rows);
      setStatusMessage({
        type: 'success',
        text: `Read ${rows.length} rows from "${selectedTabTitle}".`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to read tab rows.';
      setStatusMessage({ type: 'error', text: msg });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDownloadMonthlyExcel = () => {
    downloadMonthlyExcelWorkbook(borrowers, viewYear, viewMonth1Indexed, referenceTodayStr);
  };

  const handleDownloadDuesSummaryExcel = () => {
    downloadDuesLedgerExcelWorkbook(borrowers, viewYear, viewMonth1Indexed, referenceTodayStr);
  };

  const activeSelectedBorrower =
    borrowers.find((b) => b.id === selectedPersonId) || borrowers[0] || null;

  const handleDownloadMonthlyPdf = () => {
    downloadFullMonthlySheetPdf(borrowers, viewYear, viewMonth1Indexed, referenceTodayStr);
  };

  const handleDownloadSinglePersonReport = () => {
    if (!activeSelectedBorrower) return;
    downloadSingleBorrowerMonthlyPdf(
      activeSelectedBorrower,
      viewYear,
      viewMonth1Indexed,
      referenceTodayStr
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Status & Authentication Bar */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 sm:text-lg">
              Google Sheets Live Integration &amp; PDF / Excel Export
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">
              Sync your 100-day daily finance sheet directly with Google Sheets or download cleanly
              formatted PDF reports and Microsoft Excel (.xlsx) workbooks.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {needsAuth || !user ? (
              <button
                type="button"
                onClick={onGoogleLogin}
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
                    {isLoggingIn ? 'Connecting...' : 'Sign in with Google'}
                  </span>
                  <span style={{ display: 'none' }}>Sign in with Google</span>
                </div>
              </button>
            ) : (
              <div className="flex items-center gap-3">
                <div className="text-right text-xs">
                  <div className="font-semibold text-slate-900">
                    {user.displayName || 'Google Workspace Account'}
                  </div>
                  <div className="text-slate-500">{user.email}</div>
                </div>
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            )}
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className={`mt-4 flex items-center gap-2 rounded-md border px-4 py-3 text-xs font-medium ${
              statusMessage.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Instant Local PDF & Excel Exports */}
        <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="text-xs font-medium text-slate-700">
            Instant Full Sheet Downloads ({borrowers.length} borrowers · {monthLabel})
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <button
              type="button"
              onClick={handleDownloadMonthlyPdf}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap sm:min-h-0 sm:w-auto sm:shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download {monthLabel} Sheet (.PDF)
            </button>
            <button
              type="button"
              onClick={handleDownloadMonthlyExcel}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap sm:min-h-0 sm:w-auto sm:shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download {monthLabel} Excel (.XLSX)
            </button>
            <button
              type="button"
              onClick={handleDownloadDuesSummaryExcel}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap sm:min-h-0 sm:w-auto sm:shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Download 100-Day Missed Dues (.XLSX)
            </button>
          </div>
        </div>

        {/* Single Person Monthly Report PDF Download */}
        {borrowers.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Single Person Monthly Report (.PDF)
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                Download a cleanly aligned, print-ready {monthLabel} PDF statement (daily payments,
                dues, repeat loans &amp; notes) for one borrower.
              </div>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
              <select
                aria-label="Select borrower for single person monthly report"
                value={activeSelectedBorrower?.id || ''}
                onChange={(e) => setSelectedPersonId(e.target.value)}
                className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-emerald-600 focus:outline-none sm:min-h-0 sm:w-auto sm:min-w-[220px]"
              >
                {borrowers.map((b, idx) => (
                  <option key={b.id} value={b.id}>
                    {idx + 1}. {b.name} ({b.phone})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleDownloadSinglePersonReport}
                disabled={!activeSelectedBorrower}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap sm:min-h-0 sm:w-auto sm:shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                Download {monthLabel} Person Report (.PDF)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Two-Column Google Sheets Cloud Actions */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Column 1: Create New Google Sheet */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700 shrink-0" />
            <h3 className="font-display text-sm font-semibold text-slate-900 sm:text-base">
              1. Generate New Google Spreadsheet
            </h3>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Creates a brand-new Google Sheet in your Google account with three frozen-header tabs:
            <strong> {monthLabel} Daily Sheet</strong> (with Day 1..30/31 columns),{' '}
            <strong>100-Day Dues &amp; Balances</strong> (with each person&apos;s missed due dates),
            and <strong>Payment Notes Log</strong> (Cash, Other Account, and Other Person notes).
          </p>

          <form onSubmit={handleCreateNewSheet} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="new-sheet-title-input"
                className="block text-xs font-medium text-slate-700"
              >
                Spreadsheet Title
              </label>
              <input
                id="new-sheet-title-input"
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                disabled={needsAuth || isBusy}
                className="mt-1 min-h-[40px] w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none disabled:bg-slate-100"
              />
            </div>

            <button
              type="submit"
              disabled={needsAuth || isBusy}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap sm:min-h-0 sm:w-auto sm:shrink-0"
            >
              <UploadCloud className="h-4 w-4" />
              {isBusy ? 'Creating in Google Sheets...' : 'Create & Populate Google Sheet'}
            </button>
            {needsAuth && (
              <p className="text-xs text-amber-700">
                Sign in with Google above to create spreadsheets in your Google account.
              </p>
            )}
          </form>
        </div>

        {/* Column 2: Connect & Update Existing Google Sheet */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex items-center gap-2.5">
            <RefreshCw className="h-5 w-5 text-slate-700 shrink-0" />
            <h3 className="font-display text-sm font-semibold text-slate-900 sm:text-base">
              2. Connect Existing Google Sheet
            </h3>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Paste an existing Google Sheets URL or Spreadsheet ID to inspect its tabs or push
            updated daily finance rows.
          </p>

          <form onSubmit={handleConnectExistingSheet} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="existing-sheet-url-input"
                className="block text-xs font-medium text-slate-700"
              >
                Google Sheet URL or Spreadsheet ID
              </label>
              <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                <input
                  id="existing-sheet-url-input"
                  type="text"
                  value={existingSheetInput}
                  onChange={(e) => setExistingSheetInput(e.target.value)}
                  disabled={needsAuth || isBusy}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="min-h-[40px] w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-emerald-600 focus:outline-none disabled:bg-slate-100"
                />
                <button
                  type="submit"
                  disabled={needsAuth || isBusy || !existingSheetInput.trim()}
                  className="min-h-[40px] w-full rounded-md border border-slate-300 bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap sm:min-h-0 sm:w-auto sm:shrink-0"
                >
                  Load Tabs
                </button>
              </div>
            </div>
          </form>

          {connectedSheet && (
            <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between gap-2">
                <div className="truncate text-xs font-semibold text-slate-900">
                  Connected: {connectedSheet.title}
                </div>
                <a
                  href={connectedSheet.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                >
                  Open in Google Sheets
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div>
                <label
                  htmlFor="sheet-tab-selector"
                  className="block text-xs font-medium text-slate-700"
                >
                  Select Target Tab (Discovered from Spreadsheet Metadata)
                </label>
                <select
                  id="sheet-tab-selector"
                  value={selectedTabTitle}
                  onChange={(e) => setSelectedTabTitle(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none"
                >
                  {connectedSheet.sheets.map((s) => (
                    <option key={s.sheetId} value={s.title}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <button
                  type="button"
                  disabled={isBusy || !selectedTabTitle}
                  onClick={() => setIsConfirmSyncOpen(true)}
                  className="min-h-[40px] w-full rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap sm:min-h-0 sm:w-auto sm:shrink-0"
                >
                  Sync {monthLabel} Grid to &ldquo;{selectedTabTitle}&rdquo;
                </button>
                <button
                  type="button"
                  disabled={isBusy || !selectedTabTitle}
                  onClick={handleReadPreview}
                  className="min-h-[40px] w-full rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap sm:min-h-0 sm:w-auto sm:shrink-0"
                >
                  Read Tab Rows
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Preview of Connected Google Sheet Tab Rows */}
      {sheetPreviewRows && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            Google Sheet Tab Data Preview ({selectedTabTitle})
          </h3>
          <div className="mt-3 max-h-72 overflow-auto border border-slate-200">
            <table className="w-full border-collapse text-left font-mono text-xs">
              <tbody>
                {sheetPreviewRows.slice(0, 25).map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className={
                      rIdx === 0
                        ? 'border-b border-slate-300 bg-slate-100 font-semibold text-slate-900'
                        : 'border-b border-slate-100 text-slate-700'
                    }
                  >
                    {row.map((val, cIdx) => (
                      <td
                        key={cIdx}
                        className="border-r border-slate-200 px-2.5 py-1.5 whitespace-nowrap"
                      >
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mandatory User Confirmation Modal before Overwriting / Updating Google Sheet */}
      <ConfirmationModal
        isOpen={isConfirmSyncOpen}
        title={`Update Google Sheet "${connectedSheet?.title || ''}"?`}
        description={`This will overwrite the contents of tab "${selectedTabTitle}" with the current ${monthLabel} 100-day daily finance matrix (${borrowers.length} borrower accounts). Please confirm you want to update this spreadsheet.`}
        AffectedItemsSummary={
          connectedSheet
            ? [
                `Spreadsheet: ${connectedSheet.title}`,
                `Target Tab: ${selectedTabTitle}`,
                `Rows to write: ${borrowers.length + 1} rows (including day headers)`,
              ]
            : []
        }
        confirmLabel="Confirm & Update Sheet"
        isDestructive={false}
        isLoading={isBusy}
        onConfirm={handleConfirmPushUpdate}
        onCancel={() => setIsConfirmSyncOpen(false)}
      />
    </div>
  );
};
