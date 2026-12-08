"use strict";

window.telegramNotifications=(()=>{
  const endpoint="/api/v1/tasks/notify";
  const labels={sent:"Telegram: отправлено",queued:"Telegram: в очереди",sending:"Telegram: отправляется",unlinked:"Telegram исполнителя не подключён",failed:"Telegram: не удалось отправить",unknown:"Telegram: доставка не подтверждена",unavailable:"Telegram: сервис не настроен"};
  async function request(url,method,profile,data){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);
    try{
      const response=await fetch(url,{method,credentials:"same-origin",cache:"no-store",signal:controller.signal,headers:{"Accept":"application/json","X-Requested-With":"DNFX-Portal",...(["localhost","127.0.0.1"].includes(location.hostname)?{"X-DNFX-Demo-Profile":String(profile)}:{}),...(data?{"Content-Type":"application/json"}:{})},...(data?{body:JSON.stringify(data)}:{})});
      if(response.status===404||response.status===503)return null;
      if(!response.ok)throw new Error("Notification failed");
      return await response.json();
    }finally{clearTimeout(timeout);}
  }
  async function send(tasks,profile){
    try{
      const availability=await request("/api/v1/integrations/telegram","GET",profile);
      if(!availability||availability.available===false)return tasks.map(t=>({id:t.id,status:"unavailable"}));
      const result=await request(endpoint,"POST",profile,{tasks:tasks.map(({id,who,title,description,due})=>({id,who,title,description,due}))});
      if(!result)return tasks.map(t=>({id:t.id,status:"unavailable"}));
      let receipts=result.deliveries||[];
      for(let attempt=0;attempt<5&&receipts.some(r=>["queued","sending"].includes(r.status));attempt++){
        await new Promise(resolve=>setTimeout(resolve,2000));
        const update=await request(endpoint+"?ids="+encodeURIComponent(tasks.map(t=>t.id).join(",")),"GET",profile);
        if(!update)break;receipts=update.deliveries||receipts;
      }
      return receipts;
    }catch{return tasks.map(t=>({id:t.id,status:"unknown"}));}
  }
  return {send,label:status=>labels[status]||"Telegram: доставка не подтверждена"};
})();
