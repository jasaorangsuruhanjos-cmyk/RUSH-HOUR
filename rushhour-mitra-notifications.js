/* RUSH HOUR Mitra notifications — production, isolated from JOS. */
(function () {
  'use strict';
  if (window.__rushHourMitraNotificationsLoaded) return;
  window.__rushHourMitraNotificationsLoaded = true;
  const TABLE = 'jos_mitra_notifications';
  let db = null, userId = null, channel = null, rows = [], expandedId = null, open = false;
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function mount() {
    const dash = $('josMitraDash');
    if (!dash || $('rushHourMitraNotifications')) return;
    const wrap = document.createElement('section');
    wrap.id = 'rushHourMitraNotifications';
    wrap.innerHTML = `
      <style>
        #rushHourMitraNotifications{margin:12px 0 16px;font-family:inherit}
        #rushHourMitraNotifications .rh-notif-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border:1px solid #d9e7f3;border-radius:13px;background:#fff;color:#123a5c;font-weight:800;cursor:pointer}
        #rushHourMitraNotifications .rh-notif-count{display:none;min-width:20px;height:20px;padding:0 6px;border-radius:20px;background:#dc3545;color:#fff;font-size:11px;align-items:center;justify-content:center}
        #rushHourMitraNotifications .rh-notif-list{display:none;margin-top:8px;padding:8px;border:1px solid #e0eaf2;border-radius:13px;background:#fff}
        #rushHourMitraNotifications.open .rh-notif-list{display:block}
        #rushHourMitraNotifications .rh-notif-item{padding:11px 12px;margin:5px 0;border:1px solid #e2ebf3;border-radius:10px;background:#fff;cursor:pointer}
        #rushHourMitraNotifications .rh-notif-item.unread{background:#f1f8ff;border-color:#b7d7ef}
        #rushHourMitraNotifications .rh-notif-title{font-size:13px;font-weight:800;color:#164b75}
        #rushHourMitraNotifications .rh-notif-body{display:none;margin-top:9px;padding-top:9px;border-top:1px solid #dce8f1;color:#465f73;font-size:12px;line-height:1.55;white-space:pre-wrap}
        #rushHourMitraNotifications .rh-notif-item.expanded .rh-notif-body{display:block}
        #rushHourMitraNotifications time{display:block;margin-top:7px;color:#8496a5;font-size:10px}
        #rushHourMitraNotifications .rh-notif-empty{padding:20px;text-align:center;color:#7b8d9c;font-size:12px}
      </style>
      <button class="rh-notif-toggle" type="button" aria-expanded="false">
        <span>🔔 Notifikasi Mitra RUSH HOUR</span><span class="rh-notif-count"></span>
      </button>
      <div class="rh-notif-list"><div class="rh-notif-empty">Memuat notifikasi...</div></div>`;
    dash.insertBefore(wrap, dash.firstChild);
    wrap.querySelector('.rh-notif-toggle').addEventListener('click', async () => {
      open = !open; wrap.classList.toggle('open', open);
      wrap.querySelector('.rh-notif-toggle').setAttribute('aria-expanded', String(open));
      if (open) await load();
    });
  }
  function render() {
    const root = $('rushHourMitraNotifications'); if (!root) return;
    const count = root.querySelector('.rh-notif-count');
    const unread = rows.filter(x => !x.is_read).length;
    count.textContent = unread > 99 ? '99+' : String(unread);
    count.style.display = unread ? 'inline-flex' : 'none';
    const list = root.querySelector('.rh-notif-list');
    if (!rows.length) { list.innerHTML = '<div class="rh-notif-empty">Belum ada notifikasi.</div>'; return; }
    list.innerHTML = rows.map(item => {
      const d = item.created_at ? new Date(item.created_at) : null;
      const stamp = d && !Number.isNaN(d.getTime()) ? new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short'}).format(d) : '';
      const expanded = String(expandedId) === String(item.id);
      return `<article class="rh-notif-item ${item.is_read?'':'unread'} ${expanded?'expanded':''}" data-id="${esc(item.id)}">
        <div class="rh-notif-title">${esc(item.title)}</div>
        <div class="rh-notif-body">${esc(item.body)}<time>${esc(stamp)}</time></div>
      </article>`;
    }).join('');
    list.querySelectorAll('.rh-notif-item').forEach(card => card.addEventListener('click', async () => {
      const id = card.dataset.id, item = rows.find(x => String(x.id) === String(id));
      expandedId = String(expandedId) === String(id) ? null : id;
      if (expandedId && item && !item.is_read) {
        const {error} = await db.from(TABLE).update({is_read:true,read_at:new Date().toISOString()}).eq('id',id).eq('mitra_id',userId);
        if (!error) rows = rows.map(x => x.id === id ? {...x,is_read:true} : x);
      }
      render();
    }));
  }
  async function load() {
    if (!db || !userId) return;
    const {data,error} = await db.from(TABLE).select('id,title,body,is_read,created_at')
      .eq('mitra_id',userId).eq('source_app','RUSH_HOUR').eq('environment','production')
      .order('created_at',{ascending:false}).limit(50);
    if (error) { console.warn('[RUSH HOUR mitra notifications]',error.message); return; }
    rows = data || []; render();
  }
  function reset() { if (channel && db) { try { db.removeChannel(channel); } catch (_) {} } channel = null; }
  async function sessionChanged(session) {
    const user = session?.user || null, brand = user?.user_metadata?.app_brand;
    if (!user || user.is_anonymous || (brand && brand !== 'RUSH_HOUR')) {
      userId = null; rows = []; reset(); const root = $('rushHourMitraNotifications'); if(root)root.remove(); return;
    }
    userId = user.id; mount(); await load(); reset();
    channel = db.channel('rh-mitra-notifications-' + user.id)
      .on('postgres_changes',{event:'*',schema:'public',table:TABLE,filter:'mitra_id=eq.'+user.id},load)
      .subscribe();
  }
  function init() {
    if (typeof josMitraDb === 'undefined' || !josMitraDb?.auth) return;
    db = josMitraDb;
    db.auth.getSession().then(({data})=>sessionChanged(data?.session||null)).catch(()=>{});
    db.auth.onAuthStateChange((_event,session)=>Promise.resolve().then(()=>sessionChanged(session)));
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&userId)load();});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();