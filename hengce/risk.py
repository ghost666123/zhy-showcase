"""Chronological risk estimation, using consecutive five-session return blocks."""
from math import ceil
from random import Random
from statistics import mean

PATHS = 600
BLOCK = 5
SEED = 271828

def quantile(sorted_values, prob):
    pos = (len(sorted_values)-1)*prob
    lower = int(pos)
    return sorted_values[lower] + (pos-lower)*(sorted_values[ceil(pos)]-sorted_values[lower])

def changes(curve):
    return [b["strategy"]/a["strategy"] for a,b in zip(curve,curve[1:])]

def scenarios(growth, days, strategy, reserve, tolerance, paths=PATHS):
    """Reserve stays fixed; drawdowns and P&L share the requested account basis."""
    if len(growth)<max(60,days) or strategy<=0:
        return None
    rng=Random(SEED)
    start=strategy+reserve
    ends,drawdowns=[],[]
    for _ in range(paths):
        value=strategy
        peak=start
        worst=0
        for offset in range(0,days,BLOCK):
            first=rng.randrange(len(growth))
            for j in range(min(BLOCK,days-offset)):
                value*=growth[(first+j)%len(growth)]
                equity=value+reserve
                peak=max(peak,equity)
                worst=max(worst,(peak-equity)/peak)
        ends.append(value+reserve-start)
        drawdowns.append(100*worst)
    ends.sort()
    drawdowns.sort()
    return dict(days=days,paths=paths,observations=len(growth),start=round(start,2),
                low=round(quantile(ends,.05),2),median=round(quantile(ends,.5),2),
                high=round(quantile(ends,.95),2),tail=round(mean(ends[:ceil(.05*paths)]),2),
                lossPct=round(100*sum(x<0 for x in ends)/paths,1),
                breachPct=round(100*sum(x>tolerance for x in drawdowns)/paths,1),
                stressDD=round(quantile(drawdowns,.90),3))

def coverage(training,validation,days,reserve,tolerance):
    """Fixed configuration. Score only forward, non-overlapping full horizons."""
    past=changes(training)
    future=changes(validation)
    rows=[]
    for pos in range(0,len(future)-days+1,days):
        initial=validation[pos]
        band=scenarios(past+future[:pos],days,initial["strategy"],reserve,tolerance)
        if band is None: continue
        ending=validation[pos+days]
        actual=round(ending["strategy"]-initial["strategy"],2)
        rows.append(dict(start=initial["day"],end=ending["day"],actual=actual,
                         low=band["low"],high=band["high"],inside=band["low"]<=actual<=band["high"]))
    return rows

