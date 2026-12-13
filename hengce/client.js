const $=id=>document.getElementById(id);
const money=n=>Number(n).toLocaleString('zh-CN',{maximumFractionDigits:0});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const profile=()=>Object.fromEntries(new FormData($('form')));
let current,config;
const beijingClock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function reportTime(stamp){
  const date=new Date(stamp);
  return Number.isFinite(date.getTime())?beijingClock.format(date):'时间未知';
}
function modified(){
  return !!current&&Object.entries(profile()).some(([key,value])=>{
    const saved=current.profile[key];
    return typeof saved==='number'?value===''||Number(value)!==saved:value.trim()!==String(saved);
  });
}
function showReport(restore){
 $('report').hidden=$('reportInputs').hidden=false;
  const p=current.profile;
  if(restore)for(const [key,value] of Object.entries(p)){
    const field=$('form').elements.namedItem(key);
    if(field)field.value=value;
  }
  preview();
  $('history').value=current.id;
  const url=new URL(location.href);
  url.searchParams.set('report',current.id);
  window.history.replaceState(null,'',url);
  $('reportInputs').textContent='本报告采用 · 总金额 '+money(p.capital)+' 元 · 预留 '+money(p.reserve)+' 元 · 回撤容忍度 '+p.tolerance+'% · 持有 '+p.months+' 个月 · 仓位上限 '+p.exposure+'% · 单股上限 '+p.cap+'%。系统按档位筛选仓位，调整参数后可能仍落在同一档。';
  render();
}
$('reassess').onclick=()=>{tab('profile');$('form').requestSubmit();};
function tab(id){
  if(id==="orders")openPlan();
  $('replay').stop?.();
  if(id==='results'&&!current)replay(exampleRun);
  $('history').parentElement.hidden=!current;
for(const section of ['simple','orders','profile','results','market'])$(section).hidden=id!==section;
  document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===id));if(id==='results'&&current){
  $('report').hidden=$('reportInputs').hidden=false;
  $('pendingProfile').hidden=!modified();replay(current);draw();
 }window.scrollTo(0,0);}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
