/**
 * CSP-safe recursive-descent expression & mini-script evaluator.
 * Evaluates arithmetic, comparisons, boolean logic, ternary expressions,
 * safe member access, built-in helper functions, and simple return/if/assignment
 * scripts WITHOUT using `eval()` or `new Function()`.
 *
 * Required because Tauri's production CSP forbids `unsafe-eval`.
 */

type TokenType =
  | 'NUMBER'
  | 'STRING'
  | 'IDENT'
  | 'OP'
  | 'LPAREN'
  | 'RPAREN'
  | 'LBRACKET'
  | 'RBRACKET'
  | 'LBRACE'
  | 'RBRACE'
  | 'COMMA'
  | 'DOT'
  | 'QUESTION'
  | 'COLON'
  | 'SEMI'
  | 'EOF';

interface Token {
  type: TokenType;
  value: string;
}

const BLOCKED_PROPS = new Set(['__proto__', 'constructor', 'prototype']);

const SAFE_STRING_METHODS = new Set([
  'toUpperCase',
  'toLowerCase',
  'trim',
  'includes',
  'startsWith',
  'endsWith',
  'slice',
  'substring',
  'replace',
  'split',
  'indexOf',
]);

const SAFE_ARRAY_METHODS = new Set(['join', 'includes', 'indexOf', 'slice']);
const SAFE_NUMBER_METHODS = new Set(['toFixed']);

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];

    // Whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Line comment //
    if (ch === '/' && input[i + 1] === '/') {
      i += 2;
      while (i < len && input[i] !== '\n') i++;
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && input[i + 1] === '*') {
      i += 2;
      while (i < len && !(input[i] === '*' && input[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    // Number literal
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] || ''))) {
      let start = i;
      while (i < len && /[0-9.]/.test(input[i])) i++;
      if ((input[i] === 'e' || input[i] === 'E') && /[0-9+-]/.test(input[i + 1] || '')) {
        i++;
        if (input[i] === '+' || input[i] === '-') i++;
        while (i < len && /[0-9]/.test(input[i])) i++;
      }
      tokens.push({ type: 'NUMBER', value: input.slice(start, i) });
      continue;
    }

    // String literal ('...' or "..." or `...` without interpolation)
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      i++;
      let str = '';
      while (i < len && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < len) {
          const next = input[i + 1];
          if (next === 'n') str += '\n';
          else if (next === 't') str += '\t';
          else if (next === 'r') str += '\r';
          else str += next;
          i += 2;
        } else {
          str += input[i];
          i++;
        }
      }
      if (i >= len) {
        throw new Error('Unterminated string literal');
      }
      i++; // closing quote
      tokens.push({ type: 'STRING', value: str });
      continue;
    }

    // Identifier / keyword
    if (/[A-Za-z_$]/.test(ch)) {
      let start = i;
      while (i < len && /[A-Za-z0-9_$]/.test(input[i])) i++;
      tokens.push({ type: 'IDENT', value: input.slice(start, i) });
      continue;
    }

    // Multi-char operators
    const three = input.slice(i, i + 3);
    if (three === '===' || three === '!==') {
      tokens.push({ type: 'OP', value: three });
      i += 3;
      continue;
    }
    const two = input.slice(i, i + 2);
    if (['==', '!=', '<=', '>=', '&&', '||', '??'].includes(two)) {
      tokens.push({ type: 'OP', value: two });
      i += 2;
      continue;
    }

    // Single-char punctuation & operators
    switch (ch) {
      case '(':
        tokens.push({ type: 'LPAREN', value: ch });
        break;
      case ')':
        tokens.push({ type: 'RPAREN', value: ch });
        break;
      case '[':
        tokens.push({ type: 'LBRACKET', value: ch });
        break;
      case ']':
        tokens.push({ type: 'RBRACKET', value: ch });
        break;
      case '{':
        tokens.push({ type: 'LBRACE', value: ch });
        break;
      case '}':
        tokens.push({ type: 'RBRACE', value: ch });
        break;
      case ',':
        tokens.push({ type: 'COMMA', value: ch });
        break;
      case '.':
        tokens.push({ type: 'DOT', value: ch });
        break;
      case '?':
        tokens.push({ type: 'QUESTION', value: ch });
        break;
      case ':':
        tokens.push({ type: 'COLON', value: ch });
        break;
      case ';':
        tokens.push({ type: 'SEMI', value: ch });
        break;
      case '+':
      case '-':
      case '*':
      case '/':
      case '%':
      case '<':
      case '>':
      case '!':
      case '=':
        tokens.push({ type: 'OP', value: ch });
        break;
      default:
        throw new Error(`Unexpected character '${ch}' at position ${i}`);
    }
    i++;
  }

  tokens.push({ type: 'EOF', value: '' });
  return tokens;
}

