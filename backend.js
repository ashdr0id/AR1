/* database stuff (supabase) - accounts, books, reading progress, covers
   if config.js is empty this does nothing and the site uses books.js */
window.ARLDB = (() => {
  const C = window.ARL_CONFIG || {};
  const want = !!(C.supabaseUrl && C.supabaseAnonKey);
  const api = { configured: false, user: null, profile: null, sb: null, isAuthor: false };
  let progT = {};

  function loadLib() {
    return new Promise((ok, no) => {
      if (window.supabase) return ok();
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
      s.onload = ok; s.onerror = no; document.head.appendChild(s);
    });
  }

  api.init = async () => {
    if (!want) return;
    try { await loadLib(); } catch (e) { console.warn('Could not load Supabase', e); return; }
    api.sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey);
    api.configured = true;
    api.sb.auth.onAuthStateChange(ev => { if (ev === 'PASSWORD_RECOVERY') api.recovery = true; });
    if (/type=recovery/.test(location.hash)) api.recovery = true;
    const { data } = await api.sb.auth.getSession();
    api.user = data.session ? data.session.user : null;
    if (api.user) {
      const r = await api.sb.from('profiles').select('*').eq('id', api.user.id).maybeSingle();
      api.profile = r.data || null;
      api.isAuthor = !!(api.profile && api.profile.role === 'author');
    }
  };

  api.loadLibrary = async () => {
    const sb = api.sb;
    const [s, b, c] = await Promise.all([
      sb.from('settings').select('data').eq('id', 1).maybeSingle(),
      sb.from('books').select('*').order('position'),
      sb.from('chapters').select('book_id,position,title,body,uid,published,date').order('position').limit(5000)
    ]);
    if (b.error) throw b.error;
    const L = Object.assign({ name: 'ARL', author: '', coverByline: 'ARL', genres: [], shelfSize: 6 }, (s.data && s.data.data) || {});
    L.books = (b.data || []).map(r => ({
      id: r.id, title: r.title, subtitle: r.subtitle, genre: r.genre, status: r.status, synopsis: r.synopsis, tags: r.tags || '',
      cover: r.cover_url || { c1: r.c1 || '#0f47af', c2: r.c2 || '#061a45', mark: '✦' },
      chapters: (c.data || []).filter(x => x.book_id === r.id).map(x => ({ title: x.title, text: x.body || '', uid: x.uid, published: x.published !== false, date: x.date }))
    }));
    return L;
  };

  /* ---- accounts ---- */
  const here = () => location.origin + location.pathname;
  api.signIn = async (email, password) => {
    const { error } = await api.sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };
  api.signUp = async (name, email, password) => {
    const { data, error } = await api.sb.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: here() } });
    if (error) throw error;
    return !!data.session; // false = must confirm email first
  };
  api.resetPassword = async email => {
    const { error } = await api.sb.auth.resetPasswordForEmail(email, { redirectTo: here() + '#account' });
    if (error) throw error;
  };
  api.updatePassword = async password => {
    const { error } = await api.sb.auth.updateUser({ password });
    if (error) throw error;
  };
  api.signOut = async () => { await api.sb.auth.signOut(); };

  /* ---- reading progress ---- */
  api.getProgress = async () => {
    if (!api.user) return [];
    const { data } = await api.sb.from('progress').select('*').eq('user_id', api.user.id);
    return data || [];
  };
  api.saveProgress = (bookId, p) => {
    if (!api.configured || !api.user) return;
    clearTimeout(progT[bookId]);
    progT[bookId] = setTimeout(() => {
      api.sb.from('progress').upsert({
        user_id: api.user.id, book_id: bookId, chapter: p.ch, frac: p.frac, percent: p.pct,
        updated_at: new Date(p.t).toISOString()
      }).then(r => { if (r.error) console.warn(r.error); });
    }, 1200);
  };

  /* ---- author tools ---- */
  api.saveSettings = async L => {
    const data = { name: L.name, author: L.author, coverByline: L.coverByline, tagline: L.tagline || '', about: L.about || '', genres: L.genres || [], shelfSize: L.shelfSize || 6, authorAvatar: L.authorAvatar || '' };
    const { error } = await api.sb.from('settings').upsert({ id: 1, data });
    if (error) throw error;
  };
  api.saveBook = async (b, position) => {
    const c = typeof b.cover === 'object' && b.cover ? b.cover : {};
    const row = {
      id: b.id, title: b.title || 'Untitled', subtitle: b.subtitle || '', genre: b.genre || '', status: b.status || 'writing',
      synopsis: b.synopsis || '', tags: b.tags || '', cover_url: typeof b.cover === 'string' ? b.cover : null, c1: c.c1 || null, c2: c.c2 || null,
      position, updated_at: new Date().toISOString()
    };
    let r = await api.sb.from('books').upsert(row); if (r.error) throw r.error;
    r = await api.sb.from('chapters').delete().eq('book_id', b.id); if (r.error) throw r.error;
    const rows = (b.chapters || []).map((ch, i) => ({ book_id: b.id, position: i, title: ch.title || '', body: ch.text || '', uid: ch.uid || null, published: ch.published !== false, date: ch.date || null }));
    if (rows.length) { r = await api.sb.from('chapters').insert(rows); if (r.error) throw r.error; }
  };
  api.deleteBook = async id => {
    const { error } = await api.sb.from('books').delete().eq('id', id);
    if (error) throw error;
  };
  api.uploadCover = async (blob, id) => {
    const path = id + '-' + Date.now() + '.jpg';
    const { error } = await api.sb.storage.from('covers').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (error) throw error;
    return api.sb.storage.from('covers').getPublicUrl(path).data.publicUrl;
  };

  /* votes */
  api.getVotes = async bookId => {
    const { data } = await api.sb.from('votes').select('chapter_uid,user_id').eq('book_id', bookId);
    const count = {}, mine = {};
    (data || []).forEach(v => { count[v.chapter_uid] = (count[v.chapter_uid] || 0) + 1; if (api.user && v.user_id === api.user.id) mine[v.chapter_uid] = true; });
    return { count, mine };
  };
  api.setVote = async (bookId, uid, on) => {
    const r = on ? await api.sb.from('votes').insert({ user_id: api.user.id, book_id: bookId, chapter_uid: uid })
                 : await api.sb.from('votes').delete().eq('user_id', api.user.id).eq('book_id', bookId).eq('chapter_uid', uid);
    if (r.error) throw r.error;
  };

  /* comments */
  api.getComments = async (bookId, uid) => {
    const { data } = await api.sb.from('comments').select('*').eq('book_id', bookId).eq('chapter_uid', uid).order('created_at');
    return data || [];
  };
  api.countComments = async (bookId, uid) => {
    const { count } = await api.sb.from('comments').select('id', { count: 'exact', head: true }).eq('book_id', bookId).eq('chapter_uid', uid);
    return count || 0;
  };
  api.addComment = async (bookId, uid, body) => {
    const p = api.profile || {};
    const { error } = await api.sb.from('comments').insert({ book_id: bookId, chapter_uid: uid, user_id: api.user.id,
      name: p.display_name || api.user.email.split('@')[0], avatar_url: p.avatar_url || null, body });
    if (error) throw error;
  };
  api.deleteComment = async id => {
    const { error } = await api.sb.from('comments').delete().eq('id', id);
    if (error) throw error;
  };

  /* profile picture + name */
  api.uploadAvatar = async blob => {
    const path = api.user.id + '/' + Date.now() + '.jpg';
    let r = await api.sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
    if (r.error) throw r.error;
    const url = api.sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    r = await api.sb.from('profiles').update({ avatar_url: url }).eq('id', api.user.id);
    if (r.error) throw r.error;
    if (api.profile) api.profile.avatar_url = url;
    return url;
  };
  api.updateName = async name => {
    const { error } = await api.sb.from('profiles').update({ display_name: name }).eq('id', api.user.id);
    if (error) throw error;
    if (api.profile) api.profile.display_name = name;
  };

  return api;
})();
