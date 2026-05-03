import { useState } from "react";
import { useStore } from "../store";
import { BarChart3, TrendingUp, TrendingDown, AlertCircle, CheckCircle2, User, ArrowRight, Download, Printer } from "lucide-react";
import { Gradebadge, ScoreBar } from "../components/ui/GradeBadge";
import { exportClassroomCsv, exportAssignmentCsv } from "../lib/exportCsv";
import { printStudentReport } from "../lib/printReport";

export default function Insights() {
  const classrooms = useStore((s) => s.classrooms);
  const assignments = useStore((s) => s.assignments);
  const [selectedClassroomId, setSelectedClassroomId] = useState(classrooms[0]?.id ?? "");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [view, setView] = useState<"class" | "student">("class");

  const gradedAssignments = assignments.filter((a) => a.status === "graded");
  const clsAssignments = gradedAssignments.filter((a) => a.classroomId === selectedClassroomId);
  const selectedClassroom = classrooms.find((c) => c.id === selectedClassroomId);

  const allResponses = clsAssignments.flatMap((a) => a.gradedResponses);
  const avg = allResponses.length ? Math.round(allResponses.reduce((a, r) => a + r.score, 0) / allResponses.length) : null;

  // Grade distribution
  const gradeDistribution = allResponses.reduce((acc, r) => {
    acc[r.letterGrade] = (acc[r.letterGrade] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Common weaknesses
  const allWeaknesses = allResponses.flatMap((r) => r.weaknesses);
  const weaknessCount = allWeaknesses.reduce((acc, w) => { acc[w] = (acc[w] || 0) + 1; return acc; }, {} as Record<string, number>);
  const topWeaknesses = Object.entries(weaknessCount).sort((a, b) => b[1] - a[1]).slice(0, 5);

  // Common strengths
  const allStrengths = allResponses.flatMap((r) => r.strengths);
  const strengthCount = allStrengths.reduce((acc, s) => { acc[s] = (acc[s] || 0) + 1; return acc; }, {} as Record<string, number>);
  const topStrengths = Object.entries(strengthCount).sort((a, b) => b[1] - a[1]).slice(0, 5);

  // Missing concepts
  const allMissing = allResponses.flatMap((r) => r.missingConcepts);
  const missingCount = allMissing.reduce((acc, m) => { acc[m] = (acc[m] || 0) + 1; return acc; }, {} as Record<string, number>);
  const topMissing = Object.entries(missingCount).sort((a, b) => b[1] - a[1]).slice(0, 6);

  // Per-student for class view
  const studentStats = selectedClassroom?.students.map((student) => {
    const studentResponses = clsAssignments.flatMap((a) => a.gradedResponses.filter((r) => r.studentId === student.id));
    const sAvg = studentResponses.length ? Math.round(studentResponses.reduce((a, r) => a + r.score, 0) / studentResponses.length) : null;
    const sGrade = sAvg !== null ? (sAvg >= 90 ? "A" : sAvg >= 80 ? "B" : sAvg >= 70 ? "C" : sAvg >= 60 ? "D" : "F") : null;
    const sMissing = [...new Set(studentResponses.flatMap((r) => r.missingConcepts))];
    return { student, avg: sAvg, grade: sGrade, responses: studentResponses, missingConcepts: sMissing };
  }) ?? [];

  // Student-level view
  const selectedStudentData = selectedStudentId
    ? studentStats.find((s) => s.student.id === selectedStudentId)
    : null;

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
      {/* Header */}
      <div style={{ marginBottom: "24px" }}>
        <h1 className="font-display gradient-text" style={{ fontSize: "20px", fontWeight: 700, letterSpacing: "0.04em", marginBottom: "4px" }}>
          INSIGHTS
        </h1>
        <p style={{ color: "oklch(0.50 0.04 230)", fontSize: "14px" }}>
          Class-wide and student-level performance analysis
        </p>
      </div>

      {/* Controls */}
      <div style={{ display: "flex", gap: "10px", marginBottom: "20px", alignItems: "center", flexWrap: "wrap" }}>
        <select value={selectedClassroomId} onChange={(e) => { setSelectedClassroomId(e.target.value); setSelectedStudentId(""); }} style={selectStyle}>
          {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <div style={{ display: "flex", background: "var(--card)", border: "1px solid var(--border)", borderRadius: "7px", overflow: "hidden" }}>
          {[
            { key: "class", label: "Class View", icon: BarChart3 },
            { key: "student", label: "Student View", icon: User },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setView(key as "class" | "student")}
              style={{
                padding: "7px 16px",
                background: view === key ? "oklch(0.18 0.05 250)" : "transparent",
                border: "none",
                color: view === key ? "oklch(0.70 0.15 250)" : "oklch(0.50 0.04 230)",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        {view === "student" && (
          <select value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} style={selectStyle}>
            <option value="">Select student...</option>
            {studentStats.map((s) => (
              <option key={s.student.id} value={s.student.id}>
                {s.student.name}{s.avg !== null ? ` — ${s.avg}%` : " — No data"}
              </option>
            ))}
          </select>
        )}

        {/* Action buttons */}
        <div style={{ marginLeft: "auto", display: "flex", gap: "8px" }}>
          {view === "class" && selectedClassroom && clsAssignments.length > 0 && (
            <button
              onClick={() => exportClassroomCsv(selectedClassroom, assignments)}
              style={{ display: "flex", alignItems: "center", gap: "6px", padding: "7px 14px", background: "oklch(0.14 0.04 145)", border: "1px solid oklch(0.28 0.10 145)", borderRadius: "7px", color: "oklch(0.68 0.18 145)", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
            >
              <Download size={13} /> Export Class CSV
            </button>
          )}
          {view === "student" && selectedStudentData && selectedClassroom && (
            <>
              <button
                onClick={() => {
                  // Export just this student's data as CSV
                  const rows = [["Student Name", "Assignment", "Score", "Letter Grade", "Feedback"]];
                  for (const r of selectedStudentData.responses as any[]) {
                    const asgn = clsAssignments.find((a) => a.gradedResponses.some((gr: any) => gr.studentId === r.studentId && gr.score === r.score));
                    rows.push([selectedStudentData.student.name, asgn?.title ?? "—", String(r.score), r.letterGrade ?? "—", r.feedback ?? ""]);
                  }
                  const csv = rows.map((r) => r.map((v) => v.includes(",") || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v).join(",")).join("\n");
                  const blob = new Blob([csv], { type: "text/csv" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url; a.download = `grades_${selectedStudentData.student.name.replace(/ /g, "_")}.csv`; a.click();
                  URL.revokeObjectURL(url);
                }}
                style={{ display: "flex", alignItems: "center", gap: "6px", padding: "7px 14px", background: "oklch(0.14 0.04 145)", border: "1px solid oklch(0.28 0.10 145)", borderRadius: "7px", color: "oklch(0.68 0.18 145)", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
              >
                <Download size={13} /> Export CSV
              </button>
              <button
                onClick={() => {
                  const responses = (selectedStudentData.responses as any[]).map((r) => {
                    const asgn = clsAssignments.find((a) => a.gradedResponses.some((gr: any) => gr.studentId === r.studentId && gr.score === r.score));
                    return { ...r, assignmentTitle: asgn?.title ?? "Assignment", assignmentDate: asgn?.createdAt ?? new Date().toISOString() };
                  });
                  printStudentReport({
                    student: selectedStudentData.student,
                    classroom: selectedClassroom,
                    assignments: clsAssignments,
                    responses,
                    generatedDate: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
                  });
                }}
                style={{ display: "flex", alignItems: "center", gap: "6px", padding: "7px 14px", background: "oklch(0.16 0.04 250)", border: "1px solid oklch(0.28 0.08 250)", borderRadius: "7px", color: "oklch(0.70 0.18 250)", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}
              >
                <Printer size={13} /> Print Report
              </button>
            </>
          )}
        </div>
      </div>

      {clsAssignments.length === 0 ? (
        <div style={{ textAlign: "center", padding: "60px 20px", color: "oklch(0.40 0.04 230)", background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px" }}>
          <BarChart3 size={40} style={{ margin: "0 auto 12px", opacity: 0.3 }} />
          <p style={{ fontSize: "15px", marginBottom: "8px" }}>No graded data for this classroom yet</p>
          <p style={{ fontSize: "13px" }}>Complete the Import & Grade flow to see insights</p>
        </div>
      ) : view === "class" ? (
        <ClassInsights
          avg={avg}
          allResponses={allResponses}
          gradeDistribution={gradeDistribution}
          topWeaknesses={topWeaknesses}
          topStrengths={topStrengths}
          topMissing={topMissing}
          studentStats={studentStats}
          clsAssignments={clsAssignments}
          onSelectStudent={(id) => { setSelectedStudentId(id); setView("student"); }}
        />
      ) : selectedStudentData ? (
        <StudentInsights data={selectedStudentData} clsAssignments={clsAssignments} classAvg={avg} classroom={selectedClassroom} />
      ) : (
        <div style={{ textAlign: "center", padding: "60px 20px", color: "oklch(0.40 0.04 230)", background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px" }}>
          <User size={40} style={{ margin: "0 auto 12px", opacity: 0.3 }} />
          <p>Select a student to view individual insights</p>
        </div>
      )}
    </div>
  );
}

function ClassInsights({ avg, allResponses, gradeDistribution, topWeaknesses, topStrengths, topMissing, studentStats, clsAssignments, onSelectStudent }: any) {
  const maxGrade = Math.max(...Object.values(gradeDistribution as Record<string, number>), 1);

  return (
    <div>
      {/* Top stats */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "14px", marginBottom: "20px" }}>
        {[
          { label: "Class Average", value: avg !== null ? `${avg}%` : "—", color: avg !== null && avg >= 80 ? "oklch(0.68 0.20 145)" : avg !== null && avg >= 65 ? "oklch(0.75 0.18 60)" : "oklch(0.65 0.22 15)" },
          { label: "Total Responses", value: allResponses.length, color: "oklch(0.65 0.18 250)" },
          { label: "Passing (≥70)", value: allResponses.filter((r: any) => r.score >= 70).length, color: "oklch(0.68 0.20 145)" },
          { label: "Needs Support (<65)", value: allResponses.filter((r: any) => r.score < 65).length, color: "oklch(0.65 0.22 15)" },
        ].map((s) => (
          <div key={s.label} style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px", padding: "16px", textAlign: "center" }}>
            <div className="font-display" style={{ fontSize: "26px", fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: "11px", color: "oklch(0.48 0.04 230)", textTransform: "uppercase", letterSpacing: "0.06em", marginTop: "2px" }}>{s.label}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px", marginBottom: "20px" }}>
        {/* Grade Distribution */}
        <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
          <h3 style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.65 0.08 230)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "16px" }}>
            Grade Distribution
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {["A", "B", "C", "D", "F"].map((grade) => {
              const count = (gradeDistribution as Record<string, number>)[grade] || 0;
              const pct = allResponses.length ? Math.round((count / allResponses.length) * 100) : 0;
              return (
                <div key={grade} style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Gradebadge grade={grade} />
                  <div style={{ flex: 1, height: "8px", background: "oklch(0.17 0.02 250)", borderRadius: "4px", overflow: "hidden" }}>
                    <div style={{
                      height: "100%",
                      width: `${pct}%`,
                      background: grade === "A" ? "oklch(0.65 0.20 145)" : grade === "B" ? "oklch(0.62 0.20 250)" : grade === "C" ? "oklch(0.70 0.18 60)" : grade === "D" ? "oklch(0.65 0.18 30)" : "oklch(0.60 0.22 15)",
                      borderRadius: "4px",
                      transition: "width 0.5s ease",
                    }} />
                  </div>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "oklch(0.60 0.04 230)", fontFamily: "var(--font-mono)", minWidth: "24px" }}>{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Top Weaknesses */}
        <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
          <h3 style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.65 0.08 230)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "16px", display: "flex", alignItems: "center", gap: "6px" }}>
            <TrendingDown size={13} color="oklch(0.65 0.22 15)" /> Common Weaknesses
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {topWeaknesses.length === 0 ? (
              <div style={{ fontSize: "12px", color: "oklch(0.45 0.04 230)" }}>No data yet</div>
            ) : (
              topWeaknesses.map(([weakness, count]: [string, number]) => (
                <div key={weakness} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <div style={{ flex: 1, fontSize: "12px", color: "oklch(0.70 0.04 230)" }}>{weakness}</div>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "oklch(0.62 0.18 15)", background: "oklch(0.14 0.05 15)", padding: "2px 8px", borderRadius: "4px", fontFamily: "var(--font-mono)" }}>
                    {count} students
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Top Strengths */}
        <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px", padding: "18px" }}>
          <h3 style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.65 0.08 230)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "16px", display: "flex", alignItems: "center", gap: "6px" }}>
            <TrendingUp size={13} color="oklch(0.68 0.20 145)" /> Common Strengths
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {topStrengths.length === 0 ? (
              <div style={{ fontSize: "12px", color: "oklch(0.45 0.04 230)" }}>No data yet</div>
            ) : (
              topStrengths.map(([strength, count]: [string, number]) => (
                <div key={strength} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <div style={{ flex: 1, fontSize: "12px", color: "oklch(0.70 0.04 230)" }}>{strength}</div>
                  <span style={{ fontSize: "11px", fontWeight: 700, color: "oklch(0.62 0.18 145)", background: "oklch(0.13 0.05 145)", padding: "2px 8px", borderRadius: "4px", fontFamily: "var(--font-mono)" }}>
                    {count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Missing Concepts */}
      {topMissing.length > 0 && (
        <div style={{ background: "var(--card)", border: "1px solid oklch(0.25 0.08 60)", borderRadius: "10px", padding: "18px", marginBottom: "20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px" }}>
            <AlertCircle size={15} color="oklch(0.75 0.18 60)" />
            <h3 style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.75 0.18 60)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Suggested Reteaching Focus — Missing Concepts
            </h3>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            {topMissing.map(([concept, count]: [string, number]) => (
              <div key={concept} style={{ padding: "6px 14px", background: "oklch(0.14 0.05 60 / 0.4)", border: "1px solid oklch(0.30 0.10 60)", borderRadius: "20px", fontSize: "12px", color: "oklch(0.75 0.16 60)", display: "flex", alignItems: "center", gap: "6px" }}>
                <span>{concept}</span>
                <span style={{ fontSize: "10px", color: "oklch(0.55 0.10 60)", fontFamily: "var(--font-mono)" }}>×{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Per-student table */}
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px", overflow: "hidden" }}>
        <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)" }}>
          <h3 style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.65 0.08 230)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
            Student Performance Summary
          </h3>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border)" }}>
                {["Student", "Avg Score", "Grade", "Responses", "Missing Concepts", ""].map((h) => (
                  <th key={h} style={{ textAlign: "left", padding: "10px 16px", fontSize: "10px", fontWeight: 700, color: "oklch(0.50 0.04 230)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {studentStats.filter((s: any) => s.responses.length > 0).sort((a: any, b: any) => (b.avg ?? 0) - (a.avg ?? 0)).map((s: any) => (
                <tr key={s.student.id} style={{ borderBottom: "1px solid oklch(0.14 0.02 250)" }}>
                  <td style={{ padding: "12px 16px", fontSize: "13px", fontWeight: 600, color: "oklch(0.85 0.04 230)" }}>{s.student.name}</td>
                  <td style={{ padding: "12px 16px" }}>{s.avg !== null ? <ScoreBar score={s.avg} /> : <span style={{ color: "oklch(0.42 0.04 230)", fontSize: "12px" }}>No data</span>}</td>
                  <td style={{ padding: "12px 16px" }}>{s.grade ? <Gradebadge grade={s.grade} /> : "—"}</td>
                  <td style={{ padding: "12px 16px", fontSize: "12px", color: "oklch(0.55 0.04 230)", fontFamily: "var(--font-mono)" }}>{s.responses.length}</td>
                  <td style={{ padding: "12px 16px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                      {s.missingConcepts.slice(0, 3).map((m: string) => (
                        <span key={m} style={{ fontSize: "11px", color: "oklch(0.62 0.16 60)", background: "oklch(0.13 0.04 60)", padding: "1px 7px", borderRadius: "3px" }}>{m}</span>
                      ))}
                    </div>
                  </td>
                  <td style={{ padding: "12px 16px" }}>
                    <button onClick={() => onSelectStudent(s.student.id)} style={{ fontSize: "11px", color: "oklch(0.60 0.15 250)", background: "oklch(0.15 0.04 250)", border: "1px solid oklch(0.25 0.06 250)", padding: "4px 10px", borderRadius: "5px", cursor: "pointer", display: "flex", alignItems: "center", gap: "4px" }}>
                      View <ArrowRight size={11} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StudentInsights({ data, clsAssignments, classAvg, classroom }: { data: any; clsAssignments: any[]; classAvg: number | null; classroom?: any }) {
  const responses = data.responses as any[];
  const recentScores = [...responses].sort((a, b) => 0).slice(-5);

  return (
    <div>
      {/* Student header */}
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px", padding: "20px", marginBottom: "20px", display: "flex", alignItems: "center", gap: "16px" }}>
        <div style={{
          width: "56px",
          height: "56px",
          borderRadius: "50%",
          background: "linear-gradient(135deg, oklch(0.20 0.08 250), oklch(0.25 0.10 195))",
          border: "2px solid oklch(0.35 0.10 250)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "18px",
          fontWeight: 700,
          color: "oklch(0.75 0.18 250)",
          flexShrink: 0,
        }}>
          {data.student.name.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: "18px", fontWeight: 700, color: "white", marginBottom: "4px" }}>{data.student.name}</div>
          <div style={{ display: "flex", gap: "16px", fontSize: "12px", color: "oklch(0.52 0.04 230)" }}>
            <span>{responses.length} assignment{responses.length !== 1 ? "s" : ""} graded</span>
            {data.avg !== null && <span>Current avg: <strong style={{ color: data.avg >= 80 ? "oklch(0.68 0.20 145)" : data.avg >= 65 ? "oklch(0.75 0.18 60)" : "oklch(0.65 0.22 15)" }}>{data.avg}%</strong></span>}
            {classAvg !== null && <span>Class avg: <strong style={{ color: "oklch(0.60 0.15 250)" }}>{classAvg}%</strong></span>}
          </div>
        </div>
        {data.grade && <Gradebadge grade={data.grade} score={data.avg} />}
        {classroom && (
          <button
            onClick={() => {
              const responses = (data.responses as any[]).map((r: any) => {
                const asgn = clsAssignments.find((a: any) => a.gradedResponses.some((gr: any) => gr.studentId === r.studentId && gr.score === r.score));
                return { ...r, assignmentTitle: asgn?.title ?? "Assignment", assignmentDate: asgn?.createdAt ?? new Date().toISOString() };
              });
              printStudentReport({
                student: data.student,
                classroom,
                assignments: clsAssignments,
                responses,
                generatedDate: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
              });
            }}
            style={{ display: "flex", alignItems: "center", gap: "6px", padding: "8px 14px", background: "oklch(0.16 0.04 250)", border: "1px solid oklch(0.28 0.08 250)", borderRadius: "7px", color: "oklch(0.70 0.18 250)", fontSize: "12px", fontWeight: 600, cursor: "pointer", flexShrink: 0 }}
          >
            <Printer size={13} /> Print Report
          </button>
        )}
      </div>

      {responses.length === 0 ? (
        <div style={{ textAlign: "center", padding: "40px 20px", color: "oklch(0.40 0.04 230)", background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px" }}>
          No graded work for this student yet
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "20px" }}>
          {/* Strengths */}
          <div style={{ background: "var(--card)", border: "1px solid oklch(0.25 0.08 145)", borderRadius: "10px", padding: "18px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "14px" }}>
              <CheckCircle2 size={14} color="oklch(0.68 0.20 145)" />
              <h3 style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.68 0.20 145)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Strengths</h3>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {[...new Set(responses.flatMap((r) => r.strengths as string[]))].map((s) => (
                <div key={s} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "oklch(0.72 0.04 230)" }}>
                  <span style={{ color: "oklch(0.68 0.20 145)", fontSize: "16px", lineHeight: 1 }}>+</span>
                  {s}
                </div>
              ))}
            </div>
          </div>

          {/* Weaknesses */}
          <div style={{ background: "var(--card)", border: "1px solid oklch(0.25 0.08 15)", borderRadius: "10px", padding: "18px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "14px" }}>
              <AlertCircle size={14} color="oklch(0.65 0.22 15)" />
              <h3 style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.65 0.22 15)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Areas to Improve</h3>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              {[...new Set(responses.flatMap((r) => r.weaknesses as string[]))].map((w) => (
                <div key={w} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "oklch(0.72 0.04 230)" }}>
                  <span style={{ color: "oklch(0.65 0.22 15)", fontSize: "16px", lineHeight: 1 }}>−</span>
                  {w}
                </div>
              ))}
              {data.missingConcepts.length > 0 && (
                <div style={{ marginTop: "8px", paddingTop: "8px", borderTop: "1px solid oklch(0.18 0.02 250)" }}>
                  <div style={{ fontSize: "10px", fontWeight: 700, color: "oklch(0.50 0.08 60)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: "6px" }}>Missing Concepts</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
                    {data.missingConcepts.map((m: string) => (
                      <span key={m} style={{ fontSize: "11px", color: "oklch(0.65 0.16 60)", background: "oklch(0.14 0.05 60)", padding: "2px 8px", borderRadius: "4px" }}>{m}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Assignment history */}
      {responses.length > 0 && (
        <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "10px", overflow: "hidden" }}>
          <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)" }}>
            <h3 style={{ fontSize: "12px", fontWeight: 700, color: "oklch(0.65 0.08 230)", textTransform: "uppercase", letterSpacing: "0.08em" }}>Assignment History</h3>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)" }}>
                  {["Assignment", "Score", "Grade", "Feedback", "Adjusted"].map((h) => (
                    <th key={h} style={{ textAlign: "left", padding: "10px 16px", fontSize: "10px", fontWeight: 700, color: "oklch(0.50 0.04 230)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {responses.map((r: any, i: number) => {
                  const asgn = clsAssignments.find((a) => a.gradedResponses.some((gr: any) => gr.studentId === r.studentId && gr.score === r.score));
                  return (
                    <tr key={i} style={{ borderBottom: "1px solid oklch(0.14 0.02 250)" }}>
                      <td style={{ padding: "12px 16px", fontSize: "13px", fontWeight: 600, color: "oklch(0.82 0.04 230)" }}>{asgn?.title ?? `Assignment ${i + 1}`}</td>
                      <td style={{ padding: "12px 16px" }}><ScoreBar score={r.score} /></td>
                      <td style={{ padding: "12px 16px" }}><Gradebadge grade={r.letterGrade} /></td>
                      <td style={{ padding: "12px 16px", fontSize: "12px", color: "oklch(0.58 0.04 230)", maxWidth: "250px" }}>{r.feedback}</td>
                      <td style={{ padding: "12px 16px" }}>
                        {r.manuallyAdjusted ? (
                          <span style={{ fontSize: "11px", color: "oklch(0.65 0.15 60)", background: "oklch(0.15 0.05 60)", padding: "2px 7px", borderRadius: "3px" }}>Yes</span>
                        ) : (
                          <span style={{ fontSize: "11px", color: "oklch(0.42 0.04 230)" }}>AI</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

const selectStyle: React.CSSProperties = { padding: "8px 12px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: "6px", color: "oklch(0.88 0.03 230)", fontSize: "13px", outline: "none", cursor: "pointer", minWidth: "180px" };
