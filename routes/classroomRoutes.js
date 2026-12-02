import express from "express";
import requireAuth, { requireRole } from "../middlewares/verify.js";
import {
  fetchClassrooms,
  fetchClassroomById,
  createClassroom,
  updateClassroom,
  deleteClassroom,
} from "../controllers/classroomController.js";

const classroomRoutes = express.Router();
const adminOnly = requireRole("admin");

classroomRoutes.get(
  "/",
  requireAuth,
  requireRole("admin", "teacher"),
  fetchClassrooms,
);
classroomRoutes.get("/:id", requireAuth, adminOnly, fetchClassroomById);
classroomRoutes.post("/", requireAuth, adminOnly, createClassroom);
classroomRoutes.patch("/:id", requireAuth, adminOnly, updateClassroom);
classroomRoutes.delete("/:id", requireAuth, adminOnly, deleteClassroom);

export default classroomRoutes;
