import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, trim: true, required: true, unique: true },
    start: { type: Date, required: true },
    end: {
      type: Date,
      required: true,
      validate: {
        validator(end) {
          return !this.start || end >= this.start;
        },
        message: "The end date must be on or after the start date.",
      },
    },
  },
  { timestamps: true },
);

export const termDateOrder = { start: -1, _id: -1 };
schema.index({ ...termDateOrder, end: 1 });

export function termDateRange(now = new Date()) {
  const day = new Date(now);
  day.setUTCHours(0, 0, 0, 0);
  const tomorrow = new Date(day);
  tomorrow.setUTCDate(day.getUTCDate() + 1);
  return { start: { $lt: tomorrow }, end: { $gte: day } };
}

schema.statics.findActive = function (now) {
  return this.findOne(termDateRange(now)).sort(termDateOrder);
};

export default mongoose.model("TermConfiguration", schema);
