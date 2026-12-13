"""Deterministic profile constraints, close signals and next-open simulation."""
from functools import lru_cache
from datetime import date
from calendar import monthrange
from math import isfinite
from statistics import mean
from market import NAMES, INDEX, snapshot
from risk import changes, coverage, scenarios

DEFAULT = dict(name="示例画像", capital=100000, reserve=30000, tolerance=10,
               basis="total", exposure=75, cap=30, frequency="monthly", months=6, model="dual", reaction="review")
VERSION="3.0"
def validate(inputs):
    p={k:inputs.get(k,v) for k,v in DEFAULT.items()}
    p["name"]=str(p["name"]).strip()[:40]
    if p["reaction"] not in ("review","reduce","exit"): raise ValueError("请选择回撤时的操作偏好")
    for k in ("capital","reserve","tolerance","exposure","cap","months"):
        p[k]=float(p[k])
        if not isfinite(p[k]): raise ValueError("请填写有效数字")
    if not 0<p["capital"]<=1e10 or not 0<=p["reserve"]<=p["capital"]: raise ValueError("预留资金应在零与总本金之间")
    if any(not 0<p[k]<=100 for k in ("tolerance","exposure","cap")): raise ValueError("百分比须大于 0 且不超过 100")
    if p["basis"] not in ("total","strategy") or p["model"] not in ("dual","five") or p["frequency"] not in ("monthly","weekly","daily") or p["months"] not in (3,6,12): raise ValueError("画像选项无效")
    return p

def clip(x): return min(100,max(0,x))

def profile_weights(p):
    # Translate the questionnaire's account-level loss tolerance to strategy capital.
    fraction=(p["capital"]-p["reserve"])/p["capital"] if p["basis"]=="total" else 1
    tolerance=p["tolerance"]/fraction
    caution={"review":0,"reduce":.08,"exit":.15}[p["reaction"]]
    weight=min(.65,max(.15,.5-tolerance/100+caution+(.06 if p["months"]==3 else 0)))
    return weight,{3:20,6:40,12:60}[p["months"]]

def security_fit(market_score,closes,weight):
    peak=closes[0]
    worst=0
    for close in closes:
        peak=max(peak,close)
        worst=max(worst,100*(1-close/peak))
    stability=100/(1+worst/10)
    return market_score*(1-weight)+stability*weight,worst,stability

def personal_scores(data,market_scores,p):
    weight,lookback=profile_weights(p)
    result={}
    for code in NAMES:
        rows=data[code]
        dates=sorted(rows)
        closes=[rows[d][6] for d in dates]
        result[code]={}
        for i,d in enumerate(dates):
            if d not in market_scores[code]: continue
            market_score,parts=market_scores[code][d]
            fit,drawdown,stability=security_fit(market_score,closes[i-lookback+1:i+1],weight)
            result[code][d]=(fit,parts,dict(market=round(market_score,2),stockDD=round(drawdown,2),stability=round(stability,2)))
    return result

def factors(window,model):
    # Raw OHLCV followed by adjusted open, close, high, low.
    closes=[r[6] for r in window]
    volumes=[r[4] for r in window]
    ma=lambda n:sum(closes[-n:])/n
    m5,m10,m20,m60=map(ma,(5,10,20,60))
    prev5,prev20=sum(closes[-6:-1])/5,sum(closes[-21:-1])/20
    cross=1 if m5>m20 and prev5<=prev20 else -1 if m5<m20 and prev5>=prev20 else 0
    ret=closes[-1]/closes[-2]-1
    v5,v20=sum(volumes[-5:])/5,sum(volumes[-20:])/20
    ratio=volumes[-1]/v5 if v5 else 1
    if model=="dual":
        trend=15 if m5>m10>m20 else 8 if m5>m10 else -10 if m5<m10<m20 else 0
        tech=clip(50+trend+15*cross+10*((closes[-1]>m60)-(closes[-1]<m60))+(10 if ret>.02 else -10 if ret<-.02 else 5 if ret>0 else 0))
        volume=50+(15 if ratio>1.5 else 8 if ratio>1.2 else -10 if ratio<.6 else 0)
        volume+=15 if ret>0 and ratio>1 else -15 if ret<0 and ratio>1 else -5 if ret>0 and ratio<.8 else 0
        volume+=10 if v5>1.2*v20 else -5 if v5<.7*v20 else 0
        parts={"趋势技术":tech,"量价配合":clip(volume)}
        return mean(parts.values()),parts
    op,cl,hi,lo=window[-1][5:9]
    vwap=sum(a*b for a,b in zip(closes[-5:],volumes[-5:]))/(5*v5) if v5 else cl
    fund=clip(50+200*(cl/vwap-1))
    sentiment=70 if ret>0 and ratio>1.5 else 30 if ret<0 and ratio>1.5 else 50
    prev_high=max(r[7] for r in window[-6:-1])
    trap=30 if (hi>lo and (hi-max(op,cl))/(hi-lo)>.6) or hi>prev_high>cl else 50
    tech=clip(50+(15 if m5>m10>m20 else 8 if m5>m20 else -10 if m5<m20 else 0)+20*cross+(10 if cl>m60 else -5))
    # Pivot two sessions ago becomes observable only at today's close.
    pivot=window[-3]
    sides=window[-5:-3]+window[-2:]
    turn=30 if pivot[7]>max(r[7] for r in sides) else 70 if pivot[8]<min(r[8] for r in sides) else 50
    parts=dict(zip(("量价资金强度","放量方向","上影与突破","均线趋势","已确认顶底"),(fund,sentiment,trap,tech,turn)))
    return sum(a*b for a,b in zip(parts.values(),(.3,.2,.2,.2,.1))),parts

