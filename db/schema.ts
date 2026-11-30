import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  afdianUserId: text("afdian_user_id").unique(),
  afdianPrivateId: text("afdian_private_id"),
  displayName: text("display_name").notNull().default("CET通同学"),
  avatarUrl: text("avatar_url"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("sessions_user_idx").on(table.userId), index("sessions_expiry_idx").on(table.expiresAt)]);

export const accountCredentials = sqliteTable("account_credentials", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  emailNormalized: text("email_normalized").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const usernameCredentials = sqliteTable("username_credentials", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  username: text("username").notNull(),
  usernameNormalized: text("username_normalized").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("username_credentials_normalized_uidx").on(table.usernameNormalized)]);

export const wechatFollowers = sqliteTable("wechat_followers", {
  openidHash: text("openid_hash").primaryKey(),
  subscribed: integer("subscribed", { mode: "boolean" }).notNull().default(true),
  followedAt: integer("followed_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const wechatIdentities = sqliteTable("wechat_identities", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  openidHash: text("openid_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("wechat_identities_openid_uidx").on(table.openidHash)]);

export const wechatAuthCodes = sqliteTable("wechat_auth_codes", {
  id: text("id").primaryKey(),
  openidHash: text("openid_hash").notNull(),
  codeHash: text("code_hash").notNull(),
  purpose: text("purpose", { enum: ["login", "recovery"] }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  consumedAt: integer("consumed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("wechat_auth_codes_hash_uidx").on(table.codeHash),
  index("wechat_auth_codes_openid_purpose_idx").on(table.openidHash, table.purpose, table.expiresAt),
]);

export const wechatAuthChallenges = sqliteTable("wechat_auth_challenges", {
  tokenHash: text("token_hash").primaryKey(),
  openidHash: text("openid_hash").notNull(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose", { enum: ["setup"] }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  consumedAt: integer("consumed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  index("wechat_auth_challenges_openid_idx").on(table.openidHash, table.purpose, table.expiresAt),
  index("wechat_auth_challenges_expiry_idx").on(table.expiresAt),
]);

export const memberships = sqliteTable("memberships", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  source: text("source").notNull().default("afdian"),
  orderNo: text("order_no").notNull().unique(),
  planId: text("plan_id").notNull(),
  status: text("status").notNull().default("active"),
  amountFen: integer("amount_fen").notNull(),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("memberships_user_expiry_idx").on(table.userId, table.expiresAt)]);

export const webhookEvents = sqliteTable("webhook_events", {
  externalId: text("external_id").primaryKey(),
  eventType: text("event_type").notNull(),
  payload: text("payload").notNull(),
  processedAt: integer("processed_at", { mode: "timestamp_ms" }).notNull(),
});

export const requestRateLimits = sqliteTable("request_rate_limits", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull().default(1),
  resetAt: integer("reset_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("request_rate_limits_reset_idx").on(table.resetAt)]);

export const activeLearners = sqliteTable("active_learners", {
  visitorId: text("visitor_id").primaryKey(),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("active_learners_seen_idx").on(table.lastSeenAt)]);

export const materials = sqliteTable("materials", {
  id: text("id").primaryKey(),
  exam: text("exam", { enum: ["CET-4", "CET-6"] }).notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  year: integer("year"),
  format: text("format").notNull(),
  sourcePath: text("source_path").notNull(),
  r2Key: text("r2_key"),
  previewPath: text("preview_path"),
  sizeBytes: integer("size_bytes").notNull().default(0),
  questionCount: integer("question_count").notNull().default(0),
  accessLevel: text("access_level", { enum: ["preview", "member"] }).notNull().default("member"),
  status: text("status", { enum: ["indexed", "uploaded", "published"] }).notNull().default("indexed"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  index("materials_exam_category_idx").on(table.exam, table.category),
  index("materials_status_idx").on(table.status),
]);

export const papers = sqliteTable("papers", {
  id: text("id").primaryKey(),
  materialId: text("material_id").references(() => materials.id, { onDelete: "set null" }),
  answerMaterialId: text("answer_material_id").references(() => materials.id, { onDelete: "set null" }),
  exam: text("exam", { enum: ["CET-4", "CET-6"] }).notNull(),
  year: integer("year").notNull(),
  month: integer("month"),
  setNumber: integer("set_number").notNull().default(1),
  title: text("title").notNull(),
  paperType: text("paper_type", { enum: ["真题", "模拟", "押题", "专项"] }).notNull(),
  questionCount: integer("question_count").notNull().default(0),
  status: text("status", { enum: ["extracting", "review", "published"] }).notNull().default("extracting"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("papers_exam_year_month_set_uidx").on(table.exam, table.year, table.month, table.setNumber, table.paperType),
  index("papers_exam_status_idx").on(table.exam, table.status, table.year),
]);

export const questionSets = sqliteTable("question_sets", {
  id: text("id").primaryKey(),
  materialId: text("material_id").references(() => materials.id, { onDelete: "set null" }),
  paperId: text("paper_id").references(() => papers.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  section: text("section").notNull(),
  sectionType: text("section_type", { enum: ["listening", "cloze", "matching", "reading", "translation", "writing"] }).notNull().default("listening"),
  directions: text("directions").notNull().default(""),
  passageText: text("passage_text").notNull().default(""),
  wordBankJson: text("word_bank_json").notNull().default("[]"),
  audioMaterialId: text("audio_material_id").references(() => materials.id, { onDelete: "set null" }),
  position: integer("position").notNull().default(1),
  exam: text("exam", { enum: ["CET-4", "CET-6"] }).notNull(),
  year: integer("year"),
  paperType: text("paper_type", { enum: ["真题", "模拟", "押题", "专项"] }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  index("question_sets_exam_section_idx").on(table.exam, table.sectionType, table.year),
  index("question_sets_paper_position_idx").on(table.paperId, table.position),
]);

export const questions = sqliteTable("questions", {
  id: text("id").primaryKey(),
  setId: text("set_id").notNull().references(() => questionSets.id, { onDelete: "cascade" }),
  type: text("type", { enum: ["single", "multiple", "blank", "matching", "translation", "writing"] }).notNull().default("single"),
  answerMode: text("answer_mode", { enum: ["choice", "text", "self-check"] }).notNull().default("choice"),
  stem: text("stem").notNull(),
  answer: text("answer").notNull(),
  explanation: text("explanation").notNull().default(""),
  difficulty: integer("difficulty").notNull().default(2),
  maxScore: integer("max_score").notNull().default(1),
  position: integer("position").notNull(),
  sourcePage: integer("source_page"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("questions_set_position_uidx").on(table.setId, table.position),
  index("questions_set_idx").on(table.setId),
]);

export const questionOptions = sqliteTable("question_options", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  questionId: text("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  content: text("content").notNull(),
  position: integer("position").notNull(),
}, (table) => [uniqueIndex("question_options_question_label_uidx").on(table.questionId, table.label)]);

export const userAnswers = sqliteTable("user_answers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  questionId: text("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
  answer: text("answer").notNull(),
  isCorrect: integer("is_correct", { mode: "boolean" }).notNull(),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  answeredAt: integer("answered_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  index("user_answers_user_date_idx").on(table.userId, table.answeredAt),
  index("user_answers_question_idx").on(table.questionId),
]);

export const favorites = sqliteTable("favorites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  targetType: text("target_type", { enum: ["question", "material", "word"] }).notNull(),
  targetId: text("target_id").notNull(),
  title: text("title").notNull().default(""),
  subtitle: text("subtitle").notNull().default(""),
  detail: text("detail").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  uniqueIndex("favorites_user_target_uidx").on(table.userId, table.targetType, table.targetId),
  index("favorites_user_type_idx").on(table.userId, table.targetType),
]);

export const wrongbook = sqliteTable("wrongbook", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  questionId: text("question_id").notNull().references(() => questions.id, { onDelete: "cascade" }),
  wrongCount: integer("wrong_count").notNull().default(1),
  correctStreak: integer("correct_streak").notNull().default(0),
  lastAnswer: text("last_answer").notNull(),
  nextReviewAt: integer("next_review_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.questionId] }),
  index("wrongbook_user_review_idx").on(table.userId, table.nextReviewAt),
]);

export const vocabulary = sqliteTable("vocabulary", {
  id: text("id").primaryKey(),
  exam: text("exam", { enum: ["CET-4", "CET-6"] }).notNull(),
  word: text("word").notNull(),
  phonetic: text("phonetic").notNull().default(""),
  meaning: text("meaning").notNull(),
  example: text("example").notNull().default(""),
  frequency: integer("frequency").notNull().default(0),
  sourceMaterialId: text("source_material_id").references(() => materials.id, { onDelete: "set null" }),
}, (table) => [uniqueIndex("vocabulary_exam_word_uidx").on(table.exam, table.word)]);

export const wordProgress = sqliteTable("word_progress", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  wordId: text("word_id").notNull().references(() => vocabulary.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["new", "learning", "mastered"] }).notNull().default("new"),
  mastery: integer("mastery").notNull().default(0),
  reviewCount: integer("review_count").notNull().default(0),
  wrongCount: integer("wrong_count").notNull().default(0),
  nextReviewAt: integer("next_review_at", { mode: "timestamp_ms" }).notNull(),
  lastReviewedAt: integer("last_reviewed_at", { mode: "timestamp_ms" }),
}, (table) => [
  primaryKey({ columns: [table.userId, table.wordId] }),
  index("word_progress_user_review_idx").on(table.userId, table.nextReviewAt),
]);

export const userStudySettings = sqliteTable("user_study_settings", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  exam: text("exam", { enum: ["CET-4", "CET-6"] }).notNull().default("CET-4"),
  questionTarget: integer("question_target").notNull().default(30),
  wordTarget: integer("word_target").notNull().default(20),
  distributionJson: text("distribution_json").notNull().default('{"listening":5,"cloze":5,"matching":5,"reading":10,"translation":2,"writing":3}'),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

export const dailyPlans = sqliteTable("daily_plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  planDate: text("plan_date").notNull(),
  questionTarget: integer("question_target").notNull().default(30),
  wordTarget: integer("word_target").notNull().default(20),
  questionDone: integer("question_done").notNull().default(0),
  wordDone: integer("word_done").notNull().default(0),
  wordKnown: integer("word_known").notNull().default(0),
  wordAgain: integer("word_again").notNull().default(0),
  wordSessionFinished: integer("word_session_finished", { mode: "boolean" }).notNull().default(false),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [uniqueIndex("daily_plans_user_date_uidx").on(table.userId, table.planDate)]);

export const dailyPlanItems = sqliteTable("daily_plan_items", {
  planId: integer("plan_id").notNull().references(() => dailyPlans.id, { onDelete: "cascade" }),
  sectionType: text("section_type", { enum: ["listening", "cloze", "matching", "reading", "translation", "writing"] }).notNull(),
  target: integer("target").notNull().default(0),
  done: integer("done").notNull().default(0),
  correct: integer("correct").notNull().default(0),
}, (table) => [primaryKey({ columns: [table.planId, table.sectionType] })]);

export const ingestionJobs = sqliteTable("ingestion_jobs", {
  materialId: text("material_id").primaryKey().references(() => materials.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["question", "answer", "audio", "reference", "vocabulary"] }).notNull().default("reference"),
  extractionMethod: text("extraction_method", { enum: ["text", "ocr", "mixed", "none"] }).notNull().default("none"),
  status: text("status", { enum: ["queued", "extracting", "parsed", "review", "published", "failed"] }).notNull().default("queued"),
  pageCount: integer("page_count").notNull().default(0),
  extractedPageCount: integer("extracted_page_count").notNull().default(0),
  questionCount: integer("question_count").notNull().default(0),
  artifactKey: text("artifact_key"),
  errorMessage: text("error_message"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("ingestion_jobs_status_idx").on(table.status, table.role)]);

export const wallMessages = sqliteTable("wall_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  requestId: text("request_id").notNull().unique(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  color: text("color").notNull(),
  category: text("category").notNull(),
  adminHidden: integer("admin_hidden", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("wall_messages_created_idx").on(table.createdAt, table.id)]);

export const wallReactions = sqliteTable("wall_reactions", {
  messageId: integer("message_id").notNull().references(() => wallMessages.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, (table) => [primaryKey({ columns: [table.messageId, table.userId] })]);

export const wallReports = sqliteTable("wall_reports", {
  messageId: integer("message_id").notNull().references(() => wallMessages.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  reviewed: integer("reviewed", { mode: "boolean" }).notNull().default(false),
}, (table) => [primaryKey({ columns: [table.messageId, table.userId] })]);

export const studyEvents = sqliteTable("study_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  eventType: text("event_type", { enum: ["question", "word", "material"] }).notNull(),
  amount: integer("amount").notNull().default(1),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  eventDate: text("event_date").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
}, (table) => [index("study_events_user_date_idx").on(table.userId, table.eventDate)]);
