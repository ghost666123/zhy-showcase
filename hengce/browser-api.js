const archiveKey='hengce-public-reports';
let rawSnapshot='', sourceLabel='模拟行情', lastImport='';
let checked='';
let worker, sequence=0;
const cacheKey='/api/latest-validated-snapshot';
const restored=(async()=>{
  try{
    const cache=await caches.open('hengce-market-v1');
    const saved=await cache.match(cacheKey);
    if(saved){
      const payload=await saved.json();
      rawSnapshot=JSON.stringify(payload.data);lastImport=payload.latest;checked=payload.checked;
      sourceLabel=payload.source+' · '+lastImport;
    }
  }catch{}
  try{
    const reply=await fetch('./market-fallback.json',{cache:'no-store',signal:AbortSignal.timeout(5000)});
    if(reply.ok){
      const payload=await reply.json();
      if(payload.coverage===21&&payload.latest>=lastImport)await saveMarket(payload);
    }
  }catch{}
})();

async function saveMarket(payload){
  rawSnapshot=JSON.stringify(payload.data);
  lastImport=payload.latest;
  checked=payload.checked;
  sourceLabel=payload.source+' · '+lastImport;
  try{
    const cache=await caches.open('hengce-market-v1');
    await cache.put(cacheKey,new Response(JSON.stringify(payload)));
  }catch{}
}

function freshness(day,dates=marketDates()){
  if(!dates.expected)return '交易日历待确认';
  if(day<dates.expected)return '待更新，应到 '+dates.expected;
  if(day>dates.expected)return '晚于当前应到交易日 '+dates.expected;
  return '已到最新收盘日';
}

function currentDataLabel(){
  return rawSnapshot?sourceLabel+'（'+freshness(lastImport)+'）':sourceLabel;
}

function calculate(action,profile,raw=rawSnapshot){
  worker??=new Worker('./engine.js');
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>finish(new Error('计算引擎加载超时，请检查网络后重试')),45000);
    const receive=event=>{
      if(event.data.id===id)finish(event.data.error?new Error(event.data.error):null,event.data.value);
    };
    const failed=()=>{worker?.terminate();worker=null;finish(new Error('无法加载浏览器计算引擎，请稍后重试'));};
    function finish(error,value){
      clearTimeout(timer);
      target.removeEventListener('message',receive);
      target.removeEventListener('error',failed);
      if(error)reject(error);else resolve(value);
    }
    const target=worker;
    target.addEventListener('message',receive);
    target.addEventListener('error',failed);
    target.postMessage({id,action,raw,profile});
  });
}

async function api(path,body){
  const reports=JSON.parse(localStorage.getItem(archiveKey)||'[]');
  if(path==='status'){
    await restored;
    const time=checked?new Date(checked).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'';
    document.getElementById('status').textContent=rawSnapshot?currentDataLabel()+'。'+(time?'抓取时间 '+time+'（北京时间）。':''):'当前为模拟行情，点击下方按钮获取真实数据。';
    return {history:reports.map(({id,stamp,profile})=>({id,stamp,name:profile.name})),model:false,dataLabel:currentDataLabel()};
  }
  if(path==='reports'){
    await restored;
    const result=await calculate('report',body);
    result.id=Date.now();
    result.stamp=new Date().toISOString();
    result.dataLabel=currentDataLabel();
    try{localStorage.setItem(archiveKey,JSON.stringify([result,...reports].slice(0,3)));}catch{localStorage.setItem(archiveKey,JSON.stringify([result]));}
    return result;
  }
  const report=reports.find(r=>r.id===Number(body?.id??path.split('/').at(-1)));
  if(!report)throw Error('当前浏览器中没有这份报告');
  if(path==='ask'){
    const e=report.risk?.estimate,w=report.personal.worst,p=report.profile;
    const intro='数据来源为'+report.dataLabel+'。';
    if(e&&/预测|亏损|区间|盈亏/.test(body.question))return {answer:intro+'约 '+e.days+' 个交易日的情景期末损益为 '+money(e.low)+' 至 '+money(e.high)+' 元。历史检验命中 '+report.risk.checks.filter(c=>c.inside).length+'/'+report.risk.checks.length+'。'};
    return {answer:intro+'验证期最大回撤 '+w.pct.toFixed(2)+'%，发生在 '+w.peak+' 至 '+w.trough+'，容忍线为 '+p.tolerance+'%。模拟股票仓位上限为 '+report.exposure+'%。'};
  }
  return report;
}

