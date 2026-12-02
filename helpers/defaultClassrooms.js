import Classroom from "../models/Classroom.js";

export const defaultClassroomNames = [
  "Creche",
  "Nursery 1",
  "Nursery 2",
  "Kindergarten 1",
  "Kindergarten 2",
  ...Array.from({ length: 6 }, (_, index) => `Primary ${index + 1}`),
  ...Array.from({ length: 3 }, (_, index) => `JHS ${index + 1}`),
];

export async function seedDefaultClassrooms(now = new Date()) {
  const startYear = now.getUTCFullYear() - Number(now.getUTCMonth() < 8);
  const year = `${startYear} / ${String(startYear + 1).slice(-2)}`;
  return Classroom.bulkWrite(defaultClassroomNames.map((name) => ({
    updateOne: {
      filter: { name },
      update: { $setOnInsert: { name, year, capacity: 30, teacherId: null, subjectIds: [], createdAt: now, updatedAt: now } },
      upsert: true,
      timestamps: false,
    },
  })));
}
