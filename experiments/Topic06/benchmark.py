"""Run on the isolated fixture only. Collect server-side root iterator times."""
from lab import ROOT, mysql, start
import re,csv,statistics,sys
start()
out=ROOT/'results'
out.mkdir(exist_ok=True)
def run(sql):
    return mysql('USE t06_bana;\n'+sql).strip()
tables=['orders_plain','orders_monthly']
summary=run("""SELECT VERSION(),@@innodb_buffer_pool_size,@@port;
SELECT TABLE_NAME,COUNT(*),SUM(DATA_LENGTH),SUM(INDEX_LENGTH) FROM information_schema.partitions
WHERE TABLE_SCHEMA='t06_bana' GROUP BY TABLE_NAME;
SHOW CREATE TABLE orders_plain; SHOW CREATE TABLE orders_monthly;
SHOW INDEX FROM orders_plain; SHOW INDEX FROM orders_monthly;""")
(out/'structure.txt').write_text(summary+'\n')
check="""SELECT COUNT(*),COUNT(DISTINCT id),SUM(total),MIN(created_at),MAX(created_at) FROM """
a,b=[run(check+t+';') for t in tables]
assert a==b and a.split()[:2]==['1200000','1200000'], (a,b)
mismatch=run("""SELECT COUNT(*) FROM orders_plain a LEFT JOIN orders_monthly b
ON a.id=b.id AND a.created_at=b.created_at WHERE b.id IS NULL OR
(a.tenant_id,a.store_id,a.status,a.currency,a.total)<>(b.tenant_id,b.store_id,b.status,b.currency,b.total);""")
assert mismatch=='0', mismatch
(out/'validation.txt').write_text('rows / distinct ids / sum of numeric totals (control only) / min / max\n'+a+'\n'+b+'\nMismatched rows: '+mismatch+'\n')
print('Validation OK',a,flush=True)
filters={
 'Q1':"created_at >= '2026-08-01' AND created_at < '2026-09-01'",
 'Q2':"created_at >= '2026-06-01' AND created_at < '2026-09-01'",
 'Q3':"TRUE",
 'Q4':"id = 7"
}
def query(t,k):
    return ("SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS amount FROM "+t+
      " WHERE tenant_id=1 AND store_id=1 AND currency='ILS' AND "+filters[k]+";")
demo='USE t06_bana;\nSELECT DATABASE(),VERSION();\n'
for k in filters:
    for t in tables:
        q=query(t,k)
        demo+=f'\n-- {k} / {t}\n{q}\nEXPLAIN {q}\nEXPLAIN ANALYZE {q}\n'
(ROOT/'demo.sql').write_text(demo)
def save(name,rows):
    with (out/name).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0]); w.writeheader(); w.writerows(rows)
runs=[];results=[]
for k in filters:
    values={};partitions={};times={t:[] for t in tables}
    with (out/(k+'.txt')).open('w') as log:
        for t in tables:
            q=query(t,k)
            values[t]=run(q)
            plan=run('EXPLAIN '+q)
            partitions[t]=plan.splitlines()[0].split('\t')[3]
            log.write(f'{q}\n{values[t]}\nEXPLAIN {q}\nid / select_type / table / partitions / type / possible_keys / key / key_len / ref / rows / filtered / Extra\n{plan}\n')
        assert values[tables[0]]==values[tables[1]]
        assert int(values[tables[0]].split()[0])>0
        for i in range(7):
            for t in (tables if i%2==0 else tables[::-1]):
                q='EXPLAIN ANALYZE '+query(t,k)
                tree=run(q)
                log.write(f'\nRound {i} (0 = warm-up)\n{q}\n{tree}\n')
                ms=float(re.search(r'actual time=[0-9.]+?\.\.([0-9.]+) rows=',tree).group(1))
                if i:
                    times[t].append(ms)
                    runs.append(dict(case=k,round=i,table=t,ms=ms))
    p,m=[statistics.median(times[t]) for t in tables]
    n,amt=values[tables[0]].split()
    row=dict(case=k,n=n,amount_ILS=amt,partitions=len(partitions[tables[1]].split(',')),
        plain_ms=p,monthly_ms=m,reduction_pct=round(100*(1-m/p),2),ratio=round(p/m,3))
    results.append(row)
    print(row,flush=True)
    save('runs.csv',runs);save('comparison.csv',results)
