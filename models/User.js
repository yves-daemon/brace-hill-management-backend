import mongoose from "mongoose";

export const roles = ["admin", "teacher"];

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    role: { type: String, enum: roles, required: true },
    passwordHash: { type: String, required: true, select: false },
    mustChangePassword: { type: Boolean, default: false },
    passwordVersion: { type: Number, default: 0 },
    phone: { type: String, default: "", maxlength: 40 },
    bio: { type: String, default: "", maxlength: 500 },
    isBlocked: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export default mongoose.model("User", schema);
