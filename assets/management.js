/* OPPO dashboard data management: independent source uploads, monthly targets and daily reports */
const MG_TARGET_KEY='oppo_shop_dashboard_targets_v1';
const MG_BASE_KEY='oppo_shop_dashboard_base_targets_v1';
let mgTargets={};
let mgBaseTargets={};
let mgBaseFile='';
let mgInventoryPromise=null,mgInventory=null,mgInventoryError='';
const MG_INV_URL='https://raw.githubusercontent.com/herodoan-tg/opposervicestore-tg/main/T%E1%BB%93n%20kho%20Center.csv';
const MG_AGE_URL='https://raw.githubusercontent.com/herodoan-tg/opposervicestore-tg/main/T%E1%BB%93n%20kho%20tr%C3%AAn%2060%20day.csv';
function mgCsvRows(text){
  const lines=String(text||'').replace(/^\uFEFF/,'').split(/\r?\n/).filter((x,i,a)=>x.length||i<a.length-1);
  if(!lines.length)return [];
  const parseLine=line=>{const out=[];let v='',q=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'){if(q&&line[i+1]==='"'){v+='"';i++;}else q=!q;}else if(c===','&&!q){out.push(v);v='';}else v+=c;}out.push(v);return out;};
  const headers=parseLine(lines.shift()).map(x=>String(x||'').trim());
  return lines.filter(x=>x.trim()).map(line=>{const cells=parseLine(line),o={};headers.forEach((h,i)=>o[h]=cells[i]??'');return o;});
}
function mgInvNum(v){const n=Number(String(v??'').replace(/,/g,'').trim());return Number.isFinite(n)?n:0;}
function mgLoadInventory(){
  if(mgInventory)return Promise.resolve(mgInventory);
  if(mgInventoryPromise)return mgInventoryPromise;
  mgInventoryPromise=Promise.all([fetch(MG_INV_URL,{cache:'no-store'}),fetch(MG_AGE_URL,{cache:'no-store'})]).then(async rs=>{
    if(rs.some(r=>!r.ok))throw new Error('Không tải được CSV tồn kho từ GitHub.');
    const [stockText,ageText]=await Promise.all(rs.map(r=>r.text()));
    const stock=mgCsvRows(stockText),aged=mgCsvRows(ageText);
    if(!stock.length||!aged.length||!('Tồn hiện tại' in stock[0])||!('Số ngày lưu kho' in aged[0]))throw new Error('Cấu trúc CSV tồn kho không đúng định dạng dự kiến.');
    mgInventory={stock,aged,loadedAt:new Date()};
    return mgInventory;
  }).catch(e=>{mgInventoryError=e.message||'Lỗi tải dữ liệu tồn kho';mgInventoryPromise=null;throw e;});
  return mgInventoryPromise;
}
function mgInvProductKey(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');}
function mgRenderInventory(){
  const root=document.getElementById('mgInventoryPanel');if(!root||!currentData)return;
  if(!mgInventory){root.innerHTML='<div class="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">'+(mgInventoryError?mgEsc(mgInventoryError):'Đang tải dữ liệu tồn kho từ GitHub…')+'</div>';if(!mgInventoryError)mgLoadInventory().then(()=>mgRenderInventory()).catch(()=>mgRenderInventory());return;}
  const {stock,aged}=mgInventory,active=stock.filter(r=>mgInvNum(r['Tồn hiện tại'])>0);
  const qty=key=>active.reduce((s,r)=>s+mgInvNum(r[key]),0);
  const total=qty('Tồn hiện tại'),retail=active.filter(r=>String(r['Loại']).toLowerCase()==='retailer').reduce((s,r)=>s+mgInvNum(r['Tồn hiện tại']),0),demo=active.filter(r=>String(r['Loại']).toLowerCase()==='demo').reduce((s,r)=>s+mgInvNum(r['Tồn hiện tại']),0);
  const phone=active.filter(r=>/phone/i.test(r['Hạng mục']||'')).reduce((s,r)=>s+mgInvNum(r['Tồn hiện tại']),0),iot=active.filter(r=>/iot/i.test(r['Hạng mục']||'')).reduce((s,r)=>s+mgInvNum(r['Tồn hiện tại']),0),access=active.filter(r=>/accessor/i.test(r['Hạng mục']||'')).reduce((s,r)=>s+mgInvNum(r['Tồn hiện tại']),0);
  const days=aged.map(r=>mgInvNum(r['Số ngày lưu kho'])),buckets=[{name:'61–90 ngày',n:days.filter(x=>x>=61&&x<=90).length},{name:'91–180 ngày',n:days.filter(x=>x>=91&&x<=180).length},{name:'181–365 ngày',n:days.filter(x=>x>=181&&x<=365).length},{name:'Trên 365 ngày',n:days.filter(x=>x>365).length}];
  const ageBy={};aged.forEach(r=>{const name=String(r['Product Details']||'Chưa rõ').trim();const o=ageBy[name]||(ageBy[name]={name,qty:0,max:0,imei:[]});o.qty++;o.max=Math.max(o.max,mgInvNum(r['Số ngày lưu kho']));o.imei.push(String(r.Imei||''));});
  const center=mgFilteredAllStaff('CENTER'),gcsm=mgFilteredAllStaff('GCSM');
  const sold={};[...center,...gcsm].forEach(r=>{const key=mgInvProductKey(r.model||r.product);if(key)sold[key]=(sold[key]||0)+mgNum(r.qty);});
  const products=Object.values(ageBy).map(p=>{const key=mgInvProductKey(p.name);const matched=Object.prototype.hasOwnProperty.call(sold,key);return {...p,sold:matched?sold[key]:null};}).sort((a,b)=>b.max-a.max||b.qty-a.qty);
  const matchedImeis=aged.filter(r=>active.some(s=>String(s.Imei||'')===String(r.Imei||''))).length;
  const pct=retail?aged.length/retail*100:0;
  const card=(label,value,sub)=>'<div class="rounded-xl border border-slate-200 bg-white p-3"><div class="text-[11px] text-slate-500">'+label+'</div><div class="text-2xl font-extrabold text-slate-900 mt-1">'+value+'</div><div class="text-[11px] text-slate-500 mt-1">'+sub+'</div></div>';
  root.innerHTML=
    '<div class="grid grid-cols-2 xl:grid-cols-4 gap-3">'+
    card('Tổng tồn hiện tại',mgFmt(total),'Retailer '+mgFmt(retail)+' • Demo '+mgFmt(demo))+
    card('Điện thoại',mgFmt(phone),'Đơn vị đang tồn')+
    card('IoT',mgFmt(iot),'Đơn vị đang tồn')+
    card('Phụ kiện',mgFmt(access),'Đơn vị đang tồn')+'</div>'+
    '<div class="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">'+
    '<div class="rounded-xl border border-slate-200 p-4"><div class="font-semibold text-sm mb-3">Tuổi tồn trên 60 ngày</div>'+
    '<div class="flex items-end gap-2 mb-3"><span class="text-3xl font-extrabold text-rose-600">'+aged.length+'</span><span class="text-xs text-slate-500 mb-1">IMEI / thiết bị • '+pct.toFixed(1)+'% so với tồn Retailer (tham khảo)</span></div>'+
    buckets.map(b=>'<div class="mb-2"><div class="flex justify-between text-xs mb-1"><span>'+b.name+'</span><b>'+b.n+'</b></div><div class="h-2 rounded-full bg-slate-100 overflow-hidden"><div class="h-full bg-amber-500 rounded-full" style="width:'+(aged.length?b.n/aged.length*100:0)+'%"></div></div></div>').join('')+
    '<div class="text-[11px] text-slate-500 mt-3">Đối chiếu IMEI tồn lâu với tồn hiện tại: '+matchedImeis+'/'+aged.length+' thiết bị còn trong tồn hiện tại.</div></div>'+
    '<div class="rounded-xl border border-slate-200 p-4"><div class="font-semibold text-sm mb-3">Cơ cấu tồn kho hiện tại</div>'+
    [['Phone',phone],['IoT',iot],['Accessories',access],['Demo',demo]].map(x=>'<div class="flex justify-between py-2 border-b border-slate-100 text-xs"><span>'+x[0]+'</span><b>'+mgFmt(x[1])+'</b></div>').join('')+
    '<p class="text-[11px] text-slate-500 mt-3">Dữ liệu tồn hiện tại chỉ tính cột “Tồn hiện tại” lớn hơn 0; không cộng “Tồn đầu”, “Nhập trong kỳ” hoặc “Đang luân chuyển”.</p></div></div>'+
    '<div class="mt-4 rounded-xl border border-slate-200 overflow-hidden"><div class="p-4 border-b border-slate-100"><div class="font-semibold text-sm">Danh sách cần ưu tiên xử lý</div><p class="text-[11px] text-slate-500 mt-1">Xếp theo số ngày lưu kho cao nhất; doanh số ghép theo tên sản phẩm đã chuẩn hóa từ Center SO + GCSM SO hợp lệ, theo khoảng ngày đang chọn.</p></div>'+
    '<div class="overflow-x-auto"><table class="w-full text-left text-xs"><thead class="bg-slate-50 text-slate-600"><tr><th class="p-2">Sản phẩm</th><th class="p-2 text-right">Tồn &gt;60 ngày</th><th class="p-2 text-right">Ngày tồn cao nhất</th><th class="p-2 text-right">SL bán theo bộ lọc</th><th class="p-2">Hành động gợi ý</th></tr></thead><tbody>'+
    products.slice(0,15).map(p=>'<tr class="border-t border-slate-100"><td class="p-2 font-medium">'+mgEsc(p.name)+'</td><td class="p-2 text-right">'+p.qty+'</td><td class="p-2 text-right font-semibold '+(p.max>=180?'text-rose-600':'text-amber-600')+'">'+p.max+'</td><td class="p-2 text-right">'+(p.sold===null?'<span class="text-slate-400">Chưa khớp tên</span>':mgFmt(p.sold))+'</td><td class="p-2">'+(p.max>=180?'Ưu tiên tư vấn / kích cầu':p.qty>=3?'Đẩy bán kèm / giao chỉ tiêu':'Theo dõi và tư vấn chủ động')+'</td></tr>').join('')+
    '</tbody></table></div></div>'+
    '<div class="text-[11px] text-slate-400 mt-2">Nguồn: hai file tồn kho trên GitHub. Tồn lâu là danh sách IMEI >60 ngày, đã xác nhận '+matchedImeis+'/'+aged.length+' IMEI trùng tồn hiện tại. Không suy diễn giá trị vốn vì file chưa có giá vốn.</div>';
}

const mgFmt=n=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:1}).format(Number(n)||0);
const mgMoney=n=>new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(Number(n)||0);
const mgPct=n=>(Number(n||0)*100).toFixed(1)+'%';
const mgEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mgNorm=v=>String(v||'').normalize('NFD').replace(/[Đđ]/g,'d').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\([^)]*\)/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function mgResolveStaff(v){const raw=String(v||'').trim();if(!raw)return'Chưa xác định';const a=[...(currentData.productivity||[]).map(x=>x.name),...(currentData.kpiReport||[]).map(x=>x.full_name||x.name)];return a.find(x=>mgNorm(x)===mgNorm(raw))||raw.replace(/（[^）]*）|\([^)]*\)/g,'').trim();}
function mgIsEffectiveCenter(r){const s=mgHeaderKey(r?.status||'');return s.includes('hieu luc')&&!/(^| )(khong|het|vo|cho|chua|pending|expired|invalid|not)( |$)/.test(s);}
function mgIsCenterSales(r){const type=mgHeaderKey(r?.export_type||'');return mgIsEffectiveCenter(r)&&(!type||type.includes('ban'));}
function mgIsEligibleGcsm(r){return mgHeaderKey(r?.status||'')==='completed';}
function mgDateAndStaffFilter(rows,src,includeStaff=true){const from=document.getElementById('dashFrom')?.value||'',to=document.getElementById('dashTo')?.value||'',staff=includeStaff?(document.getElementById('dashStaff')?.value||'ALL'):'ALL';return rows.filter(r=>{if(src==='CENTER'?!mgIsCenterSales(r):!mgIsEligibleGcsm(r))return false;const d=String(r.date||r.time||'').slice(0,10);if((from||to)&&!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;if(from&&d<from)return false;if(to&&d>to)return false;if(staff!=='ALL'){const n=src==='CENTER'?mgResolveStaff(r.kpi_staff||r.creator):mgResolveStaff(r.creator);if(mgNorm(n)!==mgNorm(staff))return false;}return true;});}
function mgFiltered(src){const rows=src==='CENTER'?currentData.centerRecords:currentData.gcsmRecords;return mgDateAndStaffFilter(rows,src,true);}
function mgFilteredAllStaff(src){const rows=src==='CENTER'?currentData.centerRecords:currentData.gcsmRecords;return mgDateAndStaffFilter(rows,src,false);}
function mgPersist(){let localSaved=false;try{localStorage.setItem('oppo_shop_dashboard_latest_data_v1',JSON.stringify(currentData));localSaved=true;if(typeof updateStorageBadge==='function')updateStorageBadge(true);}catch(e){console.warn('LocalStorage đầy hoặc không khả dụng; chuyển sang đồng bộ Supabase:',e);}const sync=window.oppoDashboardSync;if(sync&&typeof sync.queueSave==='function'){if(typeof sync.isReady!=='function'||!sync.isReady())return false;sync.queueSave();return true;}return localSaved;}
function mgRecalculateActuals(){if(!currentData||!Array.isArray(currentData.categories))return;const rows=[...mgFilteredAllStaff('CENTER'),...mgFilteredAllStaff('GCSM')],totals={};rows.forEach(r=>{const key=mgHeaderKey(r.type||r.category||'');if(key)totals[key]=(totals[key]||0)+(Number(r.points)||0);});currentData.categories.forEach(c=>{const key=mgHeaderKey(c.key||c.name||'');c.actual=key==='total'?rows.reduce((s,r)=>s+(Number(r.points)||0),0):(totals[key]||0);});}
function mgApplyTargets(){
  try{mgTargets=JSON.parse(localStorage.getItem(MG_TARGET_KEY)||'{}');}catch(e){mgTargets={};}
  const file=currentData.meta?.fileName||'default';
  if(!Object.keys(mgBaseTargets).length||file!==mgBaseFile){
    let saved=null;try{saved=JSON.parse(localStorage.getItem(MG_BASE_KEY)||'null');}catch(e){}
    if(saved&&saved.file===file&&saved.values)mgBaseTargets={...saved.values};
    else {
      const defaults=window.DEFAULT_SHOP_DATA;
      const source=(defaults&&defaults.meta&&defaults.meta.fileName===file&&Array.isArray(defaults.categories))?defaults.categories:currentData.categories;
      mgBaseTargets={};source.forEach(c=>mgBaseTargets[c.key]=Number(c.target)||0);
      try{localStorage.setItem(MG_BASE_KEY,JSON.stringify({file,values:mgBaseTargets}));}catch(e){}
    }
    mgBaseFile=file;
  }
  currentData.categories.forEach(c=>{if(mgBaseTargets[c.key]!==undefined)c.target=mgBaseTargets[c.key];});
  const m=document.getElementById('mgTargetMonth')?.value||new Date().toISOString().slice(0,7),o=mgTargets[m];
  if(o)currentData.categories.forEach(c=>{if(o[c.key]!==undefined)c.target=Number(o[c.key])||0;});
}
function mgTargetEditor(){const e=document.getElementById('mgTargetEditor');if(!e)return;e.innerHTML=currentData.categories.map(c=>'<label class="flex items-center justify-between gap-3 text-sm"><span>'+mgEsc(c.name)+'</span><input type="number" min="0" step="0.1" data-mg-target="'+mgEsc(c.key)+'" value="'+Number(c.target||0)+'" class="w-32 border rounded-lg px-2 py-1.5 text-right"></label>').join('');}
function mgPopulateStaff(){const e=document.getElementById('dashStaff'),old=e.value,m=new Map();[...currentData.centerRecords.map(r=>mgResolveStaff(r.kpi_staff||r.creator)),...currentData.gcsmRecords.map(r=>mgResolveStaff(r.creator)),...currentData.productivity.map(p=>p.name)].filter(Boolean).forEach(n=>m.set(mgNorm(n),n));e.innerHTML='<option value="ALL">Tất cả nhân viên</option>'+[...m.values()].sort((a,b)=>a.localeCompare(b,'vi')).map(n=>'<option value="'+mgEsc(n)+'">'+mgEsc(n)+'</option>').join('');if([...e.options].some(o=>o.value===old))e.value=old;}
function mgRenderProducts(){const m=new Map(),add=(r,s)=>{const n=s==='CENTER'?(r.model||r.product):(r.product||r.model);if(!n)return;const x=m.get(n)||{name:n,type:r.type||r.category||'Khác',qty:0,rev:0,points:0};x.qty+=Number(r.qty)||0;x.rev+=s==='CENTER'?Number(r.retail_revenue||r.receivable)||0:Number(r.retail_price)||0;x.points+=Number(r.points)||0;m.set(n,x);};mgFiltered('CENTER').filter(mgIsCenterSales).forEach(r=>add(r,'CENTER'));mgFiltered('GCSM').forEach(r=>add(r,'GCSM'));const a=[...m.values()].sort((x,y)=>y.points-x.points||y.rev-x.rev);document.getElementById('mgProductBody').innerHTML=a.map(x=>'<tr><td class="p-2 font-semibold">'+mgEsc(x.name)+'</td><td class="p-2">'+mgEsc(x.type)+'</td><td class="p-2 text-right">'+mgFmt(x.qty)+'</td><td class="p-2 text-right">'+mgMoney(x.rev)+'</td><td class="p-2 text-right font-bold text-emerald-700">'+mgFmt(x.points)+'</td></tr>').join('')||'<tr><td colspan="5" class="p-4 text-center">Không có dữ liệu</td></tr>';}
function mgRenderStaff(){const m=new Map(),add=(n,s,p,v)=>{n=mgResolveStaff(n);const k=mgNorm(n),x=m.get(k)||{name:n,c:0,g:0,p:0,v:0};x[s]+=Number(p)||0;x.p+=Number(p)||0;x.v+=Number(v)||0;m.set(k,x);};mgFiltered('CENTER').filter(mgIsCenterSales).forEach(r=>add(r.kpi_staff||r.creator,'c',r.points,r.receivable||r.retail_revenue));mgFiltered('GCSM').forEach(r=>add(r.creator,'g',r.points,r.retail_price));const a=[...m.values()].sort((x,y)=>y.p-x.p),t=a.reduce((s,x)=>s+x.p,0);document.getElementById('mgStaffBody').innerHTML=a.map(x=>'<tr><td class="p-2 font-semibold">'+mgEsc(x.name)+'</td><td class="p-2 text-right">'+mgFmt(x.c)+'</td><td class="p-2 text-right">'+mgFmt(x.g)+'</td><td class="p-2 text-right font-bold text-emerald-700">'+mgFmt(x.p)+'</td><td class="p-2 text-right">'+mgMoney(x.v)+'</td><td class="p-2 text-right">'+mgPct(t?x.p/t:0)+'</td></tr>').join('')||'<tr><td colspan="6" class="p-4 text-center">Không có dữ liệu</td></tr>';}

function mgRenderStaffAssessment(){
  const root=document.getElementById('mgStaffAssessment');if(!root||!currentData)return;
  const staffSelect=document.getElementById('dashStaff'),selectedStaff=staffSelect?.value||'ALL';
  if(staffSelect)staffSelect.value='ALL';
  const rows=[];
  mgFiltered('CENTER').filter(mgIsCenterSales).forEach(r=>rows.push({name:mgResolveStaff(r.kpi_staff||r.creator),source:'CENTER',points:Number(r.points)||0,revenue:Number(r.retail_revenue||r.receivable)||0,qty:Number(r.qty)||0,product:r.model||r.product||'Chưa rõ',category:r.type||r.category||'Khác'}));
  mgFiltered('GCSM').forEach(r=>rows.push({name:mgResolveStaff(r.creator),source:'GCSM',points:Number(r.points)||0,revenue:Number(r.retail_price)||0,qty:Number(r.qty)||0,product:r.product||r.model||'Chưa rõ',category:r.type||r.category||'Khác'}));
  if(staffSelect)staffSelect.value=selectedStaff;
  const map=new Map();
  rows.forEach(r=>{
    const key=mgNorm(r.name);if(!key)return;
    const x=map.get(key)||{name:r.name,centerPoints:0,gcsmPoints:0,points:0,revenue:0,orders:0,qty:0,categories:new Map(),products:new Map()};
    if(r.source==='CENTER')x.centerPoints+=r.points;else x.gcsmPoints+=r.points;
    x.points+=r.points;x.revenue+=r.revenue;x.orders++;x.qty+=r.qty;
    const c=x.categories.get(r.category)||{points:0,qty:0};c.points+=r.points;c.qty+=r.qty;x.categories.set(r.category,c);
    const p=x.products.get(r.product)||{points:0,qty:0};p.points+=r.points;p.qty+=r.qty;x.products.set(r.product,p);
    map.set(key,x);
  });
  const allStaff=[...map.values()].sort((a,b)=>b.points-a.points||b.revenue-a.revenue);
  const staff=selectedStaff==='ALL'?allStaff:allStaff.filter(x=>mgNorm(x.name)===mgNorm(selectedStaff));
  const teamPoints=allStaff.reduce((s,x)=>s+x.points,0),teamRevenue=allStaff.reduce((s,x)=>s+x.revenue,0);
  if(!staff.length){root.innerHTML='<div class="rounded-xl border border-dashed border-slate-200 p-5 text-sm text-slate-500 text-center">Chưa có giao dịch phù hợp để đánh giá. Hãy kiểm tra bộ lọc hoặc upload Center SO / GCSM SO.</div>';return;}
  const cards=staff.map(x=>{
    const i=allStaff.indexOf(x);
    const share=teamPoints?x.points/teamPoints:0,revShare=teamRevenue?x.revenue/teamRevenue:0;
    const topCat=[...x.categories.entries()].sort((a,b)=>b[1].points-a[1].points)[0];
    const weakCats=[...currentData.categories].filter(c=>c.key!=='TOTAL'&&Number(c.target)>0).map(c=>{const norm=mgNorm(c.key+' '+c.name);const found=[...x.categories.entries()].find(([name])=>mgNorm(name)===mgNorm(c.name)||mgNorm(name)===mgNorm(c.key));return {name:c.name,points:found?found[1].points:0};}).sort((a,b)=>a.points-b.points);
    const strongest=topCat?topCat[0]:'Chưa xác định';
    const weakest=weakCats.find(c=>c.points===0)||weakCats[0];
    const rank=i===0?'Dẫn đầu':i<Math.max(2,Math.ceil(allStaff.length/3))?'Nhóm khá':'Cần cải thiện';
    let verdict,plan;
    if(i===0&&share>=.25){verdict='Nhân sự dẫn đầu';plan=['Duy trì nhịp bán và chia sẻ cách tư vấn / chốt đơn hiệu quả cho đội nhóm.','Tiếp tục khai thác nhóm '+strongest+' nhưng mở rộng thêm nhóm hàng khác để cân bằng điểm.','Theo dõi doanh thu và chất lượng từng giao dịch; duy trì chăm sóc sau bán.'];}
    else if(x.points===0){verdict='Chưa phát sinh điểm';plan=['Rà soát các giao dịch chưa ghi nhận điểm và kiểm tra thông tin người lên đơn.','Chủ động tiếp cận khách, khai thác nhu cầu Phone, IoT và phụ kiện phù hợp.','Trưởng ca hỗ trợ thực hành tư vấn và theo dõi kết quả theo ngày.'];}
    else if(share<.1||i>=Math.ceil(allStaff.length*.67)){verdict='Cần tăng tốc';plan=['Tăng số lượt tiếp cận và theo sát khách có nhu cầu; đặt mục tiêu giao dịch mỗi ca.','Ưu tiên cải thiện nhóm '+(weakest?weakest.name:'đang có điểm thấp')+'; chủ động giới thiệu giải pháp phù hợp, không bán ép.','Rà soát kết quả cuối ngày, tìm nguyên nhân đơn chưa chốt và xin hỗ trợ xử lý tình huống.'];}
    else {verdict='Đang có đóng góp tốt';plan=['Duy trì hiệu suất hiện tại và nâng tỷ lệ chuyển đổi từ khách tư vấn sang giao dịch.','Tập trung phát triển thêm nhóm '+(weakest?weakest.name:strongest)+' để tăng độ đa dạng doanh số và điểm.','Tận dụng sản phẩm bán tốt để tư vấn phụ kiện / IoT phù hợp, tăng giá trị đơn hàng.'];}
    const topProducts=[...x.products.entries()].sort((a,b)=>b[1].qty-a[1].qty).slice(0,2).map(([n])=>n);
    const topProductText=topProducts.length?topProducts.map(mgEsc).join(' • '):'Chưa có sản phẩm nổi bật';
    return '<article class="rounded-xl border border-slate-200 overflow-hidden">'+
      '<div class="flex flex-col md:flex-row md:items-center md:justify-between gap-2 bg-slate-50 px-4 py-3 border-b border-slate-100">'+
      '<div><div class="font-bold text-sm text-slate-900">'+(i+1)+'. '+mgEsc(x.name)+'</div><div class="text-[11px] text-slate-500 mt-0.5">Xếp hạng '+(i+1)+'/'+allStaff.length+' • '+mgEsc(rank)+' • '+mgEsc(verdict)+'</div></div>'+
      '<div class="text-sm font-extrabold text-emerald-700">'+mgFmt(x.points)+' điểm <span class="text-xs font-medium text-slate-500">('+mgPct(share)+' tổng điểm đội nhóm)</span></div></div>'+
      '<div class="grid grid-cols-2 lg:grid-cols-5 gap-2 p-3">'+
      [['Center SO',mgFmt(x.centerPoints)+' điểm'],['GCSM SO',mgFmt(x.gcsmPoints)+' điểm'],['Doanh thu',mgMoney(x.revenue)],['Giao dịch',mgFmt(x.orders)],['Số lượng',mgFmt(x.qty)+' sản phẩm']].map(z=>'<div class="rounded-lg bg-white border border-slate-100 p-2"><div class="text-[10px] text-slate-500">'+z[0]+'</div><div class="text-xs font-bold text-slate-800 mt-1">'+z[1]+'</div></div>').join('')+
      '</div><div class="grid grid-cols-1 lg:grid-cols-2 gap-3 px-4 pb-4">'+
      '<div class="rounded-lg border border-slate-100 p-3"><div class="text-xs font-bold text-slate-700 mb-2">Nhận xét kết quả</div><p class="text-xs text-slate-600">Đóng góp '+mgPct(share)+' tổng điểm và '+mgPct(revShare)+' doanh thu của đội nhóm. Nhóm hàng đóng góp tốt nhất: <b>'+mgEsc(strongest)+'</b>.</p><p class="text-[11px] text-slate-500 mt-2">Sản phẩm nổi bật theo số lượng: '+topProductText+'.</p></div>'+
      '<div class="rounded-lg border border-emerald-100 bg-emerald-50/40 p-3"><div class="text-xs font-bold text-slate-700 mb-2">Kế hoạch hành động đề xuất</div><ol class="list-decimal pl-4 space-y-1 text-xs text-slate-600">'+plan.map(p=>'<li>'+mgEsc(p)+'</li>').join('')+'</ol></div></div></article>';
  }).join('');
  root.innerHTML='<div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">'+
    '<div class="rounded-xl bg-slate-50 p-3"><div class="text-[11px] text-slate-500">Nhân viên có giao dịch</div><div class="text-xl font-extrabold mt-1">'+staff.length+'</div></div>'+
    '<div class="rounded-xl bg-slate-50 p-3"><div class="text-[11px] text-slate-500">Tổng điểm đội nhóm</div><div class="text-xl font-extrabold mt-1">'+mgFmt(teamPoints)+'</div></div>'+
    '<div class="rounded-xl bg-slate-50 p-3"><div class="text-[11px] text-slate-500">Tổng doanh thu</div><div class="text-lg font-extrabold mt-1">'+mgMoney(teamRevenue)+'</div></div>'+
    '<div class="rounded-xl bg-slate-50 p-3"><div class="text-[11px] text-slate-500">Tổng giao dịch</div><div class="text-xl font-extrabold mt-1">'+mgFmt(rows.length)+'</div></div></div>'+cards;
}

function mgRenderService(){if(!document.getElementById('mgServiceCards')||!document.getElementById('mgServiceStaff'))return;const note='<div class="col-span-full rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">Chưa cập nhật dữ liệu vận hành dịch vụ. Khu vực này sẽ được mở khi có file nguồn phù hợp.</div>';document.getElementById('mgServiceCards').innerHTML=note;document.getElementById('mgServiceStaff').innerHTML='<tr><td colspan="5" class="p-4 text-center text-slate-500">Chưa cập nhật dữ liệu vận hành dịch vụ.</td></tr>';}
function mgRenderAlerts(){const a=[];currentData.categories.filter(c=>c.key!=='TOTAL'&&c.target>0&&c.actual<c.target).forEach(c=>a.push([c.name+' còn thiếu '+mgFmt(c.target-c.actual),'Hoàn thành '+mgPct(c.actual/c.target),c.actual/c.target<.8]));if(!currentData.centerRecords.length)a.push(['Chưa có dữ liệu Center SO','Upload dữ liệu Center SO để theo dõi bán hàng.',true]);if(!currentData.gcsmRecords.length)a.push(['Chưa có dữ liệu GCSM SO','Upload dữ liệu GCSM SO để theo dõi dịch vụ.',true]);if(!a.length)a.push(['Các nhóm KPI đang đạt kế hoạch','Tiếp tục theo dõi tiến độ.',false]);document.getElementById('mgAlerts').innerHTML=a.map(x=>'<div class="rounded-xl border p-3 '+(x[2]?'border-amber-200 bg-amber-50':'border-emerald-200 bg-emerald-50')+'"><div class="font-semibold text-sm">'+mgEsc(x[0])+'</div><div class="text-xs mt-1">'+mgEsc(x[1])+'</div></div>').join('');}
function mgRenderOverviewInsights(){
  const root=document.getElementById('mgOverviewInsights');if(!root||!currentData)return;
  const esc=mgEsc,items=[];
  const month=document.getElementById('mgTargetMonth')?.value||new Date().toISOString().slice(0,7);
  const [yy,mm]=month.split('-').map(Number),daysInMonth=new Date(yy,mm,0).getDate();
  const now=new Date(),isCurrent=now.getFullYear()===yy&&(now.getMonth()+1)===mm;
  const elapsed=isCurrent?Math.min(now.getDate(),daysInMonth):((new Date(yy,mm,0)<new Date(now.getFullYear(),now.getMonth(),1))?daysInMonth:0);
  const remaining=Math.max(0,daysInMonth-elapsed);
  const total=currentData.categories.find(c=>c.key==='TOTAL');
  if(total&&Number(total.target)>0){
    const gap=Math.max(0,Number(total.target)-Number(total.actual));
    const rate=Number(total.actual)/Number(total.target);
    const needed=remaining>0?gap/remaining:gap;
    const pace=elapsed>0?Number(total.actual)/elapsed:0;
    items.push({level:rate>=1?'good':rate<.8?'high':'warn',title:rate>=1?'Đã hoàn thành Target tổng điểm':('Tiến độ tổng điểm đạt '+mgPct(rate)),body:rate>=1?'Tiếp tục duy trì nhịp bán và tập trung giữ chất lượng doanh thu.':'Còn thiếu '+mgFmt(gap)+' điểm. '+(remaining>0?'Cần đạt trung bình '+mgFmt(needed)+' điểm/ngày trong '+remaining+' ngày còn lại.':'Đã hết thời gian tháng; cần rà soát kết quả và kế hoạch bù.'),action:rate>=1?'Duy trì hiệu suất, ưu tiên nhóm hàng có biên độ đóng góp tốt.':(pace>=needed&&elapsed>0?'Tốc độ hiện tại đang đáp ứng nhịp cần thiết; duy trì và kiểm tra hằng ngày.':'Ưu tiên chiến dịch bán theo ngày, giao chỉ tiêu điểm còn thiếu cho từng ca và theo dõi cuối ngày.')});
  }
  const behind=currentData.categories.filter(c=>c.key!=='TOTAL'&&Number(c.target)>0&&Number(c.actual)<Number(c.target)).sort((a,b)=>(Number(a.actual)/Number(a.target))-(Number(b.actual)/Number(b.target)));
  if(behind.length){
    const c=behind[0],gap=Number(c.target)-Number(c.actual),pct=Number(c.actual)/Number(c.target),perDay=remaining>0?gap/remaining:gap;
    items.push({level:pct<.8?'high':'warn',title:'Ưu tiên kéo nhóm '+c.name,body:'Đạt '+mgPct(pct)+', còn thiếu '+mgFmt(gap)+' điểm'+(remaining>0?' (cần '+mgFmt(perDay)+' điểm/ngày).':'.'),action:'Tập trung tư vấn đúng nhu cầu ở nhóm '+c.name+', đặt mục tiêu theo ca/ngày và rà soát đơn phát sinh để không bỏ sót điểm.'});
  } else if(!behind.length) items.push({level:'good',title:'Các nhóm hàng đều đạt Target',body:'Không ghi nhận nhóm hàng nào đang dưới chỉ tiêu.',action:'Duy trì độ phủ sản phẩm, tiếp tục bán kèm phụ kiện và gói dịch vụ phù hợp.'});
  const center=mgFilteredAllStaff('CENTER'),gcsm=mgFilteredAllStaff('GCSM');
  const staffMap=new Map();
  const add=(name,points)=>{const resolved=mgResolveStaff(name),key=mgNorm(resolved);if(!key)return;const x=staffMap.get(key)||{name:resolved,points:0,orders:0};x.points+=Number(points)||0;x.orders++;staffMap.set(key,x);};
  center.forEach(r=>add(r.kpi_staff||r.creator,r.points));gcsm.forEach(r=>add(r.creator,r.points));
  const staff=[...staffMap.values()].sort((a,b)=>b.points-a.points),top=staff[0],totalStaffPoints=staff.reduce((s,x)=>s+x.points,0);
  if(top&&staff.length>1){
    const share=totalStaffPoints?top.points/totalStaffPoints:0;
    items.push({level:'info',title:'Đóng góp nhân sự & phân bổ bán hàng',body:'Nhân sự dẫn đầu: '+top.name+' với '+mgFmt(top.points)+' điểm ('+mgPct(share)+' tổng điểm giao dịch trong bộ lọc). Có '+staff.length+' nhân sự phát sinh giao dịch.',action:'Chia sẻ cách tư vấn/chốt đơn hiệu quả của nhân sự dẫn đầu; cân bằng cơ hội bán hàng và hỗ trợ nhân sự có ít giao dịch hơn.'});
  } else if(!staff.length) {
    items.push({level:'warn',title:'Chưa có giao dịch để đánh giá nhân sự',body:'Không tìm thấy giao dịch phù hợp với bộ lọc hiện tại.',action:'Kiểm tra khoảng ngày, nhân viên đang lọc và dữ liệu Center SO / GCSM SO đã upload.'});
  }
  const products=new Map();
  [...center.map(r=>({...r,_src:'CENTER'})),...gcsm.map(r=>({...r,_src:'GCSM'}))].forEach(r=>{const name=r.model||r.product;if(!name)return;const x=products.get(name)||{name,points:0,qty:0};x.points+=Number(r.points)||0;x.qty+=Number(r.qty)||0;products.set(name,x);});
  const best=[...products.values()].sort((a,b)=>b.points-a.points)[0];
  if(best)items.push({level:'info',title:'Sản phẩm đang đóng góp tốt',body:best.name+' dẫn đầu với '+mgFmt(best.points)+' điểm, '+mgFmt(best.qty)+' sản phẩm theo bộ lọc.',action:'Kiểm tra tồn kho và duy trì tư vấn sản phẩm/model bán tốt; kết hợp bán kèm nhóm hàng đang hụt Target.'});
  const styles={high:'border-rose-200 bg-rose-50',warn:'border-amber-200 bg-amber-50',good:'border-emerald-200 bg-emerald-50',info:'border-sky-200 bg-sky-50'};
  const labels={high:'Cần ưu tiên',warn:'Cần theo dõi',good:'Tích cực',info:'Gợi ý quản lý'};
  root.innerHTML=items.map(x=>'<article class="rounded-xl border p-4 '+styles[x.level]+'"><div class="flex items-center justify-between gap-2"><h4 class="font-bold text-sm text-slate-900">'+esc(x.title)+'</h4><span class="shrink-0 text-[10px] font-bold uppercase">'+labels[x.level]+'</span></div><p class="text-xs text-slate-700 mt-2">'+esc(x.body)+'</p><p class="text-xs font-semibold text-slate-800 mt-2">Đề xuất: '+esc(x.action)+'</p></article>').join('');
}
function mgRenderAll(){if(!currentData)return;mgApplyTargets();mgPopulateStaff();mgRenderProducts();mgRenderStaff();mgRenderStaffAssessment();mgRenderService();mgRenderAlerts();mgRenderOverviewInsights();mgRenderInventory();mgTargetEditor();if(window.oppoDashboardSync)window.oppoDashboardSync.applyPermissions();}
function mgWithFilteredRecords(fn){const c=currentData.centerRecords,g=currentData.gcsmRecords;try{currentData.centerRecords=mgFiltered('CENTER');currentData.gcsmRecords=mgFiltered('GCSM');fn();}finally{currentData.centerRecords=c;currentData.gcsmRecords=g;}}
function mgRefreshFilteredViews(){if(typeof window.renderCharts==='function')window.renderCharts();if(typeof window.renderTopProducts==='function')window.renderTopProducts();if(typeof window.renderTransactionsTable==='function')window.renderTransactionsTable();}
function mgDate(v){if(v instanceof Date){const d=new Date(v.getTime()-v.getTimezoneOffset()*60000);return d.toISOString().slice(0,16).replace('T',' ');}return String(v||'').slice(0,19);}
function mgNum(v){const n=typeof v==='number'?v:parseFloat(String(v??0).replace(/,/g,''));return Number.isFinite(n)?n:0;}
function mgText(v){return v==null?'':String(v).trim();}
function mgHeaderKey(v){return String(v??'').replace(/[\u00a0\u202f]/g,' ').normalize('NFD').replace(/[Đđ]/g,'d').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();}
function mgFindHeader(sheet,src){
  const grid=XLSX.utils.sheet_to_json(sheet,{header:1,defval:null,blankrows:false});
  const sets=src==='CENTER'?[['don hang chi tiet','don hang tong','order details'],['ngay xuat ban','ngay ban','sales date'],['nguoi len don','created by','seller']]:[['sales order no','sales order number','so ban hang'],['created by','nguoi tao','seller'],['sales product name','product name','ten san pham']];
  let best=null,bestScore=0;
  for(let i=0;i<Math.min(grid.length,25);i++){const headers=(grid[i]||[]).map(mgHeaderKey);const score=sets.reduce((n,aliases)=>n+(headers.some(h=>aliases.some(a=>h===a||h.includes(a)))?1:0),0);if(score>bestScore){bestScore=score;best={row:i,headers:grid[i]||[]};}if(score===sets.length)return best;}
  return bestScore>=2?best:null;
}
const MG_RULE_ROWS=[["Find N6",9,"PHONE"],["Find X9 Ultra",9,"PHONE"],["Find X9s 12GB+256GB",7,"PHONE"],["Find X9s 12GB+512GB",7,"PHONE"],["Find X9 16GB+512GB",7,"PHONE"],["Find X9 12+256",8,"PHONE"],["Reno16 Pro 5G 12GB+256GB",7,"PHONE"],["Reno16 5G 8GB+256GB",5,"PHONE"],["Reno16 F 5G 8GB+256GB",5,"PHONE"],["Reno16 F 5G 8GB+128GB",6,"PHONE"],["Reno15 F 5G 12GB+256GB",5,"PHONE"],["Reno15 Pro 5G 12GB+256GB",8,"PHONE"],["Reno15 5G 12GB+256GB",8,"PHONE"],["Reno15 5G 8GB+256GB",8,"PHONE"],["A7 Pro 5G 8GB+256GB",6,"PHONE"],["A7 Pro 5G 8GB+128GB",6,"PHONE"],["A7 Pro 5G 6GB+256GB",6,"PHONE"],["A6 Pro 5G 12GB+256GB",3,"PHONE"],["A6 Pro 5G 8GB+256GB",3,"PHONE"],["A6 8GB+128GB",3,"PHONE"],["A6 Pro 8GB+256GB",3,"PHONE"],["A6t Pro 8GB+128GB",3,"PHONE"],["A6 Pro 8GB+128GB",2,"PHONE"],["A6x 6GB+256GB",2,"PHONE"],["A6x 4GB+128GB",2,"PHONE"],["A6x 4GB+64GB",2,"PHONE"],["A6c 4GB+128GB",2,"PHONE"],["A6c 4GB+64GB",2,"PHONE"],["A5i 4GB+64GB",2,"PHONE"],["A6t 6GB+256GB",2,"PHONE"],["A6t 4GB+128GB",2,"PHONE"],["A6t 4GB+64GB",2,"PHONE"],["Enco Buds 2",2,"TAI NGHE"],["Enco Buds 2 Pro",2,"TAI NGHE"],["Enco Buds3 Pro",2,"TAI NGHE"],["Enco Buds3",2,"TAI NGHE"],["Enco Air 3",2,"TAI NGHE"],["Enco Air 2 Pro",2,"TAI NGHE"],["Enco Air 4",3,"TAI NGHE"],["Enco Air 4 Pro",3,"TAI NGHE"],["Enco Air5",3,"TAI NGHE"],["Enco Air5s",3,"TAI NGHE"],["Enco Air 5 Pro",3,"TAI NGHE"],["Enco X3S",5,"TAI NGHE"],["Enco Clip2",5,"TAI NGHE"],["Pad Neo 6GB",2,"PAD"],["Pad Neo 8GB",2,"PAD"],["Pad SE Wifi (4-128)",4,"PAD"],["Pad SE Wifi (4-128) Mate",4,"PAD"],["Pad SE LTE (4-128)",4,"PAD"],["Pad SE LTE (8-256) Mate",4,"PAD"],["Pad 3",7,"PAD"],["Pad 5",8,"PAD"],["OPPO Watch X2",8,"WATCH"],["OPPO Watch X2 Mini",8,"WATCH"],["OPPO Watch S (OWWE262)",8,"WATCH"],["OPPO Watch X3",9,"WATCH"],["OPPO Bubble",8,null],["Miếng dán có phí",1,null],["Sạc dự phòng",2,null],["Ốp Lưng",3,"ỐP LƯNG"],["Oppo Care",4,null],["Ống kính Tele OPPO Hasselblad Earth Explorer Kit",5,null],["Find X10 Pro Max 16GB+512GB",9,"Phone"],["Find X10 Pro Max in Titanium Grey Hasselblad Teleconverter Kit",5,null],["Find X10 12GB+256GB",8,"Phone"],["Find X10 12GB+512GB",8,"Phone"]];
const MG_RULE_MAP=new Map(MG_RULE_ROWS.map(([model,points,type])=>[mgHeaderKey(model),{model,points,type}]));
const MG_CENTER_RULE_MAP=new Map();
const MG_RULE_URL='https://raw.githubusercontent.com/herodoan-tg/opposervicestore-tg/main/Rule-GCSM.csv?v=20261217';
const MG_CENTER_RULE_URL='https://raw.githubusercontent.com/herodoan-tg/opposervicestore-tg/main/Rule-NEWT12.csv?v=20261217';
let MG_RULE_LOAD_PROMISE=null,MG_RULES_LOADED=false;
async function mgLoadRuleCsv(options={}){
  if(MG_RULE_LOAD_PROMISE){
    const result=await MG_RULE_LOAD_PROMISE;
    if(options.apply!==false)mgApplyRuleMapToRecords({persist:options.persist===true});
    return result;
  }
  if(MG_RULES_LOADED){
    if(options.apply!==false)mgApplyRuleMapToRecords({persist:options.persist===true});
    return {centerCount:MG_CENTER_RULE_MAP.size,gcsmCount:MG_RULE_MAP.size,errors:[]};
  }
  MG_RULE_LOAD_PROMISE=(async()=>{
    const errors=[];
    let centerCount=0,gcsmCount=0;
    try{
      const res=await fetch(MG_CENTER_RULE_URL,{cache:'force-cache'});
      if(!res.ok)throw new Error('HTTP '+res.status);
      const rows=mgCsvRows(await res.text()),next=new Map();
      rows.forEach(row=>{
        const keys=Object.keys(row),model=mgText(mgGet(row,keys,['Sản phẩm','Tên sản phẩm','Product'])),points=mgNum(mgGet(row,keys,['Điểm','Points','Điểm tổng kết']));
        if(model&&Number.isFinite(points)&&points>=0)next.set(mgHeaderKey(model),{model,points});
      });
      if(!next.size)throw new Error('Không tìm thấy cột Sản phẩm và Điểm hợp lệ trong Rule-NEWT12.csv');
      MG_CENTER_RULE_MAP.clear();next.forEach((v,k)=>MG_CENTER_RULE_MAP.set(k,v));centerCount=next.size;
    }catch(err){errors.push('Center SO: '+err.message);console.warn('Không tải được Rule-NEWT12.csv:',err);}
    try{
      const res=await fetch(MG_RULE_URL,{cache:'force-cache'});
      if(!res.ok)throw new Error('HTTP '+res.status);
      const rows=mgCsvRows(await res.text()),next=new Map();
      rows.forEach(row=>{
        const keys=Object.keys(row),model=mgText(mgGet(row,keys,['Sản phẩm','Tên sản phẩm','Product'])),points=mgNum(mgGet(row,keys,['Điểm','Points','Điểm tổng kết'])),paidRule=mgText(mgGet(row,keys,['Paid amount (receivable after deduction)','Paid amount','Điều kiện thu phí']));
        if(model&&Number.isFinite(points)&&points>=0)next.set(mgHeaderKey(model),{model,points,type:'GCSM',paidRule});
      });
      if(!next.size)throw new Error('Không tìm thấy các cột Sản phẩm và Điểm hợp lệ trong Rule-GCSM.csv');
      MG_RULE_MAP.clear();next.forEach((v,k)=>MG_RULE_MAP.set(k,v));gcsmCount=next.size;
    }catch(err){errors.push('GCSM SO: '+err.message);console.warn('Không tải được Rule-GCSM.csv:',err);}
    MG_RULES_LOADED=!!(centerCount||gcsmCount);
    return {centerCount,gcsmCount,errors};
  })();
  const result=await MG_RULE_LOAD_PROMISE;
  if(options.apply!==false)mgApplyRuleMapToRecords({persist:options.persist===true});
  if(options.render===true&&typeof renderAll==='function')renderAll();
  if(options.notify===true&&typeof showToast==='function'){
    if(result.centerCount||result.gcsmCount)showToast('Đã đồng bộ Rule: Center SO '+result.centerCount+' dòng (Rule-NEWT12) • GCSM SO '+result.gcsmCount+' dòng (Rule-GCSM.csv).','success');
    else showToast('Không tải được bộ quy tắc tính điểm: '+result.errors.join(' | '),'error');
  }
  return result;
}
window.mgLoadRuleCsv=mgLoadRuleCsv;
function mgRuleFor(model){
  const key=mgHeaderKey(model);if(!key)return null;
  const exact=MG_RULE_MAP.get(key);if(exact)return exact;
  const matches=[...MG_RULE_MAP.entries()]
    .filter(([ruleKey])=>ruleKey.length>=8&&key.includes(ruleKey))
    .sort((a,b)=>b[0].length-a[0].length);
  return matches[0]?.[1]||null;
}
function mgCenterRuleFor(model){
  const key=mgHeaderKey(model);if(!key)return null;
  const exact=MG_CENTER_RULE_MAP.get(key);if(exact)return exact;
  const matches=[...MG_CENTER_RULE_MAP.entries()]
    .filter(([ruleKey])=>ruleKey.length>=8&&key.includes(ruleKey))
    .sort((a,b)=>b[0].length-a[0].length);
  return matches[0]?.[1]||null;
}
function mgApplyRuleMapToRecords(options={}){
  (currentData?.centerRecords||[]).forEach(r=>{
    if(!MG_CENTER_RULE_MAP.size)return;
    const model=mgCenterRuleModel(r.product||r.model),rule=mgCenterRuleFor(model);
    r.ruleMatched=!!rule;r.points=rule?Number(rule.points)||0:0;
    if(rule){r.model=rule.model;r.type=mgCenterRuleCategory(rule.model,r.category||r.type,rule);}
  });
  (currentData?.gcsmRecords||[]).forEach(r=>{
    const ruleType=mgGcsmRuleType(r),rule=mgRuleFor(ruleType);
    r.ruleType=ruleType||rule?.model||'';r.points=rule?Number(rule.points)||0:0;
    if(rule){r.model=rule.model;r.type=mgGcsmDashboardGroup(ruleType)||rule.type||r.type;}
  });
  if(options.persist!==false&&typeof mgPersist==='function')mgPersist();
}
function mgCenterRuleModel(product){
  const p=String(product??'').trim();
  if(!p||mgHeaderKey(p).includes('tui giay'))return '';
  return p;
}
function mgCenterRuleCategory(model,sourceCategory,rule){
  const key=mgHeaderKey(rule?.model||model);
  // Kits and smart-display accessories retain the source category when supplied.
  if(key.includes('teleconverter kit')||key.includes('ong kinh tele')||key.includes('bubble'))return mgCenterSourceCategory(sourceCategory);
  if(/^(find|reno|a[0-9]|a6t|a6x|a6c|a5i)( |$)/.test(key))return 'PHONE';
  if(key.includes('pad'))return 'PAD';
  if(key.includes('watch'))return 'WATCH';
  if(key.includes('enco')||key.includes('tai nghe'))return 'TAI NGHE';
  if(key.includes('op lung')||key.includes('protective case'))return 'ỐP LƯNG';
  if(key.includes('mieng dan')||key.includes('cuong luc')||key.includes('protective film'))return 'MDCL';
  if(key.includes('sac du phong')||key.includes('power bank'))return 'SẠC DỰ PHÒNG';
  if(key.includes('oppo care'))return 'OPPO CARE';
  return mgCenterSourceCategory(sourceCategory);
}
function mgCenterSourceCategory(value){
  const key=mgHeaderKey(value);
  if(!key)return '';
  if(key.includes('phone')||key.includes('dien thoai')||key.includes('mobile'))return 'PHONE';
  if(key.includes('tai nghe')||key.includes('earbud')||key.includes('headphone'))return 'TAI NGHE';
  if(key.includes('pad')||key.includes('tablet'))return 'PAD';
  if(key.includes('watch')||key.includes('dong ho'))return 'WATCH';
  if(key.includes('op lung')||key.includes('case'))return 'ỐP LƯNG';
  if(key.includes('mieng dan')||key.includes('cuong luc')||key==='mdcl')return 'MDCL';
  if(key.includes('sac du phong')||key==='power bank')return 'SẠC DỰ PHÒNG';
  if(key.includes('oppo care'))return 'OPPO CARE';
  return String(value||'').trim();
}
function mgGcsmRuleType(r){
  const status=mgHeaderKey(r.status),amount=mgNum(r.receivable);
  // GCSM scoring is limited to paid transactions and the four categories/products in Rule-GCSM.csv.
  if(status!=='completed'||!(amount>0))return '';
  const level=mgText(r.level3),product=mgText(r.product||r.sales_product_name);
  const productKey=mgHeaderKey(product),levelKey=mgHeaderKey(level);
  const levelRule=mgRuleFor(level),productRule=mgRuleFor(product);
  // Rule-GCSM stores warranty keys as "Warranty service&<Sales Product Name>".
  // Combine AP + AQ to match the rule row exactly.
  if(productKey.includes('screen protection plan')||productKey.includes('extended warranty plan')){
    const warrantyKey=(level||'Warranty service')+'&'+product;
    const warrantyRule=mgRuleFor(warrantyKey);
    return warrantyRule?warrantyRule.model:(productRule?productRule.model:'');
  }
  // Paid Film / Power bank are identified from Level 3 classification (AP).
  return levelRule?levelRule.model:(productRule?productRule.model:'');
}
function mgGcsmDashboardGroup(ruleType){
  const key=mgHeaderKey(ruleType);
  if(key==='paid film')return 'MDCL';
  if(key==='power bank')return 'SẠC DỰ PHÒNG';
  if(key.includes('warranty service'))return 'OPPO CARE';
  return '';
}
function mgIsCenterSales(r){const type=String(r.export_type||'').trim().toLowerCase(),status=String(r.status||'').trim().toLowerCase();return (!type||type.includes('bán'))&&(!status||status.includes('hiệu lực'));}
function mgGet(row,headers,aliases){const normalized=headers.map(mgHeaderKey);for(const alias of aliases){const a=mgHeaderKey(alias),i=normalized.findIndex(h=>h===a||h.includes(a));if(i>=0){const key=headers[i];if(row[key]!==undefined&&row[key]!==null&&String(row[key]).trim()!=='')return row[key];}}return null;}
function mgOrderValue(row,headers,src){
  // CENTER source uses two levels: "Đơn hàng tổng" (parent order)
  // and "Đơn hàng chi tiết" (line/detail order). Prefer the detail ID,
  // then fall back to the parent ID when the detail cell is empty.
  const aliases=src==='CENTER'
    ? ['Đơn hàng chi tiết','Đơn hàng tổng','Mã đơn hàng','Mã đơn','Số đơn hàng','Số đơn','Mã giao dịch','Mã đơn bán hàng','Order No','Order number','Order ID','Order Code','Order details','Sales order']
    : ['Sales order No.','Sales order number','Sales order No','SO number','Order ID','Order Code','Mã đơn hàng','Mã đơn','Số đơn hàng','Mã giao dịch'];
  const normalized=new Map();
  for(const h of headers){
    const key=mgHeaderKey(h);
    if(key && row[h]!==undefined && row[h]!==null && String(row[h]).trim()!=='') normalized.set(key,row[h]);
  }
  // Exact normalized header lookup avoids relying on partial matches when
  // the exported Excel headers contain extra spaces or punctuation.
  for(const alias of aliases){
    const value=normalized.get(mgHeaderKey(alias));
    if(value!==undefined && String(value).trim()!=='') return value;
  }
  // Last-resort compatible header match for other CENTER/GCSM export versions.
  const candidates=headers.map(h=>({header:h,key:mgHeaderKey(h)})).filter(x=>
    !x.key.includes('ngay') &&
    (x.key.includes('don') || x.key.includes('order') || x.key.includes('giao dich')) &&
    (x.key.includes('ma') || x.key.includes('so') || x.key.includes('order'))
  );
  for(const x of candidates){
    const value=row[x.header];
    if(value!==undefined && value!==null && String(value).trim()!=='') return value;
  }
  return null;
}
function mgDateValue(v){if(v instanceof Date)return mgDate(v);if(typeof v==='number'&&v>20000&&v<80000){const d=XLSX.SSF.parse_date_code(v);if(d)return String(d.y)+'-'+String(d.m).padStart(2,'0')+'-'+String(d.d).padStart(2,'0')+' '+String(d.H||0).padStart(2,'0')+':'+String(d.M||0).padStart(2,'0');}const s=String(v??'').trim();if(!s)return '';const m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(.*)$/);if(m)return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0')+(m[4]?' '+m[4].trim():'');return s.slice(0,19);}
window.mgHandleUpload=function(input,src){const file=input&&input.files&&input.files[0];if(!file)return;const status=document.getElementById(src==='CENTER'?'mgCenterStatus':'mgGcsmStatus');if(status)status.textContent='Đã nhận file • đang xử lý…';try{mgUpload(file,src);}catch(err){console.error('Không khởi chạy được upload '+src,err);if(status)status.textContent='Không khởi chạy được upload: '+err.message;}input.value='';};
function mgUpload(file,src){
  if(!file)return;const status=document.getElementById(src==='CENTER'?'mgCenterStatus':'mgGcsmStatus');if(status)status.textContent='Đang đọc file '+file.name+'…';
  const rd=new FileReader();rd.onerror=()=>{const msg='Không đọc được file. Hãy thử lưu lại file dưới dạng .xlsx.';if(status)status.textContent=msg;if(typeof showToast==='function')showToast(msg,'error');};
  rd.onload=async e=>{try{const sync=window.oppoDashboardSync;if(sync&&typeof sync.waitUntilReady==='function'&&!await sync.waitUntilReady())throw Error('Dữ liệu dùng chung chưa tải xong hoặc Supabase chưa kết nối. Hãy chờ trạng thái đồng bộ rồi chọn lại file.');if(src==='CENTER'&&!MG_CENTER_RULE_MAP.size){await mgLoadRuleCsv();if(!MG_CENTER_RULE_MAP.size)throw Error('Chưa tải được Rule-NEWT12. Không thể tính điểm Center SO; dữ liệu cũ được giữ nguyên.');}
    const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array',cellDates:true}),token=src==='CENTER'?'center':'gcsm';
    let candidates=wb.SheetNames.filter(n=>mgHeaderKey(n).includes(token));candidates=[...candidates,...wb.SheetNames.filter(n=>!candidates.includes(n))];
    let sheetName=null,header=null;for(const n of candidates){const h=mgFindHeader(wb.Sheets[n],src);if(h){sheetName=n;header=h;break;}}
    if(!sheetName)throw Error('Không nhận diện được hàng tiêu đề. Kiểm tra file có sheet '+(src==='CENTER'?'Center SO':'GCSM SO')+' và các cột mã đơn/ngày/nhân viên/sản phẩm.');
    const headers=header.headers.map(v=>String(v??'').trim()),rawRows=XLSX.utils.sheet_to_json(wb.Sheets[sheetName],{header:1,range:header.row+1,defval:null,blankrows:false,cellDates:true}),rows=rawRows.map(cells=>{const row={};headers.forEach((h,i)=>{if(h)row[h]=cells[i]??null;});return row;}),a=[];
    if(src==='CENTER'){
      for(const row of rows){
        const order=mgOrderValue(row,headers,'CENTER');
        if(!order)continue;
        const product=mgText(mgGet(row,headers,['Tên sản phẩm','Product name']));
        const itemCode=mgText(mgGet(row,headers,['Mã hàng','Mã hàng theo màu','Product code']));
        // This export has one order-summary row followed by item-detail rows.
        // Keep item rows only to prevent duplicate order-level revenue.
        if(!product&&!itemCode)continue;
        const date=mgDateValue(mgGet(row,headers,['Ngày xuất bán','Ngày bán','Sales date','Ngày']));
        const creator=mgText(mgGet(row,headers,['Người lên đơn','Created by','Người bán']));
        const kpi=mgText(mgGet(row,headers,['Name KPI 1','KPI staff','Nhân viên KPI']));
        const ruleModel=mgCenterRuleModel(product),rule=mgCenterRuleFor(ruleModel),sourceCategory=mgText(mgGet(row,headers,['Danh mục','Category','Type','Nhóm hàng']));
        a.push({
          order_no:mgText(mgGet(row,headers,['Đơn hàng tổng','Order No','Order number']))||mgText(order),
          shop:mgText(mgGet(row,headers,['Tên Brandshop','Brandshop'])),
          date:date.slice(0,10),time:date,
          category:sourceCategory,product,
          qty:mgNum(mgGet(row,headers,['Số lượng','Quantity'])),
          retail_revenue:mgNum(mgGet(row,headers,['Doanh thu bán lẻ','Retail revenue'])),
          receivable:mgNum(mgGet(row,headers,['Phải thu khách hàng','Receivable'])),
          creator,kpi_staff:kpi||creator,
          export_type:mgText(mgGet(row,headers,['Loại xuất','Export type'])),
          status:mgText(mgGet(row,headers,['Trạng thái','Status'])),
          model:ruleModel||product,
          type:rule?mgCenterRuleCategory(rule.model,sourceCategory,rule):mgCenterSourceCategory(sourceCategory),
          points:rule?Number(rule.points)||0:0,ruleMatched:!!rule
        });
      }
    }
    else{for(const row of rows){const order=mgOrderValue(row,headers,'GCSM');if(!order)continue;const date=mgDateValue(mgGet(row,headers,['Sales time','Created on','Ngày tạo','Ngày bán'])),creator=mgText(mgGet(row,headers,['Created by','Người tạo','Seller'])).split('（')[0].split('(')[0].trim(),product=mgText(mgGet(row,headers,['Sales Product Name','Product name'])),rawType=mgText(mgGet(row,headers,['Type','Product type'])),model=mgText(mgGet(row,headers,['Marketing model','Model']))||product,statusValue=mgText(mgGet(row,headers,['Order status','Status'])),receivable=mgNum(mgGet(row,headers,['Accounts receivable after individual exemptions and reductions','Paid amount (receivable after deduction)','Paid amount','Receivable'])),salesType=mgText(mgGet(row,headers,['Sales type','Sales Type'])),level3=mgText(mgGet(row,headers,['Level 3 material classification','Level 3 classification'])),ruleType=mgGcsmRuleType({status:statusValue,receivable,level3,product}),rule=mgRuleFor(ruleType),specialGroup=mgGcsmDashboardGroup(ruleType);a.push({order_no:mgText(order),shop:mgText(mgGet(row,headers,['Name of service center','Service center'])),status:statusValue,creator,time:date,date:date.slice(0,10),payment:mgText(mgGet(row,headers,['Payment method']))||'Khác',paid_amount:receivable,receivable,retail_price:mgNum(mgGet(row,headers,['Retail price','Price'])),product,qty:mgNum(mgGet(row,headers,['Quantity','Qty'])),model,ruleType,level3,sales_type:salesType,type:specialGroup||(rule?.type||rawType||'Phụ kiện / Khác'),points:rule?Number(rule.points)||0:0});}}
    if(!a.length)throw Error('Đã tìm thấy sheet "'+sheetName+'" nhưng không đọc được mã đơn. Các cột tiêu đề: '+headers.filter(Boolean).slice(0,40).join(' | ')+'. Kiểm tra cột mã đơn hoặc gửi ảnh hàng tiêu đề để bổ sung nhận diện.');
    const key=src==='CENTER'?'centerRecords':'gcsmRecords',old=currentData[key],metaKey=src==='CENTER'?'centerFileName':'gcsmFileName',metaSnapshot={...currentData.meta};if(src==='CENTER'&&!a.some(mgIsEffectiveCenter))throw Error('File Center SO không có đơn trạng thái Hiệu lực được nhận diện. Dữ liệu Center SO cũ được giữ nguyên; kiểm tra lại cột Trạng thái.');currentData[key]=a;mgApplyRuleMapToRecords({persist:false});currentData.meta[metaKey]=file.name;currentData.meta.fileName='Center SO (Rule-NEWT12) + GCSM SO (Rule-GCSM.csv)';currentData.meta.uploadedAt='Cập nhật '+new Date().toLocaleString('vi-VN');
    if(!mgPersist()){currentData[key]=old;currentData.meta=metaSnapshot;throw Error('Không đủ dung lượng lưu trên trình duyệt. Dữ liệu cũ được khôi phục.');}
    const unmatched=src==='CENTER'?a.filter(r=>!r.ruleMatched):[];if(status)status.textContent='Đã nạp '+a.length+' dòng từ sheet "'+sheetName+'" • '+file.name+(unmatched.length?' • '+unmatched.length+' dòng chưa khớp Rule-NEWT12':' • đã đối chiếu Rule');
    try{if(typeof renderAll==='function')renderAll();mgRenderAll();mgRefreshFilteredViews();const latest=[...currentData.centerRecords,...currentData.gcsmRecords].map(r=>String(r.date||r.time||'').slice(0,10)).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).sort();if(latest.length)document.getElementById('mgDailyDate').value=latest[latest.length-1];}catch(renderErr){console.error('Lỗi render sau upload',renderErr);if(status)status.textContent+=' (Đã lưu; tải lại trang để cập nhật giao diện)';}
    if(typeof showToast==='function')showToast('Đã cập nhật '+(src==='CENTER'?'Center SO':'GCSM SO')+' ('+a.length+' dòng).'+(unmatched.length?' Cảnh báo: '+unmatched.length+' dòng Center SO chưa khớp Rule-NEWT12 nên đang 0 điểm.':''),unmatched.length?'info':'success');
  }catch(err){console.error('Upload '+src+' thất bại:',err);if(status)status.textContent='Upload thất bại: '+err.message;if(typeof showToast==='function')showToast('Lỗi upload '+src+': '+err.message,'error');else alert(err.message);}};
  rd.readAsArrayBuffer(file);
}
function mgSaveTargets(){const m=document.getElementById('mgTargetMonth').value||new Date().toISOString().slice(0,7),o={};document.querySelectorAll('[data-mg-target]').forEach(i=>o[i.dataset.mgTarget]=Math.max(0,Number(i.value)||0));mgTargets[m]=o;try{localStorage.setItem(MG_TARGET_KEY,JSON.stringify(mgTargets));}catch(e){if(typeof showToast==='function')showToast('Không lưu được Target: bộ nhớ trình duyệt đã đầy.','error');return;}mgApplyTargets();mgPersist();if(typeof renderAll==='function')renderAll();mgRenderAll();if(typeof showToast==='function')showToast('Đã lưu Target tháng '+m+'.');}
function mgResetTargets(){const m=document.getElementById('mgTargetMonth').value||new Date().toISOString().slice(0,7);delete mgTargets[m];try{localStorage.setItem(MG_TARGET_KEY,JSON.stringify(mgTargets));}catch(e){if(typeof showToast==='function')showToast('Không thể cập nhật Target.','error');return;}mgApplyTargets();mgPersist();if(typeof renderAll==='function')renderAll();mgRenderAll();if(typeof showToast==='function')showToast('Đã khôi phục Target gốc cho tháng '+m+'.');}
function mgExportDailyReport(){
  const date=document.getElementById('mgDailyDate').value;
  if(!date){if(typeof showToast==='function')showToast('Vui lòng chọn ngày cần xuất báo cáo.','error');return;}
  const center=mgFiltered('CENTER').filter(r=>String(r.date||r.time||'').slice(0,10)===date);
  const gcsm=mgFiltered('GCSM').filter(r=>String(r.date||r.time||'').slice(0,10)===date);
  if(!center.length&&!gcsm.length){if(typeof showToast==='function')showToast('Không có giao dịch nào trong ngày '+date+'.','error');return;}
  const centerRows=center.map(r=>({Nguon:'Center SO',Ngay:r.date||String(r.time||'').slice(0,10),Thoi_gian:r.time||'',Ma_don:r.order_no||'',San_pham:r.product||r.model||'',Nhom_hang:r.type||r.category||'',Nhan_vien:mgResolveStaff(r.kpi_staff||r.creator),So_luong:Number(r.qty)||0,Doanh_thu:Number(r.retail_revenue||r.receivable)||0,Diem:Number(r.points)||0,Loai_xuat:r.export_type||'',Trang_thai:r.status||''}));
  const gcsmRows=gcsm.map(r=>({Nguon:'GCSM SO',Ngay:r.date||String(r.time||'').slice(0,10),Thoi_gian:r.time||'',Ma_don:r.order_no||'',San_pham:r.product||r.model||'',Nhom_hang:r.type||'',Nhan_vien:mgResolveStaff(r.creator),So_luong:Number(r.qty)||0,Doanh_thu:Number(r.retail_price)||0,Diem:Number(r.points)||0,Trang_thai:r.status||''}));
  const staffMap=new Map();
  [...centerRows,...gcsmRows].forEach(r=>{const k=mgNorm(r.Nhan_vien),x=staffMap.get(k)||{Nhan_vien:r.Nhan_vien,Center_SO_Diem:0,GCSM_SO_Diem:0,Tong_diem:0,Tong_doanh_thu:0,So_luong:0,So_giao_dich:0};if(r.Nguon==='Center SO')x.Center_SO_Diem+=r.Diem;else x.GCSM_SO_Diem+=r.Diem;x.Tong_diem+=r.Diem;x.Tong_doanh_thu+=r.Doanh_thu;x.So_luong+=r.So_luong;x.So_giao_dich++;staffMap.set(k,x);});
  const sum=(rows,key)=>rows.reduce((s,r)=>s+(Number(r[key])||0),0);
  const summary=[{Ngay:date,Nguon:'Center SO',So_giao_dich:centerRows.length,So_luong:sum(centerRows,'So_luong'),Doanh_thu:sum(centerRows,'Doanh_thu'),Tong_diem:sum(centerRows,'Diem')},{Ngay:date,Nguon:'GCSM SO',So_giao_dich:gcsmRows.length,So_luong:sum(gcsmRows,'So_luong'),Doanh_thu:sum(gcsmRows,'Doanh_thu'),Tong_diem:sum(gcsmRows,'Diem')},{Ngay:date,Nguon:'TỔNG CỘNG',So_giao_dich:centerRows.length+gcsmRows.length,So_luong:sum(centerRows,'So_luong')+sum(gcsmRows,'So_luong'),Doanh_thu:sum(centerRows,'Doanh_thu')+sum(gcsmRows,'Doanh_thu'),Tong_diem:sum(centerRows,'Diem')+sum(gcsmRows,'Diem')}];
  const wb=XLSX.utils.book_new();
  const add=(name,rows)=>XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(rows),name);
  add('Tong quan',summary);add('Center SO',centerRows);add('GCSM SO',gcsmRows);add('Nhan vien',[...staffMap.values()].sort((a,b)=>b.Tong_diem-a.Tong_diem));
  XLSX.writeFile(wb,'OPPO_Bao_Cao_Hang_Ngay_'+date+'.xlsx');
  if(typeof showToast==='function')showToast('Đã xuất báo cáo ngày '+date+'.');
}
function mgExportExcel(){
   try{
     if(!currentData)throw Error('Chưa có dữ liệu dashboard.');
     const d=currentData,cats=Array.isArray(d.categories)?d.categories:[],total=cats.find(x=>x.key==='TOTAL')||{actual:0,target:0};
     const center=mgFiltered('CENTER').filter(mgIsCenterSales);
     const gcsm=mgFiltered('GCSM'),sum=(a,k)=>a.reduce((v,r)=>v+(Number(r[k])||0),0);
     const centerRevenue=center.reduce((v,r)=>v+(Number(r.receivable)||Number(r.retail_revenue)||0),0),gcsmRevenue=sum(gcsm,'retail_price');
     const pct=v=>(Number(v||0)*100).toFixed(1)+'%';
     const tracked=cats.filter(x=>x.key!=='TOTAL'&&Number(x.target)>0);
     const good=tracked.filter(x=>Number(x.actual)>=Number(x.target)).sort((a,b)=>(Number(b.actual)/Number(b.target))-(Number(a.actual)/Number(a.target)));
     const improve=tracked.filter(x=>Number(x.actual)<Number(x.target)).sort((a,b)=>(Number(a.actual)/Number(a.target))-(Number(b.actual)/Number(b.target)));
     const categoryLines=items=>items.length?items.map(x=>'• '+x.name+': '+mgFmt(x.actual)+' / '+mgFmt(x.target)+' điểm ('+pct(Number(x.actual)/Number(x.target))+')'):['• Chưa có hạng mục phù hợp trong phạm vi lọc.'];
     const lines=[
       '🎯 1. TỔNG QUAN ĐIỂM & TARGET',
       '• Tổng điểm: '+mgFmt(total.actual)+' / '+mgFmt(total.target)+' điểm'+(Number(total.target)>0?' – đạt '+pct(Number(total.actual)/Number(total.target)):''),
       '',
       '💰 2. DOANH THU & GIAO DỊCH',
       '• Tổng doanh thu: '+mgMoney(centerRevenue+gcsmRevenue),
       '• Tổng giao dịch: '+(center.length+gcsm.length)+' (Center SO: '+center.length+' | GCSM SO: '+gcsm.length+')',
       '',
       '🌟 3. CÁC HẠNG MỤC LÀM TỐT',
       ...categoryLines(good),
       '',
       '🛠️ CÁC HẠNG MỤC CẦN CẢI THIỆN',
       ...categoryLines(improve),
       ''
     ];
     const report=lines.join('\n'),notify=msg=>{if(typeof showToast==='function')showToast(msg);else alert(msg);};
     const fallback=()=>{
       const wrap=document.createElement('div');wrap.id='mgCopyFallback';wrap.style.cssText='position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,.72);display:flex;align-items:center;justify-content:center;padding:20px';
       const panel=document.createElement('div');panel.style.cssText='width:min(900px,100%);height:min(80vh,700px);background:white;border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:10px;color:#111';
       const title=document.createElement('strong');title.textContent='Báo cáo đã tạo — nhấn Ctrl+C để sao chép';
       const box=document.createElement('textarea');box.value=report;box.readOnly=true;box.style.cssText='flex:1;width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:8px;resize:none';
       const close=document.createElement('button');close.textContent='Đóng';close.style.cssText='align-self:flex-end;background:#0f172a;color:white;padding:8px 18px;border-radius:8px';
       close.addEventListener('click',()=>wrap.remove());wrap.addEventListener('click',e=>{if(e.target===wrap)wrap.remove();});wrap.addEventListener('keydown',e=>{if(e.key==='Escape')wrap.remove();});
       panel.append(title,box,close);wrap.append(panel);document.body.append(wrap);box.focus();box.select();
       try{document.execCommand('copy');}catch(e){}
     };
     if(navigator.clipboard&&typeof navigator.clipboard.writeText==='function')navigator.clipboard.writeText(report).then(()=>notify('Đã copy báo cáo ZALO gồm 3 nội dung theo bộ lọc hiện tại.')).catch(fallback);else fallback();
   }catch(err){console.error('Xuất báo cáo ZALO thất bại:',err);alert('Không thể tạo báo cáo ZALO: '+(err&&err.message?err.message:String(err)));}
 }
 document.addEventListener('DOMContentLoaded',()=>{document.getElementById('mgTargetMonth').value=new Date().toISOString().slice(0,7);const latestDates=[...(currentData.centerRecords||[]),...(currentData.gcsmRecords||[])].map(r=>String(r.date||r.time||'').slice(0,10)).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).sort();document.getElementById('mgDailyDate').value=latestDates[latestDates.length-1]||new Date().toISOString().slice(0,10);const base=window.renderAll,baseCharts=window.renderCharts,baseProducts=window.renderTopProducts,baseTransactions=window.renderTransactionsTable;if(typeof baseCharts==='function')window.renderCharts=function(){mgWithFilteredRecords(baseCharts);};if(typeof baseProducts==='function')window.renderTopProducts=function(){mgWithFilteredRecords(baseProducts);};if(typeof baseTransactions==='function')window.renderTransactionsTable=function(){mgWithFilteredRecords(baseTransactions);};if(typeof base==='function')window.renderAll=function(){mgApplyTargets();mgRecalculateActuals();base();mgRenderAll();};['dashFrom','dashTo','dashStaff'].forEach(id=>document.getElementById(id).addEventListener('change',()=>{if(typeof renderAll==='function')renderAll();else{mgRenderAll();mgRefreshFilteredViews();}}));document.getElementById('dashClearFilters').addEventListener('click',()=>{['dashFrom','dashTo'].forEach(id=>document.getElementById(id).value='');document.getElementById('dashStaff').value='ALL';if(typeof renderAll==='function')renderAll();else{mgRenderAll();mgRefreshFilteredViews();}});document.getElementById('mgTargetMonth').addEventListener('change',()=>{mgApplyTargets();mgTargetEditor();if(typeof renderAll==='function')renderAll();});document.getElementById('mgSaveTargets').addEventListener('click',mgSaveTargets);document.getElementById('mgResetTargets').addEventListener('click',mgResetTargets);document.getElementById('mgExportExcel').addEventListener('click',mgExportExcel);document.getElementById('mgExportDaily').addEventListener('click',mgExportDailyReport);mgRenderAll();mgLoadRuleCsv();});
