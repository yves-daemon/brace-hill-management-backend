import mongoose from "mongoose";
const schema = new mongoose.Schema({
  _id: String,
  revision: { type: Number, required: true },
  records: { type: mongoose.Schema.Types.Mixed, required: true },
});
export default mongoose.model("AcademicWorkspace", schema);
