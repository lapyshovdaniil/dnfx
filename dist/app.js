"use strict";

const $ = id => document.getElementById(id);
const demoDay = "2026-11-03";
const people = [
  ["Николай Котов", "Разработчик", "НК"],
  ["Ирина Белова", "Бухгалтер", "ИБ"],
  ["Дмитрий Левин", "Начальник департамента", "ДЛ"],
  ["Антон Крылов", "Инженер по тестированию", "АК"],
  ["Роман Титов", "Системный аналитик", "РТ"]
];
const meetings = [
  {
    date: demoDay, start: "10:00", end: "11:00", title: "АИС ОМС Е2Е Планирование",
    description: "Планирование сквозных сценариев и проверок для следующей итерации АИС ОМС.",
    context: "Команда согласует зависимости между разработкой, аналитикой и тестированием перед началом работ.",
    agenda: ["Определить приоритетные Е2Е-сценарии", "Обсудить зависимости и открытые вопросы", "Назначить ответственных и сроки"],
    organizer: 2, participants: [2, 0, 3, 4], url: null
  },
  {
    date: demoDay, start: "11:00", end: "11:15", title: "Феникс | Daily разработки",
    description: "Ежедневная встреча команды разработки. Обсуждаем текущие задачи и помощь, которая нужна коллегам.",
    context: "Сверяем прогресс по Data Map и внутренним задачам портала, чтобы вовремя устранить блокировки.",
    agenda: ["Что завершили со вчерашнего дня", "Что планируем сделать сегодня", "Какие вопросы требуют помощи"],
    organizer: 0, participants: [0, 3, 4], url: null
  },
  {
    date: demoDay, start: "11:30", end: "11:45", title: "DC Team. Daily meeting",
    description: "Короткая синхронизация команды по интеграциям и обмену данными.",
    context: "Обсуждаем информационные посылки ЕРЗЛ и вопросы к источникам данных.",
    agenda: ["Проверить состояние интеграций", "Разобрать новые вопросы по данным", "Согласовать следующие шаги"],
    organizer: 4, participants: [4, 0, 3], url: null
  },
  {
    date: demoDay, start: "13:00", end: "13:30", title: "Еженедельный статус — Unit 32",
    description: "Обзор результатов недели, текущих рисков и планов команды Unit 32.",
    context: "К встрече подготовьте список открытых вопросов по своему направлению и статус требований к отчёту.",
    agenda: ["Результаты недели и статус задач", "Открытые вопросы и риски", "Решения и план на следующую неделю"],
    organizer: 2, participants: [2, 0, 1, 4], url: null
  }
];

