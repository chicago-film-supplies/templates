/**
 * Fixture PII scan over GIT HISTORY — the discharge condition for making this
 * repo public.
 *
 * ## Why this is not `lint-fixtures.ts`
 *
 * `lint-fixtures.ts` answers "is the CURRENT tree clean". Publishing exposes
 * every blob that ever existed, so the question is a different one, and the
 * plan that first asked it tried to reuse the wrong tool:
 *
 *     deno run -A scripts/lint-fixtures.ts /tmp/fx.json    # argument IGNORED
 *
 * That script reads no argv, so the loop re-linted the working tree once per
 * blob and printed a clean line 72 times having opened no history at all.
 * `lint-fixtures.ts` now REFUSES arguments so that mistake is loud; this script
 * is the thing it should have been.
 *
 * ## Why the checks are WIDER than the lint's
 *
 * ⚠️ The lint's PII pass sees exactly two things: an email at a foreign domain,
 * and a US phone number. The values that actually needed adjudicating before
 * publishing were **company names and street addresses** — neither is an email
 * or a phone, so the lint was structurally incapable of flagging them. A clean
 * run of it says nothing about that class, and reading it as reassurance is how
 * an irreversible disclosure gets waved through.
 *
 * So this asks the question the mask makes answerable. `fakeForMask`
 * (api-cloudrun `src/services/templates/fixturePiiStrategy.ts`) emits one of
 * seven known shapes, so a value outside all seven was NEVER masked. That is not
 * automatically a finding — most string leaves are product names, statuses and
 * tax labels that carry no `pii:` tag and should not be masked. It is the
 * candidate set a human has to look at, narrowed from ~15,000 leaves to a
 * readable list.
 *
 * ⚠️ **There IS an unmasked write path**, which is why this matters: `applyPii`
 * runs on CAPTURE, but `saveFixture` validates without it, so a fixture pasted
 * into the manager's editor — or committed straight to git — never meets the
 * mask. "Masking is a mechanism, not a habit" is true of capture only.
 *
 * ⚠️ **Point-in-time.** It reads the objects that exist NOW. New captures add
 * blobs; a clean result says nothing about anything committed after it ran.
 *
 * Run: deno task scan:fixture-history
 */

/**
 * ⭐ **The vocabularies are IMPORTED, not copied — that copy is what A2 retired.**
 * They lived here as a hand-transcribed mirror of the masker's output shapes,
 * with no mechanism to keep the two together; `@cfs/core/utils/fixture-pii` now
 * owns the fakes AND the oracle that judges them, so agreement is structural.
 *
 * 🔴 **But this script asks a DIFFERENT question from the live guard, and that
 * difference is why the retired shapes below still exist.** `maskVerdict` asks
 * "could the CURRENT masker have produced this?" — the right question for a
 * value being committed today. This script reads HISTORY, so its question is
 * "could ANY masker this repo has ever run have produced this?", and every blob
 * already written was masked by an older one.
 *
 * ⚠️ **Do not push the retired shapes down into core to unify the two.** The
 * live oracle accepting `Lincoln Park` forever would mean a REAL destination
 * called Lincoln Park passes — the retired city list is drawn from actual
 * Chicago-area place names, which is exactly what made it a bad vocabulary and
 * why A1 replaced it. Historical tolerance belongs to the historical scan.
 *
 * ⚠️ This is also value-only: a blob carries no schema, so there is no field
 * path to route on and the category-aware half of the oracle is unavailable
 * here. That makes this scan strictly noisier than the lint, which is the safe
 * direction for a candidate list a human reads.
 */
import {
  FAKE_FIRST_NAMES,
  FAKE_LAST_NAMES,
  FAKE_ORGANIZATIONS,
  FAKE_PLACES,
  FAKE_STREETS,
  FAKE_UNIT_PREFIXES,
  MASKED_EMAIL_DOMAIN,
} from "@cfs/core/utils/fixture-pii";

const FAKE_FIRST = new Set(FAKE_FIRST_NAMES);
const FAKE_LAST = new Set(FAKE_LAST_NAMES);
const FAKE_VENUES = new Set([...FAKE_PLACES, ...FAKE_ORGANIZATIONS]);

/**
 * Shapes a RETIRED masker emitted, kept for history and for nothing else.
 *
 * - the city list `fakeForMask` drew `place` from before api-cloudrun#837;
 * - the `6xxxx` US-ZIP-only postcode form, replaced by the shape-preserving
 *   mask in api-cloudrun#627.
 *
 * A blob written before those changes carries these, and reporting every one of
 * them as a candidate would bury the real ones.
 */
