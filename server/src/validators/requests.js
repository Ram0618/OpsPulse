const { z } = require('zod');
const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  password: z
    .string()
    .min(8)
    .refine((value) => Buffer.byteLength(value) <= 72),
});
const service = z.strictObject({
  name: z.string().trim().min(1).max(120),
  url: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .refine((value) => {
      const target = URL.parse(value);
      return target && !target.username && !target.password;
    }),
  intervalSeconds: z.number().int().min(60).max(86400).optional(),
});
const id = z.string().regex(/^[a-f0-9]{24}$/i);
module.exports = {
  credentials,
  service,
  update: service.partial().refine((v) => Object.keys(v).length > 0),
  id,
};
module.exports.period = z.strictObject({
  hours: z.coerce
    .number()
    .pipe(z.union([z.literal(1), z.literal(24), z.literal(168)]))
    .default(24),
});
const page = z.coerce.number().int().min(1).max(100000).default(1);
module.exports.history = z.strictObject({ page });
module.exports.incidents = z
  .strictObject({
    page,
    search: z.string().trim().max(120).optional(),
    status: z.enum(['open', 'resolved']).optional(),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to);
