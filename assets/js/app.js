
// ---- Config ----
const API_BASE = window.API_BASE || 'http://localhost:8080';

// ---- Utilities ----
function escapeHTML(str){
  return String(str).replace(/[&<>"']/g, s=>({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[s]));
}
function nl2br(str){ return String(str).replace(/?/g, '<br/>'); }
function labelPeriod(period){ return {PAST:'อดีต', PRESENT:'ปัจจุบัน', FUTURE:'อนาคต'}[period] || period; }

async function api(path, { method='GET', body=null }={}){
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: { 'Content-Type':'application/json' },
    credentials: 'include',
    body: body ? JSON.stringify(body) : null
  });
  if(!res.ok){
    const err = await res.json().catch(()=>({error:'unknown'}));
    throw new Error(err.error||'request_failed');
  }
  return res.json();
}

function setMe(me){ sessionStorage.setItem('me', JSON.stringify(me)); }
function getMe(){ try{ return JSON.parse(sessionStorage.getItem('me')); }catch{ return null; } }

// ---- Page bootstraps ----
document.addEventListener('DOMContentLoaded', () => {
  const path = location.pathname.split('/').pop();
  if(path === 'timeline.html'){ setupTimeline(); }
  else if(path === 'create.html'){ setupCreate(); }
  else if(path === 'post.html'){ setupPostDetail(); }
  else if(path === 'login.html'){ setupLogin(); }
  else if(path === 'register.html'){ setupRegister(); }
});

// ---- Timeline ----
async function setupTimeline(){
  const listEl = document.getElementById('postList');
  const tabs = document.querySelectorAll('.tabs button');
  const searchInput = document.getElementById('searchInput');
  let filter = 'ALL';

  tabs.forEach(btn=>{
    btn.addEventListener('click', ()=>{
      tabs.forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      filter = btn.dataset.filter;
      render();
    });
  });
  searchInput.addEventListener('input', render);

  async function render(){
    const q = (searchInput.value||'').trim();
    const params = new URLSearchParams();
    if(filter !== 'ALL') params.set('period', filter);
    if(q) params.set('q', q);
    const items = await api(`/posts?${params.toString()}`);
    listEl.innerHTML = items.map(p=>cardHTML(p)).join('');
    items.forEach(p=>{
      const link = document.getElementById(`open-${p.id}`);
      link?.addEventListener('click', ()=>{
        sessionStorage.setItem('currentPostId', p.id);
        location.href = 'post.html';
      });
    });
  }
  render();
}

function cardHTML(p){
  const dateStr = new Date(p.created_at).toLocaleDateString('th-TH');
  return `
    <div class="card">
      <img class="thumb" src="${p.cover_image_url || 'https://picsum.photos/seed/'+p.id+'/600/400'}" alt="ภาพปก" />
      <div class="body">
        <span class="badge ${p.period}">${labelPeriod(p.period)}</span>
        <h3>${escapeHTML(p.title)}</h3>
        <p>${escapeHTML(p.content).slice(0,100)}...</p>
        <small>🗓️ ${dateStr} · โดย ${escapeHTML(p.username||'ไม่ระบุ')}</small><br/>
        <button id="open-${p.id}" class="btn" style="margin-top:8px">อ่านโพสต์</button>
      </div>
    </div>
  `;
}

// ---- Create Post ----
function setupCreate(){
  const me = getMe();
  if(!me){ alert('กรุณาล็อกอินก่อนสร้างโพสต์'); location.href = 'login.html'; return; }
  const form = document.getElementById('createPostForm');
  const imageInput = document.getElementById('imageInput');
  const preview = document.getElementById('imagePreview');
  let images = [];

  imageInput.addEventListener('change', async (e)=>{
    images = []; preview.innerHTML = '';
    const files = Array.from(e.target.files||[]);
    for(const file of files){
      const dataUrl = await resizeImage(file, 1280);
      images.push(dataUrl);
      const img = document.createElement('img'); img.src = dataUrl; preview.appendChild(img);
    }
  });

  form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(form);
    const title = fd.get('title').toString().trim();
    const content = fd.get('content').toString().trim();
    const period = fd.get('period').toString();
    const tags = (fd.get('tags')||'').toString().split(',').map(t=>t.trim()).filter(Boolean);
    const cover_image_url = images[0] || null;
    try{
      const res = await api('/posts', { method:'POST', body: { title, content, period, tags, cover_image_url, images } });
      sessionStorage.setItem('currentPostId', res.id);
      location.href = 'post.html';
    }catch(err){ alert('สร้างโพสต์ไม่สำเร็จ: '+err.message); }
  });
}

