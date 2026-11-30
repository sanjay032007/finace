import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculate100DayEndDate,
  getDaysInMonth,
  getMonthDaysArray,
  getCycleDayNumber,
  evaluateBorrowerDayCell,
  calculateBorrowerSummary,
  calculateMonthEndSummary,
  buildMonthlySpreadsheetMatrix,
  buildPaymentNotesLogMatrix,
  buildSingleBorrowerMonthlyReportMatrices,
  getCombinedTotalTaken,
  getExpectedDailyAmountOnDate,
  BorrowerRecord,
} from './financeLogic';
import { INITIAL_BORROWERS } from './seedData';

test('calculate100DayEndDate calculates exact 100th inclusive calendar day', () => {
  assert.equal(calculate100DayEndDate('2026-11-01'), '2027-02-08');
});

test('getDaysInMonth and getMonthDaysArray adapt to 28, 29, 30, and 31 day months', () => {
  assert.equal(getDaysInMonth(2026, 2), 28);
  assert.equal(getDaysInMonth(2024, 2), 29);
  assert.equal(getDaysInMonth(2026, 11), 30);
  assert.equal(getDaysInMonth(2026, 12), 31);

  const novDays = getMonthDaysArray(2026, 11);
  assert.equal(novDays.length, 30);
  assert.equal(novDays[0], 1);
  assert.equal(novDays[29], 30);
});

test('getCycleDayNumber returns 1..100 inside window and null outside', () => {
  const start = '2026-10-15';
  assert.equal(getCycleDayNumber(start, '2026-10-14'), null);
  assert.equal(getCycleDayNumber(start, '2026-10-15'), 1);
  assert.equal(getCycleDayNumber(start, '2027-01-22'), 100);
  assert.equal(getCycleDayNumber(start, '2027-01-23'), null);
});

test('calculateBorrowerSummary tracks expectedTillToday changing daily and clears dues when next-day combined payment is received', () => {
  const borrower: BorrowerRecord = {
    id: 'b-1',
    name: 'Ramesh Kumar',
    phone: '9848012345',
    totalAmountTaken: 50000,
    dailyInstallment: 500,
    startDate: '2026-11-01',
    payments: {
      '2026-11-01': 500,
      '2026-11-02': 500,
      // 2026-11-03 missed!
      // 2026-11-04 pays BOTH days (1000) -> clears 2026-11-03 due!
      '2026-11-04': 1000,
      // 2026-11-05 missed!
    },
  };

  // On Nov 4: expected = 4 * 500 = 2000, received = 2000 -> due = 0 (Nov 3 cleared!)
  const day4Summary = calculateBorrowerSummary(borrower, 2026, 11, '2026-11-04');
  assert.equal(day4Summary.elapsedCycleDays, 4);
  assert.equal(day4Summary.expectedTillToday, 2000);
  assert.equal(day4Summary.totalPaidTillToday, 2000);
  assert.equal(day4Summary.netDueAmount, 0);
  assert.deepEqual(day4Summary.missedDueDates, []);
  assert.deepEqual(day4Summary.clearedMissedDates, ['2026-11-03']);

  // Verify Nov 3 cell is marked CLEARED_BY_CATCHUP instead of MISSED_DUE
  const nov3Cell = evaluateBorrowerDayCell(borrower, '2026-11-03', '2026-11-04');
  assert.equal(nov3Cell.status, 'CLEARED_BY_CATCHUP');

  // Next day (Nov 5): expected grows automatically to 5 * 500 = 2500 -> due = 500 (only Nov 5!)
  const day5Summary = calculateBorrowerSummary(borrower, 2026, 11, '2026-11-05');
  assert.equal(day5Summary.endDate, '2027-02-08');
  assert.equal(day5Summary.elapsedCycleDays, 5);
  assert.equal(day5Summary.expectedTillToday, 2500);
  assert.equal(day5Summary.totalPaidTillToday, 2000);
  assert.equal(day5Summary.netDueAmount, 500);
  assert.equal(day5Summary.remainingBalance, 48000);
  assert.deepEqual(day5Summary.missedDueDates, ['2026-11-05']);
  assert.deepEqual(day5Summary.missedDuesInMonth, [5]);
  assert.equal(day5Summary.missedAmountTotal, 500);
});

