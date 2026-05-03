import { Hono } from "hono";
import { cors } from "hono/cors";
import { drizzle } from "drizzle-orm/d1";
import { eq, and, desc, inArray } from "drizzle-orm";
import { z } from "zod";
import { generateText } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import {
  user as userTable,
  classrooms,
  classroomEnrollments,
  students,
  lessons,
  assignments,
  gradedResponses,
} from "./database/schema";
import { makeAuth } from "./auth";

type Env = {
  DB: D1Database;
  BETTER_AUTH_SECRET: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  AI_GATEWAY_BASE_URL?: string;
  AI_GATEWAY_API_KEY?: string;
};

type Variables = {
  userId: string;
  userRole: "teacher" | "student";
};

const app = new Hono<{ Bindings: Env; Variables: Variables }>().basePath("api");

app.use(
  cors({
    origin: (origin) => origin || "*",
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "Cookie"],
    credentials: true,
  })
);

// ─── helpers ─────────────────────────────────────────────────────────────────

const db = (c: { env: Env }) => drizzle(c.env.DB);

const getAuth = (c: { env: Env; req: { raw: Request } }) =>
  makeAuth(
    db(c),
    c.env.BETTER_AUTH_SECRET || "dev-secret-change-me",
    new URL(c.req.raw.url).origin
  );

const ok = <T>(data: T) => ({ data, error: null });
const err = (message: string) => ({ data: null, error: message });

function uid() { return crypto.randomUUID(); }
function now() { return new Date().toISOString(); }

function randomCode(len = 8) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < len; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

// ─── auth middleware ──────────────────────────────────────────────────────────

async function requireAuth(c: any, next: () => Promise<void>) {
  try {
    const auth = getAuth(c);
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session?.user) {
      return c.json(err("Unauthorized"), 401);
    }
    c.set("userId", session.user.id);
    c.set("userRole", (session.user as any).role ?? "teacher");
    await next();
  } catch {
    return c.json(err("Unauthorized"), 401);
  }
}

// ─── better-auth routes (ALL /api/auth/* handled here) ───────────────────────

app.all("/auth/*", async (c) => {
  const auth = getAuth(c);
  return auth.handler(c.req.raw);
});

// ─── ping ────────────────────────────────────────────────────────────────────

app.get("/ping", (c) => c.json({ message: `Pong! ${Date.now()}` }));

// ─── session (who am I) ──────────────────────────────────────────────────────

app.get("/me", async (c) => {
  try {
    const auth = getAuth(c);
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session?.user) return c.json(ok(null));
    return c.json(ok({
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      image: session.user.image ?? null,
      role: (session.user as any).role ?? "teacher",
    }));
  } catch {
    return c.json(ok(null));
  }
});

// ─── join classroom via code (public — resolves code to classroom info) ───────

app.get("/join/:code", async (c) => {
  const code = c.req.param("code").toUpperCase();
  const [classroom] = await db(c)
    .select({ id: classrooms.id, name: classrooms.name, subject: classrooms.subject, grade: classrooms.grade })
    .from(classrooms)
    .where(eq(classrooms.joinCode, code));
  if (!classroom) return c.json(err("Invalid join code"), 404);
  return c.json(ok({ classroom, code }));
});

// ─── classrooms ──────────────────────────────────────────────────────────────

const CreateClassroomSchema = z.object({
  name: z.string().min(1),
  subject: z.string().optional(),
  grade: z.string().optional(),
});

app.get("/classrooms", requireAuth, async (c) => {
  const userId = c.get("userId");
  const role = c.get("userRole");

  if (role === "student") {
    // Students see classrooms they're enrolled in
    const enrollments = await db(c)
      .select({ classroomId: classroomEnrollments.classroomId })
      .from(classroomEnrollments)
      .where(eq(classroomEnrollments.studentId, userId));
    const ids = enrollments.map((e) => e.classroomId);
    if (ids.length === 0) return c.json(ok([]));
    const rows = await db(c)
      .select()
      .from(classrooms)
      .where(and(...ids.map((id) => eq(classrooms.id, id))));
    return c.json(ok(rows));
  }

  // Teachers see their own classrooms
  const rows = await db(c)
    .select()
    .from(classrooms)
    .where(eq(classrooms.teacherId, userId))
    .orderBy(desc(classrooms.createdAt));
  return c.json(ok(rows));
});

app.post("/classrooms", requireAuth, async (c) => {
  const userId = c.get("userId");
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);

  const body = await c.req.json().catch(() => null);
  const parsed = CreateClassroomSchema.safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);

  const row = {
    id: uid(),
    teacherId: userId,
    name: parsed.data.name,
    subject: parsed.data.subject ?? null,
    grade: parsed.data.grade ?? null,
    joinCode: randomCode(8),
    createdAt: now(),
  };
  await db(c).insert(classrooms).values(row);
  return c.json(ok(row), 201);
});

