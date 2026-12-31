\# System Health Monitoring and Alerts

Project: SouqHub

Group: 12

Implemented by: Sally Amjad

\## Monitoring Mechanism

The backend performs automatic health checks every

15 seconds while the application is running.

\## Monitored Services

\- Express API (self-reported)

\- MySQL

\- Redis

\- Elasticsearch

\- Kibana

\## Alert Levels

\- CRITICAL: Service unavailable.

\- WARNING: Service degraded.

\- RECOVERY: Service returned to healthy status.

Alerts are emitted through backend console logs.

Repeated alerts are suppressed until status changes.

\## Failure Simulation

Redis was intentionally stopped using:

&#x20;   docker stop souqhub-redis-1

The monitoring system detected the failure.

Observed result:

&#x20;   \[2026-12-31T17:54:47.561Z]

&#x20;   \[CRITICAL ALERT] Redis is unavailable

Redis was restarted using:

&#x20;   docker start souqhub-redis-1

Observed result:

&#x20;   \[2026-12-31T17:55:17.583Z]

&#x20;   \[RECOVERY] Redis is healthy again

\## Results

\- Automatic failure detection: PASS

\- Critical alert generation: PASS

\- Automatic recovery detection: PASS

\- Duplicate alert suppression during test: PASS

\## Limitations

Alerts are console-based and require the backend

process to remain operational. External notification

delivery is not configured.

An independent external monitor would be required

to detect complete backend process failure.