const RETIRED_FAKE_CITIES = new Set([
  "Lincoln Park", "Forest Glen", "River Bend", "Lakeview", "Hillcrest",
  "Westmont", "Northbrook", "Eastvale", "Southfield", "Glenwood",
]);
const RETIRED_POSTCODE = /^6\d{4}$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// A US number however it is separated, or any number in E.164, which has no separators.
const PHONE = /\+[1-9]\d{7,14}\b|(?:\+?1[\s.-]?)?(?:\(\d{3}\)[\s.-]?|\d{3}[\s.-])\d{3}[\s.-]?\d{4}|\b\d{10}\b/g;
const ALLOWED_EMAIL_DOMAIN = "chicagofilmsupplies.com";
const CFS_PHONE_DIGITS = "3128183008";

/** `fakeStreet`'s output: a 3-4 digit number and one `FAKE_STREETS` tail. */
function isMaskedStreetLine(v: string): boolean {
  return FAKE_STREETS.some((s) => new RegExp(`^\\d{3,4} ${s}$`).test(v));
}

/** Could ANY masker this repo has run have produced this? Value-only — see the
 *  note above on why that is a different question from `maskVerdict`'s. */
function isMaskShaped(v: string): boolean {
  if (new RegExp(`^masked_[0-9a-f]{4}@${MASKED_EMAIL_DOMAIN.replace(/\./g, "\\.")}$`).test(v)) {
    return true;
  }
  // Phones were masked as `(NNN) 555-01NN` until they had one stored format, E.164.
  if (/^(?:\+1\d{3}55501\d{2}|\(\d{3}\) 555-01\d{2})$/.test(v)) return true;
  if (isMaskedStreetLine(v)) return true;
  // 🔴 **The COMPOSED `address.full` form, whose segment 0 is that same masked
  // street line.** Measured 2026-09-07 over 164 blobs: without this arm, 33 of
  // the 49 "hard PII" candidates were masker output — a 2:1 majority burying
  // the 16 real historical addresses, which is exactly the failure the retired
  // shapes above exist to prevent, and it grows with every capture.
  //
  // ⭐ **Segment 0 DECIDES, and that is `fakeAddressFull`'s own rule, not a
  // relaxation of it**: the address line is always replaced, while the later
  // segments are `city` / `region` / `country_name`, which the same `Address`
  // publishes UNMASKED under an explicit `pii: "none"`. So a real
  // `2621 W 15th Pl, Chicago, IL, …` still fails at segment 0, which is the
  // case that matters. This is `maskVerdict`'s `address_full` arm, reachable
  // here because it needs no field path — the one piece of the category-aware
  // oracle that survives a value-only scan.
  if (v.includes(",") && isMaskedStreetLine(v.split(",")[0].trim())) return true;
  if (FAKE_UNIT_PREFIXES.some((p) => new RegExp(`^${p} \\d{3}$`).test(v))) return true;
  if (/^Sample( text)?( for)?\b/.test(v)) return true;
  if (FAKE_VENUES.has(v)) return true;
  const t = v.trim().split(/\s+/);
  if (t.length === 1 && (FAKE_FIRST.has(t[0]) || FAKE_LAST.has(t[0]))) return true;
  if (t.length === 2 && FAKE_FIRST.has(t[0]) && FAKE_LAST.has(t[1])) return true;
  if (t.length === 3 && FAKE_FIRST.has(t[0]) && /^[A-Z]$/.test(t[1]) && FAKE_LAST.has(t[2])) return true;
  // Retired shapes — history only.
  if (RETIRED_FAKE_CITIES.has(v)) return true;
  if (RETIRED_POSTCODE.test(v)) return true;
  return false;
}

/** Hard PII: what the lint checks, PLUS street addresses, which it cannot see. */
function hardPii(v: string): string | null {
  if (v.length > 120) return null;
  if (/^\d+\s+[A-Z]/.test(v) && /\b(St|Ave|Dr|Rd|Blvd|Ln|Ct|Way|Pl|Ter|Pkwy|Hwy|Cir)\b\.?/i.test(v)) {
    return "street-address";
  }
  for (const m of v.matchAll(EMAIL)) {
    if ((m[0].split("@")[1] ?? "").toLowerCase() !== ALLOWED_EMAIL_DOMAIN) return "email";
  }
  for (const m of v.matchAll(PHONE)) {
    const d = m[0].replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (d === CFS_PHONE_DIGITS || /^\d{3}55501\d{2}$/.test(d)) continue;
    return "phone";
  }
  return null;
}