app.get("/classrooms/:id", requireAuth, async (c) => {
  const [row] = await db(c)
    .select()
    .from(classrooms)
    .where(eq(classrooms.id, c.req.param("id")));
  if (!row) return c.json(err("Not found"), 404);
  // Only teacher who owns it or enrolled students can view
  const userId = c.get("userId");
  const role = c.get("userRole");
  if (role === "teacher" && row.teacherId !== userId) return c.json(err("Forbidden"), 403);
  return c.json(ok(row));
});

app.delete("/classrooms/:id", requireAuth, async (c) => {
  const userId = c.get("userId");
  const [row] = await db(c).select().from(classrooms).where(eq(classrooms.id, c.req.param("id")));
  if (!row) return c.json(err("Not found"), 404);
  if (row.teacherId !== userId) return c.json(err("Forbidden"), 403);
  await db(c).delete(classrooms).where(eq(classrooms.id, c.req.param("id")));
  return c.json(ok({ deleted: true }));
});

// ─── get/refresh join code ────────────────────────────────────────────────────

app.post("/classrooms/:id/join-code", requireAuth, async (c) => {
  const userId = c.get("userId");
  const [row] = await db(c).select().from(classrooms).where(eq(classrooms.id, c.req.param("id")));
  if (!row) return c.json(err("Not found"), 404);
  if (row.teacherId !== userId) return c.json(err("Forbidden"), 403);
  const code = row.joinCode ?? randomCode(8);
  if (!row.joinCode) {
    await db(c).update(classrooms).set({ joinCode: code }).where(eq(classrooms.id, row.id));
  }
  return c.json(ok({ code, url: `/join/${code}` }));
});

// Teacher can regenerate a new code
app.patch("/classrooms/:id/join-code", requireAuth, async (c) => {
  const userId = c.get("userId");
  const [row] = await db(c).select().from(classrooms).where(eq(classrooms.id, c.req.param("id")));
  if (!row) return c.json(err("Not found"), 404);
  if (row.teacherId !== userId) return c.json(err("Forbidden"), 403);
  const code = randomCode(8);
  await db(c).update(classrooms).set({ joinCode: code }).where(eq(classrooms.id, row.id));
  return c.json(ok({ code, url: `/join/${code}` }));
});

// ─── enroll student via code (after auth) ────────────────────────────────────

app.post("/join/:code/enroll", requireAuth, async (c) => {
  const userId = c.get("userId");
  const code = c.req.param("code").toUpperCase();
  const [classroom] = await db(c).select().from(classrooms).where(eq(classrooms.joinCode, code));
  if (!classroom) return c.json(err("Invalid join code"), 404);

  // Check not already enrolled
  const [existing] = await db(c)
    .select()
    .from(classroomEnrollments)
    .where(and(eq(classroomEnrollments.classroomId, classroom.id), eq(classroomEnrollments.studentId, userId)));
  if (existing) return c.json(ok({ enrolled: true, classroom }));

  const row = { id: uid(), classroomId: classroom.id, studentId: userId, createdAt: now() };
  await db(c).insert(classroomEnrollments).values(row);
  return c.json(ok({ enrolled: true, classroom }), 201);
});

// ─── students ────────────────────────────────────────────────────────────────

const CreateStudentSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional(),
});

app.get("/classrooms/:id/students", requireAuth, async (c) => {
  const rows = await db(c)
    .select()
    .from(students)
    .where(eq(students.classroomId, c.req.param("id")))
    .orderBy(students.name);
  return c.json(ok(rows));
});

app.post("/classrooms/:id/students", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  const body = await c.req.json().catch(() => null);
  const parsed = CreateStudentSchema.safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);
  const row = {
    id: uid(),
    classroomId: c.req.param("id"),
    name: parsed.data.name,
    email: parsed.data.email ?? null,
    createdAt: now(),
  };
  await db(c).insert(students).values(row);
  return c.json(ok(row), 201);
});

app.delete("/classrooms/:id/students/:studentId", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  await db(c)
    .delete(students)
    .where(and(eq(students.classroomId, c.req.param("id")), eq(students.id, c.req.param("studentId"))));
  return c.json(ok({ deleted: true }));
});

// ─── lessons ─────────────────────────────────────────────────────────────────

const CreateLessonSchema = z.object({
  classroomId: z.string().optional(),
  title: z.string().min(1),
  subject: z.string().optional(),
  grade: z.string().optional(),
  objectives: z.string().optional(),
  content: z.string().optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
});

const UpdateLessonSchema = CreateLessonSchema.partial();

