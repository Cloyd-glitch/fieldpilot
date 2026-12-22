import { z } from 'zod';

export const RoleSchema = z.enum(['owner', 'dispatcher', 'technician']);
export type Role = z.infer<typeof RoleSchema>;

export const BookingStatusSchema = z.enum([
  'draft',
  'booked',
  'assigned',
  'en_route',
  'in_progress',
  'done',
  'cancelled',
]);
export type BookingStatus = z.infer<typeof BookingStatusSchema>;

export const SignupInput = z.object({
  businessName: z.string().trim().min(1).max(120),
  timezone: z.string().trim().min(1).max(80).default('Asia/Manila'),
  email: z.email().max(254),
  password: z.string().min(8).max(128),
});
export type SignupInput = z.infer<typeof SignupInput>;

export const LoginInput = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
  businessId: z.uuid().optional(),
});
export type LoginInput = z.infer<typeof LoginInput>;

export const CreateStaffInput = z.object({
  email: z.email().max(254),
  password: z.string().min(8).max(128),
  role: z.enum(['dispatcher', 'technician']),
});
export type CreateStaffInput = z.infer<typeof CreateStaffInput>;

export const CreateCustomer = z.object({
  name: z.string().trim().min(1).max(160),
  phone: z.string().trim().min(1).max(40).optional(),
  address: z.string().trim().min(1).max(300).optional(),
});
export type CreateCustomer = z.infer<typeof CreateCustomer>;

export const ServiceType = z.enum(['cleaning', 'repair', 'installation']);
export type ServiceType = z.infer<typeof ServiceType>;

export const ServicePricesInput = z.object({
  prices: z.array(z.object({
    serviceType: ServiceType,
    priceCentavos: z.number().int().min(0).max(100_000_000),
  })).min(1).max(3).refine((prices) => new Set(prices.map((p) => p.serviceType)).size === prices.length, {
    message: 'Each service can appear only once',
  }),
});
export type ServicePricesInput = z.infer<typeof ServicePricesInput>;

export const CreateBooking = z
  .object({
    customerId: z.uuid(),
    technicianId: z.uuid().optional(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    serviceType: ServiceType.optional(),
    units: z.number().int().min(1).max(20).optional(),
    serviceAddress: z.string().trim().min(1).max(300).optional(),
  })
  .refine((v) => Date.parse(v.endsAt) > Date.parse(v.startsAt), {
    message: 'endsAt must be after startsAt',
    path: ['endsAt'],
  });
export type CreateBooking = z.infer<typeof CreateBooking>;

export const UpdateBooking = z
  .object({
    technicianId: z.uuid().nullable().optional(),
    startsAt: z.iso.datetime({ offset: true }).optional(),
    endsAt: z.iso.datetime({ offset: true }).optional(),
  })
  .refine(
    (v) => {
      if (v.startsAt !== undefined && v.endsAt !== undefined) {
        return Date.parse(v.endsAt) > Date.parse(v.startsAt);
      }
      return true;
    },
    { message: 'endsAt must be after startsAt', path: ['endsAt'] },
  );
export type UpdateBooking = z.infer<typeof UpdateBooking>;

export const UpdateBookingStatus = z.object({
  status: BookingStatusSchema,
  mutationId: z.uuid().optional(),
  baseVersion: z.number().int().min(1).optional(),
});
export type UpdateBookingStatus = z.infer<typeof UpdateBookingStatus>;

export const SignatureStrokePoint = z.object({
  x: z.number().min(0).max(4000),
  y: z.number().min(0).max(4000),
});

export const UploadSignatureInput = z.object({
  mutationId: z.uuid(),
  width: z.number().positive().max(4000),
  height: z.number().positive().max(4000),
  strokes: z.array(z.array(SignatureStrokePoint).min(1).max(2000)).min(1).max(200),
});
export type UploadSignatureInput = z.infer<typeof UploadSignatureInput>;

export const BookingDraft = z.object({
  intent: z.enum(['new_booking', 'reschedule', 'cancel', 'question', 'other']),
  serviceType: ServiceType.nullable(),
  units: z.number().int().min(1).max(20).nullable(),
  preferredStart: z.iso.datetime({ offset: true }).nullable(),
  address: z.string().max(300).nullable(),
  missing: z.array(z.enum(['service', 'units', 'time', 'address'])),
});
export type BookingDraft = z.infer<typeof BookingDraft>;
