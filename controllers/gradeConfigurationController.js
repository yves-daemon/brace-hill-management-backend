import GradeConfiguration from "../models/GradeConfiguration.js";

const fields = ["scale", "minimums", "floor", "interpretations"];
const pickFields = (body) =>
  Object.fromEntries(
    fields
      .filter((key) => Object.hasOwn(body ?? {}, key))
      .map((key) => [key, body[key]]),
  );

export async function fetchGradeConfigurations(_req, res) {
  return res
    .status(200)
    .json(await GradeConfiguration.find().sort({ scale: 1 }));
}

export async function fetchGradeConfigurationById(req, res) {
  const record = await GradeConfiguration.findById(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  return res.status(200).json(record);
}

export async function createGradeConfiguration(req, res) {
  const record = new GradeConfiguration(pickFields(req.body));
  await record.save();
  return res.status(201).json(record);
}

export async function updateGradeConfiguration(req, res) {
  const record = await GradeConfiguration.findById(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  const changes = pickFields(req.body);
  if (!Object.keys(changes).length)
    return res.status(400).json({ message: "Provide fields to update." });
  record.set(changes);
  await record.save();
  return res.status(200).json(record);
}

export async function deleteGradeConfiguration(req, res) {
  const record = await GradeConfiguration.findByIdAndDelete(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  return res.status(204).end();
}
