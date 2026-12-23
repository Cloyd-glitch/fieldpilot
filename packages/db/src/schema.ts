import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  doublePrecision,
  timestamp,
  unique,
  primaryKey,
  foreignKey,
} from 'drizzle-orm/pg-core';

export const role = pgEnum('role', ['owner', 'dispatcher', 'technician']);
export const bookingStatus = pgEnum('booking_status', [
  'draft',
  'booked',
  'assigned',
  'en_route',
  'in_progress',
  'done',
  'cancelled',
]);
export const attachmentKind = pgEnum('attachment_kind', ['photo', 'signature']);

export const businesses = pgTable('businesses', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  timezone: text('timezone').notNull().default('Asia/Manila'),
  brandLogoUrl: text('brand_logo_url'),
  brandColor: text('brand_color'),
  planId: text('plan_id').notNull().default('free').references(() => plans.id),
});

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
});

export const memberships = pgTable(
  'memberships',
  {
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    role: role('role').notNull(),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.userId] })],
);

export const customers = pgTable(
  'customers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id),
    name: text('name').notNull(),
    phone: text('phone'),
    address: text('address'),
  },
  (t) => [unique('customers_business_id_uq').on(t.businessId, t.id)],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id),
    customerId: uuid('customer_id').notNull(),
    technicianId: uuid('technician_id'),
    status: bookingStatus('status').notNull().default('draft'),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    version: integer('version').notNull().default(1),
    serviceType: text('service_type', { enum: ['cleaning', 'repair', 'installation'] }),
    units: integer('units'),
    serviceAddress: text('service_address'),
  },
  (t) => [
    unique('bookings_business_id_uq').on(t.businessId, t.id),
    foreignKey({
      name: 'bookings_customer_fk',
      columns: [t.businessId, t.customerId],
      foreignColumns: [customers.businessId, customers.id],
    }),
    foreignKey({
      name: 'bookings_technician_fk',
      columns: [t.businessId, t.technicianId],
      foreignColumns: [memberships.businessId, memberships.userId],
    }),
  ],
);

export const processedMutations = pgTable(
  'processed_mutations',
  {
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id),
    mutationId: uuid('mutation_id').notNull(),
  },
  (t) => [primaryKey({ columns: [t.businessId, t.mutationId] })],
);

export const bookingAttachments = pgTable(
  'booking_attachments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id),
    bookingId: uuid('booking_id').notNull(),
    technicianId: uuid('technician_id').notNull(),
    mutationId: uuid('mutation_id').notNull(),
    kind: attachmentKind('kind').notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('booking_attachments_business_mutation_uq').on(t.businessId, t.mutationId),
    foreignKey({
      name: 'booking_attachments_booking_fk',
      columns: [t.businessId, t.bookingId],
      foreignColumns: [bookings.businessId, bookings.id],
    }),
    foreignKey({
      name: 'booking_attachments_technician_fk',
      columns: [t.businessId, t.technicianId],
      foreignColumns: [memberships.businessId, memberships.userId],
    }),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    businessId: uuid('business_id')
      .notNull()
      .references(() => businesses.id),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'sessions_membership_fk',
      columns: [t.businessId, t.userId],
      foreignColumns: [memberships.businessId, memberships.userId],
    }),
  ],
);