const DEFAULT_BUILTINS: Record<string, any> = {
  Math: {
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    abs: Math.abs,
    min: Math.min,
    max: Math.max,
    pow: Math.pow,
    sqrt: Math.sqrt,
    trunc: Math.trunc,
    PI: Math.PI,
  },
  Number,
  String,
  Boolean,
  parseInt,
  parseFloat,
  isNaN,
  isFinite,
  ROUND: (val: any, decimals = 0) => Number(Number(val ?? 0).toFixed(Number(decimals ?? 0))),
  IF: (cond: any, a: any, b: any) => (cond ? a : b),
  ABS: (val: any) => Math.abs(Number(val ?? 0)),
  FLOOR: (val: any) => Math.floor(Number(val ?? 0)),
  CEIL: (val: any) => Math.ceil(Number(val ?? 0)),
  MIN: (...args: any[]) => Math.min(...args.map((v) => Number(v ?? 0))),
  MAX: (...args: any[]) => Math.max(...args.map((v) => Number(v ?? 0))),
  CONCAT: (...args: any[]) => args.map((v) => (v ?? '').toString()).join(''),
  UPPER: (val: any) => String(val ?? '').toUpperCase(),
  LOWER: (val: any) => String(val ?? '').toLowerCase(),
};

class SafeParser {
  private tokens: Token[];
  private pos = 0;
  private scope: Record<string, any>;

  constructor(tokens: Token[], scope: Record<string, any>) {
    this.tokens = tokens;
    this.scope = scope;
  }

  private peek(): Token {
    return this.tokens[this.pos] || { type: 'EOF', value: '' };
  }

  private consume(): Token {
    return this.tokens[this.pos++] || { type: 'EOF', value: '' };
  }

  private expect(type: TokenType, value?: string): Token {
    const tok = this.peek();
    if (tok.type !== type || (value !== undefined && tok.value !== value)) {
      throw new Error(`Expected ${value ?? type}, got '${tok.value || tok.type}'`);
    }
    return this.consume();
  }

  public parseExpression(): any {
    return this.parseTernary();
  }

  public isAtEnd(): boolean {
    return this.peek().type === 'EOF';
  }

  private parseTernary(): any {
    const cond = this.parseNullish();
    if (this.peek().type === 'QUESTION') {
      this.consume();
      const truthy = this.parseTernary();
      this.expect('COLON');
      const falsy = this.parseTernary();
      return cond ? truthy : falsy;
    }
    return cond;
  }

  private parseNullish(): any {
    let left = this.parseOr();
    while (this.peek().type === 'OP' && this.peek().value === '??') {
      this.consume();
      const right = this.parseOr();
      left = left !== null && left !== undefined ? left : right;
    }
    return left;
  }

  private parseOr(): any {
    let left = this.parseAnd();
    while (this.peek().type === 'OP' && this.peek().value === '||') {
      this.consume();
      const right = this.parseAnd();
      left = left || right;
    }
    return left;
  }

  private parseAnd(): any {
    let left = this.parseEquality();
    while (this.peek().type === 'OP' && this.peek().value === '&&') {
      this.consume();
      const right = this.parseEquality();
      left = left && right;
    }
    return left;
  }

