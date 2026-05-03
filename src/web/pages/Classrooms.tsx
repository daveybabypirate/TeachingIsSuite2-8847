import { useState, useEffect, useRef } from "react";
import { useStore } from "../store";
import type { Student } from "../store";
import { Plus, Users, X, ChevronDown, ChevronUp, Trash2, UserPlus, RefreshCw, CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
import { StatusBadge } from "../components/ui/GradeBadge";

function uid() { return Math.random().toString(36).slice(2, 10); }

export default function Classrooms() {
  const classrooms = useStore((s) => s.classrooms);
  const assignments = useStore((s) => s.assignments);
  const addClassroom = useStore((s) => s.addClassroom);
  const deleteClassroom = useStore((s) => s.deleteClassroom);
  const addStudentsToClassroom = useStore((s) => s.addStudentsToClassroom);
  const updateClassroom = useStore((s) => s.updateClassroom);

  const [showCreate, setShowCreate] = useState(false);
  const [expandedClass, setExpandedClass] = useState<string | null>(null);
  const [addStudentMode, setAddStudentMode] = useState<string | null>(null);
  const [bulkText, setBulkText] = useState("");
  const [singleName, setSingleName] = useState("");
  const [inputMode, setInputMode] = useState<"single" | "bulk">("single");

  const [form, setForm] = useState({
    name: "", subject: "", gradeLevel: "", bulkStudents: ""
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Google Classroom import state
  const [googleImportClassroom, setGoogleImportClassroom] = useState<string | null>(null); // classroomId being imported into
  const [googleCourses, setGoogleCourses] = useState<Array<{ id: string; name: string; section: string | null }>>([]);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [googleImporting, setGoogleImporting] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [googleSuccess, setGoogleSuccess] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const popupRef = useRef<Window | null>(null);

  // Open Google OAuth popup
  function openGoogleAuth(classroomId: string) {
    setGoogleImportClassroom(classroomId);
    setGoogleError("");
    setGoogleSuccess("");
    setGoogleCourses([]);
    setGoogleToken(null);
    setSelectedCourse("");

    const popup = window.open(
      "/api/google/classroom/auth",
      "google-classroom-auth",
      "width=500,height=600,scrollbars=yes,resizable=yes"
    );
    popupRef.current = popup;

    // Listen for message from callback
    const handler = (event: MessageEvent) => {
      if (event.data?.type === "google-auth-success") {
        setGoogleToken(event.data.token);
        setGoogleCourses(event.data.courses ?? []);
        window.removeEventListener("message", handler);
      } else if (event.data?.type === "google-auth-error") {
        setGoogleError(event.data.error ?? "Authentication failed");
        window.removeEventListener("message", handler);
      }
    };
    window.addEventListener("message", handler);
  }

  async function importRoster() {
    if (!googleToken || !selectedCourse || !googleImportClassroom) return;
    setGoogleImporting(true);
    setGoogleError("");

    try {
      const res = await fetch("/api/google/classroom/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token: googleToken, courseId: selectedCourse }),
      });
      const data = await res.json() as any;
      if (data.error) {
        setGoogleError(data.error);
        return;
      }
      const students: Student[] = (data.data ?? []).map((s: any) => ({
        id: "gs-" + uid(),
        name: s.name,
        email: s.email ?? undefined,
      }));
      if (students.length === 0) {
        setGoogleError("No students found in this course.");
        return;
      }
      addStudentsToClassroom(googleImportClassroom, students);
      setGoogleSuccess(`${students.length} student${students.length !== 1 ? "s" : ""} imported successfully!`);
    } catch (e: any) {
      setGoogleError(e?.message ?? "Import failed");
    } finally {
      setGoogleImporting(false);
    }
  }

  function handleCreate() {
    const e: Record<string, string> = {};
    if (!form.name) e.name = "Required";
    if (!form.subject) e.subject = "Required";
    if (!form.gradeLevel) e.gradeLevel = "Required";
    if (Object.keys(e).length) { setErrors(e); return; }

    const students: Student[] = form.bulkStudents
      ? form.bulkStudents.split("\n").map((n) => n.trim()).filter(Boolean).map((name) => ({ id: "s-" + uid(), name }))
      : [];

    addClassroom({ name: form.name, subject: form.subject, gradeLevel: form.gradeLevel, students });
    setForm({ name: "", subject: "", gradeLevel: "", bulkStudents: "" });
    setErrors({});
    setShowCreate(false);
  }

  function handleAddStudents(classroomId: string) {
    if (inputMode === "single") {
      if (!singleName.trim()) return;
      addStudentsToClassroom(classroomId, [{ id: "s-" + uid(), name: singleName.trim() }]);
      setSingleName("");
    } else {
      const names = bulkText.split("\n").map((n) => n.trim()).filter(Boolean);
      if (!names.length) return;
      addStudentsToClassroom(classroomId, names.map((name) => ({ id: "s-" + uid(), name })));
      setBulkText("");
    }
    setAddStudentMode(null);
  }

  function removeStudent(classroomId: string, studentId: string) {
    const cls = classrooms.find((c) => c.id === classroomId);
    if (!cls) return;
    updateClassroom(classroomId, { students: cls.students.filter((s) => s.id !== studentId) });
  }

  const gradeLevels = ["K", "1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th", "11th", "12th", "College"];
  const subjects = ["Math", "Science", "Biology", "Chemistry", "Physics", "English", "History", "Geography", "Art", "Music", "PE", "Computer Science", "Other"];

  return (
    <div style={{ maxWidth: "1000px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "24px" }}>
        <div>
          <h1 className="font-display gradient-text" style={{ fontSize: "20px", fontWeight: 700, letterSpacing: "0.04em", marginBottom: "4px" }}>
            CLASSROOMS
          </h1>
          <p style={{ color: "oklch(0.50 0.04 230)", fontSize: "14px" }}>
            {classrooms.length} classroom{classrooms.length !== 1 ? "s" : ""} · {classrooms.reduce((a, c) => a + c.students.length, 0)} total students
          </p>
        </div>
        <button
          onClick={() => setShowCreate(!showCreate)}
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
          <Plus size={15} /> New Classroom
        </button>
      </div>

      {/* Create Form */}
      {showCreate && (
        <div style={{ background: "var(--card)", border: "1px solid oklch(0.28 0.06 250)", borderRadius: "10px", padding: "20px", marginBottom: "20px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
            <h2 style={{ fontSize: "14px", fontWeight: 700, color: "oklch(0.80 0.06 230)" }}>New Classroom</h2>
            <button onClick={() => setShowCreate(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "oklch(0.50 0.04 230)" }}>
              <X size={18} />
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "14px", marginBottom: "14px" }}>
            <div>
              <label style={labelStyle}>Class Name *</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Period 4 — Physics"
                style={{ ...inputStyle, borderColor: errors.name ? "oklch(0.60 0.22 15)" : undefined }}
              />
              {errors.name && <span style={errorStyle}>{errors.name}</span>}
            </div>
            <div>
              <label style={labelStyle}>Subject *</label>
              <select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} style={selectStyle}>
                <option value="">Select subject...</option>
                {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              {errors.subject && <span style={errorStyle}>{errors.subject}</span>}
            </div>
            <div>
              <label style={labelStyle}>Grade Level *</label>
              <select value={form.gradeLevel} onChange={(e) => setForm({ ...form, gradeLevel: e.target.value })} style={selectStyle}>
                <option value="">Select grade...</option>
                {gradeLevels.map((g) => <option key={g} value={`${g} Grade`}>{g} Grade</option>)}
              </select>
              {errors.gradeLevel && <span style={errorStyle}>{errors.gradeLevel}</span>}
            </div>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <label style={labelStyle}>Add Student Names (optional — one per line)</label>
            <textarea
              value={form.bulkStudents}
              onChange={(e) => setForm({ ...form, bulkStudents: e.target.value })}
              placeholder={"Aaliyah Johnson\nBrandon Lee\nCarmen Rivera"}
              rows={4}
              style={textareaStyle}
            />
            {form.bulkStudents && (
              <p style={{ fontSize: "11px", color: "oklch(0.60 0.18 195)", marginTop: "4px" }}>
                {form.bulkStudents.split("\n").filter((n) => n.trim()).length} student{form.bulkStudents.split("\n").filter((n) => n.trim()).length !== 1 ? "s" : ""} will be added
              </p>
            )}
          </div>

          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
            <button onClick={() => setShowCreate(false)} style={cancelBtnStyle}>Cancel</button>
            <button onClick={handleCreate} style={primaryBtnStyle}>Create Classroom</button>
          </div>
        </div>
      )}

      {/* Classroom List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        {classrooms.map((cls) => {
          const isExpanded = expandedClass === cls.id;
          const clsAssignments = assignments.filter((a) => a.classroomId === cls.id);
          const gradedCount = clsAssignments.filter((a) => a.status === "graded").length;

          return (
            <div
              key={cls.id}
              style={{
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: "10px",
                overflow: "hidden",
                transition: "border-color 0.2s",
              }}
              className="glow-blue"
            >
              {/* Classroom Header */}
              <div
                style={{ padding: "16px 20px", cursor: "pointer", display: "flex", alignItems: "center", gap: "14px" }}
                onClick={() => setExpandedClass(isExpanded ? null : cls.id)}
              >
                <div
                  style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "8px",
                    background: "linear-gradient(135deg, oklch(0.55 0.22 250 / 0.2), oklch(0.62 0.20 195 / 0.2))",
                    border: "1px solid oklch(0.35 0.08 250)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Users size={20} color="oklch(0.65 0.18 250)" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "2px" }}>
                    <span style={{ fontSize: "15px", fontWeight: 700, color: "oklch(0.88 0.04 230)" }}>{cls.name}</span>
                    <span style={{ fontSize: "11px", color: "oklch(0.55 0.08 250)", background: "oklch(0.15 0.04 250)", padding: "2px 8px", borderRadius: "4px" }}>
                      {cls.gradeLevel}
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", color: "oklch(0.48 0.04 230)" }}>
                    {cls.subject} · {cls.students.length} students · {clsAssignments.length} assignments ({gradedCount} graded)
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteClassroom(cls.id); }}
                    style={{ background: "none", border: "none", cursor: "pointer", color: "oklch(0.50 0.04 230)", padding: "4px" }}
                    title="Delete classroom"
                  >
                    <Trash2 size={15} />
                  </button>
                  {isExpanded ? <ChevronUp size={18} color="oklch(0.50 0.04 230)" /> : <ChevronDown size={18} color="oklch(0.50 0.04 230)" />}
                </div>
              </div>

              {/* Expanded: student roster */}
              {isExpanded && (
                <div style={{ borderTop: "1px solid var(--border)", padding: "16px 20px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.55 0.04 230)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                      Student Roster ({cls.students.length})
                    </span>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        onClick={() => openGoogleAuth(cls.id)}
                        style={{ display: "flex", alignItems: "center", gap: "5px", padding: "5px 12px", background: "oklch(0.15 0.04 145)", border: "1px solid oklch(0.26 0.08 145)", borderRadius: "6px", cursor: "pointer", color: "oklch(0.68 0.18 145)", fontSize: "12px" }}
                      >
                        <ExternalLink size={12} /> Google Classroom
                      </button>
                      <button
                        onClick={() => setAddStudentMode(addStudentMode === cls.id ? null : cls.id)}
                        style={{ display: "flex", alignItems: "center", gap: "5px", padding: "5px 12px", background: "oklch(0.16 0.04 250)", border: "1px solid oklch(0.28 0.06 250)", borderRadius: "6px", cursor: "pointer", color: "oklch(0.70 0.15 250)", fontSize: "12px" }}
                      >
                        <UserPlus size={13} /> Add Students
                      </button>
                    </div>
                  </div>

                  {/* Add student panel */}
                  {addStudentMode === cls.id && (
                    <div style={{ background: "oklch(0.11 0.018 250)", border: "1px solid oklch(0.20 0.03 250)", borderRadius: "8px", padding: "14px", marginBottom: "14px" }}>
                      <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
                        {["single", "bulk"].map((mode) => (
                          <button
                            key={mode}
                            onClick={() => setInputMode(mode as "single" | "bulk")}
                            style={{
                              padding: "4px 12px",
                              border: `1px solid ${inputMode === mode ? "oklch(0.55 0.18 250)" : "oklch(0.22 0.03 250)"}`,
                              background: inputMode === mode ? "oklch(0.18 0.05 250)" : "transparent",
                              borderRadius: "5px",
                              cursor: "pointer",
                              fontSize: "12px",
                              color: inputMode === mode ? "oklch(0.70 0.15 250)" : "oklch(0.50 0.04 230)",
                            }}
                          >
                            {mode === "single" ? "One at a time" : "Bulk paste"}
                          </button>
                        ))}
                      </div>
                      {inputMode === "single" ? (
                        <div style={{ display: "flex", gap: "8px" }}>
                          <input value={singleName} onChange={(e) => setSingleName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleAddStudents(cls.id)} placeholder="Student name..." style={{ ...inputStyle, flex: 1 }} />
                          <button onClick={() => handleAddStudents(cls.id)} style={primaryBtnStyle}>Add</button>
                        </div>
                      ) : (
                        <div>
                          <textarea value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={"Aaliyah Johnson\nBrandon Lee\nCarmen Rivera"} rows={4} style={textareaStyle} />
                          <div style={{ display: "flex", gap: "8px", marginTop: "8px", justifyContent: "flex-end" }}>
                            <button onClick={() => setAddStudentMode(null)} style={cancelBtnStyle}>Cancel</button>
                            <button onClick={() => handleAddStudents(cls.id)} style={primaryBtnStyle}>
                              Add {bulkText.split("\n").filter((n) => n.trim()).length} Students
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Student grid */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: "8px" }}>
                    {cls.students.map((student, i) => (
                      <div
                        key={student.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "8px 10px",
                          background: "oklch(0.11 0.018 250)",
                          border: "1px solid oklch(0.18 0.022 250)",
                          borderRadius: "6px",
                        }}
                      >
                        <div
                          style={{
                            width: "26px",
                            height: "26px",
                            borderRadius: "50%",
                            background: `oklch(0.18 0.06 ${(i * 47 + 200) % 360})`,
                            border: `1px solid oklch(0.30 0.10 ${(i * 47 + 200) % 360})`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "10px",
                            fontWeight: 700,
                            color: `oklch(0.70 0.18 ${(i * 47 + 200) % 360})`,
                            flexShrink: 0,
                          }}
                        >
                          {student.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                        </div>
                        <span style={{ fontSize: "12px", color: "oklch(0.78 0.04 230)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {student.name}
                        </span>
                        <button
                          onClick={() => removeStudent(cls.id, student.id)}
                          style={{ background: "none", border: "none", cursor: "pointer", color: "oklch(0.40 0.04 230)", padding: "2px", flexShrink: 0 }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                    {cls.students.length === 0 && (
                      <div style={{ gridColumn: "1/-1", textAlign: "center", padding: "20px", color: "oklch(0.40 0.04 230)", fontSize: "13px" }}>
                        No students yet. Click "Add Students" to get started.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {classrooms.length === 0 && (
          <div style={{ textAlign: "center", padding: "60px 20px", color: "oklch(0.40 0.04 230)" }}>
            <Users size={40} style={{ margin: "0 auto 12px", opacity: 0.3 }} />
            <p style={{ fontSize: "15px", marginBottom: "8px" }}>No classrooms yet</p>
            <p style={{ fontSize: "13px" }}>Click "New Classroom" to get started</p>
          </div>
        )}
      </div>

      {/* Google Classroom Import Modal */}
      {googleImportClassroom && (
        <div
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: "24px" }}
          onClick={() => setGoogleImportClassroom(null)}
        >
          <div
            style={{ background: "oklch(0.13 0.025 250)", border: "1px solid oklch(0.26 0.06 250)", borderRadius: "12px", padding: "24px", width: "100%", maxWidth: "460px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
              <h2 style={{ fontSize: "15px", fontWeight: 700, color: "white" }}>Import from Google Classroom</h2>
              <button onClick={() => setGoogleImportClassroom(null)} style={{ background: "none", border: "none", color: "oklch(0.50 0.04 230)", cursor: "pointer" }}><X size={18} /></button>
            </div>

            {googleSuccess ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "12px", padding: "20px 0" }}>
                <CheckCircle2 size={40} color="#10b981" />
                <div style={{ fontSize: "14px", fontWeight: 600, color: "#10b981" }}>{googleSuccess}</div>
                <button onClick={() => setGoogleImportClassroom(null)} style={primaryBtnStyle}>Done</button>
              </div>
            ) : !googleToken ? (
              <div>
                <p style={{ fontSize: "13px", color: "oklch(0.60 0.04 230)", lineHeight: 1.6, marginBottom: "20px" }}>
                  Connect your Google account to import your class roster. This only requests read-only access to your Google Classroom rosters.
                </p>
                {googleError && (
                  <div style={{ display: "flex", gap: "8px", padding: "10px 14px", background: "oklch(0.18 0.06 15)", border: "1px solid oklch(0.30 0.12 15)", borderRadius: "8px", marginBottom: "14px", color: "#f87171", fontSize: "12px", alignItems: "center" }}>
                    <AlertCircle size={14} />
                    {googleError}
                  </div>
                )}
                <button
                  onClick={() => openGoogleAuth(googleImportClassroom)}
                  style={{ width: "100%", padding: "12px", background: "#fff", border: "none", borderRadius: "8px", color: "#1a1a1a", fontSize: "14px", fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "10px" }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                  Sign in with Google
                </button>
              </div>
            ) : (
              <div>
                <div style={{ marginBottom: "16px" }}>
                  <label style={labelStyle}>Select Google Classroom Course</label>
                  {googleCourses.length === 0 ? (
                    <p style={{ fontSize: "12px", color: "oklch(0.50 0.04 230)" }}>No active courses found in your Google Classroom account.</p>
                  ) : (
                    <select value={selectedCourse} onChange={(e) => setSelectedCourse(e.target.value)} style={{ ...selectStyle, width: "100%" }}>
                      <option value="">Select a course…</option>
                      {googleCourses.map((course) => (
                        <option key={course.id} value={course.id}>{course.name}{course.section ? ` — ${course.section}` : ""}</option>
                      ))}
                    </select>
                  )}
                </div>
                {googleError && (
                  <div style={{ display: "flex", gap: "8px", padding: "10px 14px", background: "oklch(0.18 0.06 15)", border: "1px solid oklch(0.30 0.12 15)", borderRadius: "8px", marginBottom: "14px", color: "#f87171", fontSize: "12px", alignItems: "center" }}>
                    <AlertCircle size={14} />
                    {googleError}
                  </div>
                )}
                <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                  <button onClick={() => { setGoogleToken(null); setGoogleCourses([]); }} style={cancelBtnStyle}>Back</button>
                  <button
                    onClick={importRoster}
                    disabled={!selectedCourse || googleImporting}
                    style={{ ...primaryBtnStyle, display: "flex", alignItems: "center", gap: "6px", opacity: (!selectedCourse || googleImporting) ? 0.6 : 1 }}
                  >
                    {googleImporting ? <RefreshCw size={13} style={{ animation: "spin 1s linear infinite" }} /> : <Users size={13} />}
                    {googleImporting ? "Importing…" : "Import Roster"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// Shared styles
const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "11px",
  fontWeight: 600,
  color: "oklch(0.55 0.04 230)",
  marginBottom: "5px",
  textTransform: "uppercase",
  letterSpacing: "0.06em",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 12px",
  background: "oklch(0.11 0.018 250)",
  border: "1px solid oklch(0.22 0.03 250)",
  borderRadius: "6px",
  color: "oklch(0.88 0.03 230)",
  fontSize: "13px",
  outline: "none",
};

const selectStyle: React.CSSProperties = {
  ...inputStyle,
  cursor: "pointer",
  appearance: "none",
};

const textareaStyle: React.CSSProperties = {
  ...inputStyle,
  resize: "vertical",
  fontFamily: "var(--font-mono)",
  lineHeight: 1.6,
};

const primaryBtnStyle: React.CSSProperties = {
  padding: "8px 18px",
  background: "linear-gradient(135deg, oklch(0.55 0.22 250), oklch(0.62 0.20 195))",
  border: "none",
  borderRadius: "6px",
  color: "white",
  fontSize: "13px",
  fontWeight: 600,
  cursor: "pointer",
  whiteSpace: "nowrap" as const,
};

const cancelBtnStyle: React.CSSProperties = {
  padding: "8px 16px",
  background: "transparent",
  border: "1px solid oklch(0.24 0.03 250)",
  borderRadius: "6px",
  color: "oklch(0.55 0.04 230)",
  fontSize: "13px",
  cursor: "pointer",
};

const errorStyle: React.CSSProperties = {
  fontSize: "11px",
  color: "oklch(0.65 0.22 15)",
  marginTop: "3px",
  display: "block",
};
