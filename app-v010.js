(() => { 'use strict';
const $=id=>document.getElementById(id), money=n=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(n/100), cents=n=>Math.round(Number(n)*100);
const db=window.supabase?.createClient(BC27_CONFIG.url,BC27_CONFIG.key,{auth:{storageKey:'bc27-test-auth-v1'}}); let rows=[], cats=new Map(), settings=null, savings=null, cashCount=null, user=null, epoch=0;
function status(s){$('status').textContent=s;} function node(tag,text,cls){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;}
for(let i=1;i<=12;i++){const o=node('option',new Intl.DateTimeFormat('it-IT',{month:'long'}).format(new Date(2027,i-1,1)));o.value=String(i).padStart(2,'0');$('month').append(o);}
async function all(table,fields,year){let out=[];for(let start=0;;start+=500){let q=db.from(table).select(fields).eq('user_id',user.id);if(year)q=q.eq('exercise_year',2027);const {data,error}=await q.order('id').range(start,start+499);if(error)throw error;out.push(...data);if(data.length<500)return out;}}
function render(){const month='2027-'+$('month').value, active=rows.filter(r=>!r.voided_at), selected=active.filter(r=>r.movement_date.startsWith(month));const sum=(rs,p)=>rs.filter(p).reduce((a,r)=>a+cents(r.amount),0);const signed=r=>r.movement_type==='Uscita'?-cents(r.amount):cents(r.amount);const bank=active.filter(r=>r.payment_method==='Banca').reduce((a,r)=>a+signed(r),0);const cash=cents(settings.opening_cash_balance)+active.filter(r=>r.payment_method==='Contanti'&&r.movement_type!=='Saldo iniziale').reduce((a,r)=>a+signed(r),0);const net=cl=>sum(selected,r=>r.classification===cl&&r.movement_type==='Uscita')-sum(selected,r=>r.classification==='Rimborso'&&(r.refund_of_id?rows.find(x=>x.id===r.refund_of_id)?.classification===cl:cl==='Uscita ordinaria'));const cards=[['Saldo bancario registrato',money(bank)],['Contanti teorici',money(cash)],['Risparmio attuale',savings===null?'Non disponibile':money(savings)],['Spese ordinarie nette del mese',money(net('Uscita ordinaria'))],['Imposte del mese',money(net('Fiscale'))],['Spese straordinarie del mese',money(net('Straordinaria'))],['Movimenti registrati',String(rows.length)],['Annullati',String(rows.length-active.length)]];$('cards').replaceChildren(...cards.map(([label,value],i)=>{const a=node('article','','stat-card'+(i===0?' stat-balance':''));const v=node('strong',value);if(label==='Risparmio attuale'&&savings!==null)v.style.color=savings<0?'#b42318':'#18794e';a.append(node('span',label,'stat-label'),v);if(label==='Contanti teorici'){a.append(node('p',cashCount===null?'Conteggio non disponibile':cashCount===false?'Nessun conteggio':'Ultimo conteggio: '+cashCount.count_date.split('-').reverse().join('/')+' · '+money(cents(cashCount.physical_balance)),'small-note'));if(cashCount)a.append(node('p','Differenza al conteggio: '+money(cents(cashCount.difference)),'small-note'));const b=node('button','Registra conteggio','text-button');b.type='button';b.onclick=()=>{$('cashPanel').hidden=false;$('cashDate').focus();};a.append(b);}return a;}));const q=$('search').value.toLowerCase();const visible=rows.filter(r=>r.movement_date.startsWith(month)&&[r.concept,cats.get(r.category_id),r.classification,r.notes].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.movement_date.localeCompare(a.movement_date)||Number(b.entry_sequence)-Number(a.entry_sequence));$('movements').replaceChildren(...visible.map(r=>{const a=node('article','','movement-item'),m=node('div','','movement-main');m.append(node('div',r.concept,'movement-title'),node('div',[r.movement_date,cats.get(r.category_id),r.payment_method,r.classification,r.voided_at?'Annullato':r.movement_type].filter(Boolean).join(' · '),'movement-meta'));a.append(m,node('strong',money(signed(r)),'movement-amount'));if(r.classification==='Rimborso')m.append(node('div',r.refund_of_id?'Rimborso di: '+(rows.find(x=>x.id===r.refund_of_id)?.concept||'movimento non disponibile'):'Rimborso non collegato','movement-meta'));if(r.voided_at&&r.void_reason)m.append(node('div','Motivo: '+r.void_reason,'movement-meta'));if(canVoid(r)){const v=node('button',r.classification==='Trasferimento'?'Annulla prelievo':'Annulla movimento','text-button');v.type='button';v.onclick=()=>beginVoid(r);a.append(v);}if(canEdit(r)){const b=node('button','Modifica','text-button');b.type='button';b.onclick=()=>beginEdit(r);a.append(b);}return a;}));if(!visible.length)$('movements').append(node('p','Nessun movimento','small-note'));const totals=new Map();for(const r of selected){if(r.movement_type==='Saldo iniziale')continue;totals.set(r.classification,(totals.get(r.classification)||0)+signed(r));}$('classes').replaceChildren(...Array.from(totals,([k,v])=>node('p',k+': '+money(v))));}
async function load(){const token=++epoch;status('Aggiornamento…');$('refresh').disabled=true;try{const [m,c,s,d,k]=await Promise.all([all('bilancio_movements_v2','id,movement_date,entry_sequence,concept,category_id,movement_type,amount,payment_method,classification,notes,voided_at,updated_at,refund_of_id,void_reason,transfer_group_id',true),all('bilancio_categories_v2','id,category_name,active',false),db.from('bilancio_settings_v2').select('opening_cash_balance').eq('user_id',user.id).eq('exercise_year',2027).single(),db.from('bilancio_v2_dashboard').select('exercise_year,monthly_savings').single(),db.from('bilancio_cash_counts_v2').select('count_date,physical_balance,difference').eq('user_id',user.id).eq('exercise_year',2027).order('count_date',{ascending:false}).order('counted_at',{ascending:false}).order('id',{ascending:false}).limit(1)]);if(s.error)throw s.error;if(token!==epoch)return;rows=m;cats=new Map(c.map(r=>[r.id,r.category_name]));settings=s.data;cashCount=k.error?null:k.data[0]||false;savings=!d.error&&d.data?.exercise_year===2027&&d.data.monthly_savings!=null?cents(d.data.monthly_savings):null;fillCategories(c);refundOptions();render();status('Dati di prova aggiornati · '+new Date().toLocaleTimeString('it-IT'));}catch(e){if(token===epoch){status('Aggiornamento non riuscito: '+e.message);}}finally{$('refresh').disabled=false;}}
function session(u){epoch++;user=u;rows=[];settings=null;savings=null;cashCount=null;$('cashPanel').hidden=true;resetEdit();$('cards').replaceChildren();$('movements').replaceChildren();$('classes').replaceChildren();$('auth').hidden=!!u;$('app').hidden=!u;if(u){$('account').textContent=u.email;load();}else status('Accedi con il tuo account BC27.');}
$('login').addEventListener('submit',async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;$('password').value='';session(data.user);}catch(e){status(e.message==='Invalid login credentials'?'Email o password non corretta.':e.message);}finally{button.disabled=false;}});$('logout').onclick=async()=>{const {error}=await db.auth.signOut();if(error)status(error.message);else {closeVoid();session(null);}};$('refresh').onclick=load;$('month').onchange=$('search').oninput=()=>{if(settings)render();};if(!db){status('Libreria Supabase non disponibile.');return;}
let pending=null, saving=false, editing=null, voidPending=null, voidTarget=null, transferPending=null;
function uuid(){const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;return Array.from(b,x=>x.toString(16).padStart(2,'0')).join('').replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');}
const clientId=uuid();
function canEdit(r){return !r.voided_at&&['Uscita ordinaria','Straordinaria','Fiscale','Entrata ordinaria','Entrata straordinaria','Interesse attivo','Rettifica cassa','Esclusa','Rimborso'].includes(r.classification);}
function resetEdit(){editing=null;$('newMovement').reset();$('refundOrigin').value='';fillClasses();$('formTitle').textContent='Nuovo movimento';$('cancelEdit').hidden=true;$('saveMovement').textContent='Registra movimento';}
function beginEdit(r){if(pending||saving||transferPending||voidTarget||voidPending||!canEdit(r))return;if(![...$('newCategory').options].some(o=>o.value===(r.category_id||''))){status('Categoria non attiva: modifica non disponibile.');return;}editing={...r};$('newDate').value=r.movement_date;$('newConcept').value=r.concept;$('newAmount').value=String(r.amount);$('newType').value=r.movement_type;$('newPayment').value=r.payment_method;fillClasses();$('newClass').value=r.classification;categoryRule();$('newCategory').value=r.category_id||'';refundOptions(r.refund_of_id||'');$('newNotes').value=r.notes||'';$('formTitle').textContent='Modifica movimento';$('saveMovement').textContent='Salva modifica';$('cancelEdit').hidden=false;$('newDate').focus();$('formTitle').scrollIntoView();}
$('cancelEdit').onclick=()=>{if(!pending&&!saving)resetEdit();};

function fillCategories(c){
 const select=$('newCategory'), old=select.value;
 select.replaceChildren(node('option','Seleziona categoria'));
 select.options[0].value='';
 for(const r of c.filter(r=>r.active).sort((a,b)=>a.category_name.localeCompare(b.category_name,'it'))){const o=node('option',r.category_name);o.value=r.id;select.append(o);}
 if([...select.options].some(o=>o.value===old))select.value=old;
}
function fillClasses(){
 const s=$('newClass'), old=s.value, cash=$('newPayment').value==='Contanti', income=$('newType').value==='Entrata';
 const options=income?(cash?['Entrata straordinaria']:['Entrata ordinaria','Entrata straordinaria','Interesse attivo']):['Uscita ordinaria','Straordinaria','Fiscale'];
 if(income)options.push('Rimborso');options.push('Esclusa');if(cash)options.push('Rettifica cassa');
 s.replaceChildren(...options.map(v=>{const o=node('option',v);o.value=v;return o;}));
 if(options.includes(old))s.value=old;
 categoryRule();
}
function remaining(r){return cents(r.amount)-rows.filter(x=>!x.voided_at&&x.refund_of_id===r.id&&x.id!==editing?.id).reduce((a,x)=>a+cents(x.amount),0);}
function refundOptions(preferred){const s=$('refundOrigin'),old=preferred??s.value,show=$('newClass').value==='Rimborso';$('refundField').hidden=!show;s.replaceChildren(node('option','Non collegato'));s.options[0].value='';if(!show){if(old){const o=node('option','Collegamento precedente');o.value=old;s.append(o);s.value=old;}return;}for(const r of rows.filter(r=>!r.voided_at&&r.movement_type==='Uscita'&&['Uscita ordinaria','Straordinaria','Fiscale'].includes(r.classification)&&r.category_id===$('newCategory').value&&remaining(r)>0)){const o=node('option',r.movement_date+' · '+r.concept+' · residuo '+money(remaining(r)));o.value=r.id;s.append(o);}if([...s.options].some(o=>o.value===old))s.value=old;else if(old){const o=node('option','Collegamento non disponibile: selezionare nuovamente');o.value=old;s.append(o);s.value=old;}}
function categoryRule(){const optional=['Esclusa','Rettifica cassa'].includes($('newClass').value);$('newCategory').required=!optional;refundOptions();}
$('newClass').onchange=categoryRule;$('newCategory').onchange=()=>refundOptions();
$('newType').onchange=$('newPayment').onchange=fillClasses;
fillClasses();
$('newMovement').onsubmit=async e=>{
 e.preventDefault();if(saving||transferPending||voidTarget||voidPending||!user||!settings)return;
 const f=e.target,b=$('saveMovement'), date=$('newDate').value, concept=$('newConcept').value.trim(), amount=$('newAmount').value.trim().replace(',','.'), type=$('newType').value;
 if(!pending){
 if(!/^2027-\d{2}-\d{2}$/.test(date)||!concept||!/^\d{1,10}(\.\d{1,2})?$/.test(amount)||Number(amount)<=0||(!$('newCategory').value&&!['Esclusa','Rettifica cassa'].includes($('newClass').value))){status('Controlla data, descrizione, categoria e importo.');return;}
 const refundId=$('newClass').value==='Rimborso'?$('refundOrigin').value:null;
 if(editing?.refund_of_id&&!refundId&&!window.confirm('Confermi la rimozione del collegamento alla spesa originaria?'))return;
 if(refundId){const origin=rows.find(r=>r.id===refundId);if(!origin||origin.voided_at||origin.category_id!==$('newCategory').value||!['Uscita ordinaria','Straordinaria','Fiscale'].includes(origin.classification)||origin.movement_type!=='Uscita'||cents(amount)>remaining(origin)){status('Collegamento non valido o importo superiore al residuo rimborsabile.');return;}}
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const hex=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');const id=hex.replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');
 if(['Esclusa','Rettifica cassa'].includes($('newClass').value)&&!window.confirm('Confermi '+$('newClass').value+'? Il movimento modifica il saldo ma non le spese ordinarie.'))return;
 pending={owner:user.id,payload:{p_movement_id:id,p_exercise_year:2027,p_movement_date:date,p_concept:concept,p_category_id:$('newCategory').value||null,p_movement_type:type,p_amount:Number(amount),p_payment_method:$('newPayment').value,p_classification:$('newClass').value,p_notes:$('newNotes').value.trim()||null,p_refund_of_id:refundId||null}};
 }
 if(editing&&!pending.rpc){pending.rpc='bilancio_v2_sync_update_movement';pending.payload.p_movement_id=editing.id;delete pending.payload.p_exercise_year;pending.payload.p_request_id=uuid();pending.payload.p_client_id=clientId;pending.payload.p_expected_updated_at=editing.updated_at;}
 if(pending.owner!==user.id){status('Operazione sospesa: account diverso.');return;}
 saving=true;b.disabled=true;$('logout').disabled=true;$('refresh').disabled=true;
 for(const el of f.querySelectorAll('input,select,textarea'))el.disabled=true;
 try{
 const {data,error}=await db.rpc(pending.rpc||'bilancio_v2_sync_upsert_movement',pending.payload);
 if(error){
 if(error.code==='P0001'||/^22[A-Z0-9]{3}$/.test(error.code||'')||/^23[A-Z0-9]{3}$/.test(error.code||'')){
 pending=null;if(editing&&/Conflitto|non trovato o annullato/i.test(error.message)){resetEdit();await load();status('Modifica non eseguita: '+error.message+'. Seleziona nuovamente il movimento aggiornato.');}else status('Movimento rifiutato: '+error.message+'. Correggi i campi e riprova.');return;
 }
 throw error;
 }
 if(pending.rpc?!(data?.movement_id===pending.payload.p_movement_id&&data.updated===true):!(data?.id===pending.payload.p_movement_id&&(data.inserted||data.already_present)))throw Error('Conferma server non riconosciuta');
 const month=pending.payload.p_movement_date.slice(5,7);const wasEdit=!!editing;pending=null;resetEdit();$('month').value=month;$('search').value='';await load();status((wasEdit?'Modifica registrata. ':'Movimento registrato. ')+$('status').textContent);
 }catch(err){status('Registrazione non confermata: '+err.message+'. Premi Riprova per inviare lo stesso movimento.');}
 finally{saving=false;b.disabled=false;$('logout').disabled=!!pending;$('refresh').disabled=false;b.textContent=pending?'Riprova operazione':editing?'Salva modifica':'Registra movimento';$('cancelEdit').disabled=!!pending;for(const el of f.querySelectorAll('input,select,textarea'))el.disabled=!!pending;}
};

