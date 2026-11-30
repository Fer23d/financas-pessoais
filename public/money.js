export const round = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;
export const sum = (items, get = (item) => item.amount) =>
  items.reduce((total, item) => total + Math.round(get(item) * 100), 0) / 100;

export function salary({gross, deductions, dependents, benefits, payroll}) {
  const benefitsTotal = sum(benefits.filter((item) => item.benefit));
  const extras = sum(benefits.filter((item) => !item.benefit));
  const taxable = round(gross + extras);
  let inss = 0;
  let prior = 0;
  if (payroll) {
    for (const [limit, rate] of [[1621, .075], [2902.84, .09], [4354.27, .12], [8475.55, .14]]) {
      inss += Math.max(0, Math.min(taxable, limit) - prior) * rate;
      prior = limit;
    }
  }
  inss = round(inss);
  let irrf = 0;
  if (payroll && taxable > 5000) {
    const base = taxable - Math.max(607.20, inss + dependents * 189.59);
    const [, rate, deductible] = [
      [4664.68, .275, 908.73], [3751.05, .225, 675.49], [2826.65, .15, 394.16],
      [2428.80, .075, 182.16], [-Infinity, 0, 0],
    ].find(([minimum]) => base > minimum);
    const reduction = taxable <= 7350 ? round(Math.max(0, 978.62 - .133145 * taxable)) : 0;
    irrf = round(Math.max(0, round(base * rate - deductible) - reduction));
  }
  const net = round(taxable - inss - irrf - deductions);
  return { net, taxable, inss, irrf, benefitsTotal, extras, total: round(net + benefitsTotal) };
}

export function projection({ initial, monthly, months, rate }) {
  const factor = Math.pow(1 + rate / 100, 1 / 12);
  const values = [initial];
  for (let month = 1; month <= months; month++) {
    values.push(values[month - 1] * factor + monthly);
  }
  const final = round(values.at(-1));
  const invested = round(initial + monthly * months);
  return { final, invested, profit: round(final - invested), values };
}
