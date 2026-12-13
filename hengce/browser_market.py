import datetime as dt
import json
import math
from random import Random

NAMES = dict(zip("601088 600900 002714 601225 600188 600036 600309 601006 600011 600795 000876 601872 600426 002064 600160 601898 601985 300498 002311 001965".split(),
                 "中国神华 长江电力 牧原股份 陕西煤业 兖矿能源 招商银行 万华化学 大秦铁路 华能国际 国电电力 新希望 招商轮船 华鲁恒升 华峰化学 巨化股份 中煤能源 中国核电 温氏股份 海大集团 招商公路".split()))
INDEX = "000300"
DATA = None

def snapshot(key):
    return key, DATA

def demo():
    rng = Random(273)
    levels = {code: 25+i*2 for i,code in enumerate(NAMES)}
    levels[INDEX] = 3500
    result = {code:{} for code in levels}
    for offset in range(900):
        day = dt.date(2024, 1, 2) + dt.timedelta(days=offset)
        if day.weekday() >= 5:
            continue
        move = rng.gauss(.0002,.011)
        for code, opening in levels.items():
            close = opening * math.exp(move + (rng.gauss(0,.016) if code!=INDEX else 0))
            high,low=max(opening,close)*1.01,min(opening,close)*.99
            result[code][day.isoformat()] = [opening,close,high,low,rng.randrange(1000,100000),opening,close,high,low]
            levels[code] = close
    return result

def inspect_snapshot(raw):
    if not raw:
        return demo()
    data=json.loads(raw)
    if not isinstance(data,dict) or set(data)!=set(NAMES)|{INDEX}:
        raise ValueError("日线快照须包含原股票池 20 只股票及沪深 300")
    for series in data.values():
        if not isinstance(series,dict) or not 200<=len(series)<=2500:
            raise ValueError("每个标的须有 200 至 2500 条日线")
        for day,row in series.items():
            if dt.date.fromisoformat(day).isoformat()!=day or not isinstance(row,list) or len(row)!=9:
                raise ValueError("日线日期或字段格式错误")
            if not all(type(x) in (int,float) and math.isfinite(x) and 0<=x<=1e12 for x in row) or any(x==0 for i,x in enumerate(row) if i!=4):
                raise ValueError("日线包含无效价格或成交量")
    return data

