import PDFDocument from 'pdfkit';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

const PRESETS = {
  standard: {
    margin: 38,
    nameSize: 18,
    headlineSize: 10,
    sectionSize: 10.5,
    bodySize: 9.5,
    metaSize: 8.5,
    lineGap: 1.8,
    sectionGap: 9,
    itemGap: 5,
    maxBioChars: 550,
    maxDescChars: 240
  },
  compact: {
    margin: 28,
    nameSize: 15.5,
    headlineSize: 9,
    sectionSize: 9.5,
    bodySize: 8.4,
    metaSize: 7.8,
    lineGap: 1.0,
    sectionGap: 6,
    itemGap: 3.5,
    maxBioChars: 380,
    maxDescChars: 180
  }
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  })[char]);
}

function stripHtml(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function readEditableText(field) {
  if (field && typeof field === 'object' && !Array.isArray(field)) {
    return stripHtml(typeof field.value === 'string' ? field.value : '');
  }
  return stripHtml(typeof field === 'string' ? field : '');
}

function sanitizeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function truncateText(text, maxChars) {
  if (!text || text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(0, maxChars - 3)).trimEnd()}...`;
}

/**
 * Normalize either flat portfolio JSON or MongoDB Portfolio + Snapshot shape
 * into an ATS-friendly resume model respecting project visibility and order.
 */
export function normalizeResumeData(input = {}, options = {}) {
  const snapshot = options.snapshot || input.snapshot || input.snapshotId || {};
  const profile = snapshot.profile || input.profile || {};

  const githubUsername = stripHtml(
    input.githubUsername || profile.login || snapshot.githubUsername || input.slug || ''
  );
  const name = stripHtml(input.name || profile.name || githubUsername || 'Developer');
  const headline = readEditableText(input.headline);
  const bio = readEditableText(input.bio) || stripHtml(profile.bio || '');
  const email = stripHtml(input.email || profile.email || '');
  const location = stripHtml(input.location || profile.location || '');
  const website = sanitizeUrl(input.website || input.blog || profile.blog || '');
  const githubUrl = githubUsername ? `https://github.com/${encodeURIComponent(githubUsername)}` : '';

  const rawProjects = Array.isArray(input.projects) ? input.projects : [];
  const projects = rawProjects
    .map((proj, index) => ({ proj, index }))
    .filter(({ proj }) => proj && proj.visible !== false)
    .sort((a, b) => {
      const orderA = Number.isFinite(Number(a.proj.order)) ? Number(a.proj.order) : a.index;
      const orderB = Number.isFinite(Number(b.proj.order)) ? Number(b.proj.order) : b.index;
      return orderA - orderB || a.index - b.index;
    })
    .map(({ proj }) => ({
      title: stripHtml(proj.title || proj.name || 'Project'),
      description: readEditableText(proj.description),
      tags: Array.isArray(proj.tags)
        ? proj.tags.map((t) => stripHtml(String(t))).filter(Boolean).slice(0, 5)
        : [],
      liveUrl: sanitizeUrl(proj.liveUrl || proj.homepage || ''),
      repoUrl: sanitizeUrl(proj.repoUrl || proj.html_url || '')
    }));

  const rawSections = Array.isArray(input.sections) ? input.sections : [];
  const sections = rawSections
    .filter((sec) => sec && sec.type && Array.isArray(sec.items) && sec.items.length > 0)
    .map((sec) => ({
      type: String(sec.type).toUpperCase(),
      items: sec.items.map((item) => {
        if (typeof item === 'string') return { label: stripHtml(item), detail: '', url: '' };
        return {
          label: stripHtml(item.title || item.name || item.role || item.degree || item.label || ''),
          sublabel: stripHtml(item.company || item.organization || item.school || item.issuer || ''),
          period: stripHtml(item.period || item.dates || item.year || ''),
          detail: stripHtml(item.description || item.summary || item.value || ''),
          url: sanitizeUrl(item.url || '')
        };
      })
    }));

  const skillsFromSections = sections
    .filter((s) => s.type === 'SKILLS')
    .flatMap((s) => s.items.map((i) => i.label).filter(Boolean));
  const skillsFromInput = Array.isArray(input.skills)
    ? input.skills.map((s) => stripHtml(String(s))).filter(Boolean)
    : [];
  const skillsFromProjects = projects.flatMap((p) => p.tags);
  const skillsFromLanguages =
    snapshot.languages && typeof snapshot.languages === 'object' ? Object.keys(snapshot.languages) : [];

  const skills = [...new Set([...skillsFromInput, ...skillsFromSections, ...skillsFromLanguages, ...skillsFromProjects])].slice(
    0,
    18
  );

  const extraSections = sections.filter((s) => s.type !== 'SKILLS');

  return {
    slug: stripHtml(input.slug || githubUsername || 'resume'),
    name,
    headline,
    bio,
    email,
    location,
    website,
    githubUsername,
    githubUrl,
    projects,
    skills,
    extraSections
  };
}

