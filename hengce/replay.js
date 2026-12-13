function replay(report) {
 const sample=report===exampleRun;
 const {personal,baseline,profile:p}=report, a=personal.curve, b=baseline.curve;
 const key=p.basis, end=a.length-1, w=personal.worst;
 const peak=a.findIndex(d=>d.day===w.peak), trough=a.findIndex(d=>d.day===w.trough);
 const returns=values=>values.map(v=>100*(v/values[0]-1));
 const rows=[returns(a.map(d=>d[key])),returns(b.map(d=>d[key])),returns(a.map(d=>d.index))];
 let high=0;
 const drops=[a.map(d=>-d.dd),b.map(d=>-d.dd),a.map(d=>{high=Math.max(high,d.index);return 100*(d.index/high-1)})];
 const colors=['#ff6935','#f6eccc','#89b4ff'];
 const fmt=n=>(n>0?'+':'')+n.toFixed(2)+'%';
 const root=$('replay');
 root.innerHTML=`
 <div class="scope"><div><small>${sample?'DEMO　/　示例 · 内置历史快照':'02　/　'+esc(report.dataLabel||'策略验证')}</small>
 <h2>回测放映室<span>.</span></h2></div>
 <div class="modes"><button aria-pressed="true">累计收益</button><button aria-pressed="false">回撤</button></div></div>
 <div class="spec">${a[0].day} — ${a[end].day}　 /　${a.length} 个交易日　 /　${key==='total'?'全部资金':'策略本金'} ¥ ${money(a[0][key])}${sample?'　 /　技术与量价 · Top 3，预留 3 万元':''}</div>
 <div class="heads">${['个人方案','基准策略','沪深 300'].map((s,i)=>'<div style="--hue:'+colors[i]+'"><i></i>'+s+'<strong></strong></div>').join('')}</div>
 <svg id="timeline" viewBox="0 0 1000 254" preserveAspectRatio="none" aria-label="三条历史曲线"></svg>
 <div class="scrub"><button id="playback">▶ 回放</button><input aria-label="回测交易日" id="seek" type="range" min="0" max="${end}" value="${end}"><output id="stamp"></output></div>
 <div class="readings"></div>
 <button id="worst">定位最大回撤　↘ ${w.pct.toFixed(2)}%</button>
 <div class="spec">个人方案　${w.peak} → ${w.trough}　从高点回落 ¥ ${money(w.loss)}。阴影标出这段区间。</div>`;
 let pos=end, mode=0, timer, y;
 const x=i=>i*910/Math.max(1,end)+78;
 const buttons=root.querySelectorAll('.modes button');
 const chart=$('timeline');
 function plot(){
  const series=mode?drops:rows;
  const max=Math.ceil(Math.max(0,...series.flat())/4)*4;
  const min=Math.min(max-4,Math.floor(Math.min(0,...series.flat())/4)*4);
  y=v=>12+228*(max-v)/(max-min);
  const line=values=>values.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2)).join('');
  chart.innerHTML=`<rect x="${x(peak)}" y="12" height="228" width="${Math.max(0,x(trough)-x(peak))}" fill="#fc6934" opacity=".085"/>`+
  Array.from({length:5},(_,k)=>{
   const v=min+k*(max-min)/4;
   return `<path stroke="#fff" opacity="${v===0?.44:.14}" d="M78 ${y(v)} H988"/><text x="2" y="${y(v)+6}" fill="#bbbcb7">${v}%</text>`
  }).join('')+
  [2,1,0].map(j=>`<path fill="none" vector-effect="non-scaling-stroke" stroke="${colors[j]}" stroke-width="${j?1.4:2.6}" d="${line(series[j])}"/>`).join('')+
  '<g id="cursor"></g>';
  buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',i===mode));
  point(pos);
 }
 function point(i){
  pos=i;
  $('seek').value=i;
  $('stamp').textContent=a[i].day;
  const series=mode?drops:rows;
  root.querySelectorAll('.heads strong').forEach((el,k)=>el.textContent=fmt(series[k][i]));
  $('cursor').innerHTML='<path d="M'+x(i)+' 4V248" stroke="white" opacity=".65" stroke-dasharray="4 4"/>'+series.map((line,j)=>'<circle cx="'+x(i)+'" cy="'+y(line[i])+'" r="5" fill="'+colors[j]+'"/>').join('');
  const diff=a[i][key]-a[0][key];
  root.querySelector('.readings').textContent='个人方案累计盈亏　'+(diff<0?'−':diff>0?'+':'')+'¥ '+money(Math.abs(diff))+'　 /　 较基准 '+(rows[0][i]-rows[1][i]).toFixed(2)+' 个百分点';
 }
 function stop(){clearInterval(timer);timer=null;$('playback').textContent='▶ 回放'}
 root.stop=stop;
 buttons.forEach((btn,i)=>btn.onclick=()=>{mode=i;plot()});
 $('worst').onclick=()=>{stop();mode=1;pos=Math.max(0,trough);plot()};
 $('seek').oninput=e=>{stop();point(+e.target.value)};
 $('playback').onclick=()=>{
  if(timer)return stop();
  if(pos===end)point(0);
  $('playback').textContent='Ⅱ 暂停';
  timer=setInterval(()=>{point(pos+1);if(pos===end)stop()},65)
 };
 chart.onpointermove=chart.onpointerdown=e=>{
  if(timer&&e.type==='pointermove')return;
  stop();
  const rect=chart.getBoundingClientRect();
  point(Math.min(end,Math.max(0,Math.round(((e.clientX-rect.left)*1000/rect.width-78)/910*end))));
 };
 plot();
}
