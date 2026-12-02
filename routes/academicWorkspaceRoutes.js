import express from "express";
import requireAuth, { requireRole } from "../middlewares/verify.js";
import {
  fetchAcademicWorkspace,
  saveAcademicWorkspace,
  saveAssessments,
} from "../controllers/academicWorkspaceController.js";

const router = express.Router();
router.use(requireAuth, requireRole("admin", "teacher"), (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
router.get("/", fetchAcademicWorkspace);
router.put("/", saveAcademicWorkspace);
router.put("/assessments", saveAssessments);
export default router;
