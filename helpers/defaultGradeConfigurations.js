import GradeConfiguration from "../models/GradeConfiguration.js";

const defaults = [
  {
    scale: "primaryAssessment",
    minimums: [90, 80, 70, 60, 50, 40],
    floor: 39,
    interpretations: {},
  },
  {
    scale: "primaryReport",
    minimums: [80, 75, 70, 65, 60],
    floor: 50,
    interpretations: {
      A: "Advanced",
      P: "Proficient",
      AP: "Approaching Proficient",
      D: "Developing",
      B: "Beginning",
      E: "Emerging",
    },
  },
  {
    scale: "juniorHigh",
    minimums: [90, 80, 70, 60, 55, 50, 40, 35],
    floor: 34,
    interpretations: {
      1: "Highest",
      2: "Higher",
      3: "High",
      4: "Average",
      5: "High Average",
      6: "Low Average",
      7: "Low",
      8: "Lower",
      9: "Lowest",
    },
  },
];

export async function seedDefaultGradeConfigurations(now = new Date()) {
  return GradeConfiguration.bulkWrite(
    defaults.map((configuration) => ({
      updateOne: {
        filter: { scale: configuration.scale },
        update: {
          $setOnInsert: { ...configuration, createdAt: now, updatedAt: now },
        },
        upsert: true,
        timestamps: false,
      },
    })),
  );
}