function canVoid(r){return !r.voided_at&&(canEdit(r)||(r.classification==='Trasferimento'&&r.payment_method==='Banca'&&r.transfer_group_id&&rows.filter(x=>x.transfer_group_id===r.transfer_group_id&&!x.voided_at).length===2));}
function beginVoid(r){
 if(pending||saving||editing||transferPending||voidTarget||voidPending||!canVoid(r))return;
 voidTarget={...r};$('voidPanel').hidden=false;$('voidSummary').textContent=r.concept+' · '+r.movement_date+' · '+money(cents(r.amount))+' · '+r.payment_method+(r.classification==='Trasferimento'?' · Entrambe le registrazioni saranno annullate':'');
 $('voidReason').value='';$('voidReason').focus();$('voidPanel').scrollIntoView();$('saveMovement').disabled=true;
}
function closeVoid(){voidTarget=null;voidPending=null;$('voidPanel').hidden=true;$('voidReason').value='';$('voidReason').disabled=false;$('confirmVoid').textContent='Conferma annullamento';$('cancelVoid').disabled=false;$('saveMovement').disabled=false;$('logout').disabled=false;}
$('cancelVoid').onclick=()=>{if(!saving&&!voidPending)closeVoid();};
$('voidForm').onsubmit=async e=>{
 e.preventDefault();if(saving||!user||!voidTarget)return;
 const reason=$('voidReason').value.trim();
 if(!voidPending){if(!reason||reason.length>500){status('Inserisci una motivazione da 1 a 500 caratteri.');return;}
 if(!window.confirm('Confermi l’annullamento contabile di '+voidTarget.concept+'? Il movimento resterà nello storico.'))return;
 voidPending=voidTarget.classification==='Trasferimento'?{owner:user.id,transfer:true,payload:{p_transfer_group_id:voidTarget.transfer_group_id,p_reason:reason}}:{owner:user.id,payload:{p_request_id:uuid(),p_client_id:clientId,p_movement_id:voidTarget.id,p_expected_updated_at:voidTarget.updated_at,p_reason:reason}};}
 if(voidPending.owner!==user.id){status('Operazione sospesa: account diverso.');return;}
 saving=true;$('confirmVoid').disabled=true;$('cancelVoid').disabled=true;$('voidReason').disabled=true;$('logout').disabled=true;
 try{
 const {data,error}=await db.rpc(voidPending.transfer?'bilancio_v2_cancel_cash_transfer':'bilancio_v2_sync_void_movement',voidPending.payload);
 if(error){if(error.code==='P0001'||/^22[A-Z0-9]{3}$/.test(error.code||'')||/^23[A-Z0-9]{3}$/.test(error.code||'')){closeVoid();await load();status('Annullamento non eseguito: '+error.message);return;}throw error;}
 if(voidPending.transfer?data!==2:(data?.movement_id!==voidPending.payload.p_movement_id||data.voided!==true))throw Error('Conferma server non riconosciuta');
 const month=voidTarget.movement_date.slice(5,7);closeVoid();$('month').value=month;$('search').value='';await load();status('Annullamento registrato. '+$('status').textContent);
 }catch(err){status('Annullamento non confermato: '+err.message+'. Premi Riprova annullamento per inviare la stessa richiesta.');}
 finally{saving=false;$('confirmVoid').disabled=false;$('confirmVoid').textContent=voidPending?'Riprova annullamento':'Conferma annullamento';$('cancelVoid').disabled=!!voidPending;$('voidReason').disabled=!!voidPending;$('logout').disabled=!!voidPending;}
};
$('transferForm').onsubmit=async e=>{
 e.preventDefault();if(saving||pending||editing||voidTarget||voidPending||!user||!settings)return;
 const f=e.target,b=$('saveTransfer');
 if(!transferPending){
 const date=$('transferDate').value,concept=$('transferConcept').value.trim(),amount=$('transferAmount').value.trim().replace(',','.');
 if(!/^2027-\d{2}-\d{2}$/.test(date)||!concept||!/^\d{1,10}(\.\d{1,2})?$/.test(amount)||Number(amount)<=0){status('Controlla data, descrizione e importo del prelievo.');return;}
 if(!window.confirm('Registrare il prelievo di '+money(cents(amount))+' dalla banca ai contanti?'))return;
 transferPending={owner:user.id,payload:{p_transfer_group_id:uuid(),p_bank_movement_id:uuid(),p_cash_movement_id:uuid(),p_exercise_year:2027,p_movement_date:date,p_concept:concept,p_amount:Number(amount),p_notes:$('transferNotes').value.trim()||null}};
 }
 if(transferPending.owner!==user.id){status('Operazione sospesa: account diverso.');return;}
 saving=true;b.disabled=true;$('logout').disabled=true;$('saveMovement').disabled=true;
 for(const el of f.querySelectorAll('input,textarea'))el.disabled=true;
 try{
 const {data,error}=await db.rpc('bilancio_v2_sync_create_cash_transfer_with_ids',transferPending.payload);
 if(error){if(error.code==='P0001'||/^22[A-Z0-9]{3}$/.test(error.code||'')||/^23[A-Z0-9]{3}$/.test(error.code||'')){transferPending=null;status('Prelievo rifiutato: '+error.message);return;}throw error;}
 if(data?.transfer_group_id!==transferPending.payload.p_transfer_group_id||!(data.inserted===true||data.already_present===true))throw Error('Conferma server non riconosciuta');
 const month=transferPending.payload.p_movement_date.slice(5,7);transferPending=null;f.reset();$('month').value=month;$('search').value='';await load();status('Prelievo registrato. '+$('status').textContent);
 }catch(err){status('Prelievo non confermato: '+err.message+'. Premi Riprova prelievo per inviare la stessa richiesta.');}
 finally{saving=false;b.disabled=false;b.textContent=transferPending?'Riprova prelievo':'Registra prelievo';$('logout').disabled=!!transferPending;$('saveMovement').disabled=!!transferPending;for(const el of f.querySelectorAll('input,textarea'))el.disabled=!!transferPending;}
};
let cashPending=null;
$('cashCancel').onclick=()=>{if(!cashPending&&!saving){$('cashForm').reset();$('cashPanel').hidden=true;}};
$('cashForm').onsubmit=async e=>{e.preventDefault();if(saving||pending||transferPending||voidTarget||voidPending||editing||!user||!settings)return;const f=e.target,b=$('cashSave');if(!cashPending){const date=$('cashDate').value,amount=$('cashAmount').value.trim().replace(',','.');if(!/^2027-\d{2}-\d{2}$/.test(date)||!/^\d{1,10}(\.\d{1,2})?$/.test(amount)){status('Controlla data e importo del conteggio.');return;}if(!window.confirm('Registrare il conteggio di '+money(cents(amount))+' senza rettificare il saldo?'))return;cashPending={owner:user.id,payload:{p_count_id:uuid(),p_count_date:date,p_physical_balance:Number(amount),p_notes:$('cashNotes').value.trim()||null}};}if(cashPending.owner!==user.id)return;saving=true;b.disabled=true;$('logout').disabled=true;$('cashCancel').disabled=true;for(const el of f.querySelectorAll('input,textarea'))el.disabled=true;try{const {data,error}=await db.rpc('bilancio_v2_sync_register_cash_count_with_id',cashPending.payload);if(error){if(error.code==='P0001'||/^22|^23/.test(error.code||'')){cashPending=null;status('Conteggio rifiutato: '+error.message);return;}throw error;}if(data!==cashPending.payload.p_count_id)throw Error('Conferma server non riconosciuta');cashPending=null;f.reset();$('cashPanel').hidden=true;await load();status('Conteggio registrato. '+$('status').textContent);}catch(err){status('Conteggio non confermato: '+err.message+'. Premi Riprova conteggio.');}finally{saving=false;b.disabled=false;b.textContent=cashPending?'Riprova conteggio':'Salva conteggio';$('logout').disabled=!!cashPending;$('cashCancel').disabled=!!cashPending;for(const el of f.querySelectorAll('input,textarea'))el.disabled=!!cashPending;}};
const recoveryURL='https://ggranata58-cell.github.io/bilancio-casa-2027/';
let recovering=false;
function showRecovery(){recovering=true;epoch++;$('auth').hidden=true;$('app').hidden=true;$('recovery').hidden=false;status('Inserisci e conferma la nuova password (almeno 12 caratteri).');}
db.auth.onAuthStateChange((event,s)=>{if(event==='PASSWORD_RECOVERY'&&s)showRecovery();});
$('forgot').onclick=async()=>{const email=$('email');if(!email.reportValidity())return;const b=$('forgot');b.disabled=true;try{const {error}=await db.auth.resetPasswordForEmail(email.value.trim(),{redirectTo:recoveryURL});if(error)throw error;status('Se l’account è abilitato, riceverai una email di recupero. Controlla anche lo spam.');}catch(e){status(e.status===429?'Limite invio email raggiunto. Riprova più tardi.':'Invio non riuscito: '+e.message);}finally{b.disabled=false;}};
$('reset').onsubmit=async e=>{e.preventDefault();if(!recovering)return;const p=$('newPassword').value;if(p!==$('confirmPassword').value){status('Le password non coincidono.');return;}const b=e.target.querySelector('button');b.disabled=true;try{const {error}=await db.auth.updateUser({password:p});if(error)throw error;$('newPassword').value=$('confirmPassword').value='';const out=await db.auth.signOut({scope:'local'});if(out.error)throw out.error;recovering=false;$('recovery').hidden=true;session(null);status('Password aggiornata. Accedi con la nuova password.');}catch(e){status('Operazione non riuscita: '+e.message);}finally{b.disabled=false;}};
db.auth.getSession().then(({data,error})=>{if(recovering)return;if(error)status(error.message);else session(data.session?.user||null);});
})();