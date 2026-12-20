// Helper to evaluate simple Excel-like expressions or arithmetic
export function evaluateWorkflowFormula(
  formula: string,
  contextData: Record<string, any>
): any {
  if (!formula || typeof formula !== 'string') return formula;

  let expr = formula.trim();

  // Replace [Field] or [Table.Field] with context values
  expr = expr.replace(/\[([^\]]+)\]/g, (_, fieldName) => {
    const cleanField = fieldName.trim();
    let val = contextData[cleanField];
    if (val === undefined && cleanField.includes('.')) {
      const parts = cleanField.split('.');
      val = contextData[parts[parts.length - 1]];
    }
    if (val === undefined) {
      const lower = cleanField.toLowerCase();
      const matchKey = Object.keys(contextData).find(k => k.toLowerCase() === lower);
      if (matchKey) val = contextData[matchKey];
    }
    if (val === undefined || val === null) return '0';
    if (typeof val === 'number') return String(val);
    if (!isNaN(Number(val))) return String(Number(val));
    return `"${String(val).replace(/"/g, '\\"')}"`;
  });

  // Replace {{trigger.field}} syntax
  expr = expr.replace(/\{\{([^}]+)\}\}/g, (_, varPath) => {
    const val = resolveVariablePath(varPath.trim(), contextData);
    if (val === undefined || val === null) return '""';
    if (typeof val === 'number') return String(val);
    return `"${String(val).replace(/"/g, '\\"')}"`;
  });

  // Basic IF syntax: IF(condition, trueVal, falseVal)
  expr = expr.replace(/IF\s*\(([^,]+),([^,]+),([^)]+)\)/gi, '($1 ? $2 : $3)');

  // CONCAT syntax: CONCAT(a, b, c)
  expr = expr.replace(/CONCAT\s*\(([^)]+)\)/gi, (_, args) => {
    const parts = args.split(',').map((s: string) => s.trim());
    return `[${parts.join(', ')}].join('')`;
  });

  // UPPER / LOWER / ROUND
  expr = expr.replace(/UPPER\s*\(([^)]+)\)/gi, 'String($1).toUpperCase()');
  expr = expr.replace(/LOWER\s*\(([^)]+)\)/gi, 'String($1).toLowerCase()');
  expr = expr.replace(/ROUND\s*\(([^,]+)(?:,(\d+))?\)/gi, (_, num, decimals) => {
    const dec = decimals ? Number(decimals) : 0;
    return `Number(Number(${num}).toFixed(${dec}))`;
  });

  try {
    const result = new Function(
      'Math',
      `try { return (${expr}); } catch (e) { return ${JSON.stringify(formula)}; }`
    )(Math);
    return result !== undefined ? result : formula;
  } catch (err) {
    console.warn('[WorkflowEngine] Formula evaluation fallback:', formula, err);
    return formula;
  }
}

// Resolves dot-paths like "trigger.customer_name", "loop.item.price", "now", "date"
export function resolveVariablePath(path: string, context: Record<string, any>): any {
  const cleanPath = path.trim().replace(/^\{\{|\}\}$/g, '');

  if (cleanPath === 'now') return new Date().toISOString();
  if (cleanPath === 'date') return new Date().toLocaleDateString('de-DE');
  if (cleanPath === 'time') return new Date().toLocaleTimeString('de-DE');
  if (cleanPath === 'uuid') return crypto.randomUUID();

  const parts = cleanPath.split('.');
  let current: any = context;

  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    if (typeof current === 'object') {
      let val = current[part];
      if (val === undefined) {
        const lower = part.toLowerCase();
        const matchKey = Object.keys(current).find(k => k.toLowerCase() === lower);
        if (matchKey) val = current[matchKey];
      }
      current = val;
    } else {
      return undefined;
    }
  }

  return current;
}

// Replaces all {{placeholder}} in a template string
export function interpolateString(template: string, context: Record<string, any>): string {
  if (!template || typeof template !== 'string') return '';

  return template.replace(/\{\{([^}]+)\}\}/g, (_, varName) => {
    const resolved = resolveVariablePath(varName.trim(), context);
    if (resolved === undefined || resolved === null) return '';
    if (typeof resolved === 'object') return JSON.stringify(resolved);
    return String(resolved);
  });
}
