const sb = window.supabase.createClient(window.FREYR_SUPABASE_URL, window.FREYR_SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg, error=false){const el=$('#admin-toast');el.textContent=msg;el.hidden=false;el.style.background=error?'#ffb4a8':'#c5f36b';clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,5000)}
function message(msg,error=false){const el=$('#admin-message');el.textContent=msg;el.classList.toggle('error',error);el.hidden=false}
let cache={services:[],portfolio:[],team:[],reviews:[],requests:[]};

async function start(){
 const {data:{session}}=await sb.auth.getSession();
 if(!session){deny('You are not logged in. Open the main website, log in with your owner account, then return here.');return}
 $('#admin-email').textContent=session.user.email||'Admin';
 const {data:profile,error}=await sb.from('profiles').select('role').eq('id',session.user.id).maybeSingle();
 if(error||profile?.role!=='admin'){deny('This account does not have admin permissions. In Supabase, check that public.profiles.role is set to admin for your account.');return}
 $('#dashboard').hidden=false;$('#admin-logout').hidden=false;await loadAll();
}
function deny(msg){$('#access-denied').hidden=false;$('#admin-email').textContent='Access restricted';message(msg,true)}
$('#admin-logout').addEventListener('click',async()=>{await sb.auth.signOut();location.href='../'});
sb.auth.onAuthStateChange(()=>{ /* session changes are handled on next page load */ });

$$('[data-tab]').forEach(btn=>btn.addEventListener('click',()=>{
 $$('[data-tab]').forEach(b=>b.classList.toggle('active',b===btn));
 $$('.admin-section').forEach(s=>s.classList.toggle('active',s.id===`tab-${btn.dataset.tab}`));
}));
function $$(s){return [...document.querySelectorAll(s)]}
async function loadAll(){
 const tables=['services','portfolio','team','reviews','project_requests'];
 const results=await Promise.all(tables.map(t=>sb.from(t).select('*').order('created_at',{ascending:false})));
 for(let i=0;i<tables.length;i++){if(results[i].error){toast(`${tables[i]}: ${results[i].error.message}`,true);continue}cache[tables[i]==='project_requests'?'requests':tables[i]]=results[i].data||[]}
 renderAll();
}
function renderAll(){
 $('#count-services').textContent=cache.services.length;$('#count-portfolio').textContent=cache.portfolio.length;$('#count-team').textContent=cache.team.length;
 $('#count-requests').textContent=cache.requests.filter(x=>x.status==='new').length;$('#count-reviews').textContent=cache.reviews.filter(x=>!x.approved).length;
 renderSimple('services','services-list',s=>`<div><h3>${esc(s.title)}</h3><p>${esc(s.description||'')}</p><p>${s.active?'Visible':'Hidden'}</p></div>`,editService);
 renderSimple('portfolio','portfolio-list',p=>`<div class="item-main">${p.image_url?`<img class="item-thumb" src="${esc(p.image_url)}" alt="">`:''}<div><h3>${esc(p.title)}</h3><p>${esc(p.category)} · ${p.published?'Published':'Hidden'}</p><p>${esc(p.description||'')}</p></div></div>`,editPortfolio);
 renderSimple('team','team-list',t=>`<div class="item-main">${t.photo_url?`<img class="item-thumb" src="${esc(t.photo_url)}" alt="">`:''}<div><h3>${esc(t.name)}</h3><p>${esc(t.role_title||'')} · ${t.active?'Visible':'Hidden'}</p><p>${esc(t.bio||'')}</p></div></div>`,editTeam);
 renderReviews();renderRequests();
}
function renderSimple(table,selector,html,edit){const root=$('#'+selector);const rows=cache[table];root.innerHTML=rows.length?rows.map(row=>`<article class="managed-item"><div>${html(row)}</div><div class="managed-actions"><button data-edit="${row.id}">Edit</button><button class="danger" data-delete="${row.id}">Delete</button></div></article>`).join(''):'<div class="empty-state">Nothing here yet. Use the form above to add your first item.</div>';
 root.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>edit(rows.find(x=>String(x.id)===b.dataset.edit))));
 root.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',()=>removeRow(table,b.dataset.delete)));
}
function fill(form,obj){for(const [k,v] of Object.entries(obj)){const el=form.elements.namedItem(k);if(!el)continue;if(el.type==='checkbox')el.checked=!!v;else if(el.type!=='file')el.value=v??''}}
function editService(s){const f=$('#service-form');f.reset();fill(f,{...s,details:Array.isArray(s.details)?s.details.join('\n'):''});f.scrollIntoView({behavior:'smooth',block:'center'})}
function editPortfolio(p){const f=$('#portfolio-form');f.reset();fill(f,p);f.scrollIntoView({behavior:'smooth',block:'center'})}
function editTeam(t){const f=$('#team-form');f.reset();fill(f,t);f.scrollIntoView({behavior:'smooth',block:'center'})}
async function removeRow(table,id){if(!confirm('Delete this item permanently?'))return;const {error}=await sb.from(table).delete().eq('id',id);if(error)return toast(error.message,true);toast('Item deleted.');await loadAll()}
async function upload(file,folder){if(!file)return null;const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'');const path=`${folder}/${crypto.randomUUID()}.${ext}`;const {error}=await sb.storage.from('freyr-media').upload(path,file,{upsert:false,contentType:file.type||'image/jpeg'});if(error)throw error;return sb.storage.from('freyr-media').getPublicUrl(path).data.publicUrl}
async function saveForm(form,table,folder,extra={}){
 const f=new FormData(form),id=String(f.get('id')||'');const payload={...extra};
 for(const [k,v] of f.entries()){if(['id','image','photo'].includes(k))continue;if(k==='details')payload.details=String(v).split('\n').map(x=>x.trim()).filter(Boolean);else if(k==='sort_order')payload.sort_order=Number(v)||0;else payload[k]=String(v).trim()}
 for(const key of ['active','published']){const el=form.elements.namedItem(key);if(el)payload[key]=el.checked}
 try{const imageInput=form.elements.namedItem('image')||form.elements.namedItem('photo');if(imageInput?.files?.[0]){const url=await upload(imageInput.files[0],folder);payload[table==='team'?'photo_url':'image_url']=url}
 const query=id?sb.from(table).update(payload).eq('id',id):sb.from(table).insert(payload);const {error}=await query;if(error)throw error;form.reset();form.elements.namedItem('id').value='';toast(id?'Changes saved.':'Item added.');await loadAll();
 }catch(err){toast(err.message||'Could not save item.',true)}
}
$('#service-form').addEventListener('submit',e=>{e.preventDefault();saveForm(e.currentTarget,'services','services')});
$('#portfolio-form').addEventListener('submit',e=>{e.preventDefault();saveForm(e.currentTarget,'portfolio','portfolio')});
$('#team-form').addEventListener('submit',e=>{e.preventDefault();saveForm(e.currentTarget,'team','team')});
['service-form','portfolio-form','team-form'].forEach(id=>$('#'+id).addEventListener('reset',e=>setTimeout(()=>e.currentTarget.elements.namedItem('id').value='',0)));
function renderReviews(){const root=$('#reviews-list');root.innerHTML=cache.reviews.length?cache.reviews.map(r=>`<article class="managed-item"><div><h3>${esc(r.client_name)} · ${'★'.repeat(r.rating)}</h3><p>${esc(r.message)}</p><p>${r.approved?'Approved — visible publicly':'Pending approval'}</p></div><div class="managed-actions">${r.approved?'<button data-review="hide">Hide</button>':'<button data-review="approve">Approve</button>'}<button class="danger" data-review="delete">Delete</button></div></article>`).join(''):'<div class="empty-state">No client reviews yet.</div>';
 root.querySelectorAll('[data-review]').forEach((b,i)=>b.addEventListener('click',async()=>{const r=cache.reviews[i],action=b.dataset.review;if(action==='delete')return removeRow('reviews',r.id);const {error}=await sb.from('reviews').update({approved:action==='approve'}).eq('id',r.id);if(error)return toast(error.message,true);toast(action==='approve'?'Review approved.':'Review hidden.');loadAll()}));}
