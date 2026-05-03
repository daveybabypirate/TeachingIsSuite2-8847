import type { Assignment, GradedResponse, Classroom } from "../store";

function escapeCsv(val: string | number | null | undefined): string {
  if (val == null) return "";
  const s = String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadCsv(filename: string, rows: string[][]): void {
  const csv = rows.map((r) => r.map(escapeCsv).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Export a single assignment's grade list */
export function exportAssignmentCsv(assignment: Assignment, classroomName?: string): void {
  const header = ["Student Name", "Score", "Letter Grade", "Feedback", "Strengths", "Weaknesses", "Missing Concepts"];
  const rows: string[][] = [header];

  for (const r of assignment.gradedResponses) {
    rows.push([
      r.studentName,
      r.score != null ? String(r.score) : "",
      r.letterGrade ?? "",
      r.feedback ?? "",
      (r.strengths ?? []).join("; "),
      (r.weaknesses ?? []).join("; "),
      (r.missingConcepts ?? []).join("; "),
    ]);
  }

  const safe = (s: string) => s.replace(/[^a-z0-9_-]/gi, "_");
  downloadCsv(`grades_${safe(assignment.title)}.csv`, rows);
}

/** Export a classroom-wide grade matrix: one row per student, one col per assignment */
export function exportClassroomCsv(classroom: Classroom, assignments: Assignment[]): void {
  const clsAssignments = assignments.filter((a) => a.classroomId === classroom.id && a.gradedResponses.length > 0);

  if (clsAssignments.length === 0) {
    alert("No graded assignments to export for this classroom.");
    return;
  }

  // Build header row
  const header = ["Student Name", ...clsAssignments.map((a) => a.title), "Average Score", "Overall Grade"];
  const rows: string[][] = [header];

  // Collect all student ids across all assignments
  const studentMap = new Map<string, string>(); // id → name
  for (const asgn of clsAssignments) {
    for (const r of asgn.gradedResponses) {
      if (!studentMap.has(r.studentId)) studentMap.set(r.studentId, r.studentName);
    }
  }

  for (const [studentId, studentName] of studentMap) {
    const scores: (number | null)[] = clsAssignments.map((asgn) => {
      const r = asgn.gradedResponses.find((gr) => gr.studentId === studentId);
      return r?.score ?? null;
    });
    const validScores = scores.filter((s): s is number => s !== null);
    const avg = validScores.length ? Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length) : null;

    rows.push([
      studentName,
      ...scores.map((s) => (s != null ? String(s) : "—")),
      avg != null ? String(avg) : "—",
      avg != null ? scoreToLetter(avg) : "—",
    ]);
  }

  const safe = (s: string) => s.replace(/[^a-z0-9_-]/gi, "_");
  downloadCsv(`grades_${safe(classroom.name)}_${new Date().toISOString().slice(0, 10)}.csv`, rows);
}

export function scoreToLetter(score: number): string {
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}