const tiles=[];
for(let row=0;row<19;row++){
 for(let i=0;i<10;i++){
  let j=row-i;if(j<0||j>9)continue;
  const g=document.createElementNS('http://www.w3.org/2000/svg','g');
  g.setAttribute('transform','translate('+((i-j)*24)+' '+((row-9)*11+22)+')');
  g.innerHTML='<g class="brick"><path fill="var(--left)" d="M-22 0L0 10V39L-22 29Z"/><path fill="var(--right)" d="M22 0L0 10V39L22 29Z"/><path fill="var(--top)" d="M0 -10L22 0L0 10L-22 0Z"/></g>';
  $('blocks').append(g);tiles.push(g);
 }
}
$('share').oninput=()=>{const f=$('form').elements;f.reserve.value=Math.round(f.capital.value*$('share').value/100)};
function preview(){
 $('pendingProfile').hidden=!modified();
 const p=profile(),c=+p.capital,r=+p.reserve,b=Math.max(0,c-r),pct=c?Math.min(100,Math.max(0,r/c*100)):0;
 $('share').value=Math.round(pct);
 $('portion').textContent='预留 '+(+pct.toFixed(1))+'%';
 $('budget').innerHTML='<sup>¥</sup> '+money(b);
 tiles.forEach((tile,i)=>tile.classList.toggle('invest',i>=Math.round(pct)&&b>0));
 $('allocation').innerHTML='<span>策略本金　<b>¥ '+money(b)+'</b></span><span>预留资金　<b>¥ '+money(r)+'</b></span>';
 const total=p.basis==='total';
 $('basisLabel').textContent=(total?'全部资金':'策略本金')+'回撤 '+p.tolerance+'%';
 $('loss').textContent='− ¥ '+money((total?c:b)*p.tolerance/100);
 const shock=+$('shock').value,loss=b*shock/100;
 const limit=(total?c:b)*p.tolerance/100;
 $('shockLabel').textContent='下跌 '+shock+'%';
 $('shockResult').textContent='总资产剩余 ¥ '+money(c-loss)+'　·　'+(loss>limit?'超出预算 ¥ '+money(loss-limit):'距预算上限 ¥ '+money(limit-loss));
 $('shockResult').style.color=loss>limit?'#ff946a':'#e7f6ca';
 $('blocks').style.setProperty('--depth',shock*.7+'px');
 $('scenario').textContent=r>=c?'预留金额应小于规划总金额。':'按起始金额估算，实际回撤随资金高点变化，可能超过容忍线。';
}
$('form').addEventListener('invalid',e=>e.target.closest('details').open=true,true);
$('shock').oninput=preview;
$('example').onclick=()=>{
 tab('results');
 if(current){
  $('replay').stop?.();
  replay(exampleRun);
  $('history').parentElement.hidden=true;
  $('pendingProfile').hidden=true;
  $('report').hidden=true;
  $('reportInputs').hidden=true;
  $('replay').insertAdjacentHTML('afterbegin','<button id="backReport">← 返回个人报告</button>');
  $('backReport').onclick=()=>tab('results');
 }
};
$('form').oninput=preview;preview();
async function busy(button,fn){button.disabled=true;document.body.classList.add('working');$('msg').textContent='处理中…';try{await fn();$('msg').textContent='';}catch(e){$('msg').textContent=e.message;}finally{document.body.classList.remove('working');button.disabled=false;}}
async function setup(){window.invalidateOrders?.();config=await api('status');const s=config.status;
  $('dataMode').textContent=config.dataLabel+'。画像与报告保存在当前浏览器。';
  $('history').innerHTML='<option disabled value="">选择一份历史报告</option>'+config.history.map(h=>'<option value="'+h.id+'">'+esc(h.name)+' · '+esc(reportTime(h.stamp))+'</option>').join('');
  if(s)$('status').textContent+=' '+(config.expected?'按交易日历应到 '+config.expected+(s.latest===config.expected&&s.coverage===21?'。':'，当前数据待更新。'):'当前年份日历待核验。');
  if(current)$('history').value=current.id;}