app.get("/lessons", requireAuth, async (c) => {
  const userId = c.get("userId");
  const classroomId = c.req.query("classroomId");
  let q = db(c).select().from(lessons);
  const conditions = [eq(lessons.teacherId, userId)];
  if (classroomId) conditions.push(eq(lessons.classroomId, classroomId));
  const rows = await q.where(and(...conditions)).orderBy(desc(lessons.updatedAt));
  return c.json(ok(rows));
});

app.post("/lessons", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  const body = await c.req.json().catch(() => null);
  const parsed = CreateLessonSchema.safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);
  const t = now();
  const row = {
    id: uid(),
    teacherId: c.get("userId"),
    classroomId: parsed.data.classroomId ?? null,
    title: parsed.data.title,
    subject: parsed.data.subject ?? null,
    grade: parsed.data.grade ?? null,
    objectives: parsed.data.objectives ?? null,
    content: parsed.data.content ?? null,
    status: (parsed.data.status ?? "draft") as "draft" | "published" | "archived",
    createdAt: t,
    updatedAt: t,
  };
  await db(c).insert(lessons).values(row);
  return c.json(ok(row), 201);
});

app.get("/lessons/:id", requireAuth, async (c) => {
  const [row] = await db(c).select().from(lessons).where(eq(lessons.id, c.req.param("id")));
  if (!row) return c.json(err("Not found"), 404);
  return c.json(ok(row));
});

app.patch("/lessons/:id", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  const body = await c.req.json().catch(() => null);
  const parsed = UpdateLessonSchema.safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);
  await db(c).update(lessons).set({ ...parsed.data, updatedAt: now() }).where(eq(lessons.id, c.req.param("id")));
  const [row] = await db(c).select().from(lessons).where(eq(lessons.id, c.req.param("id")));
  return c.json(ok(row));
});

app.delete("/lessons/:id", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  await db(c).delete(lessons).where(eq(lessons.id, c.req.param("id")));
  return c.json(ok({ deleted: true }));
});

// ─── assignments ─────────────────────────────────────────────────────────────

const CreateAssignmentSchema = z.object({
  classroomId: z.string().optional(),
  lessonId: z.string().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  question: z.string().optional(),
  answerKey: z.string().optional(),
  rubric: z.string().optional(),
  standards: z.string().optional(),
  type: z.enum(["quiz", "essay", "short-answer", "project"]).optional(),
  dueDate: z.string().optional(),
  status: z.enum(["draft", "active", "closed"]).optional(),
});

const UpdateAssignmentSchema = CreateAssignmentSchema.partial();

app.get("/assignments", requireAuth, async (c) => {
  const userId = c.get("userId");
  const classroomId = c.req.query("classroomId");
  const conditions = [eq(assignments.teacherId, userId)];
  if (classroomId) conditions.push(eq(assignments.classroomId, classroomId));
  const rows = await db(c).select().from(assignments).where(and(...conditions)).orderBy(desc(assignments.updatedAt));
  return c.json(ok(rows));
});

app.post("/assignments", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  const body = await c.req.json().catch(() => null);
  const parsed = CreateAssignmentSchema.safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);
  const t = now();
  const row = {
    id: uid(),
    teacherId: c.get("userId"),
    classroomId: parsed.data.classroomId ?? null,
    lessonId: parsed.data.lessonId ?? null,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    question: parsed.data.question ?? null,
    answerKey: parsed.data.answerKey ?? null,
    rubric: parsed.data.rubric ?? null,
    standards: parsed.data.standards ?? null,
    type: (parsed.data.type ?? "short-answer") as "quiz" | "essay" | "short-answer" | "project",
    dueDate: parsed.data.dueDate ?? null,
    status: (parsed.data.status ?? "draft") as "draft" | "active" | "closed",
    createdAt: t,
    updatedAt: t,
  };
  await db(c).insert(assignments).values(row);
  return c.json(ok(row), 201);
});

app.get("/assignments/:id", requireAuth, async (c) => {
  const [row] = await db(c).select().from(assignments).where(eq(assignments.id, c.req.param("id")));
  if (!row) return c.json(err("Not found"), 404);
  return c.json(ok(row));
});

app.patch("/assignments/:id", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  const body = await c.req.json().catch(() => null);
  const parsed = UpdateAssignmentSchema.safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);
  await db(c).update(assignments).set({ ...parsed.data, updatedAt: now() }).where(eq(assignments.id, c.req.param("id")));
  const [row] = await db(c).select().from(assignments).where(eq(assignments.id, c.req.param("id")));
  return c.json(ok(row));
});

app.delete("/assignments/:id", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  await db(c).delete(assignments).where(eq(assignments.id, c.req.param("id")));
  return c.json(ok({ deleted: true }));
});

// ─── graded responses ────────────────────────────────────────────────────────

