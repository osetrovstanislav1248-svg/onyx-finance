/* ONYX Finance — transparent what-if financial projections. */
(function(root){
 'use strict';
 const finite=(value,name,min,max)=>{
  const n=Number(value);
  if(!Number.isFinite(n)||n<min||n>max)throw new TypeError(name+' is outside the supported range');
  return n;
 };
 function project(input){
  const p=input&&typeof input==='object'?input:{};
  const initialCapital=finite(p.initialCapital??0,'initialCapital',0,1e15);
  const monthlyIncome=finite(p.monthlyIncome??0,'monthlyIncome',0,1e12);
  const monthlyExpenses=finite(p.monthlyExpenses??0,'monthlyExpenses',0,1e12);
  const annualReturn=finite(p.annualReturn??0,'annualReturn',-99,100);
  const inflation=finite(p.inflation??0,'inflation',-5,50);
  const years=Math.floor(finite(p.years??10,'years',1,40));
  const monthlyNet=monthlyIncome-monthlyExpenses;
  const monthlyRate=Math.pow(1+annualReturn/100,1/12)-1;
  let balance=initialCapital,totalNetContributions=0;
  const rows=[{month:0,year:0,nominal:balance,real:balance,contributions:0}];
  for(let month=1;month<=years*12;month++){
   balance=balance*(1+monthlyRate)+monthlyNet;
   totalNetContributions+=monthlyNet;
   if(month%12===0||month===years*12){
    rows.push({month,year:month/12,nominal:balance,real:balance/Math.pow(1+inflation/100,month/12),contributions:totalNetContributions});
   }
  }
  return {initialCapital,monthlyIncome,monthlyExpenses,monthlyNet,annualReturn,inflation,years,nominal:balance,real:balance/Math.pow(1+inflation/100,years),totalNetContributions,investmentEffect:balance-initialCapital-totalNetContributions,rows};
 }
 function monthsToGoal(input){
  const p=input&&typeof input==='object'?input:{};
  const initial=finite(p.initial??0,'initial',0,1e15);
  const target=finite(p.target??0,'target',0,1e15);
  const monthlyContribution=finite(p.monthlyContribution??0,'monthlyContribution',-1e12,1e12);
  const annualReturn=finite(p.annualReturn??0,'annualReturn',-99,100);
  if(initial>=target)return 0;
  if(monthlyContribution<=0)return null;
  const rate=Math.pow(1+annualReturn/100,1/12)-1;
  let value=initial;
  for(let month=1;month<=480;month++){
   value=value*(1+rate)+monthlyContribution;
   if(value>=target)return month;
  }
  return null;
 }
 root.ONYXSimulator=Object.freeze({project,monthsToGoal});
 if(typeof module!=='undefined'&&module.exports)module.exports=root.ONYXSimulator;
})(typeof globalThis!=='undefined'?globalThis:this);
