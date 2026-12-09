"use strict";
window.vacationLifecycle=(()=>{
  function invalidate(data,id,reason,now){
    for(const mail of data.approvalMail||[])if(mail.leaveId===id&&!mail.invalidatedAt){mail.invalidatedAt=now;mail.invalidatedReason=reason;mail.read=true;}
  }
  function transition(data,id,who,action,now){
    const leave=(data.leaves||[]).find(l=>l.id===id);
    if(!leave||leave.who!==who)throw Error("Изменить заявку может только её автор.");
    if(action==="restore"){
      if(!leave.deletedAt)throw Error("Заявка не удалена.");
      if(data.leaves.some(l=>!l.deletedAt&&l.id!==id&&l.who===who&&l.start<=leave.end&&l.end>=leave.start))throw Error("На эти даты уже запланирован другой отпуск.");
      delete leave.deletedAt;leave.status="withdrawn";
    }else{
      if(leave.deletedAt)throw Error("Заявка уже удалена.");
      if(leave.status==="approved")throw Error("Согласованный отпуск недоступен для этого действия.");
      if(action==="withdraw"){
        if(leave.status!=="pending")throw Error("Заявка уже снята с согласования.");
        leave.status="withdrawn";
      }else if(action==="delete"){leave.deletedAt=now;leave.status="withdrawn";}
      else throw Error("Неизвестное действие.");
      invalidate(data,id,action==="withdraw"?"Заявка отозвана":"Заявка удалена",now);
    }
    (leave.history??=[]).push({date:now.slice(0,10),text:{withdraw:"Автор отозвал заявку с согласования. Период сохранён как черновик.",delete:"Автор удалил заявку и период из графика.",restore:"Автор восстановил период как черновик. Требуется повторная отправка на согласование."}[action]});
    return leave;
  }
  const canApprove=(leave,who,manager=2)=>!!leave&&!leave.deletedAt&&leave.status==="pending"&&leave.who!==who&&who===(leave.approver??manager);
  return {transition,invalidate,canApprove};
})();
