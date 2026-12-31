const db = require("../config/phase2-db");
const { redis } = require("../config/redis");
const elasticsearch = require("../config/elasticsearch");

async function checkService(name, type, check) {
  const started = performance.now();
  let timer;

  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error("Health check timed out"));
      }, 4000);
    });

    const details = await Promise.race([
      Promise.resolve().then(check),
      timeout,
    ]);

    return {
      name,
      type,
      status: "Healthy",
      ...details,
      responseTimeMs: Math.round(
        performance.now() - started
      ),
    };
  } catch {
    return {
      name,
      type,
      status: "Unavailable",
      responseTimeMs: Math.round(
        performance.now() - started
      ),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function getSystemHealth() {
  const services = await Promise.all([
    checkService("MySQL", "Database", async () => {
      const [[row]] = await db.execute(
        "SELECT VERSION() AS version"
      );

      return {
        version: row.version,
      };
    }),

    checkService("Redis", "Cache", async () => {
      const client = await redis();
      const response = await client.ping();

      if (response !== "PONG") {
        throw new Error("Redis ping failed");
      }

      return {};
    }),

    checkService(
      "Elasticsearch",
      "Search Engine",
      async () => {
        const health = await elasticsearch.cluster.health(
          {},
          {
            requestTimeout: 3000,
            maxRetries: 0,
          }
        );

        if (health.timed_out) {
          throw new Error("Cluster check timed out");
        }

        return {
          status:
            health.status === "green"
              ? "Healthy"
              : health.status === "yellow"
                ? "Degraded"
                : "Unavailable",
          clusterStatus: health.status,
          nodes: health.number_of_nodes,
        };
      }
    ),

    checkService("Kibana", "Monitoring", async () => {
      const url = (
        process.env.KIBANA_URL ||
        "http://127.0.0.1:5601"
      ).replace(/\/$/, "");

      const response = await fetch(url + "/api/status", {
        signal: AbortSignal.timeout(3000),
      });

      if (!response.ok) {
        throw new Error("Kibana unavailable");
      }

      const data = await response.json();

      return {
        status:
          data.status?.overall?.level === "available"
            ? "Healthy"
            : "Degraded",
        version: data.version?.number,
      };
    }),
  ]);

  return {
    checkedAt: new Date().toISOString(),

    services: [
      {
        name: "Express API",
        type: "Backend",
        status: "Healthy",
      },
      ...services,
    ],
  };
}

module.exports = { getSystemHealth };