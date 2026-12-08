"use strict";

(() => {
  const dialog=document.createElement("dialog");
  dialog.id="expandedCalendar";dialog.setAttribute("aria-labelledby","expandedCalendarTitle");document.body.append(dialog);
  let anchor=selected,mode="month";
  const btn=(action,text,attrs="")=>'<button type="button" data-calendar="'+action+'" '+attrs+'>'+text+'</button>';
  const monday=date=>{const d=parse(date);d.setDate(d.getDate()-(d.getDay()+6)%7);return d;};
  const shift=(date,n)=>{const d=parse(date);d.setDate(d.getDate()+n);return iso(d);};
  function paint(){
    const date=parse(anchor),first=new Date(date.getFullYear(),date.getMonth(),1),start=mode==="week"?monday(anchor):monday(iso(first));
    const last=new Date(date.getFullYear(),date.getMonth()+1,0);
    const count=mode==="week"?7:Math.ceil(((first.getDay()+6)%7+last.getDate())/7)*7;
    const events=allMeetings();
    const days=Array.from({length:count},(_,i)=>{const d=new Date(start);d.setDate(start.getDate()+i);return iso(d);});
    const heading=mode==="month"?format(anchor,{month:"long",year:"numeric"}):short(days[0])+" — "+format(days[6],{day:"numeric",month:"long",year:"numeric"});
    dialog.innerHTML='<div class="xc-shell"><div class="xc-heading"><div><h2 id="expandedCalendarTitle">Календарь</h2><p>'+esc(people[state.active][0])+' · Встречи и личные дела</p></div>'+btn("close","×",'class="round" aria-label="Закрыть большой календарь"')+'</div><div class="xc-toolbar"><div class="xc-navigation">'+btn("prev","‹",'aria-label="Предыдущий период"')+'<h3>'+esc(heading)+'</h3>'+btn("next","›",'aria-label="Следующий период"')+btn("today","Сегодня")+'</div><div class="xc-modes" role="group" aria-label="Вид календаря">'+btn("month","Месяц",'aria-pressed="'+(mode==="month")+'"')+btn("week","Неделя",'aria-pressed="'+(mode==="week")+'"')+'</div>'+btn("create","＋ Создать",'class="primary"')+'</div><div class="xc-scroll"><div class="xc-grid '+(mode==="week"?"xc-week":"")+'"><div class="xc-weekdays">'+["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(d=>'<span>'+d+'</span>').join("")+'</div><div class="xc-days">'+days.map(day=>{
      const entries=events.filter(e=>e.date===day).sort((a,b)=>a.start.localeCompare(b.start));
      const d=parse(day),isToday=day===demoDay;
      return '<section class="xc-day '+(d.getMonth()!==date.getMonth()&&mode==="month"?"xc-outside ":"")+(day===selected?"xc-selected ":"")+(isToday?"xc-today":"")+'" aria-label="'+esc(format(day,{dateStyle:"full"}))+'"><div class="xc-date">'+btn("day",String(d.getDate()),'data-date="'+day+'" aria-label="Выбрать '+short(day)+'" '+(isToday?'aria-current="date"':""))+'<span>'+(isToday?"Сегодня":"")+'</span>'+btn("add","＋",'data-date="'+day+'" aria-label="Создать событие на '+short(day)+'"')+'</div><div class="xc-events">'+entries.map(e=>btn("event",'<time>'+esc(e.start)+'–'+esc(e.end)+'</time><b>'+esc(e.title)+'</b>','data-id="'+esc(e.id)+'" class="xc-event '+(e.kind==="todo"?"xc-todo":"")+'"')).join("")+(mode==="week"&&!entries.length?'<p class="xc-free">Нет событий</p>':"")+'</div></section>';
    }).join("")+'</div></div></div><div class="xc-footer"><span><i></i> Встреча <i class="xc-todo-dot"></i> Личное дело</span><span>Выберите событие, чтобы посмотреть детали</span></div></div>';
  }
  function create(day){anchor=day||(yearMonth(parse(selected))===yearMonth(parse(anchor))?selected:anchor);displayDate(anchor);eventEditor();}
  dialog.addEventListener("click",event=>{
    const b=event.target.closest("[data-calendar]");if(!b)return;
    const action=b.dataset.calendar;
    if(action==="close"){dialog.close();return;}
    if(action==="event"){openMeeting(b.dataset.id);return;}
    if(action==="create"||action==="add"){create(b.dataset.date);return;}
    if(action==="day"){anchor=b.dataset.date;displayDate(anchor);paint();return;}
    if(action==="today"){anchor=demoDay;displayDate(demoDay);}
    if(action==="month"||action==="week")mode=action;
    if(action==="prev"||action==="next"){
      const step=action==="next"?1:-1;
      if(mode==="week")anchor=shift(anchor,step*7);
      else{const d=parse(anchor);d.setDate(1);d.setMonth(d.getMonth()+step);anchor=iso(d);}
    }
    paint();
  });
  document.addEventListener("click",event=>{if(event.target.closest("[data-calendar-expand]")){anchor=yearMonth(parse(selected))===yearMonth(shownMonth)?selected:iso(shownMonth);mode="month";paint();dialog.showModal();}});
  document.addEventListener("portal-render",()=>{if(dialog.open)paint();});
})();
