import "dotenv/config";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { pathToFileURL } from "node:url";
import authRoutes from "./routes/authRoutes.js";
import termConfigurationRoutes from "./routes/termConfigurationRoutes.js";
import gradeConfigurationRoutes from "./routes/gradeConfigurationRoutes.js";
import subjectRoutes from "./routes/subjectRoutes.js";
import classroomRoutes from "./routes/classroomRoutes.js";
import academicWorkspaceRoutes from "./routes/academicWorkspaceRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import connectDb from "./config/connect.js";
import { sessionSecret } from "./helpers/auth.js";
import User from "./models/User.js";
import Session from "./models/Session.js";
import TermConfiguration from "./models/TermConfiguration.js";
import GradeConfiguration from "./models/GradeConfiguration.js";
import Subject from "./models/Subject.js";
import Classroom from "./models/Classroom.js";
import { seedDefaultClassrooms } from "./helpers/defaultClassrooms.js";
import { seedDefaultGradeConfigurations } from "./helpers/defaultGradeConfigurations.js";

const app = express();
app.disable("x-powered-by");

app.get("/api/health", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  const { db, readyState } = mongoose.connection;
  if (readyState === 1 && db) {
    try {
      await db.command({ ping: 1 }, { timeoutMS: 1500 });
      return res.json({ status: "ok" });
    } catch {
      // A connected driver may still be unable to reach MongoDB.
    }
  }
  return res.status(503).json({ status: "unavailable" });
});

const allowedOrigins = new Set(
  (process.env.FRONTEND_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use("/api", (req, res, next) => {
  const origin = req.get("origin");
  const sameOrigin =
    origin &&
    [`http://${req.get("host")}`, `https://${req.get("host")}`].includes(
      origin,
    );
  if (origin && !sameOrigin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ message: "This origin is not allowed." });
  }
  next();
});
app.use(
  "/api",
  cors({
    origin: (origin, callback) => callback(null, allowedOrigins.has(origin)),
    credentials: true,
  }),
);
app.use(
  "/api/academics",
  express.json({ limit: "4mb" }),
  academicWorkspaceRoutes,
);
app.use("/api", express.json({ limit: "16kb" }));
app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/term-configurations", termConfigurationRoutes);
app.use("/api/grade-configurations", gradeConfigurationRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/classrooms", classroomRoutes);
app.use("/api", (_req, res) =>
  res.status(404).json({ message: "API route not found." }),
);

app.use((error, _req, res, _next) => {
  if (error.code === 11000) {
    return res
      .status(409)
      .json({ message: "A record already uses this value." });
  }
  if (["ValidationError", "CastError"].includes(error.name)) {
    return res.status(400).json({ message: error.message });
  }
  if (error.status === 400 || error.status === 413) {
    return res
      .status(error.status)
      .json({ message: "The request body is invalid or too large." });
  }
  console.error("API error:", error.name);
  return res
    .status(500)
    .json({ message: "The server could not complete the request." });
});

export default app;

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    sessionSecret();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  try {
    await connectDb();
    await Promise.all(
      [
        User,
        Session,
        TermConfiguration,
        GradeConfiguration,
        Subject,
        Classroom,
      ].map((model) => model.init()),
    );
    await Promise.all([seedDefaultClassrooms(), seedDefaultGradeConfigurations()]);
    const port = process.env.PORT || 5000;
    app.listen(port, () => console.log(`Server is running on port ${port}`));
  } catch (error) {
    console.error("Backend startup failed:", error.name);
    process.exit(1);
  }
}