test('evaluateBorrowerDayCell marks paid, missed due, upcoming, and outside window accurately', () => {
  const borrower: BorrowerRecord = {
    id: 'b-2',
    name: 'Suresh Reddy',
    phone: '9848099887',
    totalAmountTaken: 30000,
    dailyInstallment: 300,
    startDate: '2026-11-10',
    payments: {
      '2026-11-10': 300,
    },
  };

  const beforeStart = evaluateBorrowerDayCell(borrower, '2026-11-09', '2026-11-12');
  assert.equal(beforeStart.status, 'OUTSIDE_WINDOW');

  const paidDay = evaluateBorrowerDayCell(borrower, '2026-11-10', '2026-11-12');
  assert.equal(paidDay.status, 'PAID');
  assert.equal(paidDay.isStartDay, true);
  assert.equal(paidDay.cycleDayNumber, 1);

  const missedDay = evaluateBorrowerDayCell(borrower, '2026-11-11', '2026-11-12');
  assert.equal(missedDay.status, 'MISSED_DUE');
  assert.equal(missedDay.cycleDayNumber, 2);

  const upcomingDay = evaluateBorrowerDayCell(borrower, '2026-11-15', '2026-11-12');
  assert.equal(upcomingDay.status, 'UPCOMING');
  assert.equal(upcomingDay.cycleDayNumber, 6);
});

test('buildMonthlySpreadsheetMatrix produces full Excel/Google Sheets matrix with day columns and till-date expected/due', () => {
  const borrowers: BorrowerRecord[] = [
    {
      id: 'b-1',
      name: 'Anitha Devi',
      phone: '9900112233',
      totalAmountTaken: 20000,
      dailyInstallment: 200,
      startDate: '2026-11-01',
      payments: { '2026-11-01': 200 },
      paymentNotes: { '2026-11-01': 'Cash' },
    },
  ];
  const matrix = buildMonthlySpreadsheetMatrix(borrowers, 2026, 11, '2026-11-02');
  assert.equal(matrix.length, 2);
  // Header has 6 prefix cols + 30 days + 9 summary cols (including Nov Payment Notes) = 45 columns
  assert.equal(matrix[0].length, 45);
  assert.equal(matrix[1][1], 'Anitha Devi');
  assert.equal(matrix[1][6], 200); // 1 Nov paid 200
  assert.equal(matrix[1][7], 'DUE'); // 2 Nov missed
  assert.equal(matrix[1][44], '1 Nov: Cash');
});

test('initial 18 borrower accounts include Afzal Nov 4 50k repeat loan while keeping Oct taken at 10,10,000', () => {
  assert.equal(INITIAL_BORROWERS.length, 18);

  // Combined total across all 18 borrowers (₹13,10,000 base + ₹50,000 Afzal Nov 4 top-up = ₹13,60,000)
  const totalTakenAll = INITIAL_BORROWERS.reduce(
    (acc, b) => acc + getCombinedTotalTaken(b),
    0
  );
  assert.equal(totalTakenAll, 1360000);

  // October 2026 active loans taken remains exactly ₹10,10,000 (Afzal's Nov 4 loan is NOT counted in Oct)
  const totalTakenOct = INITIAL_BORROWERS.reduce(
    (acc, b) => acc + calculateMonthEndSummary(b, 2026, 10).takenThroughMonthEnd,
    0
  );
  assert.equal(totalTakenOct, 1010000);

  for (const b of INITIAL_BORROWERS) {
    assert.equal(Object.keys(b.payments).length, 0);
    const summary = calculateBorrowerSummary(b, 2026, 11, '2026-11-28');
    assert.equal(summary.totalPaidAllTime, 0);
    assert.equal(summary.remainingBalance, getCombinedTotalTaken(b));
  }
});