const CreateResponseSchema = z.object({
  studentId: z.string().optional(),
  studentName: z.string().optional(),
  responseText: z.string().optional(),
  score: z.number().int().optional(),
  maxScore: z.number().int().optional(),
  feedback: z.string().optional(),
  strengths: z.array(z.string()).optional(),
  weaknesses: z.array(z.string()).optional(),
  missingConcepts: z.array(z.string()).optional(),
  aiGraded: z.boolean().optional(),
});

app.get("/assignments/:id/responses", requireAuth, async (c) => {
  const rows = await db(c)
    .select()
    .from(gradedResponses)
    .where(eq(gradedResponses.assignmentId, c.req.param("id")))
    .orderBy(gradedResponses.studentName);
  return c.json(ok(rows));
});

app.post("/assignments/:id/responses", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  const body = await c.req.json().catch(() => null);
  const parsed = CreateResponseSchema.safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);
  const t = now();
  const row = {
    id: uid(),
    assignmentId: c.req.param("id"),
    studentId: parsed.data.studentId ?? null,
    studentName: parsed.data.studentName ?? null,
    responseText: parsed.data.responseText ?? null,
    score: parsed.data.score ?? null,
    maxScore: parsed.data.maxScore ?? null,
    letterGrade: (parsed.data as any).letterGrade ?? null,
    feedback: parsed.data.feedback ?? null,
    strengths: parsed.data.strengths ?? null,
    weaknesses: parsed.data.weaknesses ?? null,
    missingConcepts: parsed.data.missingConcepts ?? null,
    aiGraded: parsed.data.aiGraded ?? false,
    status: "graded" as const,
    createdAt: t,
    updatedAt: t,
  };
  await db(c).insert(gradedResponses).values(row);
  return c.json(ok(row), 201);
});

app.get("/responses/:id", requireAuth, async (c) => {
  const [row] = await db(c).select().from(gradedResponses).where(eq(gradedResponses.id, c.req.param("id")));
  if (!row) return c.json(err("Not found"), 404);
  return c.json(ok(row));
});

app.patch("/responses/:id", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  const body = await c.req.json().catch(() => null);
  const parsed = CreateResponseSchema.partial().safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);
  await db(c).update(gradedResponses).set({ ...parsed.data, updatedAt: now() }).where(eq(gradedResponses.id, c.req.param("id")));
  const [row] = await db(c).select().from(gradedResponses).where(eq(gradedResponses.id, c.req.param("id")));
  return c.json(ok(row));
});

app.delete("/responses/:id", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);
  await db(c).delete(gradedResponses).where(eq(gradedResponses.id, c.req.param("id")));
  return c.json(ok({ deleted: true }));
});

// ─── AI grade-bulk (streaming NDJSON) ────────────────────────────────────────

const GradeBulkSchema = z.object({
  // Question context — passed from frontend since these aren't always in DB
  question: z.string().optional(),
  answerKey: z.string().optional(),
  rubric: z.string().optional(),
  responses: z.array(
    z.object({
      studentId: z.string(),
      studentName: z.string(),
      rawAnswer: z.string(),
    })
  ).min(1).max(50),
});

interface GradeResult {
  studentId: string;
  studentName: string;
  score: number;
  letterGrade: string;
  feedback: string;
  strengths: string[];
  weaknesses: string[];
  missingConcepts: string[];
  aiGraded: true;
  status: "ok";
}

interface GradeError {
  studentId: string;
  studentName: string;
  status: "error";
  error: string;
}

