"use strict";

const officeBooking = (() => {
  const offices = [
    {id:"moscow7",name:"Москва · 7-й этаж",zones:[{id:"main",name:"Основной опенспейс",rows:8,cols:5},{id:"small",name:"Малый опенспейс",rows:3,cols:4}],
      rooms:[["captain","Кают-компания",8],["chill","Чилаут",4],["kelly","Келья",2]]},
    {id:"moscow9",name:"Москва · 9-й этаж",zones:[{id:"open9",name:"Опенспейс-9",rows:4,cols:2}],
      rooms:[["council","Большой совет",12],["talk","Малый заговор",4]]},
    {id:"yaroslavl",name:"Ярославский офис",zones:[{id:"opening",name:"Открытие",rows:4,cols:4}],
      rooms:[["lounge","Lounge",6],["galley","Galley",8]]}
  ];
  const panel=document.createElement("dialog");
  panel.id="officeBooking";
  panel.setAttribute("aria-labelledby","officeTitle");
  document.body.append(panel);
  let date, officeId, zoneId, kind, seat, tab, targetForm, start, end;
  const records=()=>state.officeBookings || [];
  const office=()=>offices.find(o=>o.id===officeId);
  const zone=()=>office().zones.find(z=>z.id===zoneId);
  const options=(items,value)=>items.map(([id,name])=>'<option value="'+esc(id)+'" '+(id===value?"selected":"")+'>'+esc(name)+'</option>').join("");
  const names=o=>Object.fromEntries(o.rooms.map(([id,name])=>[id,name]));
  const label=b=> {
    const o=offices.find(x=>x.id===b.office);
    return o.name+" · "+(b.kind==="room"?names(o)[b.seat]:b.seat);
  };
  function demoOccupant(place,day,type) {
    if(type==="room") return null;
    const hash=[...day+officeId+zoneId+place].reduce((n,c)=>n+c.charCodeAt(0),0);
    return hash%7===0 ? hash%people.length : null;
  }
  function occupied(place,day=date,type=kind,from=start,to=end) {
    const saved=records().find(b=>b.date===day && b.office===officeId && b.zone===(type==="room"?"rooms":zoneId) && b.kind===type && b.seat===place &&
      (type==="desk" || b.start<to && b.end>from));
    if(saved) return {who:saved.who,record:saved};
    const who=demoOccupant(place,day,type);
    return who===null?null:{who};
  }
  function open(form=null) {
    targetForm=form;
    date=form?.elements.date.value || selected;
    kind=form?"room":"desk";
    start=form?.elements.start.value || "09:00";
    end=form?.elements.end.value || "18:00";
    const ownNext=records().find(b=>b.who===state.active && b.date===date && b.kind==="desk");
    officeId=ownNext?.office || offices[0].id;
    zoneId=ownNext?.zone || office().zones[0].id;
    seat=null;tab="plan";
    if(dayCard.matches(":popover-open")) dayCard.hidePopover();
    paint();panel.showModal();
  }
  function paint() {
    panel.innerHTML='<div class="office-shell"><header class="office-heading"><div><h2 id="officeTitle">Место в офисе</h2><p>Демонстрационная схема · '+esc(people[state.active][0])+'</p></div><button class="round" data-office="close" aria-label="Закрыть бронирование">×</button></header>'+
      '<nav class="office-tabs"><button data-office="plan" aria-pressed="'+(tab==="plan")+'">План офиса</button><button data-office="mine" aria-pressed="'+(tab==="mine")+'">Мои бронирования</button></nav>'+
      (tab==="mine"?myBookings():'<div class="office-body"><aside class="office-sidebar">'+
      '<label>Дата<input id="officeDate" type="date" value="'+date+'" required></label>'+
      '<label>Офис<select id="officeLocation">'+options(offices.map(o=>[o.id,o.name]),officeId)+'</select></label>'+
      '<label>Что бронируем<select id="officeKind" '+(targetForm?"disabled":"")+'>'+options([["desk","Рабочее место"],["room","Переговорная"]],kind)+'</select></label>'+
      (kind==="desk"?'<label>Зона<select id="officeZone">'+options(office().zones.map(z=>[z.id,z.name]),zoneId)+'</select></label>':
      '<div class="event-times"><label>С<input id="officeStart" type="time" value="'+start+'"></label><label>До<input id="officeEnd" type="time" value="'+end+'"></label></div>')+
      '<div class="office-legend"><span><i class="office-dot free"></i>Свободно</span><span><i class="office-dot busy"></i>Занято</span><span><i class="office-dot mine"></i>Ваше место</span></div>'+
      '<p class="detail">Выберите '+(kind==="desk"?"стол на плане. Рабочее место бронируется на весь день.":"переговорную на нужное время.")+'</p>'+
      '<div class="office-selected" id="officeSelection"></div></aside><section class="office-plan"><div class="office-plan-heading"><h3>'+esc(office().name)+'</h3><span>'+short(date)+'</span></div>'+
      (kind==="desk"?deskPlan():roomPlan())+'</section></div>')+
      '<div class="office-status" role="status" id="officeStatus"></div></div>';
    paintSelection();
  }
  // Coordinates follow the office screenshots, in pixels on each reference plan.
  function deskLayout() {
    if(officeId==="moscow9") {
      return {id:"ninth",width:270,height:472,desks:[47,133,221,308].flatMap((y,row)=>[
        {id:"M"+(row+1),x:70,y,w:48,h:82,chair:"left"},
        {id:"N"+(row+1),x:125,y,w:48,h:82,chair:"right"}
      ]),fixtures:[{type:"entry",x:26,y:420,w:90,h:30,text:"Вход ↑"}]};
    }
    if(officeId==="yaroslavl") {
      const desks=[{id:"Z1",x:66,y:44,w:44,h:78,chair:"left"}];
      for(const [id,x,y] of [["A1",90,263],["A3",140,263],["A2",90,352],["A4",140,352]]) {
        desks.push({id,x,y,w:44,h:78,chair:id==="A3"||id==="A4"?"right":"left"});
      }
      for(const [letter,x] of [["B",343],["C",404],["D",576],["E",637],["F",820]]) {
        for(let row=letter==="F"?1:0;row<3;row++)desks.push({id:letter+(row+1),x,y:155+row*100,w:44,h:78,chair:letter==="B"||letter==="D"||letter==="F"?"left":"right"});
      }
      return {id:"yaroslavl",width:920,height:476,desks,fixtures:[
        {type:"wall",x:0,y:0,w:22,h:476},{type:"wall",x:0,y:138,w:216,h:8},
        {type:"wall",x:266,y:138,w:8,h:318},
        {type:"wall",x:742,y:138,w:8,h:318},
        ...[266,504,742].map(x=>({type:"column",x,y:110,w:36,h:36})),
        {type:"door",x:216,y:94,w:45,h:52},
        ...[50,267,516,761].map(x=>({type:"window",x,y:456,w:138,h:14})),
        {type:"entry",x:184,y:108,w:70,h:24,text:"Вход"}
      ]};
    }
    if(zoneId==="main") {
      const desks=[];
      const ys=[62,112,240,290,418,468,596,646];
      for(let row=0;row<8;row++)for(let col=0;col<5;col++) {
        if(row===4&&col===2)continue;
        desks.push({id:String.fromCharCode(65+row)+(col+1),x:[14,100,186,315,389][col],y:ys[row],
          w:col===2&&row>=5?84:[84,84,72,72,72][col],h:43,chair:row%2?"bottom":"top"});
      }
      return {id:"seventh",width:540,height:735,desks,fixtures:[
        {type:"window",x:0,y:0,w:11,h:735},
        {type:"pillar",x:186,y:418,w:72,h:43},
        ...["A","B","C","D","E","F","G","H"].map((text,row)=>({type:"row-label",x:464,y:ys[row],w:24,h:43,text})),
        {type:"entry",x:462,y:540,w:72,h:28,text:"Вход ↑"}
      ],note:"На исходном скриншоте нижний край ряда H обрезан."};
    }
    const z=zone();
    const desks=[];
    for(let row=0;row<z.rows;row++)for(let col=0;col<z.cols;col++)desks.push({
      id:String.fromCharCode(65+row)+(col+1),x:24+col*108,y:48+row*104,w:84,h:64,chair:"top"
    });
    return {id:"unverified",width:460,height:400,desks,fixtures:[],
      note:"Условная расстановка. Для зоны «"+z.name+"» исходный план пока не предоставлен."};
  }
  function deskPlan() {
    const layout=deskLayout();
    const chairs=layout.desks.map(({id,x,y,w,h,chair})=>{
      const booking=occupied(id),mine=booking?.record?.who===state.active;
      return '<button class="office-desk chair-'+chair+' '+(mine?"mine":booking?"busy":"free")+(seat===id?" chosen":"")+
        '" style="left:'+x/layout.width*100+'%;top:'+y/layout.height*100+'%;width:'+w/layout.width*100+'%;height:'+h/layout.height*100+
        '%" data-seat="'+id+'" aria-pressed="'+(seat===id)+'" aria-label="Место '+id+' · '+(mine?"ваша бронь":booking?"занято":"свободно")+
        '"><span class="office-chair"></span><b>'+id+'</b>'+
        (booking?'<small>'+esc(people[booking.who][2])+'</small>':'')+'</button>';
    }).join("");
    const fixtures=layout.fixtures.map(f=>'<div aria-hidden="true" class="office-fixture '+f.type+
      '" style="left:'+f.x/layout.width*100+'%;top:'+f.y/layout.height*100+'%;width:'+f.w/layout.width*100+'%;height:'+f.h/layout.height*100+
      '%">'+esc(f.text||"")+'</div>').join("");
    return '<div class="office-floor reference-floor"><h4>'+esc(zone().name)+'</h4><div class="office-map-scroll"><div class="office-map map-'+layout.id+
      '" style="--map-ratio:'+layout.width+'/'+layout.height+';--map-width:'+layout.width+'px">'+fixtures+chairs+'</div></div>'+
      (layout.note?'<p class="office-map-note detail">'+esc(layout.note)+'</p>':'')+'</div>';
  }
  function roomPlan() {
    return '<div class="office-rooms">'+office().rooms.map(([id,name,capacity])=>{
      const b=occupied(id);
      return '<button class="office-room '+(b?"busy":"free")+(seat===id?" chosen":"")+'" data-seat="'+id+'" aria-pressed="'+(seat===id)+'"><span class="office-room-table">◯</span><b>'+esc(name)+'</b><small>До '+capacity+' человек · '+(b?"Занято":"Свободно")+'</small></button>';
    }).join("")+'</div>';
  }
  function paintSelection() {
    const node=panel.querySelector("#officeSelection");if(!node) return;
    if(!seat) {node.innerHTML='<p class="detail">Место пока не выбрано</p>';return;}
    const b=occupied(seat);
    node.innerHTML='<h3>'+esc(kind==="room"?names(office())[seat]:"Место "+seat)+'</h3><p>'+fullDateLabel(date)+(kind==="room"?" · "+start+"–"+end:" · весь день")+'</p>'+
      (b?'<p>'+esc(b.record?.who===state.active?"Вы уже забронировали это место": "Занято · "+people[b.who][0])+'</p>':
      '<button class="primary" data-office="confirm">'+(targetForm?"Выбрать для встречи":"Забронировать")+'</button>');
  }
  const fullDateLabel=d=>format(d,{day:"numeric",month:"long",year:"numeric"});
  function myBookings() {
    const mine=records().filter(b=>b.who===state.active).sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start));
    return '<div class="office-bookings">'+(mine.map(b=>'<div class="office-booking"><div><b>'+esc(label(b))+'</b><small>'+fullDateLabel(b.date)+' · '+
      (b.kind==="desk"?"Весь день":b.start+"–"+b.end)+'</small></div><button class="link" data-cancel-booking="'+b.id+'">Отменить бронь</button></div>').join("")||empty("У вас пока нет бронирований."))+'</div>';
  }
  function problem(b) {
    if(!b.date || !b.start || !b.end || b.end<=b.start) return "Проверьте дату и время.";
    if(occupied(b.seat,b.date,b.kind,b.start,b.end)) return "Место уже занято. Выберите другое.";
    if(b.kind==="desk" && records().some(x=>x.kind==="desk" && x.who===state.active && x.date===b.date)) return "На этот день у вас уже есть рабочее место. Изменить его можно через «Мои бронирования».";
    return "";
  }
  function currentBooking() {
    return {id:uid(),who:state.active,date,office:officeId,zone:kind==="desk"?zoneId:"rooms",kind,seat,start:kind==="desk"?"00:00":start,end:kind==="desk"?"24:00":end};
  }
  panel.addEventListener("change",e=>{
    switch(e.target.id) {
      case "officeDate": if(!e.target.value)return;date=e.target.value;break;
      case "officeLocation": officeId=e.target.value;zoneId=office().zones[0].id;break;
      case "officeZone": zoneId=e.target.value;break;
      case "officeKind": kind=e.target.value;break;
      case "officeStart": start=e.target.value;break;
      case "officeEnd": end=e.target.value;break;
      default:return;
    }
    seat=null;paint();
  });
  panel.addEventListener("click",e=>{
    const seatButton=e.target.closest("[data-seat]");
    if(seatButton){seat=seatButton.dataset.seat;paint();return;}
    const cancel=e.target.closest("[data-cancel-booking]");
    if(cancel) {
      const b=records().find(x=>x.id===cancel.dataset.cancelBooking && x.who===state.active);if(!b)return;
      state.officeBookings=records().filter(x=>x.id!==b.id);
      for(const meeting of state.events||[]) if(meeting.officeBookingId===b.id) {meeting.officeBookingId=null;meeting.officeLocation=null;}
      save();paint();$("officeStatus").textContent="Бронь отменена.";return;
    }
    const action=e.target.closest("[data-office]")?.dataset.office;
    if(action==="close"){panel.close();return;}
    if(action==="mine"||action==="plan"){tab=action;seat=null;paint();return;}
    if(action!=="confirm"||!seat)return;
    const b=currentBooking(),error=problem(b);
    if(error){$("officeStatus").textContent=error;return;}
    if(targetForm) {
      targetForm.elements.date.value=date;
      targetForm.elements.start.value=start;targetForm.elements.end.value=end;
      targetForm.elements.roomOffice.value=officeId;targetForm.elements.roomSeat.value=seat;
      targetForm.querySelector("#eventOfficeChoice").textContent=label(b)+" · "+fullDateLabel(date)+" · "+start+"–"+end;
      panel.close();return;
    }
    (state.officeBookings ??= []).push(b);save();paint();
    $("officeStatus").textContent="Забронировано · "+label(b);
  });
  function reserveForEvent(d,eventId,participants) {
    if(d.kind!=="meeting" || d.format!=="office")return {};
    const o=offices.find(x=>x.id===d.roomOffice);
    if(!o || !o.rooms.some(([id])=>id===d.roomSeat))return {error:"Выберите переговорную."};
    const capacity=o.rooms.find(([id])=>id===d.roomSeat)[2];
    if(new Set([state.active,...participants]).size>capacity)return {error:"В переговорной недостаточно мест для выбранных участников."};
    const b={id:uid(),who:state.active,kind:"room",office:o.id,zone:"rooms",seat:d.roomSeat,date:d.date,start:d.start,end:d.end,eventId};
    if(records().some(x=>x.date===b.date && x.office===b.office && x.kind==="room" && x.seat===b.seat && x.start<b.end && x.end>b.start))
      return {error:"Переговорная занята на это время. Выберите другую."};
    (state.officeBookings ??= []).push(b);
    return {officeBookingId:b.id,officeLocation:label(b)};
  }
  function updateSummary() {
    const html=records().filter(b=>b.who===state.active && b.date===selected).map(b=>'<button class="office-day-booking" data-office-open>Ваше '+(b.kind==="desk"?"место":"бронирование")+' · '+esc(label(b))+'</button>').join("");
    for(const id of ["agendaOffice","dayOffice"]) if($(id)) $(id).innerHTML=html;
  }
  document.addEventListener("click",e=>{
    if(e.target.closest("[data-office-open]"))open();
    if(e.target.closest("#eventOfficeButton"))open(e.target.closest("form"));
  });
  document.addEventListener("portal-render",updateSummary);
  document.addEventListener("portal-agenda",updateSummary);
  document.addEventListener("portal-day",updateSummary);
  panel.addEventListener("close",()=>{targetForm=null;});
  updateSummary();
  return {open,reserveForEvent};
})();
