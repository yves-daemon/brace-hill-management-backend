import express from "express";
import requireAuth, { requireRole } from "../middlewares/verify.js";
import { fetchDashboard } from "../controllers/dashboardController.js";

const router = express.Router();
router.get("/", requireAuth, requireRole("admin", "teacher"), (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
}, fetchDashboard);

export default router;
