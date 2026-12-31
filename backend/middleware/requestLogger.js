const elasticsearch = require("../config/elasticsearch");
const { randomUUID } = require("node:crypto");
const { performance } = require("node:perf_hooks");

const queue = [];
const MAX_QUEUE_SIZE = 500;
const BATCH_SIZE = 50;

let flushing = false;
let lastWarning = 0;

function warn(message) {
  const now = Date.now();

  if (now - lastWarning >= 30000) {
    console.warn("[SouqHub Logging]", message);
    lastWarning = now;
  }
}

async function flushLogs() {
  if (flushing) return;

  flushing = true;

  try {
    while (queue.length > 0) {
      const batch = queue.splice(0, BATCH_SIZE);

      const operations = batch.flatMap((log) => [
        {
          index: {
            _index: `souqhub-logs-${log["@timestamp"].slice(0, 10)}`,
            _id: log.requestId,
          },
        },
        log,
      ]);

      try {
        const result = await elasticsearch.bulk(
          { operations },
          { requestTimeout: 3000, maxRetries: 0 }
        );

        if (result.errors) {
          warn("Some request logs could not be indexed.");
        }
      } catch {
        warn("Elasticsearch logging is unavailable.");
      }
    }
  } finally {
    flushing = false;
  }
}

function requestLogger(req, res, next) {
  const started = performance.now();
  const requestId = randomUUID();

  res.setHeader("X-Request-Id", requestId);

  res.once("finish", () => {
    const statusCode = res.statusCode;

    const level =
      statusCode >= 500
        ? "error"
        : statusCode >= 400
          ? "warn"
          : "info";

    const allowedBases = [
      "",
      "/api/admin",
      "/api/auth",
      "/api/products",
      "/api/search",
      "/api/cart",
      "/api/orders",
      "/api/merchant",
    ];

    const base = allowedBases.includes(req.baseUrl)
      ? req.baseUrl
      : "";

    const route =
      typeof req.route?.path === "string"
        ? base + req.route.path
        : "unmatched";

    const log = {
      "@timestamp": new Date().toISOString(),
      service: "souqhub-api",
      level,
      method: req.method,
      route,
      statusCode,
      responseTimeMs: Number(
        (performance.now() - started).toFixed(2)
      ),
      message: `${req.method} ${route} ${statusCode}`,
      requestId,
    };

    if (queue.length >= MAX_QUEUE_SIZE) {
      warn("Logging queue is full.");
      return;
    }

    queue.push(log);

    setImmediate(() => {
      void flushLogs();
    });
  });

  next();
}

module.exports = requestLogger;