const adminService = require("../services/admin.service");

function handleError(res, error) {
  console.error("[Admin API]", error.code || "INTERNAL_ERROR");

  if (error.code === "ER_NO_SUCH_TABLE") {
    return res.status(503).json({
      error: {
        code: "DATABASE_SCHEMA_NOT_READY",
      },
    });
  }

  return res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
    },
  });
}

function validId(id) {
  return (
    typeof id === "string" &&
    /^[1-9]\d{0,19}$/.test(id) &&
    BigInt(id) <= 18446744073709551615n
  );
}

async function dashboard(req, res) {
  try {
    const data = await adminService.getDashboard();
    return res.json(data);
  } catch (error) {
    return handleError(res, error);
  }
}

async function merchants(req, res) {
  const limitValue = req.query.limit ?? "50";
  const offsetValue = req.query.offset ?? "0";

  if (
    typeof limitValue !== "string" ||
    typeof offsetValue !== "string" ||
    !/^\d+$/.test(limitValue) ||
    !/^\d+$/.test(offsetValue)
  ) {
    return res.status(400).json({
      error: { code: "INVALID_PAGINATION" },
    });
  }

  const limit = Number(limitValue);
  const offset = Number(offsetValue);

  if (
    !Number.isSafeInteger(limit) ||
    !Number.isSafeInteger(offset) ||
    limit < 1 ||
    limit > 100 ||
    offset < 0 ||
    offset > 1000000
  ) {
    return res.status(400).json({
      error: { code: "INVALID_PAGINATION" },
    });
  }

  try {
    const data = await adminService.getMerchants(
      limit,
      offset
    );

    return res.json(data);
  } catch (error) {
    return handleError(res, error);
  }
}

async function merchantDetails(req, res) {
  if (!validId(req.params.id)) {
    return res.status(400).json({
      error: { code: "INVALID_MERCHANT_ID" },
    });
  }

  try {
    const merchant = await adminService.getMerchantById(
      req.params.id
    );

    if (!merchant) {
      return res.status(404).json({
        error: { code: "MERCHANT_NOT_FOUND" },
      });
    }

    return res.json({ merchant });
  } catch (error) {
    return handleError(res, error);
  }
}

async function changeMerchantStatus(req, res) {
  if (!validId(req.params.id)) {
    return res.status(400).json({
      error: { code: "INVALID_MERCHANT_ID" },
    });
  }

  const body = req.body;

  if (
    !body ||
    Array.isArray(body) ||
    typeof body !== "object" ||
    Object.keys(body).length !== 1 ||
    !["active", "disabled"].includes(body.status)
  ) {
    return res.status(400).json({
      error: { code: "INVALID_STATUS" },
    });
  }

  try {
    const merchant = await adminService.updateMerchantStatus(
      req.params.id,
      body.status
    );

    if (!merchant) {
      return res.status(404).json({
        error: { code: "MERCHANT_NOT_FOUND" },
      });
    }

    return res.json({
      message: "Merchant account status updated",
      merchant,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function ordersSummary(req, res) {
  try {
    const data = await adminService.getOrdersSummary();
    return res.json({ orders: data });
  } catch (error) {
    return handleError(res, error);
  }
}

async function systemHealth(req, res) {
  try {
    const data = await adminService.getSystemHealth();
    return res.json(data);
  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = {
  dashboard,
  merchants,
  merchantDetails,
  changeMerchantStatus,
  ordersSummary,
  systemHealth,
};