$('form').onsubmit=e=>{
  e.preventDefault();
  if($('run').disabled)return;
  const inputs=profile();if(+inputs.reserve>=+inputs.capital){$('form').elements.reserve.closest('details').open=true;$('form').elements.reserve.focus();return;}
  busy($('run'),async()=>{
    $('history').disabled=$('reassess').disabled=true;
    try{
      current=await api('reports',inputs);
      await setup();
      showReport(false);tab('results');window.scrollTo(0,0);
    }finally{$('history').disabled=$('reassess').disabled=false;}
  });
};
$('history').onchange=async()=>{
  const selector=$('history');
  if(!selector.value)return;
  if(modified()&&!confirm('切换报告会替换尚未评估的画像，继续切换吗？')){selector.value=current.id;return;}
  selector.disabled=true;
  try{current=await api('reports/'+selector.value);showReport(true);}
  catch(e){selector.value=current?.id||'';$('msg').textContent=e.message;}
  finally{selector.disabled=false;}
};
function table(head,rows){return '<table><thead><tr>'+head.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';}
function render(){
 $('replay').stop?.();
 replay(current);
 $('history').parentElement.hidden=false;
 const r=current,p=r.profile,w=r.personal.worst,b=r.baseline,capital=p.capital-p.reserve;
 const last=r.personal.curve.at(-1);
 const days=Object.keys(r.personal.signals).reverse();
 const section=(title,html)=>'<div class="panel"><h2>'+title+'</h2>'+html+'</div>';
 $('dataMode').textContent=r.dataLabel||config.dataLabel;
 const basis=p.basis==='total'?'全部资金':'策略本金';
 $('report').innerHTML=decisionSummary(r)+'<details class="report-detail" id="analysisDetail"><summary>查看完整分析、图表与报告问答</summary>'+section(esc(p.name)+' · '+esc(r.status),'<div class="metrics"><div>可模拟本金<strong>¥ '+money(capital)+'</strong></div><div>目标股票仓位上限<strong>'+r.exposure+'%</strong></div><div>历史最大回撤<strong>'+w.pct.toFixed(2)+'%</strong></div></div><p>预留 '+money(p.reserve)+' 元；验证期从 '+r.test[0]+' 到 '+r.test[1]+'。按'+basis+'计算，从 '+w.peak+' 到 '+w.trough+' 最多回落 '+money(w.loss)+' 元。你的容忍线是 '+p.tolerance+'%。</p><details><summary>为什么选这个仓位？</summary><p>在 '+r.train.join(' 至 ')+' 比较下列候选配置，选择符合要求的最高仓位。'+(r.risk?'新版同时检验历史回撤和持有期模拟回撤的第 90 百分位。':'')+'全部超限时展示最低档供检查。单股目标上限为策略本金的 '+p.cap+'%。</p>'+(r.risk?table(['候选仓位','历史回撤','压力回撤','是否符合'],r.options.map(x=>[(x.exposure*100).toFixed(1)+'%',x.dd.toFixed(2)+'%',x.stress===null?'样本不足':x.stress.toFixed(2)+'%',x.ok?'是':'否'])):table(['候选股票仓位','筛选期最大回撤'],r.options.map(x=>[(x.exposure*100).toFixed(1)+'%',x.dd.toFixed(2)+'%'])))+'</details>')+
 riskPanels(r,section,basis)+
 section('你的持有期限', '<p>'+ (r.horizon?'在验证期内，逐日模拟持有 '+p.months+' 个月，最差一段从 '+r.horizon.start+' 至 '+r.horizon.end+'，期末变化 '+r.horizon.pct+'%（'+basis+'）。':'历史不足以覆盖完整持有期限。')+'</p><button id="revise">沿用这份画像调整参数</button>')+
 section('同一段行情，三条资金曲线','<p>以验证期首日为 100　<span style="color:#00776d">● 个人方案</span>　<span style="color:#8e5a17">● 基准策略</span>　● 沪深 300</p><canvas id="chart" aria-label="验证期归一化净值曲线"></canvas>'+table(['策略账户','期末策略本金','最大回撤（'+basis+'）','成交笔数'],[['个人方案',money(last.strategy)+' 元',w.pct.toFixed(2)+'%',r.personal.trades.length],['基准策略',money(b.curve.at(-1).strategy)+' 元',b.worst.pct.toFixed(2)+'%',b.trades.length]])+'<p>基准策略每日检查目标权重，使用相同本金和费用。曲线按'+basis+'绘制，指数为价格指数。</p>')+
 section('每日评分与信号','<label>收盘日期<select id="day">'+days.map(d=>'<option>'+d+'</option>').join('')+'</select></label><p>每月重选股票。目标仓位仅在评估日生成，最早于下一交易日开盘模拟执行。</p><div class="scroll" id="signals"></div>')+
 section('逐笔模拟成交','<details><summary>查看 '+r.personal.trades.length+' 笔成交</summary><div class="scroll">'+table(['信号日','成交日','代码','股数（买正卖负）','开盘价','费用'],r.personal.trades.slice().reverse().map(t=>[t.signal,t.day,t.code,t.shares,t.price,t.fee]))+'</div></details><p>采用原始开盘价、100 股整手，每笔变化收取 5 元；结果为价格收益模拟，未计分红送转、印花税与滑点。固定股票池存在筛选偏差。</p>')+
 section('读懂本次报告','<label>想了解什么？<input id="question" value="我的最大回撤发生在什么时候？" maxlength="800"></label><label><input id="llm" type="checkbox" style="width:auto;display:inline" '+(config.model?'':'disabled')+'> 发送报告摘要到已配置模型</label><br><button id="ask">解释本次结果</button><p id="answer" role="status"></p><small>快照 '+esc(r.snapshot)+'　算法版本 '+esc(r.version)+'</small>')+'</details>';
 function signals(){
   const list=r.personal.signals[$('day').value],cfg=r.scoring;
   const columns=cfg?['证券','市场分','个人适配分','稳定性分','近期回撤','月选','本次目标','市场因子明细']:['证券','总分','月选','本次目标','因子明细'];
   const rows=list.map(s=>[s.name,...(cfg?[s.market,s.score,s.stability,s.stockDD+'%']:[s.score]),s.selected?'入选':'—',s.weight===null?'沿用':s.weight+'%',Object.entries(s.parts).map(([k,v])=>k+' '+v).join(' / ')]);
   $('signals').innerHTML=(cfg?'<p>个人适配分由市场分（'+(100-cfg.stabilityPct).toFixed(2)+'%）和稳定性分（'+cfg.stabilityPct+'%）加权。稳定性衡量过去 '+cfg.lookback+' 个交易日的最大回撤，跌幅越小分数越高。风险容忍度、衡量范围和应对偏好决定权重，持有期限决定观察窗口。该分数用于相对排名。</p>':'')+table(columns,rows);
 }
 $('revise').onclick=()=>{tab('profile');window.scrollTo(0,0);};
 $('report').querySelector('.decision').insertAdjacentHTML('beforeend',' <button id="toOrders">用这份配置查看交易计划 →</button>');
 $('toOrders').onclick=()=>usePlan(current.profile);
 $('adjustProfile').onclick=$('revise').onclick;
 $('analysisDetail').ontoggle=()=>{if($('analysisDetail').open)draw();};
 $('day').onchange=signals;signals();$('ask').onclick=()=>busy($('ask'),async()=>{$('answer').textContent=(await api('ask',{id:r.id,question:$('question').value,model:$('llm').checked})).answer;});draw();
}
function draw(){const canvas=$('chart');if(!canvas||$('results').hidden||!current)return;
 if(!canvas.clientWidth)return;
 drawRisk(current);
 const box=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1;canvas.width=box.width*ratio;canvas.height=box.height*ratio;
 const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
 const r=current,key=r.profile.basis,lines=[r.personal.curve.map(x=>x[key]),r.baseline.curve.map(x=>x[key]),r.personal.curve.map(x=>x.index)].map(v=>v.map(k=>100*k/v[0]));
 const low=Math.floor(Math.min(...lines.flat())),high=Math.max(low+1,Math.ceil(Math.max(...lines.flat()))),width=box.width-50,height=box.height-40;
 for(let i=0;i<=4;i++){const y=12+i*height/4;ctx.fillStyle='#506770';ctx.fillText((high-(high-low)*i/4).toFixed(1),1,y+4);ctx.strokeStyle='#dce6e8';ctx.beginPath();ctx.moveTo(40,y);ctx.lineTo(box.width,y);ctx.stroke();}
 lines.forEach((line,k)=>{ctx.strokeStyle=['#00776d','#a16d26','#63778a'][k];ctx.lineWidth=k?1.5:2.5;ctx.beginPath();line.forEach((v,i)=>{const x=40+i*width/(line.length-1),y=12+(high-v)*height/(high-low);if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();});ctx.fillText(r.test[0],40,box.height-4);ctx.fillText(r.test[1],box.width-65,box.height-4);}
window.addEventListener('resize',draw);
setup().then(async()=>{
  if(!config.history.length)return;
  const requested=new URLSearchParams(location.search).get('report');
  const id=config.history.find(h=>String(h.id)===requested)?.id||config.history[0].id;
  current=await api('reports/'+id);showReport(true);
  if(requested)tab('results');
}).catch(e=>$('msg').textContent=e.message);

