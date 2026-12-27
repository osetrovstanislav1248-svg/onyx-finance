const test = require('node:test');
const assert = require('node:assert/strict');
const cashflow = require('../src/cashflow.js');

test('monthly recurring dates remain anchored to the original day', () => {
  const dates = cashflow.expandOccurrences({date:'2026-01-31',recurrence:'monthly'},'2026-01-01','2026-04-30');
  assert.deepEqual(dates,['2026-01-31','2026-02-28','2026-03-31','2026-04-30']);
});

test('recurring schedule respects an end date and completed occurrences', () => {
  const dates = cashflow.expandOccurrences({date:'2026-12-01',recurrence:'weekly',until:'2026-12-31',completedDates:['2026-12-08']},'2026-12-01','2027-01-31');
  assert.deepEqual(dates,['2026-12-01','2026-12-15','2026-12-22','2026-12-29']);
});

test('interval supports every N months and rejects malformed dates', () => {
  const dates = cashflow.expandOccurrences({date:'2026-01-15',recurrence:'monthly',interval:2},'2026-01-01','2026-07-31');
  assert.deepEqual(dates,['2026-01-15','2026-03-15','2026-05-15','2026-07-15']);
  assert.deepEqual(cashflow.expandOccurrences({date:'2026-02-30',recurrence:'monthly'},'2026-01-01','2026-12-31'),[]);
});

test('one-time events appear once and cancelled events never appear', () => {
  assert.deepEqual(cashflow.expandOccurrences({date:'2026-12-27',recurrence:'none'},'2026-01-01','2027-01-01'),['2026-12-27']);
  assert.deepEqual(cashflow.expandOccurrences({date:'2026-12-27',recurrence:'monthly',status:'cancelled'},'2026-01-01','2027-01-01'),[]);
});

test('currency totals keep inflows and outflows separate and ignore reminders', () => {
  const totals=cashflow.totalsByCurrency([
    {event:{direction:'inflow',amount:100,currency:'UAH'}},
    {event:{direction:'outflow',amount:25,currency:'UAH'}},
    {event:{direction:'outflow',amount:10,currency:'USD'}},
    {event:{direction:'reminder',amount:999,currency:'UAH'}}
  ]);
  assert.deepEqual(totals,{UAH:{inflow:100,outflow:25},USD:{inflow:0,outflow:10}});
});

test('long-running weekly schedules still expand near the requested date', () => {
  const dates = cashflow.expandOccurrences({date:'2000-01-01',recurrence:'weekly'},'2026-12-01','2026-12-31');
  assert.ok(dates.length >= 4);
  assert.ok(dates.every(date => date >= '2026-12-01' && date <= '2026-12-31'));
});
