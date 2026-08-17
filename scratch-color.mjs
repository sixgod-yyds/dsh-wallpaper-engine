import { buildThemeTokens, isViableAccent, luminance } from "./lib/color-map.js";

const blue = [0.2, 0.45, 0.9];
const tokens = buildThemeTokens(blue, { tint: 60 });
console.log("blue tint=60:");
for (const [k, v] of Object.entries(tokens)) console.log(`  ${k}: ${v.dark} / ${v.light}`);

console.log("\nisViableAccent black:", isViableAccent([0, 0, 0]));
console.log("isViableAccent white:", isViableAccent([1, 1, 1]));
console.log("isViableAccent gray:", isViableAccent([0.5, 0.5, 0.5]));
console.log("isViableAccent real blue:", isViableAccent([0.2, 0.45, 0.9]));
console.log("isViableAccent dark maroon:", isViableAccent([0.15, 0.02, 0.02]));

const t0 = buildThemeTokens(blue, { tint: 0 });
const t100 = buildThemeTokens(blue, { tint: 100 });
console.log("\ntint=0 bg-base:", t0["--dsw-alias-bg-base"].dark, "(near native dark)");
console.log("tint=100 bg-base:", t100["--dsw-alias-bg-base"].dark, "(accent pushed)");
console.log("tint=100 brand:", t100["--dsw-alias-brand-primary"].dark);
console.log("dark label luma:", luminance([0.949, 0.952, 0.96]).toFixed(3));