const issues = [
  ["DM-2", "Data Map", "Феникс"],
  ["OTHERTASKS-117", "Общие задачи", "Феникс"],
  ["OMSINFPKG-17", "ОМС.ЕРЗЛ", "ЕМИАС"],
  ["UNIT-32", "Уточнить требования к отчёту", "Портал"],
  ["PORTAL-8", "Обновить карточку сотрудника", "Портал"]
];
const letters = [
  ["Ирина Б.", "Отмена встречи по АИС ОМС ЕРЗЛ", "Коллеги, сегодняшняя встреча по ЕРЗЛ отменена. Новое время пришлю отдельным приглашением."],
  ["Roman T. (Jira)", "[JIRA] Изменения в OTHERTASKS-117", "Роман добавил комментарий к задаче «Общие задачи». Обновлён список вопросов для обсуждения."],
  ["Дмитрий Л.", "Материалы к статусу Unit 32", "К статусу в 13:00 подготовьте, пожалуйста, список открытых вопросов по своему направлению."],
  ["Anton K. (Jira)", "[JIRA] Обновлена задача DM-2", "В задаче Data Map обновили описание источников данных."]
];
const key = "portal.local.v1";
function initialState() {
  return {
    active:0, seenTasks:[], read:[], logs:[], leaves:[
      {who:1, start:"2026-11-16", end:"2026-11-20"},
      {who:3, start:"2026-11-23", end:"2026-11-27"}
    ],
    tasks:[
      {id:"equipment", from:2, who:0, title:"Сдать технику", due:"2026-10-11", done:false},
      {id:"meetup", from:4, who:0, title:"Провести митап", due:"2026-10-01", done:false}
    ],
    todos:[
      {id:"design", who:0, title:"Уточнить у Коляна сроки по макетам", done:false},
      {id:"trip", who:0, title:"Махачкала: решить вопросы поездки", done:false}
    ]
  };
}
function load() {
  try { return JSON.parse(localStorage.getItem(key)) || initialState(); }
  catch { return initialState(); }
}
let state = load();
let selected = demoDay;
let shownMonth = new Date(2026, 10, 1);
const yearMonth = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0")].join("-");
const iso = d => yearMonth(d) + "-" + String(d.getDate()).padStart(2,"0");
const parse = str => new Date(str+"T12:00:00");
const format = (date, options) => parse(date).toLocaleDateString("ru-RU",options);
const short = date => format(date,{day:"numeric",month:"short"});
const esc = value => String(value).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const own = items => items.filter(item=>item.who===state.active);
const empty = text => '<p class="empty">'+text+'</p>';
const range = item => short(item.start)+" – "+short(item.end);
const modal = $("dialog");
const uid = () => crypto.randomUUID();
function save() {
  try { localStorage.setItem(key,JSON.stringify(state)); }
  catch { toast("Хранилище браузера недоступно. Изменения действуют до перезагрузки."); }
  render();
}
function plural(n, forms) {
  return new Intl.PluralRules("ru").select(n)==="one" ? forms[0] :
    new Intl.PluralRules("ru").select(n)==="few" ? forms[1] : forms[2];
}
function personAvatar(id,extra="") {
  return window.employeeProfiles?employeeProfiles.avatar(id,extra):'<span class="avatar '+esc(extra)+'">'+esc(people[id][2])+'</span>';
}
function person(id, suffix="") {
  const [name,role]=people[id];
  return '<div class="person"><button type="button" class="person-link" data-person-open="'+id+'">'+personAvatar(id)+'<span><b>'+esc(name)+'</b><small>'+esc(role)+'</small></span></button>'+suffix+'</div>';
}
function show(title, html) {
  $("modalTitle").textContent=title;
  $("modalBody").innerHTML=html;
  if (!modal.open) modal.showModal();
}
let timeout;
function toast(message) {
  clearTimeout(timeout);
  $("toast").textContent=message;
  timeout=setTimeout(()=>$("toast").textContent="",3300);
}
function displayDate(str) {
  selected=str;
  shownMonth=parse(str);
  shownMonth.setDate(1);
  renderAgenda();
  renderCalendar();
}
function allMeetings() {
  const demo = state.active === 0 ? meetings.map((meeting,id)=>({...meeting,id:String(id),demo:true})) : [];
  return [...demo,...(state.events || [])].filter(event=>event.participants.includes(state.active));
}
function meetingsOn(date) {
  return allMeetings().filter(event=>event.date===date).sort((a,b)=>a.start.localeCompare(b.start));
}
function renderAgenda() {
  const events = meetingsOn(selected);
  $("agendaDate").textContent=(selected===demoDay?"Сегодня, ":"")+short(selected);
  $("agenda").innerHTML=events.length ? events.map(meeting=>{
    const id=meeting.id;
    return '<div class="meeting '+(id==="3"?"active":"")+'"><time>'+meeting.start+'</time><div>'+
      '<button class="meeting-title '+(meeting.todoId && state.todos.find(todo=>todo.id===meeting.todoId)?.done?'done':'')+'" data-act="meeting"  data-id="'+id+'">'+esc(meeting.title)+'</button><small>'+
      meeting.start+'–'+meeting.end+(id==="3"?" · следующая":"")+'</small></div>'+
      '<button class="video" data-act="meeting" data-id="'+id+'" aria-label="Подробнее о встрече '+esc(meeting.title)+'">Подробнее</button></div>';
  }).join("") : empty("На этот день пока ничего не запланировано.");
  document.dispatchEvent(new Event("portal-agenda"));
}
const dayCard = $("dayCard");
let dayAnchor;

