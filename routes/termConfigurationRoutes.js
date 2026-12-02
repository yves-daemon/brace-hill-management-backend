import express from "express";
import requireAuth, { requireRole } from "../middlewares/verify.js";
import {
  fetchTermConfigurations,
  fetchTermConfigurationById,
  createTermConfiguration,
  updateTermConfiguration,
  deleteTermConfiguration,
} from "../controllers/termConfigurationController.js";

const termConfigurationRoutes = express.Router();
const adminOnly = requireRole("admin");
termConfigurationRoutes.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

termConfigurationRoutes.get(
  "/",
  requireAuth,
  requireRole("admin", "teacher"),
  fetchTermConfigurations,
);
termConfigurationRoutes.get(
  "/:id",
  requireAuth,
  adminOnly,
  fetchTermConfigurationById,
);
termConfigurationRoutes.post(
  "/",
  requireAuth,
  adminOnly,
  createTermConfiguration,
);
termConfigurationRoutes.patch(
  "/:id",
  requireAuth,
  adminOnly,
  updateTermConfiguration,
);
termConfigurationRoutes.delete(
  "/:id",
  requireAuth,
  adminOnly,
  deleteTermConfiguration,
);

export default termConfigurationRoutes;
