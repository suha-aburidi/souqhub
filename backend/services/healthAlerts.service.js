const { getSystemHealth } = require("./monitoring.service");

const previousStates = new Map();
let running = false;
let timer;

async function checkAlerts() {
  if (running) return;

  running = true;

  try {
    const health = await getSystemHealth();

    for (const service of health.services) {
      const previous = previousStates.get(service.name);
      const current = service.status;

      if (previous === current) continue;

      const timestamp = new Date().toISOString();

      if (current === "Unavailable") {
        console.error(
          `[${timestamp}] [CRITICAL ALERT] ${service.name} is unavailable`
        );
      } else if (current === "Degraded") {
        console.warn(
          `[${timestamp}] [WARNING ALERT] ${service.name} is degraded`
        );
      } else if (
        current === "Healthy" &&
        previous !== undefined
      ) {
        console.log(
          `[${timestamp}] [RECOVERY] ${service.name} is healthy again`
        );
      }

      previousStates.set(service.name, current);
    }
  } catch {
    console.error(
      `[${new Date().toISOString()}] [CRITICAL ALERT] Health check failed`
    );
  } finally {
    running = false;
  }
}

function startHealthAlerts() {
  if (timer) return;

  console.log("Automatic health alerts enabled.");

  checkAlerts();

  timer = setInterval(checkAlerts, 15000);
  timer.unref();
}

module.exports = { startHealthAlerts };