@lru_cache(maxsize=4)
def prepared(key,model):
    _,data=snapshot(key)
    scores={}
    for code in NAMES:
        dates=sorted(data[code])
        rows=[data[code][d] for d in dates]
        scores[code]={dates[i]:factors(rows[i-59:i+1],model) for i in range(59,len(rows))}
    first_ready=max(min(series) for series in scores.values())
    dates=[d for d in sorted(data[INDEX]) if d>=first_ready]
    return data,scores,dates

def simulate(data,scores,dates,p,exposure,cap,freq,save_signals=True):
    start=cash=p["capital"]-p["reserve"]
    holdings={c:0 for c in NAMES}
    prices={}
    pending=None
    selected=[]
    curve,trades,signals=[],[],{}
    peak=start if p["basis"]=="strategy" else p["capital"]
    peak_date=dates[0]
    worst=dict(pct=0,peak=peak_date,trough=peak_date,loss=0)
    old_month=old_week=""
    for d in dates:
        rows={c:data[c][d] for c in NAMES if d in data[c]}
        if pending:
            signal_day,weights=pending
            opening=cash+sum(q*(rows[c][0] if c in rows else prices.get(c,0)) for c,q in holdings.items())
            changes={}
            for c,r in rows.items():
                if r[4]>0 and r[2]!=r[3]:
                    changes[c]=int(opening*weights.get(c,0)/r[0]/100)*100-holdings[c]
            for c,change in sorted(changes.items(),key=lambda item:item[1]):
                price=rows[c][0]
                if change>0: change=min(change,max(0,int((cash-5)/price/100))*100)
                if change:
                    holdings[c]+=change
                    cash-=change*price+5
                    trades.append(dict(day=d,signal=signal_day,code=c,shares=change,price=price,fee=5))
            pending=None
        prices.update({c:r[1] for c,r in rows.items()})
        value=cash+sum(q*prices.get(c,0) for c,q in holdings.items())
        total=value+p["reserve"]
        chosen=value if p["basis"]=="strategy" else total
        if chosen>=peak: peak,peak_date=chosen,d
        dd=(peak-chosen)/peak*100 if peak else 0
        if dd>worst["pct"]: worst=dict(pct=dd,peak=peak_date,trough=d,loss=peak-chosen)
        curve.append(dict(day=d,strategy=round(value,2),total=round(total,2),dd=round(dd,3),cash=round(cash,2),index=data[INDEX][d][1]))
        ranking=sorted((c for c in NAMES if d in scores[c]),key=lambda c:(-scores[c][d][0],c))
        month=d[:7]
        week=date.fromisoformat(d).isocalendar()[:2]
        monthly=month!=old_month
        complete=len(ranking)==len(NAMES)
        if monthly and complete: selected=ranking[:3 if p["model"]=="dual" else 5]
        is_eval=monthly or freq=="daily" or (freq=="weekly" and week!=old_week)
        if is_eval and complete:
            raw={c:max(0,min(1,(scores[c][d][0]-40)/20)) if p["model"]=="dual" else round(max(0,min(10,(scores[c][d][0]-40)/4)))/10 for c in selected}
            denom=sum(raw.values())
            weights={c:min(cap,exposure*(v/denom if denom else (1/len(raw) if p["model"]=="dual" else 0))) for c,v in raw.items()}
            pending=d,weights
        else: weights={}
        if save_signals:
            signals[d]=[dict(code=c,name=NAMES[c],score=round(scores[c][d][0],2),parts={k:round(v,2) for k,v in scores[c][d][1].items()},selected=c in selected,weight=round(weights.get(c,0)*100,2) if pending else None,**(scores[c][d][2] if len(scores[c][d])>2 else {})) for c in ranking]
        if complete: old_month,old_week=month,week
    return dict(curve=curve,trades=trades,worst=worst,signals=signals)

