<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Proposal — Aplikasi Restoran Multi-Cabang</title>
<script src="https://cdn.jsdelivr.net/npm/marked@12/marked.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/dompurify@3/dist/purify.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
<style>
  :root {
    --ink: #1a1f1c;
    --muted: #6b7169;
    --line: #e4e2d9;
    --bg: #fbfbf8;
    --panel: #ffffff;
    --accent: #57606a;
    --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: var(--ink); background: var(--bg); line-height: 1.7; font-size: 16px;
  }

  header {
    position: sticky; top: 0; z-index: 20;
    display: flex; align-items: center; justify-content: center; text-align: center;
    padding: 14px 28px; background: rgba(251,251,248,.9);
    backdrop-filter: blur(10px); border-bottom: 1px solid var(--line);
  }
  .brand { font-weight: 700; font-size: 15px; }
  .brand-sub { font-size: 10.5px; color: var(--muted); font-family: var(--mono); letter-spacing: 1.2px; text-transform: uppercase; margin-top: 1px; }

  main { padding: 32px 24px 80px; }
  .doc { width: 100%; max-width: 100%; }

  /* Markdown */
  .doc h1 { font-size: 30px; letter-spacing: -.3px; line-height: 1.2; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--line); text-align: center; }
  .doc h1 + h3 { text-align: center; color: var(--muted); font-weight: 500; margin-top: 0; }
  .doc h2 { font-size: 22px; margin: 34px 0 12px; padding-bottom: 8px; border-bottom: 1px solid var(--line); letter-spacing: -.2px; }
  .doc h3 { font-size: 17px; margin: 24px 0 8px; }
  .doc h4 { font-size: 15px; margin: 18px 0 6px; }
  .doc p { margin: 12px 0; }
  .doc a { color: var(--accent); }
  .doc ul, .doc ol { margin: 10px 0 10px 26px; }
  .doc li { margin: 5px 0; }
  .doc code { font-family: var(--mono); font-size: 13px; background: #f0f0ea; padding: 1px 6px; border-radius: 4px; }
  .doc pre { background: #101712; color: #e6e9e7; padding: 16px 18px; border-radius: 8px; overflow-x: auto; margin: 14px 0; line-height: 1.5; }
  .doc pre code { background: none; color: inherit; padding: 0; font-size: 12.5px; }
  .doc blockquote { border-left: 3px solid var(--line); padding: 6px 16px; margin: 14px 0; color: var(--muted); background: #f2f4f1; border-radius: 0 6px 6px 0; }
  .doc hr { border: none; border-top: 1px solid var(--line); margin: 26px 0; }
  .doc table { width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px; table-layout: auto; }
  .doc th, .doc td { text-align: left; padding: 10px 13px; border: 1px solid var(--line); overflow-wrap: anywhere; }
  .doc th { background: #f2f2ec; font-weight: 600; font-family: var(--mono); font-size: 11.5px; letter-spacing: .5px; text-transform: uppercase; color: var(--muted); }
  .doc tr:nth-child(even) td { background: #fafaf6; }
  .doc img { max-width: 100%; }
  .diagram-svg { display: flex; justify-content: center; margin: 22px 0; padding: 24px 20px; background: #fff; border: 1px solid var(--line); border-radius: 8px; overflow-x: auto; }
  .diagram-svg svg { height: auto; display: block; }

  footer { border-top: 1px solid var(--line); padding: 28px; text-align: center; color: var(--muted); font-size: 13px; }
  @media (max-width: 640px) { main { padding: 28px 16px 60px; } .doc h1 { font-size: 24px; } }
</style>
</head>
<body>

<header>
  <div>
    <div class="brand">Twin Brother Studio</div>
    <div class="brand-sub">Proposal Pengajuan</div>
  </div>
  <nav style="position:absolute; right:28px; display:flex; gap:16px;">
    <a href="index.php" style="font-size:13px; color:var(--ink); text-decoration:none; font-weight:600;">Proposal</a>
    <a href="progress.php" style="font-size:13px; color:var(--muted); text-decoration:none;">Progress</a>
  </nav>
</header>

<main>
  <article class="doc" id="doc">
    <p style="color:var(--muted)">Memuat proposal…</p>
  </article>
</main>

<footer>© 2026 Twin Brother Studio — Dokumen rahasia untuk keperluan pengajuan proyek.</footer>

<script>
  mermaid.initialize({ startOnLoad: false, theme: 'base', themeVariables: {
    fontFamily: 'inherit', fontSize: '17px', primaryColor: '#eef0f2',
    primaryTextColor: '#1a1f1c', primaryBorderColor: '#cbd3d9', lineColor: '#8a938b',
    secondaryColor: '#f2f2ec', clusterBkg: '#fafaf6', clusterBorder: '#e4e2d9',
    nodeTextColor: '#1a1f1c', edgeLabelBackground: '#fbfbf8'
  }, flowchart: { useMaxWidth: true, htmlLabels: true, nodeSpacing: 46, rankSpacing: 60, padding: 12 } });

  const doc = document.getElementById('doc');

  async function renderMermaid(root) {
    const codes = root.querySelectorAll('pre code.language-mermaid');
    for (const code of codes) {
      const src = code.textContent.trim();
      const id = 'mmd-' + Math.random().toString(36).slice(2);
      try {
        const { svg } = await mermaid.render(id, src);
        const wrap = document.createElement('div');
        wrap.className = 'diagram-svg';
        wrap.innerHTML = svg;
        code.closest('pre').replaceWith(wrap);
        // Skala diagram: isi lebar kontainer (maks 1.4x) agar teks terbaca;
        // diagram yang lebih lebar dari layar tetap ukuran natural + scroll.
        const el = wrap.querySelector('svg');
        const vb = el && el.viewBox && el.viewBox.baseVal;
        if (vb && vb.width) {
          const avail = wrap.clientWidth - 40;
          const scale = Math.min(1.4, avail / vb.width);
          const w = Math.round(vb.width * Math.max(1, scale));
          el.style.setProperty('width', w + 'px', 'important');
          el.style.setProperty('max-width', 'none', 'important');
        }
      } catch (e) { console.error('mermaid:', e); }
    }
  }

  async function load() {
    try {
      const res = await fetch('docs/proposal.md');
      if (!res.ok) throw new Error(res.status);
      const md = await res.text();
      doc.innerHTML = DOMPurify.sanitize(marked.parse(md));
      await renderMermaid(doc);
    } catch (e) {
      doc.innerHTML = '<h1>Proposal belum tersedia</h1><p>File <code>docs/proposal.md</code> gagal dimuat (' + e.message + ').</p>';
    }
  }

  load();
</script>
</body>
</html>
