const test=require('node:test');
const assert=require('node:assert/strict');
const csv=require('../src/bank-statement-csv.js');
test('parses quoted CSV fields and semicolon delimiter',()=>{const p=csv.parseCsv('Дата;Сума;Опис\n29.12.2026;-125,50;"Кава; центр"');assert.deepEqual(p.headers,['Дата','Сума','Опис']);assert.equal(p.rows[0][2],'Кава; центр')});
test('maps signed decimal amounts to exact minor units',()=>{const p=csv.parseCsv('date,amount,description,id,account\n2026-12-28,-12.34,Groceries,t1,card');const rows=csv.mapRows(p,{date:'date',amount:'amount',description:'description',externalId:'id',externalAccount:'account'},{currency:'UAH',currencyExponent:2});assert.equal(rows[0].amountMinor,-1234);assert.equal(rows[0].kind,'expense');assert.equal(rows[0].externalTransactionId,'t1');assert.equal(rows[0].externalAccountId,'card')});
test('maps positive amounts and comma decimals',()=>{const p=csv.parseCsv('Дата;Сума;Опис\n29.12.2026;123,45;Зарплата');const rows=csv.mapRows(p,{date:'Дата',amount:'Сума',description:'Опис'},{currency:'UAH',currencyExponent:2});assert.equal(rows[0].amountMinor,12345);assert.equal(rows[0].kind,'income')});
test('rejects malformed quoting, missing mappings and invalid rows',()=>{assert.throws(()=>csv.parseCsv('a,b\n"bad,b'));const p=csv.parseCsv('date,amount,description\n2026-12-29,0,test');assert.throws(()=>csv.mapRows(p,{date:'date',amount:'amount',description:'description'},{currency:'UAH',currencyExponent:2}));assert.throws(()=>csv.mapRows(p,{date:'date',amount:'amount',description:'missing'},{currency:'UAH',currencyExponent:2}))});
test('rejects unsupported currencies and ambiguous duplicate headers',()=>{assert.throws(()=>csv.parseCsv('a,A\n1,2'));const p=csv.parseCsv('date,amount,description\n2026-12-29,-1,test');assert.throws(()=>csv.mapRows(p,{date:'date',amount:'amount',description:'description'},{currency:'USDT',currencyExponent:2}))});
test('preserves identical same-day purchases as separate rows',()=>{const p=csv.parseCsv('date,amount,description\n2026-12-29,-5.00,Coffee\n2026-12-29,-5.00,Coffee');const rows=csv.mapRows(p,{date:'date',amount:'amount',description:'description'},{currency:'UAH',currencyExponent:2});assert.equal(rows.length,2);assert.notEqual(rows[0].externalTransactionId,rows[1].externalTransactionId)});

test('rejects impossible calendar dates and accepts leap days',()=>{const p=csv.parseCsv('date,amount,description\n29.02.2024,-1,Valid\n31.02.2026,-1,Invalid');assert.throws(()=>csv.mapRows(p,{date:'date',amount:'amount',description:'description'},{currency:'UAH',currencyExponent:2}),/календарна дата/);const leap=csv.mapRows(csv.parseCsv('date,amount,description\n29.02.2024,-1,Valid'),{date:'date',amount:'amount',description:'description'},{currency:'UAH',currencyExponent:2});assert.equal(new Date(leap[0].bookingDate).toISOString(),'2024-02-29T12:00:00.000Z')});
test('rejects impossible ISO calendar dates',()=>{const p=csv.parseCsv('date,amount,description\n2026-02-30,-1,Invalid');assert.throws(()=>csv.mapRows(p,{date:'date',amount:'amount',description:'description'},{currency:'UAH',currencyExponent:2}),/календарна дата/)});

test('converts decimal text to minor units without floating-point rounding',()=>{
 const p=csv.parseCsv('date,amount,description\\n2026-12-29,0.29,Exact\\n2026-12-29,-1234.56,Grouped');
 const rows=csv.mapRows(p,{date:'date',amount:'amount',description:'description'},{currency:'UAH',currencyExponent:2});
 assert.equal(rows[0].amountMinor,29);assert.equal(rows[1].amountMinor,-123456);
});
test('rejects non-zero precision beyond currency exponent instead of rounding',()=>{
 const p=csv.parseCsv('date,amount,description\\n2026-12-29,1.005,Too precise');
 assert.throws(()=>csv.mapRows(p,{date:'date',amount:'amount',description:'description'},{currency:'UAH',currencyExponent:2}),/більше десяткових знаків/);
});
test('allows redundant trailing zeroes and exact zero-decimal currency amounts',()=>{
 const p=csv.parseCsv('date,amount,description\\n2026-12-29,12.3400,Trailing zeros\\n2026-12-29,1500,JPY');
 const uah=csv.mapRows({headers:p.headers,rows:[p.rows[0]]},{date:'date',amount:'amount',description:'description'},{currency:'UAH',currencyExponent:2});
 const jpy=csv.mapRows({headers:p.headers,rows:[p.rows[1]]},{date:'date',amount:'amount',description:'description'},{currency:'JPY',currencyExponent:0});
 assert.equal(uah[0].amountMinor,1234);assert.equal(jpy[0].amountMinor,1500);
});