test('calculateMonthEndSummary verifies October closing balance independently of November loans and payments', () => {
  const octBorrower: BorrowerRecord = {
    id: 'oct-1',
    name: 'M.D. Afzal',
    phone: '9949855254',
    totalAmountTaken: 50000,
    dailyInstallment: 500,
    startDate: '2026-10-13',
    payments: {
      '2026-10-13': 500,
      '2026-10-23': 7500,
      '2026-11-03': 2000, // Later month payment should NOT affect Oct 31 closing balance
    },
  };
  const novBorrower: BorrowerRecord = {
    id: 'nov-1',
    name: 'Laxman',
    phone: '9949564442',
    totalAmountTaken: 150000,
    dailyInstallment: 1500,
    startDate: '2026-11-03',
    payments: {},
  };

  const octEnd = calculateMonthEndSummary(octBorrower, 2026, 10);
  assert.equal(octEnd.isActiveInMonth, true);
  assert.equal(octEnd.paidInMonth, 8000);
  assert.equal(octEnd.closingBalanceAtMonthEnd, 42000);
  assert.equal(octEnd.expectedThroughMonthEnd, 9500); // 19 days Oct 13..31 * 500
  assert.equal(octEnd.dueAtMonthEnd, 1500);

  const novLoanInOct = calculateMonthEndSummary(novBorrower, 2026, 10);
  assert.equal(novLoanInOct.isActiveInMonth, false);
  assert.equal(novLoanInOct.closingBalanceAtMonthEnd, 0);
});

test('paymentNotes surface in evaluateBorrowerDayCell and buildPaymentNotesLogMatrix', () => {
  const borrowers: BorrowerRecord[] = [
    {
      id: 'b-note-1',
      name: 'M.D. Afzal',
      phone: '9949855254',
      totalAmountTaken: 50000,
      dailyInstallment: 500,
      startDate: '2026-10-13',
      payments: {
        '2026-10-13': 500,
        '2026-10-14': 1000,
      },
      paymentNotes: {
        '2026-10-13': 'Cash',
        '2026-10-14': 'Sent to other account: SBI',
      },
    },
  ];

  const cell = evaluateBorrowerDayCell(borrowers[0], '2026-10-14', '2026-10-15');
  assert.equal(cell.paymentNote, 'Sent to other account: SBI');

  const log = buildPaymentNotesLogMatrix(borrowers);
  assert.equal(log.length, 3);
  assert.deepEqual(log[1], [
    '2026-10-13',
    'M.D. Afzal',
    '9949855254',
    'Day 1/100',
    500,
    'Cash',
  ]);
  assert.deepEqual(log[2], [
    '2026-10-14',
    'M.D. Afzal',
    '9949855254',
    'Day 2/100',
    1000,
    'Sent to other account: SBI',
  ]);
});

