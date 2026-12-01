// Maakt VillaAmanoTV/L10n.swift uit cast/i18n.js. Draai: node native/appletv/gen-l10n.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../cast/i18n.js'), 'utf8'), ctx);
const I = ctx.window.I18N, q = s => JSON.stringify(String(s));
let out = '// GEGENEREERD uit cast/i18n.js door gen-l10n.js — niet met de hand aanpassen.\nimport Foundation\n\nenum L {\n  static let s: [String: [String: String]] = [\n';
for (const l of Object.keys(I)) {
  const flat = {};
  for (const [k, v] of Object.entries(I[l])) { if (typeof v === 'string') flat[k] = v; else for (const [k2, v2] of Object.entries(v)) flat[k + '.' + k2] = v2; }
  out += `    ${q(l)}: [\n` + Object.entries(flat).map(([k, v]) => `      ${q(k)}: ${q(v)},`).join('\n') + '\n    ],\n';
}
out += '  ]\n  static func t(_ k: String, _ l: String, _ vars: [String: String] = [:]) -> String {\n    var x = s[l]?[k] ?? s["nl"]?[k] ?? k\n    for (a, b) in vars { x = x.replacingOccurrences(of: "{\\(a)}", with: b) }\n    return x\n  }\n}\n';
fs.writeFileSync(path.join(__dirname, 'VillaAmanoTV/L10n.swift'), out);
console.log('L10n.swift', out.length, 'bytes');
