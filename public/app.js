
import { sum, salary, projection, round } from './money.js';
import { driveAuthorized,googleClientConfigured,driveSyncConfigured,prepareGoogleDrive,connectGoogleDrive,signInWithGoogle,writeDriveBackup,readDriveBackup,deleteDriveBackup,disconnectGoogleDrive,encryptDriveBackup,decryptDriveBackup } from './drive-sync.js';

const $ = (selector, element = document) => element.querySelector(selector);
const main = $('#content');
const dialog = $('#dialog');
dialog.className = 'dialog';
dialog.addEventListener('close',()=>{const passphrase=$('#drive-passphrase');if(passphrase) passphrase.value='';disconnectGoogleDrive();});
const brl = new Intl.NumberFormat('pt-BR', {style:'currency', currency:'BRL'});
const monthName = new Intl.DateTimeFormat('pt-BR', {month:'long', year:'numeric', timeZone:'UTC'});
const monthShort = new Intl.DateTimeFormat('pt-BR', {month:'short', timeZone:'UTC'});
const longDate = new Intl.DateTimeFormat('pt-BR', {day:'numeric', month:'long', timeZone:'UTC'});
const compact = new Intl.NumberFormat('pt-BR', {notation:'compact', maximumFractionDigits:1});
const brDate = new Intl.DateTimeFormat('sv-SE', {timeZone:'America/Sao_Paulo'});
const today = brDate.format(new Date());
const parseDate = (date) => new Date(date + 'T12:00:00Z');
const monthOf = (date) => date.slice(0, 7);
const CDI_ANNUAL_RATE = 13.65;
const CDI_REFERENCE_DATE = '27/11/2026';
const currentMonth = monthOf(today);
const shiftMonth = (month, by) => {
  const date = parseDate(month + '-01');
  date.setUTCMonth(date.getUTCMonth() + by);
  return date.toISOString().slice(0, 7);
};
const fmtMonth = (month) => monthName.format(parseDate(month + '-01'));
const humanDate = (date) => longDate.format(parseDate(date));
const dayStamp = (month, day) => month + '-' + String(day).padStart(2, '0');
const escape = (value = '') => String(value).replace(/[&<>"']/g, (char) =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icon = (id) => '<span class="symbol" aria-hidden="true">' + id + '</span>';
const options = (items, active) => items.map((item) =>
  `<option ${item === active ? 'selected' : ''}>${escape(item)}</option>`).join('');
const sections = {
  inicio: ['Visão geral', 'space_dashboard'],
  movimentos: ['Lançamentos', 'receipt_long'],
  calendario: ['Calendário', 'calendar_month'],
  salario: ['Finanças', 'account_balance_wallet'],
  cartoes: ['Cartões', 'credit_card'],
  investimentos: ['Investimentos', 'show_chart'],
  relatorios: ['Relatórios', 'bar_chart'],
};
const categories = ['Alimentação','Benefícios','Casa','Educação','Lazer','Outros','Premiação','Renda extra','Salário','Saúde','Transporte','Vestuário'];
const products = ['CLIC','CDI','Tesouro Direto','CDB','Porquinho','Ações'];
const areas = ['Conta principal','Dinheiro','Reserva','Investimentos'];
const symbols = {Alimentação:'restaurant',Casa:'home',Educação:'school',Lazer:'movie',Premiação:'redeem',Salário:'payments',Saúde:'favorite',Transporte:'directions_bus',Vestuário:'checkroom'};
const state = {
  page:'inicio', owner:null, records:[], demo:false, month:currentMonth, calMonth:currentMonth, day:today,
  compare:shiftMonth(currentMonth, -1), projectionMonths:12, filter:'all', invest:null, fault:'', authMode:'entrar',
  statementPreview:null, statementError:'', statementCardId:'', statementSort:'desc',
  reportFilters:{from:currentMonth,to:currentMonth,category:'all',card:'all',area:'all',sort:'date-desc'}, dashboardPreferences:null,
};
const STORAGE_KEY = 'bolso-local-v1';
const readLocal = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); }
  catch { return {}; }
};
const writeLocal = (value) => localStorage.setItem(STORAGE_KEY,JSON.stringify(value));
function updateThemeButton() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const button = $('#theme-toggle');
  if (!button) return;
  button.innerHTML = icon(dark ? 'light_mode' : 'dark_mode');
  button.setAttribute('aria-label', dark ? 'Ativar modo claro' : 'Ativar modo escuro');
  button.title = dark ? 'Ativar modo claro' : 'Ativar modo escuro';
  button.setAttribute('aria-pressed',String(dark));
}
const uid = () => crypto.randomUUID();
const all = (type) => state.records.filter((item) => item.type === type);
const monthTransactions = (month) => allTransactions().filter((item) => monthOf(item.date) === month);
const newest = (list) => [...list].sort((a,b) => b.date.localeCompare(a.date));
const amountBy = (list, kind) => sum(list.filter((item) => item.kind === kind));
const areaOf = (item) => item.area || 'Conta principal';
const expenseMoney = (amount) => Number(amount)===0?brl.format(0):`<span class="negative">− ${brl.format(Math.abs(amount))}</span>`;
function installmentDate(date, offset) {
  const month=shiftMonth(monthOf(date),offset);
  const lastDay=new Date(parseDate(shiftMonth(month,1)+'-01').getTime()-86400000).getUTCDate();
  return month+'-'+String(Math.min(Number(date.slice(8,10)),lastDay)).padStart(2,'0');
}
function cardBillingDate(date,billingDay,offset=0) {
  const firstOffset=Number(date.slice(8,10))>billingDay?1:0;
  const month=shiftMonth(monthOf(date),firstOffset+offset);
  const lastDay=new Date(parseDate(shiftMonth(month,1)+'-01').getTime()-86400000).getUTCDate();
  return month+'-'+String(Math.min(billingDay,lastDay)).padStart(2,'0');
}
function updateCardChargeHint() {
  const form=$('#tx-form');
  const hint=$('#card-charge-hint');
  if(!form||!hint) return;
  const card=all('cartao').find((entry)=>entry.id===form.elements.cardId?.value);
  const date=form.elements.date?.value;
  if(!card||!date||!Number.isInteger(Number(card.billingDay))) { hint.textContent='Informe uma data de compra e selecione um cartão com dia de cobrança.'; return; }
  const charge=cardBillingDate(date,Number(card.billingDay));
  hint.textContent=`Primeira cobrança prevista: ${charge.split('-').reverse().join('/')}. As parcelas seguintes entram na mesma data nos meses seguintes.`;
}
function cardInstallments(item) {
  if (!item.creditCard) return [item];
  const count=Math.min(600,Math.max(1,Math.floor(Number(item.installments)||1)));
  const part=round(item.amount/count);
  const billingDay=Number(all('cartao').find((card)=>card.id===item.cardId)?.billingDay);
  return Array.from({length:count},(_,index)=>({
    ...item,id:item.id,name:`${item.name} (${index+1}/${count})`,date:Number.isInteger(billingDay)&&billingDay>=1&&billingDay<=31?cardBillingDate(item.date,billingDay,index):installmentDate(item.date,index),
    amount:index===count-1?round(item.amount-part*(count-1)):part,isInstallment:true,installmentIndex:index+1,installmentCount:count,
  }));
}
function plannedInvestmentTransactions() {
  return all('investimento').flatMap((item)=>{
    if(item.withdrawn||item.contributionMode!=='monthly'||!(Number(item.monthly)>0)||!item.startDate) return [];
    const count=Math.min(600,Math.max(1,Math.floor(Number(item.months)||1)));
    return Array.from({length:Math.max(0,count-1)},(_,index)=>{
      const date=installmentDate(item.startDate,index+1);
      const id=`aporte-invest-${item.id}-${monthOf(date)}`;
      if(all('movimento').some((entry)=>entry.id===id)) return null;
      return {type:'movimento',id,date,name:`Aporte · ${item.name}`,amount:Number(item.monthly),category:'Investimentos',kind:'expense',area:'Conta principal',source:'investment-contribution',investmentId:item.id,virtual:true};
    }).filter(Boolean);
  });
}
function statementTransactions() {
  return (state.statementPreview?.entries||[]).map((entry,index)=>({
    type:'movimento',id:`extrato-${state.statementPreview.cardId}-${index}`,date:entry.date,name:entry.description,amount:entry.amount,
    category:entry.kind==='expense'?'Cartão · extrato':'Estorno · extrato',kind:entry.kind==='expense'?'expense':'income',area:'Conta principal',
    source:'card-statement',cardId:entry.cardId||state.statementPreview.cardId,creditCard:true,installments:1,virtual:true,
  }));
}
function invoiceIsPaid(cardId,month) {
  return all('movimento').some((item)=>item.source==='card-invoice-payment'&&item.cardId===cardId&&item.invoiceMonth===month);
}
const allTransactions = () => {
  const nonCard=all('movimento').filter((item)=>!item.creditCard);
  const cardCharges=[...all('movimento').filter((item)=>item.creditCard),...statementTransactions()]
    .flatMap(cardInstallments).filter((item)=>!invoiceIsPaid(item.cardId,monthOf(item.date)));
  return [...nonCard,...plannedInvestmentTransactions(),...cardCharges];
};
const transactionsThrough = (date) => allTransactions().filter((item)=>item.date<=date);
const benefitKey = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const benefitAreas = () => all('area').filter((item)=>item.benefit===true);
const cardMonthUsage = (id, month, excludeId='') => round(allTransactions().filter((item)=>item.creditCard&&item.kind==='expense'&&item.cardId===id&&item.id!==excludeId&&monthOf(item.date)===month).reduce((total,item)=>total+item.amount,0));
const cardUsage = (id) => cardMonthUsage(id,currentMonth);
const cardLabel = (id) => { const card=all('cartao').find((item)=>item.id===id); return card?`${card.name} · final ${card.lastFour}`:'Cartão de crédito'; };
function ensureBenefitAreas(config) {
  let changed=false;
  for (const item of config?.benefits || []) {
    if (!item.benefit || !String(item.name||'').trim()) continue;
    const name=String(item.name).trim();
    const key=benefitKey(name);
    if (all('area').some((area)=>area.benefitKey===key)) continue;
    state.records.push({type:'area',id:'beneficio-'+key,name,benefit:true,benefitKey:key,balance:0,hidden:false});
    changed=true;
  }
  if (changed) persistRecords();
}
async function creditSalaryBenefits(date, config) {
  ensureBenefitAreas(config);
  for (const item of (config?.benefits||[]).filter((entry)=>entry.benefit&&String(entry.name||'').trim()&&benefitAmountForMonth(entry,monthOf(date))>0)) {
    const key=benefitKey(item.name);
    const area=benefitAreas().find((entry)=>entry.benefitKey===key);
    if (!area) continue;
    await save('movimento','beneficio-'+monthOf(date)+'-'+key,{
      name:item.name+' recebido',amount:benefitAmountForMonth(item,monthOf(date)),date,category:'Benefícios',kind:'income',area:area.name,source:'benefit-salary',
    });
  }
}
function easterSunday(year) {
  const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
  const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
  const month=Math.floor((h+l-7*m+114)/31),day=((h+l-7*m+114)%31)+1;
  return new Date(Date.UTC(year,month-1,day));
}
function beloHorizonteCalendar(year) {
  const holidays=new Set();
  const facultatives=new Set();
  const fixedHolidays=['01-01','04-21','05-01','09-07','10-12','11-02','11-15','12-25','08-15','12-08'];
  if(year>=2024) fixedHolidays.push('11-20');
  for(const date of fixedHolidays) holidays.add(`${year}-${date}`);
  const easter=easterSunday(year);
  const offset=(days)=>new Date(easter.getTime()+days*86400000).toISOString().slice(0,10);
  holidays.add(offset(-2)); // Paixão de Cristo
  holidays.add(offset(0)); // Páscoa, feriado municipal informado pela PBH; cai sempre no domingo
  holidays.add(offset(60)); // Corpus Christi, feriado no calendário da PBH
  // Pontos facultativos móveis recorrentes no calendário da PBH/MG.
  for(const days of [-48,-47,-46,-3,61]) facultatives.add(offset(days));
  // Datas específicas do calendário oficial de Belo Horizonte/MG para 2026.
  if(year===2026) for(const date of ['01-02','04-20','10-30']) facultatives.add(`${year}-${date}`);
  for(const date of ['12-07','12-24','12-31']) facultatives.add(`${year}-${date}`);
  return {holidays,facultatives};
}
function businessDaysInMonth(month) {
  const [year,monthNumber]=month.split('-').map(Number);
  const days=new Date(Date.UTC(year,monthNumber,0)).getUTCDate();
  const calendar=beloHorizonteCalendar(year);
  let count=0;
  for(let day=1;day<=days;day++) {
    const date=`${year}-${String(monthNumber).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
    const weekday=new Date(Date.UTC(year,monthNumber-1,day)).getUTCDay();
    if(weekday!==0&&weekday!==6&&!calendar.holidays.has(date)&&!calendar.facultatives.has(date)) count++;
  }
  return count;
}
function businessDaysHint(month, dailyValue=0) {
  const note=month.startsWith('2026-')?'calendário oficial da PBH/MG 2026':'datas móveis recorrentes e calendário BH; pontos facultativos anuais podem mudar';
  return `${brl.format(dailyValue)} por dia × ${businessDaysInMonth(month)} dias úteis em ${fmtMonth(month)} · Belo Horizonte: feriados nacionais e municipais, Corpus Christi e pontos facultativos (${note}).`;
}
function benefitAmountForMonth(item,month) {
  const value=Number(item.amountMode==='daily'?(item.dailyAmount??item.amount):item.amount)||0;
  return round(item.amountMode==='daily'?value*businessDaysInMonth(month):value);
}
async function saveSalaryPayment(date, config, amount) {
  await save('movimento','salario-'+monthOf(date),{name:'Salário mensal',amount,date,category:'Salário',kind:'income',area:'Conta principal'});
  await creditSalaryBenefits(date,config);
}
const ensureAreas = () => {
  if (!all('area').length) {
    for (const name of areas) state.records.push({type:'area',id:'area-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),name,balance:0,hidden:false});
    persistRecords();
  }
};
const persistRecords = () => {
  if (state.demo) { samples=state.records; return; }
  if (!localAccount) return;
  localAccount.records=state.records;
  accountRecords=state.records;
  writeLocal({...readLocal(),accounts:{...readLocal().accounts,[localAccount.email]:localAccount}});
};
const monthEnd = (month) => shiftMonth(month,1)+'-01';
const balanceAt = (area, month) => round((all('area').find((item)=>item.name===area)?.balance || 0)
  + allTransactions().filter((item)=>areaOf(item)===area && item.date<monthEnd(month)).reduce((total,item)=>total+(item.kind==='income'?1:-1)*item.amount,0));
const balanceAtMonth = (month) => round(all('area').reduce((total,item)=>total+item.balance,0)
  + allTransactions().filter((item)=>item.date<monthEnd(month)).reduce((total,item)=>total+(item.kind==='income'?1:-1)*item.amount,0));
const fixedAreaNamesForForecast = () => new Set(all('area').filter((item)=>!item.benefit).map((item)=>item.name));
const totalBalance = () => {
  const opening=all('area').reduce((total,item)=>total+item.balance,0);
  return round(opening+transactionsThrough(today).reduce((total,item)=>total+(item.kind==='income'?1:-1)*item.amount,0));
};
const balanceByArea = (area) => round((all('area').find((item)=>item.name===area)?.balance || 0)
  + transactionsThrough(today).filter((item)=>areaOf(item)===area).reduce((total,item)=>total+(item.kind==='income'?1:-1)*item.amount,0));
const empty = (text) => `<div class="empty">${text}</div>`;
const btn = (label, action, glyph, style='secondary') =>
  `<button type="button" class="btn ${style}" data-action="${action}">${glyph ? icon(glyph) : ''}${label}</button>`;
const iconBtn = (glyph, label, action, data='', cls='') =>
  `<button type="button" class="icon-btn ${cls}" aria-label="${label}" title="${label}" data-action="${action}" ${data}>${icon(glyph)}</button>`;
const head = (title, subtitle, actions='') =>
  `<div class="page-head"><div><h1>${title}</h1><p class="subtitle">${subtitle}</p></div>${actions}</div>`;
const panelHead = (title, subtitle, actions='') =>
  `<div class="panel-head"><div><h2>${title}</h2>${subtitle ? `<p class="muted small">${subtitle}</p>` : ''}</div>${actions}</div>`;
const field = (title, body, cls='') => `<label class="field ${cls}">${title}${body}</label>`;
const moneyInput = (name, value, min=0, max=100000000) =>
  `<input type="number" name="${name}" min="${min}" max="${max}" step="0.01" value="${value ?? ''}" required>`;

function sampleData() {
  const sampleBenefits=[
    {name:'Alimentação',amount:650,benefit:true},
    {name:'Premiação',amount:180,benefit:true},
    {name:'Transporte',amount:240,benefit:true},
  ];
  const sampleSalary={type:'salario',id:'config',gross:4200,deductions:0,dependents:0,payroll:true,employment:'clt',autoSalary:false,date:dayStamp(currentMonth,1),benefits:sampleBenefits};
  const list = [
    [1,'Salário mensal',4200,'Salário','income'], [2,'Aluguel',980,'Casa'], [3,'Supermercado',238.40,'Alimentação'],
    [5,'Passe de transporte',125,'Transporte'],[7,'Cinema',58,'Lazer'],[9,'Farmácia',72.90,'Saúde'],
    [11,'Cafeteria',32,'Alimentação'],[13,'Internet',99.90,'Casa'],[15,'Projeto extra',680,'Renda extra','income'],
    [16,'Feira da semana',96.50,'Alimentação'],[18,'Aplicativo de corrida',47.60,'Transporte'],
    [20,'Curso online',89,'Educação'],[21,'Restaurante',113.80,'Alimentação'],[24,'Supermercado',184.20,'Alimentação'],
    [26,'Livro',67,'Educação'],[28,'Assinatura de streaming',39.90,'Lazer'],[28,'Padaria',21.50,'Alimentação'],
  ];
  const benefitsList=sampleBenefits.map((item)=>({type:'area',id:'beneficio-'+benefitKey(item.name),name:item.name,benefit:true,benefitKey:benefitKey(item.name),balance:0,hidden:false}));
  const transactions=[currentMonth, shiftMonth(currentMonth,-1)].flatMap((month,index) => list.map(([day,name,amount,category,kind='expense'],i) =>
    ({type:'movimento',id:name==='Salário mensal'?'salario-'+month:'sample-'+index+'-'+i,date:dayStamp(month,day),name,amount:round(amount * (index ? (kind === 'expense' ? .88 : .93) : 1)), category,kind})));
  const benefitCredits=[currentMonth,shiftMonth(currentMonth,-1)].flatMap((month,index)=>sampleBenefits.map((item)=>({
    type:'movimento',id:'beneficio-'+month+'-'+benefitKey(item.name),date:dayStamp(month,1),name:item.name+' recebido',amount:round(item.amount*(index ? .93 : 1)),category:'Benefícios',kind:'income',area:item.name,source:'benefit-salary',
  })));
  benefitCredits.push({type:'movimento',id:'sample-benefit-spend',date:dayStamp(currentMonth,18),name:'Compra com alimentação',amount:182.45,category:'Benefícios',kind:'expense',area:'Alimentação'});
  return [...areas.map((name)=>({type:'area',id:'sample-area-'+name,name,balance:name==='Conta principal'?350:0,hidden:false})),...benefitsList,sampleSalary,...transactions,...benefitCredits];
}
let samples = sampleData();
let accountRecords = [];
let localAccount = null;
let dismiss;
function toast(message) {
  $('#toast').textContent = message;
  clearTimeout(dismiss);
  dismiss = setTimeout(() => { $('#toast').textContent = ''; }, 3800);
}
async function api(path, init) {
  const response = await fetch(path, { ...init, headers:{ 'content-type':'application/json' }, cache:'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Não foi possível concluir. Tente novamente.');
  return data;
}
async function save(type, id, data) {
  if (!state.demo && !localAccount) throw new Error('Entre na sua conta para salvar.');
  const record = {...data,type,id};
  if (state.demo) samples = [...samples.filter((item) => item.type !== type || item.id !== id), record];
  else {
    localAccount.records = [...accountRecords.filter((item) => item.type !== type || item.id !== id),record];
    accountRecords = localAccount.records;
    writeLocal({...readLocal(),accounts:{...readLocal().accounts,[localAccount.email]:localAccount}});
  }
  state.records = [...state.records.filter((item) => item.type !== type || item.id !== id), record];
}
async function remove(type,id) {
  const investment=type==='investimento'?all('investimento').find((item)=>item.id===id):null;
  const hasInvestmentRedemptions=type==='investimento'&&all('movimento').some((item)=>item.investmentId===id&&item.source==='investment-redemption');
  state.records = state.records.filter((item) => (item.type !== type || item.id !== id) && !(type==='investimento'&&!investment?.withdrawn&&!hasInvestmentRedemptions&&item.type==='movimento'&&item.investmentId===id));
  if (state.demo) samples = state.records;
  else if (localAccount) {
    localAccount.records = state.records;
    accountRecords = state.records;
    writeLocal({...readLocal(),accounts:{...readLocal().accounts,[localAccount.email]:localAccount}});
  }
}
async function syncInvestmentContributions(id,item) {
  const previous=all('movimento').filter((record)=>record.investmentId===id);
  state.records=state.records.filter((record)=>!(record.type==='movimento'&&record.investmentId===id&&(item.contributionMode==='single'||record.date>=today)));
  persistRecords();
  const amount=item.contributionMode==='single'?Number(item.initial):Number(item.monthly);
  if(!(amount>0)) return;
  const period=item.contributionMode==='single'?1:Math.min(600,Math.max(1,Math.floor(Number(item.months)||1)));
  for(let index=0;index<period;index++) {
    const date=installmentDate(item.startDate,index);
    if(index>0&&date>today) continue;
    const transactionId=`aporte-invest-${id}-${monthOf(date)}`;
    if(item.contributionMode==='monthly'&&date<today&&previous.some((record)=>record.id===transactionId)) continue;
    await save('movimento',transactionId,{name:`Aporte · ${item.name}`,amount,date,category:'Investimentos',kind:'expense',area:'Conta principal',source:'investment-contribution',investmentId:id});
  }
}
async function processDueInvestmentContributions() {
  for(const item of all('investimento').filter((entry)=>!entry.withdrawn&&entry.contributionMode==='monthly'&&Number(entry.monthly)>0&&entry.startDate)) {
    const period=Math.min(600,Math.max(1,Math.floor(Number(item.months)||1)));
    for(let index=1;index<period;index++) {
      const date=installmentDate(item.startDate,index);
      if(date>today) break;
      const id=`aporte-invest-${item.id}-${monthOf(date)}`;
      if(all('movimento').some((entry)=>entry.id===id)) continue;
      await save('movimento',id,{name:`Aporte · ${item.name}`,amount:Number(item.monthly),date,category:'Investimentos',kind:'expense',area:'Conta principal',source:'investment-contribution',investmentId:item.id});
    }
  }
}
function toggleDemo(on) {
  state.demo = on;
  state.statementPreview=null; state.statementError='';
  state.records = on ? samples : accountRecords;
  if (on) localAccount = null;
  const url = new URL(location.href);
  if (on) url.searchParams.set('demo','1');
  else url.searchParams.delete('demo');
  history.replaceState(null, '', url);
  state.invest = null;
  render();
}
function setMonth(month) {
  state.month = state.calMonth = month;
  state.day = month === currentMonth ? today : month + '-01';
}

function calendar() {
  const month = state.calMonth;
  const start = parseDate(month + '-01').getUTCDay();
  const size = new Date(parseDate(shiftMonth(month,1)+'-01').getTime() - 86400000).getUTCDate();
  const items = monthTransactions(month).filter((item) => item.kind === 'expense');
  const days = new Map();
  for (const item of items) {
    if (!days.has(item.date)) days.set(item.date, []);
    days.get(item.date).push(item);
  }
  return `<div class="calendar-month">${iconBtn('chevron_left','Mês anterior','previous-month')}<strong>${fmtMonth(month)}</strong>${iconBtn('chevron_right','Próximo mês','next-month')}</div>
    <div class="calendar-grid" aria-label="Gastos por dia em ${fmtMonth(month)}">
      ${['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'].map((name) => `<span class="weekday">${name}</span>`).join('')}
      ${'<span aria-hidden="true"></span>'.repeat(start)}
      ${Array.from({length:size},(_,i) => {
        const date = dayStamp(month,i+1);
        const total = sum(days.get(date) || []);
        const classes = [total?'has':'', date===today?'today':'', date===state.day?'sel':''].join(' ');
        return `<button class="day ${classes}" data-action="select-day" data-date="${date}" aria-pressed="${date===state.day}" aria-label="${humanDate(date)}, gastos de ${total?`menos ${brl.format(total)}`:brl.format(0)}" title="${total?`− ${brl.format(total)}`:brl.format(0)}"><span>${i+1}</span>${total ? `<small>−${compact.format(total)}</small>` : ''}</button>`;
      }).join('')}
    </div>`;
}
function dayDetails(compactView=false) {
  const date = state.day;
  const allDay = monthTransactions(monthOf(date)).filter((entry) => entry.date === date);
  const expenses = allDay.filter((item) => item.kind === 'expense');
  if (compactView) return `<div class="day-summary"><span><strong>${humanDate(date)}</strong> · ${expenses.length} ${expenses.length === 1 ? 'gasto' : 'gastos'}</span><strong>${expenseMoney(sum(expenses))}</strong></div>
    ${expenses.length ? `<div class="calendar-day-expenses" aria-label="Gastos de ${humanDate(date)}">${expenses.slice(0,3).map((item) => `<div class="calendar-day-expense"><span><strong>${escape(item.name)}</strong><small>${expenseMoney(item.amount)}</small></span>${item.virtual?'<span class="muted small">Agendado</span>':`<button type="button" class="btn secondary calendar-edit" aria-label="Editar lançamento ${escape(item.name)}" data-action="edit-tx" data-id="${escape(item.id)}">${icon('edit')}Editar</button>`}</div>`).join('')}${expenses.length > 3 ? '<a class="text-btn calendar-more" href="#calendario">Veja todos no calendário</a>' : ''}</div>` : ''}`;
  return `<div class="calculation"><span>Total gasto em ${humanDate(date)}</span><strong class="stat-value negative">− ${brl.format(sum(expenses))}</strong></div>
    ${allDay.length ? `<div class="day-edit-intro"><strong>Lançamentos do dia</strong><span class="muted small">Use <strong>Editar</strong> para ajustar a descrição, o valor ou a data.</span></div>${transactionTable(allDay,true,true)}` : empty('Nenhum lançamento neste dia.')}
    <div class="form-actions">${btn('Adicionar neste dia','add-day','add','primary')}</div>`;
}
function transactionTable(list, actions=false, calendarView=false) {
  if (!list.length) return empty('Nenhum lançamento neste período.');
  return `<div class="table-wrap"><table><thead><tr><th>Descrição</th><th>Data</th><th>Valor</th>${actions ? '<th>Ações</th>' : ''}</tr></thead><tbody>${list.map((item) => `<tr>
    <td><div class="tx"><span class="tile-icon ${item.kind === 'income' ? 'green' : ''}">${icon(symbols[item.category] || 'receipt_long')}</span><span><strong>${escape(item.name)}</strong><br><span class="muted small">${item.creditCard?escape(cardLabel(item.cardId)):`${escape(item.category)} · ${escape(areaOf(item))}`}${item.isInstallment?` · parcela ${item.installmentIndex}/${item.installmentCount}`:''}</span></span></div></td>
    <td class="nowrap">${item.date.slice(8,10)}/${item.date.slice(5,7)}</td><td class="nowrap ${item.kind==='income' ? 'positive' : 'negative'}">${item.kind==='income' ? '+' : '−'} ${brl.format(item.amount)}</td>
    ${actions ? `<td>${item.source==='card-statement'?'<span class="muted small">Extrato · somente leitura</span>':item.virtual?'<span class="muted small">Agendado</span>':`<div class="controls nowrap" style="justify-content:end;flex-wrap:nowrap">${calendarView?`<button type="button" class="btn secondary calendar-edit" aria-label="Editar lançamento ${escape(item.name)}" data-action="edit-tx" data-id="${escape(item.id)}">${icon('edit')}Editar</button>`:iconBtn('edit','Editar lançamento','edit-tx',`data-id="${item.id}"`)}<button type="button" class="btn secondary danger delete-row" data-action="delete-tx" data-id="${item.id}">${icon('delete')}Excluir</button></div>`}</td>` : ''}
  </tr>`).join('')}</tbody></table></div>`;
}
function stat(title,value,note,glyph,cls='',dashboardKey='') {
  return `<article class="card stat" ${dashboardKey?`data-dashboard-stat="${dashboardKey}"`:''}><div class="stat-label"><span>${title}</span><span class="tile-icon ${cls}">${icon(glyph)}</span></div><strong class="stat-value ${value<0?'negative':''}">${brl.format(value)}</strong><span class="stat-note">${note}</span></article>`;
}
const dashboardMetricCatalog=[
  {key:'balance',label:'Saldo total',glyph:'account_balance_wallet',cls:'blue'},
  {key:'month',label:'Saldo do mês',glyph:'account_balance_wallet',cls:''},
  {key:'income',label:'Receitas',glyph:'south_west',cls:'green'},
  {key:'expenses',label:'Despesas',glyph:'north_east',cls:'rose'},
  {key:'weekly',label:'Média semanal',glyph:'date_range',cls:'blue'},
];
function dashboardPreferences() {
  const defaults=dashboardMetricCatalog.map((metric)=>metric.key);
  const saved=state.demo?state.dashboardPreferences:localAccount?.dashboardPreferences;
  const order=[...new Set((Array.isArray(saved?.order)?saved.order:[]).filter((key)=>defaults.includes(key)))];
  const visible=(Array.isArray(saved?.visible)?saved.visible:defaults).filter((key,index,list)=>defaults.includes(key)&&list.indexOf(key)===index);
  return {order:[...order,...defaults.filter((key)=>!order.includes(key))],visible:visible.length?visible:defaults};
}
function dashboardPreferencesDialog() {
  const preferences=dashboardPreferences();
  const rows=preferences.order.map((key)=>{
    const metric=dashboardMetricCatalog.find((item)=>item.key===key);
    const position=preferences.order.indexOf(key)+1;
    return `<div class="dashboard-pref-row"><label class="check"><input type="checkbox" name="visible" value="${key}" ${preferences.visible.includes(key)?'checked':''}> ${escape(metric.label)}</label><label class="dashboard-position">Posição<select name="position-${key}" data-previous-position="${position}" aria-label="Posição de ${escape(metric.label)}">${dashboardMetricCatalog.map((_,index)=>`<option value="${index+1}" ${position===index+1?'selected':''}>${index+1}ª</option>`).join('')}</select></label></div>`;
  }).join('');
  showDialog(`<form id="dashboard-form"><div class="panel-head"><h2 id="dialog-title">Personalizar indicadores</h2>${iconBtn('close','Fechar','close')}</div><p class="help">Escolha os indicadores da visão geral e ajuste a ordem em que aparecem. A preferência fica salva nesta conta.</p><div class="dashboard-pref-list">${rows}</div><p class="error" role="alert"></p><div class="form-actions">${btn('Cancelar','close')}<button class="btn primary">Salvar preferências</button></div></form>`);
}
function overview() {
  const items = monthTransactions(state.month);
  const inc = amountBy(items,'income'), exp = amountBy(items,'expense');
  const configured=all('area').filter((area)=>!area.benefit);
  const configuredBenefits=benefitAreas();
  const visibleBenefits=configuredBenefits.filter((area)=>!area.hidden);
  const visibleAreas=configured.filter((area)=>!area.hidden);
  const monthDays=new Date(parseDate(shiftMonth(state.month,1)+'-01').getTime()-86400000).getUTCDate();
  const metrics={
    balance:{value:totalBalance(),note:'Todas as áreas'},
    month:{value:round(inc-exp),note:'Receitas menos despesas'},
    income:{value:inc,note:`${items.filter((x)=>x.kind==='income').length} entradas no mês`},
    expenses:{value:-exp,note:`${items.filter((x)=>x.kind==='expense').length} saídas no mês`},
    weekly:{value:-exp/(monthDays/7),note:'Média semanal do mês'},
  };
  const preferences=dashboardPreferences();
  const stats=preferences.order.filter((key)=>preferences.visible.includes(key)).map((key)=>{
    const descriptor=dashboardMetricCatalog.find((metric)=>metric.key===key);
    return stat(descriptor.label,metrics[key].value,metrics[key].note,descriptor.glyph,descriptor.cls,key);
  });
  const firstName = state.demo ? 'Alex' : state.owner?.split(' ')[0];
  const actions=`<div class="controls overview-actions">${monthControl('month',state.month,'Mês da visão geral')}${btn('Personalizar indicadores','dashboard-customize','tune')}</div>`;
  return head(firstName ? 'Olá, '+escape(firstName)+'!' : 'Visão geral','Acompanhe o que entrou, saiu e ficou no seu bolso.',actions)+
    `<section class="card panel area-visibility">${panelHead('Saldos por área','Escolha quais áreas aparecem na visão geral.')}
      <div class="area-balance-grid">${visibleAreas.map((area)=>stat(escape(area.name),balanceByArea(area.name),'Saldo disponível','account_balance_wallet','blue')).join('')}
      ${!visibleAreas.length?empty('Nenhuma área selecionada para exibição.'):''}</div>
      <div class="area-settings">${configured.map((area)=>`<label class="check"><input type="checkbox" data-area-visible="${escape(area.name)}" ${!area.hidden?'checked':''}> ${escape(area.name)}</label>`).join('')}
      ${btn('Gerenciar áreas','manage-areas','tune')}</div>
    </section>
    <section class="card panel benefit-overview">${panelHead('Benefícios','Acompanhe o saldo de cada benefício recebido.')}
      ${visibleBenefits.length?`<div class="area-balance-grid">${visibleBenefits.map((area)=>stat(escape(area.name),balanceByArea(area.name),'Disponível para usar','card_giftcard','green')).join('')}</div>`:empty('Salve seus benefícios na aba Finanças para acompanhar o saldo aqui.')}
      ${configuredBenefits.length?`<div class="area-settings">${configuredBenefits.map((area)=>`<label class="check"><input type="checkbox" data-benefit-visible="${escape(area.benefitKey)}" ${!area.hidden?'checked':''}> ${escape(area.name)}</label>`).join('')}</div>`:''}
    </section>
    <section class="stats" data-count="${stats.length}" aria-label="Resumo mensal">${stats.join('')}</section>
      <div class="split">
        <section class="card panel">${panelHead('Fluxo do mês','Evolução acumulada de receitas e despesas')}
          <div class="legend"><span><i class="dot green"></i> Receitas</span><span><i class="dot rose"></i> Despesas</span></div>
          <div class="chart-wrap"><canvas class="chart" id="flow" role="img" tabindex="0" aria-label="Receitas e despesas acumuladas no mês. Passe o cursor ou use as setas para explorar cada dia."></canvas><div class="chart-tooltip" id="flow-tooltip" role="status" aria-live="polite" hidden></div></div>
        </section>
        <section class="card panel">${panelHead('Calendário de gastos','Selecione um dia para ver os detalhes','<a class="text-btn" href="#calendario">Ver calendário</a>')}
          ${calendar()}<div id="overview-day-details">${dayDetails(true)}</div>
        </section>
      </div>
      <section class="card panel">${panelHead('Lançamentos recentes', 'Movimentações do mês selecionado','<a class="text-btn" href="#movimentos">Ver lançamentos</a>')}
        ${items.length ? transactionTable(newest(items).slice(0,5),true) : empty('Comece registrando uma receita ou uma despesa.<br>'+btn('Novo lançamento','add','add','primary'))}
      </section>`;
}

function monthControl(id, month, name) {
  return `<input class="period" type="month" id="${id}" aria-label="${name}" value="${month}" min="1900-01" max="2199-12">`;
}
function movements() {
  const list = newest(monthTransactions(state.month)).filter((item) => state.filter === 'all' || item.kind === state.filter);
  return head('Lançamentos','Registre e acompanhe as movimentações da sua conta.')+
    `<section class="card panel">
      ${panelHead('Movimentações','Filtre por mês ou tipo de lançamento.')}
      <div class="controls" style="margin-bottom:16px">${field('Mês',monthControl('month',state.month,'Mês dos lançamentos'))}
        ${field('Tipo','<select id="filter-kind"><option value="all">Todos</option><option value="income">Receitas</option><option value="expense">Despesas</option></select>')}
      </div>
      ${transactionTable(list,true)}
    </section>`;
}
function calendarPage() {
  const expenses = monthTransactions(state.calMonth).filter((item) => item.kind === 'expense');
  return head('Calendário de gastos','Veja quanto você gastou em cada dia e consulte os lançamentos.')+
    `<div class="split">
      <section class="card panel">${panelHead('Gastos no mês',`− ${brl.format(sum(expenses))} em ${expenses.length} lançamentos`,btn('Hoje','today','today'))}
      ${calendar()}</section>
      <section class="card panel">${panelHead('Detalhes do dia','Receitas e despesas do dia selecionado')}${dayDetails()}</section>
    </div>`;
}

function salaryDefaults() {
  return { gross:0,deductions:0,dependents:0,payroll:true,employment:'clt',date:today,benefits:[
    {name:'Alimentação',amount:0,benefit:true},
    {name:'Premiação',amount:0,benefit:true},
    {name:'Transporte',amount:0,benefit:true},
  ]};
}
function benefitRow(item, number, month=monthOf(today)) {
  const mode=item.amountMode||'monthly';
  const amount=mode==='daily'?(item.dailyAmount??item.amount):item.amount;
  return `<div class="benefit">
    ${field('Nome',`<input data-benefit-name maxlength="80" value="${escape(item.name)}" placeholder="Ex. Auxílio-creche" required aria-label="Nome do item ${number}">`)}
    ${field('Cálculo',`<select data-benefit-mode aria-label="Forma de cálculo do item ${number}"><option value="monthly" ${mode==='monthly'?'selected':''}>Total do mês</option><option value="daily" ${mode==='daily'?'selected':''}>Valor por dia útil</option></select>`)}
    ${field('Valor (R$)',`<input type="number" data-benefit-value min="0" max="100000000" step=".01" value="${amount}" required aria-label="Valor do item ${number}">`)}
    <label class="check"><input type="checkbox" data-benefit-mark ${item.benefit?'checked':''}> Benefício</label>
    ${iconBtn('delete','Remover item','remove-benefit','','danger')}
    <p class="help benefit-calculation-hint">${mode==='daily'?escape(businessDaysHint(month,amount)):'Informe o total recebido no mês.'}</p>
  </div>`;
}
function row(label, value, cls='') {
  return `<div class="summary-row"><span>${label}</span><strong class="${cls}">${value}</strong></div>`;
}
function salaryPage() {
  const config = all('salario')[0] || salaryDefaults();
  const nextSalary = nextBusinessDay(today,5);
  return head('Finanças','Calcule o salário líquido, organize os benefícios e registre o que vai receber no saldo.')+
  `<div class="split">
    <section class="card panel">${panelHead('Dados do salário','Informe os valores mensais em reais.')}
      <form id="salary-form">
        <div class="grid-fields">
          ${field('Salário bruto (R$)',moneyInput('gross',config.gross))}
          ${field('Outros descontos (R$)',moneyInput('deductions',config.deductions))}
          ${field('Dependentes para IRRF',`<input type="number" name="dependents" min="0" max="99" step="1" required value="${config.dependents}">`)}
          ${field('Data do pagamento',`<input type="date" name="date" value="${config.date}" required>`)}
          ${field('Tipo de trabalho',`<select name="employment"><option value="clt" ${(config.employment||'clt')==='clt'?'selected':''}>Carteira assinada (CLT)</option><option value="autonomo" ${config.employment==='autonomo'?'selected':''}>Sem carteira assinada</option></select>`,'full')}
          <label class="check full"><input type="checkbox" name="payroll" ${config.payroll?'checked':''} ${(config.employment||'clt')==='autonomo'?'disabled':''}> Estimar descontos de INSS e IRRF</label>
          <label class="check full"><input type="checkbox" name="autoSalary" ${config.autoSalary?'checked':''} ${config.employment==='autonomo'?'disabled':''}> Registrar salário automaticamente todo 5º dia útil</label>
          <p class="help full">Próxima data calculada: ${humanDate(nextSalary)}. O registro acontece quando o app estiver aberto.</p>
        </div>
        <div class="panel-head" style="margin:22px 0 9px">
          <div><h3>Benefícios e adicionais</h3><p class="muted small">Marque Benefício para somar o valor ao pacote. Desmarque se for um adicional tributável pago em dinheiro.</p></div>
        </div>
        <div id="benefits">${config.benefits.map((item,i) => benefitRow(item,i+1,monthOf(config.date||today))).join('')}</div>
        <div class="form-actions" style="justify-content:space-between">
          ${btn('Adicionar item','add-benefit','add')}
          <button class="btn primary" type="submit">${icon('save')} Salvar cálculo</button>
        </div>
        <p class="error" id="salary-error" role="alert"></p>
      </form>
    </section>
    <section class="card panel">${panelHead('Estimativa do mês','Valores atualizados conforme você preenche.')}
      <div id="salary-result"></div>
      <div class="form-actions">${btn('Lançar no saldo','record-salary','south_west','primary')}</div>
      <p class="help">O salário líquido entra na conta principal. Benefícios marcados como benefício entram nos saldos próprios e podem ser escolhidos ao lançar uma despesa.</p>
      <p class="help">Escolha se quer estimar INSS e IRRF. A opção sem carteira assinada desativa esses descontos automaticamente. Consulte as tabelas de <a href="https://www.gov.br/inss/pt-br/direitos-e-deveres/inscricao-e-contribuicao/tabela-de-contribuicao-mensal" target="_blank" rel="noopener">INSS</a> e <a href="https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026" target="_blank" rel="noopener">IRRF</a> usadas como referência para CLT.</p>
    </section>
  </div>`;
}
function readSalary() {
  const form = $('#salary-form');
  const values = new FormData(form);
  return { gross:Number(values.get('gross')),deductions:Number(values.get('deductions')),dependents:Number(values.get('dependents')),
    employment:values.get('employment'),payroll:values.has('payroll')&&values.get('employment')==='clt',
    autoSalary:values.has('autoSalary')&&values.get('employment')==='clt',date:values.get('date'),
    benefits:[...form.querySelectorAll('.benefit')].map((element) => {
      const amountMode=$('[data-benefit-mode]',element).value;
      const inputAmount=Number($('[data-benefit-value]',element).value);
      const month=monthOf(values.get('date')||today);
      return {name:$('[data-benefit-name]',element).value.trim(),amount:round(amountMode==='daily'?inputAmount*businessDaysInMonth(month):inputAmount),dailyAmount:amountMode==='daily'?inputAmount:undefined,amountMode,benefit:$('[data-benefit-mark]',element).checked};
    }),
  };
}
function salaryResult() {
  const data = readSalary();
  const month=monthOf(data.date||today);
  $('#benefits')?.querySelectorAll('.benefit').forEach((element)=>{
    const hint=element.querySelector('.benefit-calculation-hint');
    if(hint) hint.textContent=element.querySelector('[data-benefit-mode]')?.value==='daily'?businessDaysHint(month,Number(element.querySelector('[data-benefit-value]')?.value)||0):'Informe o total recebido no mês.';
  });
  data.payroll = data.payroll && data.employment === 'clt';
  const result = salary(data);
  $('#salary-result').innerHTML = `<div class="calculation"><span>Salário líquido estimado</span><strong class="stat-value">${brl.format(result.net)}</strong></div>
    ${row('Bruto incluindo adicionais',brl.format(result.taxable))}
    ${row(data.payroll?'INSS':'INSS (não estimado)',data.payroll?brl.format(result.inss):'—')}
    ${row(data.payroll?'IRRF':'IRRF (não estimado)',data.payroll?brl.format(result.irrf):'—')}
    ${row('Outros descontos',brl.format(data.deductions))}
  ${row('Benefícios',brl.format(result.benefitsTotal),'positive')}
  ${data.benefits.map((item) => row(escape(item.name),brl.format(item.amount),item.benefit?'positive':'' )).join('')}
    ${row('Líquido + benefícios',brl.format(result.total))}`;
}

const investmentDefaults = { name:'',product:'Tesouro Direto',initial:0,monthly:200,contributionMode:'monthly',months:12,rate:8,cdiPercent:100,startDate:today,liquidity:'daily',maturityDate:'' };
function nextBusinessDay(from, target) {
  const cursor = new Date(from+'T12:00:00Z');
  const current=fifthBusinessDay(cursor.getUTCFullYear(),cursor.getUTCMonth());
  return current>=from ? current : fifthBusinessDay(cursor.getUTCFullYear(),cursor.getUTCMonth()+1);
}
function fifthBusinessDay(year, monthIndex) {
  let date = new Date(Date.UTC(year,monthIndex,1,12));
  let count = 0;
  while (true) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      count += 1;
      if (count === 5) return date.toISOString().slice(0,10);
    }
    date.setUTCDate(date.getUTCDate()+1);
  }
}
function stockQuoteLookupPanel() {
  return `<section class="stock-lookup" id="stock-lookup">
    <div><h3>Consultar no Google Finance</h3><p class="muted small">Veja a cotação informativa da ação na B3.</p></div>
    <div class="controls">${field('Código da ação',`<input id="stock-ticker" maxlength="6" placeholder="Ex.: PETR4" autocomplete="off" aria-describedby="stock-quote-help">`)}<div id="stock-quote-link"><span class="muted small">Digite um código, como PETR4.</span></div></div>
    <p class="help" id="stock-quote-help">A consulta abre o Google Finance em outra guia. Cotações da B3 podem ter atraso de 15 minutos e não são importadas automaticamente para a simulação.</p>
  </section>`;
}
function investmentAvailableBalance(item) {
  const contributions=all('movimento').filter((entry)=>entry.investmentId===item.id&&entry.source==='investment-contribution'&&entry.kind==='expense'&&entry.date<=today);
  const redemptions=all('movimento').filter((entry)=>entry.investmentId===item.id&&entry.source==='investment-redemption'&&entry.date<=today);
  const monthlyFactor=Math.pow(1+Math.max(-99.99,Number(item.rate)||0)/100,1/12);
  const currentIndex=Number(currentMonth.slice(0,4))*12+Number(currentMonth.slice(5,7));
  const invested=contributions.reduce((total,entry)=>{
    const entryIndex=Number(entry.date.slice(0,4))*12+Number(entry.date.slice(5,7));
    const elapsed=Math.max(0,currentIndex-entryIndex);
    return total+Number(entry.amount)*Math.pow(monthlyFactor,elapsed);
  },0);
  const withdrawn=redemptions.reduce((total,entry)=>{
    const entryIndex=Number(entry.date.slice(0,4))*12+Number(entry.date.slice(5,7));
    const elapsed=Math.max(0,currentIndex-entryIndex);
    return total+Number(entry.amount)*Math.pow(monthlyFactor,elapsed);
  },0);
  return round(Math.max(0,invested-withdrawn));
}
const liquidityNames={daily:'Diária',d1:'D+1',d30:'D+30',maturity:'No vencimento'};
function investmentMaturityAlerts() {
  const due=all('investimento').filter((item)=>!item.withdrawn&&item.maturityDate).map((item)=>({item,days:Math.round((parseDate(item.maturityDate)-parseDate(today))/86400000)}))
    .filter(({days})=>days<=30&&days>=-30);
  if(!due.length) return '';
  return `<section class="card panel maturity-alerts" aria-live="polite">${panelHead('Vencimentos próximos','Confira os investimentos com vencimento nos próximos 30 dias ou recentemente vencidos.')}
    ${due.map(({item,days})=>`<div class="summary-row"><span><strong>${escape(item.name)}</strong><br><span class="muted small">${humanDate(item.maturityDate)}</span></span><strong class="${days<0?'negative':''}">${days<0?`Venceu há ${Math.abs(days)} dia${Math.abs(days)===1?'':'s'}`:days===0?'Vence hoje':`Vence em ${days} dia${days===1?'':'s'}`}</strong></div>`).join('')}
  </section>`;
}
function withdrawInvestmentDialog(id) {
  const item=all('investimento').find((entry)=>entry.id===id);
  if(!item||item.withdrawn) return;
  const available=investmentAvailableBalance(item);
  if(available<=0) { toast('Este investimento ainda não tem saldo para resgatar.'); return; }
  const early=item.liquidity==='maturity'&&item.maturityDate&&item.maturityDate>today;
  showDialog(`<form id="withdraw-invest-form" data-id="${escape(id)}" data-available="${available}">
    <div class="panel-head"><h2 id="dialog-title">Resgatar investimento</h2>${iconBtn('close','Fechar','close')}</div>
    <p>Quanto deseja resgatar de <strong>${escape(item.name)}</strong>?</p>
    ${field('Valor para resgatar (R$)',`<input type="number" name="amount" min="0.01" max="${available}" step="0.01" value="${available.toFixed(2)}" required>`)}
    <p class="help">Saldo estimado disponível para resgate: <strong>${brl.format(available)}</strong>. Um resgate parcial mantém o investimento e os aportes futuros; ao resgatar todo o saldo, os aportes futuros são cancelados. O valor é estimado e pode diferir do saldo real.</p>
    ${early?`<p class="warning-note">Este investimento está configurado para resgate no vencimento em ${humanDate(item.maturityDate)}. O resgate antecipado pode não estar disponível ou pode alterar o rendimento.</p>`:''}
    <p>Confirma o crédito do valor escolhido no saldo disponível?</p>
    <p class="error" role="alert"></p><div class="form-actions">${btn('Cancelar','close')}<button class="btn primary" type="submit">Confirmar resgate</button></div>
  </form>`);
}
function updateStockQuoteLink() {
  const input=$('#stock-ticker');
  const container=$('#stock-quote-link');
  if(!input||!container) return;
  const ticker=input.value.trim().toUpperCase();
  input.value=input.value.toUpperCase();
  if(!/^[A-Z0-9]{4,6}$/.test(ticker)) {
    container.innerHTML='<span class="muted small">Digite um código válido, como PETR4.</span>';
    return;
  }
  const url=`https://www.google.com/finance/quote/${encodeURIComponent(ticker)}:BVMF`;
  container.innerHTML=`<a class="btn secondary" href="${url}" target="_blank" rel="noopener noreferrer">${icon('open_in_new')} Abrir cotação</a>`;
}
function investmentPage() {
  const chosen = all('investimento').find((item) => item.id === state.invest) || investmentDefaults;
  const mode=chosen.contributionMode||(chosen.monthly>0?'monthly':'single');
  const contribution=mode==='single'?(chosen.initial||0):(chosen.monthly||0);
  const saved = all('investimento');
  return head('Investimentos','Simule aportes e compare cenários de rendimento.')+investmentMaturityAlerts()+
    `<div class="split">
      <section class="card panel">${panelHead('Simulador de investimentos','Escolha o tipo e informe a rentabilidade anual que quer simular.')}
        <form id="invest-form"><div class="grid-fields">
          ${field('Tipo de investimento',`<select name="product">${options(products,chosen.product)}</select>`)}
          ${field('Nome do cenário',`<input name="name" maxlength="100" placeholder="Ex. Reserva de emergência" value="${escape(chosen.name)}">`)}
          ${field('Tipo de aporte',`<select name="contributionMode"><option value="single" ${mode==='single'?'selected':''}>Aporte único</option><option value="monthly" ${mode==='monthly'?'selected':''}>Aporte mensal</option></select>`)}
          ${field('Valor do aporte (R$)',moneyInput('contribution',contribution))}
          ${field('Liquidez',`<select name="liquidity">${Object.entries(liquidityNames).map(([value,label])=>`<option value="${value}" ${(chosen.liquidity||'daily')===value?'selected':''}>${label}</option>`).join('')}</select>`)}
          ${field('Data de vencimento',`<input type="date" name="maturityDate" max="2199-12-31" ${chosen.liquidity==='maturity'?'required':''} value="${escape(chosen.maturityDate||'')}">`)}
          <p class="help full" id="maturity-help">${chosen.liquidity==='maturity'?'Informe a data em que este investimento vence.':'Use a data se o produto tiver vencimento definido.'}</p>
          ${field('Data do primeiro aporte',`<input type="date" name="startDate" min="${today}" max="2199-12-31" value="${chosen.startDate||today}" required>`)}
          ${field('Prazo em meses',`<input type="number" name="months" min="1" max="600" step="1" value="${chosen.months}" required>`)}
          ${field(chosen.product==='CDI'?'Percentual do CDI (%)':'Rentabilidade anual (%)',`<input id="investment-rate" type="number" name="rate" min="0" max="10000" step="0.01" value="${chosen.product==='CDI'?(chosen.cdiPercent??100):chosen.rate}" required>`)}
          ${field('Simulação para',`<select name="taxMode"><option value="bruta" ${chosen.taxMode!=='liquida'?'selected':''}>Projeção bruta</option><option value="liquida" ${chosen.taxMode==='liquida'?'selected':''}>Projeção líquida estimada</option></select>`)}
        </div>
        <p class="help" id="invest-help">${chosen.product==='CDI'?`Ex.: 110% do CDI. Referência: ${CDI_ANNUAL_RATE.toLocaleString('pt-BR')}% a.a. em ${CDI_REFERENCE_DATE} (<a href="https://arquivos.b3.com.br/bdi/download/bdi/2026-11-27/BDI_02_20261127.pdf" target="_blank" rel="noopener">boletim B3</a>).`:'Use uma taxa anual efetiva. Projeções são estimativas e não garantem rentabilidade.'}</p>
        ${chosen.product==='Ações'?stockQuoteLookupPanel():''}
        <p class="help">Aportes mensais são debitados da conta principal na data escolhida e aparecem na projeção dos relatórios.</p>
        <div class="form-actions">${state.invest ? btn('Novo cenário','new-invest','add') : ''}<button class="btn primary">${icon('save')} Salvar cenário</button></div>
        <p class="error" id="invest-error" role="alert"></p></form>
      </section>
      <section class="card panel">${panelHead('Projeção','Crescimento do saldo com aportes no fim de cada mês.')}
        <div id="investment-result"></div>
        <canvas class="chart" id="investment-chart" role="img" aria-label="Evolução do saldo simulado ao longo dos meses"></canvas>
        <p class="help" id="investment-note"></p>
      </section>
    </div>
    <section class="card panel">${panelHead('Cenários salvos','Compare o valor aportado, o rendimento e o saldo final de cada cenário.')}
    ${saved.length ? `<div class="table-wrap"><table><thead><tr><th>Cenário</th><th>Prazo</th><th>Liquidez / vencimento</th><th>Aportado</th><th>Rendimento</th><th>Saldo final</th><th>Ações</th></tr></thead><tbody>
      ${saved.map((entry) => {
        const {final,invested,profit} = projection(entry);
        const available=investmentAvailableBalance(entry);
        const redeemed=Number(entry.withdrawnAmount)||0;
        const status=entry.withdrawn?'Resgatado':redeemed>0?`Resgates: ${brl.format(redeemed)} · restante estimado: ${brl.format(available)}`:'';
        return `<tr><td><strong>${escape(entry.name)}</strong><br><span class="muted small">${status?`${status} · `:''}${entry.product==='CDI'?`${Number(entry.cdiPercent??100).toLocaleString('pt-BR')}% do CDI · `:''}${entry.rate.toLocaleString('pt-BR')}% a.a.</span></td>
          <td class="nowrap">${entry.months} meses</td><td class="nowrap">${liquidityNames[entry.liquidity||'daily']||liquidityNames.daily}${entry.maturityDate?`<br>${humanDate(entry.maturityDate)}`:''}</td><td class="nowrap">${brl.format(invested)}</td><td class="nowrap ${profit<0?'negative':'positive'}">${brl.format(profit)}</td><td class="nowrap">${brl.format(final)}</td>
          <td><div class="controls nowrap" style="justify-content:end;flex-wrap:nowrap">${!entry.withdrawn&&available>0?iconBtn('south_west','Resgatar investimento','withdraw-invest',`data-id="${entry.id}"`):''}${!entry.withdrawn?iconBtn('edit','Editar cenário','edit-invest',`data-id="${entry.id}"`):''}${iconBtn('delete','Excluir cenário','delete-invest',`data-id="${entry.id}"`,'danger')}</div></td></tr>`;
      }).join('')}</tbody></table></div>` : empty('Salve um cenário para acompanhar a projeção e comparar outros quando quiser.')}
    </section>`;
}
function readInvestment() {
  const form = new FormData($('#invest-form'));
  const product = form.get('product');
  const contributionMode=form.get('contributionMode');
  const contribution=Number(form.get('contribution'));
  const cdiPercent=Number(form.get('rate'));
  return { name:form.get('name').trim() || product,product,contributionMode,initial:contributionMode==='single'?contribution:0,monthly:contributionMode==='monthly'?contribution:0,
    startDate:form.get('startDate'),months:Number(form.get('months')),rate:product==='CDI'?CDI_ANNUAL_RATE*cdiPercent/100:cdiPercent,cdiPercent:product==='CDI'?cdiPercent:undefined,taxMode:form.get('taxMode'),liquidity:form.get('liquidity')||'daily',maturityDate:form.get('maturityDate')||'' };
}
function investmentResult() {
  const form = $('#invest-form');
  if (![...form.elements].every((element) => element.validity.valid)) return;
  if (form.elements.product.value==='Ações' && form.elements.taxMode.value==='liquida') form.elements.taxMode.value='bruta';
  const data = readInvestment();
  const { final, invested, profit, values } = projection(data);
  const taxEstimate = data.taxMode === 'liquida' && ['CDB','CDI','Tesouro Direto','CLIC'].includes(data.product);
  const holdingMonths = data.months;
  const incomeTax = taxEstimate ? (holdingMonths <= 6 ? .225 : holdingMonths <= 12 ? .20 : holdingMonths <= 24 ? .175 : .15) : 0;
  const finalAfterTax = round(invested + profit * (1-incomeTax));
  const displayedFinal = taxEstimate ? finalAfterTax : final;
  const displayedProfit = round(displayedFinal-invested);
  const isStock=data.product==='Ações';
  const scenarios=isStock?[
    {label:'Queda',rate:Math.max(-99.99,data.rate-10),color:'#c45b5b'},
    {label:'Base',rate:data.rate,color:'#255a78'},
    {label:'Alta',rate:Math.min(100,data.rate+10),color:'#33856a'},
  ].map((scenario)=>({...scenario,...projection({...data,rate:scenario.rate})})):[];
  $('#investment-result').innerHTML = `<div class="calculation"><span>Saldo projetado em ${data.months} ${data.months===1?'mês':'meses'}</span><strong class="stat-value">${brl.format(displayedFinal)}</strong></div>
    ${row('Total aportado',brl.format(invested))}${row('Rendimento projetado',brl.format(displayedProfit),displayedProfit<0?'negative':'positive')}
    ${taxEstimate ? row('Saldo após IR estimado',brl.format(displayedFinal)) : ''}
    ${isStock?`<div class="stock-scenarios">${scenarios.map((scenario)=>`<div class="stock-scenario" style="border-top:3px solid ${scenario.color}"><span>${scenario.label} · ${scenario.rate.toLocaleString('pt-BR')}% a.a.</span><strong>${brl.format(scenario.final)}</strong></div>`).join('')}</div>`:''}`;
  $('#investment-result .stat-value').textContent = brl.format(displayedFinal);
  $('#invest-help').innerHTML=isStock?'Ações variam e podem gerar perdas. A faixa abaixo mostra cenários ilustrativos de ±10 pontos percentuais ao ano; não é recomendação nem garantia.':data.product==='CDI'?`Informe o percentual do CDI (ex.: 110%). Referência: ${CDI_ANNUAL_RATE.toLocaleString('pt-BR')}% a.a. em ${CDI_REFERENCE_DATE}; a taxa varia. <a href="https://arquivos.b3.com.br/bdi/download/bdi/2026-11-27/BDI_02_20261127.pdf" target="_blank" rel="noopener">Boletim B3</a>.`:
    'Use uma taxa anual efetiva. Projeções são estimativas; impostos, taxas e inflação podem alterar o resultado.';
  $('#investment-note').textContent = isStock?'Simulação bruta com aportes ao fim de cada mês. Ações podem oscilar bastante e o resultado real pode ficar fora desta faixa.':data.taxMode === 'liquida'
    ? (taxEstimate ? 'Estimativa simplificada com IR regressivo sobre o rendimento. Não inclui IOF, taxas ou inflação. CDB, CDI e Tesouro têm tratamento tributário diferente.' : 'Simulação líquida aproximada. Ações, Porquinho e outros produtos podem ter tributos e taxas diferentes, não estimados aqui.')
    : 'Projeção bruta. Impostos, taxas e inflação não estão incluídos.';
  const canvas = $('#investment-chart');
  canvas.setAttribute('aria-label','Saldo inicial de '+brl.format(data.initial)+' e saldo final de '+brl.format(final));
  drawChart(canvas,isStock?scenarios.map((scenario)=>({values:scenario.values,color:scenario.color} )):[{values,color:'#255a78'}],progressLabels(data.months,'mês'));
}

function creditCardsPage() {
  const cards=all('cartao');
  const actions=`${cards.some((card)=>Number(card.billingDay)>=1&&Number(card.billingDay)<=31)?btn('Lançar / pagar fatura','pay-invoice','payments'):''}${btn('Adicionar cartão','add-card','add','primary')}`;
  const invoices=invoiceOverviewRows();
  return head('Cartões','Organize limites e acompanhe as parcelas que comprometem cada cartão.',actions)+
    `<section class="card panel">${panelHead('Meus cartões','Informe o nome, os quatro últimos dígitos e o limite de cada cartão.')}
      ${cards.length?`<div class="area-balance-grid">${cards.map((card)=>{const used=cardUsage(card.id),available=round(card.limit-used);return `<article class="card stat"><div class="stat-label"><span>${escape(card.name)}${card.active===false?' · Inativo':''}</span><span class="tile-icon blue">${icon('credit_card')}</span></div><strong class="stat-value">${brl.format(available)}</strong><span class="stat-note">Disponível neste mês · limite ${brl.format(card.limit)}</span><div class="summary-row"><span>Final ${escape(card.lastFour)}</span><strong>${brl.format(used)} usados neste mês</strong></div><div class="summary-row"><span>Cobrança</span><strong>Dia ${Number(card.billingDay)||'não definido'}</strong></div><div class="form-actions">${iconBtn('edit','Editar cartão','edit-card',`data-id="${escape(card.id)}"`)}</div></article>`}).join('')}</div>`:empty('Nenhum cartão cadastrado. Adicione um para vincular compras e acompanhar as parcelas futuras.')}
    </section><section class="card panel">${panelHead('Acompanhamento das faturas','Valores, vencimentos e situação das faturas dos seus cartões.')}
      ${invoices.length?`<div class="table-wrap report-table"><table><thead><tr><th>Cartão</th><th>Fatura</th><th>Valor</th><th>Vencimento</th><th>Situação</th><th>Ação</th></tr></thead><tbody>${invoices.map((invoice)=>`<tr><td>${escape(invoice.card.name)} · final ${escape(invoice.card.lastFour)}</td><td class="nowrap" style="text-transform:capitalize">${fmtMonth(invoice.month)}</td><td class="nowrap ${invoice.paid?'positive':'negative'}">${invoice.paid?brl.format(invoice.amount):expenseMoney(invoice.amount)}</td><td class="nowrap">${invoice.dueDate.split('-').reverse().join('/')}</td><td class="${invoice.status==='Atrasada'?'negative':invoice.paid?'positive':'muted'}">${invoice.status}</td><td>${invoice.paid?`Paga em ${invoice.paidDate.split('-').reverse().join('/')}`:`<button type="button" class="btn secondary" data-action="pay-invoice" data-card-id="${escape(invoice.card.id)}" data-invoice-month="${invoice.month}">Pagar</button>`}</td></tr>`).join('')}</tbody></table></div>`:empty('As faturas aparecem aqui quando houver compras no cartão ou pagamento registrado.')}
    </section>${cardStatementPanel()}`;
}
function normalizeStatementText(value) {
  return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
}
function statementDate(value) {
  const raw=String(value||'').trim();
  let match=raw.match(/^(\d{4})[-/](\d{2})[-/](\d{2})/);
  if(match) return `${match[1]}-${match[2]}-${match[3]}`;
  match=raw.match(/^(\d{4})(\d{2})(\d{2})/);
  if(match) return `${match[1]}-${match[2]}-${match[3]}`;
  match=raw.match(/^(\d{2})[/.\-](\d{2})[/.\-](\d{4})/);
  return match?`${match[3]}-${match[2]}-${match[1]}`:'';
}
function statementMoney(value) {
  let raw=String(value||'').trim().replace(/[−–]/g,'-').replace(/R\$|\s/g,'');
  if(!raw) return NaN;
  const parentheses=raw.startsWith('(')&&raw.endsWith(')');
  raw=raw.replace(/[()]/g,'');
  if(raw.includes(',')) raw=raw.replace(/\./g,'').replace(',','.');
  else if((raw.match(/\./g)||[]).length>1) raw=raw.replace(/\.(?=\d{3}(?:\D|$))/g,'');
  const number=Number(raw);
  return Number.isFinite(number)?(parentheses?-Math.abs(number):number):NaN;
}
function statementKind(value,amount,source='csv') {
  const type=normalizeStatementText(value);
  if(type==='c'||type==='cr'||type==='credit') return 'credit';
  if(type==='d'||type==='db'||type==='debit') return 'expense';
  if(/estorno|reembolso|devolucao|credito|refund|payment|pagamento/.test(type)) return 'credit';
  if(/debito|debit|compra|purchase|despesa|charge/.test(type)) return 'expense';
  return source==='ofx'?(amount<0?'expense':'credit'):(amount<0?'credit':'expense');
}
function parseCsvRows(text,delimiter) {
  const rows=[]; let row=[],cell='',quoted=false;
  for(let index=0;index<text.length;index++) {
    const char=text[index];
    if(char==='"'&&quoted&&text[index+1]==='"') { cell+='"'; index++; }
    else if(char==='"') quoted=!quoted;
    else if(char===delimiter&&!quoted) { row.push(cell); cell=''; }
    else if((char==='\n'||char==='\r')&&!quoted) {
      if(char==='\r'&&text[index+1]==='\n') index++;
      row.push(cell); if(row.some((item)=>item.trim())) rows.push(row); row=[]; cell='';
    } else cell+=char;
  }
  row.push(cell); if(row.some((item)=>item.trim())) rows.push(row);
  return rows;
}
function createStatementPreview(entries,fileName) {
  if(!entries.length) throw new Error('Não encontrei compras legíveis nesse arquivo. Confira se ele é um CSV, OFX ou PDF com texto selecionável.');
  entries.sort((a,b)=>b.date.localeCompare(a.date));
  const expenses=round(entries.filter((item)=>item.kind==='expense').reduce((total,item)=>total+item.amount,0));
  const credits=round(entries.filter((item)=>item.kind==='credit').reduce((total,item)=>total+item.amount,0));
  return {fileName,entries,expenses,credits,net:round(expenses-credits),importedAt:new Date().toISOString()};
}
function parseCardStatement(text,fileName) {
  const content=String(text||'').replace(/^\uFEFF/,'');
  let entries=[];
  if(/<OFX|<STMTTRN|OFXHEADER/i.test(content)) {
    const blocks=[...content.matchAll(/<STMTTRN>([\s\S]*?)(?=<STMTTRN>|<\/BANKTRANLIST>|<\/CCSTMTRS>|<\/OFX>|$)/gi)];
    for(const block of blocks) {
      const tag=(name)=>block[1].match(new RegExp(`<${name}>([^<\\r\\n]*)`,'i'))?.[1]?.trim()||'';
      const rawAmount=statementMoney(tag('TRNAMT'));
      const description=tag('NAME')||tag('MEMO')||tag('FITID');
      const date=statementDate(tag('DTPOSTED'));
      if(!Number.isFinite(rawAmount)||!description||!date) continue;
      entries.push({date,description,amount:Math.abs(rawAmount),kind:statementKind(tag('TRNTYPE'),rawAmount,'ofx')});
    }
  } else {
    const sample=content.split(/\r?\n/).slice(0,10).join('\n');
    const delimiters=[',',';','\t'];
    const delimiter=delimiters.sort((a,b)=>sample.split(b).length-sample.split(a).length)[0];
    const rows=parseCsvRows(content,delimiter);
    if(rows.length<2) throw new Error('O CSV precisa ter cabeçalho e pelo menos uma linha de movimentação.');
    const headerIndex=rows.findIndex((row,index)=>index<10&&row.some((cell)=>/data|date/i.test(normalizeStatementText(cell)))&&row.some((cell)=>/descricao|description|estabelecimento|merchant|historico|lancamento/i.test(normalizeStatementText(cell)))&&row.some((cell)=>/valor|amount|value|debito|debit|credito|credit/i.test(normalizeStatementText(cell))));
    if(headerIndex<0) throw new Error('Não encontrei o cabeçalho de data e descrição no CSV.');
    const headers=rows[headerIndex].map(normalizeStatementText);
    const find=(pattern)=>headers.findIndex((header)=>pattern.test(header));
    const dateIndex=find(/(^| )(data|date|dt)($| )/);
    const descriptionIndex=find(/descricao|description|estabelecimento|merchant|historico|lancamento|detalhe/);
    const typeIndex=find(/(^| )(tipo|type|natureza|operacao|operation|entrada|saida)($| )/);
    const debitIndex=find(/(^| )(debito|debit|saida|despesa)($| )/);
    const creditIndex=find(/(^| )(credito|credit|entrada)($| )/);
    let amountIndex=find(/valor|amount|value|total/);
    if(amountIndex<0&&debitIndex<0&&creditIndex<0) amountIndex=find(/debito|debit|credito|credit/);
    if(dateIndex<0||descriptionIndex<0||(amountIndex<0&&debitIndex<0&&creditIndex<0)) {
      throw new Error('Não identifiquei as colunas. O CSV precisa ter data, descrição e valor (ou débito/crédito).');
    }
    for(const row of rows.slice(headerIndex+1)) {
      const date=statementDate(row[dateIndex]);
      const description=String(row[descriptionIndex]||'').trim();
      if(!date||!description) continue;
      if(debitIndex>=0||creditIndex>=0) {
        const debit=debitIndex>=0?statementMoney(row[debitIndex]):NaN;
        const credit=creditIndex>=0?statementMoney(row[creditIndex]):NaN;
        if(Number.isFinite(debit)&&debit!==0) entries.push({date,description,amount:Math.abs(debit),kind:'expense'});
        if(Number.isFinite(credit)&&credit!==0) entries.push({date,description,amount:Math.abs(credit),kind:'credit'});
        if((Number.isFinite(debit)&&debit!==0)||(Number.isFinite(credit)&&credit!==0)) continue;
      }
      const rawAmount=statementMoney(row[amountIndex]);
      if(!Number.isFinite(rawAmount)||rawAmount===0) continue;
      entries.push({date,description,amount:Math.abs(rawAmount),kind:statementKind(row[typeIndex],rawAmount)});
    }
  }
  return createStatementPreview(entries,fileName);
}
function pdfStatementDate(value,defaultYear) {
  const parsed=statementDate(value);
  if(parsed) return parsed;
  const match=String(value||'').match(/^(\d{2})[/.\-](\d{2})(?:[/.\-](\d{2}|\d{4}))?$/);
  if(!match) return '';
  const year=match[3]?(match[3].length===2?2000+Number(match[3]):Number(match[3])):defaultYear;
  return `${year}-${match[2]}-${match[1]}`;
}
function statementCardLastFour(line) {
  if(!normalizeStatementText(line).includes('cartao')) return '';
  const masked=maskedCardEnding(line);
  if(masked) return masked;
  const marker=line.search(/cart[aã]o/i);
  const afterMarker=line.slice(marker);
  const explicit=afterMarker.match(/\b(?:final|ending)\s*[:#-]?\s*(\d{4})\b/i);
  if(explicit) return explicit[1];
  return afterMarker.match(/\b(\d{4})\b/g)?.at(-1)||'';
}
function maskedCardEnding(text) {
  const masked=text.match(/\b\d{4}\s+(?:[xX*•][\s.,\-]*){8,}(\d{4})\b/);
  if(masked) return masked[1];
  return text.match(/\b(?:[xX*•][\s.,\-]*){8,}(\d{4})\b/)?.[1]||'';
}
const PDFJS_VERSION='6.5.438';
const PDFJS_CDN=`https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/`;
let pdfjsPromise;
async function parsePdfCardStatement(file) {
  try {
    pdfjsPromise ||= import(`${PDFJS_CDN}pdf.mjs`);
    const pdfjs=await pdfjsPromise;
    pdfjs.GlobalWorkerOptions.workerSrc=`${PDFJS_CDN}pdf.worker.mjs`;
    const pdfDocument=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
    if(pdfDocument.numPages>100) throw new Error('O PDF pode ter no máximo 100 páginas.');
    const lines=[];
    for(let number=1;number<=pdfDocument.numPages;number++) {
      const page=await pdfDocument.getPage(number);
      const content=await page.getTextContent();
      const items=content.items.filter((item)=>item.str?.trim()).map((item)=>({text:item.str.trim(),x:item.transform?.[4]||0,y:item.transform?.[5]||0})).sort((a,b)=>b.y-a.y||a.x-b.x);
      let row=null;
      for(const item of items) {
        if(!row||Math.abs(row.y-item.y)>5) { row={y:item.y,items:[item.text]}; lines.push(row); }
        else row.items.push(item.text);
      }
    }
    const text=lines.map((row)=>row.items.join(' ')).join('\n');
    const yearText=[...text.matchAll(/\b(20\d{2})\b/g)].map((match)=>Number(match[1]));
    const defaultYear=yearText[0]||Number(today.slice(0,4));
    const entries=[];
    const detectedCardFinals=new Set();
    for(const match of text.matchAll(/\b\d{4}\s+(?:[xX*•][\s.,\-]*){8,}(\d{4})\b/g)) detectedCardFinals.add(match[1]);
    const lineTexts=lines.map((row)=>row.items.join(' ').replace(/\s+/g,' ').trim());
    let activeCardLastFour='';
    for(let index=0;index<lineTexts.length;index++) {
      const line=lineTexts[index];
      const neighborhood=[lineTexts[index-1]||'',line,lineTexts[index+1]||''].join(' ');
      const cardLastFour=statementCardLastFour(line)||statementCardLastFour(neighborhood);
      if(cardLastFour) { activeCardLastFour=cardLastFour; detectedCardFinals.add(cardLastFour); }
      const dateMatch=line.match(/\b(\d{2}[/.\-]\d{2}(?:[/.\-]\d{2,4})?|\d{4}-\d{2}-\d{2})\b/);
      if(!dateMatch) continue;
      const rawDate=dateMatch[1];
      const date=pdfStatementDate(rawDate,defaultYear);
      if(!date) continue;
      const amounts=[...line.matchAll(/(?:(?:R\$\s*[-−]?\s*)|(?:[-−]\s*R\$\s*)|[-−]\s*)?\(?\d+(?:\.\d{3})*(?:[,.]\d{2})?\)?/g)];
      const amountMatch=amounts.reverse().find((match)=>/[,.]\d{2}\)?$/.test(match[0])||/R\$/i.test(match[0]));
      if(!amountMatch) continue;
      const amount=statementMoney(amountMatch[0]);
      if(!Number.isFinite(amount)||amount===0) continue;
      const description=line.slice(dateMatch.index+dateMatch[0].length,amountMatch.index).replace(/^[\s:|·\-–]+|[\s|·\-–]+$/g,'').trim();
      const normalized=normalizeStatementText(description);
      if(!description||/^(total|subtotal|saldo|vencimento|limite|encargos|resumo|fatura)$/.test(normalized)) continue;
      entries.push({date,description,amount:Math.abs(amount),kind:statementKind(line,amount),cardLastFour:activeCardLastFour});
    }
    if(!entries.length) throw new Error('Não encontrei movimentações no PDF. Se ele for digitalizado como imagem, use um extrato CSV/OFX; PDFs de imagem ainda precisam de OCR.');
    const preview=createStatementPreview(entries,file.name);
    preview.detectedCardFinals=[...detectedCardFinals];
    preview.hasCardReference=normalizeStatementText(text).includes('cartao');
    return preview;
  } catch(error) {
    pdfjsPromise=null;
    if(error.message?.includes('PDF')||error.message?.includes('O arquivo')) throw error;
    throw new Error('Não consegui ler o PDF. Confira se o arquivo está válido e se há conexão para carregar o leitor.');
  }
}
async function loadCardStatement(file) {
  if(!file) return;
  state.statementError=''; render();
  try {
    if(file.size>10*1024*1024) throw new Error('O arquivo deve ter até 10 MB.');
    const cardId=$('#statement-card')?.value||state.statementCardId;
    const card=all('cartao').find((entry)=>entry.id===cardId);
    if(!card||!Number.isInteger(Number(card.billingDay))||Number(card.billingDay)<1||Number(card.billingDay)>31) throw new Error('Edite o cartão e informe o dia de cobrança antes de importar o extrato.');
    const isPdf=file.type==='application/pdf'||file.name.toLowerCase().endsWith('.pdf');
    let preview;
    if(isPdf) preview=await parsePdfCardStatement(file);
    else {
      const buffer=await file.arrayBuffer();
      let content=new TextDecoder('utf-8').decode(buffer);
      if(content.includes('\uFFFD')) content=new TextDecoder('windows-1252').decode(buffer);
      preview=parseCardStatement(content,file.name);
    }
    const appCards=all('cartao');
    const finals=[...new Set(preview.entries.map((entry)=>entry.cardLastFour).filter(Boolean))];
    const detectedFinals=preview.detectedCardFinals||[];
    if(isPdf&&preview.hasCardReference&&!detectedFinals.length) throw new Error('Encontrei a seção do cartão, mas não consegui ler os quatro últimos dígitos no PDF. Confira se o texto está selecionável ou envie o PDF original para ajustar a leitura.');
    const duplicateFinals=finals.filter((final)=>appCards.some((entry)=>entry.lastFour===final)&&appCards.filter((entry)=>entry.lastFour===final).length>1);
    if(duplicateFinals.length) throw new Error(`Não consegui escolher entre cartões duplicados com final ${duplicateFinals.join(', ')}. Cada cartão precisa ter um final único cadastrado.`);
    for(const final of finals) {
      const matches=appCards.filter((entry)=>entry.lastFour===final);
      if(!matches.length) continue;
      const matched=matches[0];
      if(!Number.isInteger(Number(matched.billingDay))||Number(matched.billingDay)<1||Number(matched.billingDay)>31) throw new Error(`Informe o dia de cobrança do cartão final ${final} antes de importar.`);
      preview.entries.filter((entry)=>entry.cardLastFour===final).forEach((entry)=>{entry.cardId=matched.id;});
    }
    const unmapped=preview.entries.filter((entry)=>!entry.cardId&&!entry.cardLastFour);
    if(unmapped.length&&detectedFinals.length===1) {
      const matched=appCards.find((entry)=>entry.lastFour===detectedFinals[0]);
      if(!matched) throw new Error(`Cadastre o cartão com final ${detectedFinals[0]} para importar este extrato.`);
      unmapped.forEach((entry)=>{entry.cardId=matched.id;});
    }
    if(unmapped.length&&detectedFinals.length===0) unmapped.forEach((entry)=>{entry.cardId=cardId;});
    const skippedUnmappedCount=detectedFinals.length>1?unmapped.length:0;
    const skippedCardFinals=[...new Set(preview.entries.filter((entry)=>entry.cardLastFour&&!entry.cardId).map((entry)=>entry.cardLastFour))];
    preview.entries=preview.entries.filter((entry)=>entry.cardId);
    if(!preview.entries.length) throw new Error(`Não encontrei compras dos cartões cadastrados neste PDF. Finais lidos: ${detectedFinals.join(', ')||'nenhum'}. Confira o final cadastrado e tente novamente.`);
    preview.expenses=round(preview.entries.filter((entry)=>entry.kind==='expense').reduce((total,entry)=>total+entry.amount,0));
    preview.credits=round(preview.entries.filter((entry)=>entry.kind==='credit').reduce((total,entry)=>total+entry.amount,0));
    preview.net=round(preview.expenses-preview.credits);
    preview.skippedCardFinals=skippedCardFinals;
    preview.skippedUnmappedCount=skippedUnmappedCount;
    preview.cardId=cardId;
    state.statementPreview=preview;
    state.statementCardId=cardId;
    persistCardStatement();
  } catch(error) { state.statementError=error.message||'Não foi possível ler este arquivo.'; }
  render();
}
function persistCardStatement() {
  if(!localAccount||state.demo) return;
  const store=readLocal();
  store.accounts||={};
  if(state.statementPreview) localAccount.cardStatement=state.statementPreview;
  else delete localAccount.cardStatement;
  store.accounts[localAccount.email]=localAccount;
  writeLocal(store);
}
function cardStatementPanel() {
  const preview=state.statementPreview;
  const cards=all('cartao');
  const eligibleCards=cards.filter((card)=>Number.isInteger(Number(card.billingDay))&&Number(card.billingDay)>=1&&Number(card.billingDay)<=31);
  const selectedCard=eligibleCards.some((card)=>card.id===preview?.cardId)?preview.cardId:eligibleCards.some((card)=>card.id===state.statementCardId)?state.statementCardId:eligibleCards[0]?.id||'';
  const visible=preview?[...preview.entries].sort((a,b)=>(state.statementSort==='asc'?a.amount-b.amount:b.amount-a.amount)||b.date.localeCompare(a.date)).slice(0,250):[];
  const matchedCards=preview?[...new Set(preview.entries.map((entry)=>entry.cardId||preview.cardId))].map(cardLabel):[];
  const storageNote=state.demo?'Na demonstração, a leitura fica temporária nesta sessão.': 'As movimentações reconhecidas ficam salvas somente no perfil deste navegador para aparecer nos relatórios e na projeção.';
  return `<section class="card panel">${panelHead('Ler extrato do cartão','Importe CSV, OFX ou PDF para consultar as movimentações e atualizar os relatórios.')}
    ${eligibleCards.length?field('Cartão padrão (se o PDF não indicar o final)',`<select id="statement-card">${eligibleCards.map((card)=>`<option value="${escape(card.id)}" ${card.id===selectedCard?'selected':''}>${escape(card.name)} · final ${escape(card.lastFour)} · cobrança dia ${card.billingDay}</option>`).join('')}</select>`,'full'):empty(cards.length?'Edite um cartão e informe o dia de cobrança para importar um extrato.':'Cadastre primeiro um cartão e informe o dia de cobrança para importar um extrato.')}
    ${field('Arquivo do extrato (CSV, OFX ou PDF)',`<input id="statement-file" type="file" accept=".csv,.ofx,.qfx,.txt,.pdf,text/csv,application/x-ofx,application/pdf" ${eligibleCards.length?'':'disabled'}>`,'full')}
    <p class="help">O arquivo original não é enviado nem salvo. ${storageNote} Em PDFs, o app associa as compras pelo final do cartão e importa somente os cartões cadastrados; outras seções da mesma fatura são ignoradas. O cartão padrão só é usado quando o extrato não informa nenhum final. Compras e créditos entram nos relatórios na data de cobrança. PDF digitalizado como imagem ainda exige OCR. Evite cadastrar manualmente as mesmas compras para não contar em dobro; importar outro extrato substitui o atual.</p>
    ${state.statementError?`<p class="error" role="alert">${escape(state.statementError)}</p>`:''}
    ${preview?`<div class="statement-preview"><div class="panel-head"><div><h3>${escape(preview.fileName)}</h3><p class="muted small">${preview.entries.length} movimentações reconhecidas · Cartões identificados: ${escape(matchedCards.join(', '))}</p></div>${btn('Limpar leitura','clear-statement','delete')}</div>
      ${preview.skippedCardFinals?.length?`<p class="help">Seções ignoradas por não estarem cadastradas no app: finais ${escape(preview.skippedCardFinals.join(', '))}.</p>`:''}
      ${preview.skippedUnmappedCount?`<p class="help">${preview.skippedUnmappedCount} linha${preview.skippedUnmappedCount===1?'':'s'} sem cartão associado (como resumos e limites) ${preview.skippedUnmappedCount===1?'foi ignorada':'foram ignoradas'} para não atribuir valor ao cartão errado.</p>`:''}
      <div class="stats"><article class="card stat"><span class="stat-label">Despesas</span><strong class="stat-value negative">${expenseMoney(preview.expenses)}</strong></article><article class="card stat"><span class="stat-label">Créditos e estornos</span><strong class="stat-value positive">${brl.format(preview.credits)}</strong></article><article class="card stat"><span class="stat-label">Gasto líquido</span><strong class="stat-value ${preview.net>0?'negative':preview.net<0?'positive':''}">${preview.net>0?expenseMoney(preview.net):brl.format(Math.abs(preview.net))}</strong></article></div>
      <div class="controls" style="margin:14px 0">${field('Ordenar valor',`<select id="statement-sort"><option value="desc" ${state.statementSort==='desc'?'selected':''}>Maior para menor</option><option value="asc" ${state.statementSort==='asc'?'selected':''}>Menor para maior</option></select>`)}</div>
      <div class="table-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th>Cartão</th><th>Tipo</th><th>Valor</th></tr></thead><tbody>${visible.map((item)=>`<tr><td class="nowrap">${escape(item.date.split('-').reverse().join('/'))}</td><td>${escape(item.description)}</td><td class="nowrap">${escape(cardLabel(item.cardId||preview.cardId))}</td><td>${item.kind==='expense'?'Despesa':'Crédito/estorno'}</td><td class="nowrap ${item.kind==='expense'?'negative':'positive'}">${item.kind==='expense'?expenseMoney(item.amount):brl.format(item.amount)}</td></tr>`).join('')}</tbody></table></div>
      ${preview.entries.length>visible.length?`<p class="help">Mostrando ${visible.length} resultados de ${preview.entries.length}, ordenados pelo valor; os totais incluem o arquivo todo.</p>`:''}
    </div>`:''}
  </section>`;
}
function cardInvoiceExpected(cardId,month) {
  const charges=[...all('movimento').filter((item)=>item.creditCard&&item.cardId===cardId),...statementTransactions().filter((item)=>item.cardId===cardId)];
  return round(charges.flatMap(cardInstallments).filter((item)=>monthOf(item.date)===month).reduce((total,item)=>total+(item.kind==='expense'?item.amount:-item.amount),0));
}
function invoiceBillingDate(month,card) {
  const lastDay=new Date(parseDate(shiftMonth(month,1)+'-01').getTime()-86400000).getUTCDate();
  return dayStamp(month,Math.min(Number(card.billingDay),lastDay));
}
function invoiceOverviewRows() {
  const months=[-1,0,1,2,3,4].map((offset)=>shiftMonth(currentMonth,offset));
  return all('cartao').filter((card)=>Number.isInteger(Number(card.billingDay))&&Number(card.billingDay)>=1&&Number(card.billingDay)<=31).flatMap((card)=>months.map((month)=>{
    const payment=all('movimento').find((item)=>item.source==='card-invoice-payment'&&item.cardId===card.id&&item.invoiceMonth===month);
    const expected=cardInvoiceExpected(card.id,month);
    if(!payment&&expected<=0) return null;
    const dueDate=invoiceBillingDate(month,card);
    const paid=Boolean(payment);
    return {card,month,dueDate,amount:paid?payment.amount:expected,paid,paidDate:payment?.date||'',status:paid?'Paga':dueDate<today?'Atrasada':'Em aberto'};
  })).filter(Boolean).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.card.name.localeCompare(b.card.name));
}
function updateInvoiceSuggestions() {
  const form=$('#invoice-form');
  if(!form) return;
  const card=all('cartao').find((item)=>item.id===form.elements.cardId.value);
  const month=form.elements.invoiceMonth.value;
  if(!card||!/^\d{4}-\d{2}$/.test(month)) return;
  const expected=cardInvoiceExpected(card.id,month);
  $('#invoice-expected').textContent=`Total de compras e créditos conhecidos para ${fmtMonth(month)}: ${brl.format(expected)}.`;
  if(form.elements.amount.dataset.edited!=='true') form.elements.amount.value=expected>0?expected.toFixed(2):'';
  if(form.elements.date.dataset.edited!=='true') form.elements.date.value=invoiceBillingDate(month,card);
}
function invoiceDialog(initialCardId='',initialMonth=currentMonth) {
  const cards=all('cartao').filter((card)=>Number.isInteger(Number(card.billingDay))&&Number(card.billingDay)>=1&&Number(card.billingDay)<=31);
  if(!cards.length) { toast('Cadastre um cartão e informe o dia de cobrança antes de lançar uma fatura.'); return; }
  const cardId=cards.some((card)=>card.id===initialCardId)?initialCardId:cards[0].id;
  const month=/^\d{4}-\d{2}$/.test(initialMonth)?initialMonth:currentMonth;
  showDialog(`<form id="invoice-form"><div class="panel-head"><h2 id="dialog-title">Lançar / pagar fatura</h2>${iconBtn('close','Fechar','close')}</div><div class="grid-fields">
    ${field('Cartão',`<select name="cardId">${cards.map((card)=>`<option value="${escape(card.id)}" ${card.id===cardId?'selected':''}>${escape(card.name)} · final ${escape(card.lastFour)}</option>`).join('')}</select>`) }
    ${field('Mês da fatura',`<input type="month" name="invoiceMonth" value="${month}" required>`) }
    <p id="invoice-expected" class="help full"></p>
    ${field('Valor pago (R$)',moneyInput('amount','',0.01))}
    ${field('Data do pagamento',`<input type="date" name="date" value="${today}" required>`) }
    <p class="help full">O pagamento aparecerá como despesa nos relatórios. As compras dessa fatura serão substituídas pelo pagamento para evitar contagem em dobro. Registre o valor integral da fatura.</p>
    </div><p class="error" role="alert"></p><div class="form-actions">${btn('Cancelar','close')}<button class="btn primary">Registrar pagamento</button></div></form>`);
  updateInvoiceSuggestions();
}
function backupPayload() {
  return {app:'Bolso',backupVersion:1,exportedAt:new Date().toISOString(),account:{email:localAccount.email,name:localAccount.name,records:localAccount.records||accountRecords||[],cardStatement:localAccount.cardStatement||null,dashboardPreferences:localAccount.dashboardPreferences||null}};
}
function exportBackup() {
  if(!localAccount||state.demo) { toast('Entre na sua conta local para exportar o backup.'); return; }
  const payload=backupPayload();
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=`bolso-backup-${today}.json`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast('Backup exportado. Guarde o arquivo em um local seguro.');
}
async function importBackup(file) {
  if(!file) return;
  try {
    if(!localAccount||state.demo) throw new Error('Entre na mesma conta local para importar o backup.');
    if(file.size>20_000_000) throw new Error('O backup deve ter no máximo 20 MB.');
    const data=JSON.parse(await file.text());
    const account=data?.account;
    if(data?.app!=='Bolso'||data?.backupVersion!==1||!account||typeof account!=='object') throw new Error('Este arquivo não é um backup compatível do Bolso.');
    if(String(account.email||'').trim().toLowerCase()!==localAccount.email.toLowerCase()) throw new Error('Este backup pertence a outro e-mail. Entre na conta correspondente para restaurá-lo.');
    if(!Array.isArray(account.records)||account.records.length>100000) throw new Error('A lista de registros do backup é inválida.');
    const validTypes=new Set(['area','movimento','salario','investimento','cartao']);
    if(account.records.some((item)=>!item||typeof item!=='object'||Array.isArray(item)||!validTypes.has(item.type)||typeof item.id!=='string'||!item.id.trim())) throw new Error('O backup contém registros inválidos.');
    const statement=account.cardStatement??null;
    if(statement!==null&&(!statement||!Array.isArray(statement.entries)||statement.entries.some((entry)=>!entry||typeof entry.description!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)||!Number.isFinite(Number(entry.amount))||!['expense','credit'].includes(entry.kind)))) throw new Error('O extrato salvo no backup está inválido.');
    if(!window.confirm(`Importar este backup vai substituir os dados atuais desta conta (${account.records.length} registros). Deseja continuar?`)) return false;
    localAccount.name=String(account.name||localAccount.name).slice(0,80);
    localAccount.records=account.records;
    if(statement) localAccount.cardStatement=statement;
    else delete localAccount.cardStatement;
    if(account.dashboardPreferences&&typeof account.dashboardPreferences==='object') localAccount.dashboardPreferences=account.dashboardPreferences;
    else delete localAccount.dashboardPreferences;
    accountRecords=localAccount.records;
    state.records=accountRecords;
    state.statementPreview=localAccount.cardStatement||null;
    state.statementCardId=state.statementPreview?.cardId||'';
    state.statementError='';
    const store=readLocal();
    store.accounts||={};
    store.accounts[localAccount.email]=localAccount;
    writeLocal(store);
    dialog.close();
    render();
    toast('Backup importado e dados restaurados.');
    return true;
  } catch(error) { toast(error.message||'Não foi possível importar o backup.'); return false; }
}
function setDriveStatus(message,error=false) {
  const status=$('#drive-sync-status');
  if(status) { status.textContent=message; status.classList.toggle('negative',error); status.classList.toggle('positive',!error); }
}
function updateDriveButtons() {
  const connected=driveAuthorized();
  ['drive-upload','drive-download','drive-delete','drive-disconnect'].forEach((action)=>{
    const button=$(`[data-action="${action}"]`);
    if(button) button.disabled=!connected;
  });
}
function driveSyncDialog() {
  const configured=driveSyncConfigured();
  showDialog(`<section id="drive-sync-dialog"><div class="panel-head"><h2 id="dialog-title">Sincronização privada</h2>${iconBtn('close','Fechar','close')}</div>
    <p class="help">Use a mesma conta local do Bolso, a mesma conta Google e a mesma frase secreta nos dispositivos. O Bolso criptografa os dados neste navegador antes de enviá-los ao Drive. O token Google e a frase secreta não ficam salvos.</p>
    <label class="field">Frase secreta de criptografia<input id="drive-passphrase" type="password" minlength="12" maxlength="256" autocomplete="new-password" placeholder="Pelo menos 12 caracteres"></label>
    <p class="help">Guarde a frase em local seguro: sem ela, o backup não pode ser recuperado. Enviar substitui o backup no Drive; baixar substitui os dados deste aparelho, sem mesclar lançamentos.</p>
    <div class="drive-sync-actions"><button type="button" class="btn secondary" data-action="drive-connect" disabled>${icon('cloud_sync')}Conectar Google Drive</button><button type="button" class="btn secondary" data-action="drive-upload" disabled>${icon('upload')}Enviar deste aparelho</button><button type="button" class="btn secondary" data-action="drive-download" disabled>${icon('download')}Baixar do Drive</button><button type="button" class="btn secondary danger" data-action="drive-delete" disabled>${icon('delete')}Apagar backup</button><button type="button" class="btn secondary" data-action="drive-disconnect" disabled>Desconectar</button></div>
    <p id="drive-sync-status" class="help ${configured?'':'negative'}" role="status">${configured?'Carregando autorização segura do Google…':googleClientConfigured()?'A sincronização com Drive continua desativada enquanto finalizamos as informações de privacidade.':'Para ativar, falta cadastrar o ID OAuth Web do projeto Bolso.'}</p>
    <p class="help">A sincronização usa somente a pasta privada do Bolso no Drive. Consulte os <a href="./termos.html" target="_blank" rel="noopener">Termos e a Política de Privacidade</a>.</p>
  </section>`);
  updateDriveButtons();
  if(configured) prepareGoogleDrive().then(()=>{const button=$('[data-action="drive-connect"]');if(button) button.disabled=false;setDriveStatus('Google pronto. Conecte sua conta quando quiser.');}).catch((error)=>setDriveStatus(error.message,true));
}
async function driveUpload() {
  const passphrase=$('#drive-passphrase')?.value||'';
  if(passphrase.length<12) throw new Error('Informe uma frase secreta de pelo menos 12 caracteres.');
  setDriveStatus('Criptografando e enviando backup…');
  const encrypted=await encryptDriveBackup(backupPayload(),passphrase);
  const saved=await writeDriveBackup(encrypted,localAccount.email);
  setDriveStatus(`Backup criptografado salvo no Google Drive${saved.modifiedTime?' em '+new Date(saved.modifiedTime).toLocaleString('pt-BR'):''}.`);
}
async function driveDownload() {
  const passphrase=$('#drive-passphrase')?.value||'';
  if(passphrase.length<12) throw new Error('Informe a frase secreta usada ao enviar o backup.');
  setDriveStatus('Buscando o backup no Google Drive…');
  const remote=await readDriveBackup(localAccount.email);
  if(!remote) throw new Error('Não encontrei um backup do Bolso nesta conta Google.');
  if(remote.content.length>30000000) throw new Error('O backup do Drive é grande demais para abrir com segurança.');
  const payload=await decryptDriveBackup(remote.content,passphrase);
  if(payload?.account?.email?.toLowerCase()!==localAccount?.email?.toLowerCase()) throw new Error('Este backup pertence a outro e-mail do Bolso. Entre na conta local correspondente antes de baixar.');
  const imported=await importBackup(new File([JSON.stringify(payload)],'bolso-drive-backup.json',{type:'application/json'}));
  if(imported) setDriveStatus(`Dados restaurados do Drive${remote.file.modifiedTime?' · salvo em '+new Date(remote.file.modifiedTime).toLocaleString('pt-BR'):''}.`);
  else setDriveStatus('Download cancelado; seus dados locais continuam como estavam.');
}
function cardDialog(item={}) {
  showDialog(`<form id="card-form" data-id="${escape(item.id||'')}"><div class="panel-head"><h2 id="dialog-title">${item.id?'Editar cartão':'Adicionar cartão'}</h2>${iconBtn('close','Fechar','close')}</div><div class="grid-fields">
    ${field('Nome para identificar','<input name="name" maxlength="60" required placeholder="Ex. Cartão principal" value="'+escape(item.name||'')+'">','full')}
    ${field('Final do cartão','<input name="lastFour" inputmode="numeric" pattern="[0-9]{4}" minlength="4" maxlength="4" required placeholder="1234" value="'+escape(item.lastFour||'')+'">')}
    ${field('Limite (R$)',moneyInput('limit',item.limit,0))}
    ${field('Dia de cobrança','<input name="billingDay" type="number" min="1" max="31" step="1" required placeholder="Ex. 10" value="'+escape(item.billingDay??'')+'">')}
    <p class="help full">As compras entram no saldo fixo na próxima cobrança no dia escolhido. Sem a data de fechamento da fatura, o app usa o próximo dia de cobrança igual ou posterior à compra.</p>
    <label class="check full"><input type="checkbox" name="active" ${item.active===false?'':'checked'}> Cartão disponível para novos lançamentos</label>
    <p class="help full">Para sua segurança, informe somente os quatro últimos dígitos. O número completo não é armazenado.</p>
    </div><p class="error" role="alert"></p><div class="form-actions">${btn('Cancelar','close')}<button class="btn primary">Salvar cartão</button></div></form>`);
}