function scoreToLetter(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

async function gradeOne(params: {
  studentId: string;
  studentName: string;
  rawAnswer: string;
  question: string;
  answerKey: string;
  rubric: string;
  standards?: string;
  gatewayBaseURL: string;
  gatewayApiKey: string;
}): Promise<GradeResult | GradeError> {
  const { studentId, studentName, rawAnswer, question, answerKey, rubric, standards } = params;

  const openaiProvider = createOpenAI({
    baseURL: params.gatewayBaseURL,
    apiKey: params.gatewayApiKey,
    compatibility: "compatible",
  });

  const systemPrompt = `You are an expert educational grader. Grade student responses accurately and constructively.
Return ONLY valid JSON — no markdown fences, no extra text.`;

  const standardsClause = standards
    ? `\nStandards Alignment: ${standards}\nEvaluate whether the response meets this standard. Note any standard-specific gaps in missingConcepts.`
    : "";

  const userPrompt = `Grade the following student response.

Assignment Question:
${question}

Answer Key:
${answerKey}

Rubric:
${rubric || "Score holistically based on accuracy, completeness, and use of key concepts."}${standardsClause}

Student Answer:
${rawAnswer || "(no response provided)"}

Return ONLY this JSON shape (no extra text):
{
  "score": <integer 0-100>,
  "letterGrade": <"A"|"B"|"C"|"D"|"F">,
  "feedback": "<2-3 sentences, constructive and specific>",
  "strengths": ["<specific strength>", ...],
  "weaknesses": ["<specific weakness>", ...],
  "missingConcepts": ["<concept from answer key not addressed>", ...]
}`;

  try {
    const { text } = await generateText({
      model: openaiProvider.chat("anthropic/claude-sonnet-4" as string),
      system: systemPrompt,
      prompt: userPrompt,
      maxTokens: 600,
      temperature: 0.2,
    });

    // Strip any accidental markdown fences
    const clean = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    const parsed = JSON.parse(clean);

    const score = Math.max(0, Math.min(100, Math.round(Number(parsed.score) || 0)));
    return {
      studentId,
      studentName,
      score,
      letterGrade: parsed.letterGrade || scoreToLetter(score),
      feedback: String(parsed.feedback || ""),
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String) : [],
      weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses.map(String) : [],
      missingConcepts: Array.isArray(parsed.missingConcepts) ? parsed.missingConcepts.map(String) : [],
      aiGraded: true,
      status: "ok",
    };
  } catch (e: any) {
    const errMsg = e?.message ?? "AI grading failed";
    const errDetail = e?.responseBody ?? e?.cause?.message ?? "";
    console.error("[gradeOne] error:", errMsg, errDetail, e);
    return { studentId, studentName, status: "error", error: errMsg + (errDetail ? ` | ${errDetail}` : "") };
  }
}

// Concurrency-limited Promise pool
async function withConcurrency<T>(
  tasks: (() => Promise<T>)[],
  limit: number,
  onResult: (result: T, index: number) => Promise<void> | void
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;

  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      const result = await tasks[i]();
      results[i] = result;
      await onResult(result, i);
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

app.post("/assignments/:id/grade-bulk", requireAuth, async (c) => {
  if (c.get("userRole") !== "teacher") return c.json(err("Teachers only"), 403);

  const assignmentId = c.req.param("id");

  // Fetch the assignment
  const [assignment] = await db(c)
    .select()
    .from(assignments)
    .where(and(eq(assignments.id, assignmentId), eq(assignments.teacherId, c.get("userId"))));
  if (!assignment) return c.json(err("Assignment not found"), 404);

  const body = await c.req.json().catch(() => null);
  const parsed = GradeBulkSchema.safeParse(body);
  if (!parsed.success) return c.json(err(parsed.error.message), 400);

  const { responses } = parsed.data;
  const total = responses.length;

  const gatewayBaseURL = c.env.AI_GATEWAY_BASE_URL || "https://ai-gateway.vercel.sh/v1/ai";
  const gatewayApiKey = c.env.AI_GATEWAY_API_KEY || "";

  // Use values passed from frontend; fall back to DB fields
  const question = parsed.data.question || assignment.description || assignment.title;
  const answerKey = parsed.data.answerKey || "";
  const rubric = parsed.data.rubric || "";
  const standards = (parsed.data as any).standards || assignment.rubric || undefined; // standards from body or assignment

  // Stream NDJSON back — each line is a JSON event
  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();

      function send(obj: object) {
        controller.enqueue(enc.encode(JSON.stringify(obj) + "\n"));
      }

      send({ type: "start", total });
      console.log("[grade-bulk] starting", total, "responses");

      const tasks = responses.map((r) => () =>
        gradeOne({
          studentId: r.studentId,
          studentName: r.studentName,
          rawAnswer: r.rawAnswer,
          question,
          answerKey,
          rubric,
          standards,
          gatewayBaseURL,
          gatewayApiKey,
        })
      );

      const database = db(c);
      let completed = 0;

      await withConcurrency(tasks, 5, async (result) => {
        completed++;

        if (result.status === "ok") {
          // Save to DB
          const t = now();
          const row = {
            id: uid(),
            assignmentId,
            studentId: null, // Don't use studentId as FK — it's a user-provided string, not a DB students.id
            studentName: result.studentName,
            responseText: responses.find((r) => r.studentId === result.studentId)?.rawAnswer ?? null,
            score: result.score,
            maxScore: 100,
            letterGrade: result.letterGrade,
            feedback: result.feedback,
            strengths: result.strengths,
            weaknesses: result.weaknesses,
            missingConcepts: result.missingConcepts,
            aiGraded: true,
            status: "graded" as const,
            createdAt: t,
            updatedAt: t,
          };
          await database.insert(gradedResponses).values(row).onConflictDoNothing();
          send({ type: "result", completed, total, result: { ...result, id: row.id, responseText: row.responseText } });
        } else {
          send({ type: "error", completed, total, studentId: result.studentId, studentName: result.studentName, error: result.error });
        }
      });

      send({ type: "done", total, completed });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Transfer-Encoding": "chunked",
      "Cache-Control": "no-cache",
      "Access-Control-Allow-Origin": "*",
    },
  });
});

