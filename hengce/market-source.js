const index='000300';
const tickers='601088 600900 002714 601225 600188 600036 600309 601006 600011 600795 000876 601872 600426 002064 600160 601898 601985 300498 002311 001965 000300'.split(' ');

async function daily(code,adjustment,cutoff,provider){
  const secid=(code.startsWith('6')||code===index?'1.':'0.')+code;
  const symbol=(secid.startsWith('1.')?'sh':'sz')+code;
  const eastmoney='https://push2his.eastmoney.com/api/qt/stock/kline/get?secid='+secid+
    '&klt=101&fqt='+(adjustment?1:0)+'&lmt=640&end='+cutoff.replaceAll('-','')+
    '&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56';
  const tencentEndpoints={
    tencent:'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get',
    ifzq:'https://ifzq.gtimg.cn/appstock/app/fqkline/get',
    qq:'https://proxy.finance.qq.com/ifzqgtimg/appstock/app/newfqkline/get'
  };
  const tencent=tencentEndpoints[provider]+'?param='+symbol+',day,,,640,'+(adjustment?'qfq':'');
  const isTencent=provider!=='eastmoney';
  const response=await fetch(isTencent?tencent:eastmoney,{signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error('行情源 HTTP '+response.status);
  const body=await response.json();
  const series=body.data?.[symbol];
  const rows=isTencent?(adjustment?series?.qfqday??series?.day:series?.day):body.data?.klines;
  if(!Array.isArray(rows))throw Error('行情响应缺少日线');
  const bars={};
  for(const entry of rows){
    const row=typeof entry==='string'?entry.split(','):entry;
    if(row[0]>cutoff)continue;
    const values=row.slice(1,6).map(Number);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(row[0])||values.length!==5||
       values.some((n,i)=>!Number.isFinite(n)||(i===4?n<0:n<=0)))throw Error('日线字段异常');
    bars[row[0]]=values;
  }
  return bars;
}

async function fetchSymbolHistory(code,cutoff,provider){
  const raw=await daily(code,'',cutoff,provider);
  const adjusted=code===index?raw:await daily(code,'qfq',cutoff,provider);
  const days=Object.keys(raw).filter(day=>adjusted[day]).sort();
  if(days.length<200)throw Error('历史日线不足');
  return {last:days.at(-1),series:Object.fromEntries(days.map(day=>[day,[...raw[day],...adjusted[day].slice(0,4)]]))};
}

// Shanghai Stock Exchange's published 2026 closure schedule.
const closures2026=[[101,103],[215,223],[404,406],[501,505],[619,621],[925,927],[1001,1007]];
function marketDates(now=Date.now()){
  const shanghai=new Date(now+8*3600000);
  if(shanghai.getUTCHours()<15)shanghai.setUTCDate(shanghai.getUTCDate()-1);
  const cutoff=shanghai.toISOString().slice(0,10);
  while(shanghai.getUTCFullYear()===2026){
    const md=(shanghai.getUTCMonth()+1)*100+shanghai.getUTCDate();
    if(shanghai.getUTCDay()%6!==0&&!closures2026.some(([a,b])=>a<=md&&md<=b)){
      return {cutoff,expected:shanghai.toISOString().slice(0,10)};
    }
    shanghai.setUTCDate(shanghai.getUTCDate()-1);
  }
  return {cutoff,expected:null};
}

async function fetchMarketSnapshot(provider='tencent',dates=marketDates()){
  const {cutoff,expected}=dates;
  const data={},errors=[],latest={};
  for(let start=0;start<tickers.length;start+=6){
    await Promise.all(tickers.slice(start,start+6).map(async code=>{
      try{const result=await fetchSymbolHistory(code,cutoff,provider);data[code]=result.series;latest[code]=result.last;}
      catch(error){errors.push({code,reason:error.message});}
    }));
  }
  const day=Object.values(latest).sort().at(-1);
  for(const code of Object.keys(latest)){
    if(latest[code]!==day||(expected&&latest[code]!==expected))errors.push({code,reason:'已到 '+latest[code]+'，应到 '+(expected||day)});
  }
  if(errors.length)return Response.json({error:'行情源未返回完整的应到日线',latest:day,expected,errors},{status:502});
  return Response.json({data,latest:day,checked:new Date().toISOString(),coverage:tickers.length,source:provider==='eastmoney'?'东方财富日线':'腾讯证券日线'},{headers:{'Cache-Control':'no-store'}});
}

