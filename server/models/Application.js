import mongoose from "mongoose";

const applicationSchema = new mongoose.Schema(
  {
    company: { type: String, required: true, trim: true },
    role: { type: String, required: true, trim: true },
    link: { type: String, default: "" },
    jdText: { type: String, default: "" },
    status: {
      type: String,
      enum: ["applied", "interview", "offer", "rejected"],
      default: "applied",
    },
    tailored: {
      fitSummary: String,
      bullets: [String],
      coverLetter: String,
    },
  },
  { timestamps: true }
);

export default mongoose.model("Application", applicationSchema);