// ─── google classroom oauth ───────────────────────────────────────────────────

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/classroom.rosters.readonly",
  "https://www.googleapis.com/auth/classroom.courses.readonly",
].join(" ");

// Step 1: Redirect to Google OAuth
app.get("/google/classroom/auth", requireAuth, async (c) => {
  const clientId = c.env.GOOGLE_CLIENT_ID;
  if (!clientId) return c.json(err("Google OAuth not configured. Add GOOGLE_CLIENT_ID to environment."), 503);

  const origin = new URL(c.req.raw.url).origin;
  const redirectUri = `${origin}/api/google/classroom/callback`;
  const state = c.get("userId"); // use userId as state for callback verification

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GOOGLE_SCOPES,
    access_type: "online",
    state,
    prompt: "select_account",
  });

  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

// Step 2: OAuth callback — exchange code for token, store temporarily
app.get("/google/classroom/callback", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state"); // userId
  const origin = new URL(c.req.raw.url).origin;

  if (!code) return c.html(`<script>window.opener?.postMessage({type:'google-auth-error',error:'No auth code'}, '*'); window.close();</script>`);

  const clientId = c.env.GOOGLE_CLIENT_ID!;
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET!;
  const redirectUri = `${origin}/api/google/classroom/callback`;

  try {
    // Exchange code for token
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" }),
    });
    const tokenData = await tokenRes.json() as any;
    if (!tokenData.access_token) {
      return c.html(`<script>window.opener?.postMessage({type:'google-auth-error',error:${JSON.stringify(tokenData.error_description ?? "Token exchange failed")}}, '*'); window.close();</script>`);
    }

    // Fetch Google Classroom courses for this teacher
    const coursesRes = await fetch("https://classroom.googleapis.com/v1/courses?teacherId=me&courseStates=ACTIVE", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const coursesData = await coursesRes.json() as any;

    const courses = (coursesData.courses ?? []).map((c: any) => ({
      id: c.id,
      name: c.name,
      section: c.section ?? null,
      subject: c.description ?? null,
    }));

    return c.html(`<script>
      window.opener?.postMessage({
        type: 'google-auth-success',
        token: ${JSON.stringify(tokenData.access_token)},
        courses: ${JSON.stringify(courses)}
      }, '*');
      window.close();
    </script>`);
  } catch (e: any) {
    return c.html(`<script>window.opener?.postMessage({type:'google-auth-error',error:${JSON.stringify(e?.message ?? "Unknown error")}}, '*'); window.close();</script>`);
  }
});

// Step 3: Fetch roster for a specific Google Classroom course
app.post("/google/classroom/roster", requireAuth, async (c) => {
  const body = await c.req.json().catch(() => null) as { token: string; courseId: string } | null;
  if (!body?.token || !body?.courseId) return c.json(err("token and courseId required"), 400);

  try {
    const res = await fetch(`https://classroom.googleapis.com/v1/courses/${body.courseId}/students`, {
      headers: { Authorization: `Bearer ${body.token}` },
    });
    const data = await res.json() as any;
    if (!res.ok) return c.json(err(data.error?.message ?? "Failed to fetch roster"), 502);

    const students = (data.students ?? []).map((s: any) => ({
      name: s.profile?.name?.fullName ?? "Unknown",
      email: s.profile?.emailAddress ?? null,
    }));

    return c.json(ok(students));
  } catch (e: any) {
    return c.json(err(e?.message ?? "Failed to fetch roster"), 500);
  }
});

// ─── student auth middleware ──────────────────────────────────────────────────

async function requireStudentAuth(c: any, next: () => Promise<void>) {
  try {
    const auth = getAuth(c);
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (!session?.user) return c.json(err("Unauthorized"), 401);
    const role = (session.user as any).role ?? "teacher";
    if (role !== "student") return c.json(err("Forbidden: student access only"), 403);
    c.set("userId", session.user.id);
    c.set("userRole", "student");
    await next();
  } catch {
    return c.json(err("Unauthorized"), 401);
  }
}

// ─── student portal routes ────────────────────────────────────────────────────

// GET /student/me — student profile + enrolled classrooms
app.get("/student/me", requireStudentAuth, async (c) => {
  const userId = c.get("userId");
  const database = db(c);

  // Get user info
  const [me] = await database.select().from(userTable).where(eq(userTable.id, userId));
  if (!me) return c.json(err("User not found"), 404);

  // Get enrollments
  const enrollments = await database
    .select({ classroomId: classroomEnrollments.classroomId })
    .from(classroomEnrollments)
    .where(eq(classroomEnrollments.studentId, userId));

  return c.json(ok({
    id: me.id,
    name: me.name,
    email: me.email,
    role: me.role,
    enrolledCount: enrollments.length,
  }));
});

