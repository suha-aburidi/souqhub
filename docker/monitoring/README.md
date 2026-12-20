\# SouqHub Administration \& Monitoring



Group 12 | Advanced Database Systems

Implemented by Sally Amjad



\## Overview



The administration module provides protected Admin APIs,

merchant management, platform statistics, live service

health checks, and centralized API request logging.



\## Monitoring Architecture



Express API -> Request Logging Middleware

\-> Elasticsearch -> Kibana Dashboard



\## Local Setup



Start the monitoring services:



```bash

docker compose -f docker/customer-services.yml -f docker/monitoring/kibana.yml up -d

```



Install the Elasticsearch index template before starting

the backend:



```bash

curl -X PUT "http://localhost:9200/\_index\_template/souqhub-logs-template" -H "Content-Type: application/json" --data-binary "@docker/monitoring/souqhub-logs-template.json"

```



Start the backend and frontend using their npm scripts.

MySQL must be running and configured separately.



Open Kibana at http://localhost:5601.



Go to Stack Management > Saved Objects > Import and

import souqhub-dashboard.ndjson.



Generate API requests and select an appropriate time range

to view the resulting logs.



\## Dashboard Visualizations



1\. API Requests Over Time

2\. Requests by HTTP Status

3\. Average API Response Time

4\. Total Requests

5\. Client Errors (4xx)

6\. Server Errors (5xx)



\## Verified Test Results



\- HTTP 200: successful health request.

\- HTTP 401: unauthorized admin request.

\- HTTP 404: nonexistent API route.

\- Elasticsearch successfully stored all three test logs.

\- Kibana displayed all three records.

\- All five infrastructure services reported Healthy

&#x20; after resolving a local clock synchronization issue.

\- Frontend production build and lint passed.

\- Backend syntax checks passed.



\## Security and Limitations



Admin endpoints require JWT authentication and admin role.



Request logs do not include passwords, authorization

tokens, request bodies, or raw query strings.



Logging is asynchronous and uses a bounded in-memory

queue. Logs may be lost during outages or abrupt shutdowns.



The monitoring stack is configured for local development.

Elasticsearch security must be enabled before public

deployment.



MySQL connectivity is monitored independently of schema

availability. Full platform statistics require the

original course database schema and dataset.
