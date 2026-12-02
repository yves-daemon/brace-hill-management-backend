import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: {
      type: String,
      trim: true,
      required: true,
      maxlength: 80,
      unique: true,
    },
    year: { type: String, trim: true, required: true },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Capacity must be a whole number.",
      },
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    subjectIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Subject" }],
      default: undefined,
    },
  },
  { timestamps: true },
);

schema.index({ teacherId: 1 });

export default mongoose.model("Classroom", schema);
