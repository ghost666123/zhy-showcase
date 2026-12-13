// Report fields are numeric or escaped before entering markup.
function decisionSummary(r){
 const p=r.profile, risk=r.risk, e=risk?.estimate;
 const checks=risk?.checks||[], hits=checks.filter(x=>x.inside).length;
 const folds=(risk?.folds||[]).filter(x=>x.dd!==null);
 const breaches=folds.filter(x=>x.dd>p.tolerance).length;
 const dd=r.personal.worst.pct;
 let title,reason;
 if(!risk){
   title='先用当前画像重新评估';
   reason='这份旧报告仅提供历史回测。重新生成后即可查看与仓位对应的盈亏情景。';
 }else if(!risk.matched){
   title='暂缓采用，先调整风险预算';
   reason='四档候选仓位均未通过筛选。这里展示的是最低档试算，建议保留预留资金，再降低仓位上限重算。';
 }else if(dd>p.tolerance){
   title='先降低仓位上限，再评估';
   reason='这档方案在验证期曾回撤 '+dd.toFixed(2)+'%，超过你填写的 '+p.tolerance+'%。下方金额对应调整前的方案。';
 }else if(!e||!r.horizon){
   title='先观察，等待更完整的持有期样本';
   reason='当前历史不足以同时验证这段期限的表现和盈亏区间。';
 }else if(breaches||checks.length<10||hits/checks.length<.8){
   title='先按这档仓位模拟观察';
   reason='整段验证最大回撤 '+dd.toFixed(2)+'%，你的容忍线是 '+p.tolerance+'%。'+
     (breaches?'分段重选仓位时，'+folds.length+' 段中有 '+breaches+' 段超限。':'盈亏区间仍需更多历史检验。')+
     '先保留现金，按你选择的频率复核。';
 }else{
   title='按当前仓位上限跟踪方案';
   reason='历史验证回撤在容忍范围内。下次复核时，优先检查资金用途和实际回撤是否发生变化。';
 }
 const pnl=n=>n===0?'持平':(n<0?'亏 ':'赚 ')+money(Math.abs(n))+' 元';
 const budget=p.capital-p.reserve;
 const latest=r.personal.signals[r.test[1]]||[];
 const picks=r.scoring?'<details><summary>查看本期入选证券的个人评分</summary><p>本月入选证券按截止日适配分排序。月内评分随行情更新。</p>'+table(['证券','市场分','你的适配分'],latest.filter(s=>s.selected).map(s=>[s.name,s.market,s.score]))+'</details>':'';
 const forecast=e?'<strong>'+pnl(e.low)+' 至 '+pnl(e.high)+'</strong><p>从模拟余额 '+money(e.start)+' 元起算，中间 90% 情景的期末损益。'+(checks.length?'历史检验 '+checks.length+' 次，命中 '+hits+' 次。':'暂无完整历史检验窗口。')+
   (checks.length<10||hits/checks.length<.8?'估计仅供压力测试，实际亏损可能更大。':'实际结果可能落在区间外。')+'</p>':'<strong>暂无可核对的估计</strong><p>可重新评估画像，或等待更多历史数据。</p>';
 return '<article class="decision"><small>'+esc(p.name)+' · 行情截至 '+esc(r.test[1])+'</small><h2>'+title+'</h2><p>'+reason+'</p>'+
   '<div class="decision-grid"><div><h3>'+(risk?.matched?'模拟股票仓位上限':'本报告试算仓位上限')+'</h3><strong>'+r.exposure+'% · '+money(budget*r.exposure/100)+' 元</strong><p>按起始策略本金 '+money(budget)+' 元折算；另留 '+money(p.reserve)+' 元用于应急及确定支出。</p></div>'+
   '<div><h3>约 '+p.months+' 个月的盈亏情景</h3>'+forecast+'</div></div>'+picks+'<button id="adjustProfile">调整画像并重新评估</button></article>';
}