// Like sessions, links are looked up by a secret hash before a tenant is known.
export const trackingLinks = pgTable('tracking_links', {
  bookingId: uuid('booking_id').primaryKey(),
  businessId: uuid('business_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
}, (t) => [foreignKey({
  name: 'tracking_links_booking_fk',
  columns: [t.businessId, t.bookingId],
  foreignColumns: [bookings.businessId, bookings.id],
})]);

export const bookingLocations = pgTable('booking_locations', {
  bookingId: uuid('booking_id').primaryKey(),
  businessId: uuid('business_id').notNull(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [foreignKey({
  name: 'booking_locations_booking_fk',
  columns: [t.businessId, t.bookingId],
  foreignColumns: [bookings.businessId, bookings.id],
})]);

export const aiUsage = pgTable('ai_usage', {
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  month: text('month').notNull(),
  count: integer('count').notNull().default(0),
}, (t) => [primaryKey({ columns: [t.businessId, t.month] })]);

export const servicePrices = pgTable('service_prices', {
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  serviceType: text('service_type', { enum: ['cleaning', 'repair', 'installation'] }).notNull(),
  priceCentavos: integer('price_centavos').notNull(),
}, (t) => [primaryKey({ columns: [t.businessId, t.serviceType] })]);

// Plans are public configuration. Only the free plan is seeded by the migration.
export const plans = pgTable('plans', {
  id: text('id').primaryKey(),
  technicianLimit: integer('technician_limit').notNull(),
  monthlyAiLimit: integer('monthly_ai_limit').notNull(),
});

export const financeDocuments = pgTable('finance_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  customerId: uuid('customer_id').notNull(),
  kind: text('kind', { enum: ['quote', 'invoice'] }).notNull(),
  status: text('status', { enum: ['draft', 'sent', 'paid', 'void'] }).notNull().default('draft'),
  lines: text('lines').notNull(),
  discountBps: integer('discount_bps').notNull().default(0),
  totalCentavos: integer('total_centavos').notNull(),
  currency: text('currency').notNull().default('php'),
  dueDate: text('due_date'),
  paymentIntentId: text('payment_intent_id').unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  unique('finance_documents_business_id_uq').on(t.businessId, t.id),
  foreignKey({ name: 'finance_documents_customer_fk', columns: [t.businessId, t.customerId],
    foreignColumns: [customers.businessId, customers.id] }),
]);

export const paymentEvents = pgTable('payment_events', {
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  eventId: text('event_id').notNull(),
  invoiceId: uuid('invoice_id').notNull(),
}, (t) => [
  primaryKey({ columns: [t.businessId, t.eventId] }),
  foreignKey({ name: 'payment_events_document_fk', columns: [t.businessId, t.invoiceId],
    foreignColumns: [financeDocuments.businessId, financeDocuments.id] }),
]);

export const notificationJobs = pgTable('notification_jobs', {
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  key: text('key').notNull(),
  kind: text('kind', { enum: ['reminder', 'overdue'] }).notNull(),
  subjectId: uuid('subject_id').notNull(),
  version: integer('version').notNull().default(0),
  dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
  state: text('state', { enum: ['pending', 'sending', 'sent', 'skipped'] }).notNull().default('pending'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
}, (t) => [primaryKey({ columns: [t.businessId, t.key] })]);

export const notificationSettings = pgTable('notification_settings', {
  businessId: uuid('business_id').primaryKey().references(() => businesses.id),
  telegramChatId: text('telegram_chat_id').notNull(),
});

export const apiKeys = pgTable('api_keys', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  name: text('name').notNull(),
  keyHash: text('key_hash').notNull().unique(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  windowStart: integer('window_start').notNull().default(0),
  requestCount: integer('request_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const webhookSubscriptions = pgTable('webhook_subscriptions', {
  businessId: uuid('business_id').primaryKey().references(() => businesses.id),
  url: text('url').notNull(),
  encryptedSecret: text('encrypted_secret').notNull(),
});
export const webhookDeliveries = pgTable('webhook_deliveries', {
  id: uuid('id').primaryKey().defaultRandom(),
  businessId: uuid('business_id').notNull().references(() => businesses.id),
  url: text('url').notNull(),
  encryptedSecret: text('encrypted_secret').notNull(),
  payload: text('payload').notNull(),
  attempts: integer('attempts').notNull().default(0),
  state: text('state', { enum: ['pending', 'sent', 'failed'] }).notNull().default('pending'),
  nextAttempt: timestamp('next_attempt', { withTimezone: true }).notNull().defaultNow(),
});
