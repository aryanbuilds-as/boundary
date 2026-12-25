import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'SCORER_ASSIGNED',
        'SCORER_REVOKED',
        'MATCH_ADMIN_ASSIGNED',
        'MATCH_STARTED',
        'MATCH_COMPLETED',
        'SCHEDULE_CHANGED',
        'TOURNAMENT_UPDATE',
        'ANNOUNCEMENT',
      ],
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 600 },
    link: { type: String, default: null },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const Notification = mongoose.model('Notification', notificationSchema);
