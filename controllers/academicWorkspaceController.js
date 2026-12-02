import AcademicWorkspace from "../models/AcademicWorkspace.js";
import Classroom from "../models/Classroom.js";
import Subject from "../models/Subject.js";
import TermConfiguration from "../models/TermConfiguration.js";
import User from "../models/User.js";

const id = "school";
const shared = [
  "students",
  "academics",
  "subjects",
  "terminalReportDetails",
  "grading",
];
const writable = (records) =>
  Object.fromEntries(
    shared
      .filter((key) => Object.hasOwn(records, key))
      .map((key) => [key, records[key]]),
  );
const reportKey = (row) =>
  JSON.stringify([
    row.studentId || row.name.trim().toLowerCase(),
    row.class,
    row.term,
  ]);
const subject = (value) => {
  const key = String(value ?? "")
    .trim()
    .toLowerCase();
  return (
    {
      english: "english language",
      history: "history of ghana",
      ict: "computing",
      "career tech.": "career technology",
      "career tech": "career technology",
    }[key] || key
  );
};
const markKey = (row) => JSON.stringify([reportKey(row), subject(row.subject)]);

const demoNames = new Map([
  ["STU-0001", "Amara Mensah"],
  ["STU-0002", "Noah Asante"],
  ["STU-0003", "Zara Boateng"],
  ["STU-0004", "Ethan Osei"],
]);
const isDemoStudent = (row) =>
  row.type === "Student" && demoNames.get(row.id) === row.name;
const isDemoMark = (row) =>
  demoNames.get(row.studentId) === row.name && demoNames.has(row.studentId);

export function omitDemo(records) {
  return {
    ...records,
    students: (records.students || []).filter((row) => !isDemoStudent(row)),
    academics: (records.academics || []).filter((row) => !isDemoMark(row)),
  };
}

async function teacherClasses(user) {
  const rooms = await Classroom.find({ teacherId: user._id })
    .select("name subjectIds")
    .lean();
  const ids = rooms.flatMap((room) => room.subjectIds || []);
  const catalog = ids.length
    ? await Subject.find({ _id: { $in: ids }, status: "Active" })
        .select("name")
        .lean()
    : [];
  const names = new Map(
    catalog.map((item) => [String(item._id), subject(item.name)]),
  );
  return new Map(
    rooms.map((room) => [
      room.name,
      Array.isArray(room.subjectIds)
        ? new Set(
            room.subjectIds.map((id) => names.get(String(id))).filter(Boolean),
          )
        : null,
    ]),
  );
}

function view(user, workspace, classes) {
  if (!workspace) return { revision: 0, records: null };
  const records = omitDemo(writable(workspace.records));
  if (user.role === "admin") return { revision: workspace.revision, records };

  const academics = (records.academics || []).filter((row) =>
    classes.has(row.class),
  );
  const keys = new Set(academics.map(reportKey));
  const teacher = (records.students || []).find(
    (row) => row.type === "Teacher" && row.email?.toLowerCase() === user.email,
  );
  return {
    revision: workspace.revision,
    records: {
      ...records,
      students: [
        ...(records.students || []).filter(
          (row) => row.type === "Student" && classes.has(row.class),
        ),
        {
          id: String(user._id),
          type: "Teacher",
          name: teacher?.name || user.name,
          email: user.email,
          status: "Active",
        },
      ],
      academics,
      subjects: (records.subjects || []).filter((row) =>
        classes.has(row.class),
      ),
      terminalReportDetails: Object.fromEntries(
        Object.entries(records.terminalReportDetails || {}).filter(([key]) =>
          keys.has(key),
        ),
      ),
    },
  };
}