function placeDayCard() {
  if (!dayCard.matches(":popover-open") || !dayAnchor) return;
  const anchor = dayAnchor.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const gap = 8;
  if (anchor.bottom <= 0 || anchor.top >= height) {
    dayCard.hidePopover();
    return;
  }
  dayCard.style.maxHeight = (height - 2 * gap) + "px";
  const cardWidth = dayCard.offsetWidth;
  const clamp = (n, low, high) => Math.max(low, Math.min(n, high));
  let left, top;
  if (anchor.right + cardWidth + 2 * gap <= width || anchor.left >= cardWidth + 2 * gap) {
    left = anchor.right + cardWidth + 2 * gap <= width ? anchor.right + gap : anchor.left - cardWidth - gap;
    top = clamp(anchor.top, gap, height - dayCard.offsetHeight - gap);
  } else {
    const below = height - anchor.bottom - 2 * gap;
    const above = anchor.top - 2 * gap;
    const useBelow = below >= dayCard.offsetHeight || below >= above;
    dayCard.style.maxHeight = Math.max(0, useBelow ? below : above) + "px";
    left = clamp(anchor.left + (anchor.width - cardWidth) / 2, gap, width - cardWidth - gap);
    top = useBelow ? anchor.bottom + gap : anchor.top - gap - dayCard.offsetHeight;
  }
  dayCard.style.left = left + "px";
  dayCard.style.top = top + "px";
}

function openDayCard(date) {
  displayDate(date);
  dayAnchor = $("calendar").querySelector(".sel");
  const events = meetingsOn(date);
  $("dayTitle").textContent = format(date, {day:"numeric", month:"long"});
  $("dayWeek").textContent = format(date, {weekday:"long"}) + " · " + parse(date).getFullYear();
  $("dayMeetings").innerHTML = events.length ? events.map(meeting =>
    '<button type="button" class="day-event" data-act="meeting" data-origin="calendar" data-id="'+meeting.id+'" aria-haspopup="dialog"><small>'+
      meeting.start+'–'+meeting.end+'</small><strong>'+esc(meeting.title)+'</strong></button>'
  ).join("") : empty("На этот день пока ничего не запланировано.");
  dayAnchor.focus({preventScroll:true});
  dayAnchor.setAttribute("aria-expanded", "true");
  dayCard.showPopover();
  placeDayCard();
  document.dispatchEvent(new Event("portal-day"));
}

dayCard.addEventListener("beforetoggle", event => {
  if (event.newState === "closed") dayAnchor?.setAttribute("aria-expanded", "false");
});
window.addEventListener("scroll", placeDayCard, {passive:true});
window.addEventListener("resize", placeDayCard);

