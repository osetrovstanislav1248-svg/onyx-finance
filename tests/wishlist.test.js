const test=require('node:test');
const assert=require('node:assert/strict');
const wishlist=require('../src/wishlist.js');
test('normalizes a valid wishlist item and preserves optional details',()=>{
 const item=wishlist.normalize({id:'w1',title:'Автомобіль',target:800000,saved:120000,currency:'UAH',url:'https://example.com/car',status:'saving',date:'2027-12-01',notes:'Мета'});
 assert.equal(item.title,'Автомобіль');assert.equal(item.url,'https://example.com/car');assert.equal(item.status,'saving');
});
test('rejects invalid prices, saved amounts and unsafe links',()=>{
 assert.throws(()=>wishlist.normalize({title:'X',target:0}));
 assert.throws(()=>wishlist.normalize({title:'X',target:100,saved:101}));
 assert.throws(()=>wishlist.normalize({title:'X',target:100,url:'javascript:alert(1)'}));
});
test('calculates progress, remaining amount and monthly target',()=>{
 const item={target:1000,saved:250,date:'2027-03-01'};
 assert.equal(wishlist.progress(item),25);assert.equal(wishlist.remaining(item),750);
 assert.ok(wishlist.monthlyNeeded(item,new Date('2027-01-15T12:00:00'))>0);
});
test('caps progress and handles missing dates',()=>{
 assert.equal(wishlist.progress({target:100,saved:150}),100);
 assert.equal(wishlist.monthlyNeeded({target:100,saved:0}),null);
});

test('includes linked account allocations in saved amount and progress',()=>{
 const item=wishlist.normalize({title:'Car',target:1000,saved:100,allocations:[{accountId:'cash',amount:300}]});
 assert.equal(wishlist.totalSaved(item),400);assert.equal(wishlist.progress(item),40);assert.equal(wishlist.remaining(item),600);
});
test('ignores invalid linked account allocations',()=>{
 const item=wishlist.normalize({title:'Car',target:1000,allocations:[{accountId:'cash',amount:-10},{accountId:'',amount:50}]});
 assert.equal(wishlist.allocationTotal(item),0);
});