// GET /student/classrooms — classrooms this student is enrolled in
app.get("/student/classrooms", requireStudentAuth, async (c) => {
  const userId = c.get("userId");
  const database = db(c);

  const enrollments = await database
    .select({ classroomId: classroomEnrollments.classroomId })
    .from(classroomEnrollments)
    .where(eq(classroomEnrollments.studentId, userId));

  if (enrollments.length === 0) return c.json(ok([]));

  const classroomIds = enrollments.map((e) => e.classroomId);
  const rows = await database
    .select({
      id: classrooms.id,
      name: classrooms.name,
      subject: classrooms.subject,
      grade: classrooms.grade,
      teacherId: classrooms.teacherId,
    })
    .from(classrooms)
    .where(inArray(classrooms.id, classroomIds));

  // Get teacher names
  const teacherIds = [...new Set(rows.map((r) => r.teacherId))];
  const teachers = teacherIds.length
    ? await database.select({ id: userTable.id, name: userTable.name }).from(userTable).where(inArray(userTable.id, teacherIds))
    : [];
  const teacherMap = Object.fromEntries(teachers.map((t) => [t.id, t.name]));

  return c.json(ok(rows.map((r) => ({
    ...r,
    teacherName: teacherMap[r.teacherId] ?? "Unknown",
  }))));
});

// GET /student/classrooms/:id/assignments — assignments for a classroom
app.get("/student/classrooms/:id/assignments", requireStudentAuth, async (c) => {
  const userId = c.get("userId");
  const classroomId = c.req.param("id");
  const database = db(c);

  // Verify enrollment
  const [enrollment] = await database
    .select()
    .from(classroomEnrollments)
    .where(and(eq(classroomEnrollments.classroomId, classroomId), eq(classroomEnrollments.studentId, userId)));
  if (!enrollment) return c.json(err("Not enrolled in this classroom"), 403);

  const asgList = await database
    .select()
    .from(assignments)
    .where(and(eq(assignments.classroomId, classroomId)))
    .orderBy(desc(assignments.createdAt));

  // For each assignment, get this student's response if any
  const assignmentIds = asgList.map((a) => a.id);
  const myResponses = assignmentIds.length
    ? await database
        .select()
        .from(gradedResponses)
        .where(and(inArray(gradedResponses.assignmentId, assignmentIds), eq(gradedResponses.userId, userId)))
    : [];
  const responseMap = Object.fromEntries(myResponses.map((r) => [r.assignmentId, r]));

  return c.json(ok(asgList.map((a) => ({
    id: a.id,
    title: a.title,
    description: a.description,
    question: a.question,
    type: a.type,
    status: a.status,
    dueDate: a.dueDate,
    createdAt: a.createdAt,
    myResponse: responseMap[a.id] ?? null,
  }))));
});

