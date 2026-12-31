import argparse
import csv
import json
from pathlib import Path
import re
import secrets
import subprocess

parser = argparse.ArgumentParser(description='Rank the course workload on an isolated MySQL copy.')
parser.add_argument('--socket', required=True)
parser.add_argument('--datadir', required=True, help='Expected directory of the isolated server')
parser.add_argument('--output', type=Path, required=True)
args = parser.parse_args()

def sql(statement, schema=None):
    command = ['mysql', '--no-defaults', '--protocol=SOCKET', '--socket=' + args.socket,
               '--user=root', '--batch', '--skip-column-names', '--raw', '--comments']
    if schema:
        command.append(schema)
    return subprocess.check_output(command, input=statement, text=True).strip()

actual = Path(sql('SELECT @@datadir'))
if actual != Path(args.datadir) or actual == Path('/var/lib/mysql'):
    raise SystemExit('Use the expected isolated datadir.')

scope = 'rank12_' + secrets.token_hex(6)
source = Path(__file__).with_name('workload.json')
queries = json.loads(source.read_text())
workload = {}
for name, query in queries.items():
    if name in ('customerOrdersHint', 'smallStoreRecent'):
        continue
    query = re.sub(r'\b(FROM|JOIN) (products|orders|stores|order_items)\b', r'\1 shopdb.\2', query)
    workload['SELECT /* ' + name + ' */ ' + query[7:]] = name

ranking = f'''SELECT HEX(QUERY_SAMPLE_TEXT), COUNT_STAR,
       ROUND(AVG_TIMER_WAIT / 1000000000, 3), SUM_ROWS_EXAMINED, DIGEST
FROM performance_schema.events_statements_summary_by_digest
WHERE SCHEMA_NAME = '{scope}' AND DIGEST_TEXT LIKE 'SELECT %'
  AND QUERY_SAMPLE_TEXT LIKE '%shopdb.%' AND SUM_ERRORS = 0
ORDER BY AVG_TIMER_WAIT DESC, DIGEST LIMIT 10'''
args.output.mkdir(parents=True, exist_ok=False)
sql('CREATE DATABASE ' + scope)
sql(';\n'.join(workload) + ';', scope)
rows = sql(ranking).splitlines()
if len(rows) != 10:
    raise SystemExit('Expected ten digests. Check performance_schema digest collection.')
(args.output / 'rank.sql').write_text(ranking + ';\n')
with (args.output / 'T01.csv').open('w', newline='') as output, (args.output / 'plans.txt').open('w') as plans:
    writer = csv.writer(output)
    writer.writerow(['rank', 'query', 'runs', 'avg_ms', 'rows_examined', 'digest'])
    for rank, line in enumerate(rows, 1):
        encoded, *metrics = line.split('\t')
        query = bytes.fromhex(encoded).decode()
        writer.writerow([rank, workload[query], *metrics])
        plan = 'EXPLAIN ANALYZE ' + query
        plans.write(plan + ';\n' + sql(plan, scope) + '\n\n')
