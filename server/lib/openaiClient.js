const OpenAI = require('openai');

let _client = null;

function getClient() {
  if (!_client) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error('OPENAI_API_KEY is not set');
    _client = new OpenAI({ apiKey });
  }
  return _client;
}

/**
 * Send a chat completion request to OpenAI and get JSON response.
 * @param {string} systemPrompt
 * @param {string} userPrompt
 * @param {string} model
 * @returns {Promise<Object>} Parsed JSON response
 */
async function chat(systemPrompt, userPrompt, model = 'gpt-4.1-mini') {
  try {
    const completion = await getClient().chat.completions.create({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7
    });

    const content = completion.choices[0]?.message?.content;

    if (!content) {
      throw new Error('No content received from OpenAI');
    }

    return JSON.parse(content);
  } catch (error) {
    // Handle OpenAI API errors
    if (error instanceof OpenAI.APIError) {
      console.error('OpenAI API Error:', {
        status: error.status,
        message: error.message,
        code: error.code,
        type: error.type
      });
      throw new Error(`OpenAI API error: ${error.message}`);
    }

    // Handle JSON parsing errors
    if (error instanceof SyntaxError) {
      console.error('JSON parsing error:', error.message);
      throw new Error('Invalid JSON response from OpenAI');
    }

    // Handle other errors
    console.error('Unexpected error in chat function:', error);
    throw error;
  }
}

module.exports = {
  chat
};
