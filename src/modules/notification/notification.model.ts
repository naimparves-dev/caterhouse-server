import { Schema, model } from "mongoose";

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    link: String,
    read: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Notification = model("Notification", notificationSchema);

export const notify = (userId: any, title: string, message: string, link?: string) =>
  Notification.create({ userId, title, message, link }).catch((e) => console.error("notify failed", e));
