const test = require('node:test');
const assert = require('node:assert/strict');
const simulator = require('../src/simulator.js');

test('projection keeps zero-return cash flow transparent',()=>{
 const r=simulator.project({initialCapital:1000,monthlyIncome:3000,monthlyExpenses:2500,annualReturn:0,inflation:0,years:2});
 assert.equal(r.nominal,13000);
 assert.equal(r.real,13000);
 assert.equal(r.monthlyNet,500);
 assert.equal(r.totalNetContributions,12000);
 assert.equal(r.investmentEffect,0);
 assert.equal(r.rows.length,3);
});

test('projection applies monthly compounding and inflation separately',()=>{
 const r=simulator.project({initialCapital:12000,monthlyIncome:0,monthlyExpenses:0,annualReturn:12,inflation:3,years:1});
 assert.ok(r.nominal>12000);
 assert.ok(r.real<r.nominal);
 assert.equal(r.rows.at(-1).month,12);
});

test('negative monthly cash flow reduces projected capital',()=>{
 const r=simulator.project({initialCapital:10000,monthlyIncome:1000,monthlyExpenses:1500,annualReturn:0,years:1});
 assert.equal(r.nominal,4000);
 assert.equal(r.totalNetContributions,-6000);
});

test('goal timeline handles already reached, achievable and impossible goals',()=>{
 assert.equal(simulator.monthsToGoal({initial:100,target:100,monthlyContribution:0}),0);
 assert.equal(simulator.monthsToGoal({initial:0,target:1200,monthlyContribution:100,annualReturn:0}),12);
 assert.equal(simulator.monthsToGoal({initial:0,target:1200,monthlyContribution:0,annualReturn:5}),null);
});

test('invalid assumptions are rejected rather than silently coerced',()=>{
 assert.throws(()=>simulator.project({initialCapital:-1}),/initialCapital/);
 assert.throws(()=>simulator.project({years:0}),/years/);
 assert.throws(()=>simulator.project({annualReturn:101}),/annualReturn/);
});
