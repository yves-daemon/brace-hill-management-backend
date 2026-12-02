import Subject from "../models/Subject.js";

const fields = ["name", "code", "description", "status"];
const pickFields = (body) =>
  Object.fromEntries(
    fields
      .filter((key) => Object.hasOwn(body ?? {}, key))
      .map((key) => [key, body[key]]),
  );

export async function fetchSubjects(_req, res) {
  return res.status(200).json(await Subject.find().sort({ name: 1 }));
}

export async function fetchSubjectById(req, res) {
  const record = await Subject.findById(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  return res.status(200).json(record);
}

export async function createSubject(req, res) {
  const record = new Subject(pickFields(req.body));
  await record.save();
  return res.status(201).json(record);
}

export async function updateSubject(req, res) {
  const record = await Subject.findById(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  const changes = pickFields(req.body);
  if (!Object.keys(changes).length)
    return res.status(400).json({ message: "Provide fields to update." });
  record.set(changes);
  await record.save();
  return res.status(200).json(record);
}

export async function deleteSubject(req, res) {
  const record = await Subject.findByIdAndDelete(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  return res.status(204).end();
}
