import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, unique: true },
    code: { type: String, trim: true, uppercase: true, required: true, unique: true },
    description: { type: String, trim: true, default: "" },
    status: { type: String, enum: ["Active", "Inactive"], default: "Active" },
  },
  { timestamps: true },
);

export default mongoose.model("Subject", schema);
