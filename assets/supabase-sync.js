/* Public shared OPPO dashboard state: no login, anyone can upload and view. */
(function(){
  const SUPABASE_URL='https://tuhykryfzzueygjgokuq.supabase.co';
  const SUPABASE_KEY='sb_publishable_vA1YMLm2n0SMsyuO8-wp-Q_KgEbIPXW';
  const STATE_TABLE='dashboard_state';
  const TARGET_KEY='oppo_shop_dashboard_targets_v1';
  const DATA_KEY='oppo_shop_dashboard_latest_data_v1';
  const CLIENT_KEY='oppo_dashboard_client_id_v1';
  let client=null,channel=null,saveTimer=null,saving=false,pending=false,remoteReady=false,applyingRemote=false,lastAppliedAt=0,resolveReady;const readyPromise=new Promise(resolve=>{resolveReady=resolve;});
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
      p.innerHTML='<div class="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">Dữ liệu dùng chung</div><div id="oppoSyncStatus" class="text-[10px] text-slate-500 mt-1">Đang kết nối…</div>';
      anchor.parentElement.insertBefore(p,anchor);
    }
  }
  function validData(data){return !!(data&&Array.isArray(data.categories)&&Array.isArray(data.centerRecords)&&Array.isArray(data.gcsmRecords));}
  async function applyRemoteState(row,initial=false){
    if(!row||!validData(row.data))return false;
    if(!initial&&row.client_id===clientId)return false;
    const stamp=row.updated_at?Date.parse(row.updated_at):0;
    if(!initial&&stamp&&stamp<=lastAppliedAt)return false;
    if(applyingRemote)return false;
    applyingRemote=true;
    try{
      currentData=row.data;
      try{localStorage.setItem(DATA_KEY,JSON.stringify(row.data));if(row.targets)localStorage.setItem(TARGET_KEY,JSON.stringify(row.targets));else localStorage.removeItem(TARGET_KEY);}catch(e){}
      remoteReady=true;resolveReady(true);
      // Rule files are fetched once and applied without writing the received snapshot back.
      if(typeof window.mgLoadRuleCsv==='function')await window.mgLoadRuleCsv({persist:false,render:false,notify:false});
      if(typeof window.renderAll==='function')window.renderAll();
      if(stamp)lastAppliedAt=Math.max(lastAppliedAt,stamp);
      const when=row.updated_at?new Date(row.updated_at).toLocaleString('vi-VN'):'';
      status('Đã đồng bộ'+(when?' • '+when:''),'good');
      return true;
    }finally{applyingRemote=false;}
  }
  async function loadSharedState(){
    status('Đang tải dữ liệu chung…');
    const {data,error}=await client.from(STATE_TABLE).select('id,data,targets,updated_at,updated_by,client_id').eq('id','main').maybeSingle();
    if(error){status('Chưa cấp quyền đồng bộ công khai','bad');console.error('Supabase read:',error);resolveReady(false);return;}
    if(data){await applyRemoteState(data,true);return;}
    remoteReady=true;resolveReady(true);
    status('Chưa có dữ liệu chung • hãy upload 2 file','neutral');
  }
  async function saveNow(){
    if(!pending||!currentData||saving)return;
    pending=false;saving=true;status('Đang đồng bộ dữ liệu…');
    let targets={};try{targets=JSON.parse(localStorage.getItem(TARGET_KEY)||'{}');}catch(e){}
    const payload={id:'main',data:currentData,targets,updated_at:new Date().toISOString(),updated_by:null,client_id:clientId};
    const {error}=await client.from(STATE_TABLE).upsert(payload,{onConflict:'id'});
    saving=false;
    if(error){status('Đồng bộ thất bại • kiểm tra quyền Supabase','bad');console.error('Supabase write:',error);if(typeof window.showToast==='function')window.showToast('Không đồng bộ được dữ liệu chung: '+error.message,'error');return;}
    status('Đã lưu dữ liệu chung','good');
    if(pending)queueSave();
  }
  function queueSave(){
    if(!client||!remoteReady||applyingRemote)return;
    pending=true;clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,900);
  }
  function subscribe(){
    if(channel)client.removeChannel(channel);
    channel=client.channel('oppo-dashboard-public-main').on('postgres_changes',{event:'*',schema:'public',table:STATE_TABLE,filter:'id=eq.main'},payload=>{
      const row=payload.new;
      if(!row||row.client_id===clientId||pending||saving||applyingRemote)return;
      const stamp=row.updated_at?Date.parse(row.updated_at):0;
      if(stamp&&stamp<=lastAppliedAt)return;
      applyRemoteState(row,false);
    }).subscribe();
  }
  async function init(){
    ensureUI();
    if(!window.supabase||!window.supabase.createClient){status('Không tải được thư viện đồng bộ','bad');resolveReady(false);return;}
    client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
    await loadSharedState();
    subscribe();
  }
  window.oppoDashboardSync={
    canUpload:()=>true,
    queueSave,
    applyPermissions:()=>{},
    getRole:()=>'public',
    isReady:()=>remoteReady,waitUntilReady:()=>readyPromise
  };
  document.addEventListener('DOMContentLoaded',init);
})();
