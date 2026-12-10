(() => { 'use strict';
const $=id=>document.getElementById(id), money=n=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(n/100), cents=n=>Math.round(Number(n)*100);
const db=window.supabase?.createClient(BC27_CONFIG.url,BC27_CONFIG.key,{auth:{storageKey:'bc27-test-auth-v1'}}); let rows=[], cats=new Map(), settings=null, user=null, epoch=0;
function status(s){$('status').textContent=s;} function node(tag,text,cls){const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;}
for(let i=1;i<=12;i++){const o=node('option',new Intl.DateTimeFormat('it-IT',{month:'long'}).format(new Date(2027,i-1,1)));o.value=String(i).padStart(2,'0');$('month').append(o);}
async function all(table,fields,year){let out=[];for(let start=0;;start+=500){let q=db.from(table).select(fields).eq('user_id',user.id);if(year)q=q.eq('exercise_year',2027);const {data,error}=await q.order('id').range(start,start+499);if(error)throw error;out.push(...data);if(data.length<500)return out;}}
function render(){const month='2027-'+$('month').value, active=rows.filter(r=>!r.voided_at), selected=active.filter(r=>r.movement_date.startsWith(month));const sum=(rs,p)=>rs.filter(p).reduce((a,r)=>a+cents(r.amount),0);const signed=r=>r.movement_type==='Uscita'?-cents(r.amount):cents(r.amount);const bank=active.filter(r=>r.payment_method==='Banca').reduce((a,r)=>a+signed(r),0);const cash=cents(settings.opening_cash_balance)+active.filter(r=>r.payment_method==='Contanti'&&r.movement_type!=='Saldo iniziale').reduce((a,r)=>a+signed(r),0);const cards=[['Saldo bancario registrato',money(bank)],['Contanti teorici',money(cash)],['Uscite ordinarie del mese',money(sum(selected,r=>r.classification==='Uscita ordinaria'&&r.movement_type==='Uscita'))],['Movimenti registrati',String(rows.length)],['Annullati',String(rows.length-active.length)]];$('cards').replaceChildren(...cards.map(([label,value],i)=>{const a=node('article','','stat-card'+(i===0?' stat-balance':''));a.append(node('span',label,'stat-label'),node('strong',value));return a;}));const q=$('search').value.toLowerCase();const visible=rows.filter(r=>r.movement_date.startsWith(month)&&[r.concept,cats.get(r.category_id),r.classification,r.notes].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.movement_date.localeCompare(a.movement_date)||Number(b.entry_sequence)-Number(a.entry_sequence));$('movements').replaceChildren(...visible.map(r=>{const a=node('article','','movement-item'),m=node('div','','movement-main');m.append(node('div',r.concept,'movement-title'),node('div',[r.movement_date,cats.get(r.category_id),r.payment_method,r.classification,r.voided_at?'Annullato':r.movement_type].filter(Boolean).join(' · '),'movement-meta'));a.append(m,node('strong',money(signed(r)),'movement-amount'));return a;}));if(!visible.length)$('movements').append(node('p','Nessun movimento','small-note'));const totals=new Map();for(const r of selected){if(r.movement_type==='Saldo iniziale')continue;totals.set(r.classification,(totals.get(r.classification)||0)+signed(r));}$('classes').replaceChildren(...Array.from(totals,([k,v])=>node('p',k+': '+money(v))));}
async function load(){const token=++epoch;status('Aggiornamento…');$('refresh').disabled=true;try{const [m,c,s]=await Promise.all([all('bilancio_movements_v2','id,movement_date,entry_sequence,concept,category_id,movement_type,amount,payment_method,classification,notes,voided_at',true),all('bilancio_categories_v2','id,category_name,active',false),db.from('bilancio_settings_v2').select('opening_cash_balance').eq('user_id',user.id).eq('exercise_year',2027).single()]);if(s.error)throw s.error;if(token!==epoch)return;rows=m;cats=new Map(c.map(r=>[r.id,r.category_name]));settings=s.data;fillCategories(c);render();status('Dati di prova aggiornati · '+new Date().toLocaleTimeString('it-IT'));}catch(e){if(token===epoch){status('Aggiornamento non riuscito: '+e.message);}}finally{$('refresh').disabled=false;}}
function session(u){epoch++;user=u;rows=[];settings=null;$('cards').replaceChildren();$('movements').replaceChildren();$('classes').replaceChildren();$('auth').hidden=!!u;$('app').hidden=!u;if(u){$('account').textContent=u.email;load();}else status('Accedi con il tuo account BC27.');}
$('login').addEventListener('submit',async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;$('password').value='';session(data.user);}catch(e){status(e.message==='Invalid login credentials'?'Email o password non corretta.':e.message);}finally{button.disabled=false;}});$('logout').onclick=async()=>{const {error}=await db.auth.signOut();if(error)status(error.message);else session(null);};$('refresh').onclick=load;$('month').onchange=$('search').oninput=()=>{if(settings)render();};if(!db){status('Libreria Supabase non disponibile.');return;}
let pending=null, saving=false;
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
 s.replaceChildren(...options.map(v=>{const o=node('option',v);o.value=v;return o;}));
 if(options.includes(old))s.value=old;
}
$('newType').onchange=$('newPayment').onchange=fillClasses;
fillClasses();
$('newMovement').onsubmit=async e=>{
 e.preventDefault();if(saving||!user||!settings)return;
 const f=e.target,b=$('saveMovement'), date=$('newDate').value, concept=$('newConcept').value.trim(), amount=$('newAmount').value.trim().replace(',','.'), type=$('newType').value;
 if(!pending){
 if(!/^2027-\d{2}-\d{2}$/.test(date)||!concept||!/^\d{1,10}(\.\d{1,2})?$/.test(amount)||Number(amount)<=0||!$('newCategory').value){status('Controlla data, descrizione, categoria e importo.');return;}
 const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const hex=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');const id=hex.replace(/^(........)(....)(....)(....)(............)$/,'$1-$2-$3-$4-$5');
 pending={owner:user.id,payload:{p_movement_id:id,p_exercise_year:2027,p_movement_date:date,p_concept:concept,p_category_id:$('newCategory').value,p_movement_type:type,p_amount:Number(amount),p_payment_method:$('newPayment').value,p_classification:$('newClass').value,p_notes:$('newNotes').value.trim()||null}};
 }
 if(pending.owner!==user.id){status('Operazione sospesa: account diverso.');return;}
 saving=true;b.disabled=true;$('logout').disabled=true;$('refresh').disabled=true;
 for(const el of f.querySelectorAll('input,select,textarea'))el.disabled=true;
 try{
 const {data,error}=await db.rpc('bilancio_v2_sync_upsert_movement',pending.payload);
 if(error){
 if(error.code==='P0001'||/^22[A-Z0-9]{3}$/.test(error.code||'')||/^23[A-Z0-9]{3}$/.test(error.code||'')){
 pending=null;status('Movimento rifiutato: '+error.message+'. Correggi i campi e riprova.');return;
 }
 throw error;
 }
 if(data?.id!==pending.payload.p_movement_id||!(data.inserted||data.already_present))throw Error('Conferma server non riconosciuta');
 const month=pending.payload.p_movement_date.slice(5,7);pending=null;f.reset();$('newType').onchange();$('month').value=month;$('search').value='';await load();status('Movimento registrato. '+$('status').textContent);
 }catch(err){status('Registrazione non confermata: '+err.message+'. Premi Riprova per inviare lo stesso movimento.');}
 finally{saving=false;b.disabled=false;$('logout').disabled=!!pending;$('refresh').disabled=false;b.textContent=pending?'Riprova registrazione':'Registra movimento';for(const el of f.querySelectorAll('input,select,textarea'))el.disabled=!!pending;}
};

