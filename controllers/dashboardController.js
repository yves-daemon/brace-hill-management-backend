import AcademicWorkspace from "../models/AcademicWorkspace.js";
import Classroom from "../models/Classroom.js";
import TermConfiguration from "../models/TermConfiguration.js";
import { omitDemo } from "./academicWorkspaceController.js";

const metrics = () => ({
  students: 0,
  activeStudents: 0,
  draft: 0,
  submitted: 0,
  finalized: 0,
  scored: 0,
  scoreSum: 0,
});

function result({ scored, scoreSum, ...counts }) {
  return { ...counts, average: scored ? Math.round(10 * scoreSum / scored) / 10 : null };
}

function projectRows(field, fields, condition) {
  return {
    $map: {
      input: { $filter: { input: { $ifNull: [`$records.${field}`, []] }, as: "row", cond: condition } },
      as: "row",
      in: Object.fromEntries(fields.map((key) => [key, `$$row.${key}`])),
    },
  };
}

export async function fetchDashboard(req, res) {
  const teacher = req.user.role === "teacher";
  const [rooms, activeTerm] = await Promise.all([
    Classroom.find(teacher ? { teacherId: req.user._id } : {})
      .select("name subjectIds").sort({ name: 1 }).lean(),
    TermConfiguration.findActive().select("name start end -_id").lean(),
  ]);
  const classes = new Map(rooms.map(({ name, subjectIds }) => [
    name, { name, subjects: subjectIds?.length ?? 0, ...metrics() },
  ]));
  const totals = metrics();
  if (!teacher || rooms.length) {
    const inScope = teacher ? { $in: ["$$row.class", [...classes.keys()]] } : true;
    const [workspace] = await AcademicWorkspace.aggregate([
      { $match: { _id: "school" } },
      { $project: {
        _id: 0,
        students: projectRows("students", ["id", "name", "type", "class", "status"], {
          $and: [inScope, { $eq: ["$$row.type", "Student"] }],
        }),
        academics: activeTerm ? projectRows("academics", [
          "studentId", "name", "class", "status", "assessment", "exam", "scoring",
        ], { $and: [
          inScope,
          { $eq: ["$$row.term", { $literal: activeTerm.name }] },
          { $in: ["$$row.status", teacher ? ["Draft", "Submitted", "Finalized"] : ["Submitted", "Finalized"]] },
        ] }) : { $literal: [] },
      } },
    ]);
    const { students, academics } = omitDemo(workspace || {});
    for (const student of students) {
      const room = classes.get(student.class);
      totals.students++;
      if (room) room.students++;
      if (student.status === "Active") {
        totals.activeStudents++;
        if (room) room.activeStudents++;
      }
    }
    for (const mark of academics) {
      const status = mark.status.toLowerCase();
      const room = classes.get(mark.class);
      const validScore = status !== "draft" && Number.isFinite(mark.assessment) && Number.isFinite(mark.exam);
      const score = mark.scoring === "workbook-50-50"
        ? (mark.assessment / 60) * 50 + mark.exam / 2
        : mark.assessment + mark.exam;
      for (const target of room ? [totals, room] : [totals]) {
        target[status]++;
        if (validScore) {
          target.scored++;
          target.scoreSum += score;
        }
      }
    }
  }

  res.json({ activeTerm, totals: result(totals), classrooms: [...classes.values()].map(result) });
}
