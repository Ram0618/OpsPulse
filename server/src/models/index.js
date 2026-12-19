const { Schema, model, models } = require('mongoose');

const owner = { type: Schema.Types.ObjectId, ref: 'User', required: true };
const service = { type: Schema.Types.ObjectId, ref: 'Service', required: true };
const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
});

const serviceSchema = new Schema(
  {
    owner,
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    endpointRevision: Number,
    intervalSeconds: { type: Number, default: 60, min: 60 },
    nextDue: { type: Date, default: Date.now },
    leaseUntil: Date,
    leaseToken: { type: String, select: false },
  },
  { timestamps: true },
);
serviceSchema.index({ nextDue: 1, leaseUntil: 1 });
serviceSchema.index({ owner: 1, createdAt: -1 });

const checkSchema = new Schema({
  owner,
  service,
  url: String,
  endpointRevision: Number,
  checkedAt: { type: Date, required: true },
  healthy: { type: Boolean, default: null },
  httpStatus: Number,
  failureReason: String,
  latencyMs: { type: Number, required: true, min: 0 },
});
checkSchema.index({ owner: 1, service: 1, checkedAt: -1 });

checkSchema.index({ owner: 1, checkedAt: -1 });

const incidentSchema = new Schema({
  owner,
  service,
  url: String,
  closureReason: String,
  failureReason: String,
  openedAt: { type: Date, required: true },
  resolvedAt: { type: Date, default: null },
});
incidentSchema.index(
  { service: 1 },
  { unique: true, partialFilterExpression: { resolvedAt: null } },
);
incidentSchema.index({ owner: 1, service: 1, openedAt: -1 });

module.exports = {
  User: models.User || model('User', userSchema),
  Service: models.Service || model('Service', serviceSchema),
  Check: models.Check || model('Check', checkSchema),
  Incident: models.Incident || model('Incident', incidentSchema),
};
