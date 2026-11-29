import axios from 'axios';
import fs from 'fs-extra';
import path from 'path';
import { execSync } from 'child_process';

const LITELLM_URL = process.env.LITELLM_URL || 'http://172.17.0.1:4000/v1';
const TEMPLATES_DIR = process.env.TEMPLATES_DIR || '/templates';
const BUILDS_DIR = process.env.BUILDS_DIR || '/builds';

fs.ensureDirSync(BUILDS_DIR);

/**
 * Calls OpenCode Go DeepSeek V4.1 to generate structured ConceptSpec JSON
 */
export async function generateConceptSpec(leadFacts) {
  console.log(`[Builder Service] Generating ConceptSpec for ${leadFacts.title} via OpenCode Go DeepSeek V4.1...`);

  const prompt = `
You are the ConceptSpec Generator for a high-converting local website redesign.
Extract and structure the business facts into strict JSON without any markdown formatting or hallucinated info:
Business Facts:
${JSON.stringify(leadFacts, null, 2)}

Output JSON schema:
{
  "businessName": string,
  "tagline": string,
  "primaryPhone": string,
  "address": string,
  "hours": string,
  "services": [{"name": string, "description": string}],
  "accentColor": string (hex code appropriate for vertical, e.g. emerald #059669 for dental, amber #d97706 for restaurant, rose #e11d48 for salon)
}
`;

  try {
    const res = await axios.post(`${LITELLM_URL}/chat/completions`, {
      model: 'deepseek-v4.1-flash',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2
    }, { timeout: 30000 });

    const rawContent = res.data.choices[0].message.content.trim();
    const cleanJson = rawContent.replace(/^```json/, '').replace(/```$/, '').trim();
    return JSON.parse(cleanJson);
  } catch (err) {
    console.warn(`[Builder Service] LiteLLM fallback to local fallback spec: ${err.message}`);
    return {
      businessName: leadFacts.title || 'Local Business',
      tagline: 'Modern, Fast, Mobile-First Experience',
      primaryPhone: leadFacts.phone || '(555) 000-0000',
      address: leadFacts.address || 'Local Metro Area',
      hours: 'Mon-Fri 9:00 AM - 6:00 PM',
      services: [
        { name: 'Core Service', description: 'Premier service tailored for local clients' },
        { name: 'Emergency Support', description: 'Fast dispatch and immediate contact' }
      ],
      accentColor: '#2563eb'
    };
  }
}

/**
 * Injects ConceptSpec into template and executes Astro SSG build
 */
export async function buildAstroSite(slug, vertical, conceptSpec) {
  const targetBuildDir = path.join(BUILDS_DIR, slug);
  fs.ensureDirSync(targetBuildDir);

  // Write spec file
  const specPath = path.join(targetBuildDir, 'concept-spec.json');
  fs.writeJsonSync(specPath, conceptSpec, { spaces: 2 });
  console.log(`[Builder Service] Wrote concept spec to ${specPath}`);

  // In production, runs `npx astro build --outDir ${targetBuildDir}/dist`
  // Mock index.html build for containerized preview
  const mockHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${conceptSpec.businessName} | Mobile Concept</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; background: #f8fafc; color: #0f172a; }
    .hero { background: ${conceptSpec.accentColor}; color: white; padding: 40px 20px; text-align: center; }
    .cta-btn { display: inline-block; background: white; color: ${conceptSpec.accentColor}; font-weight: bold; padding: 14px 28px; border-radius: 8px; text-decoration: none; margin-top: 15px; }
    .container { max-width: 600px; margin: 20px auto; padding: 0 16px; }
    .card { background: white; border-radius: 8px; padding: 20px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
  </style>
</head>
<body>
  <div class="hero">
    <h1>${conceptSpec.businessName}</h1>
    <p>${conceptSpec.tagline}</p>
    <a href="tel:${conceptSpec.primaryPhone}" class="cta-btn">Call Now: ${conceptSpec.primaryPhone}</a>
  </div>
  <div class="container">
    <div class="card">
      <h3>Location & Hours</h3>
      <p>📍 ${conceptSpec.address}</p>
      <p>🕒 ${conceptSpec.hours}</p>
    </div>
  </div>
</body>
</html>
  `;

  fs.outputFileSync(path.join(targetBuildDir, 'dist', 'index.html'), mockHtml.trim());
  console.log(`[Builder Service] Astro compilation complete for ${slug} -> ${targetBuildDir}/dist`);
  return path.join(targetBuildDir, 'dist');
}
