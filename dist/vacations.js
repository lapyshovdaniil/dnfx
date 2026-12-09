"use strict";

const vacationPlanner = (() => {
  const panel = $("vacations");
  const manager = 2;
  const directManager = who => who === manager ? null : manager;
  const approver = leave => leave.approver ?? directManager(leave.who);
  const labels = {
    calendar:"Календарь", list:"Список", control:"Контроль", data:"Основные данные",
    groups:"Рабочие группы", manage:"Управление рабочими группами", settings:"Настройки"
  };
  const sections = {work:["calendar","list","control"], profile:["data","groups","manage","settings"]};
  const titles = ["ОМС.APiGate","ОМС.TCPProxy","Владельцы продуктов","ОМС.ЕРЗЛ.Ведение застрахованных лиц",
    "ОМС.ЕРЗЛ.Информационные посылки","ОМС.ПУМП.Проверка МЭК","ОМС.ПУМП.УД.ТАП","ОМС.КМП.Экспертиза.LLM",
    "ОМС.КПИ.ЕРЗЛ.Регламентные отчеты","ОМС.КПИ.Портал документации","ОМС.ЕРЗЛ.мКПИ.Отчеты",
    "ОМС.мКПИ.ЕРЗЛ.Информационные посылки","ОМС.мКПИ.ЕРЗЛ.Проверка половой принадлежности"];
  const roles = ["Владелец продукта","Администратор продукта","Разработчик","Аналитик","Тестировщик","Бухгалтер"];
  const absenceTypes = {
    paid: ["Ежегодный отпуск", ""],
    unpaid: ["Отпуск без сохранения зарплаты", "БС"],
    sick: ["Больничный", "+"]
  };
  const absenceType = l => absenceTypes[l.type] || absenceTypes.paid;
  const patrons = ["Сергеевич","Андреевна","Олегович","Игоревич","Алексеевич"];
  const fullName = id => {
    const [first, last] = people[id][0].split(" ");
    return last+" "+first+" "+patrons[id];
  };
  const fullDate = date => format(date,{day:"2-digit",month:"2-digit",year:"numeric"});
  const days = (a,b) => Math.round((Date.parse(b)-Date.parse(a))/86400000)+1;
  const dayLabel = n => n+" "+plural(Math.abs(n),["день","дня","дней"]);
  const period = l => fullDate(l.start)+" – "+fullDate(l.end);
  const approved = l => l.status === "approved";
  const status = l => l.deletedAt ? "Удалён" : approved(l) ? "Согласован" : l.status==="withdrawn" ? "Отозван · Черновик" : "На согласовании";
  const setOptions = (items,selected) => items.map(([value,label]) =>
    '<option value="'+esc(value)+'" '+(String(value)===String(selected)?"selected":"")+'>'+esc(label)+'</option>').join("");
  const button = (action,text,id="",style="v-button") => '<button type="button" class="'+style+'" data-v="'+action+'" data-id="'+esc(id)+'">'+text+'</button>';
  const peopleOptions = () => people.map(([name],i)=>[i,name]);
  const category = group => group===2 ? "Прочие" : "АИС ОМС";
  const owner = group => group===2 ? manager : 0;
  let section, view, year, month, group, employee, report, roleFilter, nameFilter, activeOnly;

  function prepare() {
    if (!state.vacationSettings) state.vacationSettings = {};
    if (!state.groupMembers) {
      state.groupMembers = titles.map((_,g) => ({id:uid(),g,who:0,role:g===2?roles[1]:roles[0],share:g===2?100:5,start:"2026-03-24",end:""}));
      for (const [g,who,role,share] of [[2,manager,roles[0],40],[0,4,"Аналитик",30],[1,3,"Тестировщик",50],[2,1,"Бухгалтер",20]]) {
        state.groupMembers.push({id:uid(),g,who,role,share,start:"2026-03-24",end:""});
      }
    }
    if (!state.vacationHistorySeeded) {
      for (const [who,start,end] of [[0,"2026-07-16","2026-07-17"],[0,"2026-09-01","2026-09-14"],[0,"2026-09-15","2026-09-18"],[4,"2026-10-12","2026-10-16"]]) {
        if (!state.leaves.some(l=>l.who===who && l.start<=end && l.end>=start)) state.leaves.push({who,start,end,status:"approved"});
      }
      state.vacationHistorySeeded = true;
    }
    for (const l of state.leaves) {
      l.id ??= uid();
      l.status ??= ([1,3].includes(l.who) && ["2026-11-16","2026-11-23"].includes(l.start)) ? "approved" : "pending";
      l.history ??= [{date:l.start,text:"Период добавлен в исходный график"}];
    }
    save();
  }
  const prefs = () => state.vacationSettings[state.active] || {weekends:true,first:"calendar"};
  const manageable = g => owner(g)===state.active || state.groupMembers.some(m=>
    m.g===g && m.who===state.active && m.role===roles[1] && current(m));
  function open() {
    prepare();
    const today=new Date();
    section="work"; view=prefs().first; year=today.getFullYear(); month=today.getMonth();
    group=titles.findIndex((_,g)=>manageable(g)); employee="all"; report=""; roleFilter=""; nameFilter=""; activeOnly=true;
    $("vacMessage").textContent="";
    paint();
    panel.showModal();
  }
  function annual(who=employee) {
    return state.leaves.filter(l=>!l.deletedAt && (who==="all" || l.who===Number(who)) &&
      l.start <= year+"-12-31" && l.end >= year+"-01-01").sort((a,b)=>a.start.localeCompare(b.start));
  }
  function counts(who) {
    let used=0, planned=0;
    for (const l of annual(who)) {
      const start=l.start<year+"-01-01"?year+"-01-01":l.start;
      const end=l.end>year+"-12-31"?year+"-12-31":l.end;
      if ((l.type || "paid") !== "paid") continue;
      planned+=days(start,end);
      if (approved(l) && start<=demoDay) used+=days(start,end<demoDay?end:demoDay);
    }
    return {used,planned,fact:28-used,plan:28-planned};
  }
  function paint() {
    clearRange();
    $("vacUser").textContent=people[state.active][0]+" · "+people[state.active][1];
    panel.querySelectorAll('[data-v="section"]').forEach(b=>b.setAttribute("aria-pressed",b.dataset.id===section));
    $("vacTabs").innerHTML=sections[section].map(k=>'<button data-v="view" data-id="'+k+'" aria-current="'+(view===k?"page":"false")+'">'+labels[k]+'</button>').join("");
    const views={calendar, list, control, data:()=>profile(state.active), groups:myGroups, manage, settings};
    $("vacBody").innerHTML=(section==="work"?filters():"")+views[view]();
    if(view==="calendar") {
      panel.querySelector(".v-prev").setAttribute("aria-label","Предыдущий месяц графика");
      panel.querySelector(".v-next").setAttribute("aria-label","Следующий месяц графика");
    }
    if(view==="manage" && group>=0) paintMembers();
  }
  function filters() {
    const years=new Set([year-1,year,year+1,2026,...state.leaves.flatMap(l=>[Number(l.start.slice(0,4)),Number(l.end.slice(0,4))])]);
    return '<div class="v-toolbar"><label>Год<select id="vacYear">'+setOptions([...years].sort().map(y=>[y,y]),year)+'</select></label>'+
      '<label>Сотрудник<select id="vacEmployee">'+setOptions([["all","Вся команда"],...peopleOptions()],employee)+'</select></label>'+
      button("new","Запланировать отпуск","","primary")+'</div>';
  }
  function calendar() {
    const today=iso(new Date());
    const first=new Date(year,month,1), dates=[];
    for (let d=1;d<=new Date(year,month+1,0).getDate();d++) {
      const date=new Date(year,month,d);
      const weekend=[0,6].includes(date.getDay());
      if (!weekend || prefs().weekends) dates.push({day:d,iso:iso(date),wd:date.toLocaleDateString("ru-RU",{weekday:"short"}),weekend});
    }
    const names=peopleOptions().filter(([i])=>employee==="all"||i===Number(employee));
    const records=annual();
    const monthName=first.toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
    const legend='<div class="v-legend"><span class="v-key v-today-key"></span>Сегодня<span class="v-key approved"></span>Согласован<span class="v-key pending"></span>На согласовании<span class="v-key withdrawn"></span>Отозван · Черновик</div>';
    return '<div class="v-calendar-head"><div class="nav">'+button("prev","‹","","v-prev")+'<h3>'+monthName+'</h3>'+button("next","›","","v-next")+'</div>'+legend+'</div>'+
      '<div class="v-scroll"><table class="v-grid"><caption class="sr-v">График отпусков за '+monthName+'</caption><thead><tr><th>Сотрудник</th>'+
      dates.map(d=>'<th scope="col" '+(d.iso===today?'aria-current="date" title="Сегодня" ':'')+'class="'+(d.weekend?"weekend ":"")+(d.iso===today?"v-today":"")+'">'+d.day+'<small>'+d.wd+'</small></th>').join("")+'</tr></thead><tbody>'+
      names.map(([i,name])=>'<tr'+(i===state.active?' class="v-my-row"':'')+'><th scope="row"><button type="button" class="employee-text-link" data-person-open="'+i+'">'+esc(name)+'</button>'+
        (i===state.active?' <span class="v-me">Вы</span>':'')+'</th>'+dates.map(d=>{
        const l=records.find(r=>r.who===i&&r.start<=d.iso&&r.end>=d.iso);
        const title=name+' · '+fullDate(d.iso)+(l?' · '+absenceType(l)[0]+' · '+status(l):'');
        let cell="";
        if(l || (i===state.active && d.iso>=demoDay)) cell='<button data-v="'+(l?"detail":"range")+'" data-id="'+(l?l.id:d.iso)+'" aria-label="'+title+'" title="'+title+'">'+(l?(absenceType(l)[1] || (approved(l)?"✓":"·")):"")+'</button>';
        const selectable=i===state.active && d.iso>=demoDay && (!l || (!approved(l) && l.start>=demoDay));
        return '<td data-day="'+d.iso+'" '+(selectable?'data-range-cell':'')+' class="'+(l?l.status+" ":"")+(d.weekend?"weekend ":"")+(d.iso===today?"v-today":"")+'">'+cell+'</td>';
      }).join("")+'</tr>').join("")+'</tbody></table></div>'+
      '<details class="v-help"><summary>Обозначения графика</summary><p>✓ — согласованный отпуск, точка — заявка на согласовании. БС — отпуск без сохранения зарплаты, + — больничный. Зажмите свободный день в своей строке и потяните до последнего дня отпуска. Чтобы изменить период на согласовании, потяните за его край.</p></details>';
  }
  function list() {
    const records=annual();
    return button("deleted","Удалённые отпуска", "", "link v-deleted-link")+peopleOptions().filter(([id])=>employee==="all"||id===Number(employee)).map(([id,name])=>{
      const rows=records.filter(l=>l.who===id);
      return '<section class="v-card"><div class="v-cardhead"><h3>'+name+'</h3>'+button("person","Карточка сотрудника",id,"link")+'</div>'+
        (rows.map(l=>'<div class="v-record"><div><b>'+period(l)+'</b><small>'+absenceType(l)[0]+' · '+dayLabel(days(l.start,l.end))+' · '+status(l)+'</small></div><div class="v-actions">'+
        button("detail","Подробнее",l.id)+button("locate","В календарь",l.id)+
        (id===state.active?button("history","История",l.id)+button("print","Печать",l.id):"")+'</div></div>').join("")||empty("Отпусков за выбранный год нет."))+'</section>';
    }).join("");
  }
  function reportRows(kind) {
    const rows=[kind==="count"?["Сотрудник","Использовано, дней","Запланировано за год, дней"]:["Сотрудник","Остаток на сегодня, дней","Остаток на конец года, дней"]];
    peopleOptions().filter(([id])=>employee==="all"||id===Number(employee)).forEach(([id,name])=>{
      const n=counts(id);rows.push(kind==="count"?[name,n.used,n.planned]:[name,n.fact,n.plan]);
    });
    return rows;
  }
  const table = (heads, rows) => '<div class="v-scroll"><table class="v-table"><thead><tr>'+heads.map(h=>'<th>'+esc(h)+'</th>').join("")+
      '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+esc(value)+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
  function control() {
    const pending=annual().filter(l=>l.status==="pending");
    const block=(title,rows)=>'<section class="v-card"><h3>'+title+'</h3>'+(rows.map(l=>'<div class="v-record"><span>'+people[l.who][0]+' · '+period(l)+'</span>'+button("detail","Открыть",l.id)+'</div>').join("")||empty("Несогласованных отпусков нет."))+'</section>';
    const [heads,...rows]=reportRows(report);
    return '<div class="v-actions">'+button("report","Контроль количества дней отпуска","count")+button("report","Контроль неиспользованных дней","balance")+'</div>'+
      (report?'<section class="v-card"><div class="v-cardhead"><h3>'+ (report==="count"?"Дни отпуска":"Неиспользованные дни") +' · '+year+'</h3>'+button("download","Скачать CSV")+'</div>'+table(heads,rows)+'</section>':"")+
      block("Предстоящие и текущие отпуска",pending.filter(l=>l.end>=demoDay))+block("Прошедшие отпуска",pending.filter(l=>l.end<demoDay));
  }
  function profile(id) {
    const [first,last]=people[id][0].split(" ");
    const n=counts(id);
    const fields=[["Фамилия",last],["Имя",first],["Отчество",patrons[id]],["Категория",id===manager?"Руководители":"Специалисты"],
      ["Руководитель",directManager(id)===null?"—":people[directManager(id)][0]],["Локация","Москва"],["Организация","АО «Диджитал Феникс»"],["Должность",people[id][1]]];
    return '<div class="v-profile"><section class="v-card"><h3>'+fullName(id)+'</h3><dl>'+fields.map(([k,v])=>'<dt>'+k+'</dt><dd>'+v+'</dd>').join("")+'</dl></section>'+
      '<section class="v-card"><h3>Неиспользованные дни · '+year+'</h3><div class="v-balances"><div><small>На сегодня, факт</small><strong>'+dayLabel(n.fact)+'</strong></div><div><small>На конец года, план</small><strong>'+dayLabel(n.plan)+'</strong></div></div>'+
      '<p class="detail">Деморасчёт ведётся от 28 дней ежегодного отпуска на год. Факт учитывает прошедшие согласованные дни, план — все внесённые периоды ежегодного отпуска за выбранный год.</p></section></div>';
  }
  const current=m=>m.start<=demoDay && (!m.end || m.end>=demoDay);
  const memberPeriod=m=>fullDate(m.start)+" – "+(m.end?fullDate(m.end):"по настоящее время");
  function myGroups() {
    const mine=state.groupMembers.filter(m=>m.who===state.active);
    const rows=mine.map(m=>[category(m.g),titles[m.g],people[owner(m.g)][0],m.role,m.share+"%",memberPeriod(m)]);
    return '<div class="v-cardhead"><h3>Участие в рабочих группах</h3><b>Текущая загрузка · '+mine.filter(current).reduce((s,m)=>s+m.share,0)+'%</b></div>'+
      table(["Направление","Рабочая группа","Руководитель","Роль","Доля","Период"],rows);
  }
  function manage() {
    if(group<0) return empty("У вас нет групп в управлении.");
    return '<div class="v-manage"><div class="v-groups">'+titles.map((t,i)=>!manageable(i)?"":'<button data-v="group" data-id="'+i+'" aria-pressed="'+(i===group)+'"><small>'+category(i)+'</small><b>'+t+'</b><small>'+people[owner(i)][0]+'</small></button>').join("")+'</div><div><h3>'+titles[group]+'</h3>'+
      '<div class="v-toolbar"><label>Роль<select id="vacRole">'+setOptions([["","Все роли"],...roles.map(r=>[r,r])],roleFilter)+'</select></label><label>ФИО<input id="vacName" type="search" value="'+esc(nameFilter)+'"></label></div>'+
      '<div class="v-cardhead"><label><input id="vacActive" type="checkbox" '+(activeOnly?"checked":"")+'> Только актуальные участники</label>'+button("member","Добавить участника")+'</div><div id="vacMembers"></div></div></div>';
  }
  function paintMembers() {
    const members=state.groupMembers.filter(m=>m.g===group && (!roleFilter||roleFilter===m.role) && fullName(m.who).toLowerCase().includes(nameFilter.trim().toLowerCase()) && (!activeOnly||current(m)));
    $("vacMembers").innerHTML=members.map(m=>'<div class="v-record"><div><b>'+fullName(m.who)+'</b><small>'+m.role+' · '+m.share+'%</small><small>'+memberPeriod(m)+'</small></div>'+button("member","Изменить",m.id)+'</div>').join("")||empty("Участники не найдены.");
  }
  function settings() {
    return '<form id="vacPrefs" class="v-card"><h3>Настройки рабочего календаря</h3><label>Открывать при входе<select name="first">'+setOptions(sections.work.map(k=>[k,labels[k]]),prefs().first)+'</select></label>'+
      '<label class="v-check"><input name="weekends" type="checkbox" '+(prefs().weekends?"checked":"")+'> Показывать выходные в графике команды</label><button class="primary">Сохранить настройки</button></form>';
  }
  function editor(kind,title,fields,submit) {
    show(title,'<form id="vacEditor" data-kind="'+kind+'">'+fields+'<div role="alert" class="checkmsg"></div><button class="primary">'+submit+'</button></form>');
  }
  function leaveEditor(date,l) {
    const start=l?.start||date||demoDay;
    editor("leave",l?"Изменить отпуск":"Запланировать отпуск",'<input type="hidden" name="recordId" value="'+(l?.id||"")+'">'+
      '<label>Вид отсутствия<select name="absence">'+setOptions(Object.entries(absenceTypes).map(([k,v])=>[k,v[0]]),l?.type||"paid")+'</select></label>'+
      input("Первый день","start","date",'min="'+demoDay+'" value="'+start+'"')+
      input("Последний день","end","date",'min="'+start+'" value="'+(l?.end||start)+'"')+
      '<output id="vacDuration" class="detail">'+dayLabel(days(start,l?.end||start))+'</output>',"Отправить на согласование");
  }
  function memberEditor(id) {
    const m=state.groupMembers.find(x=>x.id===id);
    editor("member",m?"Изменить участие":"Добавить участника",'<input type="hidden" name="recordId" value="'+(m?.id||"")+'"><label>Сотрудник<select name="who">'+setOptions(peopleOptions(),m?.who??state.active)+'</select></label>'+
      '<label>Роль<select name="role">'+setOptions(roles.map(r=>[r,r]),m?.role||roles[2])+'</select></label>'+
      input("Загрузка, %","share","number",'min="1" max="100" value="'+(m?.share||5)+'"')+
      input("Дата начала","start","date",'value="'+(m?.start||demoDay)+'"')+'<label>Дата окончания<input type="date" name="end" value="'+(m?.end||"")+'"></label>',"Сохранить участие");
  }
  function lifecycleConfirm(l,action) {
    if(l.who!==state.active)return;
    show(action==="withdraw"?"Отозвать заявку?":"Удалить отпуск?",'<p>'+period(l)+'</p><p class="detail">'+(action==="withdraw"?"Согласование будет остановлено. Даты останутся в графике как черновик — заявку можно отправить повторно.":"Период исчезнет из графика, а согласование будет остановлено. Заявку можно восстановить из списка удалённых.")+'</p><div class="v-actions">'+button(action+"-confirm",action==="withdraw"?"Отозвать заявку":"Удалить отпуск",l.id,"v-button v-danger")+button("detail","Отмена",l.id)+'</div>');
  }
  function applyLifecycle(id,action) {
    try {
      const latest=load();
      if(latest.active!==state.active)throw Error("Профиль изменился. Откройте заявку заново.");
      const leave=vacationLifecycle.transition(latest,id,state.active,action,new Date().toISOString());
      localStorage.setItem(key,JSON.stringify(latest));state=latest;
      save();paint();detail(leave);
      $("vacMessage").textContent={withdraw:"Заявка отозвана. Период сохранён как черновик.",delete:"Отпуск удалён из графика.",restore:"Период восстановлен как черновик."}[action];
    }catch(error){show("Не удалось изменить заявку",'<p>'+esc(error.message)+'</p>'+button("detail","Вернуться к заявке",id));}
  }
  function detail(l) {
    show("Карточка отпуска",'<div class="v-print"><h3><button type="button" class="employee-text-link" data-person-open="'+l.who+'">'+fullName(l.who)+'</button></h3><dl class="card-facts"><div class="card-fact-wide"><dt>Даты отпуска</dt><dd>'+period(l)+'</dd></div><div><dt>Вид отсутствия</dt><dd>'+absenceType(l)[0]+'</dd></div><div><dt>Продолжительность</dt><dd>'+dayLabel(days(l.start,l.end))+'</dd></div><div class="card-fact-wide"><dt>Статус заявки</dt><dd class="card-fact-status">'+status(l)+'</dd></div>'+(Number.isInteger(l.approver)?'<div class="card-fact-wide"><dt>Согласующий</dt><dd><button type="button" class="employee-text-link" data-person-open="'+l.approver+'">'+esc(people[l.approver][0])+'</button></dd></div>':'')+'</dl></div><div class="v-actions">'+
      (l.who===state.active && !l.deletedAt && !approved(l) && l.start>=demoDay?button("edit","Изменить даты",l.id):"")+
      (vacationLifecycle.canApprove(l,state.active,approver(l))?button("approve","Согласовать",l.id,"primary"):"")+
      (l.who===state.active && !l.deletedAt && l.status==="pending"?button("withdraw","Отозвать согласование",l.id):"")+
      (l.who===state.active && !l.deletedAt && l.status==="withdrawn" && l.start>=demoDay?button("resubmit","Отправить на согласование",l.id,"primary"):"")+
      (l.who===state.active && !l.deletedAt && !approved(l)?button("delete","Удалить отпуск",l.id,"v-button v-danger"):"")+
      (l.who===state.active && l.deletedAt?button("restore","Восстановить черновик",l.id):"")+
      button("history","История",l.id)+(l.deletedAt?"":button("locate","В календарь",l.id))+'</div>');
  }
  // Calendar drafts stay transient until the employee confirms the interval.
  const draft = $("vacDraft");
  let selection = null;
  let gesture = null;
  let scrollFrame = 0;
  let skipClick = null;

  function forgetRange() {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    if (selection) {
      for (const cell of selection.cells) cell.classList.remove("v-selected","v-start","v-end","v-conflict");
    }
    selection = null;
    gesture = null;
  }
  function clearRange() {
    if (draft.matches(":popover-open")) draft.hidePopover();
    forgetRange();
  }
  function startRange(cell) {
    clearRange();
    const record = state.leaves.find(l => !l.deletedAt && l.who === state.active && l.start <= cell.dataset.day && l.end >= cell.dataset.day);
    const fixed = record ? (cell.dataset.day === record.start && record.start !== record.end ? record.end : record.start) : cell.dataset.day;
    selection = {cells:[...cell.parentElement.querySelectorAll("td")], anchor:cell, fixed, record,
      start:record?.start || fixed, end:record?.end || fixed};
    highlightRange();
  }
  function conflict() {
    return own(state.leaves).some(l => !l.deletedAt && l.id !== selection.record?.id && l.start <= selection.end && l.end >= selection.start);
  }
  function highlightRange() {
    const {cells,start,end} = selection;
    const visible = cells.filter(c => c.dataset.day >= start && c.dataset.day <= end);
    const blocked = conflict();
    for (const c of cells) {
      const included = c.dataset.day >= start && c.dataset.day <= end;
      c.classList.toggle("v-selected", included);
      c.classList.toggle("v-conflict", included && blocked);
      c.classList.toggle("v-start", c === visible[0]);
      c.classList.toggle("v-end", c === visible[visible.length-1]);
    }
  }
  function extendRange() {
    const {cells,fixed} = selection;
    const {x,scroller} = gesture;
    const bounds = scroller.getBoundingClientRect();
    const nameEdge = cells[0].parentElement.firstElementChild.getBoundingClientRect().right;
    const targetX = Math.max(nameEdge+1,Math.min(x,bounds.right-2));
    const cell = cells.find(c => {
      const r=c.getBoundingClientRect();
      return r.right > targetX && r.left <= targetX;
    });
    if (!cell || !cell.dataset.day || cell.dataset.day < demoDay || cell === selection.anchor) return;
    selection.anchor = cell;
    selection.start = cell.dataset.day < fixed ? cell.dataset.day : fixed;
    selection.end = cell.dataset.day > fixed ? cell.dataset.day : fixed;
    highlightRange();
  }
  function scrollAtEdge() {
    scrollFrame=0;
    if (!gesture?.moved) return;
    const {x,scroller}=gesture;
    const right=scroller.getBoundingClientRect().right;
    const left=selection.cells[0].parentElement.firstElementChild.getBoundingClientRect().right;
    const delta=x>right-18 ? 8 : x<left+18 ? -8 : 0;
    const old=scroller.scrollLeft;
    scroller.scrollLeft+=delta;
    if (scroller.scrollLeft!==old) {
      extendRange();
      scrollFrame=requestAnimationFrame(scrollAtEdge);
    }
  }
  function placeDraft() {
    if (!selection || !draft.matches(":popover-open")) return;
    const r=selection.anchor.getBoundingClientRect();
    const grid=selection.anchor.closest(".v-scroll").getBoundingClientRect();
    const body=$("vacBody").getBoundingClientRect();
    if (r.bottom<body.top || r.top>body.bottom || r.left>=grid.right || r.right<=grid.left) {
      clearRange();
      return;
    }
    const gap=8, width=document.documentElement.clientWidth, height=document.documentElement.clientHeight;
    const top=r.bottom+gap+draft.offsetHeight<=height ? r.bottom+gap : r.top-gap-draft.offsetHeight;
    draft.style.left=Math.max(gap,Math.min(r.left,width-gap-draft.offsetWidth))+"px";
    draft.style.top=Math.max(gap,Math.min(top,height-gap-draft.offsetHeight))+"px";
  }
  function confirmRange() {
    const {start,end,record}=selection;
    $("vacDraftTitle").textContent=record ? "Изменить период" : "Ежегодный отпуск";
    $("vacDraftRange").textContent="С "+fullDate(start)+" по "+fullDate(end);
    $("vacDraftDays").textContent=dayLabel(days(start,end));
    $("vacDraftError").textContent=conflict() ? "На эти даты уже запланировано отсутствие." : "";
    $("vacDraftSend").disabled=conflict();
    draft.showPopover();
    placeDraft();
    if(draft.matches(":popover-open")) draft.querySelector("button:not(:disabled)").focus({preventScroll:true});
  }
  $("vacBody").addEventListener("pointerdown",e=>{
    if (e.button!==0 || !e.isPrimary) return;
    const cell=e.target.closest("td[data-range-cell]");
    if (!cell) return;
    startRange(cell);
    skipClick=null;
    const button=cell.querySelector("button");
    button.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,button,x:e.clientX,origin:e.clientX,moved:false,scroller:cell.closest(".v-scroll")};
  });
  panel.addEventListener("pointermove",e=>{
    if(!gesture || gesture.id!==e.pointerId) return;
    gesture.x=e.clientX;
    if(Math.abs(e.clientX-gesture.origin)>3) gesture.moved=true;
    if(gesture.moved) {
      extendRange();
      if(!scrollFrame) scrollAtEdge();
    }
  });
  panel.addEventListener("pointerup",e=>{
    if(!gesture || gesture.id!==e.pointerId) return;
    const {button,moved}=gesture;
    gesture.x=e.clientX;
    if(moved) extendRange();
    gesture=null;
    cancelAnimationFrame(scrollFrame);
    scrollFrame=0;
    // Keep an ordinary click on an existing leave opening its detail view.
    if(selection.record && !moved) {clearRange();return;}
    skipClick=button;
    setTimeout(()=>{if(skipClick===button) skipClick=null;},400);
    confirmRange();
  });
  panel.addEventListener("click",e=>{
    if(e.detail && skipClick && skipClick.contains(e.target)) {
      skipClick=null;
      e.stopPropagation();
      e.preventDefault();
    }
  },true);
  for(const name of ["pointercancel","lostpointercapture"]) panel.addEventListener(name,e=>{
    if(gesture?.id===e.pointerId) clearRange();
  });
  document.addEventListener("pointerdown",e=>{
    if(draft.matches(":popover-open") && !draft.contains(e.target)) clearRange();
  },true);
  panel.addEventListener("cancel",e=>{
    if(selection){e.preventDefault();clearRange();}
  });
  panel.addEventListener("close",clearRange);
  draft.addEventListener("beforetoggle",e=>{if(e.newState==="closed") forgetRange();});
  panel.addEventListener("scroll",placeDraft,true);
  window.addEventListener("resize",placeDraft);
  $("vacDraftSend").addEventListener("click",()=>{
    if(!selection) return;
    const {start,end,record}=selection;
    if(conflict()) return;
    clearRange();
    chooseRecipient({start,end,absence:record?.type || "paid",recordId:record?.id},false);
  });

  function validatePeriod(d) {
    if (!d.start || !d.end || d.start < demoDay || d.end < d.start) return "Проверьте даты отпуска.";
    if(own(state.leaves).some(l=>!l.deletedAt && l.id!==d.recordId && l.start<=d.end && l.end>=d.start)) return "На эти даты уже запланирован отпуск.";
    if(d.recordId) {
      const existing=state.leaves.find(l=>l.id===d.recordId);
      if(!existing || existing.who!==state.active || existing.deletedAt || approved(existing)) return "Этот период недоступен для изменения.";
    }
    return "";
  }

  function chooseRecipient(d,fromEditor) {
    const who=state.active, boss=directManager(who);
    const candidates=peopleOptions().filter(([id])=>id!==who);
    candidates.sort(([a],[b])=>Number(b===boss)-Number(a===boss));
    const choices=candidates.map(([id,name])=>
      '<label class="v-recipient"><input type="checkbox" value="'+id+'" '+(id===boss?'checked':'')+'><span><b>'+esc(name)+'</b><small>'+
      (id===boss?'Прямой руководитель · ':'')+esc(people[id][1])+'</small></span></label>').join("");
    show("Кому отправить на согласование?",'<form id="vacRecipients"><p class="detail">'+absenceTypes[d.absence][0]+' · '+period(d)+'</p>'+
      '<label>Поиск по сотрудникам<input type="search" placeholder="Имя или фамилия"></label>'+
      '<fieldset class="v-recipients"><legend>Согласующий</legend>'+choices+'</fieldset>'+
      '<small id="vacNoMatches" hidden>Сотрудники не найдены.</small><small class="detail" role="status" id="vacDelivery"></small>'+
      '<div class="checkmsg" role="alert"></div><button class="primary" disabled>Отправить письмо</button></form>');
    const form=$("vacRecipients"), search=form.querySelector("input[type=search]"), send=form.querySelector("button");
    const boxes=[...form.querySelectorAll("input[type=checkbox]")];
    const message=form.querySelector(".checkmsg");
    const delivery=$("vacDelivery");
    let channel, busy=false;
    const deliveryId=uid();
    const selected=()=>boxes.find(box=>box.checked);
    const update=()=>{
      const box=selected();
      send.disabled=busy || !box || !channel;
      const name=box ? people[Number(box.value)][0] : "";
      const modes={internal:"Письмо появится во «Входящих» портала.",smtp:"Письмо поступит на рабочую почту и во «Входящие» портала."};
      delivery.textContent=(name?"Получатель — "+name+". ":"")+(modes[channel] || "");
    };
    search.oninput=()=>{
      const words=search.value.toLocaleLowerCase("ru").trim().split(/\s+/);
      for(const box of boxes) {
        const name=fullName(Number(box.value)).toLocaleLowerCase("ru");
        box.closest("label").hidden=!words.every(word=>name.includes(word));
      }
      $("vacNoMatches").hidden=boxes.some(box=>!box.closest("label").hidden);
    };
    form.onchange=e=>{
      if(!boxes.includes(e.target)) return;
      if(e.target.checked) boxes.forEach(box=>{if(box!==e.target) box.checked=false;});
      message.textContent="";
      update();
    };
    async function checkDelivery() {
      try {
        const response=await fetch("/api/mail-mode",{cache:"no-store"});
        if(response.status===404) channel="internal"; // An older static launcher supports the local mailbox.
        else {
          if(!response.ok) throw Error();
          channel=(await response.json()).mode;
          if(!["internal","smtp"].includes(channel)) throw Error();
        }
      } catch {
        message.textContent="Не удалось проверить подключение почты. Откройте выбор получателя ещё раз.";
      }
      update();
    }
    checkDelivery();
    search.focus();
    form.onsubmit=async e=>{
      e.preventDefault();
      if(busy || !channel || !selected()) return;
      const recipient=Number(selected().value);
      const problem=validatePeriod(d);
      if(problem){message.textContent=problem;return;}
      busy=true;update();
      const close=modal.querySelector("[data-act=close]");
      const keepOpen=e=>e.preventDefault();
      modal.addEventListener("cancel",keepOpen);
      close.disabled=true;
      form.querySelector("fieldset").disabled=true;
      message.textContent="";
      try {
        if(channel==="smtp") {
          const result=await fetch("/api/leave-mail",{method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({id:deliveryId,applicant:people[who][0],recipient:people[recipient][0],
              start:d.start,end:d.end,kind:absenceTypes[d.absence][0]})});
          const data=await result.json();
          if(!result.ok) throw Error(data.error || "Почтовый сервер не принял письмо.");
        }
        if(state.active!==who || validatePeriod(d)) throw Error("Данные отпуска изменились. Проверьте заявку.");
        storePeriod(d,recipient,deliveryId);
        if(fromEditor){year=parse(d.start).getFullYear();month=parse(d.start).getMonth();employee=String(who);view="list";}
        committed("Письмо отправлено · "+people[recipient][0]);
      } catch(error) {
        message.textContent=error instanceof TypeError ? "Нет связи с почтовым сервером. Повторите отправку." : error.message;
      } finally {
        busy=false;update();close.disabled=false;form.querySelector("fieldset").disabled=false;
        modal.removeEventListener("cancel",keepOpen);
      }
    };
  }
  function storePeriod(d,recipient,mailId) {
    const l=d.recordId?state.leaves.find(l=>l.id===d.recordId):{id:uid(),who:state.active,status:"pending",history:[]};
    vacationLifecycle.invalidate(state,l.id,"Заявка изменена или отправлена повторно",new Date().toISOString());
    l.status="pending";l.approver=recipient;
    l.start=d.start;l.end=d.end;l.type=d.absence;
    l.history.push({date:demoDay,text:(d.recordId?"Заявка изменена":"Заявка создана")+" · "+absenceType(l)[0]+" · "+period(l)+" · На согласование: "+people[recipient][0]});
    if(!d.recordId) state.leaves.push(l);
    (state.approvalMail ??= []).unshift({id:mailId,to:recipient,from:l.who,leaveId:l.id,start:l.start,end:l.end,
      kind:absenceType(l)[0],date:iso(new Date()),read:false});
  }
  function committed(message) {
    if(modal.open) modal.close();
    save();paint();$("vacMessage").textContent=message;
  }
  document.addEventListener("click",event=>{
    const b=event.target.closest("[data-v]");
    if(!b || !panel.open) return;
    const {v,id}=b.dataset;
    const l=state.leaves.find(r=>r.id===id);
    $("vacMessage").textContent="";
    switch(v) {
      case "close": panel.close(); return;
      case "section": section=id;view=id==="work"?prefs().first:"data";break;
      case "view": view=id;break;
      case "new": leaveEditor(id);return;
      case "range": startRange(b.closest("td")); confirmRange(); return;
      case "edit": if(l?.who===state.active && !l.deletedAt && !approved(l)) leaveEditor(null,l);return;
      case "withdraw": case "delete": if(l)lifecycleConfirm(l,v);return;
      case "withdraw-confirm": applyLifecycle(id,"withdraw");return;
      case "delete-confirm": applyLifecycle(id,"delete");return;
      case "restore": applyLifecycle(id,"restore");return;
      case "deleted": show("Удалённые отпуска",state.leaves.filter(l=>l.who===state.active&&l.deletedAt).map(l=>'<div class="v-record"><div><b>'+period(l)+'</b><small>'+absenceType(l)[0]+'</small></div>'+button("detail","Открыть",l.id)+'</div>').join("")||empty("Удалённых отпусков нет."));return;
      case "resubmit": if(l?.who===state.active&&!l.deletedAt&&l.status==="withdrawn")chooseRecipient({start:l.start,end:l.end,absence:l.type||"paid",recordId:l.id},false);return;
      case "prev": case "next": {const d=new Date(year,month+(v==="next"?1:-1),1);year=d.getFullYear();month=d.getMonth();break;}
      case "locate": if(!l)return;if(modal.open) modal.close();view="calendar";month=parse(l.start).getMonth();year=parse(l.start).getFullYear();break;
      case "detail": if(l)detail(l);return;
      case "person": if(window.employeeProfiles)employeeProfiles.open(Number(id));else show("Карточка сотрудника",profile(Number(id)));return;
      case "history": if(l)show("История отпуска",'<h4>'+period(l)+'</h4>'+l.history.map(h=>'<div class="notice"><b>'+esc(h.text)+'</b><small>'+fullDate(h.date)+'</small></div>').join(""));return;
      case "print": if(l){show("Отпуск",'<div class="v-print"><h3>Сведения об отпуске</h3><p>'+fullName(l.who)+'</p><p>'+period(l)+'</p><p>'+absenceType(l)[0]+' · '+dayLabel(days(l.start,l.end))+' · '+status(l)+'</p></div>'+button("print-now","Печать"));}return;
      case "print-now": window.print();return;
      case "approve":
        if(l && vacationLifecycle.canApprove(l,state.active,approver(l))) {
          l.status="approved";l.history.push({date:demoDay,text:"Согласовал "+people[state.active][0]});committed("Отпуск согласован.");
        }return;
      case "group": group=Number(id);break;
      case "member": if(manageable(group)) memberEditor(id);return;
      case "report": report=id;break;
      case "download": {
        const csv=reportRows(report).map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(";")).join("\r\n");
        const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
        const link=document.createElement("a");link.href=url;link.download=(report==="count"?"Дни отпуска ":"Остатки отпусков ")+year+".csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);return;
      }
    }
    paint();
  });
  document.addEventListener("input",e=>{
    if(e.target.id==="vacName"){nameFilter=e.target.value;paintMembers();}
    const f=e.target.form;
    if(f?.id==="vacEditor" && f.dataset.kind==="leave") {
      const {start,end}=f.elements;
      end.min=start.value||demoDay;
      $("vacDuration").textContent=start.value && end.value>=start.value ? dayLabel(days(start.value,end.value)) : "";
    }
  });
  panel.addEventListener("change",e=>{
    switch(e.target.id) {
      case "vacEmployee": employee=e.target.value;break;
      case "vacYear": year=Number(e.target.value);break;
      case "vacRole": roleFilter=e.target.value;paintMembers();return;
      case "vacActive": activeOnly=e.target.checked;paintMembers();return;
      default:return;
    }
    paint();
  });
  document.addEventListener("submit",e=>{
    const f=e.target;
    if(!panel.open || !["vacEditor","vacPrefs"].includes(f.id)) return;
    e.preventDefault();
    const d=Object.fromEntries(new FormData(f));
    if(f.id==="vacPrefs") {
      state.vacationSettings[state.active]={first:d.first,weekends:!!d.weekends};committed("Настройки сохранены.");return;
    }
    const error=text=>{f.querySelector(".checkmsg").textContent=text;};
    if(d.end && d.end<d.start) return error("Проверьте последовательность дат.");
    if(f.dataset.kind==="member") {
      if(!manageable(group)) return error("Группа недоступна для изменения.");
      const member={id:d.recordId||uid(),g:group,who:Number(d.who),role:d.role,share:Number(d.share),start:d.start,end:d.end};
      if(state.groupMembers.some(m=>m.id!==member.id && m.g===group && m.who===member.who && m.role===member.role &&
        (!m.end || m.end>=member.start) && (!member.end || member.end>=m.start))) return error("Для этого сотрудника роль уже назначена на выбранный период.");
      const old=state.groupMembers.find(m=>m.id===member.id);
      if(old) Object.assign(old,member); else state.groupMembers.push(member);
      roleFilter="";nameFilter="";activeOnly=current(member);
      committed("Состав группы обновлён.");return;
    }
    const problem=validatePeriod(d);
    if(problem) return error(problem);
    chooseRecipient(d,true);
  });
  window.addEventListener("storage",e=>{if(e.key===key && panel.open) panel.close();});
  function openRecord(id) {
    open();
    const l=state.leaves.find(r=>r.id===id);
    if(l) detail(l);
  }
  return {open,openRecord};
})();
