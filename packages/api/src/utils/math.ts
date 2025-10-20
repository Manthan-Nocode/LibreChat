/**
 * Safe arithmetic expression parser that doesn't use eval() or new Function()
 * Supports: +, -, *, /, %, parentheses with proper operator precedence
 *
 * @param expr - The arithmetic expression to parse
 * @returns The evaluated result
 */
function parseArithmeticExpression(expr: string): number {
  let pos = 0;

  const peek = (): string => expr[pos] || '';
  const consume = (): string => expr[pos++] || '';
  const skipWhitespace = () => {
    while (pos < expr.length && /\s/.test(expr[pos])) pos++;
  };

  // Parse a number
  const parseNumber = (): number => {
    skipWhitespace();
    let numStr = '';
    while (pos < expr.length && /[\d.]/.test(expr[pos])) {
      numStr += consume();
    }
    if (numStr === '') throw new Error('Expected number');
    return parseFloat(numStr);
  };

  // Parse factor (number or parenthesized expression)
  const parseFactor = (): number => {
    skipWhitespace();
    if (peek() === '(') {
      consume(); // '('
      const result = parseExpression();
      skipWhitespace();
      if (consume() !== ')') throw new Error('Expected )');
      return result;
    }
    if (peek() === '-') {
      consume(); // '-'
      return -parseFactor();
    }
    if (peek() === '+') {
      consume(); // '+'
      return parseFactor();
    }
    return parseNumber();
  };

  // Parse term (multiplication, division, modulo)
  const parseTerm = (): number => {
    let result = parseFactor();
    skipWhitespace();
    while (pos < expr.length) {
      const op = peek();
      if (op === '*' || op === '/' || op === '%') {
        consume();
        const right = parseFactor();
        if (op === '*') result *= right;
        else if (op === '/') result /= right;
        else if (op === '%') result %= right;
        skipWhitespace();
      } else {
        break;
      }
    }
    return result;
  };

  // Parse expression (addition, subtraction)
  const parseExpression = (): number => {
    let result = parseTerm();
    skipWhitespace();
    while (pos < expr.length) {
      const op = peek();
      if (op === '+' || op === '-') {
        consume();
        const right = parseTerm();
        if (op === '+') result += right;
        else if (op === '-') result -= right;
        skipWhitespace();
      } else {
        break;
      }
    }
    return result;
  };

  const result = parseExpression();
  skipWhitespace();
  if (pos < expr.length) {
    throw new Error(`Unexpected character at position ${pos}: ${expr[pos]}`);
  }
  return result;
}

/**
 * Evaluates a mathematical expression provided as a string and returns the result.
 *
 * If the input is already a number, it returns the number as is.
 * If the input is not a string or contains invalid characters, an error is thrown.
 * If the evaluated result is not a number, an error is thrown.
 *
 * @param str - The mathematical expression to evaluate, or a number.
 * @param fallbackValue - The default value to return if the input is not a string or number, or if the evaluated result is not a number.
 *
 * @returns The result of the evaluated expression or the input number.
 *
 * @throws Throws an error if the input is not a string or number, contains invalid characters, or does not evaluate to a number.
 */
export function math(str: string | number, fallbackValue?: number): number {
  const fallback = typeof fallbackValue !== 'undefined' && typeof fallbackValue === 'number';
  if (typeof str !== 'string' && typeof str === 'number') {
    return str;
  } else if (typeof str !== 'string') {
    if (fallback) {
      return fallbackValue;
    }
    throw new Error(`str is ${typeof str}, but should be a string`);
  }

  const validStr = /^[+\-\d.\s*/%()]+$/.test(str);

  if (!validStr) {
    if (fallback) {
      return fallbackValue;
    }
    throw new Error('Invalid characters in string');
  }

  // Safe evaluation without eval() or new Function() - parse arithmetic expressions
  // Supports: +, -, *, /, %, parentheses
  let value: number;
  try {
    // Try simple multiplication pattern first (most common case: "1000 * 60 * 15")
    const multiplyMatch = str.match(/^(\d+(?:\.\d+)?)\s*\*\s*(\d+(?:\.\d+)?)\s*\*\s*(\d+(?:\.\d+)?)(?:\s*\*\s*(\d+(?:\.\d+)?))?(?:\s*\*\s*(\d+(?:\.\d+)?))?$/);
    if (multiplyMatch) {
      const numbers = multiplyMatch.slice(1).filter(Boolean).map(n => parseFloat(n));
      value = numbers.reduce((acc, num) => acc * num, 1);
    } else {
      // For more complex expressions, use a safe manual parser
      value = parseArithmeticExpression(str);
    }
  } catch (error) {
    if (fallback) {
      return fallbackValue;
    }
    throw new Error(`Failed to evaluate expression: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }

  if (typeof value !== 'number' || isNaN(value)) {
    if (fallback) {
      return fallbackValue;
    }
    throw new Error(`[math] str did not evaluate to a number but to a ${typeof value}`);
  }

  return value;
}