function riskPanels(r,section,basis){
 const risk=r.risk;
 if(!risk)return '';
 const e=risk.estimate, p=r.profile;
 const number=x=>Number(x).toLocaleString('zh-CN',{maximumFractionDigits:0,signDisplay:'exceptZero'});
 const h=risk.checks, inside=h.filter(x=>x.inside).length;
 let band='<p>当前可用历史不足以估计这个期限。</p>';
 if(e){
   const min=Math.min(0,e.low),max=Math.max(0,e.high),span=max-min||1;
   const where=x=>Math.max(0,Math.min(100,100*(x-min)/span));
   band='<p>从 '+esc(r.test[1])+' 的模拟余额 <b>'+money(e.start)+' 元</b> 起算，约 '+e.days+' 个交易日后，按'+basis+'估计的期末损益：</p>'+
     '<div class="risk-range"><div><small>偏弱情景 · 第 5 百分位</small><strong>'+number(e.low)+' 元</strong></div><div><small>偏强情景 · 第 95 百分位</small><strong>'+number(e.high)+' 元</strong></div></div>'+
     '<div class="band-track"><i style="left:'+where(e.low)+'%;width:'+(where(e.high)-where(e.low))+'%"></i><b title="盈亏平衡" style="left:'+where(0)+'%"></b><em title="中位数" style="left:'+where(e.median)+'%"></em></div>'+
     '<p>竖线为盈亏平衡点，圆点为中位数（'+number(e.median)+' 元）。中间 90% 的模拟结果落入色带，两端仍可能出现更大盈亏。</p>'+
     table(['情景指标','模型估计'],[['期末亏损的路径占比',e.lossPct+'%'],['期间回撤曾超过个人容忍线',e.breachPct+'%'],['最差 5% 路径平均期末损益',number(e.tail)+' 元']])+
     '<p class="calibration"><b>区间历史检验　'+inside+' / '+h.length+' 个完整窗口命中</b><br>'+(h.length<10?'独立窗口较少，请将区间用于压力讨论。':'可展开查看每次实际盈亏。')+'</p><details><summary>查看估计方法和每次检验</summary><p>按连续 5 日为一块，从 '+e.observations+' 个历史日收益循环抽样，生成 '+e.paths+' 条路径，预留现金固定。它假设历史波动可代表未来。真实市场突变可能超出模拟范围。</p>'+
     (h.length?table(['预测起点','到期日','当时估计（元）','实际变化（元）'],h.map(x=>[x.start,x.end,number(x.low)+' 至 '+number(x.high),number(x.actual)])):'')+'</details>';
 }
 const tested=risk.folds.filter(x=>x.dd!==null),exceeded=tested.filter(x=>x.dd>p.tolerance);
 return section('持有期盈亏情景',band)+section('回撤与个人容忍线','<p>色带显示从此前资金高点跌去的比例，虚线标记你的 '+p.tolerance+'% 容忍线。</p><canvas id="ddplot" aria-label="逐日回撤与容忍线"></canvas><label>查看某个交易日<input type="range" id="inspectDay" min="0" max="'+(r.personal.curve.length-1)+'" value="'+(r.personal.curve.length-1)+'"></label><output id="dayDetail"></output>')+
 section('仓位规则经得起几次检验？','<p>每经过 63 个交易日重新用此前数据选仓位，再从相同本金独立开局验证下一段。'+tested.length+' 段可评估，'+exceeded.length+' 段回撤超限，'+(risk.folds.length-tested.length)+' 段无匹配仓位。跨窗口持续回撤另见上图。</p><div class="scroll">'+table(['验证起点','验证终点','仓位上限','窗口回撤'],risk.folds.map(x=>[x.start,x.end,x.exposure===null?'无匹配':x.exposure+'%',x.dd===null?'—':x.dd+'%']))+'</div><h3>相同画像与验证期</h3>'+table(['仓位筛选规则','仓位上限','区间收益','最大回撤','手续费'],[['旧版 · 历史最大回撤',risk.previous.exposure+'%',risk.previous.ret+'%',risk.previous.dd+'%',money(risk.previous.fees)+' 元'],['新版 · 加入压力测试',r.exposure+'%',risk.current.ret+'%',risk.current.dd+'%',money(risk.current.fees)+' 元']]))+
 section('结合你这份画像',risk.advice.map(s=>'<p class="advice">'+esc(s)+'</p>').join(''));
}

function drawRisk(r){
 const canvas=document.getElementById('ddplot');
 if(!canvas||!canvas.clientWidth)return;
 const curve=r.personal.curve,tol=r.profile.tolerance,field=r.profile.basis;
 const slider=document.getElementById('inspectDay'),idx=Number(slider.value);
 const width=canvas.clientWidth,height=180,dpr=window.devicePixelRatio||1;
 canvas.width=width*dpr;canvas.height=height*dpr;
 const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);
 const max=Math.max(1,tol,...curve.map(d=>d.dd))*1.1;
 const x=i=>40+(width-54)*i/(curve.length-1);
 const y=v=>12+v/max*(height-34);
 ctx.font='12px sans-serif';
 for(const v of [0,max/2,max]){ctx.fillStyle='#526976';ctx.fillText(v.toFixed(1)+'%',0,y(v)+4);ctx.strokeStyle='#d7e4e4';ctx.beginPath();ctx.moveTo(40,y(v));ctx.lineTo(width-12,y(v));ctx.stroke();}
 ctx.beginPath();ctx.moveTo(x(0),y(0));curve.forEach((d,i)=>ctx.lineTo(x(i),y(d.dd)));ctx.lineTo(x(curve.length-1),y(0));ctx.closePath();ctx.fillStyle='#b6dad6';ctx.fill();
 ctx.beginPath();curve.forEach((d,i)=>i?ctx.lineTo(x(i),y(d.dd)):ctx.moveTo(x(i),y(d.dd)));ctx.strokeStyle='#167b74';ctx.stroke();
 ctx.setLineDash([5,4]);ctx.strokeStyle='#a44735';ctx.beginPath();ctx.moveTo(40,y(tol));ctx.lineTo(width-12,y(tol));ctx.stroke();ctx.setLineDash([]);
 ctx.fillStyle='#063d4a';ctx.beginPath();ctx.arc(x(idx),y(curve[idx].dd),4,0,Math.PI*2);ctx.fill();
 document.getElementById('dayDetail').textContent=curve[idx].day+'　账户 '+money(curve[idx][field])+' 元　回撤 '+curve[idx].dd.toFixed(2)+'%';
 slider.oninput=()=>drawRisk(r);
 canvas.onpointerdown=event=>{const pos=(event.clientX-canvas.getBoundingClientRect().left-40)/(width-54);slider.value=Math.round(Math.max(0,Math.min(1,pos))*(curve.length-1));drawRisk(r);};
}

