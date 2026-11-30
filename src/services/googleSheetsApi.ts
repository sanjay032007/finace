import * as XLSX from 'xlsx';
import {
  BorrowerRecord,
  buildMonthlySpreadsheetMatrix,
  buildPaymentNotesLogMatrix,
  buildSingleBorrowerMonthlyReportMatrices,
  calculateBorrowerSummary,
} from '../utils/financeLogic';
import { getAccessToken } from './googleSheetsAuth';

export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: {
    sheetId: number;
    title: string;
  }[];
}

/**
 * Extracts a Google Spreadsheet ID from either a full Google Sheets URL or a raw ID string.
 */
export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
}

/**
 * Builds the second tab matrix ("100-Day Borrower Summary & Missed Dues")
 * so every borrower has their complete 100-day schedule, start/end dates,
 * total taken, remaining balance, and exact missed due dates listed clearly.
 */
export function buildBorrowerDuesSummaryMatrix(
  borrowers: BorrowerRecord[],
  viewYear: number,
  viewMonth1Indexed: number,
  referenceTodayStr: string
): (string | number)[][] {
  const headers = [
    'Borrower ID',
    'Borrower Name',
    'Phone Number',
    'Start Date (Day 1)',
    'End Date (Day 100)',
    'Total Amount Taken',
    'Daily Payment Quota',
    `Elapsed Days (As of ${referenceTodayStr})`,
    `Should Receive Till ${referenceTodayStr}`,
    `Received Till ${referenceTodayStr}`,
    'Pending Due Amount',
    'Advance Paid',
    'Remaining to be Paid (100d)',
    'Pending Due Days',
    'Uncleared Due Dates (YYYY-MM-DD)',
    'Notes',
  ];

  const rows: (string | number)[][] = [headers];

  for (const b of borrowers) {
    const sum = calculateBorrowerSummary(b, viewYear, viewMonth1Indexed, referenceTodayStr);
    const repeatLoanNote = (b.additionalLoans || [])
      .map((l) => `+₹${l.amount.toLocaleString('en-IN')} on ${l.startDate} (₹${l.dailyInstallment}/d)`)
      .join('; ');
    const combinedNotes = [b.notes, repeatLoanNote].filter(Boolean).join(' | ');
    rows.push([
      b.id,
      b.name,
      b.phone,
      sum.startDate,
      sum.endDate,
      sum.totalAmountTaken,
      sum.dailyInstallment,
      sum.elapsedCycleDays,
      sum.expectedTillToday,
      sum.totalPaidTillToday,
      sum.netDueAmount,
      sum.advancePaidAmount,
      sum.remainingBalance,
      sum.effectiveDueDays,
      sum.missedDueDates.length > 0 ? sum.missedDueDates.join(', ') : 'All Dues Cleared',
      combinedNotes,
    ]);
  }

  return rows;
}

/**
 * Fetches spreadsheet metadata (title, URL, and actual sheet tab names).
 * Never assumes the first tab is named "Sheet1".
 */
export async function fetchSpreadsheetMetadata(rawIdOrUrl: string): Promise<SheetMetadata> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Authentication required. Please sign in with Google first.');
  }

  const spreadsheetId = extractSpreadsheetId(rawIdOrUrl);
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message || `Failed to load spreadsheet (${res.status} ${res.statusText})`
    );
  }

  const data = await res.json();
  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Finance Sheet',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets: (data.sheets || []).map((s: { properties?: { sheetId?: number; title?: string } }) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet1',
    })),
  };
}

/**
 * Creates a brand-new Google Sheet formatted for the 100-Day Daily Finance Tracker,
 * populates both the Monthly Day-by-Day Grid tab and the 100-Day Borrower Dues Summary tab.
 */
