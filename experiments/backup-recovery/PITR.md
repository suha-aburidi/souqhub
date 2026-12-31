\# Automated Backup and Point-in-Time Recovery



Project: SouqHub

Group: 12

Implemented by: Sally Amjad



\## Automated Backup



\- Database: souqhub\_backup\_lab

\- MySQL version: 8.4.13

\- Backup method: mysqldump

\- Scheduler: Windows Task Scheduler

\- Task name: SouqHubDailyBackup

\- Frequency: Daily at 02:00 AM

\- Script: scheduled-backup.cmd



The scheduled task was successfully triggered manually

and returned exit code 0.



\### Execution Log



```text

\[20261231\_194557] SUCCESS

\[20261231\_194835] SUCCESS

```



\## Point-in-Time Recovery (PITR)



A full logical backup was created with binary log

coordinates using --source-data=2.



\### Experiment



1\. Create a full database backup.

2\. Update Wireless Mouse stock from 10 to 7.

3\. Insert a Monitor product priced at 200.

4\. Record the binary log position.

5\. Simulate human error by setting all prices to zero.

6\. Restore the original backup.

7\. Replay only the valid transactions using mysqlbinlog.

8\. Verify data integrity using CHECKSUM TABLE.



\### Binary Log Coordinates



| Parameter | Value |

|---|---|

| Binary log | binlog.000003 |

| Backup position | 158 |

| Recovery position | 682 |

| Position after error | 1212 |



\### Recovery Command



```bash

mysqlbinlog --start-position=158 --stop-position=682 \\

&#x20; souqhub-pitr-binlog.000003 > pitr-replay.sql

```



Restore the base backup before applying the replay file.



\### Integrity Verification



| Metric | Result |

|---|---|

| Checksum before error | 4275703735 |

| Checksum after recovery | 4275703735 |

| Recovered products | 4 |

| Recovered mouse stock | 7 |

| Monitor price | 200.00 |

| Valid transactions preserved | Yes |



\## Recovery Objectives



\### RPO — Recovery Point Objective



The daily full backup targets a maximum data loss

window of 24 hours, assuming successful scheduled runs.



Available binary logs allow finer-grained recovery.

The experiment preserved all committed changes before

the simulated error.



\### RTO — Recovery Time Objective



The proposed laboratory recovery target is five minutes.



The earlier full logical restoration experiment recorded

9.47 seconds of elapsed interactive recovery time.



End-to-end PITR duration was not separately measured.



\## Limitations



\- Experiments used an isolated test database.

\- Docker and the backup container must be running.

\- The scheduled task requires a logged-in user.

\- Binary logs are not automatically archived off-host.

\- Production recovery times require separate testing.



\## Conclusion



Point-in-time recovery successfully reversed the

simulated human error while preserving valid changes

made after the full backup.

