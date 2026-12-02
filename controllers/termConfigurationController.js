import mongoose from "mongoose";
import TermConfiguration, { termDateOrder, termDateRange } from "../models/TermConfiguration.js";

const fields = ["name", "start", "end"];
const pickFields = (body) =>
  Object.fromEntries(
    fields
      .filter((key) => Object.hasOwn(body ?? {}, key))
      .map((key) => [key, body[key]]),
  );

function withStatus(record, activeId) {
  return { ...record, isActive: record._id.equals(activeId) };
}

export async function fetchTermConfigurations(_req, res) {
  const dates = termDateRange();
  const terms = await TermConfiguration.find().sort(termDateOrder).lean();
  const active = terms.find(({ start, end }) => start < dates.start.$lt && end >= dates.end.$gte);
  return res.json(terms.map((term) => withStatus(term, active?._id)));
}

export async function fetchTermConfigurationById(req, res) {
  const [record, active] = await Promise.all([
    TermConfiguration.findById(req.params.id).lean(),
    TermConfiguration.findActive().select("_id").lean(),
  ]);
  if (!record) return res.status(404).json({ message: "Record not found." });
  return res.json(withStatus(record, active?._id));
}

export async function createTermConfiguration(req, res) {
  const record = new TermConfiguration(pickFields(req.body));
  await record.save();
  return res.status(201).json(record);
}

export async function updateTermConfiguration(req, res) {
  const record = await TermConfiguration.findById(req.params.id);
  if (!record) return res.status(404).json({ message: "Record not found." });
  const changes = pickFields(req.body);
  if (!Object.keys(changes).length)
    return res.status(400).json({ message: "Provide fields to update." });
  record.set(changes);
  await record.save();
  return res.json(record);
}

export async function deleteTermConfiguration(req, res) {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id))
    return res.status(400).json({ message: "Invalid term ID." });
  const removed = await TermConfiguration.findOneAndDelete({
    _id: id,
    $nor: [termDateRange()],
  });
  if (removed) return res.status(204).end();
  if (await TermConfiguration.exists({ _id: id })) {
    return res.status(409).json({ message: "A term cannot be deleted while its dates include today." });
  }
  return res.status(404).json({ message: "Term not found." });
}
