/* ONYX Finance — transparent Financial Health scoring.
 * Pure calculations only: no AI, network calls, or personal-data transmission.
 */
(function (root) {
  'use strict';

  const COMPONENTS = Object.freeze([
    { id: 'emergencyFund', label: 'Фінансова подушка', weight: 20 },
    { id: 'cashFlow', label: 'Баланс доходів і витрат', weight: 20 },
    { id: 'debtBurden', label: 'Боргове навантаження', weight: 15 },
    { id: 'savingsConsistency', label: 'Регулярність заощаджень', weight: 15 },
    { id: 'diversification', label: 'Диверсифікація капіталу', weight: 15 },
    { id: 'goalProgress', label: 'Прогрес фінансових цілей', weight: 15 }
  ]);

  const clamp = (n, min = 0, max = 100) => Math.max(min, Math.min(max, n));
  const finite = value => Number.isFinite(Number(value));
  const missing = (id, reason) => ({
    id, status: 'insufficient-data', score: null, weight: COMPONENTS.find(x => x.id === id).weight,
    label: COMPONENTS.find(x => x.id === id).label, reason
  });

  function calculateEmergencyFund(input) {
    const id = 'emergencyFund';
    if (!input || !finite(input.liquidReserve) || !finite(input.essentialMonthlyExpenses) ||
        Number(input.liquidReserve) < 0 || Number(input.essentialMonthlyExpenses) <= 0) {
      return missing(id, 'Потрібні сума ліквідного резерву та місячні обов’язкові витрати.');
    }
    const targetMonths = finite(input.targetMonths) && Number(input.targetMonths) > 0 ? Number(input.targetMonths) : 6;
    const months = Number(input.liquidReserve) / Number(input.essentialMonthlyExpenses);
    return { id, label: COMPONENTS[0].label, weight: 20, status: 'scored',
      score: clamp(months / targetMonths * 100), value: months, unit: 'months', target: targetMonths,
      formula: 'ліквідний резерв ÷ обов’язкові місячні витрати; 100 балів за досягнення цільової кількості місяців',
      explanation: 'Резерв покриває ' + months.toFixed(1) + ' місяця обов’язкових витрат. Ціль: ' + targetMonths + ' місяців.' };
  }

  function calculateCashFlow(input) {
    const id = 'cashFlow';
    if (!input || !finite(input.monthlyIncome) || !finite(input.monthlyExpenses) ||
        Number(input.monthlyIncome) <= 0 || Number(input.monthlyExpenses) < 0) {
      return missing(id, 'Потрібні середньомісячні доходи та витрати; дохід має бути більшим за нуль.');
    }
    const income = Number(input.monthlyIncome), expenses = Number(input.monthlyExpenses);
    const savingsRate = (income - expenses) / income;
    const targetRate = finite(input.targetSavingsRate) && Number(input.targetSavingsRate) > 0
      ? Number(input.targetSavingsRate) : 0.20;
    return { id, label: COMPONENTS[1].label, weight: 20, status: 'scored',
      score: clamp(savingsRate / targetRate * 100), value: savingsRate * 100, unit: 'percent',
      target: targetRate * 100,
      formula: '(місячний дохід − місячні витрати) ÷ місячний дохід; 100 балів за цільової норми заощаджень',
      explanation: savingsRate < 0
        ? 'Витрати перевищують доходи на ' + Math.abs(income - expenses).toFixed(2) + ' за місяць.'
        : 'Після витрат залишається ' + (savingsRate * 100).toFixed(1) + '% доходу.' };
  }

  function calculateDebtBurden(input) {
    const id = 'debtBurden';
    if (!input || !finite(input.monthlyDebtPayments) || !finite(input.monthlyIncome) ||
        Number(input.monthlyDebtPayments) < 0 || Number(input.monthlyIncome) <= 0) {
      return missing(id, 'Потрібні місячні платежі за боргами та місячний дохід.');
    }
    const ratio = Number(input.monthlyDebtPayments) / Number(input.monthlyIncome);
    const healthy = finite(input.healthyRate) ? Number(input.healthyRate) : 0.15;
    const critical = finite(input.criticalRate) ? Number(input.criticalRate) : 0.50;
    if (healthy < 0 || critical <= healthy) return missing(id, 'Некоректні порогові значення боргового навантаження.');
    const score = ratio <= healthy ? 100 : ratio >= critical ? 0 : (critical - ratio) / (critical - healthy) * 100;
    return { id, label: COMPONENTS[2].label, weight: 15, status: 'scored',
      score: clamp(score), value: ratio * 100, unit: 'percent', healthyThreshold: healthy * 100,
      criticalThreshold: critical * 100,
      formula: 'місячні платежі за боргами ÷ місячний дохід; 100 балів до здорового порога, 0 після критичного порога',
      explanation: 'На погашення боргів спрямовується ' + (ratio * 100).toFixed(1) + '% доходу.' };
  }

  function calculateSavingsConsistency(input) {
    const id = 'savingsConsistency';
    if (!input || !finite(input.monthsWithSavings) || !finite(input.monthsObserved) ||
        Number(input.monthsObserved) <= 0 || Number(input.monthsWithSavings) < 0 ||
        Number(input.monthsWithSavings) > Number(input.monthsObserved)) {
      return missing(id, 'Потрібна кількість місяців із заощадженнями та загальна кількість спостережуваних місяців.');
    }
    const rate = Number(input.monthsWithSavings) / Number(input.monthsObserved);
    return { id, label: COMPONENTS[3].label, weight: 15, status: 'scored',
      score: rate * 100, value: rate * 100, unit: 'percent', target: 100,
      formula: 'місяці з позитивними заощадженнями ÷ усі місяці спостереження',
      explanation: 'Заощадження були у ' + Number(input.monthsWithSavings) + ' із ' + Number(input.monthsObserved) + ' місяців.' };
  }

  function calculateDiversification(input) {
    const id = 'diversification';
    if (!input || !Array.isArray(input.assetValues) || !input.assetValues.length ||
        input.assetValues.some(x => !x || !finite(x.value) || Number(x.value) < 0 || !String(x.class || '').trim())) {
      return missing(id, 'Додайте оцінки активів із зазначенням їхніх класів; нульова або відсутня база не оцінюється.');
    }
    const totals = new Map();
    for (const item of input.assetValues) totals.set(String(item.class), (totals.get(String(item.class)) || 0) + Number(item.value));
    const total = [...totals.values()].reduce((sum, value) => sum + value, 0);
    if (total <= 0) return missing(id, 'Загальна вартість активів має бути більшою за нуль.');
    const hhi = [...totals.values()].reduce((sum, value) => sum + Math.pow(value / total, 2), 0);
    const targetClasses = finite(input.targetClasses) && Number(input.targetClasses) > 1 ? Number(input.targetClasses) : 4;
    const score = clamp((1 - hhi) / (1 - 1 / targetClasses) * 100);
    return { id, label: COMPONENTS[4].label, weight: 15, status: 'scored',
      score, value: totals.size, unit: 'classes', concentrationIndex: hhi, targetClasses,
      formula: '1 − сума квадратів часток кожного класу активів; нормалізація до цільової кількості класів',
      explanation: 'Враховано ' + totals.size + ' класів активів. Це показник концентрації, а не рекомендація купувати ризикові активи.' };
  }

  function calculateGoalProgress(input) {
    const id = 'goalProgress';
    if (!input || !Array.isArray(input.goals) || !input.goals.length ||
        input.goals.some(g => !g || !finite(g.targetAmount) || !finite(g.currentAmount) ||
          Number(g.targetAmount) <= 0 || Number(g.currentAmount) < 0)) {
      return missing(id, 'Додайте щонайменше одну ціль із коректною цільовою сумою та поточним накопиченням.');
    }
    const progress = input.goals.map(g => clamp(Number(g.currentAmount) / Number(g.targetAmount) * 100));
    const average = progress.reduce((sum, value) => sum + value, 0) / progress.length;
    return { id, label: COMPONENTS[5].label, weight: 15, status: 'scored',
      score: average, value: average, unit: 'percent', goalsCount: progress.length,
      formula: 'середній відсоток виконання всіх активних цілей; кожна ціль має однакову вагу',
      explanation: 'Середній прогрес за ' + progress.length + ' активними цілями — ' + average.toFixed(1) + '%.' };
  }

  function calculateFinancialHealth(input = {}) {
    const components = [
      calculateEmergencyFund(input.emergencyFund),
      calculateCashFlow(input.cashFlow),
      calculateDebtBurden(input.debtBurden),
      calculateSavingsConsistency(input.savingsConsistency),
      calculateDiversification(input.diversification),
      calculateGoalProgress(input.goalProgress)
    ];
    const available = components.filter(x => x.status === 'scored');
    const availableWeight = available.reduce((sum, x) => sum + x.weight, 0);
    const score = availableWeight
      ? available.reduce((sum, x) => sum + x.score * x.weight, 0) / availableWeight
      : null;
    return {
      methodologyVersion: 1,
      score: score == null ? null : Math.round(score * 10) / 10,
      status: score == null ? 'insufficient-data' : availableWeight === 100 ? 'complete' : 'partial',
      dataCoverage: availableWeight,
      availableComponents: available.length,
      totalComponents: components.length,
      components,
      note: availableWeight === 100
        ? 'Оцінка охоплює всі шість складових.'
        : 'Підсумок розраховано лише за доступними складовими; відсутні дані не вважаються нульовим результатом.'
    };
  }

  const api = Object.freeze({ COMPONENTS, calculateFinancialHealth });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ONYXFinancialHealth = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