function filteredReportTransactions() {
  const filters=state.reportFilters;
  const items=allTransactions();
  const sorters={
    'date-desc':(a,b)=>b.date.localeCompare(a.date)||b.amount-a.amount,
    'date-asc':(a,b)=>a.date.localeCompare(b.date)||a.amount-b.amount,
    'amount-desc':(a,b)=>b.amount-a.amount||b.date.localeCompare(a.date),
    'amount-asc':(a,b)=>a.amount-b.amount||b.date.localeCompare(a.date),
  };
  const validRange=/^\d{4}-\d{2}$/.test(filters.from)&&/^\d{4}-\d{2}$/.test(filters.to)&&filters.from<=filters.to;
  const filtered=validRange?items.filter((item)=>monthOf(item.date)>=filters.from&&monthOf(item.date)<=filters.to
    &&(filters.category==='all'||item.category===filters.category)
    &&(filters.card==='all'||item.cardId===filters.card)
    &&(filters.area==='all'||areaOf(item)===filters.area)).sort(sorters[filters.sort]||sorters['date-desc']):[];
  return {filters,items,filtered,validRange};
}
function exportReportCSV() {
  const {filters,filtered,validRange}=filteredReportTransactions();
  if(!validRange) { toast('Corrija o período antes de exportar.'); return; }
  if(!filtered.length) { toast('Não há lançamentos para exportar com estes filtros.'); return; }
  const rows=[['Data','Descrição','Categoria','Cartão','Área','Tipo','Valor (R$)'],...filtered.map((item)=>[
    item.date.split('-').reverse().join('/'),item.name,item.category||'',item.cardId?cardLabel(item.cardId):'',areaOf(item),item.kind==='expense'?'Despesa':'Receita',
    (item.kind==='expense'?-Math.abs(item.amount):Math.abs(item.amount)).toFixed(2).replace('.',',')
  ])];
  const csv='\uFEFF'+rows.map((row)=>row.map((value)=>`"${String(value).replaceAll('"','""')}"`).join(';')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const anchor=document.createElement('a'); anchor.href=url; anchor.download=`relatorio-${filters.from}-a-${filters.to}.csv`; anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(`${filtered.length} lançamentos exportados em CSV.`);
}
function reportDetailsSection() {
  const {filters,items,filtered,validRange}=filteredReportTransactions();
  const categoriesList=[...new Set(items.map((item)=>item.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const areasList=[...new Set([...all('area').map((item)=>item.name),...items.map(areaOf)])].sort((a,b)=>a.localeCompare(b));
  const monthLabel=(month)=>/^\d{4}-\d{2}$/.test(month)?fmtMonth(month):'—';
  const filterSummary=[`Período: ${monthLabel(filters.from)} a ${monthLabel(filters.to)}`,filters.category!=='all'?`Categoria: ${filters.category}`:'Todas as categorias',filters.card!=='all'?`Cartão: ${cardLabel(filters.card)}`:'Todos os cartões',filters.area!=='all'?`Área: ${filters.area}`:'Todas as áreas'];
  return `<section class="card panel">${panelHead('Lançamentos detalhados','Filtre o período, a categoria, o cartão e a área; ordene por data ou valor.',`<div class="report-actions">${btn('Exportar CSV','report-export-csv','download')}${btn('Salvar em PDF','report-export-pdf','picture_as_pdf')}</div>`)}
    <div class="controls report-filters" style="margin-bottom:14px">
      ${field('De','<input id="report-from" type="month" value="'+escape(filters.from)+'" required>')}
      ${field('Até','<input id="report-to" type="month" value="'+escape(filters.to)+'" required>')}
      ${field('Categoria',`<select id="report-category"><option value="all">Todas</option>${categoriesList.map((name)=>`<option value="${escape(name)}" ${filters.category===name?'selected':''}>${escape(name)}</option>`).join('')}</select>`)}
      ${field('Cartão',`<select id="report-card"><option value="all">Todos</option>${all('cartao').map((card)=>`<option value="${escape(card.id)}" ${filters.card===card.id?'selected':''}>${escape(card.name)} · final ${escape(card.lastFour)}</option>`).join('')}</select>`)}
      ${field('Área',`<select id="report-area"><option value="all">Todas</option>${areasList.map((name)=>`<option value="${escape(name)}" ${filters.area===name?'selected':''}>${escape(name)}</option>`).join('')}</select>`)}
      ${field('Ordenar por',`<select id="report-sort"><option value="date-desc" ${filters.sort==='date-desc'?'selected':''}>Data: mais recente</option><option value="date-asc" ${filters.sort==='date-asc'?'selected':''}>Data: mais antiga</option><option value="amount-desc" ${filters.sort==='amount-desc'?'selected':''}>Valor: maior para menor</option><option value="amount-asc" ${filters.sort==='amount-asc'?'selected':''}>Valor: menor para maior</option></select>`)}
    </div>
    <p class="muted small report-criteria">${filterSummary.map(escape).join(' · ')}</p>
    ${validRange?`<p class="muted small">${filtered.length} lançamento${filtered.length===1?'':'s'} encontrado${filtered.length===1?'':'s'}.</p>`:empty('O mês inicial deve ser anterior ou igual ao mês final.')}
    ${validRange&&filtered.length?`<div class="table-wrap report-table"><table><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Cartão</th><th>Área</th><th>Tipo</th><th>Valor</th></tr></thead><tbody>${filtered.map((item)=>`<tr><td class="nowrap">${escape(item.date.split('-').reverse().join('/'))}</td><td>${escape(item.name)}</td><td>${escape(item.category||'—')}</td><td>${item.cardId?escape(cardLabel(item.cardId)):'—'}</td><td>${escape(areaOf(item))}</td><td>${item.kind==='expense'?'Despesa':'Receita'}</td><td class="nowrap">${item.kind==='expense'?expenseMoney(item.amount):brl.format(item.amount)}</td></tr>`).join('')}</tbody></table></div>`:validRange?empty('Nenhum lançamento corresponde aos filtros.'):''}
  </section>`;
}

function reportPage() {
  const base = monthTransactions(state.month), prior = monthTransactions(state.compare);
  const baseInc = amountBy(base,'income'), baseExp = amountBy(base,'expense');
  const priorInc = amountBy(prior,'income'), priorExp = amountBy(prior,'expense');
  const metrics = [['Receitas',baseInc,priorInc], ['Despesas',baseExp,priorExp], ['Saldo',round(baseInc-baseExp),round(priorInc-priorExp)]];
  const costs = (items, category) => sum(items.filter((x) => x.kind === 'expense' && x.category === category));
  const areasList=[...new Set([...all('area').map((item)=>item.name),...all('movimento').map(areaOf)])];
  const monthlyByArea=areasList.map((name)=>{
    const opening=balanceAt(name,shiftMonth(state.month,-1));
    const closing=balanceAt(name,state.month);
    return [name,opening,closing,round(closing-opening)];
  });
  const openingTotal=round(monthlyByArea.reduce((total,row)=>total+row[1],0));
  const closingTotal=round(monthlyByArea.reduce((total,row)=>total+row[2],0));
  const monthlyChange=round(closingTotal-openingTotal);
  const benefitNames=new Set(benefitAreas().map((area)=>area.name));
  const fixedAreaNames=fixedAreaNamesForForecast();
  const salaryConfig=all('salario')[0];
  const netSalary=salaryConfig?salary({...salaryConfig,benefits:salaryConfig.benefits||[]}).net:0;
  let projectedFixedTotal=0,projectedAccumulatedTotal=0;
  const forecasts=Array.from({length:state.projectionMonths},(_,index)=>{
    const month=shiftMonth(state.month,index+1);
    const items=monthTransactions(month);
    const income=amountBy(items,'income');
    const recordedBenefits=items.filter((item)=>item.kind==='income'&&benefitNames.has(areaOf(item)));
    const benefitsReceived=recordedBenefits.length?sum(recordedBenefits):(salaryConfig?.benefits||[]).filter((item)=>item.benefit).reduce((total,item)=>total+benefitAmountForMonth(item,month),0);
    const salaryRecorded=items.some((item)=>item.kind==='income'&&item.category==='Salário'&&fixedAreaNames.has(areaOf(item)));
    const salaryForecast=salaryConfig&&!salaryRecorded?netSalary:0;
    const benefitsForecast=recordedBenefits.length?0:benefitsReceived;
    const fixedIncome=sum(items.filter((item)=>item.kind==='income'&&fixedAreaNames.has(areaOf(item))));
    const fixedExpenses=sum(items.filter((item)=>item.kind==='expense'&&fixedAreaNames.has(areaOf(item))));
    projectedFixedTotal+=fixedIncome+salaryForecast-fixedExpenses;
    const expenses=amountBy(items,'expense');
    const monthlyBalance=round(income+salaryForecast+benefitsForecast-expenses);
    projectedAccumulatedTotal+=monthlyBalance;
    const installments=sum(items.filter((item)=>item.kind==='expense'&&item.isInstallment));
    const investmentContributions=sum(items.filter((item)=>item.kind==='expense'&&(item.source==='investment-contribution'||item.investmentId)));
    return {month,installments,investmentContributions,otherExpenses:round(expenses-installments-investmentContributions),benefitsReceived,monthlyBalance,fixedClosing:round(projectedFixedTotal),closing:round(projectedAccumulatedTotal)};
  });
  const list = [...new Set([...base,...prior].filter((x) => x.kind==='expense').map((x) => x.category))]
    .sort((a,b) => costs(base,b)+costs(prior,b)-costs(base,a)-costs(prior,a));
  const variation = (main,other) => {
    const delta = round(main-other);
    return `<span class="${delta===0?'muted':''}">${delta>0?'+':''}${brl.format(delta)}</span>${other>0 ? `<span class="muted small"> · ${new Intl.NumberFormat('pt-BR',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'}).format(delta/other)}</span>` : ''}`;
  };
  const reportTable = (pairs,expenseRows=false) => `<div class="table-wrap report-table"><table><thead><tr><th>Indicador</th><th style="text-transform:capitalize">${fmtMonth(state.month)}</th><th style="text-transform:capitalize">${fmtMonth(state.compare)}</th><th>Diferença</th></tr></thead><tbody>
    ${pairs.map(([label,left,right]) => { const expense=expenseRows||label==='Despesas'; return `<tr><td><strong>${escape(label)}</strong></td><td class="nowrap">${expense?expenseMoney(left):brl.format(left)}</td><td class="nowrap">${expense?expenseMoney(right):brl.format(right)}</td><td class="nowrap">${variation(left,right)}</td></tr>`; }).join('')}</tbody></table></div>`;
  const max = Math.max(1, ...list.map((name) => costs(base,name)));
  return head('Relatórios','Compare dois meses e veja quais categorias mais pesaram no orçamento.')+
    `<section class="card panel">
      ${panelHead('Comparar períodos','Selecione os meses para atualizar os indicadores.')}
      <div class="controls" style="margin-bottom:14px">${field('Mês principal',monthControl('month',state.month,'Mês principal'))}${field('Mês de comparação',monthControl('compare',state.compare,'Mês de comparação'))}</div>
      ${reportTable(metrics)}
    </section>
    ${reportDetailsSection()}
    <section class="card panel">${panelHead('Balanço do mês','Saldo ao final do período e variação em cada área.')}
      <div class="table-wrap report-table"><table><thead><tr><th>Área</th><th>Saldo anterior</th><th>Saldo final</th><th>Variação no mês</th></tr></thead><tbody>
      ${monthlyByArea.map(([name,opening,closing,change])=>`<tr><td><strong>${escape(name)}</strong></td><td>${brl.format(opening)}</td><td>${brl.format(closing)}</td><td class="${change<0?'negative':'positive'}">${brl.format(change)}</td></tr>`).join('')}
      <tr><td><strong>Total</strong></td><td>${brl.format(openingTotal)}</td><td>${brl.format(closingTotal)}</td><td>${brl.format(monthlyChange)}</td></tr>
      </tbody></table></div>
    </section>
    <section class="card panel">${panelHead('Projeção dos próximos meses','Compras parceladas e aportes mensais reduzem o saldo previsto nos meses correspondentes.')}
      <div class="controls projection-controls">${field('Meses para projetar',`<select id="projection-months">${[3,6,12,24,60].map((months)=>`<option value="${months}" ${state.projectionMonths===months?'selected':''}>${months} meses</option>`).join('')}</select>`)}</div>
      <div class="table-wrap report-table"><table><thead><tr><th>Mês</th><th>Parcelas no cartão</th><th>Aportes de investimento</th><th>Outras despesas</th><th>Saldo benefícios</th><th>Saldo do mês</th><th>Saldo fixo</th><th>Saldo acumulado</th></tr></thead><tbody>
      ${forecasts.map((item)=>`<tr><td class="nowrap" style="text-transform:capitalize">${fmtMonth(item.month)}</td><td class="nowrap">${expenseMoney(item.installments)}</td><td class="nowrap">${expenseMoney(item.investmentContributions)}</td><td class="nowrap">${expenseMoney(item.otherExpenses)}</td><td class="nowrap">${brl.format(item.benefitsReceived)}</td><td class="nowrap ${item.monthlyBalance<0?'negative':'positive'}">${brl.format(item.monthlyBalance)}</td><td class="nowrap ${item.fixedClosing<0?'negative':''}">${brl.format(item.fixedClosing)}</td><td class="nowrap ${item.closing<0?'negative':'positive'}">${brl.format(item.closing)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="help">Saldo fixo e saldo acumulado começam em zero no primeiro mês projetado e acumulam as receitas previstas menos as despesas. Saldo fixo exclui benefícios; saldo benefícios mostra os benefícios recebidos a cada mês.</p>
    </section>
    <div class="split">
      <section class="card panel">${panelHead('Despesas por categoria','Comparativo entre os períodos selecionados.')}${list.length ? reportTable(list.map((name) => [name,costs(base,name),costs(prior,name)]),true) : empty('Nenhuma despesa nos meses selecionados.')}</section>
      <section class="card panel">${panelHead('Distribuição das despesas','Gastos por categoria no mês principal.')}
        ${baseExp ? `<div class="report-bars">${list.filter((name) => costs(base,name)>0).map((name) => {
          const cost = costs(base,name);
          return `<div class="bar-line"><strong>${escape(name)}</strong><div class="bar-track" aria-hidden="true"><div class="bar-fill" style="width:${cost/max*100}%"></div></div>${expenseMoney(cost)}</div>`;
        }).join('')}</div>` : empty('Sem despesas no mês principal.')}
      </section>
    </div>`;
}


const chartInteractions=new WeakMap();
function drawChart(canvas, series, labels, interaction=null) {
  if (!canvas) return;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!width || !height) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale,0,0,scale,0,0);
  const raw = Math.max(0,...series.flatMap((line) => line.values));
  const base = Math.pow(10,Math.floor(Math.log10(raw / 4 || 1)));
  const step = ([1,2,2.5,5,10].find((n) => n*base >= raw / 4) || 10)*base;
  const max = step*4;
  const length = series[0].values.length;
  const top = 12, bottom = height-28, left = 52, right = width-18;
  const x = (i) => left+i*(right-left)/Math.max(1,length-1);
  const y = (value) => bottom-value*(bottom-top)/max;
  const theme=getComputedStyle(document.documentElement);
  const chartAxis=theme.getPropertyValue('--chart-axis').trim()||'#69667d';
  const chartGrid=theme.getPropertyValue('--chart-grid').trim()||'#ebeaf1';
  const chartGuide=theme.getPropertyValue('--chart-guide').trim()||'#8b98a2';
  const chartPoint=theme.getPropertyValue('--chart-point').trim()||'#fff';
  const paint=(activeIndex=null)=>{
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.clearRect(0,0,width,height);
    ctx.font = '11px DM Sans, sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = chartAxis;
    for (let i=0;i<=4;i++) {
      const value=step*i;
      ctx.strokeStyle=chartGrid; ctx.beginPath(); ctx.moveTo(left,y(value)); ctx.lineTo(right,y(value)); ctx.stroke();
      ctx.fillText('R$ '+compact.format(value),left-6,y(value),left-7);
    }
    ctx.textAlign='center';
    for(const [i,label] of labels) ctx.fillText(label,x(i),bottom+16,46);
    for(const line of series) {
      const plot=()=>line.values.forEach((value,i)=>i?ctx.lineTo(x(i),y(value)):ctx.moveTo(x(0),y(value)));
      if(line.fill) { ctx.beginPath(); plot(); ctx.lineTo(right,bottom); ctx.lineTo(left,bottom); ctx.closePath(); ctx.fillStyle=line.fill; ctx.fill(); }
      ctx.beginPath(); plot(); ctx.strokeStyle=line.color; ctx.lineWidth=2.5; ctx.lineJoin='round'; ctx.stroke();
    }
    if(activeIndex!==null) {
      ctx.beginPath(); ctx.moveTo(x(activeIndex),top); ctx.lineTo(x(activeIndex),bottom); ctx.strokeStyle=chartGuide; ctx.lineWidth=1; ctx.setLineDash([3,3]); ctx.stroke(); ctx.setLineDash([]);
      for(const line of series) { ctx.beginPath(); ctx.arc(x(activeIndex),y(line.values[activeIndex]),4,0,Math.PI*2); ctx.fillStyle=line.color; ctx.fill(); ctx.strokeStyle=chartPoint; ctx.lineWidth=1.5; ctx.stroke(); }
    }
  };
  paint();
  if(!interaction) return;
  const tooltip=document.getElementById(interaction.tooltipId);
  if(!tooltip) return;
  const model={width,height,left,right,top,bottom,x,y,length,series,pointLabels:interaction.pointLabels,paint,tooltip,activeIndex:0};
  chartInteractions.set(canvas,model);
  canvas.tabIndex=0;
  canvas.setAttribute('aria-describedby',interaction.tooltipId);
  const showPoint=(index,pointX,pointY)=>{
    const current=chartInteractions.get(canvas);
    if(!current) return;
    current.activeIndex=Math.max(0,Math.min(current.length-1,index));
    current.paint(current.activeIndex);
    const day=current.pointLabels[current.activeIndex];
    const rows=current.series.map((line)=>{
      const amount=line.values[current.activeIndex];
      const value=line.kind==='expense'?(amount===0?brl.format(0):`− ${brl.format(amount)}`):`+ ${brl.format(amount)}`;
      return `<div class="chart-tooltip-row"><span><i style="background:${line.color}"></i>${escape(line.name)}</span><strong class="${line.kind==='expense'&&amount>0?'negative':''}">${value}</strong></div>`;
    }).join('');
    current.tooltip.innerHTML=`<strong>${escape(day)}</strong>${rows}`;
    current.tooltip.hidden=false;
    current.tooltip.style.left=Math.max(4,Math.min(pointX+9,current.width-196))+'px';
    current.tooltip.style.top=Math.max(4,Math.min(pointY-58,current.height-84))+'px';
    canvas.setAttribute('aria-label',`Fluxo do mês, ${day}. ${current.series.map((line)=>`${line.name} ${line.kind==='expense'&&line.values[current.activeIndex]!==0?'menos ':''}${brl.format(line.values[current.activeIndex])}`).join('; ')}`);
  };
  const hidePoint=()=>{const current=chartInteractions.get(canvas);if(current){current.tooltip.hidden=true;current.paint();}};
  if(canvas.dataset.interactiveBound) return;
  canvas.dataset.interactiveBound='true';
  canvas.addEventListener('pointermove',(event)=>{
    const current=chartInteractions.get(canvas);if(!current)return;
    const rect=canvas.getBoundingClientRect();
    const pointX=event.clientX-rect.left,pointY=event.clientY-rect.top;
    const index=Math.round((pointX-current.left)/(current.right-current.left)*Math.max(1,current.length-1));
    showPoint(index,pointX,pointY);
  });
  canvas.addEventListener('pointerleave',hidePoint);
  canvas.addEventListener('focus',()=>{const current=chartInteractions.get(canvas);if(current)showPoint(current.activeIndex,current.x(current.activeIndex),current.y(current.series[0].values[current.activeIndex]));});
  canvas.addEventListener('blur',hidePoint);
  canvas.addEventListener('keydown',(event)=>{
    if(!['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key))return;
    const current=chartInteractions.get(canvas);if(!current)return;
    if(event.key==='Escape'){hidePoint();return;}
    event.preventDefault();
    const next=event.key==='Home'?0:event.key==='End'?current.length-1:current.activeIndex+(event.key==='ArrowRight'?1:-1);
    showPoint(next,current.x(Math.max(0,Math.min(current.length-1,next))),current.y(current.series[0].values[Math.max(0,Math.min(current.length-1,next))]));
  });
}
function progressLabels(length, prefix) {
  return [...new Set([0,.25,.5,.75,1].map((fraction) => Math.round(length*fraction)))].map((index) =>
    [index, prefix ? (index ? index+' '+prefix : 'Início') : String(index+1)]);
}
function overviewChart() {
  const list = monthTransactions(state.month);
  const length = new Date(parseDate(shiftMonth(state.month,1)+'-01').getTime()-86400000).getUTCDate();
  const dark=document.documentElement.dataset.theme==='dark';
  const lines = [['income',dark?'#48d6a6':'#10876d',dark?'#48d6a61a':'#0aa88712','Receitas'],['expense',dark?'#ff7888':'#d35a78',null,'Despesas']].map(([kind,color,fill,name]) => {
    const values = Array.from({length},(_,i) => sum(list.filter((item) => item.kind === kind && Number(item.date.slice(8)) <= i+1)));
    return { color,fill,values,name,kind };
  });
  drawChart($('#flow'),lines,progressLabels(length-1),{tooltipId:'flow-tooltip',pointLabels:Array.from({length},(_,i)=>humanDate(dayStamp(state.month,i+1)))});
}
function render() {
  updateThemeButton();
  $('#crumb').textContent = sections[state.page][0];
  $('#nav').innerHTML = '<p class="nav-label">MENU PRINCIPAL</p>' + Object.entries(sections).map(([key,[label,glyph]]) =>
    `<a class="nav-item ${key===state.page?'active':''}" href="#${key}" ${key===state.page?'aria-current="page"':''} aria-label="${label}" title="${label}">${icon(glyph)}<span>${label}</span></a>`).join('');
  const person = state.demo ? 'Alex' : localAccount?.name;
  $('#profile').innerHTML = `<span class="avatar">${escape((person || 'B').slice(0,1).toUpperCase())}</span><div><strong>${escape(person || 'Bolso')}</strong><small>${state.demo ? 'Demonstração' : localAccount ? 'Salvo neste navegador' : 'Perfil local'}</small></div>
    ${localAccount&&!state.demo ? iconBtn('edit','Editar perfil','edit-profile')+iconBtn('logout','Sair da conta','signout') : ''}`;
  $('#top-actions').innerHTML = (state.demo ? '' : btn('Ver exemplo','demo','science')) +
    (localAccount || state.demo ? btn('Novo lançamento','add','add','primary') : '');
  main.setAttribute('aria-busy','false');
  if (!localAccount && !state.demo) {
    const creating = state.authMode === 'cadastro';
    const recovering = state.authMode === 'recuperar';
    main.innerHTML = head('Suas finanças começam aqui','Cada conta tem seu próprio espaço para registrar e acompanhar os dados.') +
      `<section class="card panel auth-card">
      ${panelHead(creating ? 'Crie sua conta' : recovering ? 'Recuperar senha' : 'Entre na sua conta',recovering?'Defina uma nova senha para a conta salva neste navegador.':'')}
      <form id="auth-form">
        <div class="grid-fields">
          ${creating ? field('Nome','<input name="nome" autocomplete="name" maxlength="80" required>','full') : ''}
          ${field('E-mail','<input type="email" name="email" autocomplete="email" maxlength="254" required>','full')}
          ${field(recovering?'Nova senha':'Senha','<div class="password-field"><input id="auth-password" type="password" name="senha" autocomplete="'+(creating||recovering?'new-password':'current-password')+'" minlength="8" maxlength="128" required><button type="button" class="password-toggle" data-action="toggle-password" aria-label="Mostrar senha" title="Mostrar senha">'+icon('visibility')+'</button></div>','full')}
          ${creating?'<label class="check full"><input type="checkbox" name="acceptTerms" required> Li e aceito os <a href="./termos.html" target="_blank" rel="noopener">Termos de uso e a Política de Privacidade</a>.</label>':''}
        </div>
        <p class="error" role="alert">${escape(state.fault)}</p>
        <div class="form-actions"><button class="btn primary" type="submit">${creating ? 'Criar conta' : recovering ? 'Salvar nova senha' : 'Entrar'}</button></div>
      </form>
      <div class="controls auth-links">
        <button type="button" class="text-btn" data-action="auth-mode">${creating ? 'Já tenho conta' : recovering ? 'Voltar para entrar' : 'Criar uma conta'}</button>
        ${!creating&&!recovering?'<button type="button" class="text-btn" data-action="forgot-password">Esqueci minha senha</button>':''}
        <button type="button" class="text-btn" data-action="demo">Ver demonstração</button>
        <a class="text-btn terms-link" href="./termos.html" target="_blank" rel="noopener">Termos e Privacidade</a>
      </div>
      ${!creating&&!recovering?`<div class="auth-divider"><span>ou</span></div>
      <button type="button" class="btn secondary google-login" data-action="google-login" ${googleClientConfigured()?'':'disabled'}><span class="google-mark" aria-hidden="true">G</span>Continuar com Google</button>
      <label class="check google-terms"><input id="google-terms" type="checkbox"> Li e aceito os <a href="./termos.html" target="_blank" rel="noopener">Termos de uso e a Política de Privacidade</a> para criar uma conta neste navegador.</label>
      <p class="help google-login-note">O Google identifica seu e-mail. Seus dados financeiros continuam salvos somente neste navegador.</p>
      ${googleClientConfigured()?'':'<p class="help google-login-note" role="status">Esta opção será habilitada após configurar o Client ID OAuth do Google.</p>'}`:''}</section>`;
    return;
  }
  const views = {inicio:overview,movimentos:movements,calendario:calendarPage,salario:salaryPage,cartoes:creditCardsPage,investimentos:investmentPage,relatorios:reportPage};
  main.innerHTML = (state.demo ? `<div class="demo"><span><strong>Demonstração</strong> · Dados fictícios. As alterações duram até recarregar.</span><button type="button" class="text-btn" data-action="live">Sair do exemplo</button></div>` :
    state.page === 'inicio' && !state.records.length ? `<div class="demo"><span><strong>Seu painel está pronto.</strong> Adicione um lançamento ou explore com dados fictícios.</span><button type="button" class="text-btn" data-action="demo">Ver exemplo</button></div>` : '') +
    views[state.page]();
  if (state.page === 'inicio') overviewChart();
  if (state.page === 'movimentos') $('#filter-kind').value = state.filter;
  if (state.page === 'salario') salaryResult();
  if (state.page === 'investimentos') investmentResult();
}
function showDialog(markup) {
  dialog.innerHTML = markup;
  if (!dialog.open) dialog.showModal();
}
function transactionDialog(item = {}) {
  if (!localAccount && !state.demo) { toast('Crie uma conta local ou abra a demonstração.'); return; }
  const { id='', name='', amount, date=state.month===currentMonth?today:state.month+'-01', category='Alimentação', kind='expense', area:chosenArea='Conta principal', creditCard=false, installments=1 } = item;
  const selectedBenefit=benefitAreas().find((area)=>area.name===chosenArea);
  const benefits=benefitAreas().filter((area)=>balanceByArea(area.name)>0||area===selectedBenefit);
  const cards=all('cartao').filter((card)=>card.active!==false||card.id===item.cardId);
  const selectedCard=item.cardId||cards[0]?.id||'';
  const salaryConfig = all('salario')[0];
  const salaryResultSaved = salaryConfig ? salary(salaryConfig) : null;
  const extraCategories = [...new Set([...categories, ...all('movimento').map((entry) => entry.category), category])];
  showDialog(`<form id="tx-form" data-id="${id}">
    <div class="panel-head"><h2 id="dialog-title">${id ? 'Editar lançamento' : 'Novo lançamento'}</h2>${iconBtn('close','Fechar','close')}</div>
    <div class="grid-fields">
      ${field('Descrição',`<input name="name" maxlength="100" required autofocus value="${escape(name)}" placeholder="Ex. Supermercado">`,'full')}
      ${field('Tipo',`<select name="kind"><option value="expense" ${kind==='expense'?'selected':''}>Despesa</option><option value="income" ${kind==='income'?'selected':''}>Receita</option>${salaryConfig?'<option value="salary">Usar salário salvo</option>':''}</select>`)}
      ${field('Valor (R$)',moneyInput('amount',amount,.01))}
      ${field('Data',`<input type="date" name="date" min="1900-01-01" max="2199-12-31" value="${date}" required>`)}
      ${cards.length?`<label class="check full"><input type="checkbox" id="credit-card" name="creditCard" ${creditCard?'checked':''}> Despesa no cartão de crédito</label>`:''}
      ${!id?`<label class="check full" id="recurrence-option"><input type="checkbox" id="repeat-monthly" name="repeatMonthly"> Repetir esta despesa mensalmente</label><div id="recurrence-fields" class="full" hidden>${field('Repetir por quantos meses?','<input type="number" name="recurrenceCount" min="2" max="120" step="1" value="12" disabled>')}<p class="help">Os lançamentos serão criados nos meses seguintes com a mesma descrição e valor.</p></div>`:''}
      ${!cards.length?`<p class="help full">Para lançar uma compra no cartão, <a href="#cartoes">cadastre um cartão</a> primeiro.</p>`:''}
      <div id="installment-fields" class="full installment-fields" ${creditCard?'':'hidden'}>
        ${cards.length?field('Cartão',`<select name="cardId" ${creditCard?'required':''}>${cards.map((card)=>`<option value="${escape(card.id)}" ${card.id===selectedCard?'selected':''}>${escape(card.name)} · cobrança dia ${Number(card.billingDay)||'não definido'} · final ${escape(card.lastFour)}</option>`).join('')}</select>`):''}
        ${field('Dividir em quantas parcelas?',`<input type="number" name="installments" min="1" max="600" step="1" value="${installments}" required>`)}
        <p class="help" id="card-charge-hint">A primeira cobrança ocorre no próximo dia de cobrança igual ou posterior à compra. A última parcela ajusta eventuais centavos.</p>
      </div>
      <div class="full" id="category-field" ${creditCard?'hidden':''}>${field('Categoria',`<input name="category" list="category-list" maxlength="50" ${creditCard?'':'required'} value="${escape(category)}"><datalist id="category-list">${options(extraCategories,'')}</datalist>`)}</div>
      ${benefits.length?`<label class="check full" id="benefit-source-option"><input type="checkbox" id="use-benefit" name="useBenefit" ${selectedBenefit?'checked':''}> Retirar saldo de benefícios</label><div id="benefit-area-field" class="full" ${selectedBenefit?'':'hidden'}>${field('Benefício',`<select name="benefitArea">${benefits.map((entry)=>`<option value="${escape(entry.name)}" ${entry===selectedBenefit?'selected':''}>${escape(entry.name)} · saldo ${brl.format(balanceByArea(entry.name))}</option>`).join('')}</select>`)}</div>`:''}
      ${field('Conta / área',`<select name="area" ${selectedBenefit?'disabled':''}>${all('area').filter((entry)=>!entry.benefit).map((entry)=>`<option value="${escape(entry.name)}" ${entry.name===chosenArea||(!selectedBenefit&&entry.name==='Conta principal')?'selected':''}>${escape(entry.name)} · saldo ${brl.format(balanceByArea(entry.name))}</option>`).join('')}</select>`)}
    </div><div id="saved-salary-detail" class="help">${salaryConfig?'': ''}</div><p class="error" role="alert"></p>
    <div class="form-actions">${btn('Cancelar','close')}<button class="btn primary">${icon('save')} Salvar lançamento</button></div>
    </form>`);
  if(creditCard) updateCardChargeHint();
}
function deletionDialog(type, id) {
  const item = all(type).find((entry) => entry.id === id);
  if (!item) return;
  showDialog(`<form id="delete-form" data-id="${id}" data-type="${type}">
    <div class="panel-head"><h2 id="dialog-title">Excluir ${type==='movimento'?'lançamento':'cenário'}</h2>${iconBtn('close','Fechar','close')}</div>
    <p class="muted">Você quer excluir <strong>${escape(item.name)}</strong>?</p>
    ${item.recurringGroupId?'<label class="check"><input type="checkbox" name="futureSeries"> Excluir também este e os próximos lançamentos da recorrência</label>':''}
    <p class="error" role="alert"></p><div class="form-actions">${btn('Cancelar','close')}<button class="btn primary">Confirmar exclusão</button></div>
  </form>`);
}

function areasDialog() {
  showDialog(`<form id="areas-form"><div class="panel-head"><h2 id="dialog-title">Gerenciar áreas</h2>${iconBtn('close','Fechar','close')}</div>
    <p class="help">Defina o saldo inicial de cada conta ou envelope. Cada lançamento altera somente a área escolhida.</p>
    <div class="area-edit-list">${all('area').map((area,index)=>`<div class="area-edit-row">
      ${field('Nome',`<input name="name-${index}" maxlength="50" required value="${escape(area.name)}">`)}
      ${field('Saldo inicial (R$)',moneyInput('balance-'+index,area.balance,-100000000,100000000))}
      <label class="check"><input type="checkbox" name="hidden-${index}" ${area.hidden?'':'checked'}> Mostrar na visão geral</label>
      <input type="hidden" name="id-${index}" value="${escape(area.id)}">
    </div>`).join('')}</div>
    <h3 class="area-add-title">Adicionar área</h3><div class="grid-fields">
      ${field('Nome da área','<input name="newName" maxlength="50" placeholder="Ex. Carteira digital">')}
      ${field('Saldo inicial (R$)',moneyInput('newBalance',0,-100000000,100000000))}
    </div><p class="error" role="alert"></p><div class="form-actions">${btn('Cancelar','close')}<button class="btn primary">Salvar áreas</button></div></form>`);
}


function nav() {
  const requested = location.hash.slice(1);
  if (requested === 'content') return;
  state.page = Object.hasOwn(sections, requested) ? requested : 'inicio';
  if (state.page === 'inicio' && state.calMonth !== state.month) setMonth(state.calMonth);
  $('.sidebar').classList.remove('open');
  $('#menu').setAttribute('aria-expanded','false');
  $('#menu').setAttribute('aria-label','Abrir menu');
  render();
}
function calendarOffset(by) {
  const month = shiftMonth(state.calMonth, by);
  if (month < '1900-01' || month > '2199-12') return;
  if (state.page === 'inicio') setMonth(month);
  else {
    state.calMonth=month;
    state.day=month===currentMonth?today:month+'-01';
  }
  render();
  $(`[data-action="${by<0?'previous-month':'next-month'}"]`)?.focus();
}
const handlers = {
  theme: () => {
    const root = document.documentElement;
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    try { localStorage.setItem('bolso-theme',theme); } catch {}
    updateThemeButton();
  },
  'toggle-password': (node) => {
    const input = $('#auth-password');
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    node.innerHTML = icon(visible ? 'visibility_off' : 'visibility');
    node.setAttribute('aria-label',visible ? 'Ocultar senha' : 'Mostrar senha');
    node.title = visible ? 'Ocultar senha' : 'Mostrar senha';
  },
  'edit-profile': () => {
    if (!localAccount) return;
    showDialog(`<form id="profile-form"><div class="panel-head"><h2 id="dialog-title">Editar perfil</h2>${iconBtn('close','Fechar','close')}</div>
      <div class="grid-fields">${field('Nome','<input name="nome" maxlength="80" required value="'+escape(localAccount.name)+'">','full')}${field('E-mail','<input type="email" disabled value="'+escape(localAccount.email)+'">','full')}</div>
      <p class="help">Perfil e dados ficam salvos apenas neste navegador.</p>
      <section class="card panel"><h3>Sincronização entre dispositivos</h3><p class="help">Opcional: guarde um backup criptografado na pasta privada do app no seu Google Drive. Não usamos um banco de dados do Bolso. Use a mesma conta Google e frase secreta nos aparelhos.</p><div class="form-actions">${btn('Configurar Google Drive','drive-sync-settings','cloud_sync')}</div></section>
      <section class="card panel"><h3>Backup dos dados</h3><p class="help">Exporte seus registros para guardar. Para restaurar em outro navegador, entre ou crie uma conta local com o mesmo e-mail e importe o arquivo. O backup não inclui sua senha e substitui os dados desta conta.</p><div class="form-actions">${btn('Exportar backup','backup-export','download')}${btn('Importar backup','backup-import','upload')}</div><input id="backup-file" type="file" accept=".json,application/json" aria-label="Selecionar arquivo de backup" hidden><p class="help"><a href="./termos.html" target="_blank" rel="noopener">Leia os Termos e a Política de Privacidade</a></p></section>
      <p class="error" role="alert"></p><div class="form-actions">${btn('Cancelar','close')}<button class="btn primary">Salvar perfil</button></div></form>`);
  },
  'dashboard-customize': () => dashboardPreferencesDialog(),
  'backup-export': () => exportBackup(),
  'backup-import': () => $('#backup-file')?.click(),
  'drive-sync-settings': () => driveSyncDialog(),
  'drive-connect': async () => {
    setDriveStatus('Aguardando autorização do Google…');
    try { await connectGoogleDrive(); setDriveStatus('Conta Google conectada. Escolha enviar ou baixar o backup.'); updateDriveButtons(); }
    catch(error) { setDriveStatus(error.message||'Não foi possível conectar ao Google Drive.',true); }
  },
  'drive-upload': async () => {
    try { await driveUpload(); }
    catch(error) { setDriveStatus(error.message||'Falha ao enviar o backup.',true); }
  },
  'drive-download': async () => {
    try { await driveDownload(); }
    catch(error) { setDriveStatus(error.message||'Falha ao baixar o backup.',true); }
  },
  'drive-delete': async () => {
    if(!window.confirm('Apagar permanentemente o backup criptografado do Google Drive? Os dados locais deste aparelho não serão apagados.')) return;
    try { const deleted=await deleteDriveBackup(localAccount.email); setDriveStatus(deleted?'Backup apagado do Google Drive.':'Não havia backup para apagar.'); }
    catch(error) { setDriveStatus(error.message||'Não foi possível apagar o backup.',true); }
  },
  'drive-disconnect': () => { disconnectGoogleDrive(); updateDriveButtons(); setDriveStatus('Desconectado. A autorização era temporária e não ficou salva.'); },
  add: () => transactionDialog(),
  'add-card': () => cardDialog(),
  'pay-invoice': (node) => invoiceDialog(node.dataset.cardId||'',node.dataset.invoiceMonth||currentMonth),
  'edit-card': (node) => { const card=all('cartao').find((item)=>item.id===node.dataset.id); if(card) cardDialog(card); },
  'clear-statement': () => { state.statementPreview=null; state.statementError=''; persistCardStatement(); render(); },
  'add-day': () => transactionDialog({date:state.day}),
  'manage-areas': () => areasDialog(),
  'edit-tx': (node) => transactionDialog(all('movimento').find((item) => item.id===node.dataset.id)),
  'delete-tx': (node) => deletionDialog('movimento',node.dataset.id),
  'new-invest': () => { state.invest = null; render(); },
  'edit-invest': (node) => { state.invest = node.dataset.id; render(); $('#invest-form').elements.name.focus(); },
  'withdraw-invest': (node) => withdrawInvestmentDialog(node.dataset.id),
  'report-export-csv': () => exportReportCSV(),
  'report-export-pdf': () => window.print(),
  'delete-invest': (node) => deletionDialog('investimento',node.dataset.id),
  close: () => dialog.close(),
  'previous-month': () => calendarOffset(-1),
  'next-month': () => calendarOffset(1),
  today: () => { setMonth(currentMonth); render(); },
  'select-day': (node) => {
    state.day=node.dataset.date;
    state.calMonth=monthOf(state.day);
    if(state.page==='inicio') {
      document.querySelectorAll('.calendar-grid .day').forEach((day)=>{const selected=day.dataset.date===state.day;day.classList.toggle('sel',selected);day.setAttribute('aria-pressed',String(selected));});
      $('#overview-day-details').innerHTML=dayDetails(true);
    } else render();
    $('[data-date="'+state.day+'"]')?.focus();
  },
  demo: () => toggleDemo(true),
  live: () => toggleDemo(false),
  'auth-mode': () => {
    state.authMode = state.authMode === 'entrar' ? 'cadastro' : 'entrar';
    state.fault = '';
    render();
  },
  'forgot-password': () => { state.authMode='recuperar'; state.fault=''; render(); },
  'google-login': async () => {
    const button=$('[data-action="google-login"]');
    const error=$('.auth-card .error');
    if(!button||button.disabled) return;
    button.disabled=true;
    button.textContent='Conectando ao Google…';
    if(error) error.textContent='';
    try {
      const identity=await signInWithGoogle();
      const store=readLocal();
      store.accounts||={};
      let account=store.accounts[identity.email];
      if(!account) {
        if(!$('#google-terms')?.checked) throw new Error('Aceite os Termos de uso e a Política de Privacidade para criar sua conta.');
        account={email:identity.email,name:identity.name||identity.email.split('@')[0],records:[],termsAcceptedAt:new Date().toISOString(),termsVersion:'2026-12-13',authProvider:'google'};
        store.accounts[identity.email]=account;
        writeLocal(store);
      } else if(!account.termsAcceptedAt) {
        if(!$('#google-terms')?.checked) throw new Error('Aceite os Termos de uso e a Política de Privacidade para continuar.');
        account.termsAcceptedAt=new Date().toISOString();
        account.termsVersion='2026-12-13';
        store.accounts[identity.email]=account;
        writeLocal(store);
      }
      localAccount=account;
      sessionStorage.setItem('bolso-current-account',identity.email);
      state.statementPreview=account.cardStatement||null; state.statementError=''; state.statementCardId=state.statementPreview?.cardId||'';
      accountRecords=account.records||[];
      state.records=accountRecords;
      ensureAreas();
      ensureBenefitAreas(all('salario')[0]);
      await processDueInvestmentContributions();
      state.fault='';
      nav();
    } catch(fault) {
      if(error) error.textContent=fault.message||'Não foi possível entrar com Google.';
      button.disabled=!googleClientConfigured();
      button.innerHTML='<span class="google-mark" aria-hidden="true">G</span>Continuar com Google';
    }
  },
  signout: async () => {
    if (localAccount) {
      localAccount = null;
      sessionStorage.removeItem('bolso-current-account');
      accountRecords = state.records = [];
      state.authMode = 'entrar';
      toggleDemo(false);
      nav();
    }
  },
  'add-benefit': () => {
    const list = $('#benefits');
    if (list.childElementCount >= 30) { toast('Limite de 30 itens por cálculo.'); return; }
    list.insertAdjacentHTML('beforeend', benefitRow({name:'',amount:0,benefit:true},list.childElementCount+1,monthOf($('#salary-form').elements.date.value||today)));
    $('[data-benefit-name]',list.lastElementChild).focus();
  },
  'remove-benefit': (node) => { node.closest('.benefit').remove(); salaryResult(); },
  'record-salary': () => {
    const form = $('#salary-form');
    if (!form.reportValidity()) return;
    const data = readSalary();
    const result = salary(data);
    if (result.net <= 0) { toast('Preencha um salário líquido positivo antes de registrar.'); return; }
    void save('salario','config',data).then(() => {
      ensureBenefitAreas(data);
      if (data.autoSalary) return saveNextSalary(data,result.net);
      return saveSalaryPayment(data.date,data,result.net);
    }).then(() => { render(); toast('Salário, benefícios e recebimento salvos.'); })
      .catch((error) => toast(error.message));
  },
};
$('#theme-toggle').addEventListener('click',handlers.theme);
document.addEventListener('click',(event) => {
  const node = event.target.closest('[data-action]');
  if (node) handlers[node.dataset.action]?.(node);
});
document.addEventListener('dblclick',(event) => {
  const day=event.target.closest('.day[data-action="select-day"]');
  if(!day||state.page!=='inicio') return;
  state.day=day.dataset.date;
  state.calMonth=monthOf(state.day);
  location.hash='#calendario';
});
$('#menu').addEventListener('click',() => {
  const open = $('.sidebar').classList.toggle('open');
  $('#menu').setAttribute('aria-expanded',String(open));
  $('#menu').setAttribute('aria-label',open?'Fechar menu':'Abrir menu');
});
document.addEventListener('change',(event) => {
  const { id,value } = event.target;
  if(event.target.closest('#dashboard-form')&&event.target.name.startsWith('position-')) {
    const previous=event.target.dataset.previousPosition;
    const occupied=Array.from(document.querySelectorAll('#dashboard-form select[name^="position-"]')).find((select)=>select!==event.target&&select.value===value);
    if(occupied) occupied.value=previous;
    event.target.dataset.previousPosition=value;
    return;
  }
  if(id==='backup-file') { void importBackup(event.target.files?.[0]); event.target.value=''; return; }
  if(id==='statement-file') { void loadCardStatement(event.target.files?.[0]); return; }
  const reportFilterKeys={'report-from':'from','report-to':'to','report-category':'category','report-card':'card','report-area':'area','report-sort':'sort'};
  if(reportFilterKeys[id]) { state.reportFilters[reportFilterKeys[id]]=value; render(); $('#'+id)?.focus(); return; }
  if(id==='statement-card') {
    state.statementCardId=value;
    if(state.statementPreview) { state.statementPreview.cardId=value; persistCardStatement(); }
    render();
    return;
  }
  if(id==='statement-sort') { state.statementSort=value==='asc'?'asc':'desc'; render(); return; }
  if(event.target.closest('#invoice-form')&&(event.target.name==='cardId'||event.target.name==='invoiceMonth')) { updateInvoiceSuggestions(); return; }
  if(event.target.name==='liquidity'&&event.target.closest('#invest-form')) {
    const maturity=$('#invest-form').elements.maturityDate;
    maturity.required=value==='maturity';
    $('#maturity-help').textContent=value==='maturity'?'Informe a data em que este investimento vence.':'Use a data se o produto tiver vencimento definido.';
  }
  if(event.target.closest('#tx-form')&&(event.target.name==='date'||event.target.name==='cardId')) updateCardChargeHint();
  if(id==='repeat-monthly') {
    const input=$('#recurrence-fields input[name="recurrenceCount"]');
    $('#recurrence-fields').hidden=!event.target.checked;
    input.disabled=!event.target.checked; input.required=event.target.checked;
  }
  if(event.target.matches('[data-benefit-mode]')) {
    salaryResult();
  }
  if(event.target.name==='product'&&event.target.closest('#invest-form')) {
    const rate=$('#investment-rate');
    const label=rate?.closest('.field');
    if(label) label.childNodes[0].textContent=value==='CDI'?'Percentual do CDI (%)':'Rentabilidade anual (%)';
    if(rate) rate.value=value==='CDI'?'100':'8';
    $('#invest-help').innerHTML=value==='CDI'?`Ex.: 110% do CDI. Referência: ${CDI_ANNUAL_RATE.toLocaleString('pt-BR')}% a.a. em ${CDI_REFERENCE_DATE} (<a href="https://arquivos.b3.com.br/bdi/download/bdi/2026-11-27/BDI_02_20261127.pdf" target="_blank" rel="noopener">boletim B3</a>).`:'Use uma taxa anual efetiva. Projeções são estimativas; impostos, taxas e inflação podem alterar o resultado.';
    const lookup=$('#stock-lookup');
    if(value==='Ações'&&!lookup) $('#invest-help').insertAdjacentHTML('afterend',stockQuoteLookupPanel());
    else if(value!=='Ações') lookup?.remove();
  }
  if (event.target.closest('#invest-form')) investmentResult();
  if (event.target.hasAttribute('data-area-visible')) {
    const area=all('area').find((entry)=>entry.name===event.target.dataset.areaVisible);
    if (area) { area.hidden=!event.target.checked; persistRecords(); render(); }
    return;
  }
  if (event.target.hasAttribute('data-benefit-visible')) {
    const area=benefitAreas().find((entry)=>entry.benefitKey===event.target.dataset.benefitVisible);
    if (area) { area.hidden=!event.target.checked; persistRecords(); render(); }
    return;
  }
  if (event.target.name === 'kind' && value === 'salary') {
    const config=all('salario')[0];
    if (config) {
      const values=salary(config);
      const form=$('#tx-form');
      form.elements.name.value='Salário mensal';
      form.elements.amount.value=values.net.toFixed(2);
      form.elements.category.value='Salário';
      form.elements.kind.value='salary';
      form.elements.date.value=config.autoSalary?nextBusinessDay(today,5):config.date;
      $('#saved-salary-detail').textContent=config.benefits.map((item)=>item.name+' '+brl.format(item.amount)).join(' · ');
    }
  } else if (event.target.name === 'kind') {
    $('#saved-salary-detail').textContent='';
  }
  if (event.target.name==='kind' && value!=='expense') {
    if ($('#credit-card')) $('#credit-card').checked=false;
    if ($('#installment-fields')) $('#installment-fields').hidden=true;
    if ($('#category-field')) $('#category-field').hidden=false;
    if ($('#tx-form')?.elements.category) $('#tx-form').elements.category.required=true;
    if ($('#use-benefit')) $('#use-benefit').checked=false;
    if ($('#benefit-area-field')) $('#benefit-area-field').hidden=true;
    if ($('#tx-form')?.elements.area) $('#tx-form').elements.area.disabled=false;
    if($('#repeat-monthly')) { $('#repeat-monthly').checked=false; $('#repeat-monthly').disabled=true; $('#recurrence-option').hidden=true; $('#recurrence-fields').hidden=true; $('#recurrence-fields input').disabled=true; }
  }
  if(event.target.name==='kind'&&value==='expense'&&$('#repeat-monthly')) { $('#repeat-monthly').disabled=Boolean($('#use-benefit')?.checked); $('#recurrence-option').hidden=Boolean($('#use-benefit')?.checked); }
  if (id==='credit-card') {
    if(event.target.checked&&$('#use-benefit')) { $('#use-benefit').checked=false; $('#benefit-area-field').hidden=true; $('#tx-form').elements.area.disabled=false; }
    $('#installment-fields').hidden=!event.target.checked;
    $('#category-field').hidden=event.target.checked;
    $('#tx-form').elements.category.required=!event.target.checked;
    const selector=$('#tx-form').elements.cardId;
    if(selector) selector.required=event.target.checked;
    if(event.target.checked) updateCardChargeHint();
  }
  if (id==='use-benefit') {
    if(event.target.checked&&$('#credit-card')) { $('#credit-card').checked=false; $('#installment-fields').hidden=true; }
    $('#benefit-area-field').hidden=!event.target.checked;
    $('#tx-form').elements.area.disabled=event.target.checked;
    if($('#repeat-monthly')) { $('#repeat-monthly').checked=false; $('#repeat-monthly').disabled=event.target.checked; $('#recurrence-option').hidden=event.target.checked; $('#recurrence-fields').hidden=true; $('#recurrence-fields input').disabled=true; }
  }
  if (id === 'employment') {
    const payroll = $('[name="payroll"]');
    const isClt = value === 'clt';
    payroll.disabled = !isClt;
    payroll.checked = isClt;
    salaryResult();
    return;
  }
  if ((id==='month'||id==='compare') && !/^\d{4}-\d{2}$/.test(value)) return;
  if ((id==='month'||id==='compare') && (value<'1900-01'||value>'2199-12')) return;
  if (id === 'month') { setMonth(value); render(); $('#month')?.focus(); }
  if (id === 'compare') { state.compare=value; render(); $('#compare')?.focus(); }
  if (id === 'projection-months') {
    const months=Number(value);
    if (![3,6,12,24,60].includes(months)) return;
    state.projectionMonths=months; render(); $('#projection-months')?.focus();
  }
  if (id === 'filter-kind') { state.filter=value; render(); $('#filter-kind')?.focus(); }
});
document.addEventListener('input',(event) => {
  if (event.target.closest('#salary-form')) salaryResult();
  if (event.target.closest('#invest-form')) investmentResult();
  if (event.target.closest('#invoice-form')&&['amount','date'].includes(event.target.name)) event.target.dataset.edited='true';
  if (event.target.id==='stock-ticker') updateStockQuoteLink();
});
document.addEventListener('submit',async (event) => {
  const form=event.target;
  if (!['auth-form','profile-form','dashboard-form','tx-form','salary-form','invest-form','withdraw-invest-form','delete-form','areas-form','card-form','invoice-form'].includes(form.id)) return;
  event.preventDefault();
  const error = $('.error',form);
  error.textContent='';
  const submit = form.querySelector('button[type="submit"],button:not([type])');
  submit.disabled = true;
  try {
    if(form.id==='dashboard-form') {
      const values=new FormData(form);
      const visible=values.getAll('visible').map(String);
      if(!visible.length) throw new Error('Mantenha pelo menos um indicador visível.');
      const order=dashboardMetricCatalog.map((metric)=>metric.key).sort((a,b)=>Number(values.get(`position-${a}`))-Number(values.get(`position-${b}`)));
      const preferences={visible,order};
      if(state.demo) state.dashboardPreferences=preferences;
      else if(localAccount) {
        localAccount.dashboardPreferences=preferences;
        const store=readLocal();
        store.accounts||={};
        store.accounts[localAccount.email]=localAccount;
        writeLocal(store);
      }
      dialog.close();
      render();
      toast('Indicadores atualizados.');
      return;
    }
    if (form.id === 'auth-form') {
      const values = Object.fromEntries(new FormData(form));
      const email = values.email.trim().toLowerCase();
      const store = readLocal();
      store.accounts ||= {};
      const existing = store.accounts[email];
      if (state.authMode === 'recuperar') {
        if (values.senha.length < 8) throw new Error('A nova senha precisa ter pelo menos 8 caracteres.');
        if (!existing) throw new Error('Não encontrei uma conta com este e-mail neste navegador.');
        existing.password=values.senha;
        delete existing.recoveryHash;
        writeLocal(store);
        state.authMode='entrar'; state.fault=''; render();
        toast('Senha alterada neste navegador. Entre com a nova senha.');
        return;
      }
      if (state.authMode === 'cadastro') {
        if (!values.nome.trim() || values.senha.length < 8) throw new Error('Informe seu nome e uma senha com pelo menos 8 caracteres.');
        if(values.acceptTerms!=='on') throw new Error('Leia e aceite os Termos de uso e a Política de Privacidade para criar a conta.');
        if (existing) throw new Error('Este e-mail já tem uma conta neste navegador.');
        localAccount = {email,name:values.nome.trim(),password:values.senha,records:[],termsAcceptedAt:new Date().toISOString(),termsVersion:'2026-12-13'};
        store.accounts[email] = localAccount;
      } else {
        if (!existing || existing.password !== values.senha) throw new Error('E-mail ou senha inválidos neste navegador.');
        localAccount = existing;
      }
      writeLocal(store);
      sessionStorage.setItem('bolso-current-account',email);
      state.statementPreview=localAccount.cardStatement||null; state.statementError=''; state.statementCardId=state.statementPreview?.cardId||'';
      accountRecords = localAccount.records || [];
      state.records = accountRecords;
      ensureAreas();
      ensureBenefitAreas(all('salario')[0]);
      state.fault = '';
      nav();
      return;
    }
    if (form.id === 'profile-form') {
      localAccount.name = new FormData(form).get('nome').trim();
      const store = readLocal();
      store.accounts[localAccount.email] = localAccount;
      writeLocal(store);
      dialog.close();
      toast('Perfil salvo neste navegador.');
    }
    if (form.id === 'areas-form') {
      const values=new FormData(form);
      const existing=all('area');
      const updated=existing.map((area,index)=>({area,index,oldName:area.name,name:String(values.get('name-'+index)||'').trim()}));
      if (updated.some((row)=>!row.name)) throw new Error('Informe um nome para cada área.');
      if (updated.some((row,index)=>updated.some((other,otherIndex)=>index!==otherIndex&&other.name.toLowerCase()===row.name.toLowerCase()))) throw new Error('Já existe uma área com esse nome.');
      updated.forEach(({area,index,oldName,name})=>{
        area.name=name;
        if (oldName!==name) all('movimento').filter((entry)=>areaOf(entry)===oldName).forEach((entry)=>entry.area=name);
        area.balance=Number(values.get('balance-'+index));
        area.hidden=!form.elements['hidden-'+index].checked;
      });
      const newName=String(values.get('newName')||'').trim();
      if (newName) {
        if (all('area').some((area)=>area.name.toLowerCase()===newName.toLowerCase())) throw new Error('Já existe uma área com esse nome.');
        state.records.push({type:'area',id:uid(),name:newName,balance:Number(values.get('newBalance')||0),hidden:false});
      }
      persistRecords(); dialog.close(); toast('Áreas salvas.');
    }
    if (form.id === 'tx-form') {
      const values = new FormData(form);
      const transaction = Object.fromEntries(values.entries());
      const savedSalary=transaction.kind==='salary';
      transaction.amount = Number(transaction.amount);
      transaction.useBenefit=Boolean(form.elements.useBenefit?.checked)&&transaction.kind==='expense';
      transaction.creditCard=Boolean(form.elements.creditCard?.checked) && transaction.kind==='expense';
      transaction.installments=transaction.creditCard?Number(values.get('installments')):1;
      transaction.cardId=transaction.creditCard?String(values.get('cardId')||''):'';
      const previous=all('movimento').find((entry)=>entry.id===form.dataset.id);
      if(previous?.source==='card-invoice-payment') Object.assign(transaction,{source:previous.source,invoiceMonth:previous.invoiceMonth,cardId:previous.cardId,creditCard:false,installments:1});
      if(previous?.recurringGroupId) Object.assign(transaction,{recurringGroupId:previous.recurringGroupId,recurringIndex:previous.recurringIndex,recurringCount:previous.recurringCount});
      transaction.name = transaction.name.trim();
      transaction.category = transaction.creditCard?transaction.name:String(transaction.category||'').trim();
      transaction.area = transaction.useBenefit?String(values.get('benefitArea')||''):(values.get('area')||'Conta principal');
      if (transaction.kind === 'salary') transaction.kind = 'income';
      if (!transaction.name || (!transaction.creditCard&&!transaction.category)) throw new Error('Informe a descrição e a categoria.');
      const repeats=Boolean(form.elements.repeatMonthly?.checked)&&transaction.kind==='expense'&&!form.dataset.id;
      const repeatCount=repeats?Number(values.get('recurrenceCount')):1;
      if(repeats&&(!Number.isInteger(repeatCount)||repeatCount<2||repeatCount>120)) throw new Error('Escolha entre 2 e 120 meses para a despesa recorrente.');
      const recurringGroupId=repeats?uid():'';
      const firstId=savedSalary?'salario-'+monthOf(transaction.date):(form.dataset.id||uid());
      const transactions=Array.from({length:repeats?repeatCount:1},(_,index)=>({
        ...transaction,id:index===0?firstId:`despesa-recorrente-${recurringGroupId}-${index+1}`,
        date:installmentDate(transaction.date,index),
        ...(repeats?{recurringGroupId,recurringIndex:index+1,recurringCount:repeatCount}:{}),
      }));
      if (transaction.kind==='expense') {
        const selectedArea=transaction.useBenefit?benefitAreas().find((area)=>area.name===transaction.area):null;
        const previous=all('movimento').find((entry)=>entry.id===form.dataset.id);
        const previouslyCharged=previous&&previous.kind==='expense'&&areaOf(previous)===selectedArea?.name?sum(transactionsThrough(today).filter((entry)=>entry.id===previous.id)):0;
        const available=selectedArea?balanceByArea(selectedArea.name)+previouslyCharged:0;
        const firstCharge=transaction.creditCard?round(transaction.amount/transaction.installments):transaction.amount;
        if (selectedArea&&firstCharge>available) throw new Error(`Saldo insuficiente. Disponível neste benefício: ${brl.format(available)}.`);
        if (transaction.creditCard) {
          const previous=all('movimento').find((entry)=>entry.id===form.dataset.id);
          const card=all('cartao').find((entry)=>entry.id===transaction.cardId&&(entry.active!==false||previous?.cardId===entry.id));
          if(!card) throw new Error('Selecione um cartão ativo.');
          if(!Number.isInteger(Number(card.billingDay))||Number(card.billingDay)<1||Number(card.billingDay)>31) throw new Error('Edite o cartão e informe o dia de cobrança antes de lançar a compra.');
          const reserved=new Map();
          for(const candidate of transactions) for(const installment of cardInstallments(candidate)) {
            const month=monthOf(installment.date);
            const committed=cardMonthUsage(card.id,month,form.dataset.id)+ (reserved.get(month)||0);
            if(committed+installment.amount>card.limit) throw new Error(`A parcela de ${fmtMonth(month)} ultrapassa o limite mensal. Disponível nesse mês: ${brl.format(Math.max(0,card.limit-committed))}.`);
            reserved.set(month,(reserved.get(month)||0)+installment.amount);
          }
        }
      }
      for(const item of transactions) await save('movimento',item.id,item);
      if (savedSalary) await creditSalaryBenefits(transaction.date,all('salario')[0]);
      if (state.page === 'calendario') { state.calMonth=monthOf(transaction.date); state.day=transaction.date; }
      else if (state.page === 'inicio' || state.page === 'movimentos') setMonth(monthOf(transaction.date));
      dialog.close();
      toast(repeats?`Despesa recorrente criada para ${repeatCount} meses.`:'Lançamento salvo.');
    }
    if (form.id === 'salary-form') {
      const data = readSalary();
      if (data.benefits.some((item) => !item.name)) throw new Error('Informe o nome de cada item.');
      await save('salario','config',data);
      ensureBenefitAreas(data);
      toast('Cálculo de salário salvo.');
    }
    if (form.id === 'card-form') {
      const values=new FormData(form);
      const lastFour=String(values.get('lastFour')||'').trim();
      if(!/^\d{4}$/.test(lastFour)) throw new Error('Informe somente os quatro últimos dígitos do cartão.');
      const billingDay=Number(values.get('billingDay'));
      if(!Number.isInteger(billingDay)||billingDay<1||billingDay>31) throw new Error('Informe o dia de cobrança entre 1 e 31.');
      await save('cartao',form.dataset.id||uid(),{name:String(values.get('name')||'').trim(),lastFour,limit:Number(values.get('limit')),billingDay,active:values.has('active')});
      dialog.close(); toast('Cartão salvo.');
    }
    if(form.id==='invoice-form') {
      const values=new FormData(form);
      const cardId=String(values.get('cardId')||'');
      const card=all('cartao').find((item)=>item.id===cardId);
      const invoiceMonth=String(values.get('invoiceMonth')||'');
      const date=String(values.get('date')||'');
      const amount=Number(values.get('amount'));
      if(!card||!/^\d{4}-\d{2}$/.test(invoiceMonth)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(amount)||amount<=0) throw new Error('Confira cartão, mês da fatura, data e valor pago.');
      if(all('movimento').some((item)=>item.source==='card-invoice-payment'&&item.cardId===cardId&&item.invoiceMonth===invoiceMonth)) throw new Error('Já existe um pagamento registrado para esta fatura.');
      const expected=cardInvoiceExpected(cardId,invoiceMonth);
      if(expected>0&&amount+0.01<expected) throw new Error(`O valor informado é menor que as compras e créditos registrados para esta fatura (${brl.format(expected)}). Registre a quitação integral para evitar saldo incorreto.`);
      await save('movimento',`fatura-paga-${cardId}-${invoiceMonth}`,{name:`Pagamento da fatura · ${card.name}`,amount,date,category:'Fatura do cartão',kind:'expense',area:'Conta principal',source:'card-invoice-payment',cardId,invoiceMonth,creditCard:false,installments:1});
      dialog.close(); toast('Pagamento da fatura registrado nos relatórios.');
    }
    if (form.id === 'invest-form') {
      const id = state.invest || uid();
      const item=readInvestment();
      const previous=all('investimento').find((entry)=>entry.id===id);
      if(previous) Object.assign(item,{withdrawn:previous.withdrawn===true,withdrawnAt:previous.withdrawnAt||'',withdrawnAmount:Number(previous.withdrawnAmount)||0});
      await save('investimento',id,item);
      await syncInvestmentContributions(id,item);
      state.invest=id;
      toast(item.contributionMode==='monthly'?'Aporte mensal salvo e debitado do saldo.':'Aporte único debitado do saldo.');
    }
    if (form.id === 'withdraw-invest-form') {
      const id=form.dataset.id;
      const item=all('investimento').find((entry)=>entry.id===id);
      const amount=Number(new FormData(form).get('amount'));
      const available=item?investmentAvailableBalance(item):0;
      if(!item||item.withdrawn||!Number.isFinite(amount)||amount<=0||amount>available) throw new Error(`Informe um valor até ${brl.format(available)}.`);
      const fullRedemption=amount>=available;
      await save('movimento',uid(),{name:`Resgate do investimento · ${item.name}`,amount,date:today,category:'Investimentos',kind:'income',area:'Conta principal',source:'investment-redemption',investmentId:id});
      if(fullRedemption) {
        state.records=state.records.filter((entry)=>!(entry.type==='movimento'&&entry.investmentId===id&&entry.source==='investment-contribution'&&entry.date>today));
        persistRecords();
      }
      await save('investimento',id,{...item,withdrawn:fullRedemption,withdrawnAt:fullRedemption?today:'',withdrawnAmount:round((Number(item.withdrawnAmount)||0)+amount)});
      dialog.close(); toast(fullRedemption?'Resgate total creditado no saldo disponível.':'Resgate parcial creditado; investimento mantido.');
    }
  if (form.id === 'delete-form') {
      const { type, id } = form.dataset;
      const item=all(type).find((entry)=>entry.id===id);
      const removeSeries=type==='movimento'&&item?.recurringGroupId&&form.elements.futureSeries?.checked;
      if(removeSeries) {
        state.records=state.records.filter((entry)=>!(entry.type==='movimento'&&entry.recurringGroupId===item.recurringGroupId&&entry.date>=item.date));
        persistRecords();
      } else await remove(type,id);
      if (state.invest===id) state.invest=null;
      dialog.close();
      toast(removeSeries?'Esta e as próximas despesas recorrentes foram excluídas.':'Registro excluído.');
    }
    if (form.id !== 'tx-form' || state.page !== 'salario') render();
  } catch (fault) { error.textContent = fault.message; }
  finally { submit.disabled = false; }
});
async function saveNextSalary(config, amount) {
  const date=nextBusinessDay(today,5);
  const id='salario-'+monthOf(date);
  const existing=all('movimento').find((item)=>item.id===id);
  if (!existing) await saveSalaryPayment(date,config,amount);
  else await creditSalaryBenefits(date,config);
}
let resize;
window.addEventListener('resize',() => {
  clearTimeout(resize);
  resize = setTimeout(() => {
    if ($('#flow')) overviewChart();
    if ($('#invest-form')) investmentResult();
  },110);
});
window.addEventListener('hashchange',nav);
(async () => {
  const store = readLocal();
  const sessionEmail = sessionStorage.getItem('bolso-current-account');
  localAccount = sessionEmail ? store.accounts?.[sessionEmail] || null : null;
  if(localAccount&&!new URL(location.href).searchParams.has('demo')) {
    state.statementPreview=localAccount.cardStatement||null;
    state.statementCardId=state.statementPreview?.cardId||'';
  }
  if (localAccount) accountRecords = localAccount.records || [];
  state.demo = new URL(location.href).searchParams.get('demo') === '1';
  state.records = state.demo ? samples : localAccount ? accountRecords : [];
  if (localAccount || state.demo) ensureAreas();
  if (localAccount || state.demo) ensureBenefitAreas(all('salario')[0]);
  if (localAccount || state.demo) await processDueInvestmentContributions();
  nav();
})();
