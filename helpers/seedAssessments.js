import "dotenv/config";
import mongoose from "mongoose";
import AcademicWorkspace from "../models/AcademicWorkspace.js";
import Classroom from "../models/Classroom.js";
import Subject from "../models/Subject.js";
import TermConfiguration from "../models/TermConfiguration.js";

const classroomName = "Primary 4 (Assessment Test)";
const subjectNames = [["English Language", "ENGLISH"], ["Mathematics", "MATH"]];
const sampleStudents = [
  { id: "STU-ASSESS-TEST-01", name: "Sample Student One", status: "Finalized", scores: [[48, 84], [52, 91]] },
  { id: "STU-ASSESS-TEST-02", name: "Sample Student Two", status: "Submitted", scores: [[37, 68], [43, 76]] },
];

async function seed() {
  if (process.env.NODE_ENV === "production") throw new Error("Use a test database.");
  if (!process.env.MONGO_URL) throw new Error("MONGO_URL is required.");
  await mongoose.connect(process.env.MONGO_URL, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([Classroom.init(), Subject.init(), TermConfiguration.init()]);

  const today = new Date();
  const year = today.getUTCFullYear() - Number(today.getUTCMonth() < 8);
  const academicYear = `${year} / ${String(year + 1).slice(-2)}`;
  const start = new Date(Date.UTC(year, 8, 1));
  const end = new Date(Date.UTC(year + 1, 7, 31));
  const activeTerm = await TermConfiguration.findActive(today).lean();
  const term = activeTerm?.name || `${academicYear} · Assessment Test Term`;
  if (!activeTerm) {
    await TermConfiguration.updateOne({ name: term }, { $setOnInsert: { start, end } }, { upsert: true });
  }
  const subjects = [];
  for (const [name, code] of subjectNames) {
    subjects.push(await Subject.findOneAndUpdate(
      { name }, { $setOnInsert: { name, code: `ASSESS-TEST-${code}` } },
      { upsert: true, new: true, timestamps: false },
    ).lean());
  }
  await Classroom.updateOne({ name: classroomName }, {
    $setOnInsert: { year: academicYear, capacity: 30, subjectIds: subjects.map(({ _id }) => _id) },
  }, { upsert: true, timestamps: false });

  const students = sampleStudents.map(({ id, name }) => ({
    id, name, class: classroomName, year: academicYear, status: "Active", type: "Student",
  }));
  const marks = sampleStudents.flatMap(({ id, name, status, scores }) =>
    subjects.map(({ name: subject }, index) => ({
      id: `ACA-${id}-${index + 1}`, studentId: id, name, class: classroomName, term,
      subject, teacher: "Assessment Test", scoring: "workbook-50-50",
      assessment: scores[index][0], exam: scores[index][1], status,
    })),
  );

  await AcademicWorkspace.updateOne({ _id: "school" }, {
    $setOnInsert: { revision: 0, records: { students: [], academics: [], subjects: [] } },
  }, { upsert: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    const { revision, records } = await AcademicWorkspace.findById("school").lean();
    const newStudents = students.filter(({ id }) => !records.students?.some((row) => row.id === id));
    const newMarks = marks.filter(({ id }) => !records.academics?.some((row) => row.id === id));
    if (!newStudents.length && !newMarks.length) return { students: 0, marks: 0 };
    const result = await AcademicWorkspace.updateOne({ _id: "school", revision }, {
      $push: { "records.students": { $each: newStudents }, "records.academics": { $each: newMarks } },
      $inc: { revision: 1 },
    });
    if (result.modifiedCount) return { students: newStudents.length, marks: newMarks.length };
  }
  throw new Error("The workspace changed while seeding. Run the command again.");
}

try {
  const { students, marks } = await seed();
  console.log(`Added ${students} sample students and ${marks} assessment records to ${classroomName}.`);
} catch (error) {
  console.error(`Assessment seed failed (${error.name}${error.code ? `, code ${error.code}` : ""}).`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
