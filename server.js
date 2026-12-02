import "dotenv/config";
import express from "express";
import cors from "cors";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import authRoutes from "./routes/authRoutes.js";
import termConfigurationRoutes from "./routes/termConfigurationRoutes.js";
import gradeConfigurationRoutes from "./routes/gradeConfigurationRoutes.js";
import subjectRoutes from "./routes/subjectRoutes.js";
import classroomRoutes from "./routes/classroomRoutes.js";
import academicWorkspaceRoutes from "./routes/academicWorkspaceRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import connectDb from "./config/connect.js";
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

const frontend = process.env.FRONTEND_DIST
  ? resolve(process.env.FRONTEND_DIST)
  : fileURLToPath(
      new URL("../school-management-frontend/dist/", import.meta.url),
    );
const index = join(frontend, "index.html");
if (existsSync(index)) {
  app.use(express.static(frontend, { index: false }));
  app.get(/.*/, (req, res, next) => {
    if (!req.accepts("html") || /\.[^/]+$/.test(req.path)) return next();
    res.sendFile(index, { headers: { "Cache-Control": "no-cache" } });
  });
}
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
