// Amounts in whole yuan. This is a hypothetical drawdown budget, not a loss guarantee.
function cashPlan({capital,reserve,loss,when}){
 const free=capital-reserve;
 if(free<0)throw Error('预留金额超过了总金额，请核对这两项。');
 if(loss>capital)throw Error('能接受的亏损不能超过总金额。');
 const hold=free===0?'这笔钱已全部留作应急或支出。':when==='soon'?'一年内就有用款计划，遇到下跌时可能来不及等到恢复。':when==='unsure'?'用钱时间还不确定，先保证随时可用。':loss===0?'股票会亏损，无法满足零亏损要求。':'';
 const limit=hold?0:Math.min(free,Math.floor(loss*10/3));
 return {capital,reserve,loss,limit,hold,cash:capital-limit};
}
function checkChoice(r,plan){
 const points=r.personal.curve;
 let peak=plan.capital,maxLoss=0;
 for(const point of points){
  peak=Math.max(peak,point.total);
  maxLoss=Math.max(maxLoss,peak-point.total);
 }
 const enough=r.risk?.matched&&r.risk?.estimate&&r.horizon&&r.personal.trades.length>0;
 const ok=enough&&maxLoss<=plan.loss&&r.personal.worst.pct<=r.profile.tolerance;
 return {ok,maxLoss,model:r.profile.model,amount:Math.floor(plan.limit*r.exposure/100),enough:!!enough};
}
const yuan=n=>'¥ '+money(n);
let revision=0;
const quick=$('quick'),card=$('advice');
function explain(plan,example=false){
 const {capital,loss,limit,hold,cash}=plan;
 card.innerHTML='<small>'+(example?'示例　/　总额 10 万 · 预留 3 万 · 可承受亏损 5 千 · 一年后用钱':'你的资金安排　/　按已填金额估算')+'</small>'+
 (hold?'<h2>先把这笔钱留好。</h2><strong>'+yuan(capital)+'</strong><p>'+hold+'</p><p>把近期要用的钱放在可随时支取的账户里。等用款时间和可承受的损失都明确后再评估。</p>':
 '<h2>先留好这笔钱</h2><strong>'+yuan(cash)+'</strong><p>应急和支出预留 '+yuan(plan.reserve)+'。'+(cash>plan.reserve?'另外留出 '+yuan(cash-plan.reserve)+'，降低波动对生活的影响。':'')+'</p>'+
 '<h3>最多用 '+yuan(limit)+' 做模拟</h3><p>假设这部分下跌 30%，约亏 '+yuan(limit*.3)+'，在你填写的 '+yuan(loss)+' 以内。30% 是压力测试假设，实际可能亏得更多。</p>'+
 '<p>若用钱时间提前或可承受的损失变小，重新计算。</p>')+
 (example?'<button id="fillSample">用这个例子试一试 →</button>':hold?'': '<div id="verdict" role="status"></div><button hidden id="compare">重新检验</button>');
 if(example)$('fillSample').onclick=()=>{
  for(const [k,v] of Object.entries({capital:100000,reserve:30000,loss:5000,when:'later'}))quick.elements.namedItem(k).value=v;
  quick.requestSubmit();
 };
 else if(!hold){ $('compare').onclick=()=>comparePlans(plan);comparePlans(plan); }
}
function clearPlan(){
 window.clearQuickPlan?.();
 revision++;
 $('quickError').textContent='';
 card.innerHTML='<small>资金安排</small><h2>填好四项，就能看到建议。</h2><p>先算留下多少钱能让你安心，再看剩下的部分能否承受波动。金额只在当前页面计算。</p>';
}
quick.oninput=clearPlan;
quick.onsubmit=event=>{
 event.preventDefault();clearPlan();
 const {capital,reserve,loss,when}=Object.fromEntries(new FormData(quick));
 try{
  explain(cashPlan({capital:+capital,reserve:+reserve,loss:+loss,when}));
  card.focus({preventScroll:true});
  card.scrollIntoView({block:'nearest'});
 }catch(e){$('quickError').textContent=e.message}
};
explain(cashPlan({capital:100000,reserve:30000,loss:5000,when:'later'}),true);
async function comparePlans(plan){
 const stamp=++revision,btn=$('compare'),out=$('verdict');
 btn.disabled=true;
 out.textContent='正在检查历史行情…';
 try{
  await restored;
  let raw=rawSnapshot,source=currentDataLabel();
  if(!raw){
   const response=await fetch('/market-fallback.json');
   if(!response.ok)throw Error();
   raw=JSON.stringify((await response.json()).data);
   source='内置历史快照';
  }
  const trials=[];
  for(const model of ['dual','five']){
   if(stamp!==revision)return;
   out.textContent='正在检验第 '+(trials.length+1)+' 种策略，共 2 种…';
   const profile={name:'省心检验',capital:plan.capital,reserve:plan.cash,basis:'total',
    tolerance:100*plan.loss/plan.capital,exposure:75,cap:30,reaction:'review',
    frequency:'monthly',months:12,model};
   const report=await calculate('report',profile,raw);
   trials.push({...checkChoice(report,plan),day:report.test[1]});
  }
  if(stamp!==revision)return;
  const best=trials.filter(t=>t.ok&&t.amount>0).sort((a,b)=>a.maxLoss-b.maxLoss)[0];
  const names={dual:'技术与量价',five:'五因子'};
  const action=best?'先模拟「'+names[best.model]+'」，起始股票仓位上限约 '+yuan(best.amount)+'。其验证期内从高点最多回落 '+yuan(best.maxLoss)+'，每月复核一次。':
   '先暂缓。'+(trials.every(t=>t.enough)?'两种策略在验证期都超过了你的风险预算。':'没有方案同时满足样本、成交和风险要求。')+' 保留现金，等预算或数据变化后再评估。';
  out.innerHTML='<h3>'+action+'</h3><p>'+esc(source)+' · 验证截至 '+esc(trials[0].day)+'。只作历史模拟，不能预测未来。</p><details><summary>怎么选的？</summary>按月查看，模拟持有 12 个月。先核对历史与压力测试，再从通过的策略中选最大金额回落较小的一种。'+trials.map(t=>'<p>'+names[t.model]+'　'+(t.enough?'最大回落 '+yuan(t.maxLoss):'未通过筛选或样本不足')+'</p>').join('')+'</details>';
  if(best&&window.usePlan){
   const pick={name:'省心建议',capital:plan.capital,reserve:plan.cash,basis:'total',tolerance:100*plan.loss/plan.capital,exposure:75,cap:30,reaction:'review',frequency:'monthly',months:12,model:best.model};
   out.insertAdjacentHTML('beforeend','<button id="quickOrders">查看交易计划 →</button>');
   $('quickOrders').onclick=()=>usePlan(pick,true);
  }
 }catch{
  out.textContent='暂时无法完成历史检验。上方金额仅为压力估算，请先保留资金，稍后重试。';
 }finally{btn.disabled=false;btn.hidden=false}
}
