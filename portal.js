'use strict';
(()=>{
 if(location.protocol==='file:'){location.replace('https://guarapasbar.github.io/guarapas-contabilidade/');return;}
 const $=id=>document.getElementById(id),endpoint=window.PORTAL_CONFIG?.endpoint;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=cents=>(Number(cents||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const date=value=>value?value.slice(0,10).split('-').reverse().join('/'):'—';
 const states={authorized:'Autorizada',cancelled:'Cancelada',cancel_pending:'Cancelamento pendente',contingency:'Contingência',review:'Em análise'};
 const storageKey='guarapas-contabilidade-v1';let token='',tab='overview',page=1,result=null,filters=null,loading=false,exporting=false,requestVersion=0;
 try{token=sessionStorage.getItem(storageKey)||'';}catch{}
 function remember(value){token=value;try{value?sessionStorage.setItem(storageKey,value):sessionStorage.removeItem(storageKey);}catch{}}
 function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').hidden=true,5000);}
 function showLogin(message=''){remember('');result=null;$('documentsBody').replaceChildren();$('metrics').replaceChildren();$('chart').replaceChildren();$('userName').textContent='';$('syncStatus').textContent='';$('pageInfo').textContent='';$('documentCount').textContent='0';$('portalView').hidden=true;$('loginView').hidden=false;$('loginError').textContent=message;$('password').value='';}
 function showPortal(user){$('loginView').hidden=true;$('portalView').hidden=false;$('userName').textContent=user.name;$('avatar').textContent=(user.name||user.login).slice(0,1).toUpperCase();}
 async function api(action,body={},download=false){
  if(!/^https:\/\/[a-z]{20}\.supabase\.co\/functions\/v1\/contabilidade$/.test(endpoint||''))throw Error('Portal em configuração. Aguarde a liberação pela administração.');
  let response;try{response=await fetch(endpoint,{method:'POST',mode:'cors',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({...body,action}),signal:AbortSignal.timeout(action==='zip'?120000:45000)});}catch{throw Error('Não foi possível conectar ao portal. Verifique sua conexão e tente novamente.');}
  if(!response.ok){let message;try{message=(await response.json()).error;}catch{}if(response.status===401&&action!=='login')showLogin('Sua sessão terminou. Entre novamente.');throw Error(message||'Não foi possível concluir a solicitação.');}
  return download?response:response.json();
 }
 function period(kind){const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Sao_Paulo'}).format(new Date()),[year,month]=today.split('-').map(Number);let from,to;
  if(kind==='today')from=to=today;else if(kind==='previous'){from=new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,10);to=new Date(Date.UTC(year,month-1,0)).toISOString().slice(0,10);}else{from=today.slice(0,8)+'01';to=today;}
  $('from').value=from;$('to').value=to;
 }
 function currentFilters(){if(!$('from').value||!$('to').value||$('from').value>$('to').value)throw Error('Confira a data inicial e a data final.');return {from:$('from').value,to:$('to').value,query:$('query').value.trim(),state:$('state').value,environment:Number($('environment').value)};}
 function setBusy(value){loading=value;$('filterForm').querySelector('[type=submit]').disabled=value;$('refresh').disabled=value;$('previousPage').disabled=value||page<=1;$('nextPage').disabled=value||page>=(result?.pages||1);document.querySelectorAll('[data-export],#printReport').forEach(b=>b.disabled=value||exporting||!result);}
 function showError(error){$('portalError').textContent=error.message;$('portalError').hidden=false;}
 async function load(newPage=1,newFilters=null){
  const version=++requestVersion;setBusy(true);$('portalError').hidden=true;try{const selected=newFilters||filters||currentFilters();const data=await api('list',{...selected,page:newPage});if(version!==requestVersion)return;
   filters=selected;page=data.page;result=data;render();
  }catch(error){if(version===requestVersion){result=null;$('metrics').replaceChildren();$('chart').replaceChildren();$('documentsBody').innerHTML='<tr><td colspan="6" class="empty-cell">A consulta não foi concluída. Ajuste os filtros ou tente novamente.</td></tr>';$('pageInfo').textContent='';$('documentCount').textContent='—';showError(error);}}
  finally{if(version===requestVersion)setBusy(false);}
 }
 function render(){const s=result.summary;
  $('homologation').hidden=filters.environment!==2;
  $('syncStatus').textContent='Sincronizado em '+new Date(result.syncedAt).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
  const cards=[['Valor autorizado',money(s.amount),`${s.authorized} nota${s.authorized===1?' autorizada':'s autorizadas'}`,'↗','emphasis'],['Notas do período',s.documents,'Conforme os filtros da consulta','▤',''],['Notas canceladas',s.cancelled,money(s.cancelledAmount)+' em cancelamentos','↶',''],['XMLs disponíveis',s.documents-s.pending,s.pending?`${s.pending} documento(s) com XML pendente`:'Prontos para download','↓','']];
  $('metrics').innerHTML=cards.map(([label,value,note,icon,cls])=>`<article class="metric ${cls}"><span class="metric-label">${esc(label)}<span class="metric-icon" aria-hidden="true">${icon}</span></span><strong class="metric-value">${esc(value)}</strong><small>${esc(note)}</small></article>`).join('');
  const points=[],stride=Math.max(1,Math.ceil(s.daily.length/30));
  for(let i=0;i<s.daily.length;i+=stride){const days=s.daily.slice(i,i+stride);points.push({date:days[0].date,end:days.at(-1).date,total:days.reduce((sum,d)=>sum+d.total,0)});}
  $('chart').previousElementSibling.querySelector('h2').textContent=stride>1?'Valor autorizado por período':'Valor autorizado por dia';
  const max=Math.max(...points.map(x=>x.total),1);$('chart').innerHTML=points.length?points.map((d,i)=>`<div class="bar-column" title="${esc(date(d.date))}${d.end!==d.date?' a '+esc(date(d.end)):''}: ${esc(money(d.total))}"><div class="bar" style="height:${Math.max(2,d.total/max*100)}%"></div>${points.length<16||i%Math.ceil(points.length/10)===0?`<small>${esc(d.date.slice(8))}/${esc(d.date.slice(5,7))}</small>`:''}</div>`).join(''):'<p class="empty-chart">Nenhuma nota autorizada neste período.<br>Consulte outra data ou confira o ambiente selecionado.</p>';
  let printPeriod=document.getElementById('printPeriod');if(!printPeriod){printPeriod=document.createElement('p');printPeriod.id='printPeriod';printPeriod.className='print-only';$('metrics').before(printPeriod);}printPeriod.textContent=`Período: ${date(filters.from)} a ${date(filters.to)} · ${filters.environment===1?'Produção':'Homologação — sem valor fiscal'}${filters.state?' · '+states[filters.state]:''}${filters.query?' · Busca: '+filters.query:''}`;
  $('documentCount').textContent=s.documents.toLocaleString('pt-BR');
  $('documentsBody').innerHTML=result.documents.length?result.documents.map(d=>{
   let emitted=date(d.operational_day),time='Dia operacional';if(d.emitted_at&&Number.isFinite(Date.parse(d.emitted_at))){const dt=new Date(d.emitted_at);emitted=dt.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});time=dt.toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'});}
   return `<tr><td><b>#${esc(d.number??'—')}</b><small>Série ${esc(d.series??'—')}</small></td><td>${esc(emitted)}<small>${esc(time)}</small></td><td><b>${esc(d.consumer_name||'Consumidor não identificado')}</b><small>${d.reference?'Comanda '+esc(d.reference):'Sem comanda vinculada'}</small></td><td><span class="badge ${Object.hasOwn(states,d.state)?d.state:''}">${esc(states[d.state]||d.state)}</span></td><td class="number"><b>${esc(money(d.total))}</b></td><td class="number">${d.has_xml?`<button class="xml-button" data-xml="${esc(d.id)}">↓ XML</button>`:'<small>XML pendente</small>'}</td></tr>`;}).join(''):`<tr><td colspan="6" class="empty-cell"><b>Nenhuma nota encontrada</b>Experimente outro período, situação ou nome.${filters.environment===1?' As notas de teste ficam em Homologação.':''}</td></tr>`;
  $('pageInfo').textContent=`${s.documents} nota(s) · Página ${page} de ${result.pages}`;
 }
 function changeTab(next){tab=next;const titles={overview:['Visão geral','Acompanhe as notas emitidas e organize os documentos do período.'],documents:['Notas fiscais','Consulte os documentos por data, cliente ou situação e baixe os XMLs originais.'],reports:['Relatórios','Reúna os arquivos e os dados necessários para o fechamento contábil.']};
  $('pageTitle').textContent=titles[tab][0];$('breadcrumb').textContent=titles[tab][0];$('pageDescription').textContent=titles[tab][1];$('overviewSection').hidden=tab!=='overview';$('reportsSection').hidden=tab!=='reports';document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false');});
 }
 async function download(action,id){if(exporting||loading)return;exporting=true;setBusy(loading);try{if(!filters&&action!=='xml')throw Error('Consulte um período primeiro.');toast(action==='zip'?'Preparando os XMLs e eventos fiscais…':'Preparando seu arquivo…');const response=await api(action,action==='xml'?{id}:filters,true),blob=await response.blob();
   const filename=/filename="([^"]+)"/.exec(response.headers.get('Content-Disposition')||'')?.[1]||`guarapas.${action}`;const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);toast('Arquivo pronto. Confira os downloads do navegador.');
  }catch(error){showError(error);}finally{exporting=false;setBusy(loading);}}
 $('showPassword').onclick=()=>{const show=$('password').type==='password';$('password').type=show?'text':'password';$('showPassword').textContent=show?'Ocultar':'Mostrar';$('showPassword').setAttribute('aria-label',show?'Ocultar senha':'Mostrar senha');};
 $('loginForm').onsubmit=async event=>{event.preventDefault();$('loginButton').disabled=true;$('loginError').textContent='';try{remember('');const r=await api('login',{login:$('login').value,password:$('password').value});remember(r.token);$('password').value='';showPortal(r.user);await load(1,currentFilters());}catch(error){$('loginError').textContent=error.message;}finally{$('loginButton').disabled=false;}};
 $('logout').onclick=async()=>{++requestVersion;try{await api('logout');}catch{}showLogin();};
 $('filterForm').onsubmit=event=>{event.preventDefault();try{load(1,currentFilters());}catch(error){showError(error);}};
 $('refresh').onclick=()=>load(page);$('previousPage').onclick=()=>load(page-1);$('nextPage').onclick=()=>load(page+1);
 document.addEventListener('click',event=>{const b=event.target.closest('button');if(!b)return;if(b.dataset.tab)changeTab(b.dataset.tab);if(b.dataset.export)download(b.dataset.export);if(b.dataset.xml)download('xml',b.dataset.xml);if(b.dataset.period){period(b.dataset.period);load(1,currentFilters());}});
 $('printReport').onclick=()=>{if(!result)return;if(result.pages>1){toast('Para imprimir toda a relação, reduza o período a até 50 notas ou exporte o CSV completo.');return;}const prior=document.title;document.title=`Guarapas · Notas de ${date(filters.from)} a ${date(filters.to)}`;window.print();document.title=prior;};
 period('month');setBusy(false);
 if(token){$('loginButton').disabled=true;api('session').then(r=>{showPortal(r.user);return load(1,currentFilters());}).catch(error=>showLogin(error.message)).finally(()=>$('loginButton').disabled=false);}
})();
