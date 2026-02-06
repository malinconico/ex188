const VALID_MODES = ['quiz', 'command'];
const VALID_DIFFICULTIES = ['easy', 'medium', 'hard'];
const VALID_DOMAINS = [
  'projects-and-access',
  'rbac-and-security',
  'workloads-and-deployments',
  'builds-and-images',
  'networking-and-routes',
  'storage',
  'operators',
  'troubleshooting',
  'templates-and-kustomize',
  'observability-logs-metrics'
];

/**
 * Validate question generation request body
 * @param {Object} body - Request body to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 */
function validateGenerate(body) {
  const errors = [];

  // Validate count
  if (typeof body.count !== 'number') {
    errors.push('count must be a number');
  } else if (body.count < 1 || body.count > 20) {
    errors.push('count must be between 1 and 20');
  }

  // Validate mode
  if (!body.mode || !VALID_MODES.includes(body.mode)) {
    errors.push(`mode must be one of: ${VALID_MODES.join(', ')}`);
  }

  // Validate domains (optional)
  if (body.domains !== undefined) {
    if (!Array.isArray(body.domains)) {
      errors.push('domains must be an array');
    } else {
      const invalidDomains = body.domains.filter(d => !VALID_DOMAINS.includes(d));
      if (invalidDomains.length > 0) {
        errors.push(`Invalid domains: ${invalidDomains.join(', ')}`);
      }
    }
  }

  // Validate difficulty (optional)
  if (body.difficulty !== undefined && !VALID_DIFFICULTIES.includes(body.difficulty)) {
    errors.push(`difficulty must be one of: ${VALID_DIFFICULTIES.join(', ')}`);
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate grading request body
 * @param {Object} body - Request body to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 */
function validateGrade(body) {
  const errors = [];

  // Validate mode
  if (!body.mode || !VALID_MODES.includes(body.mode)) {
    errors.push(`mode must be one of: ${VALID_MODES.join(', ')}`);
  }

  // Validate question object
  if (!body.question || typeof body.question !== 'object') {
    errors.push('question must be an object');
  } else {
    if (!body.question.id) {
      errors.push('question.id is required');
    }
    if (!body.question.prompt) {
      errors.push('question.prompt is required');
    }
    if (!body.question.domain) {
      errors.push('question.domain is required');
    }
  }

  // Validate userAnswer
  if (body.userAnswer === undefined || body.userAnswer === null) {
    errors.push('userAnswer is required');
  } else {
    const answerType = typeof body.userAnswer;
    const isValidType = answerType === 'string' ||
                       answerType === 'boolean' ||
                       Array.isArray(body.userAnswer);

    if (!isValidType) {
      errors.push('userAnswer must be a string, boolean, or array');
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Validate session save request body
 * @param {Object} body - Request body to validate
 * @returns {Object} { valid: boolean, errors: string[] }
 */
function validateSession(body) {
  const errors = [];

  // Validate mode
  if (!body.mode || !VALID_MODES.includes(body.mode)) {
    errors.push(`mode must be one of: ${VALID_MODES.join(', ')}`);
  }

  // Validate score
  if (typeof body.score !== 'number' || body.score < 0) {
    errors.push('score must be a non-negative number');
  }

  // Validate total
  if (typeof body.total !== 'number' || body.total < 1) {
    errors.push('total must be a positive number');
  }

  // Score should not exceed total
  if (body.score > body.total) {
    errors.push('score cannot exceed total');
  }

  // Validate results array
  if (!Array.isArray(body.results)) {
    errors.push('results must be an array');
  } else if (body.results.length !== body.total) {
    errors.push(`results array length (${body.results.length}) must match total (${body.total})`);
  } else {
    // Validate each result object
    body.results.forEach((result, index) => {
      if (!result.domain || !VALID_DOMAINS.includes(result.domain)) {
        errors.push(`result[${index}].domain is invalid`);
      }
      if (typeof result.correct !== 'boolean') {
        errors.push(`result[${index}].correct must be a boolean`);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors
  };
}

module.exports = {
  validateGenerate,
  validateGrade,
  validateSession,
  VALID_MODES,
  VALID_DIFFICULTIES,
  VALID_DOMAINS
};
