/* Shared OPPO dashboard state and role-based controls (Supabase) */
(function(){
  const SUPABASE_URL='https://tuhykryfzzueygjgokuq.supabase.co';
  const SUPABASE_KEY='sb_publishable_vA1YMLm2n0SMsyuO8-wp-Q_KgEbIPXW';
  const STATE_TABLE='dashboard_state';
  const PROFILE_TABLE='dashboard_profiles';
  const TARGET_KEY='oppo_shop_dashboard_targets_v1';
  const DATA_KEY='oppo_shop_dashboard_latest_data_v1';
  const CLIENT_KEY='oppo_dashboard_client_id_v1';
  let client=null,session=null,profile=null,role='viewer',channel=null,saveTimer=null,saving=false,pending=false,remoteReady=false;
  let clientId=localStorage.getItem(CLIENT_KEY);
  if(!clientId){clientId='web-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);try{localStorage.setItem(CLIENT_KEY,clientId);}catch(e){}}
  const el=id=>document.getElementById(id);
  function status(message,kind='neutral'){
    const s=el('oppoSyncStatus');if(!s)return;
    s.textContent=message;
    s.className='text-[10px] font-semibold '+(kind==='good'?'text-emerald-700':kind==='bad'?'text-rose-600':'text-slate-500');
  }
  function ensureUI(){
    if(el('oppoAccountPanel'))return;
    const anchor=el('resetStorageBtn');
    if(anchor&&anchor.parentElement){
      const p=document.createElement('div');p.id='oppoAccountPanel';p.className='flex flex-col justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 min-w-[150px]';
      p.innerHTML='<div class="flex items-center justify-between gap-2"><span class="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Dữ liệu chung</span><span id="oppoRoleLabel" class="text-[9px] font-bold rounded-full bg-slate-100 text-slate-600 px-2 py-0.5">Chưa đăng nhập</span></div><div class="flex items-center justify-between gap-2 mt-1"><span id="oppoSyncStatus" class="text-[10px] text-slate-500">Đang kết nối…</span><button id="oppoAuthButton" type="button" class="text-[11px] font-bold text-emerald-700 hover:text-emerald-900">Đăng nhập</button></div>';
      anchor.parentElement.insertBefore(p,anchor);
      el('oppoAuthButton').addEventListener('click',()=>openAuthDialog());
    }
    if(!el('oppoAuthDialog')){
      const d=document.createElement('div');d.id='oppoAuthDialog';d.className='hidden fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm items-center justify-center p-4';
      d.innerHTML='<div class="w-full max-w-sm rounded-2xl bg-white shadow-2xl p-5"><div class="flex items-center justify-between"><h3 class="font-extrabold text-slate-900">Đăng nhập quản lý</h3><button id="oppoAuthClose" class="text-slate-400 hover:text-slate-700 text-xl" type="button">×</button></div><p class="text-xs text-slate-500 mt-1">Thành viên đăng nhập để xem dữ liệu chung. Chỉ tài khoản Admin được upload và chỉnh Target.</p><form id="oppoAuthForm" class="space-y-3 mt-4"><label class="block text-xs font-semibold text-slate-700">Email<input id="oppoAuthEmail" type="email" autocomplete="username" required class="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"></label><label class="block text-xs font-semibold text-slate-700">Mật khẩu<input id="oppoAuthPassword" type="password" autocomplete="current-password" required class="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"></label><p id="oppoAuthError" class="hidden text-xs text-rose-600"></p><button id="oppoAuthSubmit" type="submit" class="w-full rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm py-2.5">Đăng nhập</button></form><button id="oppoAuthLogout" type="button" class="hidden mt-3 w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-600">Đăng xuất</button></div>';
      document.body.appendChild(d);
      el('oppoAuthClose').addEventListener('click',closeAuthDialog);
      d.addEventListener('click',e=>{if(e.target===d)closeAuthDialog();});
      el('oppoAuthForm').addEventListener('submit',signIn);
      el('oppoAuthLogout').addEventListener('click',async()=>{await client.auth.signOut();closeAuthDialog();});
    }
  }
  function openAuthDialog(){
    const d=el('oppoAuthDialog');if(!d)return;
    el('oppoAuthError').classList.add('hidden');
    el('oppoAuthForm').classList.toggle('hidden',!!session);
    el('oppoAuthLogout').classList.toggle('hidden',!session);
    d.classList.remove('hidden');d.classList.add('flex');
  }
  function closeAuthDialog(){const d=el('oppoAuthDialog');if(d){d.classList.add('hidden');d.classList.remove('flex');}}
  async function signIn(e){
    e.preventDefault();const b=el('oppoAuthSubmit'),err=el('oppoAuthError');b.disabled=true;b.textContent='Đang đăng nhập…';err.classList.add('hidden');
    const {error}=await client.auth.signInWithPassword({email:el('oppoAuthEmail').value.trim(),password:el('oppoAuthPassword').value});
    b.disabled=false;b.textContent='Đăng nhập';
    if(error){err.textContent=error.message;err.classList.remove('hidden');return;}
    el('oppoAuthPassword').value='';closeAuthDialog();
  }
  function applyPermissions(){
    const admin=role==='admin';
    ['mgCenterFile','mgGcsmFile','mgSaveTargets','mgResetTargets'].forEach(id=>{const x=el(id);if(x)x.disabled=!admin;});
    const reset=el('resetStorageBtn');if(reset)reset.classList.toggle('hidden',!admin);
    const editor=el('mgTargetEditor');if(editor)editor.querySelectorAll('input').forEach(x=>{x.disabled=!admin;x.title=admin?'':'Chỉ Admin được điều chỉnh Target';});
    ['mgCenterFile','mgGcsmFile'].forEach(id=>{const x=el(id);if(x&&x.parentElement){const label=x.closest('label');if(label)label.classList.toggle('opacity-50',!admin);}});
    const roleLabel=el('oppoRoleLabel');if(roleLabel){roleLabel.textContent=admin?'ADMIN':session?'MEMBER':'KHÁCH';roleLabel.className='text-[9px] font-bold rounded-full px-2 py-0.5 '+(admin?'bg-emerald-100 text-emerald-700':'bg-slate-100 text-slate-600');}
    const authButton=el('oppoAuthButton');if(authButton)authButton.textContent=session?'Tài khoản':'Đăng nhập';
  }
  async function loadProfile(){
    role='viewer';profile=null;
    if(session){
      const {data,error}=await client.from(PROFILE_TABLE).select('user_id,email,display_name,role').eq('user_id',session.user.id).maybeSingle();
      if(!error&&data){profile=data;role=String(data.role||'member').toLowerCase();}
    }
    applyPermissions();
  }
  function validData(data){return !!(data&&Array.isArray(data.categories)&&Array.isArray(data.centerRecords)&&Array.isArray(data.gcsmRecords));}
  async function applyRemoteState(row){
    if(!row||!validData(row.data))return false;
    window.currentData=row.data;
    try{localStorage.setItem(DATA_KEY,JSON.stringify(row.data));if(row.targets)localStorage.setItem(TARGET_KEY,JSON.stringify(row.targets));else localStorage.removeItem(TARGET_KEY);}catch(e){}
    remoteReady=true;
    if(typeof window.renderAll==='function')window.renderAll();
    const when=row.updated_at?new Date(row.updated_at).toLocaleString('vi-VN'):'';
    status('Đã đồng bộ'+(when?' • '+when:''),'good');
    return true;
  }
  async function loadSharedState(){
    status('Đang tải dữ liệu chung…');
    const {data,error}=await client.from(STATE_TABLE).select('id,data,targets,updated_at,updated_by,client_id').eq('id','main').maybeSingle();
    if(error){status('Lỗi đọc dữ liệu chung','bad');console.error('Supabase read:',error);return;}
    if(data){await applyRemoteState(data);return;}
    remoteReady=true;
    status('Chưa có dữ liệu chung • đang dùng dữ liệu mặc định','neutral');
    if(role==='admin')queueSave();
  }
  async function handleSession(next){
    session=next||null;
    await loadProfile();
    if(session)status('Đã đăng nhập • '+(role==='admin'?'Admin':'Member'),'good');
    else status('Chế độ xem • chưa đăng nhập','neutral');
    if(remoteReady===false)await loadSharedState();
  }
  async function saveNow(){
    if(!pending||role!=='admin'||!session||!window.currentData||saving)return;
    pending=false;saving=true;status('Đang đồng bộ…');
    let targets={};try{targets=JSON.parse(localStorage.getItem(TARGET_KEY)||'{}');}catch(e){}
    const payload={id:'main',data:window.currentData,targets,updated_at:new Date().toISOString(),updated_by:session.user.id,client_id:clientId};
    const {error}=await client.from(STATE_TABLE).upsert(payload,{onConflict:'id'});
    saving=false;
    if(error){status('Đồng bộ thất bại','bad');console.error('Supabase write:',error);if(typeof window.showToast==='function')window.showToast('Không đồng bộ được dữ liệu chung: '+error.message,'error');return;}
    status('Đã đồng bộ dữ liệu chung','good');
    if(pending)queueSave();
  }
  function queueSave(){
    if(role!=='admin'||!session)return;
    pending=true;clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,900);
  }
  function subscribe(){
    if(channel)client.removeChannel(channel);
    channel=client.channel('oppo-dashboard-main').on('postgres_changes',{event:'*',schema:'public',table:STATE_TABLE,filter:'id=eq.main'},payload=>{
      const row=payload.new;
      if(!row||row.client_id===clientId||pending||saving)return;
      applyRemoteState(row);
    }).subscribe();
  }
  async function init(){
    ensureUI();
    if(!window.supabase||!window.supabase.createClient){status('Không tải được thư viện đồng bộ','bad');applyPermissions();return;}
    client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
    const {data}=await client.auth.getSession();session=data?.session||null;
    await loadProfile();
    await loadSharedState();
    subscribe();
    client.auth.onAuthStateChange((_event,next)=>{setTimeout(()=>{handleSession(next);},0);});
    applyPermissions();
  }
  window.oppoDashboardSync={
    canUpload:()=>role==='admin',
    queueSave,
    applyPermissions,
    getRole:()=>role,
    isReady:()=>remoteReady
  };
  document.addEventListener('DOMContentLoaded',init);
})();
