import mongoose from "mongoose";

const thresholdCounts = {
  primaryAssessment: 6,
  primaryReport: 5,
  juniorHigh: 8,
};

const schema = new mongoose.Schema(
  {
    scale: {
      type: String,
      enum: Object.keys(thresholdCounts),
      required: true,
      unique: true,
    },
    minimums: {
      type: [{ type: Number, min: 0, max: 100, required: true }],
      required: true,
      default: undefined,
      validate: {
        validator(minimums) {
          return minimums.length === thresholdCounts[this.scale] &&
            minimums.every((minimum, index) =>
              minimum > (minimums[index + 1] ?? this.floor)
            );
        },
        message: "Enter the required number of descending thresholds above the floor.",
      },
    },
    floor: { type: Number, min: 0, max: 100, required: true },
    interpretations: { type: Map, of: String, default: () => ({}) },
  },
  { timestamps: true },
);

export default mongoose.model("GradeConfiguration", schema);