// POST /student/assignments/:id/submit — submit answer, trigger AI grade
app.post("/student/assignments/:id/submit", requireStudentAuth, async (c) => {
  const userId = c.get("userId");
  const assignmentId = c.req.param("id");
  const database = db(c);
  const body = await c.req.json();
  const rawAnswer = String(body.answer ?? "").trim();

  if (!rawAnswer) return c.json(err("Answer is required"), 400);

  // Load assignment
  const [asg] = await database.select().from(assignments).where(eq(assignments.id, assignmentId));
  if (!asg) return c.json(err("Assignment not found"), 404);
  if (asg.status !== "active") return c.json(err("Assignment is not accepting submissions"), 400);

  // Verify student is enrolled
  if (asg.classroomId) {
    const [enrollment] = await database
      .select()
      .from(classroomEnrollments)
      .where(and(eq(classroomEnrollments.classroomId, asg.classroomId), eq(classroomEnrollments.studentId, userId)));
    if (!enrollment) return c.json(err("Not enrolled in this classroom"), 403);
  }

  // Check if already submitted
  const [existing] = await database
    .select()
    .from(gradedResponses)
    .where(and(eq(gradedResponses.assignmentId, assignmentId), eq(gradedResponses.userId, userId)));
  if (existing) return c.json(err("Already submitted"), 409);

  // Get student name
  const [me] = await database.select({ name: userTable.name }).from(userTable).where(eq(userTable.id, userId));

  const t = now();
  const responseId = uid();

  // Insert pending record
  await database.insert(gradedResponses).values({
    id: responseId,
    assignmentId,
    userId,
    studentName: me?.name ?? "Student",
    responseText: rawAnswer,
    score: null,
    maxScore: 100,
    aiGraded: false,
    status: "pending",
    createdAt: t,
    updatedAt: t,
  });

  // Fire-and-forget AI grading (don't await — return immediately)
  const gatewayBaseURL = c.env.AI_GATEWAY_BASE_URL || "https://ai-gateway.vercel.sh/v1/ai";
  const gatewayApiKey = c.env.AI_GATEWAY_API_KEY || "";

  const gradeAsync = async () => {
    try {
      const result = await gradeOne({
        studentId: userId,
        studentName: me?.name ?? "Student",
        rawAnswer,
        question: asg.question ?? asg.title,
        answerKey: asg.answerKey ?? asg.description ?? "",
        rubric: asg.rubric ?? "",
        standards: (asg as any).standards ?? undefined,
        gatewayBaseURL,
        gatewayApiKey,
      });

      const updated = now();
      if (result.status === "ok") {
        await database.update(gradedResponses).set({
          score: result.score,
          letterGrade: result.letterGrade,
          feedback: result.feedback,
          strengths: result.strengths,
          weaknesses: result.weaknesses,
          missingConcepts: result.missingConcepts,
          aiGraded: true,
          status: "graded",
          updatedAt: updated,
        }).where(eq(gradedResponses.id, responseId));
      } else {
        await database.update(gradedResponses).set({
          status: "needs_review",
          updatedAt: updated,
        }).where(eq(gradedResponses.id, responseId));
      }
    } catch (e) {
      console.error("[gradeAsync] failed:", e);
    }
  };

  // Use waitUntil if available (Cloudflare Workers), otherwise just fire
  if ((c.executionCtx as any)?.waitUntil) {
    (c.executionCtx as any).waitUntil(gradeAsync());
  } else {
    gradeAsync(); // fire and forget in dev
  }

  return c.json(ok({ id: responseId, status: "pending" }), 201);
});

// GET /student/assignments/:id/response — get my response for an assignment
app.get("/student/assignments/:id/response", requireStudentAuth, async (c) => {
  const userId = c.get("userId");
  const assignmentId = c.req.param("id");
  const database = db(c);

  const [response] = await database
    .select()
    .from(gradedResponses)
    .where(and(eq(gradedResponses.assignmentId, assignmentId), eq(gradedResponses.userId, userId)));

  if (!response) return c.json(ok(null));

  return c.json(ok(response));
});

// GET /student/progress — score trend per classroom
app.get("/student/progress", requireStudentAuth, async (c) => {
  const userId = c.get("userId");
  const database = db(c);

  // Get all graded responses for this student
  const responses = await database
    .select({
      id: gradedResponses.id,
      assignmentId: gradedResponses.assignmentId,
      score: gradedResponses.score,
      letterGrade: gradedResponses.letterGrade,
      status: gradedResponses.status,
      createdAt: gradedResponses.createdAt,
    })
    .from(gradedResponses)
    .where(and(eq(gradedResponses.userId, userId), eq(gradedResponses.status, "graded")))
    .orderBy(gradedResponses.createdAt);

  if (responses.length === 0) return c.json(ok([]));

  // Join with assignments to get classroom info
  const assignmentIds = [...new Set(responses.map((r) => r.assignmentId))];
  const asgList = assignmentIds.length
    ? await database
        .select({ id: assignments.id, title: assignments.title, classroomId: assignments.classroomId })
        .from(assignments)
        .where(inArray(assignments.id, assignmentIds))
    : [];
  const asgMap = Object.fromEntries(asgList.map((a) => [a.id, a]));

  // Get classroom names
  const classroomIds = [...new Set(asgList.map((a) => a.classroomId).filter(Boolean))] as string[];
  const classroomList = classroomIds.length
    ? await database.select({ id: classrooms.id, name: classrooms.name }).from(classrooms).where(inArray(classrooms.id, classroomIds))
    : [];
  const classroomMap = Object.fromEntries(classroomList.map((c) => [c.id, c.name]));

  // Group by classroom
  const byClassroom: Record<string, { classroomId: string; classroomName: string; dataPoints: { date: string; score: number; assignmentTitle: string }[] }> = {};

  for (const r of responses) {
    const asg = asgMap[r.assignmentId];
    if (!asg) continue;
    const cid = asg.classroomId ?? "no-classroom";
    const cname = asg.classroomId ? (classroomMap[asg.classroomId] ?? "Unknown Class") : "Unassigned";
    if (!byClassroom[cid]) {
      byClassroom[cid] = { classroomId: cid, classroomName: cname, dataPoints: [] };
    }
    byClassroom[cid].dataPoints.push({
      date: r.createdAt,
      score: r.score ?? 0,
      assignmentTitle: asg.title,
    });
  }

  return c.json(ok(Object.values(byClassroom)));
});

export default app;
