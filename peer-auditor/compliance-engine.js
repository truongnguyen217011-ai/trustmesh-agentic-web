/**
 * TrustMesh Web Compliance Peer — Pure HTML Compliance Engine
 * Deterministic SEO, WCAG 2.1, OpenGraph, and Client-Side Security analyzer.
 * Zero external dependencies — runs identically in browser and Node.js.
 */

export const PEER_AUDITOR_INFO = {
  peerName: "TrustMesh Web Compliance Peer",
  network: "web_compliance_peer",
  frontMan: "compliance_auditor",
  specProfile: "MVP Profile 0.3",
  categories: ["SEO", "WCAG 2.1", "OpenGraph", "Security"],
  totalChecks: 14,
  trustBoundary: "Executes 100% locally in the caller's browser. Receives zero BYOK credentials and zero private sly_data.",
};

export const SAMPLE_NONCONFORMANT_HTML = `<!doctype html>
<html>
<head>
  <title>Shop</title>
  <script src="http://cdn.insecure-example.test/tracker.js"></script>
</head>
<body>
  <div onclick="alert('hi')">Welcome</div>
  <img src="banner.png">
  <a href="https://external.example" target="_blank">Partner</a>
  <input type="email" placeholder="Email">
</body>
</html>`;

function gradeFromScore(score) {
  if (score >= 95) return "A+";
  if (score >= 88) return "A";
  if (score >= 78) return "B";
  if (score >= 65) return "C";
  if (score >= 50) return "D";
  return "F";
}

function matchAll(str, regex) {
  return [...str.matchAll(regex)];
}

/**
 * Audit an HTML string across 14 deterministic SEO, WCAG 2.1, OpenGraph, and Security checks.
 *
 * @param {string} html - Raw HTML source to audit.
 * @param {object} [opts]
 * @param {string} [opts.targetLabel] - Friendly label or URL for the audited document.
 */
