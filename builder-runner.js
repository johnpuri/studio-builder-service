import express from 'express';
import axios from 'axios';
import fs from 'fs-extra';
import path from 'path';
import crypto from 'crypto';

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 4020;
const OPENCODE_BASE_URL = process.env.OPENCODE_BASE_URL || 'https://opencode.ai/zen/go/v1';
const OPENCODE_API_KEY = process.env.OPENCODE_API_KEY || '';
const OPENCODE_MODEL = process.env.OPENCODE_MODEL_BUILDER || 'qwen3.8-flash';
const BUILDS_DIR = process.env.BUILDS_DIR || '/builds';
const RELEASED_DIR = process.env.RELEASED_DIR || '/released';

fs.ensureDirSync(BUILDS_DIR);
fs.ensureDirSync(RELEASED_DIR);

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function validateConceptSpec(spec, leadFacts) {
  return {
    businessName: String(spec.businessName || leadFacts.title || 'Local Business').slice(0, 100),
    tagline: String(spec.tagline || 'Fast, Mobile-First Local Service').slice(0, 140),
    primaryPhone: String(spec.primaryPhone || leadFacts.phone || '').slice(0, 32),
    address: String(spec.address || leadFacts.address || '').slice(0, 180),
    hours: String(spec.hours || 'Call for Today’s Hours').slice(0, 120),
    vertical: String(spec.vertical || leadFacts.vertical || 'contractor').toLowerCase(),
    observedFlaw: String(spec.observedFlaw || leadFacts.observedFlaw || 'Mobile layout friction'),
    services: Array.isArray(spec.services) && spec.services.length > 0
      ? spec.services.slice(0, 8).map(s => ({
          name: String(s.name || 'Service').slice(0, 80),
          description: String(s.description || '').slice(0, 180),
          price: s.price ? String(s.price).slice(0, 24) : ''
        }))
      : [{ name: 'Core Local Service', description: 'Direct phone scheduling and fast response.', price: '' }],
    accentColor: /^#[0-9a-fA-F]{6}$/.test(spec.accentColor || '') ? spec.accentColor : '#0f766e'
  };
}

export async function generateConceptSpec(leadFacts) {
  console.log(`[Builder Service] Generating ConceptSpec for ${leadFacts.title} via ${OPENCODE_MODEL}...`);

  const prompt = `You are a mobile UX conversion specialist. Extract and structure ONLY verified facts into strict JSON (no markdown, no invented prices or claims).
Business Facts:
${JSON.stringify(leadFacts, null, 2)}

Output JSON schema:
{
  "businessName": string,
  "tagline": string,
  "primaryPhone": string,
  "address": string,
  "hours": string,
  "vertical": string,
  "observedFlaw": string,
  "services": [{"name": string, "description": string, "price": string}],
  "accentColor": string
}`;

  if (!OPENCODE_API_KEY) {
    return validateConceptSpec({}, leadFacts);
  }

  try {
    const res = await axios.post(
      `${OPENCODE_BASE_URL}/chat/completions`,
      {
        model: OPENCODE_MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2,
        max_tokens: 1500
      },
      {
        headers: {
          Authorization: `Bearer ${OPENCODE_API_KEY}`,
          'Content-Type': 'application/json',
          'x-opencode-session': `builder-${leadFacts.slug || 'default'}`
        },
        timeout: 30000
      }
    );

    const rawContent = (res.data.choices?.[0]?.message?.content || '').trim();
    const cleanJson = rawContent.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
    return validateConceptSpec(JSON.parse(cleanJson), leadFacts);
  } catch (err) {
    console.warn(`[Builder Service] OpenCode Go fallback to deterministic spec: ${err.message}`);
    return validateConceptSpec({}, leadFacts);
  }
}

