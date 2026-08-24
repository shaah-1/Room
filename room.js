
(function(){
  const PEOPLE = ["Shahid","Adwaid","Sajil","Shahanan"];
  const MEAL_PRICE = 40;
  const RENT_PER_PERSON = 2200;
  const DUE_DAY = 10;
  const STORAGE_KEY = "dorm-ledger-data-v3";
 
  let data = { meals: {}, settlement: {} }; // meals[date][person]={m,a,n}; settlement[cycleKey][person]=bool paid
  let currentDate = new Date();
  let viewCycleStart = cycleStartForDate(new Date());
  let draft = null;
 
  function fmtDate(d){ return d.toISOString().slice(0,10); }
 
  // Billing cycle runs 10th of a month through 9th of the next month.
  function cycleStartForDate(d){
    let year = d.getFullYear(), month = d.getMonth(), day = d.getDate();
    if(day < DUE_DAY){
      month -= 1;
      if(month < 0){ month = 11; year -= 1; }
    }
    return new Date(year, month, DUE_DAY);
  }
  function cycleKeyFromStart(startDate){
    return startDate.getFullYear() + "-" + String(startDate.getMonth()+1).padStart(2,"0");
  }
  function cycleKeyForDateStr(dateStr){
    const d = new Date(dateStr + "T00:00:00");
    return cycleKeyFromStart(cycleStartForDate(d));
  }
  function cycleLabel(startDate){
    const end = new Date(startDate.getFullYear(), startDate.getMonth()+1, DUE_DAY-1);
    const optsStart = { month:'short', day:'numeric' };
    const optsEnd = { month:'short', day:'numeric', year:'numeric' };
    return startDate.toLocaleDateString('default', optsStart) + " – " + end.toLocaleDateString('default', optsEnd);
  }
 
  // Uses Claude's built-in storage when viewed inside claude.ai, and falls
  // back to the browser's own localStorage when opened as a plain downloaded
  // file (so it still remembers everything on this device/browser).
  const hasClaudeStorage = (typeof window.storage !== 'undefined' && window.storage && typeof window.storage.get === 'function');
 
  async function load(){
    try{
      if(hasClaudeStorage){
        const res = await window.storage.get(STORAGE_KEY, false);
        if(res && res.value){
          data = JSON.parse(res.value);
        }
      } else {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if(raw){ data = JSON.parse(raw); }
      }
      if(!data.meals) data.meals = {};
      if(!data.settlement) data.settlement = {};
    }catch(e){ /* nothing saved yet */ }
    render();
  }
 
  async function save(){
    try{
      if(hasClaudeStorage){
        await window.storage.set(STORAGE_KEY, JSON.stringify(data), false);
      } else {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      }
    }
    catch(e){ console.error("save failed", e); }
  }
 
  function blankDay(){
    const d = {};
    PEOPLE.forEach(p => d[p] = { m:false, a:false, n:false });
    return d;
  }
 
  function ensureCycleSettlement(cKey){
    if(!data.settlement[cKey]){
      data.settlement[cKey] = {};
      PEOPLE.forEach(p => data.settlement[cKey][p] = false);
    }
    return data.settlement[cKey];
  }
 
  function loadDraftForDate(dateStr){
    const saved = data.meals[dateStr];
    draft = saved ? JSON.parse(JSON.stringify(saved)) : blankDay();
  }
 
  function renderMealTable(){
    const dateStr = document.getElementById('dateInput').value;
    if(!draft) loadDraftForDate(dateStr);
    const tbody = document.getElementById('mealBody');
    tbody.innerHTML = "";
    let dayTotal = 0;
 
    PEOPLE.forEach(person => {
      const meals = draft[person];
      const rowTotal = (meals.m?1:0)+(meals.a?1:0)+(meals.n?1:0);
      dayTotal += rowTotal * MEAL_PRICE;
 
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="name-cell">${person}<span class="role">roommate</span></td>
        <td><input type="checkbox" data-person="${person}" data-slot="m" ${meals.m?'checked':''}/></td>
        <td><input type="checkbox" data-person="${person}" data-slot="a" ${meals.a?'checked':''}/></td>
        <td><input type="checkbox" data-person="${person}" data-slot="n" ${meals.n?'checked':''}/></td>
        <td class="row-total">₹${rowTotal*MEAL_PRICE}</td>
      `;
      tbody.appendChild(tr);
    });
 
    document.getElementById('dayTotal').textContent = "₹" + dayTotal;
 
    tbody.querySelectorAll('input[type=checkbox]').forEach(cb => {
      cb.addEventListener('change', (e) => {
        const person = e.target.dataset.person;
        const slot = e.target.dataset.slot;
        draft[person][slot] = e.target.checked;
        renderMealTable();
      });
    });
 
    document.getElementById('enterStatus').classList.remove('show');
  }
 
  function renderDaySummary(){
    const dateStr = document.getElementById('dateInput').value;
    const saved = data.meals[dateStr];
    const table = document.getElementById('daySummaryTable');
 
    if(!saved){
      table.innerHTML = `<tr><td colspan="2" style="font-family:'IBM Plex Mono',monospace;color:var(--ink-soft)">Nothing entered for this date yet — tick meals above and tap Enter.</td></tr>`;
      return;
    }
 
    let rows = "";
    let grand = 0;
    PEOPLE.forEach(person => {
      const meals = saved[person];
      const count = (meals.m?1:0)+(meals.a?1:0)+(meals.n?1:0);
      const cost = count*MEAL_PRICE;
      grand += cost;
      const slots = [meals.m?'morning':null, meals.a?'afternoon':null, meals.n?'night':null].filter(Boolean).join(", ") || "none";
      rows += `<tr><td>${person}</td><td>${slots} — ₹${cost}</td></tr>`;
    });
    rows += `<tr class="ds-grand"><td>Day total</td><td>₹${grand}</td></tr>`;
    table.innerHTML = rows;
  }
 
  function monthAggregates(cKey){
    const owed = {}; const eaten = {};
    PEOPLE.forEach(p => { owed[p]=0; eaten[p]=0; });
    Object.keys(data.meals).forEach(dateStr => {
      if(cycleKeyForDateStr(dateStr) !== cKey) return;
      const day = data.meals[dateStr];
      PEOPLE.forEach(p => {
        const meals = day[p];
        if(!meals) return;
        const count = (meals.m?1:0)+(meals.a?1:0)+(meals.n?1:0);
        eaten[p] += count;
        owed[p] += count * MEAL_PRICE;
      });
    });
    return { owed, eaten };
  }
 
  function renderRentGrid(){
    const cKey = cycleKeyFromStart(viewCycleStart);
    const monthSettle = ensureCycleSettlement(cKey);
    const { owed } = monthAggregates(cKey);
 
    document.getElementById('monthLabel').textContent = cycleLabel(viewCycleStart);
 
    const grid = document.getElementById('rentGrid');
    grid.innerHTML = "";
    PEOPLE.forEach(person => {
      const paid = monthSettle[person];
      const total = owed[person] + RENT_PER_PERSON;
      const card = document.createElement('div');
      card.className = 'rent-card';
      card.innerHTML = `
        <div>
          <span class="who">${person}</span>
          <span class="amt">₹${total} due (food ₹${owed[person]} + rent ₹${RENT_PER_PERSON})</span>
        </div>
        <button class="rent-toggle ${paid?'paid':''}" data-person="${person}">${paid?'Paid':'Due'}</button>
      `;
      grid.appendChild(card);
    });
    grid.querySelectorAll('.rent-toggle').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const person = e.target.dataset.person;
        monthSettle[person] = !monthSettle[person];
        save();
        renderRentGrid();
        renderSettlement();
      });
    });
  }
 
  function renderSettlement(){
    const cKey = cycleKeyFromStart(viewCycleStart);
    const monthSettle = ensureCycleSettlement(cKey);
    const { owed, eaten } = monthAggregates(cKey);
    const tbody = document.getElementById('settleBody');
    tbody.innerHTML = "";
 
    PEOPLE.forEach(person => {
      const total = owed[person] + RENT_PER_PERSON;
      const paid = monthSettle[person];
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${person}</td>
        <td style="text-align:right">${eaten[person]}</td>
        <td style="text-align:right">₹${owed[person]}</td>
        <td style="text-align:right">₹${RENT_PER_PERSON}</td>
        <td style="text-align:right;font-weight:700">₹${total}</td>
        <td style="text-align:center;color:${paid?'var(--paid)':'var(--due)'}">${paid?'Paid':'Due'}</td>
      `;
      tbody.appendChild(tr);
    });
  }
 
  function render(){
    renderMealTable();
    renderDaySummary();
    renderRentGrid();
    renderSettlement();
  }
 
  const dateInput = document.getElementById('dateInput');
  dateInput.value = fmtDate(currentDate);
  dateInput.addEventListener('change', () => {
    draft = null;
    renderMealTable();
    renderDaySummary();
  });
 
  document.getElementById('enterBtn').addEventListener('click', () => {
    const dateStr = dateInput.value;
    data.meals[dateStr] = JSON.parse(JSON.stringify(draft));
    save();
    renderDaySummary();
    renderRentGrid();
    renderSettlement();
    const status = document.getElementById('enterStatus');
    status.classList.add('show');
    setTimeout(() => status.classList.remove('show'), 1800);
  });
 
  document.getElementById('prevMonth').addEventListener('click', () => {
    viewCycleStart = new Date(viewCycleStart.getFullYear(), viewCycleStart.getMonth()-1, DUE_DAY);
    renderRentGrid();
    renderSettlement();
  });
  document.getElementById('nextMonth').addEventListener('click', () => {
    viewCycleStart = new Date(viewCycleStart.getFullYear(), viewCycleStart.getMonth()+1, DUE_DAY);
    renderRentGrid();
    renderSettlement();
  });
 
  load();
})();