export function auditHtmlCompliance(html, { targetLabel = "Submitted HTML Document" } = {}) {
  if (typeof html !== "string" || !html.trim()) {
    throw new Error("html must be a non-empty string.");
  }
  const source = html.trim();
  const findings = [];

  const addCheck = ({ id, category, title, weight, pass, message, fix }) => {
    findings.push({
      id,
      category,
      title,
      weight,
      earned: pass ? weight : 0,
      status: pass ? "pass" : "fail",
      message,
      fix: pass ? null : fix,
    });
  };

  // --- SEO (28 pts) ---
  const titleMatch = source.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const titleText = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : "";
  addCheck({
    id: "seo_title",
    category: "SEO",
    title: "Descriptive <title> Tag (10–70 chars)",
    weight: 8,
    pass: titleText.length >= 10 && titleText.length <= 70,
    message: titleText
      ? `Found <title> (${titleText.length} chars): "${titleText.slice(0, 60)}".`
      : "Missing <title> element.",
    fix: "Add a clear, descriptive <title> between 10 and 70 characters.",
  });

  const metaDescMatch = source.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>|<meta\b[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i);
  const metaDesc = (metaDescMatch?.[1] || metaDescMatch?.[2] || "").trim();
  addCheck({
    id: "seo_meta_description",
    category: "SEO",
    title: "Meta Description Present",
    weight: 7,
    pass: metaDesc.length >= 30,
    message: metaDesc
      ? `Found meta description (${metaDesc.length} chars).`
      : "Missing or too-short <meta name=\"description\">.",
    fix: "Add <meta name=\"description\" content=\"...\"> with at least 30 characters.",
  });

  const viewportMatch = /<meta\b[^>]*name=["']viewport["'][^>]*>/i.test(source);
  addCheck({
    id: "seo_viewport",
    category: "SEO",
    title: "Responsive Viewport Meta",
    weight: 6,
    pass: viewportMatch,
    message: viewportMatch ? "Responsive viewport meta tag declared." : "Missing <meta name=\"viewport\">.",
    fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">.",
  });

  const h1Matches = matchAll(source, /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi);
  addCheck({
    id: "seo_single_h1",
    category: "SEO",
    title: "Single Primary <h1> Heading",
    weight: 7,
    pass: h1Matches.length === 1 && h1Matches[0][1].replace(/<[^>]+>/g, "").trim().length > 0,
    message: h1Matches.length === 1
      ? "Exactly one non-empty <h1> heading present."
      : `Found ${h1Matches.length} <h1> elements (expected exactly 1).`,
    fix: "Include exactly one descriptive <h1> heading for page hierarchy.",
  });

  // --- WCAG 2.1 Accessibility (30 pts) ---
  const htmlLangMatch = source.match(/<html\b[^>]*\blang=["']([a-zA-Z]{2,}(?:-[a-zA-Z0-9]+)*)["']/i);
  addCheck({
    id: "wcag_html_lang",
    category: "WCAG 2.1",
    title: "Document Language (<html lang>)",
    weight: 8,
    pass: Boolean(htmlLangMatch),
    message: htmlLangMatch ? `Document language declared: lang="${htmlLangMatch[1]}".` : "Missing lang attribute on <html>.",
    fix: "Set <html lang=\"en\"> (or appropriate BCP-47 language code) for screen readers.",
  });

  const hasMain = /<main\b[^>]*>/i.test(source) || /role=["']main["']/i.test(source);
  addCheck({
    id: "wcag_main_landmark",
    category: "WCAG 2.1",
    title: "Primary <main> Landmark",
    weight: 7,
    pass: hasMain,
    message: hasMain ? "Semantic <main> landmark found." : "No <main> landmark or role=\"main\" detected.",
    fix: "Wrap primary page content in a <main> landmark for keyboard/screen-reader navigation.",
  });

  const imgTags = matchAll(source, /<img\b[^>]*>/gi).map((m) => m[0]);
  const imgsMissingAlt = imgTags.filter((tag) => !/\balt\s*=\s*["'][^"']*["']/i.test(tag));
  addCheck({
    id: "wcag_img_alt",
    category: "WCAG 2.1",
    title: "All <img> Elements Include alt Text",
    weight: 8,
    pass: imgsMissingAlt.length === 0,
    message: imgTags.length === 0
      ? "No <img> elements without alt attributes."
      : imgsMissingAlt.length === 0
        ? `All ${imgTags.length} <img> element(s) include alt attributes.`
        : `${imgsMissingAlt.length} of ${imgTags.length} <img> element(s) missing alt attribute.`,
    fix: "Add descriptive alt=\"...\" (or alt=\"\" for purely decorative images) to every <img>.",
  });

  const labelRanges = matchAll(source, /<label\b[^>]*>[\s\S]*?<\/label>/gi).map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
  }));
  const inputMatches = matchAll(source, /<input\b[^>]*>/gi)
    .filter((m) => !/type=["'](?:hidden|submit|button|reset)["']/i.test(m[0]));
  const labelForIds = new Set(matchAll(source, /<label\b[^>]*\bfor=["']([^"']+)["']/gi).map((m) => m[1]));
  const unlabeledInputs = inputMatches.filter((m) => {
    const tag = m[0];
    const pos = m.index;
    const hasAria = /\baria-label(?:ledby)?\s*=\s*["'][^"']+["']/i.test(tag);
    const idMatch = tag.match(/\bid\s*=\s*["']([^"']+)["']/i);
    const hasForLabel = idMatch && labelForIds.has(idMatch[1]);
    const insideLabel = labelRanges.some((r) => pos >= r.start && pos < r.end);
    return !hasAria && !hasForLabel && !insideLabel;
  });
  addCheck({
    id: "wcag_input_labels",
    category: "WCAG 2.1",
    title: "Form Controls Have Accessible Labels",
    weight: 7,
    pass: unlabeledInputs.length === 0,
    message: inputMatches.length === 0
      ? "No unlabeled form inputs detected."
      : unlabeledInputs.length === 0
        ? `All ${inputMatches.length} form input(s) have associated labels or ARIA labels.`
        : `${unlabeledInputs.length} form input(s) lack a <label> or aria-label.`,
    fix: "Associate every input with a <label for=\"id\">, wrap it in <label>, or provide an explicit aria-label.",
  });

  // --- OpenGraph (18 pts) ---
  const hasOgTitle = /<meta\b[^>]*property=["']og:title["'][^>]*content=["'][^"']+["']|<meta\b[^>]*content=["'][^"']+["'][^>]*property=["']og:title["']/i.test(source);
  addCheck({
    id: "og_title",
    category: "OpenGraph",
    title: "OpenGraph og:title",
    weight: 6,
    pass: hasOgTitle,
    message: hasOgTitle ? "og:title metadata present." : "Missing <meta property=\"og:title\">.",
    fix: "Add <meta property=\"og:title\" content=\"...\"> for rich social and agent previews.",
  });

  const hasOgDesc = /<meta\b[^>]*property=["']og:description["'][^>]*content=["'][^"']+["']|<meta\b[^>]*content=["'][^"']+["'][^>]*property=["']og:description["']/i.test(source);
  addCheck({
    id: "og_description",
    category: "OpenGraph",
    title: "OpenGraph og:description",
    weight: 6,
    pass: hasOgDesc,
    message: hasOgDesc ? "og:description metadata present." : "Missing <meta property=\"og:description\">.",
    fix: "Add <meta property=\"og:description\" content=\"...\">.",
  });

  const hasOgType = /<meta\b[^>]*property=["']og:type["'][^>]*content=["'][^"']+["']|<meta\b[^>]*content=["'][^"']+["'][^>]*property=["']og:type["']/i.test(source);
  addCheck({
    id: "og_type",
    category: "OpenGraph",
    title: "OpenGraph og:type",
    weight: 6,
    pass: hasOgType,
    message: hasOgType ? "og:type metadata present." : "Missing <meta property=\"og:type\">.",
    fix: "Add <meta property=\"og:type\" content=\"website\">.",
  });

  // --- Security Hygiene (24 pts) ---
  const inlineHandlers = matchAll(source, /\bon(?:click|load|error|mouseover|focus|submit|input|change)\s*=\s*["']/gi);
  addCheck({
    id: "sec_no_inline_handlers",
    category: "Security",
    title: "No Inline JS Event Handlers (CSP-Safe)",
    weight: 8,
    pass: inlineHandlers.length === 0,
    message: inlineHandlers.length === 0
      ? "Zero inline DOM event handlers detected (CSP-friendly)."
      : `Detected ${inlineHandlers.length} inline event handler(s) (e.g. onclick= / onerror=).`,
    fix: "Remove inline onclick=/onerror= attributes and bind listeners in ES modules to support strict CSP.",
  });

  const insecureScripts = matchAll(source, /<script\b[^>]*\bsrc=["']http:\/\/(?!(?:localhost|127\.0\.0\.1)\b)[^"']+["']/gi);
  const jsLinks = matchAll(source, /\bhref=["']\s*javascript:/gi);
  addCheck({
    id: "sec_no_mixed_scripts",
    category: "Security",
    title: "No Insecure HTTP Scripts or javascript: URLs",
    weight: 8,
    pass: insecureScripts.length === 0 && jsLinks.length === 0,
    message: insecureScripts.length === 0 && jsLinks.length === 0
      ? "No mixed-content http:// external scripts or javascript: links found."
      : `Found ${insecureScripts.length} insecure http:// script(s) and ${jsLinks.length} javascript: URL(s).`,
    fix: "Load all external scripts over HTTPS and replace javascript: hrefs with semantic buttons.",
  });

  const blankAnchors = matchAll(source, /<a\b[^>]*\btarget=["']_blank["'][^>]*>/gi).map((m) => m[0]);
  const unsafeBlankAnchors = blankAnchors.filter((tag) => !/\brel\s*=\s*["'][^"']*\bnoopener\b[^"']*["']/i.test(tag));
  addCheck({
    id: "sec_safe_target_blank",
    category: "Security",
    title: "External target=\"_blank\" Uses rel=\"noopener\"",
    weight: 8,
    pass: unsafeBlankAnchors.length === 0,
    message: blankAnchors.length === 0
      ? "No unsafe target=\"_blank\" links."
      : unsafeBlankAnchors.length === 0
        ? `All ${blankAnchors.length} target="_blank" link(s) include rel="noopener".`
        : `${unsafeBlankAnchors.length} target="_blank" link(s) missing rel="noopener".`,
    fix: "Add rel=\"noopener noreferrer\" to all target=\"_blank\" links to prevent tabnabbing.",
  });

  const score = findings.reduce((sum, f) => sum + f.earned, 0);
  const maxScore = findings.reduce((sum, f) => sum + f.weight, 0);
  const passedCount = findings.filter((f) => f.status === "pass").length;

  const categories = {};
  for (const cat of PEER_AUDITOR_INFO.categories) {
    const items = findings.filter((f) => f.category === cat);
    const earned = items.reduce((s, x) => s + x.earned, 0);
    const total = items.reduce((s, x) => s + x.weight, 0);
    categories[cat] = {
      earned,
      total,
      percent: total ? Math.round((earned / total) * 100) : 100,
      passed: items.filter((x) => x.status === "pass").length,
      count: items.length,
    };
  }

  return {
    ok: true,
    peer: PEER_AUDITOR_INFO.peerName,
    network: PEER_AUDITOR_INFO.network,
    targetLabel,
    score,
    maxScore,
    grade: gradeFromScore(score),
    passedCount,
    totalChecks: findings.length,
    categories,
    findings,
    fixes: findings.filter((f) => f.fix).map((f) => ({ id: f.id, category: f.category, title: f.title, fix: f.fix })),
    auditedAt: new Date().toISOString(),
  };
}
