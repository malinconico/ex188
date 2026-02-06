const express = require('express');
const router = express.Router();
const { chat } = require('../lib/openaiClient');
const { validateGrade } = require('../lib/validators');

/**
 * POST /api/grade
 * Grade user's answer to a question
 */
router.post('/', async (req, res) => {
  try {
    // Validate request body
    const validation = validateGrade(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        details: validation.errors
      });
    }

    const { mode, question, userAnswer } = req.body;

    let result;

    if (mode === 'quiz') {
      result = await gradeQuiz(question, userAnswer);
    } else if (mode === 'command') {
      result = await gradeCommand(question, userAnswer);
    } else {
      return res.status(400).json({
        error: 'Invalid mode',
        message: 'Mode must be quiz or command'
      });
    }

    res.json(result);
  } catch (error) {
    console.error('Error in grade route:', error);
    res.status(500).json({
      error: 'Failed to grade answer',
      message: error.message
    });
  }
});

/**
 * Grade a quiz question
 * First check locally, then get LLM explanation
 */
async function gradeQuiz(question, userAnswer) {
  const correctAnswer = question.answer;
  let isCorrect = false;

  // Local comparison
  if (question.type === 'single_choice' || question.type === 'true_false') {
    isCorrect = userAnswer === correctAnswer;
  } else if (question.type === 'multi_choice') {
    // Compare arrays (order-independent)
    if (Array.isArray(userAnswer) && Array.isArray(correctAnswer)) {
      const sortedUser = [...userAnswer].sort();
      const sortedCorrect = [...correctAnswer].sort();
      isCorrect = sortedUser.length === sortedCorrect.length &&
                  sortedUser.every((val, idx) => val === sortedCorrect[idx]);
    }
  }

  // Get explanation from LLM
  const systemPrompt = `You are an expert OpenShift instructor providing concise feedback on exam questions.

Respond with valid JSON in this format:
{
  "explanation": "A clear 2-3 sentence explanation. If the answer is CORRECT, explain what the correct answer does/means and why it's important for OpenShift administration. If INCORRECT, explain why the user's answer is wrong and what the correct answer does."
}

Keep explanations clear, educational, practical, and focused on understanding the concept.`;

  const userPrompt = `Question: ${question.prompt}

Type: ${question.type}
Correct Answer: ${JSON.stringify(correctAnswer)}
User's Answer: ${JSON.stringify(userAnswer)}
Result: ${isCorrect ? 'Correct' : 'Incorrect'}

${question.choices ? `Choices: ${JSON.stringify(question.choices)}` : ''}

${isCorrect
  ? 'The user answered CORRECTLY. Explain what this answer means, what it does in OpenShift, and why it matters for the EX280 exam.'
  : 'The user answered INCORRECTLY. Explain why their answer is wrong and what the correct answer does.'}`;

  try {
    const llmResponse = await chat(systemPrompt, userPrompt);

    return {
      isCorrect,
      score: isCorrect ? 1 : 0,
      correctAnswer: correctAnswer,
      explanation: llmResponse.explanation || 'No explanation available.'
    };
  } catch (error) {
    // Fallback if LLM fails
    return {
      isCorrect,
      score: isCorrect ? 1 : 0,
      correctAnswer: correctAnswer,
      explanation: isCorrect
        ? 'Your answer is correct!'
        : `The correct answer is: ${JSON.stringify(correctAnswer)}`
    };
  }
}

/**
 * Grade a command question using LLM
 */
async function gradeCommand(question, userAnswer) {
  const systemPrompt = `You are an expert OpenShift command-line evaluator for the EX280 exam.

Evaluate if a user's command accomplishes the required task. Consider:
- Correct command syntax
- Appropriate flags and options
- Alternative valid approaches (kubectl vs oc, short vs long flags)
- Whether the command achieves the stated goal

Respond with valid JSON in this format:
{
  "isCorrect": true or false,
  "score": 1 or 0,
  "idealAnswer": "the best-practice command",
  "acceptedVariants": ["alternative 1", "alternative 2"],
  "explanation": "A clear 2-4 sentence explanation. If CORRECT: explain what this command does step-by-step, what flags mean, and why it's the right approach. If INCORRECT: explain what's wrong with their command and what the correct command does."
}

Be fair and accept valid alternatives. Focus on whether the command would work, not just exact syntax matching.
Always provide educational explanations that help users understand what the command actually does.`;

  const userPrompt = `Task: ${question.prompt}

${question.idealAnswer ? `Ideal Answer: ${question.idealAnswer}` : ''}
${question.acceptedVariants ? `Accepted Variants: ${JSON.stringify(question.acceptedVariants)}` : ''}

User's Command: ${userAnswer}

Evaluate this command. In your explanation:
- If correct: Explain what each part of the command does (command, flags, arguments) and why it solves the task
- If incorrect: Explain what's wrong and what the correct command does step-by-step`;

  try {
    const result = await chat(systemPrompt, userPrompt);

    // Ensure required fields
    return {
      isCorrect: Boolean(result.isCorrect),
      score: result.isCorrect ? 1 : 0,
      idealAnswer: result.idealAnswer || question.idealAnswer || '',
      acceptedVariants: result.acceptedVariants || question.acceptedVariants || [],
      explanation: result.explanation || 'No explanation available.'
    };
  } catch (error) {
    throw new Error(`Failed to grade command: ${error.message}`);
  }
}

module.exports = router;
