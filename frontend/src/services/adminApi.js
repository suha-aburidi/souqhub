const base = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api"
).replace(/\/$/, "");

const messages = {
  UNAUTHORIZED: "Your session expired. Sign in again.",
  FORBIDDEN: "Administrator access is required.",
  ACCOUNT_DISABLED: "This account is disabled.",
  DATABASE_SCHEMA_NOT_READY:
    "The original course database schema has not been loaded.",
  MERCHANT_NOT_FOUND: "Merchant account not found.",
  INVALID_STATUS: "Invalid merchant status.",
  NETWORK: "Could not connect to the SouqHub backend.",
  INTERNAL_ERROR: "The server could not complete the request.",
};

async function requestAdmin(
  path,
  { token, method = "GET", body, signal } = {}
) {
  if (!token) {
    throw new Error(messages.UNAUTHORIZED);
  }

  let response;

  const timeout = AbortSignal.timeout(15000);

  try {
    response = await fetch(base + "/admin" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        ...(body !== undefined && {
          "Content-Type": "application/json",
        }),
      },
      body:
        body === undefined
          ? undefined
          : JSON.stringify(body),
      signal: signal
        ? AbortSignal.any([signal, timeout])
        : timeout,
      cache: "no-store",
      redirect: "error",
    });
  } catch {
    throw new Error(messages.NETWORK);
  }

  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    const code = data?.error?.code || "INTERNAL_ERROR";

    const error = new Error(
      messages[code] || messages.INTERNAL_ERROR
    );

    error.code = code;
    error.status = response.status;

    throw error;
  }

  return data;
}

export function getAdminDashboard(token, signal) {
  return requestAdmin("/dashboard", { token, signal });
}

export function getAdminMerchants(
  token,
  signal,
  { limit = 50, offset = 0 } = {}
) {
  const query = new URLSearchParams({ limit, offset });

  return requestAdmin("/merchants?" + query, {
    token,
    signal,
  });
}

export function getAdminMerchant(token, id, signal) {
  return requestAdmin(
    "/merchants/" + encodeURIComponent(id),
    { token, signal }
  );
}

export function updateAdminMerchantStatus(token, id, status) {
  return requestAdmin(
    "/merchants/" + encodeURIComponent(id) + "/status",
    {
      token,
      method: "PATCH",
      body: { status },
    }
  );
}

export function getAdminOrdersSummary(token, signal) {
  return requestAdmin("/orders/summary", { token, signal });
}

export function getAdminSystemHealth(token, signal) {
  return requestAdmin("/system/health", { token, signal });
}