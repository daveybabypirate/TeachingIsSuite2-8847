import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

// ─── better-auth required tables ─────────────────────────────────────────────
// NOTE: Use integer timestamp mode for better-auth tables — better-auth passes
// Date objects and D1 rejects Date objects in text columns.

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  name: text("name").notNull(),
  image: text("image"),
  role: text("role").$type<"teacher" | "student">().notNull().default("teacher"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  expiresAt: integer("expires_at", { mode: "timestamp" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

// ─── app tables ───────────────────────────────────────────────────────────────

export const classrooms = sqliteTable("classrooms", {
  id: text("id").primaryKey(),
  teacherId: text("teacher_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  subject: text("subject"),
  grade: text("grade"),
  joinCode: text("join_code").unique(), // 8-char unique code for student invite links
  createdAt: text("created_at").notNull(),
});

export const classroomEnrollments = sqliteTable("classroom_enrollments", {
  id: text("id").primaryKey(),
  classroomId: text("classroom_id").notNull().references(() => classrooms.id, { onDelete: "cascade" }),
  studentId: text("student_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: text("created_at").notNull(),
});

export const students = sqliteTable("students", {
  id: text("id").primaryKey(),
  classroomId: text("classroom_id")
    .notNull()
    .references(() => classrooms.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  email: text("email"),
  createdAt: text("created_at").notNull(),
});

export const lessons = sqliteTable("lessons", {
  id: text("id").primaryKey(),
  teacherId: text("teacher_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  classroomId: text("classroom_id").references(() => classrooms.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  subject: text("subject"),
  grade: text("grade"),
  objectives: text("objectives"),
  content: text("content"),
  standards: text("standards"),
  status: text("status").$type<"draft" | "published" | "archived">().notNull().default("draft"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const assignments = sqliteTable("assignments", {
  id: text("id").primaryKey(),
  teacherId: text("teacher_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  classroomId: text("classroom_id").references(() => classrooms.id, { onDelete: "set null" }),
  lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  description: text("description"),
  question: text("question"),
  answerKey: text("answer_key"),
  rubric: text("rubric"),
  standards: text("standards"),
  type: text("type").$type<"quiz" | "essay" | "short-answer" | "project">().notNull().default("short-answer"),
  dueDate: text("due_date"),
  status: text("status").$type<"draft" | "active" | "closed">().notNull().default("draft"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const gradedResponses = sqliteTable("graded_responses", {
  id: text("id").primaryKey(),
  assignmentId: text("assignment_id").notNull().references(() => assignments.id, { onDelete: "cascade" }),
  studentId: text("student_id").references(() => students.id, { onDelete: "set null" }),
  // userId: links to authenticated user (for student portal submissions)
  userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
  studentName: text("student_name"),
  responseText: text("response_text"),
  score: integer("score"),
  maxScore: integer("max_score"),
  letterGrade: text("letter_grade"),
  feedback: text("feedback"),
  strengths: text("strengths", { mode: "json" }).$type<string[]>(),
  weaknesses: text("weaknesses", { mode: "json" }).$type<string[]>(),
  missingConcepts: text("missing_concepts", { mode: "json" }).$type<string[]>(),
  aiGraded: integer("ai_graded", { mode: "boolean" }).notNull().default(false),
  status: text("status").$type<"pending" | "graded" | "needs_review">().notNull().default("graded"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
