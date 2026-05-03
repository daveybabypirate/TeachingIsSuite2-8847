import { useState } from "react";
import { useStore } from "../store";
import { generateLessonContent } from "../lib/grading";
import { Plus, BookOpen, X, Sparkles, ChevronDown, ChevronUp, Save, Eye } from "lucide-react";

export default function Lessons() {
  const classrooms = useStore((s) => s.classrooms);
  const lessons = useStore((s) => s.lessons);
  const addLesson = useStore((s) => s.addLesson);
  const addAssignment = useStore((s) => s.addAssignment);

  const [generating, setGenerating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [expandedLesson, setExpandedLesson] = useState<string | null>(null);
  const [savedLessonId, setSavedLessonId] = useState<string | null>(null);

  const [form, setForm] = useState({
    classroomId: "",
    topic: "",
    gradeLevel: "",
    subject: "",
    lessonLength: "45",
    objective: "",
    standards: "",
    customStandard: "",
  });

  const [generated, setGenerated] = useState<{
    outline: string; activity: string; assignment: string; answerKey: string;
  } | null>(null);

  function handleGenerate() {
    if (!form.topic || !form.gradeLevel || !form.subject || !form.objective) return;
    setGenerating(true);
    setTimeout(() => {
      const content = generateLessonContent({
        topic: form.topic,
        gradeLevel: form.gradeLevel,
        subject: form.subject,
        lessonLength: form.lessonLength + " minutes",
        objective: form.objective,
      });
      setGenerated(content);
      setGenerating(false);
    }, 1200);
  }

  function handleSave() {
    if (!generated || !form.classroomId) return;
    const cls = classrooms.find((c) => c.id === form.classroomId);
    const lessonId = addLesson({
      classroomId: form.classroomId,
      title: `${form.topic} — ${form.gradeLevel}`,
      topic: form.topic,
      gradeLevel: form.gradeLevel,
      subject: form.subject,
      lessonLength: form.lessonLength + " minutes",
      objective: form.objective,
      ...generated,
    });
    // Also create an assignment from this lesson
    addAssignment({
      classroomId: form.classroomId,
      lessonId,
      title: `${form.topic} — Short Response`,
      question: generated.assignment,
      answerKey: generated.answerKey,
      rubric: generated.answerKey,
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
      gradedResponses: [],
      status: "active",
    });
    setSavedLessonId(lessonId);
    setGenerated(null);
    setShowForm(false);
    setForm({ classroomId: "", topic: "", gradeLevel: "", subject: "", lessonLength: "45", objective: "", standards: "", customStandard: "" });
  }

  const gradeLevels = ["K Grade", "1st Grade", "2nd Grade", "3rd Grade", "4th Grade", "5th Grade", "6th Grade", "7th Grade", "8th Grade", "9th Grade", "10th Grade", "11th Grade", "12th Grade", "College"];
  const subjects = ["Math", "Science", "Biology", "Chemistry", "Physics", "English", "History", "Geography", "Art", "Music", "PE", "Computer Science", "Other"];

  return (
    <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
        <div>
          <h1 className="font-display gradient-text" style={{ fontSize: "20px", fontWeight: 700, letterSpacing: "0.04em", marginBottom: "4px" }}>
            LESSONS
          </h1>
          <p style={{ color: "oklch(0.50 0.04 230)", fontSize: "14px" }}>
            AI-generated lesson plans — {lessons.length} created
          </p>
        </div>
        <button
          onClick={() => { setShowForm(!showForm); setGenerated(null); }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            padding: "8px 16px",
            background: "linear-gradient(135deg, oklch(0.55 0.22 250), oklch(0.62 0.20 195))",
            border: "none",
            borderRadius: "7px",
            color: "white",
            fontSize: "13px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <Sparkles size={15} /> Generate Lesson
        </button>
      </div>

      {/* Generator Form */}
      {showForm && (
        <div style={{ background: "var(--card)", border: "1px solid oklch(0.28 0.06 250)", borderRadius: "10px", padding: "20px", marginBottom: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Sparkles size={16} color="oklch(0.68 0.20 195)" />
              <h2 style={{ fontSize: "14px", fontWeight: 700, color: "oklch(0.80 0.06 230)" }}>Lesson Generator</h2>
            </div>
            <button onClick={() => { setShowForm(false); setGenerated(null); }} style={{ background: "none", border: "none", cursor: "pointer", color: "oklch(0.50 0.04 230)" }}>
              <X size={18} />
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "14px", marginBottom: "14px" }}>
            <div>
              <label style={labelStyle}>Save to Classroom *</label>
              <select value={form.classroomId} onChange={(e) => {
                const cls = classrooms.find((c) => c.id === e.target.value);
                setForm({ ...form, classroomId: e.target.value, gradeLevel: cls?.gradeLevel ?? form.gradeLevel, subject: cls?.subject ?? form.subject });
              }} style={selectStyle}>
                <option value="">Select classroom...</option>
                {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Topic *</label>
              <input value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Photosynthesis" style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Subject *</label>
              <select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} style={selectStyle}>
                <option value="">Select subject...</option>
                {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
            <div>
              <label style={labelStyle}>Grade Level *</label>
              <select value={form.gradeLevel} onChange={(e) => setForm({ ...form, gradeLevel: e.target.value })} style={selectStyle}>
                <option value="">Select grade...</option>
                {gradeLevels.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Lesson Length (minutes)</label>
              <input type="number" value={form.lessonLength} onChange={(e) => setForm({ ...form, lessonLength: e.target.value })} min="20" max="120" step="5" style={inputStyle} />
            </div>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <label style={labelStyle}>Learning Objective *</label>
            <textarea
              value={form.objective}
              onChange={(e) => setForm({ ...form, objective: e.target.value })}
              placeholder="Students will be able to..."
              rows={2}
              style={textareaStyle}
            />
          </div>

          <div style={{ marginBottom: "16px" }}>
            <label style={labelStyle}>Standards Alignment (optional)</label>
            <div style={{ display: "flex", gap: "10px", alignItems: "flex-start" }}>
              <select
                value={form.standards}
                onChange={(e) => setForm({ ...form, standards: e.target.value, customStandard: "" })}
                style={{ ...selectStyle, minWidth: "260px" }}
              >
                {[
                  { value: "", label: "None" },
                  { value: "CCSS.ELA", label: "Common Core ELA (CCSS.ELA)" },
                  { value: "CCSS.MATH", label: "Common Core Math (CCSS.MATH)" },
                  { value: "NGSS", label: "Next Generation Science Standards (NGSS)" },
                  { value: "CUSTOM", label: "Custom (type below)" },
                ].map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              {form.standards === "CUSTOM" && (
                <input
                  value={form.customStandard}
                  onChange={(e) => setForm({ ...form, customStandard: e.target.value })}
                  placeholder="e.g. State Standard 7.ELA.3"
                  style={{ ...inputStyle, flex: 1 }}
                />
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button onClick={() => { setShowForm(false); setGenerated(null); }} style={cancelBtnStyle}>Cancel</button>
            <button
              onClick={handleGenerate}
              disabled={generating || !form.topic || !form.gradeLevel || !form.subject || !form.objective}
              style={{
                ...primaryBtnStyle,
                opacity: generating || !form.topic || !form.gradeLevel || !form.subject || !form.objective ? 0.6 : 1,
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              {generating ? (
                <>
                  <span style={{ display: "inline-block", width: "14px", height: "14px", border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "white", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                  Generating...
                </>
              ) : (
                <><Sparkles size={14} /> Generate Lesson</>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Generated Preview */}
      {generated && (
        <div style={{ background: "var(--card)", border: "1px solid oklch(0.35 0.10 195)", borderRadius: "10px", padding: "20px", marginBottom: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Eye size={16} color="oklch(0.68 0.20 195)" />
              <h2 style={{ fontSize: "14px", fontWeight: 700, color: "oklch(0.80 0.06 230)" }}>
                Generated: {form.topic} — {form.gradeLevel}
              </h2>
            </div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button onClick={() => setGenerated(null)} style={cancelBtnStyle}>Discard</button>
              <button
                onClick={handleSave}
                disabled={!form.classroomId}
                style={{ ...primaryBtnStyle, opacity: !form.classroomId ? 0.6 : 1, display: "flex", alignItems: "center", gap: "6px" }}
              >
                <Save size={14} /> Save Lesson & Create Assignment
              </button>
            </div>
          </div>

          {!form.classroomId && (
            <div style={{ marginBottom: "12px", padding: "10px 14px", background: "oklch(0.15 0.05 60 / 0.3)", border: "1px solid oklch(0.35 0.12 60)", borderRadius: "6px", fontSize: "12px", color: "oklch(0.75 0.18 60)" }}>
              ⚠ Select a classroom above to save this lesson
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
            {[
              { label: "Lesson Outline", content: generated.outline },
              { label: "Activity", content: generated.activity },
              { label: "Assignment Prompt", content: generated.assignment },
              { label: "Answer Key / Rubric", content: generated.answerKey },
            ].map(({ label, content }) => (
              <div key={label} style={{ background: "oklch(0.11 0.018 250)", border: "1px solid var(--border)", borderRadius: "8px", padding: "14px" }}>
                <div style={{ fontSize: "11px", fontWeight: 700, color: "oklch(0.55 0.10 195)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "8px" }}>
                  {label}
                </div>
                <pre style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "oklch(0.72 0.04 230)", whiteSpace: "pre-wrap", lineHeight: 1.7, margin: 0 }}>
                  {content}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {savedLessonId && (
        <div style={{ marginBottom: "16px", padding: "12px 16px", background: "oklch(0.13 0.05 145)", border: "1px solid oklch(0.30 0.10 145)", borderRadius: "8px", fontSize: "13px", color: "oklch(0.70 0.20 145)", display: "flex", gap: "8px", alignItems: "center" }}>
          ✓ Lesson saved and assignment created successfully!
        </div>
      )}

      {/* Lessons List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {lessons.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 20px", color: "oklch(0.40 0.04 230)" }}>
            <BookOpen size={40} style={{ margin: "0 auto 12px", opacity: 0.3 }} />
            <p style={{ fontSize: "15px", marginBottom: "8px" }}>No lessons yet</p>
            <p style={{ fontSize: "13px" }}>Click "Generate Lesson" to create your first AI-powered lesson plan</p>
          </div>
        ) : (
          lessons.map((lesson) => {
            const cls = classrooms.find((c) => c.id === lesson.classroomId);
            const isExpanded = expandedLesson === lesson.id;
            return (
              <div key={lesson.id} style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px", overflow: "hidden" }} className="glow-blue">
                <div
                  style={{ padding: "16px 20px", cursor: "pointer", display: "flex", alignItems: "center", gap: "14px" }}
                  onClick={() => setExpandedLesson(isExpanded ? null : lesson.id)}
                >
                  <div style={{ width: "38px", height: "38px", borderRadius: "8px", background: "oklch(0.18 0.05 300 / 0.3)", border: "1px solid oklch(0.30 0.08 300)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <BookOpen size={18} color="oklch(0.68 0.18 300)" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "2px" }}>
                      <span style={{ fontSize: "14px", fontWeight: 700, color: "oklch(0.88 0.04 230)" }}>{lesson.title}</span>
                      <span style={{ fontSize: "11px", color: "oklch(0.55 0.08 250)", background: "oklch(0.15 0.04 250)", padding: "2px 8px", borderRadius: "4px" }}>
                        {lesson.lessonLength}
                      </span>
                    </div>
                    <div style={{ fontSize: "12px", color: "oklch(0.48 0.04 230)" }}>
                      {cls?.name ?? "Unknown class"} · {lesson.subject} · {lesson.gradeLevel}
                    </div>
                  </div>
                  <div style={{ fontSize: "11px", color: "oklch(0.40 0.04 230)", fontFamily: "var(--font-mono)" }}>{lesson.createdAt}</div>
                  {isExpanded ? <ChevronUp size={16} color="oklch(0.50 0.04 230)" /> : <ChevronDown size={16} color="oklch(0.50 0.04 230)" />}
                </div>

                {isExpanded && (
                  <div style={{ borderTop: "1px solid var(--border)", padding: "16px 20px" }}>
                    <div style={{ marginBottom: "12px", padding: "10px 14px", background: "oklch(0.12 0.03 250)", borderRadius: "6px", fontSize: "12px", color: "oklch(0.65 0.10 250)" }}>
                      <strong>Objective:</strong> {lesson.objective}
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                      {[
                        { label: "Lesson Outline", content: lesson.outline },
                        { label: "Activity", content: lesson.activity },
                        { label: "Assignment", content: lesson.assignment },
                        { label: "Answer Key", content: lesson.answerKey },
                      ].map(({ label, content }) => (
                        <div key={label} style={{ background: "oklch(0.11 0.018 250)", border: "1px solid var(--border)", borderRadius: "8px", padding: "12px" }}>
                          <div style={{ fontSize: "10px", fontWeight: 700, color: "oklch(0.50 0.06 250)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "6px" }}>{label}</div>
                          <pre style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "oklch(0.68 0.04 230)", whiteSpace: "pre-wrap", lineHeight: 1.6, margin: 0, maxHeight: "150px", overflowY: "auto" }}>
                            {content}
                          </pre>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

const labelStyle: React.CSSProperties = { display: "block", fontSize: "11px", fontWeight: 600, color: "oklch(0.55 0.04 230)", marginBottom: "5px", textTransform: "uppercase", letterSpacing: "0.06em" };
const inputStyle: React.CSSProperties = { width: "100%", padding: "8px 12px", background: "oklch(0.11 0.018 250)", border: "1px solid oklch(0.22 0.03 250)", borderRadius: "6px", color: "oklch(0.88 0.03 230)", fontSize: "13px", outline: "none" };
const selectStyle: React.CSSProperties = { ...inputStyle, cursor: "pointer" };
const textareaStyle: React.CSSProperties = { ...inputStyle, resize: "vertical", fontFamily: "inherit", lineHeight: 1.6 };
const primaryBtnStyle: React.CSSProperties = { padding: "8px 18px", background: "linear-gradient(135deg, oklch(0.55 0.22 250), oklch(0.62 0.20 195))", border: "none", borderRadius: "6px", color: "white", fontSize: "13px", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" as const };
const cancelBtnStyle: React.CSSProperties = { padding: "8px 16px", background: "transparent", border: "1px solid oklch(0.24 0.03 250)", borderRadius: "6px", color: "oklch(0.55 0.04 230)", fontSize: "13px", cursor: "pointer" };
