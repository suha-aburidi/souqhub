
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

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

app.listen(PORT, () => {
  console.log(`SouqHub Backend running on http://localhost:${PORT}`);
});