// ---- Post Detail + Comments ----
async function setupPostDetail(){
  const postId = sessionStorage.getItem('currentPostId');
  const detail = document.getElementById('postDetail');
  const commentList = document.getElementById('commentList');
  const commentForm = document.getElementById('commentForm');
  if(!postId){ detail.innerHTML = '<p>ไม่พบโพสต์</p>'; return; }
  try{
    const post = await api(`/posts/${postId}`);
    const dateStr = new Date(post.created_at).toLocaleDateString('th-TH');
    const imagesHTML = (post.images||[]).map(i=>`<img class="thumb" src="${i.image_url}" alt="${escapeHTML(i.alt_text||'ภาพประกอบ')}" />`).join('');
    const tagText = (post.tags||[]).map(t=>t.display_name).join(', ');
    detail.innerHTML = `
      <h1>${escapeHTML(post.title)} <span class="badge ${post.period}">${labelPeriod(post.period)}</span></h1>
      <div class="meta">โดย ${escapeHTML(post.username)} · เผยแพร่: ${dateStr} · แท็ก: ${escapeHTML(tagText)}</div>
      <img class="thumb" src="${post.cover_image_url || 'https://picsum.photos/seed/'+post.id+'/600/400'}" alt="ภาพปก" />
      <p style="margin-top:12px">${nl2br(escapeHTML(post.content))}</p>
      <div class="preview">${imagesHTML}</div>
    `;
    await renderComments(postId, commentList);
  }catch(err){ detail.innerHTML = '<p>โหลดโพสต์ไม่สำเร็จ</p>'; }

  commentForm.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(commentForm);
    const text = fd.get('comment').toString().trim();
    try{
      await api(`/comments/${postId}`, { method:'POST', body:{ content: text } });
      commentForm.reset();
      await renderComments(postId, commentList);
    }catch(err){
      if(err.message === 'unauthorized'){ alert('กรุณาล็อกอินก่อนคอมเมนต์'); location.href = 'login.html'; }
      else alert('ส่งคอมเมนต์ไม่สำเร็จ: '+err.message);
    }
  });
}

async function renderComments(postId, el){
  const items = await api(`/comments/${postId}`);
  el.innerHTML = items.map(c=>`
    <div class="card" style="margin-bottom:8px">
      <div class="body"><small>${new Date(c.created_at).toLocaleString('th-TH')} · ${escapeHTML(c.username)}</small><p>${escapeHTML(c.content)}</p></div>
    </div>
  `).join('');
}

// ---- Login/Register ----
function setupLogin(){
  const form = document.getElementById('loginForm');
  form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(form);
    try{
      const me = await api('/auth/login', { method:'POST', body:{ emailOrUsername: fd.get('emailOrUsername'), password: fd.get('password') } });
      setMe(me);
      location.href = 'timeline.html';
    }catch(err){ alert('ล็อกอินไม่สำเร็จ: '+err.message); }
  });
}

function setupRegister(){
  const form = document.getElementById('registerForm');
  form.addEventListener('submit', async (e)=>{
    e.preventDefault();
    const fd = new FormData(form);
    try{
      const me = await api('/auth/register', { method:'POST', body:{ email: fd.get('email'), username: fd.get('username'), display_name: fd.get('display_name'), password: fd.get('password') } });
      setMe(me);
      location.href = 'timeline.html';
    }catch(err){ alert('สมัครสมาชิกไม่สำเร็จ: '+err.message); }
  });
}

// ---- Image resize (client) ----
function resizeImage(file, maxW){
  return new Promise((resolve)=>{
    const img = new Image();
    const reader = new FileReader();
    reader.onload = e=>{ img.src = e.target.result; };
    img.onload = ()=>{
      const scale = Math.min(1, maxW / img.width);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };
    reader.readAsDataURL(file);
  });
}