test('additional repeat loan (Afzal +50k on 2026-11-04) dynamically adjusts daily quota, end date, and month closing balances', () => {
  const afzal: BorrowerRecord = {
    id: 'ledger-01',
    name: 'M.D. Afzal',
    phone: '9949855254',
    totalAmountTaken: 50000,
    dailyInstallment: 500,
    startDate: '2026-10-13',
    additionalLoans: [
      {
        id: 'topup-afzal-2026-11-04',
        amount: 50000,
        dailyInstallment: 500,
        startDate: '2026-11-04',
        note: 'Took ₹50,000 again on 4 Nov 2026',
      },
    ],
    payments: {
      '2026-10-20': 8000, // Oct total paid = ₹8,000
      '2026-11-04': 2000, // Pays 2 days (₹1,000/day) on Nov 4
    },
  };

  // Daily quota transitions: ₹500 before Nov 4 -> ₹1,000 on Nov 4..Jan 20 -> ₹500 on Jan 21..Feb 11 -> ₹0 after
  assert.equal(getExpectedDailyAmountOnDate(afzal, '2026-11-03'), 500);
  assert.equal(getExpectedDailyAmountOnDate(afzal, '2026-11-04'), 1000);
  assert.equal(getExpectedDailyAmountOnDate(afzal, '2027-01-20'), 1000);
  assert.equal(getExpectedDailyAmountOnDate(afzal, '2027-01-21'), 500);
  assert.equal(getExpectedDailyAmountOnDate(afzal, '2027-02-11'), 500);
  assert.equal(getExpectedDailyAmountOnDate(afzal, '2027-02-12'), 0);

  // October closing summary is unaffected by the Nov 4 repeat loan
  const octEnd = calculateMonthEndSummary(afzal, 2026, 10);
  assert.equal(octEnd.takenThroughMonthEnd, 50000);
  assert.equal(octEnd.paidInMonth, 8000);
  assert.equal(octEnd.closingBalanceAtMonthEnd, 42000);
  assert.equal(octEnd.expectedThroughMonthEnd, 9500); // 19 days * ₹500

  // November 28 summary reflects both loans (₹1,00,000 taken, ₹1,000/day now, End Date 2027-02-11)
  const novSummary = calculateBorrowerSummary(afzal, 2026, 11, '2026-11-28');
  assert.equal(novSummary.totalAmountTaken, 100000);
  assert.equal(novSummary.dailyInstallment, 1000);
  assert.equal(novSummary.endDate, '2027-02-11');
  assert.equal(novSummary.totalCycleDays, 122);
  // Expected till Nov 28: 22 days (Oct 13..Nov 3) * 500 = 11,000 + 25 days (Nov 4..28) * 1000 = 25,000 -> 36,000
  assert.equal(novSummary.expectedTillToday, 36000);
  assert.equal(novSummary.totalPaidAllTime, 10000);
  assert.equal(novSummary.remainingBalance, 90000);
  assert.equal(novSummary.netDueAmount, 26000);

  // Day cell on Nov 4 detects the +50,000 repeat loan
  const nov4Cell = evaluateBorrowerDayCell(afzal, '2026-11-04', '2026-11-28');
  assert.equal(nov4Cell.expectedAmount, 1000);
  assert.equal(nov4Cell.topUpAmountOnDay, 50000);
  assert.equal(nov4Cell.status, 'PAID');
});

test('buildSingleBorrowerMonthlyReportMatrices builds complete single-person monthly statement and full schedule', () => {
  const afzal: BorrowerRecord = {
    id: 'ledger-01',
    name: 'M.D. Afzal',
    phone: '9949855254',
    totalAmountTaken: 50000,
    dailyInstallment: 500,
    startDate: '2026-10-13',
    additionalLoans: [
      {
        id: 'topup-afzal-2026-11-04',
        amount: 50000,
        dailyInstallment: 500,
        startDate: '2026-11-04',
        note: 'Took ₹50,000 again on 4 Nov 2026',
      },
    ],
    payments: {
      '2026-10-20': 8000,
      '2026-11-04': 2000,
    },
    paymentNotes: {
      '2026-11-04': 'Cash',
    },
  };

  const report = buildSingleBorrowerMonthlyReportMatrices(afzal, 2026, 11, '2026-11-28');
  assert.equal(report.monthShort, 'Nov');
  assert.equal(report.monthLong, 'November');

  // Verify Nov 3 has ₹500 quota and Nov 4 has ₹1,000 quota + ₹50,000 top-up + Cash note
  const nov3Row = report.monthlyStatementMatrix.find((r) => r[0] === '2026-11-03');
  const nov4Row = report.monthlyStatementMatrix.find((r) => r[0] === '2026-11-04');
  const totalRow = report.monthlyStatementMatrix.find((r) => r[0] === 'MONTH TOTAL');

  assert.ok(nov3Row);
  assert.equal(nov3Row[3], 500);
  assert.ok(nov4Row);
  assert.equal(nov4Row[3], 1000);
  assert.equal(nov4Row[4], 2000);
  assert.equal(nov4Row[6], 50000);
  assert.equal(nov4Row[7], 'Cash');

  assert.ok(totalRow);
  // 3 days (Nov 1..3) * 500 + 27 days (Nov 4..30) * 1000 = 1500 + 27000 = 28500
  assert.equal(totalRow[3], 28500);
  assert.equal(totalRow[4], 2000);
  assert.equal(totalRow[6], 50000);

  // Sheet 2 full schedule has header + 122 active days
  assert.equal(report.fullScheduleMatrix.length, 123);
});