def report(key,inputs):
    p=validate(inputs)
    if p["capital"]==p["reserve"]: raise ValueError("全部资金已预留，可参与模拟的本金为零")
    data,market_scores,dates=prepared(key,p["model"])
    scores=personal_scores(data,market_scores,p)
    half=len(dates)//2
    train,test=dates[:half],dates[half:]
    # An explicit user-selected stress setting, applied before historical screening.
    multiplier={"review":1,"reduce":.75,"exit":.5}[p["reaction"]]
    budget=p["exposure"]/100*multiplier
    cap=p["cap"]/100
    candidates={}
    initial=p["capital"]-p["reserve"]
    reserve=p["reserve"] if p["basis"]=="total" else 0
    days=int(p["months"])*21
    for portion in (1,.75,.5,.25):
        limit=budget*portion
        candidates[limit]=simulate(data,scores,dates,p,limit,cap,p["frequency"],False)["curve"]

    def screen(stop):
        options=[]
        for limit,history in candidates.items():
            prefix=history[:stop]
            stress=scenarios(changes(prefix),days,initial,reserve,p["tolerance"])
            dd=max(row["dd"] for row in prefix)
            invested=any(row["cash"]<row["strategy"] for row in prefix)
            ok=bool(invested and stress and max(dd,stress["stressDD"])<=p["tolerance"])
            options.append(dict(exposure=limit,dd=dd,stress=stress["stressDD"] if stress else None,ok=ok))
        return options

    options=screen(half)
    eligible=[x for x in options if x["ok"]]
    choice=(eligible or options[-1:])[0]
    personal=simulate(data,scores,test,p,choice["exposure"],cap,p["frequency"])
    base=simulate(data,market_scores,test,p,1,1,"daily",False)
    previous_choice=next((x for x in options if x["dd"]<=p["tolerance"]),options[-1])
    previous=simulate(data,scores,test,p,previous_choice["exposure"],cap,p["frequency"],False)
    folds=[]
    for stop in range(half,len(dates)-62,63):
        fold_options=options if stop==half else screen(stop)
        selected=next((x for x in fold_options if x["ok"]),None)
        window=dates[stop:stop+63]
        fold=dict(trainEnd=dates[stop-1],start=window[0],end=window[-1],exposure=None,dd=None)
        if selected:
            sample=simulate(data,scores,window,p,selected["exposure"],cap,p["frequency"],False)
            fold.update(exposure=round(selected["exposure"]*100,2),dd=round(sample["worst"]["pct"],2))
        folds.append(fold)
    worst=personal["worst"]
    months=int(p["months"])
    curve=personal["curve"]
    training=candidates[choice["exposure"]][:half]
    estimate=scenarios(changes(training)+changes(curve),days,curve[-1]["strategy"],reserve,p["tolerance"])
    checks=coverage(training,curve,days,reserve,p["tolerance"])
    def metrics(run):
        points=run["curve"]
        basis=p["basis"]
        return dict(ret=round((points[-1][basis]/points[0][basis]-1)*100,2),
                    dd=round(run["worst"]["pct"],2),fees=sum(t["fee"] for t in run["trades"]))
    risk=dict(estimate=estimate,checks=checks,folds=folds,matched=bool(eligible),
              previous=dict(metrics(previous),exposure=round(previous_choice["exposure"]*100,2)),
              current=metrics(personal),baseline=metrics(base))
    advice=[]
    if not eligible:
        advice.append("四档配置均缺乏满足风险要求的证据。下方最低档仅供压力测试；可提高现金预留或降低股票仓位上限后重新评估。")
    elif worst["pct"]>p["tolerance"]:
        advice.append(f"验证期回撤超过容忍线 {worst['pct']-p['tolerance']:.2f} 个百分点。可沿用画像，将股票仓位上限调低一档，对照新的回撤和期末资金。")
    else:
        advice.append(f"验证期最大回撤距离容忍线还有 {p['tolerance']-worst['pct']:.2f} 个百分点。若资金用途提前，请先重新填写预留金额。")
    if estimate:
        advice.append(f"按期末模拟账户估计，最差 5% 情景平均损益为 {estimate['tail']:+,.0f} 元。可用这个金额核对届时的用钱安排；预留现金仍为 {p['reserve']:,.0f} 元。")
    advice.append(f"个人方案在验证期支付手续费 {risk['current']['fees']:,.0f} 元，基准策略为 {risk['baseline']['fees']:,.0f} 元。比较选股效果时应同时考虑仓位和交易频率。")
    risk["advice"]=advice
    windows=[]
    end=0
    for i,point in enumerate(curve):
        first=date.fromisoformat(point["day"])
        month_index=first.month-1+months
        year,month=first.year+month_index//12,month_index%12+1
        target=date(year,month,min(first.day,monthrange(year,month)[1])).isoformat()
        while end<len(curve) and curve[end]["day"]<target: end+=1
        if end==len(curve): break
        field=p["basis"]
        windows.append(dict(start=point["day"],end=curve[end]["day"],pct=round((curve[end][field]/point[field]-1)*100,2)))
    horizon=bool(windows)
    stability_weight,lookback=profile_weights(p)
    return dict(version=VERSION,scoring=dict(stabilityPct=round(stability_weight*100,2),lookback=lookback),snapshot=key,profile=p,personal=personal,baseline=base,options=options,risk=risk,
                exposure=round(choice["exposure"]*100,2),train=[train[0],train[-1]],test=[test[0],test[-1]],
                horizon=min(windows,key=lambda x:x["pct"]) if windows else None,
                status="期限样本不足" if not horizon else "筛选期无匹配方案" if not eligible else "验证期曾超限" if worst["pct"]>p["tolerance"] else "验证期内符合约束")