function* leaves(v: unknown, path = ""): Generator<[string, string]> {
  if (typeof v === "string") yield [path, v];
  else if (Array.isArray(v)) for (const [i, x] of v.entries()) yield* leaves(x, `${path}[${i}]`);
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v)) yield* leaves(x, path ? `${path}.${k}` : k);
  }
}

async function git(...args: string[]): Promise<string> {
  const out = await new Deno.Command("git", { args, stdout: "piped", stderr: "piped" }).output();
  if (!out.success) throw new Error(`git ${args.join(" ")}: ${new TextDecoder().decode(out.stderr)}`);
  return new TextDecoder().decode(out.stdout);
}

const listing = await git("rev-list", "--objects", "--all", "--", "fixtures/");
const shas = [
  ...new Set(
    listing.split("\n")
      .map((l) => l.trim().split(/\s+/))
      .filter((p) => p.length > 1 && p[1].endsWith(".json"))
      .map((p) => p[0]),
  ),
].sort();

// Non-vacuity. An empty object list is a broken scan, not a clean repo — the
// exact failure this script exists because of.
if (shas.length === 0) {
  console.error("scan-fixture-history: found NO fixture blobs in history — the scan is broken, not clean.");
  Deno.exit(1);
}

interface Hit { kind: string; paths: Set<string>; blobs: Set<string> }
const hard = new Map<string, Hit>();
const candidates = new Map<string, Set<string>>();
let parsed = 0, unparseable = 0, leafCount = 0;

for (const sha of shas) {
  let doc: unknown;
  try {
    doc = JSON.parse(await git("cat-file", "-p", sha));
    parsed++;
  } catch {
    unparseable++;
    continue;
  }
  for (const [path, value] of leaves(doc)) {
    leafCount++;
    if (UUID.test(value)) continue;
    const kind = hardPii(value);
    if (kind && !isMaskShaped(value)) {
      const e = hard.get(value) ?? { kind, paths: new Set(), blobs: new Set() };
      e.paths.add(path);
      e.blobs.add(sha.slice(0, 8));
      hard.set(value, e);
    }
    // Identity-shaped free text on a field whose NAME suggests a person or an
    // organization. Narrower than "every Title Case string" on purpose: without
    // the path filter this drowns in product names ("Apple Box Set").
    if (
      !isMaskShaped(value) &&
      /\b(name|contact|company|organization|customer|attention)\b/i.test(path) &&
      /^[A-Z][a-z]+(?: [A-Z][a-z']+){1,3}$/.test(value)
    ) {
      const s = candidates.get(value) ?? new Set();
      s.add(path);
      candidates.set(value, s);
    }
  }
}

console.log(
  `scan-fixture-history: ${parsed} blob(s) parsed` +
    `${unparseable ? `, ${unparseable} unparseable` : ""}, ${leafCount} string leaves.\n`,
);

console.log(`── Hard PII not produced by the mask: ${hard.size} ──`);
for (const [v, e] of [...hard].sort()) {
  console.log(`  [${e.kind}] ${JSON.stringify(v)}`);
  console.log(`      ${[...e.paths].slice(0, 3).join(", ")}${e.paths.size > 3 ? ` (+${e.paths.size - 3} more)` : ""}`);
  console.log(`      ${e.blobs.size} blob(s): ${[...e.blobs].slice(0, 5).join(", ")}${e.blobs.size > 5 ? " …" : ""}`);
}
if (!hard.size) console.log("  (none)");

console.log(`\n── Identity-shaped values on name/contact fields, not mask output: ${candidates.size} ──`);
for (const [v, paths] of [...candidates].sort()) {
  console.log(`  ${JSON.stringify(v)}  ←  ${[...paths].slice(0, 3).join(", ")}${paths.size > 3 ? ` (+${paths.size - 3})` : ""}`);
}
if (!candidates.size) console.log("  (none)");

console.log(
  `\n⚠️  Neither list is automatically a finding, and neither is automatically clean.\n` +
    `   A real value here may be CFS's own address, a public venue, or an invented\n` +
    `   fixture — check each against the live corpus before treating it as a leak,\n` +
    `   and before treating it as safe. This scan NARROWS the question; it does not\n` +
    `   answer it, and it deliberately exits 0 either way so nobody reads a green\n` +
    `   exit code as permission to publish.`,
);
