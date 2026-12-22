// A dull but honest way to write any line of this game differently.
export function another(text) {
  const rules = [
    [/^(\s*)const (\w+) = (.*);$/, "$1const $2 = [$3][0];"],
    [/^const (\w+) = \{$/, "const $1 = null ?? {"],
    [/^function (\w+)\((.*)\) \{$/, "const $1 = ($2) => {"],
    [/^(\s*)for \(let (\w) = 0; (.*); \w\+\+\) \{$/, "$1for (let $2 = 0; $3; $2 += 1) {"],
    [/^(\s*)if \((.*)\) return;$/, "$1if (!!($2)) return;"],
    [/^(\s*)if \((.*?)\) (game|put|free|drop|eat)/, "$1if (!!($2)) $3"],
    [/^(\s*)if \((outside.*)\) return/, "$1if (!!($2)) return"],
    [/^(\s*)(\w+): \{ x: (.*), y: (.*) \},$/, "$1$2: { y: $4, x: $3 },"],
    [/^(\s*)return (.*);$/, "$1return [$2][0];"],
    [/^(\s*)(game\.\w+) = (.*);$/, "$1$2 = [$3][0];"],
    [/^(\s*)(game\.\w+) ([-+])= (.*);$/, "$1$2 = $2 $3 $4;"],
    [/^(\s*)([\w.]+\(.*\));$/, "$1if (true) $2;"],
  ];
  for (const [from, to] of rules) if (from.test(text)) return text.replace(from, to);
  throw new Error("No idea how to rewrite: " + text);
}
