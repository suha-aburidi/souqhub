const express = require("express");
const cors = require("cors");
const requestLogger = require("./middleware/requestLogger");

const app = express();
app.use(requestLogger);

app.use(cors());

app.use('/api/auth', require('./routes/auth'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/products', require('./routes/catalog.routes'));
app.use('/api/search', require('./routes/search.routes'));
app.use('/api/cart', require('./routes/cart.routes'));

// Admin APIs
app.use('/api/admin', require('./routes/admin.routes'));

app.use(express.json());
const { authenticate, authorizeRoles, requireMerchantStore } = require("./middleware/authorization");
app.use("/api/merchant", authenticate, authorizeRoles("merchant"));
app.get("/api/merchant/stores", require("./controllers/storeController").listStores);
app.use("/api/merchant", requireMerchantStore, require("./routes/merchantRoutes"));

app.get("/", (req, res) => {
  res.json({
    message: "Welcome to SouqHub API!",
    status: "success"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "OK",
    service: "SouqHub Backend"
  });
});

// Automatic system health alerts
const { startHealthAlerts } = require("./services/healthAlerts.service");

startHealthAlerts();
module.exports = app;