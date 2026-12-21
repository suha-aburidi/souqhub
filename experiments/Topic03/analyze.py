"""Run with Python 3.10+ after producing evidence.tsv using analysis.sql."""
from pathlib import Path
from collections import Counter
from statistics import median
import csv, json
root=Path(__file__).resolve().parent
sets=[]
with (root/'evidence.tsv').open(encoding='utf-8-sig') as f:
    for row in csv.reader(f,delimiter='\t'):
        if not row: continue
        if row[0] in ('db_name','tbl','child_tbl','tenant_key','owner_id','order_tenant','event_tenant'):
            header=row
            sets.append([])
        else:
            sets[-1].append(dict(zip(header,row,strict=True)))
info,sizes,totals,fks,tenants,stores,orders,events=sets
def save(name,records):
    with (root/name).open('w',encoding='utf-8',newline='') as f:
        w=csv.DictWriter(f,fieldnames=records[0])
        w.writeheader()
        w.writerows(records)
rows={r['tbl']:int(r['exact_rows']) for r in totals}
assert len(rows)==8 and len(tenants)==rows['tenants'] and len(stores)==rows['stores']
volumes=[]
for r in sizes:
    data,index=int(r['data_bytes']),int(r['secondary_bytes'])
    volumes.append(dict(table=r['tbl'],rows=rows[r['tbl']],data_MiB=round(data/2**20,3),index_MiB=round(index/2**20,3),total_MiB=round((data+index)/2**20,3)))
save('tables.csv',volumes)
save('relationships.csv',fks)
owners={int(s['store_key']):int(s['owner_id']) for s in stores}
ids={int(t['tenant_key']):int(t['stores_n']) for t in tenants}
def aggregate(data,kind):
    by_tenant=Counter()
    by_month=Counter()
    monthly=Counter()
    per_store=Counter()
    wrong=0
    for r in data:
        n=int(r['n'])
        t,s=int(r[kind+'_tenant']),int(r[kind+'_store'])
        m=r['period_key']
        if owners.get(s)!=t or t not in ids: wrong+=n
        by_tenant[t]+=n
        by_month[m]+=n
        monthly[t,m]+=n
        per_store[s]+=n
    assert sum(by_tenant.values())==rows[kind+'s']
    print(kind,'range',min(r['earliest'] for r in data),max(r['latest'] for r in data),'mismatches',wrong)
    return by_tenant,by_month,monthly,per_store
o,om,ot,os=aggregate(orders,'order')
e,em,et,es=aggregate(events,'event')
months=sorted(set(om)|set(em))
common=sorted(set(om)&set(em))
month=common[-2]
print('metadata',info,'total',sum(rows.values()),sum(int(r['data_bytes'])+int(r['secondary_bytes']) for r in sizes)/2**20)
print('stores per tenant',Counter(ids.values()),'FKs',len(fks))
print('median',median(o[i] for i in ids),median(e[i] for i in ids),'month',month)
def rank(counter):
    return sorted(ids,key=lambda i:(-counter[i],i))
for label,c in [('orders',o),('events',e),('recent orders',Counter({i:ot[i,month] for i in ids})),('recent events',Counter({i:et[i,month] for i in ids}))]:
    top=rank(c)
    print(label,[(i,c[i]) for i in top[:5]],'shares',[(n,round(sum(c[i] for i in top[:n])/sum(c.values())*100,3)) for n in [1,5,10,18]])
print('tenant 1 stores',[(s,os[s],es[s]) for s in owners if owners[s]==1])
def pct(n,d):return round(100*n/d,4) if d else 0
save('tenants.csv',[dict(tenant_id=i,stores=ids[i],orders=o[i],order_pct=pct(o[i],rows['orders']),events=e[i],event_pct=pct(e[i],rows['events']),month=month,month_orders=ot[i,month],month_events=et[i,month]) for i in rank(o)])
save('stores.csv',[dict(store_id=s,tenant_id=owners[s],orders=os[s],events=es[s]) for s in sorted(owners)])
history=[]
a=b=0
for m in months:
    a+=om[m];b+=em[m]
    history.append(dict(month=m,orders=om[m],events=em[m],cumulative_orders=a,cumulative_events=b))
save('months.csv',history)
print('last months',history[-3:])