const recoveryURL='https://ggranata58-cell.github.io/bilancio-casa-2027/';
let recovering=false;
function showRecovery(){recovering=true;epoch++;$('auth').hidden=true;$('app').hidden=true;$('recovery').hidden=false;status('Inserisci e conferma la nuova password (almeno 12 caratteri).');}
db.auth.onAuthStateChange((event,s)=>{if(event==='PASSWORD_RECOVERY'&&s)showRecovery();});
$('forgot').onclick=async()=>{const email=$('email');if(!email.reportValidity())return;const b=$('forgot');b.disabled=true;try{const {error}=await db.auth.resetPasswordForEmail(email.value.trim(),{redirectTo:recoveryURL});if(error)throw error;status('Se l’account è abilitato, riceverai una email di recupero. Controlla anche lo spam.');}catch(e){status(e.status===429?'Limite invio email raggiunto. Riprova più tardi.':'Invio non riuscito: '+e.message);}finally{b.disabled=false;}};
$('reset').onsubmit=async e=>{e.preventDefault();if(!recovering)return;const p=$('newPassword').value;if(p!==$('confirmPassword').value){status('Le password non coincidono.');return;}const b=e.target.querySelector('button');b.disabled=true;try{const {error}=await db.auth.updateUser({password:p});if(error)throw error;$('newPassword').value=$('confirmPassword').value='';const out=await db.auth.signOut({scope:'local'});if(out.error)throw out.error;recovering=false;$('recovery').hidden=true;session(null);status('Password aggiornata. Accedi con la nuova password.');}catch(e){status('Operazione non riuscita: '+e.message);}finally{b.disabled=false;}};
db.auth.getSession().then(({data,error})=>{if(recovering)return;if(error)status(error.message);else session(data.session?.user||null);});
})();