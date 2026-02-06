const express = require('express');
const router = express.Router();
const { chat } = require('../lib/openaiClient');
const { validateGenerate, VALID_DOMAINS } = require('../lib/validators');

/**
 * POST /api/generate
 * Generate EX280 exam questions using OpenAI
 */
router.post('/', async (req, res) => {
  try {
    // Validate request body
    const validation = validateGenerate(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        details: validation.errors
      });
    }

    const { count, mode, domains, difficulty } = req.body;

    // Build system prompt for question generation
    const systemPrompt = buildSystemPrompt(mode, domains, difficulty);
    const userPrompt = `Generate exactly ${count} unique EX280 exam questions following the specifications.`;

    // Call OpenAI
    const result = await chat(systemPrompt, userPrompt);

    // Validate response structure
    if (!result.items || !Array.isArray(result.items)) {
      throw new Error('Invalid response structure from LLM');
    }

    res.json(result);
  } catch (error) {
    console.error('Error in generate route:', error);
    res.status(500).json({
      error: 'Failed to generate questions',
      message: error.message
    });
  }
});

/**
 * Build system prompt for question generation
 */
function buildSystemPrompt(mode, domains, difficulty) {
  const targetDomains = domains && domains.length > 0 ? domains : VALID_DOMAINS;
  const difficultyLevel = difficulty || 'medium';

  let prompt = `You are an expert OpenShift certification exam question generator for the EX280 exam.

RESPONSE FORMAT:
You MUST respond with valid JSON in this exact format:
{
  "items": [
    { question objects here }
  ]
}

MODE: ${mode}
DIFFICULTY: ${difficultyLevel}
TARGET DOMAINS: ${targetDomains.join(', ')}

`;

  if (mode === 'quiz') {
    prompt += `QUIZ MODE SPECIFICATIONS:
Generate multiple-choice questions with these types:
- single_choice: One correct answer from 4 options
- multi_choice: Multiple correct answers from 4-6 options
- true_false: Boolean question

Each question MUST have this structure:
{
  "id": "unique-uuid-string",
  "mode": "quiz",
  "type": "single_choice" | "multi_choice" | "true_false",
  "domain": "one-of-the-target-domains",
  "prompt": "Clear, concise question text",
  "choices": ["Option A", "Option B", "Option C", "Option D"],
  "answer": "Option A" | ["Option A", "Option B"] | true | false
}

REQUIREMENTS:
- Questions must be technically accurate and exam-relevant
- Distribute questions across the target domains
- For single_choice: answer is a string matching one choice
- For multi_choice: answer is an array of strings matching 2+ choices
- For true_false: answer is a boolean, choices should be ["True", "False"]
- Choices should be plausible and test real understanding
`;
  } else if (mode === 'command') {
    prompt += `COMMAND MODE SPECIFICATIONS:
Generate command-line questions where users must type OpenShift/Kubernetes commands.

Each question MUST have this structure:
{
  "id": "unique-uuid-string",
  "mode": "command",
  "type": "command",
  "domain": "one-of-the-target-domains",
  "prompt": "Scenario description requiring a specific command",
  "idealAnswer": "oc command-here --flags",
  "acceptedVariants": [
    "kubectl equivalent",
    "alternative valid syntax",
    "shortened flag versions"
  ]
}

REQUIREMENTS:
- Focus on practical oc/kubectl/podman commands used in EX280
- Include realistic scenarios (create resources, troubleshoot, configure RBAC, etc.)
- idealAnswer should be the most direct/best-practice solution
- acceptedVariants should include valid alternatives (kubectl equivalents, different flag orders, etc.)
- Commands should be executable and syntactically correct
`;
  }

  // Add difficulty-specific guidance
  if (difficultyLevel === 'easy') {
    prompt += `
DIFFICULTY LEVEL: Easy
- Focus on basic concepts and straightforward scenarios
- Use common commands and simple configurations
- Questions should test fundamental understanding
`;
  } else if (difficultyLevel === 'medium') {
    prompt += `
DIFFICULTY LEVEL: Medium
- Include scenarios requiring multiple steps or deeper understanding
- Test practical application of concepts
- May involve troubleshooting or configuration tasks
`;
  } else if (difficultyLevel === 'hard') {
    prompt += `
DIFFICULTY LEVEL: Hard
- Complex scenarios requiring advanced knowledge
- Multi-step problems with edge cases
- Deep understanding of OpenShift architecture and best practices
- May involve debugging complex issues or optimizing configurations
`;
  }

  prompt += `

THE 10 EX280 DOMAINS:
1. projects-and-access: Project creation, user access, quotas, limits
2. rbac-and-security: Role-Based Access Control, SecurityContextConstraints, service accounts
3. workloads-and-deployments: Deployments, StatefulSets, DaemonSets, scaling, updates
4. builds-and-images: Source-to-Image (S2I), BuildConfigs, ImageStreams, container images
5. networking-and-routes: Services, Routes, Ingress, network policies
6. storage: PersistentVolumes, PersistentVolumeClaims, StorageClasses
7. operators: Operator Lifecycle Manager, installing/managing operators
8. troubleshooting: Debugging pods, logs, events, common issues
9. templates-and-kustomize: Templates, Kustomize, parameterization
10. observability-logs-metrics: Logging, monitoring, metrics, alerts

CRITICAL: Return ONLY valid JSON. No markdown, no explanations, just the JSON object.`;

  return prompt;
}

module.exports = router;
