function nextSession(day){
 for(let i=1;i<=16;i++){
  const stamp=Date.parse(day+'T08:00:00Z')+i*86400000;
  const d=new Date(stamp).toISOString().slice(0,10);
  if(marketDates(stamp).expected===d)return d;
 }
 return null;
}
function orderWindow(day,now=Date.now()){
 if(!day||marketDates(now).expected!==day)return null;
 const next=nextSession(day);
 return next&&now<Date.parse(next+'T09:30:00+08:00')?next:null;
}
function calculateOrders(signals,rows,book,limit,exposure=100){
 const byCode=new Map(signals.map(s=>[s.code,s]));
 if(byCode.size!==20||Object.keys(planDemo.names).some(c=>!byCode.has(c)||!rows[c]||!(rows[c][1]>0)))throw Error('行情或信号不完整，暂不生成。');
 const due=signals.every(s=>Number.isFinite(s.weight)&&s.weight>=0&&s.weight<=100);
 if(!due&&!signals.every(s=>s.weight===null))throw Error('目标权重不完整。');
 const invested=book.list.reduce((sum,h)=>sum+h.qty*rows[h.code][1],0);
 const capital=Math.min(limit,invested+book.cash);
 let cash=Math.min(book.cash,Math.max(0,capital*exposure/100-invested));
 const lines=[];
 for(const s of signals){
  const h=book.list.find(item=>item.code===s.code);
  const held=h?.qty||0,bar=rows[s.code],price=bar[1];
  if(!held&&(!due||!s.weight))continue;
  const move=h?(price/h.cost-1)*100:0;
  const alert=h&&(book.stop&&move<=-book.stop+1e-8?'达到止损线':book.take&&move>=book.take-1e-8?'达到止盈线':'');
  const target=due?Math.floor(capital*s.weight/100/price/100)*100:held;
  let change=target-held,reason='已接近目标仓位';
  if(bar[4]<=0||bar[2]===bar[3]){change=0;reason='停牌或单一价格，等待复核'}
  else if(!due){change=0;reason='今天没有新调仓信号'}
  else if(change>0){
   change=Math.min(Math.floor(change/100),Math.max(0,Math.floor((cash-5)/(price*100))))*100;
   if(alert){change=0;reason='先复核提醒，暂停加仓'}
   else if(change){cash-=price*change+5;reason='低于目标仓位'}
   else reason='可用现金不足一手或已达预算';
  }else if(change<0){
   if(target)change=-Math.floor(-change/100)*100;
   reason=!s.weight?'目标归零，退出':!target?'目标不足一手':change?'高于目标仓位':'差额不足一手';
  }else if(!held)reason='目标不足一手';
  lines.push({code:s.code,price,change,held,reason,alert,move,weight:s.weight,cost:h?.cost});
 }
 return {lines,due,invested,capital};
}
const bookKey='hengce-portfolio-1',strategyKey='hengce-method-1';
function saved(key){try{return JSON.parse(localStorage.getItem(key))}catch{return null}}
let method=saved(strategyKey),account=saved(bookKey),generation=0,dirty=false,expiry=null;
function usePlan(profile,quickMode=false){
 method={profile,quickMode};
 try{localStorage.setItem(strategyKey,JSON.stringify(method))}catch{}
 tab('orders');
}
window.clearQuickPlan=()=>{
 if(method?.quickMode){method=null;try{localStorage.removeItem(strategyKey)}catch{}invalidateOrders()}
};
function invalidateOrders(){
 generation++;expiry=null;
 $('ticket').replaceChildren();
 if(!$('orders').hidden)$('planStatus').textContent='条件已变更，请重新打开交易计划。';
}
function markEdit(){
 dirty=true;invalidateOrders();
 $('planStatus').textContent='持仓有改动，保存后重新计算。';
 $('bookNote').textContent='尚未保存';
}
function addPosition(h={}){
 const line=document.createElement('div');
 line.className='position';
 line.innerHTML='<label>股票<select required>'+Object.entries(planDemo.names).map(([c,n])=>'<option value="'+c+'">'+n+' '+c+'</option>').join('')+'</select></label><label>持有股数<input required type="number" min="1" max="1000000000"></label><label>平均成本（元）<input required type="number" min="0.0001" max="100000" step="0.0001"></label><button type="button">移除</button>';
 const [code,qty,cost]=line.querySelectorAll('select,input');
 if(h.code){code.value=h.code;qty.value=h.qty;cost.value=h.cost}
 line.querySelector('button').onclick=()=>{line.remove();markEdit()};
 $('positions').append(line);
}
if(account){
 $('available').value=account.cash;
 $('stopPct').value=account.stop||'';
 $('takePct').value=account.take||'';
 account.list.forEach(addPosition);
}
$('addStock').onclick=()=>{addPosition();markEdit()};
$('portfolio').oninput=markEdit;
$('portfolio').onsubmit=e=>{
 e.preventDefault();
 const list=Array.from(document.querySelectorAll('.position'),line=>{
  const [code,qty,cost]=line.querySelectorAll('select,input');
  return {code:code.value,qty:+qty.value,cost:+cost.value};
 });
 if(new Set(list.map(x=>x.code)).size!==list.length){$('bookNote').textContent='同一股票请合并股数与成本。';return}
 const next={list,cash:+$('available').value,stop:+$('stopPct').value,take:+$('takePct').value};
 try{localStorage.setItem(bookKey,JSON.stringify(next))}catch{$('bookNote').textContent='浏览器无法保存，请检查存储权限。';return}
 account=next;dirty=false;$('bookNote').textContent='已保存';$('book').open=false;openPlan();window.scrollTo(0,0);
};
function displayPlan(result,book,day,next,caption,demo=false){
 const {lines,due,capital}=result;
 const count=lines.filter(l=>l.change).length;
 const alerts=lines.filter(l=>l.alert).length;
 $('ticket').innerHTML='<div class="tradeHead"><small>'+esc(caption)+'</small><h2>'+(demo?'历史演示 · 已过期':count?'下个开盘复核 '+count+' 笔调仓':alerts?'有持仓需要复核':'等待，不调仓')+'</h2><div>信号日 '+day+'　 /　'+(due?'仅适用 '+next+' 开盘':'本次无新权重')+'　 /　计算本金 '+yuan(capital)+'</div></div>'+
 (lines.length?'<div class="slip">'+lines.map(l=>{
  const label=l.change>0?'买入':l.change<0?'卖出':l.alert?'复核':l.held?'持有':'等待';
  const levels=l.held?[book.stop?'止损 '+(l.cost*(1-book.stop/100)).toFixed(2):'',book.take?'止盈 '+(l.cost*(1+book.take/100)).toFixed(2):''].filter(Boolean):[];
  return '<div><div><strong>'+planDemo.names[l.code]+'</strong><small>'+l.code+' · 收盘 ¥ '+l.price.toFixed(2)+'</small></div><div><b>'+label+(l.change?' '+Math.abs(l.change)+' 股':'')+'</b><small>'+(l.change?'约 '+yuan(Math.abs(l.change)*l.price):'持有 '+l.held+' 股')+'</small></div><div>'+l.reason+(due?' · 目标 '+l.weight+'%':'')+'<small>'+(l.held?'持仓盈亏 '+l.move.toFixed(2)+'%　':'')+levels.join(' / ')+'</small>'+(l.alert?'<b>'+l.alert+'，请复核退出条件</b>':'')+'</div></div>'
 }).join('')+'</div>':'<p>空仓且没有新的买入目标，等待下一次评估。</p>')+
 '<p>按收盘价估算，实际开盘需重新核对价格、可卖股数及费用。'+(demo?'历史示例使用虚拟持仓，不可执行。':'仅供模拟，未提交任何订单。')+'</p>';
}
$('planDemoBtn').onclick=()=>{
 invalidateOrders();
 const book={cash:60000,stop:8,take:20,list:[{code:'600036',cost:40,qty:200}]};
 $('planStatus').innerHTML='示例使用内置历史快照和虚拟持仓，不读取你的账户。 <button id="leaveDemo">返回今日</button>';
 $('leaveDemo').onclick=openPlan;
 displayPlan(calculateOrders(planDemo.signals,planDemo.rows,book,70000,37.5),book,planDemo.day,'2026-12-02','DEMO　/　技术与量价 · 月度调仓',true);
};
function blocked(text,destination,label){
 $('planStatus').textContent=text+' ';
 const button=document.createElement('button');button.textContent=label;
 button.onclick=()=>tab(destination);$('planStatus').append(button);
 if(destination==='market'&&label!=='行情数据'){
  const refresh=document.createElement('button');
  refresh.textContent='更新并重算';
  refresh.onclick=async()=>{
   if($('updateMarket').disabled)return;
   refresh.disabled=true;
   await $('updateMarket').onclick();
   if(!$('orders').hidden)openPlan();
  };
  $('planStatus').append(refresh);
 }
}
async function openPlan(){
 invalidateOrders();
 const seq=generation;
 if(dirty){$('book').open=true;$('planStatus').textContent='请先保存持仓改动。';return}
 if(!method)return blocked('先用省心建议选出方案，或从个人策略报告中选用配置。','simple','去填四项 →');
 const p=method.profile,limit=p.capital-p.reserve;
 const caption=(p.model==='dual'?'技术与量价':'五因子')+' · '+({monthly:'每月',weekly:'每周',daily:'每日'})[p.frequency]+'复核';
 $('planStatus').textContent=caption+'　 /　策略预算 '+yuan(limit)+'。';
 if(!account){$('book').open=true;$('planStatus').append(' 请先确认现金和持仓。空仓只需填写可用现金。');return}
 $('planStatus').append(' 正在检查行情与风险…');
 await restored;
 if(seq!==generation)return;
 const day=lastImport,next=orderWindow(day),raw=rawSnapshot;
 if(day&&marketDates().expected===day&&nextSession(day)&&!next)return blocked('本次计划已于 '+nextSession(day)+' 09:30 失效。收盘后再核对新信号。','market','行情数据');
 if(!next||!raw||!checked||sourceLabel.includes('导入'))return blocked('等待更新。当前日线 '+(day||'不可用')+'，应到 '+(marketDates().expected||'交易日历待核验')+'。需验证行情来源且下一开盘尚未到来。','market','检查行情 →');
 try{
  const data=JSON.parse(raw);
  const rows=Object.fromEntries(tickers.map(c=>[c,data[c][day]]));
  if(!tickers.every(c=>rows[c]&&Object.keys(data[c]).sort().at(-1)===day))throw Error();
  const report=await calculate('report',p,raw);
  if(seq!==generation)return;
  if(report.test[1]!==day||raw!==rawSnapshot||!orderWindow(day))throw Error();
  if(!report.risk?.matched||!report.horizon||!report.personal.trades.length||report.personal.worst.pct>p.tolerance||
    (method.quickMode&&!checkChoice(report,{capital:p.capital,limit,loss:p.capital*p.tolerance/100}).ok))
   return blocked('暂缓新增交易。当前配置未通过最新风险或样本检查，请重新评估。','simple','重新评估');
  const result=calculateOrders(report.personal.signals[day],rows,account,limit,report.exposure);
  $('planStatus').textContent=caption+'　 /　可用现金 '+yuan(account.cash)+'　 /　持仓市值 '+yuan(result.invested)+'　 /　'+currentDataLabel();
  displayPlan(result,account,day,next,caption);
  expiry=day;
 }catch{if(seq===generation)blocked('行情不完整、已失效或计算未完成，暂停生成。','market','核对数据 →')}
}
function expireOrders(){
 if(expiry&&!orderWindow(expiry)){
  invalidateOrders();blocked('本次计划已过期，请等待最新收盘日线。','market','更新行情');
 }
}
setInterval(expireOrders,10000);
document.addEventListener('visibilitychange',expireOrders);
