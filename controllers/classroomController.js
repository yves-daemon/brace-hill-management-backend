import Classroom from "../models/Classroom.js";
import User from "../models/User.js";
import Subject from "../models/Subject.js";
import { defaultClassroomNames } from "../helpers/defaultClassrooms.js";

const fields = ["name", "year", "capacity", "teacherId", "subjectIds"];
const pickFields = (body) =>
  Object.fromEntries(
    fields
      .filter((key) => Object.hasOwn(body ?? {}, key))
      .map((key) => [key, body[key]]),
  );

async function validSubjects(record) {
  if (!record.isModified("subjectIds") || !record.subjectIds?.length)
    return true;
  const ids = new Set(record.subjectIds.map(String));
  return (
    ids.size === record.subjectIds.length &&
    (await Subject.countDocuments({ _id: { $in: [...ids] } })) === ids.size
  );
}

export async function fetchClassrooms(req, res) {
  const filter = req.user.role === "teacher" ? { teacherId: req.user._id } : {};
  const classrooms = await Classroom.find(filter).sort({ name: 1 });
  const order = new Map(
    defaultClassroomNames.map((name, index) => [name, index]),
  );
  return res
    .status(200)
    .json(
      classrooms.sort(
        (left, right) =>
          (order.get(left.name) ?? Infinity) -
          (order.get(right.name) ?? Infinity),
      ),
    );
}

export async function fetchClassroomById(req, res) {
  const record = await Classroom.findById(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  return res.status(200).json(record);
}

export async function createClassroom(req, res) {
  const record = new Classroom(pickFields(req.body));
  await record.validate();
  if (!(await validSubjects(record)))
    return res
      .status(400)
      .json({ message: "Select valid, distinct subjects." });
  if (
    record.teacherId &&
    !(await User.exists({
      _id: record.teacherId,
      role: "teacher",
      isBlocked: { $ne: true },
    }))
  ) {
    return res
      .status(400)
      .json({ message: "Select an available teacher account." });
  }
  await record.save();
  return res.status(201).json(record);
}

export async function updateClassroom(req, res) {
  const record = await Classroom.findById(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  const changes = pickFields(req.body);
  if (!Object.keys(changes).length)
    return res.status(400).json({ message: "Provide fields to update." });
  record.set(changes);
  await record.validate();
  if (!(await validSubjects(record)))
    return res
      .status(400)
      .json({ message: "Select valid, distinct subjects." });
  if (
    record.teacherId &&
    !(await User.exists({
      _id: record.teacherId,
      role: "teacher",
      isBlocked: { $ne: true },
    }))
  ) {
    return res
      .status(400)
      .json({ message: "Select an available teacher account." });
  }
  await record.save();
  return res.status(200).json(record);
}

export async function deleteClassroom(req, res) {
  const record = await Classroom.findByIdAndDelete(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  return res.status(204).end();
}