/**
 * Build single-column, ATS-friendly HTML resume from the edited portfolio.
 * Respects project visibility and order, escapes all values, and renders clickable links.
 */
export function buildResumeHtml(portfolio = {}, options = {}) {
  const data = normalizeResumeData(portfolio, options);

  const contactParts = [];
  if (data.email) {
    contactParts.push(`<a href="mailto:${escapeHtml(data.email)}">${escapeHtml(data.email)}</a>`);
  }
  if (data.location) {
    contactParts.push(`<span>${escapeHtml(data.location)}</span>`);
  }
  if (data.githubUrl) {
    contactParts.push(`<a href="${escapeHtml(data.githubUrl)}">${escapeHtml(data.githubUrl)}</a>`);
  }
  if (data.website) {
    contactParts.push(`<a href="${escapeHtml(data.website)}">${escapeHtml(data.website)}</a>`);
  }

  const projectsHtml = data.projects
    .map((p) => {
      const links = [
        p.liveUrl ? `<a href="${escapeHtml(p.liveUrl)}">Live</a>` : '',
        p.repoUrl ? `<a href="${escapeHtml(p.repoUrl)}">Code</a>` : ''
      ]
        .filter(Boolean)
        .join(' | ');
      const tagsLine = p.tags.length > 0 ? `<div class="meta">Tech: ${escapeHtml(p.tags.join(', '))}</div>` : '';
      return `<li>
        <div><strong>${escapeHtml(p.title)}</strong>${links ? ` — ${links}` : ''}</div>
        ${p.description ? `<p>${escapeHtml(p.description)}</p>` : ''}
        ${tagsLine}
      </li>`;
    })
    .join('');

  const skillsHtml =
    data.skills.length > 0
      ? `<h2>Skills</h2><p>${escapeHtml(data.skills.join(' · '))}</p>`
      : '';

  const extraSectionsHtml = data.extraSections
    .map((sec) => {
      const heading = sec.type.charAt(0) + sec.type.slice(1).toLowerCase();
      const itemsHtml = sec.items
        .map((item) => {
          const title = [item.label, item.sublabel, item.period].filter(Boolean).join(' — ');
          const linkHtml = item.url ? ` (<a href="${escapeHtml(item.url)}">${escapeHtml(item.url)}</a>)` : '';
          return `<li><strong>${escapeHtml(title)}</strong>${linkHtml}${item.detail ? `<p>${escapeHtml(item.detail)}</p>` : ''}</li>`;
        })
        .join('');
      return `<h2>${escapeHtml(heading)}</h2><ul>${itemsHtml}</ul>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(data.name)} — Resume</title>
  <style>
    @page { size: A4; margin: 12mm; }
    body { font: 11px/1.4 Arial, Helvetica, sans-serif; color: #111; max-width: 760px; margin: 20px auto; }
    h1 { font-size: 20px; margin: 0 0 2px; }
    .headline { font-size: 12px; color: #333; margin: 0 0 4px; }
    .contact { font-size: 10.5px; color: #333; margin: 0 0 10px; }
    .contact a, li a { color: #1d4ed8; text-decoration: underline; }
    h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #bbb; padding-bottom: 2px; margin: 10px 0 6px; }
    ul { margin: 0; padding-left: 16px; }
    li { margin-bottom: 6px; }
    p { margin: 2px 0; }
    .meta { font-size: 10px; color: #444; }
  </style>
</head>
<body>
  <h1>${escapeHtml(data.name)}</h1>
  ${data.headline ? `<p class="headline">${escapeHtml(data.headline)}</p>` : ''}
  ${contactParts.length ? `<p class="contact">${contactParts.join(' &middot; ')}</p>` : ''}
  ${data.bio ? `<h2>Summary</h2><p>${escapeHtml(data.bio)}</p>` : ''}
  ${skillsHtml}
  <h2>Projects</h2>
  ${projectsHtml ? `<ul>${projectsHtml}</ul>` : '<p>No public projects selected.</p>'}
  ${extraSectionsHtml}
</body>
</html>`;
}

function estimateSectionHeight(doc, data, preset) {
  const width = A4_WIDTH - preset.margin * 2;
  let height = 0;

  doc.font('Helvetica-Bold').fontSize(preset.nameSize);
  height += doc.heightOfString(data.name, { width }) + 2;

  if (data.headline) {
    doc.font('Helvetica').fontSize(preset.headlineSize);
    height += doc.heightOfString(data.headline, { width }) + 2;
  }

  height += 16; // contact line + header divider

  if (data.bio) {
    height += 18;
    doc.font('Helvetica').fontSize(preset.bodySize);
    height += doc.heightOfString(truncateText(data.bio, preset.maxBioChars), {
      width,
      lineGap: preset.lineGap
    });
    height += preset.sectionGap;
  }

  if (data.skills.length > 0) {
    height += 18;
    doc.font('Helvetica').fontSize(preset.bodySize);
    height += doc.heightOfString(data.skills.join(' · '), { width, lineGap: preset.lineGap });
    height += preset.sectionGap;
  }

  if (data.projects.length > 0) {
    height += 18;
    for (const proj of data.projects) {
      doc.font('Helvetica-Bold').fontSize(preset.bodySize);
      height += doc.heightOfString(proj.title, { width }) + 2;
      if (proj.description) {
        doc.font('Helvetica').fontSize(preset.bodySize);
        height += doc.heightOfString(truncateText(proj.description, preset.maxDescChars), {
          width,
          lineGap: preset.lineGap
        });
      }
      if (proj.tags.length > 0) {
        doc.font('Helvetica').fontSize(preset.metaSize);
        height += doc.heightOfString(`Tech: ${proj.tags.join(', ')}`, { width });
      }
      height += preset.itemGap;
    }
  }

  for (const sec of data.extraSections) {
    height += 18;
    for (const item of sec.items) {
      const header = [item.label, item.sublabel, item.period].filter(Boolean).join(' — ');
      doc.font('Helvetica-Bold').fontSize(preset.bodySize);
      height += doc.heightOfString(header || 'Item', { width });
      if (item.detail) {
        doc.font('Helvetica').fontSize(preset.bodySize);
        height += doc.heightOfString(truncateText(item.detail, preset.maxDescChars), {
          width,
          lineGap: preset.lineGap
        });
      }
      height += preset.itemGap;
    }
  }

  return height;
}

function drawSectionHeading(doc, title, x, y, width, preset) {
  doc.font('Helvetica-Bold').fontSize(preset.sectionSize).fillColor('#111827');
  doc.text(title.toUpperCase(), x, y, { width, lineBreak: false });
  const lineY = y + preset.sectionSize + 2;
  doc.moveTo(x, lineY).lineTo(x + width, lineY).lineWidth(0.6).strokeColor('#CBD5E1').stroke();
  return lineY + 4;
}

function drawContactLinks(doc, data, x, y, width, preset) {
  const items = [];
  if (data.email) items.push({ text: data.email, link: `mailto:${data.email}` });
  if (data.location) items.push({ text: data.location, link: null });
  if (data.githubUrl) items.push({ text: `github.com/${data.githubUsername}`, link: data.githubUrl });
  if (data.website) items.push({ text: data.website.replace(/^https?:\/\//, ''), link: data.website });

  if (items.length === 0) return y;

  doc.font('Helvetica').fontSize(preset.metaSize);
  let cursorX = x;
  let cursorY = y;

  items.forEach((item, idx) => {
    const sep = idx > 0 ? '  |  ' : '';
    const sepWidth = sep ? doc.widthOfString(sep) : 0;
    const textWidth = doc.widthOfString(item.text);
    if (cursorX + sepWidth + textWidth > x + width) {
      cursorX = x;
      cursorY += preset.metaSize + 3;
    } else if (sep) {
      doc.fillColor('#475569').text(sep, cursorX, cursorY, { lineBreak: false });
      cursorX += sepWidth;
    }

    if (item.link) {
      doc.fillColor('#1D4ED8').text(item.text, cursorX, cursorY, {
        lineBreak: false,
        link: item.link,
        underline: true
      });
    } else {
      doc.fillColor('#334155').text(item.text, cursorX, cursorY, { lineBreak: false });
    }
    cursorX += textWidth;
  });

  return cursorY + preset.metaSize + 6;
}

/**
 * Generate a single-page, ATS-friendly PDF Buffer from the edited portfolio.
 * Guarantees 1 page, selectable text, clickable project links, and exclusion of hidden projects.
 */
export async function generateResumePdf(portfolio = {}, options = {}) {
  const data = normalizeResumeData(portfolio, options);

  // Measure on a lightweight document to choose standard vs compact spacing
  const measureDoc = new PDFDocument({ size: 'A4', margin: PRESETS.standard.margin, autoFirstPage: true });
  const standardBudget = A4_HEIGHT - PRESETS.standard.margin * 2;
  const standardEstimate = estimateSectionHeight(measureDoc, data, PRESETS.standard);
  measureDoc.end();

  const preset = standardEstimate <= standardBudget ? PRESETS.standard : PRESETS.compact;
  const margin = preset.margin;
  const width = A4_WIDTH - margin * 2;
  const maxY = A4_HEIGHT - margin;

  const doc = new PDFDocument({
    size: 'A4',
    margin,
    autoFirstPage: true,
    info: {
      Title: `${data.name} - Resume`,
      Author: data.name,
      Subject: 'ATS-Friendly Single-Page Developer Resume'
    }
  });

  const chunks = [];
  const pdfDone = new Promise((resolve, reject) => {
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  let y = margin;

  // Header: Name & Headline
  doc.font('Helvetica-Bold').fontSize(preset.nameSize).fillColor('#0F172A');
  doc.text(data.name, margin, y, { width });
  y = doc.y + 1;

  if (data.headline) {
    doc.font('Helvetica').fontSize(preset.headlineSize).fillColor('#334155');
    doc.text(data.headline, margin, y, { width });
    y = doc.y + 2;
  }

  y = drawContactLinks(doc, data, margin, y, width, preset);
  doc.moveTo(margin, y).lineTo(margin + width, y).lineWidth(0.8).strokeColor('#94A3B8').stroke();
  y += preset.sectionGap;

  // Summary
  if (data.bio && y + 36 <= maxY) {
    y = drawSectionHeading(doc, 'Summary', margin, y, width, preset);
    const bioText = truncateText(data.bio, preset.maxBioChars);
    doc.font('Helvetica').fontSize(preset.bodySize).fillColor('#1E293B');
    const bioHeight = doc.heightOfString(bioText, { width, lineGap: preset.lineGap });
    if (y + bioHeight <= maxY) {
      doc.text(bioText, margin, y, { width, lineGap: preset.lineGap });
      y = doc.y + preset.sectionGap;
    }
  }

  // Skills (plain comma-separated single column, no tables)
  if (data.skills.length > 0 && y + 32 <= maxY) {
    y = drawSectionHeading(doc, 'Technical Skills', margin, y, width, preset);
    const skillsText = data.skills.join(', ');
    doc.font('Helvetica').fontSize(preset.bodySize).fillColor('#1E293B');
    const skillsHeight = doc.heightOfString(skillsText, { width, lineGap: preset.lineGap });
    if (y + skillsHeight <= maxY) {
      doc.text(skillsText, margin, y, { width, lineGap: preset.lineGap });
      y = doc.y + preset.sectionGap;
    }
  }

  // Projects (respecting visibility & order, with clickable links)
  if (data.projects.length > 0 && y + 36 <= maxY) {
    y = drawSectionHeading(doc, 'Projects', margin, y, width, preset);

    for (const proj of data.projects) {
      const descText = proj.description ? truncateText(proj.description, preset.maxDescChars) : '';
      const tagsText = proj.tags.length > 0 ? `Tech: ${proj.tags.join(', ')}` : '';

      doc.font('Helvetica-Bold').fontSize(preset.bodySize);
      const titleHeight = doc.heightOfString(proj.title, { width });
      doc.font('Helvetica').fontSize(preset.bodySize);
      const descHeight = descText ? doc.heightOfString(descText, { width, lineGap: preset.lineGap }) : 0;
      doc.font('Helvetica').fontSize(preset.metaSize);
      const tagsHeight = tagsText ? doc.heightOfString(tagsText, { width }) : 0;
      const linksHeight = proj.liveUrl || proj.repoUrl ? preset.metaSize + 3 : 0;

      const blockHeight = titleHeight + descHeight + tagsHeight + linksHeight + preset.itemGap + 2;
      if (y + blockHeight > maxY) {
        break; // Stop cleanly before spilling onto a second page
      }

      // Title line + inline clickable links when space permits
      doc.font('Helvetica-Bold').fontSize(preset.bodySize).fillColor('#0F172A');
      const titleWidth = doc.widthOfString(proj.title);
      doc.text(proj.title, margin, y, { width, lineBreak: titleWidth > width * 0.65 });

      let linkX = margin + titleWidth + 8;
      let linkY = y;
      const linkParts = [];
      if (proj.liveUrl) linkParts.push({ label: 'Live Demo', url: proj.liveUrl });
      if (proj.repoUrl) linkParts.push({ label: 'GitHub', url: proj.repoUrl });

      if (linkParts.length > 0) {
        doc.font('Helvetica').fontSize(preset.metaSize);
        const totalLinksWidth = linkParts.reduce((sum, l) => sum + doc.widthOfString(l.label) + 12, 0);
        if (titleWidth > width * 0.65 || linkX + totalLinksWidth > margin + width) {
          linkX = margin;
          linkY = doc.y + 1;
        }
        linkParts.forEach((lp, idx) => {
          if (idx > 0) {
            doc.fillColor('#64748B').text(' | ', linkX, linkY, { lineBreak: false });
            linkX += doc.widthOfString(' | ');
          }
          doc.fillColor('#1D4ED8').text(lp.label, linkX, linkY, {
            lineBreak: false,
            link: lp.url,
            underline: true
          });
          linkX += doc.widthOfString(lp.label);
        });
        y = Math.max(doc.y, linkY + preset.metaSize + 2) + 1;
      } else {
        y = doc.y + 1;
      }

      if (descText) {
        doc.font('Helvetica').fontSize(preset.bodySize).fillColor('#1E293B');
        doc.text(descText, margin, y, { width, lineGap: preset.lineGap });
        y = doc.y + 1;
      }

      if (tagsText) {
        doc.font('Helvetica').fontSize(preset.metaSize).fillColor('#475569');
        doc.text(tagsText, margin, y, { width });
        y = doc.y;
      }

      y += preset.itemGap;
    }

    y += Math.max(0, preset.sectionGap - preset.itemGap);
  }

  // Extra sections (Experience, Education, Achievements, Links) while space remains on page 1
  for (const sec of data.extraSections) {
    if (y + 34 > maxY) break;
    const heading = sec.type.charAt(0) + sec.type.slice(1).toLowerCase();
    const nextY = drawSectionHeading(doc, heading, margin, y, width, preset);
    let wroteItem = false;
    y = nextY;

    for (const item of sec.items) {
      const header = [item.label, item.sublabel, item.period].filter(Boolean).join(' — ');
      const detail = item.detail ? truncateText(item.detail, preset.maxDescChars) : '';

      doc.font('Helvetica-Bold').fontSize(preset.bodySize);
      const hHeight = header ? doc.heightOfString(header, { width }) : 0;
      doc.font('Helvetica').fontSize(preset.bodySize);
      const dHeight = detail ? doc.heightOfString(detail, { width, lineGap: preset.lineGap }) : 0;

      if (y + hHeight + dHeight + preset.itemGap > maxY) break;

      if (header) {
        doc.font('Helvetica-Bold').fontSize(preset.bodySize).fillColor('#0F172A');
        if (item.url) {
          doc.text(header, margin, y, { width, link: item.url, underline: true });
        } else {
          doc.text(header, margin, y, { width });
        }
        y = doc.y + 1;
      }

      if (detail) {
        doc.font('Helvetica').fontSize(preset.bodySize).fillColor('#1E293B');
        doc.text(detail, margin, y, { width, lineGap: preset.lineGap });
        y = doc.y;
      }

      y += preset.itemGap;
      wroteItem = true;
    }

    if (wroteItem) {
      y += Math.max(0, preset.sectionGap - preset.itemGap);
    }
  }

  doc.end();
  return pdfDone;
}

export const buildResumePdf = generateResumePdf;
