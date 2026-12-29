/**
 * Expands glob brace expressions such as `reports/*.{xml,json}` into
 * `['reports/*.xml', 'reports/*.json']`.
 */
export function expandBraces(pattern: string): string[] {
  const start = pattern.indexOf('{');
  if (start === -1) {
    return [pattern];
  }

  let depth = 0;
  let end = -1;
  const options: string[] = [];
  let optionStart = start + 1;

  for (let i = start; i < pattern.length; i += 1) {
    const ch = pattern[i];
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        options.push(pattern.slice(optionStart, i));
        end = i;
        break;
      }
    } else if (ch === ',' && depth === 1) {
      options.push(pattern.slice(optionStart, i));
      optionStart = i + 1;
    }
  }

  if (end === -1 || options.length === 0) {
    return [pattern];
  }

  const prefix = pattern.slice(0, start);
  const suffix = pattern.slice(end + 1);
  const expanded: string[] = [];

  for (const opt of options) {
    for (const sub of expandBraces(`${prefix}${opt}${suffix}`)) {
      expanded.push(sub);
    }
  }

  return expanded;
}

export function globToRegExp(pattern: string): RegExp {
  const normalized = pattern.replace(/\\/g, '/').replace(/^\.\//, '');
  let regexStr = '^';
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === '*' && normalized[i + 1] === '*') {
      if (normalized[i + 2] === '/') {
        regexStr += '(?:.*/)?';
        i += 3;
      } else {
        regexStr += '.*';
        i += 2;
      }
    } else if (ch === '*') {
      regexStr += '[^/]*';
      i += 1;
    } else if (ch === '?') {
      regexStr += '[^/]';
      i += 1;
    } else if (/[.+^${}()|[\]\\]/.test(ch)) {
      regexStr += `\\${ch}`;
      i += 1;
    } else {
      regexStr += ch;
      i += 1;
    }
  }
  regexStr += '$';
  return new RegExp(regexStr);
}
