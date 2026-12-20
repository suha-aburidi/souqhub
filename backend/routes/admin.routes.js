const express = require("express");

const controller = require("../controllers/admin.controller");

const {
  authenticate,
  authorizeRoles,
} = require("../middleware/authorization");

const router = express.Router();

// All admin endpoints require authenticated administrators.
router.use(authenticate, authorizeRoles("admin"));

router.use(express.json({ limit: "8kb" }));

router.get("/dashboard", controller.dashboard);

router.get("/merchants", controller.merchants);

router.get("/merchants/:id", controller.merchantDetails);

router.patch(
  "/merchants/:id/status",
  controller.changeMerchantStatus
);

router.get("/orders/summary", controller.ordersSummary);

router.get("/system/health", controller.systemHealth);

router.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({
      error: { code: "INVALID_JSON" },
    });
  }

  if (err.type === "entity.too.large") {
    return res.status(413).json({
      error: { code: "BODY_TOO_LARGE" },
    });
  }

  return next(err);
});

module.exports = router;