function teacherChanges(user, records, changes, classes, activeTerm) {
  if (
    !changes ||
    !Array.isArray(changes.marks) ||
    !changes.details ||
    typeof changes.details !== "object" ||
    Array.isArray(changes.details)
  )
    return null;
  const teacher = (records.students || []).find(
    (row) => row.type === "Teacher" && row.email?.toLowerCase() === user.email,
  );
  const ownerNames = new Set([user.name, teacher?.name].filter(Boolean));
  const rows = new Map((records.academics || []).map((row) => [row.id, row]));
  for (const change of changes.marks) {
    const { mark, before } = change || {};
    if (
      !mark ||
      typeof mark.id !== "string" ||
      !mark.id ||
      typeof mark.name !== "string" ||
      typeof mark.subject !== "string" ||
      !mark.subject.trim() ||
      !classes.has(mark.class) ||
      (classes.get(mark.class) &&
        !classes.get(mark.class).has(subject(mark.subject))) ||
      !activeTerm ||
      mark.term !== activeTerm ||
      !["Draft", "Submitted"].includes(mark.status)
    )
      return null;
    const old = rows.get(mark.id);
    if (old) {
      if (
        !ownerNames.has(old.teacher) ||
        old.status === "Finalized" ||
        markKey(old) !== markKey(mark) ||
        !before ||
        old.status !== "Draft" ||
        ["assessment", "exam", "status"].some((key) => before[key] !== old[key])
      )
        return null;
    } else if (
      before ||
      [...rows.values()].some((row) => markKey(row) === markKey(mark))
    ) {
      return null;
    }

    const student = (records.students || []).find(
      (row) =>
        row.type === "Student" &&
        row.id === mark.studentId &&
        row.class === mark.class &&
        row.status === "Active",
    );
    const assignment = (records.subjects || []).find(
      (row) =>
        row.class === mark.class &&
        row.term === mark.term &&
        subject(row.subject) === subject(mark.subject),
    );
    if (
      !old &&
      (!student || (assignment?.teacher && !ownerNames.has(assignment.teacher)))
    )
      return null;
    const scoring = old ? old.scoring : "workbook-50-50";
    const [classMax, examMax] =
      scoring === "workbook-50-50" ? [60, 100] : [40, 60];
    if (
      !Number.isFinite(mark.assessment) ||
      mark.assessment < 0 ||
      mark.assessment > classMax ||
      !Number.isFinite(mark.exam) ||
      mark.exam < 0 ||
      mark.exam > examMax
    )
      return null;
    rows.set(mark.id, {
      ...(old || {
        id: mark.id,
        name: student.name,
        studentId: student.id,
        class: mark.class,
        term: mark.term,
        subject: mark.subject.trim(),
        teacher: teacher?.name || user.name,
        scoring,
      }),
      assessment: mark.assessment,
      exam: mark.exam,
      status: mark.status,
    });
  }
  const details = { ...records.terminalReportDetails };
  const keys = new Set(
    [...rows.values()].filter((row) => classes.has(row.class)).map(reportKey),
  );
  const fields = [
    "roll",
    "vacation",
    "opening",
    "attendance",
    "schoolDays",
    "promotion",
    "conduct",
    "attitude",
    "interest",
    "teacherRemarks",
  ];
  for (const [key, change] of Object.entries(changes.details)) {
    if (!keys.has(key) || !change?.value || !change.before) return null;
    for (const field of fields) {
      const value = change.value[field];
      if (value === undefined || value === change.before[field]) continue;
      if (
        details[key]?.[field] !== change.before[field] ||
        !(
          (typeof value === "string" && value.length <= 3000) ||
          Number.isFinite(value)
        )
      )
        return null;
      details[key] = { ...details[key], [field]: value };
    }
  }
  return {
    ...records,
    academics: [...rows.values()],
    terminalReportDetails: details,
  };
}

export async function fetchAcademicWorkspace(req, res) {
  const workspace = await AcademicWorkspace.findById(id).lean();
  const classes =
    req.user.role === "teacher" ? await teacherClasses(req.user) : null;
  return res.json(view(req.user, workspace, classes));
}

export function saveAssessments(req, res) {
  return saveWorkspace(req, res, true);
}

export function saveAcademicWorkspace(req, res) {
  return saveWorkspace(req, res, false);
}