export async function buildStaticSite(slug, conceptSpec) {
  const targetBuildDir = path.join(BUILDS_DIR, slug);
  const distDir = path.join(RELEASED_DIR, slug, 'dist');
  fs.ensureDirSync(targetBuildDir);
  fs.ensureDirSync(distDir);

  const specPath = path.join(targetBuildDir, 'concept-spec.json');
  fs.writeJsonSync(specPath, conceptSpec, { spaces: 2 });

  const ctaLabel =
    conceptSpec.vertical === 'restaurant' ? 'View Mobile Menu & Reserve' :
    conceptSpec.vertical === 'salon' ? 'Book Appointment Now' :
    conceptSpec.vertical === 'dentist' ? 'Emergency / Book Visit' :
    'Call 24/7 Dispatch';

  const servicesHtml = conceptSpec.services.map(s => `
    <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex justify-between items-start gap-3">
      <div>
        <div class="font-semibold text-sm text-slate-900">${escapeHtml(s.name)}</div>
        ${s.description ? `<p class="text-xs text-slate-600 mt-1">${escapeHtml(s.description)}</p>` : ''}
      </div>
      ${s.price ? `<span class="text-xs font-bold px-2 py-1 rounded bg-emerald-50 text-emerald-700 whitespace-nowrap">${escapeHtml(s.price)}</span>` : ''}
    </div>
  `).join('\n');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow">
  <title>${escapeHtml(conceptSpec.businessName)} | Mobile Redesign Concept</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-50 text-slate-900 font-sans antialiased pb-24">
  <aside class="bg-amber-100 border-b border-amber-300 px-4 py-2 text-xs text-amber-900 flex justify-between items-center">
    <span><strong>Private Redesign Concept</strong> prepared for ${escapeHtml(conceptSpec.businessName)}</span>
    <span class="font-mono text-[10px]">14-Day Preview</span>
  </aside>

  <header class="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between shadow-sm">
    <div class="font-bold text-base text-slate-900 truncate pr-2">${escapeHtml(conceptSpec.businessName)}</div>
    ${conceptSpec.primaryPhone ? `<a href="tel:${escapeHtml(conceptSpec.primaryPhone)}" style="background:${conceptSpec.accentColor}" class="text-white font-semibold text-xs px-4 py-2 rounded-full shadow whitespace-nowrap">Call Now</a>` : ''}
  </header>

  <section class="px-5 pt-8 pb-6 text-center max-w-xl mx-auto">
    <span class="inline-block bg-emerald-100 text-emerald-800 text-[11px] font-bold px-3 py-1 rounded-full mb-3 uppercase tracking-wider">
      ${escapeHtml(conceptSpec.tagline)}
    </span>
    <h1 class="text-3xl font-extrabold tracking-tight text-slate-900 mb-3">
      ${escapeHtml(conceptSpec.businessName)}
    </h1>
    <p class="text-slate-600 text-sm mb-6">${escapeHtml(conceptSpec.address)} &middot; ${escapeHtml(conceptSpec.hours)}</p>
    <div class="flex flex-col sm:flex-row justify-center gap-3">
      ${conceptSpec.primaryPhone ? `<a href="tel:${escapeHtml(conceptSpec.primaryPhone)}" style="background:${conceptSpec.accentColor}" class="text-white text-sm font-bold px-6 py-3 rounded-xl shadow">${ctaLabel}: ${escapeHtml(conceptSpec.primaryPhone)}</a>` : ''}
      <a href="#services" class="bg-white border border-slate-300 text-slate-800 text-sm font-semibold px-6 py-3 rounded-xl">Explore Services</a>
    </div>
  </section>

  <section id="services" class="px-4 py-4 max-w-xl mx-auto space-y-3">
    <h2 class="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">Services &amp; Offerings</h2>
    ${servicesHtml}
  </section>

  <section class="px-4 py-6 max-w-xl mx-auto">
    <form class="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
      <h3 class="font-bold text-base text-slate-900">Quick Mobile Request (Demo Mode)</h3>
      <input type="text" placeholder="Your Name" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" required>
      <input type="tel" placeholder="Phone Number" class="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" required>
      <button type="submit" style="background:${conceptSpec.accentColor}" class="w-full text-white font-bold py-2.5 rounded-lg text-sm">Request Callback</button>
    </form>
  </section>

  <nav class="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-6 py-2.5 flex justify-around items-center shadow-lg z-50">
    ${conceptSpec.primaryPhone ? `<a href="tel:${escapeHtml(conceptSpec.primaryPhone)}" class="text-xs font-bold text-emerald-700">📞 Call</a>` : ''}
    <a href="#services" class="text-xs font-semibold text-slate-700">☰ Services</a>
    <a href="https://maps.google.com/?q=${encodeURIComponent(conceptSpec.address)}" target="_blank" rel="noopener" class="text-xs font-semibold text-slate-700">📍 Directions</a>
  </nav>

  <script>
    document.querySelectorAll('form').forEach(f => {
      f.addEventListener('submit', e => {
        e.preventDefault();
        alert('Concept Preview Demo Mode: On your live domain, this routes directly to your business email/SMS.');
      });
    });
  </script>
</body>
</html>`;

  const outPath = path.join(distDir, 'index.html');
  fs.writeFileSync(outPath, html, 'utf8');
  const artifactHash = crypto.createHash('sha256').update(html).digest('hex');

  console.log(`[Builder Service] Static preview compiled -> ${outPath}`);
  return { distPath: outPath, artifactHash, specPath };
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'studio-builder-service', model: OPENCODE_MODEL });
});

app.post('/build', async (req, res) => {
  const { slug, leadFacts } = req.body || {};
  if (!slug || !leadFacts) return res.status(400).json({ error: 'slug and leadFacts are required' });
  try {
    const spec = await generateConceptSpec({ ...leadFacts, slug });
    const artifact = await buildStaticSite(slug, spec);
    res.json({ status: 'ok', spec, ...artifact });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => console.log(`[Builder Service] Listening on :${PORT} (Model: ${OPENCODE_MODEL})`));
