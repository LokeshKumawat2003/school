/**
 * Quick sanity check for exam auto-scoring logic (no DB).
 * Run: node scripts/test-exam-scoring.js
 */

function getQuestionMarks(question, exam) {
  if (question.marks != null && question.marks >= 0) return question.marks;
  const n = (exam.questions || []).length;
  return n ? Math.round((exam.maxMarks || 100) / n) : 0;
}

function isChoiceAutoGradable(q) {
  return (
    q.type === 'choice' &&
    q.correctOptionIndex !== undefined &&
    q.correctOptionIndex !== null &&
    !Number.isNaN(Number(q.correctOptionIndex))
  );
}

function computeAutoMarks(exam, answers) {
  let total = 0;
  for (const q of exam.questions || []) {
    if (!isChoiceAutoGradable(q)) continue;
    const ans = answers.find((a) => String(a.questionId) === String(q._id));
    if (ans?.selectedOptionIndex === undefined || ans?.selectedOptionIndex === null) continue;
    if (Number(ans.selectedOptionIndex) === Number(q.correctOptionIndex)) {
      total += getQuestionMarks(q, exam);
    }
  }
  return total;
}

const exam = {
  maxMarks: 100,
  questions: [
    { _id: 'q1', type: 'choice', marks: 10, correctOptionIndex: 1, options: ['A', 'B', 'C'] },
    { _id: 'q2', type: 'choice', marks: 10, correctOptionIndex: 0, options: ['X', 'Y'] },
    { _id: 'q3', type: 'text', prompt: 'essay' },
  ],
};

const answers = [
  { questionId: 'q1', type: 'choice', selectedOptionIndex: 1 },
  { questionId: 'q2', type: 'choice', selectedOptionIndex: 1 },
  { questionId: 'q3', type: 'text', text: 'hello' },
];

const score = computeAutoMarks(exam, answers);
if (score !== 10) {
  console.error('FAIL: expected 10 marks (one correct MCQ), got', score);
  process.exit(1);
}

const allCorrect = computeAutoMarks(exam, [
  { questionId: 'q1', type: 'choice', selectedOptionIndex: 1 },
  { questionId: 'q2', type: 'choice', selectedOptionIndex: 0 },
]);
if (allCorrect !== 20) {
  console.error('FAIL: expected 20 marks (two correct), got', allCorrect);
  process.exit(1);
}

console.log('OK: exam auto-scoring tests passed');
