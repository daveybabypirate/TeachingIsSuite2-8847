import type { Assignment, GradedResponse, Student, Classroom } from "../store";
import { scoreToLetter } from "./exportCsv";

interface ReportData {
  student: Student;
  classroom: Classroom;
  assignments: Assignment[];
  responses: (GradedResponse & { assignmentTitle: string; assignmentDate: string })[];
  generatedDate: string;
}

export function printStudentReport(data: ReportData): void {
  const { student, classroom, assignments, responses, generatedDate } = data;

  if (responses.length === 0) {
    alert("No graded work found for this student.");
    return;
  }

  const avg = Math.round(responses.reduce((a, r) => a + r.score, 0) / responses.length);
  const overallGrade = scoreToLetter(avg);

  const allStrengths = [...new Set(responses.flatMap((r) => r.strengths ?? []))];
  const allWeaknesses = [...new Set(responses.flatMap((r) => r.weaknesses ?? []))];
  const allMissing = [...new Set(responses.flatMap((r) => r.missingConcepts ?? []))];

  // Score trend (first vs last)
  const scores = responses.map((r) => r.score);
  const trend = scores.length > 1 ? scores[scores.length - 1] - scores[0] : 0;
  const trendText = trend > 0 ? `+${trend} points improvement` : trend < 0 ? `${trend} points decline` : "Stable performance";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Student Progress Report — ${student.name}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }

  body {
    font-family: 'Georgia', 'Times New Roman', serif;
    font-size: 12pt;
    line-height: 1.6;
    color: #1a1a1a;
    background: white;
    padding: 0;
  }

  .page {
    max-width: 800px;
    margin: 0 auto;
    padding: 40px;
  }

  /* Header */
  .report-header {
    border-bottom: 3px solid #1a1a1a;
    padding-bottom: 20px;
    margin-bottom: 28px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
  }

  .report-title {
    font-size: 22pt;
    font-weight: bold;
    letter-spacing: 0.02em;
    text-transform: uppercase;
  }

  .report-subtitle {
    font-size: 10pt;
    color: #555;
    margin-top: 4px;
    font-family: 'Arial', sans-serif;
  }

  .report-meta {
    text-align: right;
    font-family: 'Arial', sans-serif;
    font-size: 10pt;
    color: #444;
    line-height: 1.8;
  }

  /* Student info box */
  .student-info {
    background: #f5f5f5;
    border: 1px solid #ddd;
    border-radius: 4px;
    padding: 16px 20px;
    margin-bottom: 24px;
    display: grid;
    grid-template-columns: 1fr 1fr 1fr 1fr;
    gap: 16px;
  }

  .info-item label {
    display: block;
    font-size: 8pt;
    font-weight: bold;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #666;
    font-family: 'Arial', sans-serif;
    margin-bottom: 3px;
  }

  .info-item value {
    display: block;
    font-size: 14pt;
    font-weight: bold;
    color: #1a1a1a;
  }

  .info-item .grade-value {
    font-size: 22pt;
    font-weight: bold;
  }

  .grade-a { color: #166534; }
  .grade-b { color: #1d4ed8; }
  .grade-c { color: #b45309; }
  .grade-d { color: #c2410c; }
  .grade-f { color: #b91c1c; }

  /* Section headers */
  h2 {
    font-size: 13pt;
    font-weight: bold;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    border-bottom: 1px solid #ccc;
    padding-bottom: 6px;
    margin-bottom: 14px;
    margin-top: 28px;
    font-family: 'Arial', sans-serif;
  }

  /* Score trend */
  .trend-row {
    display: flex;
    gap: 6px;
    align-items: center;
    margin-bottom: 8px;
    font-family: 'Arial', sans-serif;
    font-size: 10pt;
  }

  .trend-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #1a1a1a;
    flex-shrink: 0;
  }

  /* Strengths / Weaknesses */
  .two-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    margin-bottom: 20px;
  }

  .strength-box {
    border: 1px solid #86efac;
    border-radius: 4px;
    padding: 12px 16px;
    background: #f0fdf4;
  }

  .weakness-box {
    border: 1px solid #fca5a5;
    border-radius: 4px;
    padding: 12px 16px;
    background: #fef2f2;
  }

  .box-title {
    font-size: 9pt;
    font-weight: bold;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-family: 'Arial', sans-serif;
    margin-bottom: 8px;
  }

  .strength-box .box-title { color: #166534; }
  .weakness-box .box-title { color: #b91c1c; }

  ul.item-list {
    list-style: none;
    padding: 0;
  }

  ul.item-list li {
    font-size: 10.5pt;
    padding: 3px 0;
    padding-left: 14px;
    position: relative;
  }

  .strength-box ul.item-list li::before { content: "✓"; position: absolute; left: 0; color: #166534; }
  .weakness-box ul.item-list li::before { content: "○"; position: absolute; left: 0; color: #b91c1c; }

  /* Missing concepts */
  .missing-box {
    border: 1px solid #fed7aa;
    border-radius: 4px;
    padding: 12px 16px;
    background: #fff7ed;
    margin-bottom: 20px;
  }

  .missing-box .box-title { color: #b45309; }

  .tag {
    display: inline-block;
    background: #fed7aa;
    color: #7c2d12;
    padding: 2px 8px;
    border-radius: 3px;
    font-size: 9.5pt;
    margin: 3px 3px 3px 0;
    font-family: 'Arial', sans-serif;
  }

  /* Assignment table */
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5pt;
    margin-bottom: 8px;
  }

  thead th {
    text-align: left;
    padding: 8px 10px;
    font-size: 8.5pt;
    font-weight: bold;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    background: #f0f0f0;
    border-bottom: 2px solid #ccc;
    font-family: 'Arial', sans-serif;
    color: #444;
  }

  tbody tr { border-bottom: 1px solid #e5e5e5; }
  tbody tr:last-child { border-bottom: none; }

  tbody td {
    padding: 10px 10px;
    vertical-align: top;
  }

  .score-cell {
    font-weight: bold;
    font-family: 'Arial', sans-serif;
    white-space: nowrap;
  }

  .feedback-cell {
    font-size: 10pt;
    color: #444;
    font-style: italic;
  }

  /* Footer */
  .footer {
    margin-top: 40px;
    padding-top: 16px;
    border-top: 1px solid #ccc;
    font-size: 9pt;
    color: #777;
    font-family: 'Arial', sans-serif;
    display: flex;
    justify-content: space-between;
  }

  /* Print-specific */
  @media print {
    body { padding: 0; }
    .page { padding: 20px; max-width: 100%; }
    .no-print { display: none !important; }

    /* Avoid page breaks inside cards */
    .assignment-row { break-inside: avoid; }
    .two-col { break-inside: avoid; }
    .student-info { break-inside: avoid; }

    @page {
      margin: 0.75in;
      size: letter portrait;
    }
  }
</style>
</head>
<body>
<div class="page">

  <!-- Print button (hidden in print) -->
  <div class="no-print" style="margin-bottom: 20px; display: flex; gap: 10px;">
    <button onclick="window.print()" style="padding: 10px 20px; background: #1a1a1a; color: white; border: none; border-radius: 4px; font-size: 14px; font-weight: bold; cursor: pointer; font-family: Arial, sans-serif;">
      🖨 Print / Save as PDF
    </button>
    <button onclick="window.close()" style="padding: 10px 20px; background: white; color: #555; border: 1px solid #ccc; border-radius: 4px; font-size: 14px; cursor: pointer; font-family: Arial, sans-serif;">
      Close
    </button>
  </div>

  <!-- Header -->
  <div class="report-header">
    <div>
      <div class="report-title">Student Progress Report</div>
      <div class="report-subtitle">TeachersAREsuite · Academic Performance Analysis</div>
    </div>
    <div class="report-meta">
      <div><strong>Generated:</strong> ${generatedDate}</div>
      <div><strong>Classroom:</strong> ${classroom.name}</div>
      <div><strong>Subject:</strong> ${classroom.subject || "—"}</div>
    </div>
  </div>

  <!-- Student summary -->
  <div class="student-info">
    <div class="info-item">
      <label>Student</label>
      <value style="font-size: 14pt;">${student.name}</value>
    </div>
    <div class="info-item">
      <label>Overall Grade</label>
      <value class="grade-value grade-${overallGrade.toLowerCase()}">${overallGrade}</value>
    </div>
    <div class="info-item">
      <label>Average Score</label>
      <value>${avg}%</value>
    </div>
    <div class="info-item">
      <label>Assignments</label>
      <value>${responses.length}</value>
    </div>
  </div>

  <!-- Score trend -->
  <h2>Score Trend</h2>
  <div style="margin-bottom: 16px; font-family: Arial, sans-serif;">
    <div style="font-size: 11pt; color: #444; margin-bottom: 10px;">${trendText}</div>
    <div style="display: flex; align-items: flex-end; gap: 8px; height: 60px;">
      ${responses.map((r, i) => {
        const h = Math.max(6, Math.round((r.score / 100) * 54));
        const color = r.score >= 90 ? "#166534" : r.score >= 80 ? "#1d4ed8" : r.score >= 70 ? "#b45309" : "#b91c1c";
        return `<div style="display: flex; flex-direction: column; align-items: center; gap: 2px; flex: 1;">
          <div style="font-size: 8pt; font-weight: bold; color: ${color}; font-family: Arial;">${r.score}%</div>
          <div style="width: 100%; height: ${h}px; background: ${color}; border-radius: 2px; min-height: 6px;"></div>
        </div>`;
      }).join("")}
    </div>
    <div style="display: flex; gap: 8px; margin-top: 4px;">
      ${responses.map((r) => `<div style="flex: 1; font-size: 7.5pt; color: #777; text-align: center; font-family: Arial; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${r.assignmentTitle.slice(0, 12)}</div>`).join("")}
    </div>
  </div>

  <!-- Strengths & Weaknesses -->
  ${allStrengths.length > 0 || allWeaknesses.length > 0 ? `
  <h2>Strengths &amp; Areas for Growth</h2>
  <div class="two-col">
    <div class="strength-box">
      <div class="box-title">Demonstrated Strengths</div>
      ${allStrengths.length > 0
        ? `<ul class="item-list">${allStrengths.map((s) => `<li>${s}</li>`).join("")}</ul>`
        : '<p style="font-size:10pt;color:#666;font-style:italic;">None identified yet</p>'
      }
    </div>
    <div class="weakness-box">
      <div class="box-title">Areas for Improvement</div>
      ${allWeaknesses.length > 0
        ? `<ul class="item-list">${allWeaknesses.map((w) => `<li>${w}</li>`).join("")}</ul>`
        : '<p style="font-size:10pt;color:#666;font-style:italic;">None identified yet</p>'
      }
    </div>
  </div>` : ""}

  <!-- Missing concepts -->
  ${allMissing.length > 0 ? `
  <div class="missing-box">
    <div class="box-title">Missing / Underdeveloped Concepts</div>
    <div style="margin-top: 8px;">
      ${allMissing.map((m) => `<span class="tag">${m}</span>`).join("")}
    </div>
  </div>` : ""}

  <!-- Assignment breakdown -->
  <h2>Assignment Breakdown</h2>
  <table>
    <thead>
      <tr>
        <th style="width: 28%;">Assignment</th>
        <th style="width: 8%;">Score</th>
        <th style="width: 7%;">Grade</th>
        <th>Feedback</th>
      </tr>
    </thead>
    <tbody>
      ${responses.map((r) => `
      <tr class="assignment-row">
        <td style="font-weight: 600;">${r.assignmentTitle}</td>
        <td class="score-cell">${r.score}%</td>
        <td class="score-cell grade-${r.letterGrade?.toLowerCase() ?? "f"}">${r.letterGrade ?? "—"}</td>
        <td class="feedback-cell">${r.feedback || "—"}</td>
      </tr>`).join("")}
    </tbody>
  </table>

  <!-- Footer -->
  <div class="footer">
    <div>TeachersAREsuite · Student Progress Report</div>
    <div>Generated ${generatedDate} · Confidential</div>
  </div>

</div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=900,height=750,scrollbars=yes");
  if (!win) {
    alert("Pop-up blocked. Please allow pop-ups for this site.");
    return;
  }
  win.document.write(html);
  win.document.close();
}
