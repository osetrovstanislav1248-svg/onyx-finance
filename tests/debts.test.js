const test=require('node:test');
const assert=require('node:assert/strict');
const debts=require('../src/debts.js');
const base={id:'d1',direction:'receivable',party:'Олена',title:'Позика',amount:10000,currency:'UAH',date:'2026-01-01',dueDate:'2026-02-01',payments:[]};
test('validates debt records and rejects invalid dates, amounts and directions',()=>{
 assert.equal(debts.validateDebt(base).amount,10000);
 assert.throws(()=>debts.validateDebt({...base,amount:0}),/більшою за нуль/);
 assert.throws(()=>debts.validateDebt({...base,direction:'other'}),/Оберіть/);
 assert.throws(()=>debts.validateDebt({...base,dueDate:'2025-12-31'}),/раніше/);
});
test('records partial repayments without allowing overpayment',()=>{
 const first=debts.addPayment(base,{id:'p1',date:'2026-01-10',amount:2500});
 const second=debts.addPayment(first,{id:'p2',date:'2026-01-20',amount:1500});
 assert.equal(debts.outstanding(second),6000);
 assert.throws(()=>debts.addPayment(second,{date:'2026-01-21',amount:6001}),/перевищує/);
});
test('summarizes receivables and payables separately by currency',()=>{
 const payable={...base,id:'d2',direction:'payable',currency:'USD',amount:300,payments:[{amount:50}]};
 const totals=debts.summarize([base,payable]);
 assert.deepEqual(totals,{UAH:{receivable:10000,payable:0},USD:{receivable:0,payable:250}});
});
test('net worth adjustment adds receivables and subtracts liabilities using FX',()=>{
 const rows=[base,{...base,id:'d2',direction:'payable',currency:'USD',amount:100}];
 assert.equal(debts.netWorthAdjustmentUSD(rows,{UAH:0.025,USD:1}),150);
 assert.equal(debts.netWorthAdjustmentUSD(rows,{UAH:0.025}),null);
});
test('fully repaid debts no longer affect balances',()=>{
 const closed={...base,payments:[{amount:10000}]};
 assert.equal(debts.outstanding(closed),0);
 assert.deepEqual(debts.summarize([closed]),{});
});

test('preserves debt instrument type, annual interest rate and contractual terms',()=>{
 const record=debts.validateDebt({...base,instrumentType:'credit',interestRate:'18.5',interestBasis:'fixed',terms:'Щомісячний платіж до 10 числа'});
 assert.equal(record.instrumentType,'credit');
 assert.equal(record.interestRate,18.5);
 assert.equal(record.interestBasis,'fixed');
 assert.equal(record.terms,'Щомісячний платіж до 10 числа');
});
test('rejects invalid instrument types and interest rates',()=>{
 assert.throws(()=>debts.validateDebt({...base,instrumentType:'unknown'}),/вид зобов’язання/);
 assert.throws(()=>debts.validateDebt({...base,interestRate:-1}),/Ставка/);
 assert.throws(()=>debts.validateDebt({...base,interestRate:12,interestBasis:'none'}),/тип/);
});
