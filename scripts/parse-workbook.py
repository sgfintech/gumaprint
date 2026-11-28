import zipfile, re, json, sys
from xml.etree import ElementTree as ET
NS={'table':'urn:oasis:names:tc:opendocument:xmlns:table:1.0','text':'urn:oasis:names:tc:opendocument:xmlns:text:1.0','office':'urn:oasis:names:tc:opendocument:xmlns:office:1.0'}
def load(path):
    z=zipfile.ZipFile(path); root=ET.fromstring(z.read('content.xml'))
    sheets={}
    for sh in root.iter('{%s}table'%NS['table']):
        name=sh.get('{%s}name'%NS['table']); rows=[]; r=0
        for row in sh.iter('{%s}table-row'%NS['table']):
            rep=int(row.get('{%s}number-rows-repeated'%NS['table']) or 1)
            cells=[]
            for c in row:
                if not (c.tag.endswith('table-cell') or c.tag.endswith('covered-table-cell')): continue
                crep=int(c.get('{%s}number-columns-repeated'%NS['table']) or 1)
                txt=' '.join(''.join(p.itertext()) for p in c.iter('{%s}p'%NS['text'])).strip()
                val=c.get('{%s}value'%NS['office']); f=c.get('{%s}formula'%NS['table'])
                cell={'t':txt,'v':float(val) if val not in (None,'') else None,'f':(f or '').replace('of:','')}
                cells.extend([cell]*min(crep,40))
            for _ in range(min(rep,3)): rows.append(cells); r+=1
            if r>200: break
        sheets[name]=rows
    return sheets
def col(i): return chr(ord('A')+i)
def mult(f):
    m=re.search(r'\*\s*(\d+(?:\.\d+)?)',f or ''); return float(m.group(1)) if m else None
def parse(sheets, src):
    out=[]
    for sname,rows in sheets.items():
        if sname in ('Paper_&_Running','Project_Details'): continue
        last_title=None; last_size=None
        i=0
        while i<len(rows):
            row=rows[i]; texts=[c['t'] for c in row]
            joined=' | '.join(t for t in texts if t)
            hdr = any(t in ('Box Price','COST') or 'paper price' in t.lower() for t in texts[:3]) and any('RUNNING' in t.upper() for t in texts)
            if hdr:
                header=[t for t in texts]
                # title: first cell if not COST, else previous non-empty text row
                title=texts[0] if texts[0] not in ('COST','') else last_title
                i+=1
                # optional size row(s)
                while i<len(rows) and not any(c['v'] is not None for c in rows[i][:2]):
                    t=' '.join(c['t'] for c in rows[i] if c['t']).strip()
                    if t and re.search(r'\d',t): last_size=t.split('|')[0].strip()
                    elif t: last_title=t
                    i+=1
                # blocks of 3 rows: qty, unit, total; repeat while row[0] numeric
                while i+2<len(rows) and rows[i][0]['v'] is not None and rows[i+1][0]['v'] is not None:
                    q,u,tt=rows[i],rows[i+1],rows[i+2]
                    comps={}
                    for k,h in enumerate(header):
                        if k<2: continue
                        if not h: h='_'+col(k)
                        qv=q[k]['v'] if k<len(q) else None; uv=u[k]['v'] if k<len(u) else None
                        if qv is None and uv is None: continue
                        comps[h.strip()]={'qty':qv,'unit':uv,'qf':q[k]['f'] if k<len(q) else '','col':col(k)}
                    rec={'source':src,'sheet':sname,'row':i+1,'title':title,'size':last_size,
                         'quantity':q[0]['v'],'price_per_pc':u[0]['v'],'gross':(q[0]['v'] or 0)*(u[0]['v'] or 0),
                         'paper_sheets':q[1]['v'],'paper_price':u[1]['v'],'paper_cost':(q[1]['v'] or 0)*(u[1]['v'] or 0),
                         'components':comps}
                    # runnings & multipliers
                    run=None
                    for h,c in comps.items():
                        if 'RUNNING' in h.upper(): run=c
                    if run:
                        rec['runnings']=run['qty']; rec['runnings_per_paper']=mult(run['qf'])
                    # yield column = a column whose formula = running * m (m>1) or 'Paper LGE'/'STICKER' col C
                    c2=q[2]; rec['colC']={'v':c2['v'],'f':c2['f']}
                    m=mult(c2['f'])
                    if rec.get('runnings') and m and m>1 and abs((c2['v'] or 0)-rec['runnings']*m)<1: rec['outs']=m; rec['pieces_yield']=c2['v']
                    elif rec.get('runnings') and rec['quantity']:
                        o=rec['quantity']/rec['runnings']; rec['outs']=max(1,round(o)); rec['pieces_yield']=rec['runnings']*rec['outs']
                    if rec.get('runnings') and rec.get('outs'):
                        rec['runnings_needed']=rec['quantity']/rec['outs']; rec['waste_runnings']=rec['runnings']-rec['runnings_needed']
                    # total cost = paper + all component qty*unit (excluding running/yield columns)
                    tot=rec['paper_cost']
                    for h,c in comps.items():
                        H=h.upper()
                        if 'RUNNING' in H or H in ('PAPER LGE','STICKER LGE','PAPER 31X43','BEDDING') : continue
                        if c['qty'] is not None and c['unit'] is not None: tot+=c['qty']*c['unit']
                    rec['total_cost']=round(tot,2); rec['net']=round(rec['gross']-tot,2)
                    rec['markup_x']=round(rec['gross']/tot,2) if tot else None
                    rec['unit_cost']=round(tot/rec['quantity'],3) if rec['quantity'] else None
                    out.append(rec); i+=3
                    # skip blank rows
                    while i<len(rows) and all(c['v'] is None and not c['t'] for c in rows[i]): i+=1
                continue
            else:
                t=joined.strip()
                if t and not re.search(r'\d',t) and len(t)<40: last_title=t
                elif t and re.search(r'\d',t) and len(t)<40 and 'x' in t.lower(): last_size=t.split('|')[0].strip()
            i+=1
    return out
recs=[]
recs+=parse(load('/root/.claude/uploads/d87cc32c-f886-5352-a352-e7cd0ccdf40a/32360e22-Corrugated_Shelf_Box.ods'),'Corrugated Shelf Box.ods')
recs+=parse(load('/root/.claude/uploads/d87cc32c-f886-5352-a352-e7cd0ccdf40a/72e245c9-Corrugated_Shelf_Box1.ods'),'Corrugated Shelf Box1.ods')
json.dump(recs,open('blocks.json','w'),indent=1)
print(len(recs),'blocks')
for r in recs:
    print(f"{r['source'][-8:-4]:>4} {r['sheet'][:12]:<12} r{r['row']:<4} {str(r['title'])[:22]:<22} {str(r['size'])[:14]:<14} qty={int(r['quantity'] or 0):>6} px={r['price_per_pc']:>6} paper={int(r['paper_sheets'] or 0):>6}@{r['paper_price']:<6} run={int(r.get('runnings') or 0):>6} rpp={r.get('runnings_per_paper')} outs={r.get('outs')} waste={round(r.get('waste_runnings') or 0):>5} cost={r['total_cost']:>9} unit={r['unit_cost']} mk={r['markup_x']}")