document.getElementById('updateMarket').onclick=async()=>{
  await restored;
  const button=document.getElementById('updateMarket');
  button.disabled=true;
  document.getElementById('msg').textContent='正在抓取 21 个标的的日线…';
  try{
    const dates=marketDates();
    async function candidate(response,source){
      const reply=await response;
      const payload=await reply.json().catch(()=>null);
      if(!reply.ok||!payload)throw Error(source+'未返回完整日线'+(payload?.latest?'，源端最新 '+payload.latest:''));
      if(payload.coverage!==21||typeof payload.latest!=='string'||payload.latest>dates.cutoff||
          (dates.expected&&payload.latest!==dates.expected)){
        throw Error(source+'未返回应到日线');
      }
      return payload;
    }
    let payload,useFallback=false;
    const attempts=[
      candidate(fetchMarketSnapshot('tencent',dates),'腾讯'),
    ];
    try{
      payload=await Promise.any(attempts);
    }catch(primaryError){
      try{
        payload=await candidate(fetchMarketSnapshot('eastmoney',dates),'东方财富');
      }catch(backupError){
        const reasons=[...primaryError.errors,backupError].map(e=>e.message).join('；');
        if(rawSnapshot)throw Error('本次未更新，保留截至 '+lastImport+' 的行情。'+reasons+'。');
        const backup=await fetch('./market-fallback.json');
        if(!backup.ok)throw Error('抓取和备用快照均不可用。'+reasons+'。');
        payload=await backup.json();
        useFallback=true;
      }
    }
    if(rawSnapshot&&payload.latest<lastImport)throw Error('抓取结果早于现有行情，已保留截至 '+lastImport+' 的数据。');
    const updated=JSON.stringify(payload.data);
    const {latest}=await calculate('inspect',null,updated);
    if(latest!==payload.latest||payload.coverage!==21)throw Error('日线完整性校验失败，继续保留当前数据。');
    await saveMarket(payload);
    await setup();
    document.getElementById('msg').textContent=useFallback?'未抓到应到日线，已载入备用快照，截至 '+latest+'。'+freshness(latest)+'。':'抓取完成 21/21，行情截至 '+latest+'。'+freshness(latest)+'。';
  }catch(error){document.getElementById('msg').textContent=error.message;}
  finally{button.disabled=false;}
};

document.getElementById('snapshotFile').onchange=async event=>{
  const file=event.target.files[0];if(!file)return;
  try{
    if(file.size>8000000)throw Error('快照文件须小于 8 MB');
    const raw=await file.text();
    document.getElementById('msg').textContent='正在校验快照…';
    const {latest}=await calculate('inspect',null,raw);
    rawSnapshot=raw;lastImport=latest;checked='';sourceLabel='导入的日线快照 · '+latest;
    await setup();
    document.getElementById('msg').textContent='导入成功，可返回风险评估生成报告。';
  }catch(error){document.getElementById('msg').textContent=error.message;}
};
document.getElementById('resetData').onclick=async()=>{
  rawSnapshot='';lastImport='';checked='';sourceLabel='模拟行情';
  try{const cache=await caches.open('hengce-market-v1');await cache.delete(cacheKey);}catch{}
  document.getElementById('snapshotFile').value='';
  await setup();
  document.getElementById('msg').textContent='已切换为模拟行情。';
};