async function saveWorkspace(req, res, assessmentsOnly) {
  const { revision, records, changes } = req.body || {};
  if (!Number.isInteger(revision) || revision < 0)
    return res.status(400).json({ message: "Invalid workspace revision." });
  const admin = req.user.role === "admin";
  const classes = admin ? null : await teacherClasses(req.user);
  const active = admin
    ? null
    : await TermConfiguration.findActive().select("name").lean();
  if (
    admin &&
    !(assessmentsOnly ? ["academics"] : ["students", "academics", "subjects"]).every(
      (key) => Array.isArray(records?.[key]) && records[key].every(
        (row) => row && typeof row === "object" && !Array.isArray(row),
      ),
    )
  ) {
    return res
      .status(400)
      .json({ message: "Invalid academic workspace records." });
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const prior = await AcademicWorkspace.findById(id).lean();
    const actualRevision = prior?.revision ?? 0;
    if ((admin && revision !== actualRevision) || (!admin && !prior)) break;
    const priorMarks = new Map((prior?.records.academics || []).map((mark) => [mark.id, mark]));
    if (admin && assessmentsOnly && records.academics.some((row) => {
      const old = priorMarks.get(row.id);
      if (old && JSON.stringify(old) === JSON.stringify(row)) return false;
      const [classMax, examMax] = row.scoring === "workbook-50-50" ? [60, 100] : [40, 60];
      return !row.id || typeof row.name !== "string" ||
        ![row.class, row.term, row.subject].every((value) => typeof value === "string" && value.trim()) ||
        !["Draft", "Submitted", "Finalized"].includes(row.status) ||
        !Number.isFinite(row.assessment) || row.assessment < 0 || row.assessment > classMax ||
        !Number.isFinite(row.exam) || row.exam < 0 || row.exam > examMax;
    })) return res.status(400).json({ message: "Invalid assessment marks." });
    if (admin && assessmentsOnly) {
      for (const mark of records.academics) {
        const previous = priorMarks.get(mark.id);
        if (previous) mark.teacher = previous.teacher;
      }
      const newMarks = records.academics.filter((mark) => !priorMarks.has(mark.id));
      if (newMarks.length) {
        const rooms = await Classroom.find({ name: { $in: [...new Set(newMarks.map((mark) => mark.class))] } })
          .select("name teacherId").lean();
        const teacherIds = rooms.map((room) => room.teacherId).filter(Boolean);
        const teachers = teacherIds.length
          ? await User.find({ _id: { $in: teacherIds }, role: "teacher" }).select("name email").lean()
          : [];
        const names = new Map(teachers.map((teacher) => [
          String(teacher._id),
          prior?.records.students?.find((person) =>
            person.type === "Teacher" && person.email?.toLowerCase() === teacher.email
          )?.name || teacher.name,
        ]));
        const teachersByClass = new Map(rooms.map((room) => [room.name, names.get(String(room.teacherId))]));
        for (const mark of newMarks) {
          mark.teacher = teachersByClass.get(mark.class) || req.user.name;
        }
      }
    }
    const next = admin && assessmentsOnly
      ? {
          ...prior?.records,
          academics: records.academics.filter((row) => !isDemoMark(row)),
        }
      : admin
      ? {
          ...prior?.records,
          ...omitDemo(writable(records)),
          students: [
            ...records.students.filter((row) => !isDemoStudent(row)),
            ...(prior?.records.students || []).filter(
              (row) =>
                isDemoStudent(row) &&
                !records.students.some(
                  (incoming) =>
                    incoming.id === row.id && !isDemoStudent(incoming),
                ),
            ),
          ],
          academics: [
            ...records.academics.filter((row) => !isDemoMark(row)),
            ...(prior?.records.academics || []).filter(
              (row) =>
                isDemoMark(row) &&
                !records.academics.some(
                  (incoming) => incoming.id === row.id && !isDemoMark(incoming),
                ),
            ),
          ],
        }
      : teacherChanges(req.user, prior.records, changes, classes, active?.name);
    if (!next)
      return res
        .status(403)
        .json({ message: "You cannot save those marks or report details." });
    try {
      const updated = await AcademicWorkspace.findOneAndUpdate(
        { _id: id, revision: actualRevision },
        { $set: { records: next }, $inc: { revision: 1 } },
        { new: true, upsert: !prior, setDefaultsOnInsert: false },
      ).lean();
      if (updated) return res.json(view(req.user, updated, classes));
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }
  return res.status(409).json({
    message: "The academic workspace changed. Refresh it before saving again.",
  });
}