function renderRequests(){const root=$('#requests-list');root.innerHTML=cache.requests.length?cache.requests.map(r=>`<article class="managed-item"><div><h3>${esc(r.client_name)} · ${esc(r.service)}</h3><p>${esc(r.email)}${r.business_name?' · '+esc(r.business_name):''}</p><p>${esc(r.message)}</p><p>Budget: ${esc(r.budget||'Not specified')} · Received: ${new Date(r.created_at).toLocaleDateString()}</p></div><div class="managed-actions"><select class="status-select" data-status="${r.id}"><option value="new" ${r.status==='new'?'selected':''}>New</option><option value="reviewing" ${r.status==='reviewing'?'selected':''}>Reviewing</option><option value="accepted" ${r.status==='accepted'?'selected':''}>Accepted</option><option value="completed" ${r.status==='completed'?'selected':''}>Completed</option><option value="rejected" ${r.status==='rejected'?'selected':''}>Rejected</option></select><button class="danger" data-request-delete="${r.id}">Delete</button></div></article>`).join(''):'<div class="empty-state">No project requests yet.</div>';
 root.querySelectorAll('[data-status]').forEach(sel=>sel.addEventListener('change',async()=>{const {error}=await sb.from('project_requests').update({status:sel.value}).eq('id',sel.dataset.status);if(error)return toast(error.message,true);toast('Request status updated.');loadAll()}));
 root.querySelectorAll('[data-request-delete]').forEach(b=>b.addEventListener('click',()=>removeRow('project_requests',b.dataset.requestDelete)));
}
start();