function renderCalendar() {
  if (dayCard.matches(":popover-open")) dayCard.hidePopover();
  const label=shownMonth.toLocaleDateString("ru-RU",{month:"long",year:"numeric"}).replace(/ г\.$/,"");
  $("month").textContent=label[0].toUpperCase()+label.slice(1);
  const weekdays=["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];
  const cells=weekdays.map(d=>"<span>"+d+"</span>");
  const first=new Date(shownMonth.getFullYear(),shownMonth.getMonth(),1);
  for(let i=0;i<(first.getDay()+6)%7;i++) cells.push("<span></span>");
  const count=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
  for(let day=1;day<=count;day++) {
    first.setDate(day);
    const date=iso(first);
    cells.push('<button aria-haspopup="dialog" aria-controls="dayCard" aria-expanded="false" aria-label="'+short(date)+'" aria-pressed="'+(date===selected)+'" class="'+(date===selected?"sel":"")+'" data-act="pick" data-id="'+date+'">'+day+'</button>');
  }
  $("calendar").innerHTML=cells.join("");
}
function mailList() {
  if(window.portalMail) return window.portalMail.preview();
  const approvals=(state.approvalMail || []).filter(m=>m.to===state.active).map(m=>
    '<button data-act="approval-letter" data-id="'+esc(m.id)+'" class="mailrow '+(m.read?"":"unread")+'"><small>'+
    short(m.date)+'</small><b>'+esc(people[m.from][0])+'</b><span class="subject">Согласование отпуска · '+range(m)+'</span></button>').join("");
  const examples=state.active===0 ? letters.map(([sender,subject],i)=>'<button data-act="letter" data-id="'+i+'" class="mailrow '+(!state.read.includes(i)?"unread":"")+'"><small>2 нояб.</small><b>'+sender+'</b><span class="subject">'+subject+'</span></button>').join("") : "";
  return approvals+examples || empty("Писем пока нет.");
}
const alertsPanel = $("alertsPanel");

function positionAlerts() {
  const bell = $("alertsButton").getBoundingClientRect();
  const gutter = 8;
  const viewport = document.documentElement.clientWidth;
  const left = Math.max(gutter, bell.left);
  alertsPanel.style.maxWidth = (viewport - left - gutter) + "px";
  alertsPanel.style.left = (window.scrollX + left) + "px";
  alertsPanel.style.top = (window.scrollY + bell.bottom + gutter) + "px";
}
alertsPanel.addEventListener("beforetoggle", event => {
  if (event.newState !== "open") return;
  positionAlerts();
  const unseen = own(state.tasks).filter(task => !task.done && !state.seenTasks.includes(task.id));
  if (unseen.length) {
    state.seenTasks.push(...unseen.map(task => task.id));
    save();
  }
});
window.addEventListener("resize", () => {
  if (alertsPanel.matches(":popover-open")) positionAlerts();
});

function worklogSeconds(log) {
  const value=log.seconds ?? Number(log.hours)*3600;
  return Number.isFinite(value) && value>=0 ? Math.round(value) : 0;
}
function loggedSecondsForDate(date,who=state.active) {
  const base=who===0 && date===demoDay ? 14400 : 0;
  return base+state.logs.filter(log=>log.who===who && (log.date||demoDay)===date).reduce((sum,log)=>sum+worklogSeconds(log),0);
}
function durationText(seconds) {
  const total=Math.round(seconds/60),hours=Math.floor(total/60),minutes=total%60;
  return (hours?hours+" ч":"")+(hours&&minutes?" ":"")+(minutes?minutes+" мин":"") || "0 ч";
}
function render() {
  const primary=state.active===0;
  const [fullName,,initials]=people[state.active];
  const firstName=fullName.split(" ")[0];
  const tasks=own(state.tasks);
  const openCount=tasks.filter(t=>!t.done).length;
  $("greet").textContent="Хорошего дня, "+firstName+"!";
  $("headerDate").textContent="Вторник, 3 ноября 2026 · 13:00";
  $("userName").textContent=firstName;
  $("initials").innerHTML=window.employeeProfiles?.get(state.active).photo?'<img src="'+employeeProfiles.get(state.active).photo+'" alt="">':esc(initials);
  $("summary").textContent=(primary?"Сегодня 4 встречи, 5 задач в Jira и ":"Сегодня встреч нет. ")+openCount+" "+plural(openCount,["задача","задачи","задач"])+" от коллег";
  $("alertCount").textContent=tasks.filter(t=>!t.done && !state.seenTasks.includes(t.id)).length || "";
  $("alertsList").innerHTML = tasks.filter(task => !task.done).map(task =>
    '<div class="notice"><b>' + esc(task.title) + '</b><small>Поручение от ' +
    people[task.from][0] + ' · до ' + short(task.due) + '</small></div>'
  ).join("") || empty("Новых поручений нет.");
  $("nextText").textContent=primary?"13:00 · Статус Unit 32":"Встреч нет";
  const seconds=loggedSecondsForDate(demoDay);
  const h=durationText(seconds);
  $("topHours").textContent=h+" из 8 ч";
  $("progress").value=seconds/3600;
  $("progress").setAttribute("aria-label","Списано "+h+" из 8 ч");
  renderAgenda();
  renderCalendar();
  $("mail").innerHTML=mailList();
  $("jira").innerHTML=primary?issues.map(([code,title,project],i)=>'<button class="jrow" data-act="issue" data-id="'+i+'"><b>'+code+'</b><span>'+title+'</span><span class="tag">Jira '+project+'</span></button>').join(""):empty("Назначенных задач Jira нет.");
  $("tasks").innerHTML=tasks.map(t=>{
    const late=!t.done && t.due<demoDay;
    return '<div class="task">'+(t.kind==="overtime"?'<span class="ot-task-icon" aria-hidden="true">↗</span>':'<label class="tp-check"><input aria-label="Выполнено: '+esc(t.title)+'" type="checkbox" data-type="tasks" data-id="'+t.id+'" '+(t.done?"checked":"")+' '+(t.kind==="onboarding"&&(state.onboardingPlans||[]).find(p=>p.id===t.onboardingPlanId)?.status!=="active"?"disabled":"")+'></label>')+'<span class="task-content '+(t.done?"done":"")+'"><button type="button" class="task-name" data-task-detail="'+esc(t.id)+'">'+esc(t.title)+'</button><small><button type="button" class="employee-text-link" data-person-open="'+t.from+'">'+esc(people[t.from][0])+'</button></small></span><span class="due '+(late?"over":"")+'">'+(t.kind==="overtime"?(window.overtimePlanner?.statusForTask(t)||({approved:"Согласовано",rejected:"Отклонено",superseded:"Заменено новым запросом",cancelled:"Рассмотрение завершено"}[t.overtimeDecision]||"На согласовании")):(t.onboardingCancelled?"Отменено":t.done?"Готово":"до "+short(t.due)+(late?" · просрочено":"")))+'</span></div>';
  }).join("")||empty("Пока нет поручений.");
  $("todos").innerHTML=own(state.todos).map(t=>'<label class="todo"><input type="checkbox" data-type="todos" data-id="'+t.id+'" '+(t.done?"checked":"")+'><span class="'+(t.done?"done":"")+'">'+esc(t.title)+'</span></label>').join("");
  const upcoming=state.leaves.filter(l=>!l.deletedAt && l.end>=demoDay && l.type!=="sick").sort((a,b)=>a.start.localeCompare(b.start));
  $("myLeave").textContent=upcoming.filter(l=>l.who===state.active).map(range).join(" · ")||"Даты не запланированы";
  $("leaves").innerHTML=upcoming.filter(l=>l.who!==state.active).slice(0,3).map(l=>person(l.who,'<span class="when">'+range(l)+'</span>')).join("")||empty("Пока нет запланированных отпусков.");
  $("contacts").innerHTML=people.map((p,id)=>id).filter(id=>id!==state.active).slice(0,3).map(id=>'<div class="contact-person">'+person(id)+'</div>').join("");
  document.dispatchEvent(new Event("portal-render"));
}
const input = (label,name,type="text",attrs="")=>'<label>'+label+'<input required name="'+name+'" type="'+type+'" '+attrs+'></label>';
function form(type,title,fields,submit) {
  show(title,'<form data-form="'+type+'">'+fields+'<div class="checkmsg" role="alert"></div><button class="primary">'+submit+'</button></form>');
}
function directory(query="") {
  const rows=people.map(([name,role],id)=> (name+" "+role).toLowerCase().includes(query.trim().toLowerCase())?person(id):"").join("");
  $("directory").innerHTML=rows||empty("Сотрудники не найдены.");
}
function eventEditor() {
  if(dayCard.matches(":popover-open")) dayCard.hidePopover();
  show("Создать на день",'<form data-form="calendar-event">'+
    '<label>Что планируем<select name="kind" id="eventKind"><option value="todo">Личное дело</option><option value="meeting">Встреча</option></select></label>'+
    input("Название","title","text",'maxlength="150"')+
    input("Дата","date","date",'value="'+selected+'"')+
    '<div class="event-times">'+input("Начало","start","time",'value="09:00"')+input("Окончание","end","time",'value="10:00"')+'</div>'+
    '<label>Описание<textarea name="description" rows="3" maxlength="4000"></textarea></label>'+
    '<div id="eventMeetingFields" hidden><label>Формат<select name="format" id="eventFormat"><option value="online">Онлайн</option><option value="office">В офисе</option></select></label><div id="eventOfficeFields" hidden><input type="hidden" name="roomOffice"><input type="hidden" name="roomSeat"><button type="button" class="link" id="eventOfficeButton">Выбрать переговорную</button><p class="detail" id="eventOfficeChoice"></p></div><label>Контекст встречи<textarea name="context" rows="2" maxlength="4000"></textarea></label>'+
    '<label>Ссылка на подключение<input name="url" type="url" placeholder="https://…" maxlength="2000"></label>'+
    '<fieldset class="event-attendees"><legend>Участники</legend>'+people.map(([name,role],id)=>
      '<label><input type="checkbox" name="participants" value="'+id+'" '+(id===state.active?'checked disabled':'')+'><span>'+esc(name)+
      (id===state.active?' · организатор':'')+'<small>'+esc(role)+'</small></span></label>').join("")+'</fieldset></div>'+
    '<div class="checkmsg" role="alert"></div><button class="primary">Создать</button></form>');
}
document.addEventListener("change",event=>{
  if(event.target.id==="eventFormat") $("eventOfficeFields").hidden=event.target.value!=="office";
  if(event.target.id==="eventKind") $("eventMeetingFields").hidden=event.target.value!=="meeting";
});
document.addEventListener("input",event=>{
  const form=event.target.closest('form[data-form="calendar-event"]');
  if(form && ["date","start","end"].includes(event.target.name) && form.elements.roomSeat.value) {
    form.elements.roomSeat.value="";form.elements.roomOffice.value="";
    $("eventOfficeChoice").textContent="Дата или время изменились. Выберите переговорную заново.";
  }
});
let meetingOrigin = null;
function openMeeting(id, fromCalendar = false) {
  const meeting=allMeetings().find(event=>event.id===String(id));
  if (!meeting || !meeting.participants.includes(state.active)) return;
  meetingOrigin=fromCalendar ? meeting.date : null;
  if(dayCard.matches(":popover-open")) dayCard.hidePopover();
  let meetingUrl;
  try {
    const candidate=new URL(meeting.url);
    if(["https:","http:"].includes(candidate.protocol)) meetingUrl=candidate.href;
  } catch { /* The calendar has not supplied a connection URL yet. */ }
  modal.classList.add("meeting-dialog");
  show(meeting.title,
    '<div class="meeting-meta"><span>'+format(meeting.date,{day:"numeric",month:"long",year:"numeric"})+
    '</span><span>'+meeting.start+'–'+meeting.end+' · Москва</span></div>'+
    (meeting.officeLocation?'<p class="detail">Место · '+esc(meeting.officeLocation)+'</p>':'')+
    '<p class="meeting-demo detail">'+(meeting.demo?'Демо-встреча':meeting.kind==='todo'?'Личное дело':'Встреча')+'</p>'+
    (meeting.description?'<section class="meeting-section"><h4>Описание</h4><p>'+esc(meeting.description)+'</p></section>':'')+
    (meeting.context?'<section class="meeting-section"><h4>Контекст встречи</h4><p>'+esc(meeting.context)+'</p></section>':'')+
    (meeting.agenda?.length?'<section class="meeting-section"><h4>Повестка</h4><ul>'+meeting.agenda.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul></section>':'')+
    (meeting.kind!=='todo'?'<section class="meeting-section"><h4>Ссылка на встречу</h4>'+
    (meetingUrl?'<a class="meeting-join primary" href="'+esc(meetingUrl)+'" target="_blank" rel="noopener noreferrer">Подключиться к встрече ↗</a>'+
      '<a class="meeting-url" href="'+esc(meetingUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(meetingUrl)+'</a>':
      '<p class="detail">Ссылка на подключение ещё не добавлена.</p>')+'</section>':'')+
    (meeting.kind!=='todo'?'<section class="meeting-section"><h4>Участники · '+meeting.participants.length+'</h4><div class="meeting-people">'+
      meeting.participants.map(who=>person(who,who===meeting.organizer?'<span class="meeting-organizer">Организатор</span>':"")).join("")+'</div></section>':'<label class="todo meeting-section"><input type="checkbox" data-type="todos" data-id="'+meeting.todoId+'" '+
      (state.todos.find(todo=>todo.id===meeting.todoId)?.done?'checked':'')+'> Дело выполнено</label>')+
    (fromCalendar?'<button type="button" class="link meeting-back" data-act="meeting-back">← К встречам дня</button>':""));
}
modal.addEventListener("close",()=>modal.classList.remove("meeting-dialog"));

document.addEventListener("click",event=>{
  const button=event.target.closest("[data-act]");
  if(!button) return;
  const {act,id}=button.dataset;
  switch(act) {
    case "close": modal.close(); break;
    case "create-event": eventEditor(); break;
    case "today": displayDate(demoDay); break;
    case "pick": openDayCard(id); break;
    case "day-prev": case "day-next": {
      const d=parse(selected); d.setDate(d.getDate()+(act==="day-next"?1:-1)); displayDate(iso(d)); break;
    }
    case "month-prev": case "month-next":
      shownMonth.setMonth(shownMonth.getMonth()+(act==="month-next"?1:-1)); renderCalendar(); break;
    case "next": if(state.active!==0){displayDate(demoDay);break;} openMeeting(3); break;
    case "meeting": openMeeting(id,button.dataset.origin==="calendar"); break;
    case "meeting-back": {
      const date=meetingOrigin;
      modal.close();
      if(date) openDayCard(date);
      break;
    }
    case "mailbox": window.portalMail.open(); break;
    case "approval-letter": {
      const m=(state.approvalMail || []).find(mail=>mail.id===id && mail.to===state.active);
      if(!m) break;
      m.read=true;save();
      show("Согласование отпуска",'<p class="detail">От '+esc(people[m.from][0])+' · '+short(m.date)+'</p><p>'+
        esc(m.kind)+' · с '+format(m.start,{dateStyle:"short"})+' по '+format(m.end,{dateStyle:"short"})+
        '</p><button class="primary" data-act="open-approval" data-id="'+esc(m.leaveId)+'">Открыть заявку</button>');
      break;
    }
    case "open-approval": modal.close();vacationPlanner.openRecord(id);break;
    case "letter":
      if(!state.read.includes(Number(id))) state.read.push(Number(id));
      save(); show(letters[id][1],'<p class="detail">'+letters[id][0]+' · 2 ноября</p><p class="empty">'+letters[id][2]+'</p>');break;
    case "issue": show(issues[id][1],'<p class="detail">'+issues[id][0]+' · Jira '+issues[id][2]+'</p>'+person(state.active)+'<p class="empty">В работе</p>'); break;
    case "assign": taskPlanner.open(); break;
    case "todo": form("todo","Новое дело",input("Что нужно сделать?","title","text",'maxlength="150"'),"Добавить"); break;
    case "log": worklogPlanner.open(); break;
    case "leave": vacationPlanner.open(); break;
    case "people": companyDirectory.open(); break;
    case "employee": companyDirectory.open(Number(id)); break;
    case "profile": show("Демо-профили",people.map(([name,role],i)=>'<button class="choice" data-act="switch" data-id="'+i+'"><b>'+name+(i===state.active?" ✓":"")+'</b><small>'+role+'</small></button>').join(""));break;
    case "switch": state.active=Number(id); modal.close(); displayDate(demoDay); save(); break;

  }
});
document.addEventListener("change",e=>{
  if(e.target.matches("[data-type]")) {
    const t=state[e.target.dataset.type].find(item=>item.id===e.target.dataset.id && item.who===state.active);
    if(t&&t.kind!=="overtime"){try{if(t.kind==="onboarding")managementModel.completeTask(state,state.active,t.id,e.target.checked,new Date().toISOString());else t.done=e.target.checked;save();}catch(error){e.target.checked=t.done;toast(error.message);}}
  }
});
document.addEventListener("input",e=>{if(e.target.id==="search") directory(e.target.value);});
document.addEventListener("submit",e=>{
  const f=e.target;
  if(!f.dataset.form) return;
  e.preventDefault();
  const data=Object.fromEntries(new FormData(f));
  const error=message=>{f.querySelector(".checkmsg").textContent=message;};
  if("title" in data && !data.title.trim()) return error("Введите название.");
  let message;
  switch(f.dataset.form) {
    case "calendar-event": {
      if(!data.date || !data.start || !data.end || data.end<=data.start) return error("Окончание должно быть позже начала.");
      if(data.kind==="meeting" && data.url) {
        try {
          if(!["https:","http:"].includes(new URL(data.url).protocol)) throw Error();
        } catch { return error("Укажите ссылку, начинающуюся с https:// или http://."); }
      }
      const eventId=uid();
      const room=officeBooking.reserveForEvent(data,eventId,new FormData(f).getAll("participants").map(Number));
      if(room.error) return error(room.error);
      const todoId=data.kind==="todo"?uid():null;
      const participants=data.kind==="meeting"?[...new Set([state.active,...new FormData(f).getAll("participants").map(Number)])]:[state.active];
      (state.events ??= []).push({...room,id:eventId,kind:data.kind,title:data.title.trim(),date:data.date,start:data.start,end:data.end,
        description:data.description.trim(),context:data.kind==="meeting"?data.context.trim():"",
        url:data.kind==="meeting"?(data.url||null):null,participants,organizer:state.active,todoId});
      if(todoId) state.todos.push({id:todoId,who:state.active,title:data.title.trim(),done:false,date:data.date});
      modal.close();
      selected=data.date;shownMonth=parse(data.date);shownMonth.setDate(1);
      save();toast(data.kind==="todo"?"Дело добавлено в расписание":"Встреча добавлена в календарь");
      return;
    }
    case "assign":
      state.tasks.unshift({id:uid(),title:data.title.trim(),who:Number(data.who),from:state.active,due:data.due,done:false});
      message="Задача назначена · "+people[data.who][0];break;
    case "todo":
      state.todos.push({id:uid(),title:data.title.trim(),who:state.active,done:false});message="Дело добавлено";break;

  }
  modal.close();toast(message);save();
});
modal.addEventListener("click",e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) modal.close();}});
window.addEventListener("storage",e=>{if(e.key===key){state=load();if(modal.open) modal.close();render();}});
const paths={
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>',
  down:'<path d="m7 10 5 5 5-5"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  video:'<rect x="2" y="6" width="13" height="12" rx="3"/><path d="m15 10 6-3v10l-6-3"/>'
};
document.querySelectorAll("[data-icon]").forEach(el=>{el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[el.dataset.icon]+'</svg>';});
render();