export async function createAndPopulateFinanceSpreadsheet(
  sheetTitle: string,
  borrowers: BorrowerRecord[],
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): Promise<SheetMetadata> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Authentication required. Please sign in with Google first.');
  }

  const monthLabel = new Date(Date.UTC(year, month1Indexed - 1, 1)).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const monthlyTabTitle = `${monthLabel} Daily Sheet`;
  const summaryTabTitle = '100-Day Dues & Balances';
  const notesTabTitle = 'Payment Notes Log';

  // 1. Create spreadsheet with three structured tabs
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title: sheetTitle,
      },
      sheets: [
        {
          properties: {
            title: monthlyTabTitle,
            gridProperties: {
              frozenRowCount: 1,
              frozenColumnCount: 3,
            },
          },
        },
        {
          properties: {
            title: summaryTabTitle,
            gridProperties: {
              frozenRowCount: 1,
              frozenColumnCount: 2,
            },
          },
        },
        {
          properties: {
            title: notesTabTitle,
            gridProperties: {
              frozenRowCount: 1,
              frozenColumnCount: 2,
            },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    const errBody = await createRes.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message || `Failed to create Google Sheet (${createRes.status})`
    );
  }

  const createdData = await createRes.json();
  const spreadsheetId: string = createdData.spreadsheetId;

  // 2. Write values to all three tabs using values:batchUpdate
  const monthlyMatrix = buildMonthlySpreadsheetMatrix(
    borrowers,
    year,
    month1Indexed,
    referenceTodayStr
  );
  const summaryMatrix = buildBorrowerDuesSummaryMatrix(
    borrowers,
    year,
    month1Indexed,
    referenceTodayStr
  );
  const notesMatrix = buildPaymentNotesLogMatrix(borrowers);

  const batchValuesRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${monthlyTabTitle}'!A1`,
            values: monthlyMatrix,
          },
          {
            range: `'${summaryTabTitle}'!A1`,
            values: summaryMatrix,
          },
          {
            range: `'${notesTabTitle}'!A1`,
            values: notesMatrix,
          },
        ],
      }),
    }
  );

  if (!batchValuesRes.ok) {
    const errBody = await batchValuesRes.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message || 'Spreadsheet created, but failed to write initial rows.'
    );
  }

  return {
    spreadsheetId,
    title: createdData.properties?.title || sheetTitle,
    spreadsheetUrl:
      createdData.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheets: (createdData.sheets || []).map(
      (s: { properties?: { sheetId?: number; title?: string } }) => ({
        sheetId: s.properties?.sheetId ?? 0,
        title: s.properties?.title || monthlyTabTitle,
      })
    ),
  };
}

/**
 * Overwrites / updates the active tab in an existing Google Sheet with the current month's
 * 100-day daily finance matrix.
 * NOTE: Caller MUST display a confirmation dialog to the user before invoking this function!
 */
export async function syncMonthlyGridToExistingSheet(
  spreadsheetId: string,
  targetTabTitle: string,
  borrowers: BorrowerRecord[],
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): Promise<void> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Authentication required. Please sign in with Google first.');
  }

  const matrix = buildMonthlySpreadsheetMatrix(borrowers, year, month1Indexed, referenceTodayStr);
  const encodedRange = encodeURIComponent(`'${targetTabTitle}'!A1`);

  // Clear existing range first so old trailing rows don't linger
  await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    }
  );

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: `'${targetTabTitle}'!A1`,
        majorDimension: 'ROWS',
        values: matrix,
      }),
    }
  );

  if (!updateRes.ok) {
    const errBody = await updateRes.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message || `Failed to update Google Sheet (${updateRes.status})`
    );
  }
}

/**
 * Reads rows from a selected Google Sheet tab so the user can inspect or import data.
 */
export async function readSheetTabPreview(
  spreadsheetId: string,
  tabTitle: string
): Promise<string[][]> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('Authentication required. Please sign in with Google first.');
  }

  const encodedRange = encodeURIComponent(`'${tabTitle}'!A1:AZ100`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(
      errBody?.error?.message || `Failed to read sheet values (${res.status})`
    );
  }

  const data = await res.json();
  return data.values || [];
}

/**
 * Generates and downloads a real Microsoft Excel (.xlsx) workbook containing:
 * - Sheet 1: The Monthly Day-by-Day Finance Sheet (Name, Phone, Start & End Date, Days 1..28/30/31, Totals, Remaining, Missed Dues)
 * - Sheet 2: The 100-Day Borrower Dues & Balances Summary
 */
