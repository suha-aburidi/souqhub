#!/usr/bin/env bash
# A private MySQL server with the course lab dataset, for experiments only.
# Run inside Ubuntu (WSL). It never connects to the normal server on port 3306.
#
#   bash lab.sh start ~/db102-capstone-kit    # first start loads the data (about 2 minutes)
#   bash lab.sh stop                          # stop the server, keep the data
#
# Everything lives in one folder, /tmp/souqhub-perf unless SOUQHUB_LAB_DIR is set.
set -euo pipefail
LAB="${SOUQHUB_LAB_DIR:-/tmp/souqhub-perf}"
PORT="${SOUQHUB_LAB_PORT:-3307}"
[ "$PORT" != 3306 ] || { echo "Port 3306 is the normal server. Choose another port." >&2; exit 2; }
sql() { mysql --no-defaults -uroot -S "$LAB/my.sock" --local-infile=1 "$@"; }

start() {
  local kit="${1:-}"
  if sql -e 'SELECT 1' >/dev/null 2>&1; then echo "Already running on port $PORT"; return; fi
  if [ ! -d "$LAB/data" ] && [ ! -f "$kit/data/orders.csv" ]; then
    echo "Pass the course kit folder. It needs generated data in data/." >&2; exit 1
  fi
  mkdir -p "$LAB"; chmod 700 "$LAB"
  [ -d "$LAB/data" ] || mysqld --no-defaults --initialize-insecure --datadir="$LAB/data" --log-error="$LAB/init.log"
  # Same memory settings as the course kit. No binary log: this data is disposable.
  nohup mysqld --no-defaults --datadir="$LAB/data" --socket="$LAB/my.sock" --pid-file="$LAB/my.pid" \
    --port="$PORT" --bind-address=127.0.0.1 --mysqlx=OFF --skip-log-bin --local-infile=ON \
    --innodb-buffer-pool-size=1G --innodb-redo-log-capacity=512M --innodb-flush-log-at-trx-commit=2 \
    --log-error="$LAB/my.log" >/dev/null 2>&1 &
  for _ in $(seq 60); do sql -e 'SELECT 1' >/dev/null 2>&1 && break; sleep 0.5; done
  if ! sql -e 'SELECT 1 FROM souqhub_lab.marker' >/dev/null 2>&1; then
    kit="$(cd "$kit" && pwd)"
    sql < "$kit/sql/schema.sql"
    # The 8.8 M clickstream events are skipped. No query in these experiments reads them.
    sed "s#'/data/#'$kit/data/#; /SET SESSION sql_log_bin/d; /events.csv/,/;\$/d" "$kit/sql/load.sql" | sql
    # The experiments refuse to run on a server without this marker.
    sql -e "CREATE USER 'lab'@'127.0.0.1' IDENTIFIED BY 'lab'; GRANT ALL ON *.* TO 'lab'@'127.0.0.1';
            CREATE DATABASE souqhub_lab; CREATE TABLE souqhub_lab.marker (id INT PRIMARY KEY);"
  fi
  sql -t -e "SELECT VERSION() AS version, (SELECT COUNT(*) FROM shopdb.orders) AS orders, (SELECT COUNT(*) FROM shopdb.products) AS products"
  echo "Lab ready on 127.0.0.1:$PORT"
}

case "${1:-}" in
  start) start "${2:-}" ;;
  stop) mysqladmin --no-defaults -uroot -S "$LAB/my.sock" shutdown; echo "Stopped. Data kept in $LAB" ;;
  *) sed -n '2,9p' "$0"; exit 2 ;;
esac
