import express from "express";
import requireAuth, {
  allowPendingAuth,
  requireRole,
} from "../middlewares/verify.js";
import {
  login,
  logout,
  fetchProfile,
  changePassword,
  updateProfile,
  fetchUsers,
  createUser,
  bootstrapAdmin,
} from "../controllers/authController.js";

const authRoutes = express.Router();

authRoutes.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    !req.is("application/json")
  ) {
    return res.status(415).json({ message: "Send the request as JSON." });
  }
  next();
});

authRoutes.post("/login", login);
authRoutes.post("/bootstrap-admin", bootstrapAdmin);
authRoutes.post("/logout", logout);
authRoutes.get("/me", allowPendingAuth, fetchProfile);
authRoutes.post("/change-password", allowPendingAuth, changePassword);
authRoutes.patch("/me", requireAuth, updateProfile);
authRoutes.get("/users", requireAuth, requireRole("admin"), fetchUsers);
authRoutes.post("/users", requireAuth, requireRole("admin"), createUser);

export default authRoutes;
