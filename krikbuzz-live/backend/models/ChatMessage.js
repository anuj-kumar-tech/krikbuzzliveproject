const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    matchId: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 500,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

chatMessageSchema.index({ matchId: 1, timestamp: -1 });

chatMessageSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    _id: this._id.toString(),
    matchId: this.matchId,
    userId: this.userId.toString(),
    userName: this.userName,
    text: this.text,
    timestamp: this.timestamp instanceof Date ? this.timestamp.toISOString() : this.timestamp,
  };
};

const ChatMessage = mongoose.model('ChatMessage', chatMessageSchema);

module.exports = ChatMessage;