  private parseEquality(): any {
    let left = this.parseComparison();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '==' ||
        this.peek().value === '!=' ||
        this.peek().value === '===' ||
        this.peek().value === '!==')
    ) {
      const op = this.consume().value;
      const right = this.parseComparison();
      if (op === '===') left = left === right;
      else if (op === '!==') left = left !== right;
      else if (op === '==') left = left == right; // eslint-disable-line eqeqeq
      else left = left != right; // eslint-disable-line eqeqeq
    }
    return left;
  }

  private parseComparison(): any {
    let left = this.parseAdditive();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '<' ||
        this.peek().value === '<=' ||
        this.peek().value === '>' ||
        this.peek().value === '>=')
    ) {
      const op = this.consume().value;
      const right = this.parseAdditive();
      if (op === '<') left = left < right;
      else if (op === '<=') left = left <= right;
      else if (op === '>') left = left > right;
      else left = left >= right;
    }
    return left;
  }

  private parseAdditive(): any {
    let left = this.parseMultiplicative();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value;
      const right = this.parseMultiplicative();
      left = op === '+' ? left + right : Number(left) - Number(right);
    }
    return left;
  }

  private parseMultiplicative(): any {
    let left = this.parseUnary();
    while (
      this.peek().type === 'OP' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.consume().value;
      const right = this.parseUnary();
      if (op === '*') left = Number(left) * Number(right);
      else if (op === '/') left = Number(left) / Number(right);
      else left = Number(left) % Number(right);
    }
    return left;
  }

  private parseUnary(): any {
    if (this.peek().type === 'OP') {
      const op = this.peek().value;
      if (op === '!') {
        this.consume();
        return !this.parseUnary();
      }
      if (op === '-') {
        this.consume();
        return -Number(this.parseUnary());
      }
      if (op === '+') {
        this.consume();
        return +Number(this.parseUnary());
      }
    }
    if (this.peek().type === 'IDENT' && this.peek().value === 'typeof') {
      this.consume();
      return typeof this.parseUnary();
    }
    return this.parsePostfix();
  }

  private parsePostfix(): any {
    let target = this.parsePrimary();
    let parent: any = undefined;

    while (true) {
      if (this.peek().type === 'DOT') {
        this.consume();
        const prop = this.expect('IDENT').value;
        if (BLOCKED_PROPS.has(prop)) {
          throw new Error(`Access to property '${prop}' is not allowed`);
        }
        parent = target;
        target = target == null ? undefined : this.readSafeProperty(target, prop);
      } else if (this.peek().type === 'LBRACKET') {
        this.consume();
        const key = this.parseExpression();
        this.expect('RBRACKET');
        const prop = String(key);
        if (BLOCKED_PROPS.has(prop)) {
          throw new Error(`Access to property '${prop}' is not allowed`);
        }
        parent = target;
        target = target == null ? undefined : target[key];
      } else if (this.peek().type === 'LPAREN') {
        this.consume();
        const args: any[] = [];
        if (this.peek().type !== 'RPAREN') {
          do {
            args.push(this.parseExpression());
          } while (this.peek().type === 'COMMA' && this.consume());
        }
        this.expect('RPAREN');
        if (typeof target !== 'function') {
          throw new Error('Attempted to call a non-function value');
        }
        target = target.apply(parent, args);
        parent = undefined;
      } else {
        break;
      }
    }

    return target;
  }

  private readSafeProperty(obj: any, prop: string): any {
    if (typeof obj === 'string') {
      if (prop === 'length') return obj.length;
      if (SAFE_STRING_METHODS.has(prop)) return (obj as any)[prop];
      throw new Error(`String property '${prop}' is not allowed`);
    }
    if (Array.isArray(obj)) {
      if (prop === 'length') return obj.length;
      if (SAFE_ARRAY_METHODS.has(prop)) return (obj as any)[prop];
      throw new Error(`Array property '${prop}' is not allowed`);
    }
    if (typeof obj === 'number') {
      if (SAFE_NUMBER_METHODS.has(prop)) return (obj as any)[prop];
      throw new Error(`Number property '${prop}' is not allowed`);
    }
    return obj[prop];
  }

  private parsePrimary(): any {
    const tok = this.peek();

    if (tok.type === 'NUMBER') {
      this.consume();
      return Number(tok.value);
    }

    if (tok.type === 'STRING') {
      this.consume();
      return tok.value;
    }

    if (tok.type === 'IDENT') {
      this.consume();
      if (tok.value === 'true') return true;
      if (tok.value === 'false') return false;
      if (tok.value === 'null') return null;
      if (tok.value === 'undefined') return undefined;
      if (Object.prototype.hasOwnProperty.call(this.scope, tok.value)) {
        return this.scope[tok.value];
      }
      if (Object.prototype.hasOwnProperty.call(DEFAULT_BUILTINS, tok.value)) {
        return DEFAULT_BUILTINS[tok.value];
      }
      // Case-insensitive match for built-in formula helpers (e.g. round/ROUND)
      const upper = tok.value.toUpperCase();
      if (Object.prototype.hasOwnProperty.call(DEFAULT_BUILTINS, upper)) {
        return DEFAULT_BUILTINS[upper];
      }
      return undefined;
    }

    if (tok.type === 'LPAREN') {
      this.consume();
      const val = this.parseExpression();
      this.expect('RPAREN');
      return val;
    }

    if (tok.type === 'LBRACKET') {
      this.consume();
      const arr: any[] = [];
      if (this.peek().type !== 'RBRACKET') {
        do {
          arr.push(this.parseExpression());
        } while (this.peek().type === 'COMMA' && this.consume());
      }
      this.expect('RBRACKET');
      return arr;
    }

    if (tok.type === 'LBRACE') {
      this.consume();
      const obj: Record<string, any> = {};
      if (this.peek().type !== 'RBRACE') {
        do {
          const keyTok = this.consume();
          if (keyTok.type !== 'IDENT' && keyTok.type !== 'STRING') {
            throw new Error(`Invalid object key '${keyTok.value}'`);
          }
          if (BLOCKED_PROPS.has(keyTok.value)) {
            throw new Error(`Blocked object key '${keyTok.value}'`);
          }
          this.expect('COLON');
          obj[keyTok.value] = this.parseExpression();
        } while (this.peek().type === 'COMMA' && this.consume());
      }
      this.expect('RBRACE');
      return obj;
    }

    throw new Error(`Unexpected token '${tok.value || tok.type}'`);
  }

  /**
   * Executes a restricted block of simple statements (const/let/var, return, if/else,
   * property/variable assignment, and expression statements) without eval/new Function.
   */
  public executeBlock(stopAtRBrace: boolean): { returned: boolean; value: any } {
    let lastValue: any = undefined;
    while (!this.isAtEnd()) {
      if (stopAtRBrace && this.peek().type === 'RBRACE') {
        break;
      }
      if (this.peek().type === 'SEMI') {
        this.consume();
        continue;
      }
      const res = this.executeStatement();
      if (res.returned) {
        return res;
      }
      lastValue = res.value;
    }
    return { returned: false, value: lastValue };
  }

  private skipBlockOrStatement(): void {
    if (this.peek().type === 'LBRACE') {
      this.consume();
      let depth = 1;
      while (!this.isAtEnd() && depth > 0) {
        const t = this.consume();
        if (t.type === 'LBRACE') depth++;
        else if (t.type === 'RBRACE') depth--;
      }
    } else {
      while (!this.isAtEnd() && this.peek().type !== 'SEMI' && this.peek().type !== 'RBRACE') {
        this.consume();
      }
      if (this.peek().type === 'SEMI') this.consume();
    }
  }

  private executeStatement(): { returned: boolean; value: any } {
    const tok = this.peek();

    // return <expr>;
    if (tok.type === 'IDENT' && tok.value === 'return') {
      this.consume();
      if (this.peek().type === 'SEMI' || this.peek().type === 'RBRACE' || this.isAtEnd()) {
        if (this.peek().type === 'SEMI') this.consume();
        return { returned: true, value: undefined };
      }
      const val = this.parseExpression();
      if (this.peek().type === 'SEMI') this.consume();
      return { returned: true, value: val };
    }

    // const/let/var name = <expr>;
    if (tok.type === 'IDENT' && (tok.value === 'const' || tok.value === 'let' || tok.value === 'var')) {
      this.consume();
      const name = this.expect('IDENT').value;
      if (BLOCKED_PROPS.has(name)) {
        throw new Error(`Blocked identifier '${name}'`);
      }
      let val: any = undefined;
      if (this.peek().type === 'OP' && this.peek().value === '=') {
        this.consume();
        val = this.parseExpression();
      }
      this.scope[name] = val;
      if (this.peek().type === 'SEMI') this.consume();
      return { returned: false, value: val };
    }

    // if (<cond>) { ... } [else { ... }]
    if (tok.type === 'IDENT' && tok.value === 'if') {
      this.consume();
      this.expect('LPAREN');
      const cond = this.parseExpression();
      this.expect('RPAREN');

      let res: { returned: boolean; value: any } = { returned: false, value: undefined };
      if (cond) {
        if (this.peek().type === 'LBRACE') {
          this.consume();
          res = this.executeBlock(true);
          this.expect('RBRACE');
        } else {
          res = this.executeStatement();
        }
        if (this.peek().type === 'IDENT' && this.peek().value === 'else') {
          this.consume();
          this.skipBlockOrStatement();
        }
      } else {
        this.skipBlockOrStatement();
        if (this.peek().type === 'IDENT' && this.peek().value === 'else') {
          this.consume();
          if (this.peek().type === 'LBRACE') {
            this.consume();
            res = this.executeBlock(true);
            this.expect('RBRACE');
          } else {
            res = this.executeStatement();
          }
        }
      }
      return res;
    }

    // Simple assignment: ident = expr  OR  ident.prop = expr
    if (tok.type === 'IDENT') {
      const next = this.tokens[this.pos + 1];
      if (next && next.type === 'OP' && next.value === '=') {
        const name = this.consume().value;
        this.consume(); // '='
        const val = this.parseExpression();
        if (BLOCKED_PROPS.has(name)) {
          throw new Error(`Blocked identifier '${name}'`);
        }
        this.scope[name] = val;
        if (this.peek().type === 'SEMI') this.consume();
        return { returned: false, value: val };
      }
      if (
        next &&
        next.type === 'DOT' &&
        this.tokens[this.pos + 2]?.type === 'IDENT' &&
        this.tokens[this.pos + 3]?.type === 'OP' &&
        this.tokens[this.pos + 3]?.value === '='
      ) {
        const objName = this.consume().value;
        this.consume(); // '.'
        const propName = this.consume().value;
        this.consume(); // '='
        if (BLOCKED_PROPS.has(propName)) {
          throw new Error(`Blocked property '${propName}'`);
        }
        const val = this.parseExpression();
        const obj = this.scope[objName];
        if (obj && typeof obj === 'object') {
          obj[propName] = val;
        }
        if (this.peek().type === 'SEMI') this.consume();
        return { returned: false, value: val };
      }
    }

    // Expression statement
    const val = this.parseExpression();
    if (this.peek().type === 'SEMI') this.consume();
    return { returned: false, value: val };
  }
}

/**
 * Evaluates a single expression without `eval()` or `new Function()`.
 * Throws on invalid syntax so callers can surface errors clearly.
 */
export function evaluateSafeExpression(
  expression: string,
  scope: Record<string, any> = {}
): any {
  const trimmed = String(expression ?? '').trim();
  if (!trimmed) return '';
  const tokens = tokenize(trimmed);
  const parser = new SafeParser(tokens, { ...scope });
  const result = parser.parseExpression();
  if (!parser.isAtEnd()) {
    throw new Error(`Unexpected trailing token in expression: '${trimmed}'`);
  }
  return result;
}

/**
 * Evaluates a small CSP-safe script (return/if/const/assignment/call statements)
 * without `eval()` or `new Function()`.
 */
export function evaluateSafeScript(
  script: string,
  scope: Record<string, any> = {}
): any {
  const trimmed = String(script ?? '').trim();
  if (!trimmed) return undefined;
  const tokens = tokenize(trimmed);
  const parser = new SafeParser(tokens, { ...scope });
  const res = parser.executeBlock(false);
  return res.value;
}
