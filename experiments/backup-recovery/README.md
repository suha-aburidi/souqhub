\# Topic 07 — Database Backup and Recovery



Project: SouqHub

Course: Advanced Database Systems

Group: 12

Implemented by: Sally Amjad



\## Objective



Demonstrate logical database backup and recovery

after simulated complete database loss.



\## Environment



\- MySQL 8.4.13

\- Docker

\- InnoDB storage engine

\- Isolated container: souqhub-backup-lab

\- Database: souqhub\_backup\_lab

\- No external network or published ports



The experiment uses synthetic marketplace data.

The production application database was not modified.



\## Methodology



1\. Create the database using fixture.sql.

2\. Record row counts, total order value, and checksums.

3\. Create a consistent logical backup using mysqldump.

4\. Copy the backup to the Windows host.

5\. Verify backup integrity using SHA-256.

6\. Simulate database loss using DROP DATABASE.

7\. Restore the database from the host backup.

8\. Verify row counts, checksums, and foreign keys.



\## Backup Command



```bash

mysqldump -u root -p --single-transaction --set-gtid-purged=OFF --no-tablespaces --databases souqhub\_backup\_lab --result-file=/tmp/souqhub-backup.sql

```



\## Recovery Command



```sql

SOURCE /tmp/restore-from-windows.sql;

```



\## Experimental Results



| Metric | Before Loss | After Recovery |

|---|---:|---:|

| Products | 3 | 3 |

| Orders | 3 | 3 |

| Order Items | 4 | 4 |

| Total Order Value | 145.00 | 145.00 |

| Foreign Keys | 2 | 2 |

| Products Checksum | 4146296365 | 4146296365 |

| Orders Checksum | 3258042124 | 3258042124 |

| Order Items Checksum | 1934394262 | 1934394262 |



Backup integrity: SHA-256 matched on host and container.



Backup SHA-256:

3255a3a1da4c707a0a7af34970669cfec37fad1a3e9f2e365654e9fab7df8fbe



Observed restoration duration: 9471.38 ms (9.47 seconds).



Recovered records: 10 out of 10.

Record recovery rate: 100%.



\## Limitations



This experiment uses a small synthetic dataset.

The observed restoration duration includes interactive

MySQL client execution overhead and is not a production

recovery-time benchmark.



Point-in-time recovery was not tested.



\## Conclusion



The logical backup successfully restored all three

tables, all ten records, and both foreign key constraints.



Matching checksums confirmed consistency of the restored data.

The experiment demonstrates successful recovery from

complete loss of the isolated test database.
