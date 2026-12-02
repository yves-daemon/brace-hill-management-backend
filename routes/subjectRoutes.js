import express from "express";
import requireAuth, { requireRole } from "../middlewares/verify.js";
import {
  fetchSubjects,
  fetchSubjectById,
  createSubject,
  updateSubject,
  deleteSubject,
} from "../controllers/subjectController.js";

const subjectRoutes = express.Router();
const adminOnly = requireRole("admin");

subjectRoutes.get(
  "/",
  requireAuth,
  requireRole("admin", "teacher"),
  fetchSubjects,
);
subjectRoutes.get("/:id", requireAuth, adminOnly, fetchSubjectById);
subjectRoutes.post("/", requireAuth, adminOnly, createSubject);
subjectRoutes.patch("/:id", requireAuth, adminOnly, updateSubject);
subjectRoutes.delete("/:id", requireAuth, adminOnly, deleteSubject);

export default subjectRoutes;
