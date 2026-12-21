const router = require("express").Router();
const { getProducts, writeProduct } = require("../controllers/merchantController");
const { storeRequest } = require("../controllers/storeController");
const { merchantOrders } = require("../controllers/merchantOrders");

// app.js authenticates the merchant and checks store access before this router.
router.use( (req, res, next) => {
  const auth = req.auth;
  if (!auth) return res.status(401).json({ error: "Sign in required" });
  const validId = id => Number.isSafeInteger(id) && id > 0;
  const selected = req.get("X-Store-Id");
  if (auth.role !== "merchant" || !validId(auth.tenantId) || !validId(auth.storeId) ||
      (selected !== undefined && selected !== String(auth.storeId))) {
    return res.status(403).json({ error: "Merchant store access required" });
  }
  next();
});

router.get("/store", storeRequest);
router.patch("/store", storeRequest);
router.get("/products", getProducts);
router.post("/products", writeProduct("create"));
router.patch("/products/:id", writeProduct("edit"));
router.patch("/products/:id/status", writeProduct("status"));
router.patch("/products/:id/stock", writeProduct("stock"));
router.get("/orders", merchantOrders("list"));
router.get("/orders/:id", merchantOrders("details"));
router.patch("/orders/:id/status", merchantOrders("status"));
router.get("/sales", merchantOrders("sales"));
router.get("/dashboard", merchantOrders("dashboard"));

module.exports = router;
