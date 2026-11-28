import json, re
recs=json.load(open('blocks.json'))
seen=set(); out=[]
for r in recs:
    key=(r['sheet'],r['row'],r['quantity'],r['price_per_pc'])
    if key in seen: continue
    seen.add(key)
    comps=r['components']; q=r['quantity']; B=r['paper_sheets']
    runnings=None; cuts=None; pieces=None; outs=None
    # scan all component cells + colC for formulas
    cells=[(h,c['qty'],c['qf']) for h,c in comps.items()] + [('C',r['colC']['v'],r['colC']['f'])]
    for h,v,f in cells:
        m=re.match(r'=\[\.B\d+\]\*(\d+(?:\.\d+)?)$',f or '')
        if m and v: runnings=v; cuts=float(m.group(1))
    for h,v,f in cells:
        m=re.match(r'=\[\.([C-G])\d+\]\*(\d+(?:\.\d+)?)$',f or '')
        if m and v and float(m.group(2))>1 and runnings and abs(v-runnings*float(m.group(2)))<1: pieces=v; outs=float(m.group(2))
    if runnings is None:
        # RUNNING header cell value when it equals B*k for integer k
        for h,c in comps.items():
            if 'RUNNING' in h.upper() and c['qty'] and B and (c['qty']/B).is_integer(): runnings=c['qty']; cuts=c['qty']/B
    if runnings is None and B: runnings=B; cuts=1
    if outs is None and runnings:
        o=q/runnings; outs=max(1,round(o)) if o>0.6 else 1
        # if runnings > q by a lot, treat as pieces mislabel
    pieces=pieces or runnings*outs
    need=q/outs; waste=runnings-need
    r.update(dict(runnings=runnings,cuts_per_paper=cuts,outs=outs,pieces=pieces,runnings_needed=need,waste_runnings=waste,waste_pct=waste/need if need else None))
    # unit rates of interest
    rates={}
    for h,c in comps.items():
        H=h.upper().strip()
        if c['unit'] is None: continue
        if H in ('CTP','1ST 1K','SUCC','BLADE','DIECUT','DIECUT2','EMBOSS','STAMPING','CLICHE','GLUING','LAMINATION','LALAMOVE','3D LAM','ACETATE','GOLD STAMP','BEDDING'): rates[H]={'unit':c['unit'],'qty':c['qty']}
    r['rates']=rates
    out.append(r)
json.dump(out,open('blocks_derived.json','w'),indent=1)
print(len(out),'unique blocks\n')
print(f"{'sheet':<12}{'title/size':<34}{'qty':>7}{'px':>6}{'B':>6}{'@':>7}{'cuts':>5}{'run':>7}{'outs':>5}{'waste':>7}{'w%':>6}{'unit':>7}{'mk':>6}  CTP 1st succ blade die die2 glue lam lala")
for r in out:
    R=r['rates']; g=lambda k: (R.get(k,{}).get('unit'))
    lam=g('LAMINATION'); 
    print(f"{r['sheet'][:11]:<12}{(str(r['title'] or '')[:16]+' '+str(r['size'] or '')[:16]):<34}{int(r['quantity']):>7}{r['price_per_pc']:>6}{int(r['paper_sheets'] or 0):>6}{r['paper_price']:>7}{r['cuts_per_paper']!s:>5}{int(r['runnings']):>7}{int(r['outs']):>5}{int(round(r['waste_runnings'])):>7}{(r['waste_pct']*100):>5.0f}%{r['unit_cost']:>7}{r['markup_x']:>6}  {g('CTP')} {g('1ST 1K')} {g('SUCC')} {g('BLADE')} {g('DIECUT')} {g('DIECUT2')} {g('GLUING')} {lam} {g('LALAMOVE')}")
