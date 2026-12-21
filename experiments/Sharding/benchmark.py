"""Run with python3 benchmark.py or python3 benchmark.py steps."""
from nodes import NODES,ROOT,route,start_all,client
from concurrent.futures import ThreadPoolExecutor
from time import perf_counter_ns
from statistics import median
from decimal import Decimal
import subprocess as sp, sys, csv, json
from collections import Counter
from contextlib import ExitStack
BASE=2
NAME=['S0','S1','Baseline']
class Session:
    def __init__(self,i):
        self.i=i
        self.p=sp.Popen(client(NODES[i])+['--batch','--raw','--quick','--unbuffered','-N',
             't06_bana' if i==BASE else 'shard_lab'],stdin=sp.PIPE,stdout=sp.PIPE,text=True,cwd=NODES[i])
        self.query('SET SESSION TRANSACTION READ ONLY')
    def query(self,q):
        self.p.stdin.write(q+";\nSELECT 'END_T06_QUERY';\n")
        self.p.stdin.flush()
        rows=[]
        for line in self.p.stdout:
            if line.strip()=='END_T06_QUERY':return rows
            rows.append(line.rstrip('\n').split('\t'))
        raise RuntimeError('MySQL session stopped')
    def close(self):
        self.p.stdin.close()
        self.p.wait(timeout=8)

def validate(nodes):
    groups=[]; meta=[]
    for i,node in enumerate(nodes):
        if i!=BASE: assert (NODES[i]/'verified').is_file()
        info=node.query('SELECT @@server_uuid,@@version,@@innodb_buffer_pool_size,@@port')[0]
        ddl=node.query('SHOW CREATE TABLE orders_plain')
        rows=node.query('SELECT tenant_id,COUNT(*) FROM orders_plain GROUP BY tenant_id ORDER BY tenant_id')
        dist={int(t):int(n) for t,n in rows}
        if i!=BASE: assert all(route(t)==i for t in dist)
        groups.append(dist)
        meta.append(dict(node=NAME[i],uuid=info[0],version=info[1],pool=int(info[2]),port=info[3],
            tenants=len(dist),orders=sum(dist.values()),ddl=ddl))
    assert len(set(n['uuid'] for n in meta))==3
    assert meta[0]['ddl']==meta[1]['ddl']==meta[2]['ddl']
    assert meta[0]['pool']+meta[1]['pool']==meta[2]['pool']
    assert not groups[0].keys() & groups[1].keys()
    assert groups[0] | groups[1] == groups[2] and sum(groups[2].values())==1200000
    assert len(groups[2])==180
    for n in meta:print(n['node'],n['uuid'],n['tenants'],'tenants',n['orders'],'orders',flush=True)
    return meta,groups[2]

def query(tenant, extra):
    if tenant is None:
        return 'SELECT currency,COUNT(*),SUM(total) FROM orders_plain GROUP BY currency ORDER BY currency'
    return ('SELECT currency,COUNT(*),SUM(total) FROM orders_plain WHERE tenant_id='+str(tenant)
       +extra+' GROUP BY currency ORDER BY currency')
def merge(parts):
    totals={}
    for rows in parts:
        for currency,n,amount in rows:
            count,value=totals.get(currency,(0,Decimal('0')))
            totals[currency]=(count+int(n),value+Decimal(amount))
    return [[k,str(n),str(v)] for k,(n,v) in sorted(totals.items())]

CASES=[
 ('Q1',1,'','local'),
 ('Q2',2,'','local'),
 ('Q3',1," AND store_id=1 AND created_at>='2026-08-01' AND created_at<'2026-09-01'",'local'),
 ('Q4',1,' AND store_id=1 AND id=7','local'),
 ('Q5',None,'','serial'),
 ('Q6',None,'','parallel')]
def execute(nodes,pool,baseline,tenant,extra,mode):
    if baseline: return nodes[BASE].query(query(tenant,extra))
    if tenant is not None:
        return nodes[route(tenant)].query(query(tenant,extra))
    q=query(None,extra)
    if mode=='parallel':
        return merge(pool.map(lambda n:n.query(q),nodes[:2]))
    return merge([node.query(q) for node in nodes[:2]])

def live(nodes,pool):
    for k,t,extra,mode in CASES:
        if k not in ('Q1','Q3','Q6'):continue
        input('Press Enter for '+k+' ')
        q=query(t,extra)
        print('Router:',f'tenant {t} % 2 -> S{route(t)}' if t else 'Admin aggregate -> both shards in parallel')
        print(q+';')
        for base in [True,False]:
            start=perf_counter_ns()
            rows=execute(nodes,pool,base,t,extra,mode)
            print('Baseline' if base else 'Sharded',round((perf_counter_ns()-start)/1e6,3),'ms',rows)
            if base: expected=rows
            else: assert rows==expected
        print('Same result: PASS')
        if k=='Q1':
            for i in [BASE,route(t)]:
                print(NAME[i],*[' '.join(r) for r in nodes[i].query('EXPLAIN ANALYZE '+q)],sep='\n')
        elif k=='Q6':
            for i in range(2): print(NAME[i],'partial:',nodes[i].query(q))

def save(folder,name,rows):
    with (folder/name).open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
def measure(nodes,pool,meta,dist,out):
    out.mkdir(exist_ok=False)
    (out/'nodes.json').write_text(json.dumps(meta,indent=2))
    save(out,'routing.csv',[dict(tenant=t,shard=route(t),orders=n) for t,n in dist.items()])
    samples=[];summary=[]
    for k,t,extra,mode in CASES:
        q=query(t,extra)
        labels=['baseline','sharded']
        times={label:[] for label in labels}
        with (out/(k+'.txt')).open('w') as f:
            print(q+';',file=f)
            for i in ([BASE,route(t)] if t else [BASE,0,1]):
                print(NAME[i],nodes[i].query(q),file=f)
                for prefix in ['EXPLAIN ','EXPLAIN ANALYZE ']:
                    print(prefix+q+';',file=f)
                    for row in nodes[i].query(prefix+q):print(*row,sep='\t',file=f)
            expected=nodes[BASE].query(q)
            assert expected
            for r in range(7):
                for label in (labels if r%2==0 else labels[::-1]):
                    start=perf_counter_ns()
                    actual=execute(nodes,pool,label=='baseline',t,extra,mode)
                    ms=round((perf_counter_ns()-start)/1e6,4)
                    assert actual==expected,(actual,expected)
                    if r:
                        times[label].append(ms)
                        samples.append(dict(case=k,round=r,layout=label,ms=ms))
            print('Verified',expected,file=f)
        a,b=[median(times[x]) for x in labels]
        row=dict(case=k,route='S'+str(route(t)) if t else mode,rows=sum(int(x[1]) for x in expected),
            baseline_ms=round(a,5),sharded_ms=round(b,5),reduction_pct=round(100*(1-b/a),2))
        summary.append(row)
        print(row,flush=True)
        save(out,'timings.csv',samples)
        save(out,'summary.csv',summary)

if __name__=='__main__':
    start_all()
    with ExitStack() as stack:
        pool=stack.enter_context(ThreadPoolExecutor(2))
        nodes=[]
        for i in range(3):
            n=Session(i);nodes.append(n);stack.callback(n.close)
        meta,dist=validate(nodes)
        if sys.argv[1:]==['steps']:live(nodes,pool)
        else:measure(nodes,pool,meta,dist,ROOT/(sys.argv[1] if len(sys.argv)>1 else 'results'))