export function downloadMonthlyExcelWorkbook(
  borrowers: BorrowerRecord[],
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): void {
  const monthName = new Date(Date.UTC(year, month1Indexed - 1, 1)).toLocaleString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  });

  const monthlyMatrix = buildMonthlySpreadsheetMatrix(
    borrowers,
    year,
    month1Indexed,
    referenceTodayStr
  );
  const duesMatrix = buildBorrowerDuesSummaryMatrix(
    borrowers,
    year,
    month1Indexed,
    referenceTodayStr
  );
  const notesMatrix = buildPaymentNotesLogMatrix(borrowers);

  const wb = XLSX.utils.book_new();

  const wsMonthly = XLSX.utils.aoa_to_sheet(monthlyMatrix);
  // Set readable column widths for the monthly Excel sheet
  const headerCols = monthlyMatrix[0] || [];
  wsMonthly['!cols'] = headerCols.map((_, idx) => {
    if (idx === 0) return { wch: 6 }; // S.No
    if (idx === 1) return { wch: 24 }; // Borrower Name
    if (idx === 2) return { wch: 16 }; // Phone Number
    if (idx === 3 || idx === 4) return { wch: 18 }; // Start Date / End Date
    if (idx === 5) return { wch: 13 }; // Daily Quota
    if (idx === headerCols.length - 1) return { wch: 36 }; // Monthly Payment Notes
    if (idx >= headerCols.length - 7) return { wch: 20 }; // Summary financial & dues columns
    return { wch: 9 }; // Day columns (1..30/31)
  });

  const wsDues = XLSX.utils.aoa_to_sheet(duesMatrix);
  const duesCols = duesMatrix[0] || [];
  wsDues['!cols'] = duesCols.map((_, idx) => {
    if (idx === 1) return { wch: 24 };
    if (idx === 2) return { wch: 16 };
    if (idx === 14) return { wch: 38 }; // Missed Due Dates list
    return { wch: 18 };
  });

  const wsNotes = XLSX.utils.aoa_to_sheet(notesMatrix);
  wsNotes['!cols'] = [
    { wch: 14 }, // Date
    { wch: 24 }, // Borrower Name
    { wch: 16 }, // Phone Number
    { wch: 14 }, // Cycle Day
    { wch: 16 }, // Amount Received
    { wch: 40 }, // Payment Note / Mode
  ];

  XLSX.utils.book_append_sheet(wb, wsMonthly, `${monthName} ${year} Daily Sheet`);
  XLSX.utils.book_append_sheet(wb, wsDues, '100-Day Missed Dues');
  XLSX.utils.book_append_sheet(wb, wsNotes, 'Payment Notes Log');

  const filename = `100-Day-Daily-Finance-${monthName}-${year}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Generates and downloads a dedicated Microsoft Excel (.xlsx) workbook focused on the
 * 100-Day Missed Dues & Balances ledger per person.
 */
export function downloadDuesLedgerExcelWorkbook(
  borrowers: BorrowerRecord[],
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): void {
  const duesMatrix = buildBorrowerDuesSummaryMatrix(
    borrowers,
    year,
    month1Indexed,
    referenceTodayStr
  );

  const wb = XLSX.utils.book_new();
  const wsDues = XLSX.utils.aoa_to_sheet(duesMatrix);
  const duesCols = duesMatrix[0] || [];
  wsDues['!cols'] = duesCols.map((_, idx) => {
    if (idx === 1) return { wch: 24 };
    if (idx === 2) return { wch: 16 };
    if (idx === 13) return { wch: 38 };
    return { wch: 18 };
  });

  XLSX.utils.book_append_sheet(wb, wsDues, '100-Day Missed Dues');
  const filename = `100-Day-Finance-Borrower-Dues-${referenceTodayStr}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Generates and downloads a dedicated Microsoft Excel (.xlsx) monthly report
 * for a single borrower, containing:
 * - Sheet 1: <Month> <Year> Report (Account summary, loan tranches, day-by-day payments & notes)
 * - Sheet 2: Full Schedule (Complete day-by-day history across all active schedule days)
 */
export function downloadSingleBorrowerMonthlyExcel(
  borrower: BorrowerRecord,
  year: number,
  month1Indexed: number,
  referenceTodayStr: string
): void {
  const { monthlyStatementMatrix, fullScheduleMatrix, monthShort } =
    buildSingleBorrowerMonthlyReportMatrices(borrower, year, month1Indexed, referenceTodayStr);

  const wb = XLSX.utils.book_new();

  const wsMonthly = XLSX.utils.aoa_to_sheet(monthlyStatementMatrix);
  wsMonthly['!cols'] = [
    { wch: 30 }, // Date / Summary Label
    { wch: 18 }, // Day / Value
    { wch: 24 }, // Cycle Day / Label 2
    { wch: 18 }, // Daily Quota / Value 2
    { wch: 20 }, // Amount Received
    { wch: 24 }, // Status
    { wch: 20 }, // Repeat Loan Taken
    { wch: 36 }, // Payment Note / Mode
  ];

  const wsFull = XLSX.utils.aoa_to_sheet(fullScheduleMatrix);
  wsFull['!cols'] = [
    { wch: 14 }, // Cycle Day
    { wch: 14 }, // Date
    { wch: 16 }, // Daily Quota
    { wch: 18 }, // Amount Received
    { wch: 22 }, // Status
    { wch: 20 }, // Repeat Loan Taken
    { wch: 38 }, // Payment Note / Mode
  ];

  XLSX.utils.book_append_sheet(wb, wsMonthly, `${monthShort} ${year} Report`);
  XLSX.utils.book_append_sheet(wb, wsFull, 'Full Schedule');

  const safeName =
    borrower.name
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'Borrower';
  const filename = `${safeName}-${monthShort}-${year}-Monthly-Report.xlsx`;
  XLSX.writeFile(wb, filename);
}


