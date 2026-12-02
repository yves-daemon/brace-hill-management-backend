import express from "express";
import requireAuth, { requireRole } from "../middlewares/verify.js";
import {
  fetchGradeConfigurations,
  fetchGradeConfigurationById,
  createGradeConfiguration,
  updateGradeConfiguration,
  deleteGradeConfiguration,
} from "../controllers/gradeConfigurationController.js";

const gradeConfigurationRoutes = express.Router();
const adminOnly = requireRole("admin");

gradeConfigurationRoutes.get(
  "/",
  requireAuth,
  requireRole("admin", "teacher"),
  fetchGradeConfigurations,
);
gradeConfigurationRoutes.get(
  "/:id",
  requireAuth,
  adminOnly,
  fetchGradeConfigurationById,
);
gradeConfigurationRoutes.post(
  "/",
  requireAuth,
  adminOnly,
  createGradeConfiguration,
);
gradeConfigurationRoutes.patch(
  "/:id",
  requireAuth,
  adminOnly,
  updateGradeConfiguration,
);
gradeConfigurationRoutes.delete(
  "/:id",
  requireAuth,
  adminOnly,
  deleteGradeConfiguration,
);

export default gradeConfigurationRoutes;
