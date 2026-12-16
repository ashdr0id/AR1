/* Author Studio - write and publish stories, like Wattpad's Write page */
window.studio = function (view) {
  const A = window.ARL, esc = A.esc, KEY = 'luna:draft';
  const live = !!(A.DB && A.DB.configured);
  const S = JSON.parse(JSON.stringify(A.L));
  S.genres = S.genres || [];
  S.books.forEach(b => {
    b.chapters = (b.allChapters || b.chapters || []).map(c => Object.assign({}, c));
    delete b.allChapters;
    b.chapters.forEach(c => { if (!c.uid || c.uid.indexOf(b.id + '-') === 0) c.uid = newId(); if (c.published === undefined) c.published = true; });
  });

  let screen = 'list', bi = null, pi = null;   // which story / part is open
  let dirty = false, saving = false, armed = null, saveT = null;
  const deleted = [];

  function newId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  const slug = t => (t || 'story').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'story';
  const uniqueId = t => { let id = slug(t), k = 2; while (S.books.some(b => b.id === id)) id = slug(t) + '-' + k++; return id; };
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const words = h => (String(h || '').replace(/<[^>]+>/g, ' ').match(/\S+/g) || []).length;
  const hasNewCover = b => b.cover && typeof b.cover === 'object' && String(b.cover.image || '').startsWith('data:');
  const coverSrc = b => typeof b.cover === 'string' ? b.cover : (b.cover && b.cover.image) || '';
  const fld = (label, control) => `<label class="fld"><span>${label}</span>${control}</label>`;

  function status(t, bad) {
    document.querySelectorAll('.stmsg').forEach(el => { el.textContent = t; el.style.color = bad ? 'var(--red)' : ''; });
  }
  function changed() {
    if (live) { dirty = true; status('Unsaved changes'); return; }
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { localStorage.setItem(KEY, JSON.stringify(S)); status('✓ Saved on this device'); }
      catch (e) { status('Could not save (storage full?). Try a smaller cover.', true); }
    }, 300);
  }
  async function saveAll(msg) {
    if (!live) { changed(); status(msg || '✓ Saved on this device'); return true; }
    if (saving) return false; saving = true; status('Saving…');
    try {
      await A.DB.saveSettings(S);
      for (const id of deleted.splice(0)) await A.DB.deleteBook(id);
      for (let k = 0; k < S.books.length; k++) await A.DB.saveBook(S.books[k], k);
      dirty = false; status(msg || '✓ Saved');
      saving = false; return true;
    } catch (e) { status('Could not save: ' + (e.message || e), true); saving = false; return false; }
  }

  /* ---------- My Stories ---------- */
  function listScreen() {
    const pending = S.books.filter(hasNewCover);
    return `<section class="band"><div class="wrap">
      <a class="back" href="#home" data-act="leave">← Back to the site</a>
      <h1 class="sec" style="font-size:clamp(44px,7vw,72px);margin:6px 0 4px">My Stories</h1>
      <p class="stmsg fw-bold" style="min-height:1.6em"></p>
      <div class="acts"><button class="btn-c red" data-act="newbook">+ Create a new story</button></div>
      <div class="mt-3">${S.books.map((b, k) => {
        const pub = b.chapters.filter(c => c.published).length, drafts = b.chapters.length - pub;
        return `<div class="pnl page wst">
          <div class="stcv">${A.cover(b, k)}</div>
          <div class="stinfo">
            <div class="bang" style="font-size:30px">${esc(b.title || 'Untitled Story')}</div>
            <div style="color:var(--mute);font-weight:700">${pub} published part${pub === 1 ? '' : 's'} · ${drafts} draft${drafts === 1 ? '' : 's'}${b.genre ? ' · ' + esc(b.genre) : ''}</div>
            <div class="acts mt-3">
              <button class="btn-c red" data-act="write" data-i="${k}">${b.chapters.length ? 'Continue writing' : 'Write the first part'}</button>
              <button class="btn-c" data-act="story" data-i="${k}">Edit story details</button>
            </div>
          </div></div>`;
      }).join('') || '<p class="fw-bold">No stories yet.</p>'}</div>

      ${live ? '' : `<div class="pnl page mt-4">
        <h2 class="sec">Publish for readers</h2>
        <p class="fw-bold" style="color:var(--mute)">The site isn't connected to its database yet, so changes only live on this device. To share them:</p>
        <ol class="steps">
          <li><button class="btn-c cyan" data-act="dl-books">Download books.js</button></li>
          ${pending.map(b => `<li><button class="btn-c" data-act="dl-cover" data-id="${esc(b.id)}">Download cover: ${esc(b.title)}</button></li>`).join('')}
          <li>On GitHub: <b>Add file → Upload files</b> → drop in books.js${pending.length ? ' (covers go in the covers folder)' : ''} → <b>Commit changes</b>.</li>
        </ol>
        <p id="dlMsg" class="fw-bold" style="color:var(--red)"></p>
        <button class="btn-c" data-act="discard">${armed === 'discard' ? 'Tap again to throw away all changes' : 'Throw away changes on this device'}</button>
      </div>`}

      <details class="pnl page mt-4"><summary class="bang" style="font-size:28px;cursor:pointer">Library settings</summary>
        <div class="mt-3">
        ${fld('Library name', `<input data-s="name" value="${esc(S.name)}">`)}
        ${fld('Author name', `<input data-s="author" value="${esc(S.author)}">`)}
        ${fld('Name on covers ("by …")', `<input data-s="coverByline" value="${esc(S.coverByline || '')}">`)}
        ${fld('Genre shelves (separate with commas)', `<input data-s="genres" value="${esc(S.genres.join(', '))}">`)}
        ${fld('Welcome line (optional)', `<input data-s="tagline" value="${esc(S.tagline || '')}">`)}
        ${fld('About the author (optional)', `<textarea data-s="about" rows="3">${esc(S.about || '')}</textarea>`)}
        ${live ? '<button class="btn-c red" data-act="saveall">Save settings</button>' : ''}
        </div>
      </details>
    </div></section>`;
  }

  /* ---------- Story details + table of contents ---------- */
  function storyScreen(b) {
    const c = typeof b.cover === 'object' && b.cover ? b.cover : {};
    return `<section class="band"><div class="wrap">
      <button class="back btn-link" data-act="list">← My Stories</button>
      <div class="savebar2"><span class="stmsg fw-bold"></span><button class="btn-c red" data-act="saveall">${live ? 'Save' : 'Save'}</button></div>
      <h1 class="sec" style="margin-top:8px">Story details</h1>
      <div class="pnl page stedit">
        <div class="left">
          <div class="stcv big" id="cvPrev">${A.cover(b, bi)}</div>
          <label class="btn-c red mt-3" style="width:100%">Upload cover<input type="file" accept="image/*" data-act="cover" hidden></label>
          <p style="font-size:14px;color:var(--mute);margin:8px 0 0">Tall pictures work best (like 600×900).</p>
          ${coverSrc(b) ? `<button class="btn-c mt-2" style="width:100%" data-act="nocover">Use a color cover</button>` : `
          <div class="two mt-3">${fld('Top color', `<input type="color" data-cv="c1" value="${esc(c.c1 || '#0f47af')}">`)}${fld('Bottom color', `<input type="color" data-cv="c2" value="${esc(c.c2 || '#061a45')}">`)}</div>`}
        </div>
        <div class="right">
          ${fld('Title', `<input data-f="title" value="${esc(b.title)}" maxlength="100">`)}
          ${fld('Description', `<textarea data-f="synopsis" rows="5" maxlength="2000" placeholder="What's your story about?">${esc(b.synopsis || '')}</textarea>`)}
          ${fld('Genre', `<input data-f="genre" list="glist" value="${esc(b.genre || '')}"><datalist id="glist">${S.genres.map(g => `<option value="${esc(g)}">`).join('')}</datalist>`)}
          ${fld('Tags (separate with commas)', `<input data-f="tags" value="${esc(b.tags || '')}" placeholder="action, heroes, revenge">`)}
          ${fld('Status', `<select data-f="status">${[['writing', 'Ongoing'], ['finished', 'Completed'], ['soon', 'Coming soon']].map(([v, t]) => `<option value="${v}"${b.status === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`)}
          ${fld('Small label on cover (like "Book One")', `<input data-f="subtitle" value="${esc(b.subtitle || '')}">`)}
        </div>
      </div>

      <h2 class="sec mt-5">Table of contents</h2>
      <div class="pnl page">
        ${b.chapters.length ? `<ol class="toc">${b.chapters.map((ch, k) => `<li>
          <div class="tocrow">
            <span class="tools">
              <button class="btn-c" data-act="up" data-i="${k}"${k ? '' : ' disabled'} aria-label="Move up">↑</button>
              <button class="btn-c" data-act="down" data-i="${k}"${k < b.chapters.length - 1 ? '' : ' disabled'} aria-label="Move down">↓</button>
              <button class="btn-c" data-act="delpart" data-i="${k}">${armed === 'p' + k ? 'Sure?' : 'Delete'}</button>
            </span>
            <button class="tocname" data-act="edit" data-i="${k}">${esc(ch.title || 'Untitled Part')}
              <span class="badge${ch.published ? ' pub' : ''}">${ch.published ? 'Published' : 'Draft'}</span>
              <small>${words(ch.text)} words${ch.date ? ' · ' + esc(ch.date) : ''}</small></button>
          </div></li>`).join('')}</ol>` : '<p class="fw-bold">No parts yet.</p>'}
        <div class="acts mt-3">
          <button class="btn-c red" data-act="newpart">+ New part</button>
          <label class="btn-c cyan">Import from Word or .txt<input type="file" accept=".docx,.txt,.md,text/plain" multiple data-act="import" hidden></label>
          ${b.chapters.some(c => !c.published) ? '<button class="btn-c" data-act="puball">Publish all drafts</button>' : ''}
        </div>
        <p style="color:var(--mute);margin:6px 0 0;font-size:15px">Imported files become drafts. A file with a whole book is split wherever a line starts with "Chapter 1", "Chapter Two: Title" and so on.</p>
      </div>
      <div class="acts mt-4"><button class="btn-c" data-act="delbook">${armed === 'book' ? 'Tap again to delete this story' : 'Delete story'}</button></div>
    </div></section>`;
  }

  /* ---------- Writing a part ---------- */
  function partScreen(b, ch) {
    return `<div class="wpage">
      <div class="wbar">
        <div class="wl"><button class="wbtn" data-act="story" data-i="${bi}">←</button>
          <span class="wname">${esc(b.title || 'Untitled Story')}</span>
          <span class="badge${ch.published ? ' pub' : ''}">${ch.published ? 'Published' : 'Draft'}</span></div>
        <div class="wr">
          <span class="stmsg wmsg"></span>
          ${ch.published ? '<button class="wbtn" data-act="unpub">Unpublish</button>' : ''}
          <button class="wbtn" data-act="savepart">Save</button>
          ${ch.published ? '' : '<button class="wbtn pri" data-act="pub">Publish</button>'}
        </div>
      </div>
      <div class="wpaper">
        <input class="wtitle" id="wTitle" placeholder="Untitled Part" value="${esc(ch.title || '')}" maxlength="120" aria-label="Part title">
        <div class="wtools" role="toolbar" aria-label="Formatting">
          <button data-cmd="bold" title="Bold"><b>B</b></button>
          <button data-cmd="italic" title="Italic"><i>I</i></button>
          <button data-cmd="underline" title="Underline"><u>U</u></button>
          <button data-cmd="justifyCenter" title="Center">≡</button>
          <button data-cmd="insertHorizontalRule" title="Scene break">✱</button>
        </div>
        <div class="wbody" id="wBody" contenteditable="true" data-ph="Type your text…" aria-label="Story text">${A.bodyHTML(ch)}</div>
        <div class="wcount" id="wCount">${words(ch.text)} words</div>
      </div>
    </div>`;
  }

  function render() {
    if (screen === 'part') view.innerHTML = partScreen(S.books[bi], S.books[bi].chapters[pi]);
    else if (screen === 'story') view.innerHTML = storyScreen(S.books[bi]);
    else view.innerHTML = listScreen();
    if (screen === 'part') setupEditor();
    if (dirty) status('Unsaved changes');
  }
  function go(scr, b, p) { screen = scr; bi = b; pi = p; armed = null; render(); scrollTo(0, 0); }

  function setupEditor() {
    const body = document.getElementById('wBody'), title = document.getElementById('wTitle');
    const ch = S.books[bi].chapters[pi];
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
    if (!body.innerHTML.trim()) body.innerHTML = '';
    const sync = () => {
      ch.text = A.cleanHTML(body.innerHTML.replace(/^(<br\s*\/?>)+$/, ''));
      document.getElementById('wCount').textContent = words(ch.text) + ' words';
      changed();
    };
    body.oninput = sync;
    title.oninput = () => { ch.title = title.value; changed(); };
    body.onpaste = e => {
      e.preventDefault();
      const html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain');
      const clean = html ? A.cleanHTML(html) : String(text).split(/\n\s*\n/).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join('');
      document.execCommand('insertHTML', false, clean);
      sync();
    };
    document.querySelector('.wtools').onmousedown = e => e.preventDefault();
    document.querySelector('.wtools').onclick = e => {
      const btn = e.target.closest('[data-cmd]'); if (!btn) return;
      body.focus(); document.execCommand(btn.dataset.cmd, false, null); sync();
    };
    if (!ch.title) title.focus();
  }

  /* ---------- files ---------- */
  function download(name, blob) {
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) {
      const m = document.getElementById('dlMsg'); if (m) m.textContent = 'Downloads are blocked in this preview. They work once the site is online.';
    }
  }
  function booksJs() {
    const out = JSON.parse(JSON.stringify(S));
    out.books.forEach(b => { if (hasNewCover(b)) b.cover = 'covers/' + b.id + '.jpg'; });
    return '/* ARL library content, made with the Author Studio */\n\nwindow.LIBRARY = ' + JSON.stringify(out, null, 2) + ';\n';
  }
  function loadCover(file, b) {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const W = 600, H = 900, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
      cv.getContext('2d').drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      URL.revokeObjectURL(url);
      if (live) {
        status('Uploading cover…');
        cv.toBlob(async blob => {
          try { b.cover = await A.DB.uploadCover(blob, b.id); changed(); render(); status('✓ Cover uploaded. Tap Save to keep it.'); }
          catch (e) { status('Cover upload failed: ' + (e.message || e), true); }
        }, 'image/jpeg', 0.85);
        return;
      }
      b.cover = { image: cv.toDataURL('image/jpeg', 0.85) };
      changed(); render(); status('✓ Cover added');
    };
    img.onerror = () => status("That picture couldn't be opened. Try a JPG or PNG.", true);
    img.src = url;
  }
  let mammothP = null;
  function mammoth() {
    return mammothP || (mammothP = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js';
      s.onload = () => ok(window.mammoth); s.onerror = no; document.head.appendChild(s);
    }));
  }
  async function readFile(f) {
    if (/\.docx$/i.test(f.name)) {
      const m = await mammoth();
      return (await m.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value;
    }
    return await f.text();
  }
  function split(text, fallback) {
    const lines = text.replace(/\r/g, '').split('\n');
    const head = /^\s*(chapter|ch\.|part)\s+([\w-]+)\s*(?:[:.\-–—]\s*(.*))?$/i;
    const out = []; let cur = null;
    for (const ln of lines) {
      const m = ln.match(head);
      if (m && ln.trim().length < 90) { cur = { title: (m[3] || '').trim() || ln.trim(), text: '' }; out.push(cur); }
      else { if (!cur) { cur = { title: fallback, text: '' }; out.push(cur); } cur.text += ln + '\n'; }
    }
    return out.filter(c => c.text.trim() || out.length === 1).map(c => ({
      uid: newId(), title: c.title, published: false,
      text: c.text.trim().split(/\n\s*\n/).filter(Boolean).map(p => '<p>' + esc(p.trim()).replace(/\n/g, '<br>') + '</p>').join('')
    }));
  }
  async function importFiles(files, b) {
    status('Importing…');
    let added = 0;
    for (const f of [...files].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }))) {
      try {
        const name = f.name.replace(/\.[^.]+$/, '').replace(/^\s*\d+\s*[-_.)]?\s*/, '').trim() || 'Untitled Part';
        const parts = split(await readFile(f), name);
        b.chapters.push(...parts); added += parts.length;
      } catch (e) { status(`Couldn't read ${f.name}. Try saving it as .docx or .txt.`, true); }
    }
    changed(); render(); if (added) status(`✓ Imported ${added} part${added === 1 ? '' : 's'} as drafts`);
  }

  /* ---------- events ---------- */
  view.oninput = e => {
    const t = e.target, b = bi !== null ? S.books[bi] : null;
    if (t.dataset.s) {
      if (t.dataset.s === 'genres') S.genres = t.value.split(',').map(x => x.trim()).filter(Boolean);
      else S[t.dataset.s] = t.value;
    } else if (b && t.dataset.f) {
      b[t.dataset.f] = t.value;
      if (t.dataset.f === 'title' || t.dataset.f === 'subtitle') document.getElementById('cvPrev').innerHTML = A.cover(b, bi);
    } else if (b && t.dataset.cv) {
      if (typeof b.cover !== 'object' || !b.cover) b.cover = {};
      b.cover[t.dataset.cv] = t.value;
      document.getElementById('cvPrev').innerHTML = A.cover(b, bi);
    } else return;
    changed();
  };
  view.onchange = e => {
    const t = e.target, b = bi !== null ? S.books[bi] : null;
    if (t.dataset.act === 'cover' && t.files[0] && b) loadCover(t.files[0], b);
    if (t.dataset.act === 'import' && t.files.length && b) importFiles(t.files, b);
  };
  view.onclick = async e => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    const act = t.dataset.act, k = +t.dataset.i, b = bi !== null ? S.books[bi] : null;
    if (act === 'cover' || act === 'import') return;
    if (act === 'leave') {
      if (live && dirty && armed !== 'leave') { e.preventDefault(); armed = 'leave'; status('You have unsaved changes. Save first, or tap again to leave anyway.', true); return; }
      setTimeout(() => location.reload(), 0); return;
    }
    if (!['discard', 'delbook', 'delpart'].includes(act)) armed = null;

    if (act === 'list') go('list', null, null);
    else if (act === 'story') go('story', k, null);
    else if (act === 'write') {
      const bk = S.books[k];
      if (!bk.chapters.length) bk.chapters.push({ uid: newId(), title: '', text: '', published: false });
      const draftIdx = bk.chapters.findIndex(c => !c.published);
      go('part', k, draftIdx >= 0 ? draftIdx : bk.chapters.length - 1);
    }
    else if (act === 'edit') go('part', bi, k);
    else if (act === 'newbook') {
      S.books.push({ id: uniqueId('new story ' + (S.books.length + 1)), title: 'Untitled Story', subtitle: '', status: 'writing', genre: S.genres[0] || '', tags: '',
        cover: { c1: '#ef3e36', c2: '#5c0d0a', mark: '✦' }, synopsis: '', chapters: [] });
      changed(); go('story', S.books.length - 1, null);
    }
    else if (act === 'newpart') { b.chapters.push({ uid: newId(), title: '', text: '', published: false }); changed(); go('part', bi, b.chapters.length - 1); }
    else if (act === 'up' && k > 0) { [b.chapters[k - 1], b.chapters[k]] = [b.chapters[k], b.chapters[k - 1]]; changed(); render(); }
    else if (act === 'down' && k < b.chapters.length - 1) { [b.chapters[k + 1], b.chapters[k]] = [b.chapters[k], b.chapters[k + 1]]; changed(); render(); }
    else if (act === 'delpart') { if (armed === 'p' + k) { b.chapters.splice(k, 1); armed = null; changed(); } else armed = 'p' + k; render(); }
    else if (act === 'delbook') {
      if (armed === 'book') { if (live) deleted.push(b.id); S.books.splice(bi, 1); armed = null; changed(); go('list', null, null); }
      else { armed = 'book'; render(); }
    }
    else if (act === 'nocover') { b.cover = { c1: '#0f47af', c2: '#061a45', mark: '✦' }; changed(); render(); }
    else if (act === 'puball') { b.chapters.forEach(c => { if (!c.published) { c.published = true; c.date = c.date || today(); } }); changed(); render(); await saveAll('✓ All parts published'); }
    else if (act === 'saveall') await saveAll();
    else if (act === 'savepart') await saveAll();
    else if (act === 'pub' || act === 'unpub') {
      const ch = b.chapters[pi];
      ch.published = act === 'pub';
      if (ch.published) ch.date = ch.date || today();
      changed(); render();
      await saveAll(ch.published ? '✓ Published! Readers can see it now.' : '✓ Back to draft');
    }
    else if (act === 'dl-books') download('books.js', new Blob([booksJs()], { type: 'text/javascript' }));
    else if (act === 'dl-cover') {
      const bk = S.books.find(x => x.id === t.dataset.id); if (!bk) return;
      fetch(bk.cover.image).then(r => r.blob()).then(bl => download(bk.id + '.jpg', bl));
    }
    else if (act === 'discard') {
      if (armed === 'discard') { try { localStorage.removeItem(KEY); } catch (err) {} location.hash = 'home'; location.reload(); }
      else { armed = 'discard'; render(); }
    }
  };

  render();
  if (live) status('Signed in as the author.');
  else if (A.draft) status('You have changes saved on this device.');
};
