import * as THREE from 'three';
import * as store from './store.js';

const $ = (id) => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches;
if (isTouch) document.body.classList.add('touch');

// ------------------------------------------------------------
// 1. 기본 장면
// ------------------------------------------------------------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#2a2622');
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 100);
camera.rotation.order = 'YXZ';

const EYE = 1.6;
const H = 5; // 천장 높이
const player = { x: -10, z: 3.5, yaw: 0, pitch: 0 };

const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();

// ------------------------------------------------------------
// 2. 전시관 건물
//    명화관: x -20~0, 우리들의 전시실: x 0~20, z -8~8
// ------------------------------------------------------------
const COLORS = { roomA: '#efe6d8', roomB: '#dde6ea', frame: '#3b2a1e' };

scene.add(new THREE.HemisphereLight('#ffffff', '#b5a690', 2.2));
const sun = new THREE.DirectionalLight('#fff4e0', 0.6);
sun.position.set(4, 10, 6);
scene.add(sun);

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const tones = ['#b08a62', '#a67f58', '#b9946b', '#9f7853'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = tones[i % tones.length];
    g.fillRect(0, i * 64, 512, 64);
    g.fillStyle = 'rgba(0,0,0,.18)';
    g.fillRect(0, i * 64, 512, 2);
    const off = (i * 197) % 512;
    g.fillRect(off, i * 64, 2, 64);
    for (let k = 0; k < 12; k++) {
      g.fillStyle = `rgba(60,35,15,${0.04 + Math.random() * 0.05})`;
      g.fillRect(Math.random() * 512, i * 64 + Math.random() * 60, 60 + Math.random() * 120, 1.5);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 4);
  t.anisotropy = MAX_ANISO;
  return t;
}

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 16),
  new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.8 })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const ceiling = new THREE.Mesh(
  new THREE.PlaneGeometry(40, 16),
  new THREE.MeshBasicMaterial({ color: '#e8e3d9' })
);
ceiling.rotation.x = Math.PI / 2;
ceiling.position.y = H;
scene.add(ceiling);

// 천장 조명 패널
const lampMat = new THREE.MeshBasicMaterial({ color: '#fffbe8' });
for (let x = -16; x <= 16; x += 6.4) {
  for (const z of [-3.5, 3.5]) {
    const lamp = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), lampMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(x, H - 0.01, z);
    scene.add(lamp);
  }
}

function wallBox(cx, cz, w, d, y0, y1, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, y1 - y0, d), material);
  m.position.set(cx, (y0 + y1) / 2, cz);
  scene.add(m);
  return m;
}
const matA = new THREE.MeshStandardMaterial({ color: COLORS.roomA, roughness: 0.95 });
const matB = new THREE.MeshStandardMaterial({ color: COLORS.roomB, roughness: 0.95 });
const T = 0.2;
// 바깥 벽
wallBox(-10, -8, 20, T, 0, H, matA);
wallBox(10, -8, 20, T, 0, H, matB);
wallBox(-10, 8, 20, T, 0, H, matA);
wallBox(10, 8, 20, T, 0, H, matB);
wallBox(-20, 0, T, 16, 0, H, matA);
wallBox(20, 0, T, 16, 0, H, matB);
// 가운데 칸막이 (문 폭 4m, 높이 3.2m). 면 순서: +x, -x, +y, -y, +z, -z
const dividerMats = [matB, matA, matA, matA, matA, matA];
wallBox(0, -5, T, 6, 0, H, dividerMats);
wallBox(0, 5, T, 6, 0, H, dividerMats);
wallBox(0, 0, T, 4, 3.2, H, dividerMats);

// 벤치 (충돌 처리 포함)
const benches = [
  { x: -10, z: 0, w: 3, d: 0.8 },
  { x: 10, z: 0, w: 3, d: 0.8 },
];
const benchMat = new THREE.MeshStandardMaterial({ color: '#4a3b2f', roughness: 0.6 });
for (const b of benches) {
  wallBox(b.x, b.z, b.w, b.d, 0.38, 0.46, benchMat);
  wallBox(b.x - b.w / 2 + 0.2, b.z, 0.12, b.d, 0, 0.38, benchMat);
  wallBox(b.x + b.w / 2 - 0.2, b.z, 0.12, b.d, 0, 0.38, benchMat);
}

// ---------- 글자 텍스처 ----------
function fitText(g, text, maxW) {
  if (g.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

function textTexture(lines, { width = 1024, height = 256, bg = null, color = '#2b2620' } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, width, height);
  }
  const font = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif';
  const total = lines.reduce((s, l) => s + l.size * 1.35, 0);
  let y = (height - total) / 2;
  for (const l of lines) {
    g.font = `${l.bold ? 700 : 400} ${l.size}px ${font}`;
    g.fillStyle = l.color || color;
    g.textBaseline = 'top';
    const align = l.align || 'center';
    g.textAlign = align;
    const x = align === 'left' ? 28 : width / 2;
    g.fillText(fitText(g, l.text, width - 56), x, y + l.size * 0.15);
    y += l.size * 1.35;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MAX_ANISO;
  return t;
}

function sign(lines, w, h, pos, rotY, opts) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: textTexture(lines, opts), transparent: true })
  );
  m.position.set(...pos);
  m.rotation.y = rotY;
  scene.add(m);
  return m;
}

sign([{ text: '명화관', size: 120, bold: true }, { text: '세계의 명작을 만나요', size: 54, color: '#6f685d' }],
  5, 1.25, [-19.88, 4.1, 0], Math.PI / 2);
sign([{ text: '우리들의 전시실', size: 120, bold: true }, { text: '친구들의 작품을 감상해요', size: 54, color: '#5c6a70' }],
  5, 1.25, [19.88, 4.1, 0], -Math.PI / 2);
sign([{ text: '우리들의 전시실  →', size: 96, bold: true }], 3.6, 0.9, [-0.12, 4.05, 0], -Math.PI / 2);
sign([{ text: '←  명화관', size: 96, bold: true }], 3.6, 0.9, [0.12, 4.05, 0], Math.PI / 2);

// ------------------------------------------------------------
// 3. 작품 걸 자리
// ------------------------------------------------------------
const N = 0, S = Math.PI, W = Math.PI / 2, E = -Math.PI / 2;
const SLOTS_A = [
  { x: -16, z: -7.88, r: N }, { x: -10, z: -7.88, r: N }, { x: -4, z: -7.88, r: N },
  { x: -19.88, z: -3.6, r: W }, { x: -19.88, z: 3.6, r: W },
  { x: -16, z: 7.88, r: S }, { x: -10, z: 7.88, r: S }, { x: -4, z: 7.88, r: S },
];
const SLOTS_B = [
  { x: 4, z: -7.88, r: N }, { x: 10, z: -7.88, r: N }, { x: 16, z: -7.88, r: N },
  { x: 19.88, z: -3.6, r: E }, { x: 19.88, z: 3.6, r: E },
  { x: 16, z: 7.88, r: S }, { x: 10, z: 7.88, r: S }, { x: 4, z: 7.88, r: S },
  { x: 0.12, z: 5.2, r: W }, { x: 0.12, z: -5.2, r: W },
];

// ------------------------------------------------------------
// 4. 작품 만들기
// ------------------------------------------------------------
const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin('anonymous');

const artworks = []; // { work, group, art, slot, hall, update }
const pickables = [];

function placeholderCanvas(work, message) {
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 600;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 800, 600);
  grd.addColorStop(0, '#d9cbb3');
  grd.addColorStop(1, '#b9a789');
  g.fillStyle = grd;
  g.fillRect(0, 0, 800, 600);
  g.fillStyle = '#3b2f22';
  g.textAlign = 'center';
  g.font = '700 54px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  g.fillText(fitText(g, work.title, 720), 400, 280);
  g.font = '400 30px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
  g.fillText(message, 400, 340);
  return c;
}

function canvasTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = MAX_ANISO;
  return t;
}

function createArtwork(work, slot, hall) {
  const group = new THREE.Group();
  group.position.set(slot.x, 2.0, slot.z);
  group.rotation.y = slot.r;
  scene.add(group);

  const artMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const art = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), artMat);
  art.position.z = 0.07; // 액자 앞면(0.05)보다 앞에
  group.add(art);

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 0.06),
    new THREE.MeshStandardMaterial({ color: work.local || hall === 'B' ? '#f2f2f2' : COLORS.frame, roughness: 0.5 })
  );
  frame.position.z = 0.02;
  group.add(frame);

  const lamp = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.12), new THREE.MeshBasicMaterial({ color: '#2b2b2b' }));
  group.add(lamp);

  const living = Boolean(work.videoSrc || work.demo);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 0.3),
    new THREE.MeshBasicMaterial({
      map: textTexture([
        { text: work.title, size: 64, bold: true, align: 'left' },
        { text: [work.artist, work.year].filter(Boolean).join(', ') || '작가 미상', size: 46, align: 'left', color: '#555' },
        ...(living ? [{ text: '✨ 가까이 가면 움직여요', size: 42, align: 'left', color: '#b5562b' }] : []),
      ], { width: 1024, height: 384, bg: '#ffffff' }),
    })
  );
  group.add(label);

  const item = { work, group, art, frame, slot, hall, living, active: false };

  function setSize(aspect) {
    const maxW = 3.0, maxH = 2.3;
    let w, h;
    if (aspect > maxW / maxH) { w = maxW; h = w / aspect; } else { h = maxH; w = h * aspect; }
    art.scale.set(w, h, 1);
    frame.scale.set(w + 0.18, h + 0.18, 1);
    lamp.scale.set(Math.min(w * 0.5, 1.2), 1, 1);
    lamp.position.set(0, h / 2 + 0.28, 0.08);
    label.position.set(w / 2 + 0.55, -h / 2 + 0.15, 0.02);
    item.size = { w, h };
  }
  setSize(4 / 3);

  function applyTexture(tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = MAX_ANISO;
    item.imageTex = tex;
    artMat.map = tex;
    artMat.needsUpdate = true;
    const img = tex.image;
    if (img && img.width && img.height) setSize(img.width / img.height);
  }

  if (work.demo) {
    const c = document.createElement('canvas');
    c.width = 800;
    c.height = 600;
    work.demo(c.getContext('2d'), 0);
    item.demoCanvas = c;
    applyTexture(canvasTex(c));
  } else {
    applyTexture(canvasTex(placeholderCanvas(work, '불러오는 중…')));
    textureLoader.load(
      work.imageSrc,
      (tex) => { if (!item.disposed) applyTexture(tex); },
      undefined,
      () => {
        if (!item.disposed) applyTexture(canvasTex(placeholderCanvas(work, '이미지를 불러오지 못했어요')));
      }
    );
  }

  if (work.videoSrc) {
    const v = document.createElement('video');
    v.src = work.videoSrc;
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = 'auto';
    item.video = v;
    item.videoTex = new THREE.VideoTexture(v);
    item.videoTex.colorSpace = THREE.SRGBColorSpace;
  }

  // 아티바이브처럼: 관람객이 가까이 오면 작품이 살아 움직임
  item.update = (t, px, pz) => {
    if (!living) return;
    const dx = px - group.position.x, dz = pz - group.position.z;
    const near = dx * dx + dz * dz < 4.5 * 4.5;
    if (work.demo) {
      if (near) {
        work.demo(item.demoCanvas.getContext('2d'), t);
        item.imageTex.needsUpdate = true;
      }
      return;
    }
    if (near && !item.active) {
      item.active = true;
      item.video.play().then(() => {
        if (item.active) { artMat.map = item.videoTex; artMat.needsUpdate = true; }
      }).catch(() => { item.active = false; });
    } else if (!near && item.active) {
      item.active = false;
      item.video.pause();
      artMat.map = item.imageTex;
      artMat.needsUpdate = true;
    }
  };

  art.userData.item = item;
  frame.userData.item = item;
  pickables.push(art, frame);
  artworks.push(item);
  return item;
}

function removeHall(hall) {
  for (let i = artworks.length - 1; i >= 0; i--) {
    const it = artworks[i];
    if (it.hall !== hall) continue;
    it.disposed = true;
    if (it.video) { it.video.pause(); it.video.removeAttribute('src'); it.video.load(); }
    it.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (o.material.map) o.material.map.dispose();
        o.material.dispose();
      }
    });
    scene.remove(it.group);
    artworks.splice(i, 1);
  }
  for (let i = pickables.length - 1; i >= 0; i--) {
    if (pickables[i].userData.item.disposed) pickables.splice(i, 1);
  }
}

// ---------- 예시 작품: 살아 움직이는 밤바다 ----------
function drawNightSea(g, t) {
  const w = g.canvas.width, h = g.canvas.height;
  const sky = g.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#0d1b3d');
  sky.addColorStop(1, '#3b4f8c');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const sx = (i * 137.5) % w, sy = ((i * 89.3) % (h * 0.55));
    const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.7);
    g.fillStyle = `rgba(255,250,220,${0.25 + tw * 0.75})`;
    g.beginPath();
    g.arc(sx, sy, 1.2 + tw * 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#fff3c4';
  g.beginPath();
  g.arc(w * 0.78, h * 0.2, 46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#0d1b3d';
  g.beginPath();
  g.arc(w * 0.78 + 20, h * 0.2 - 10, 42, 0, Math.PI * 2);
  g.fill();
  for (let layer = 0; layer < 5; layer++) {
    const baseY = h * 0.6 + layer * 50;
    g.fillStyle = ['#1f3f78', '#1b356a', '#162c5a', '#11234a', '#0c1a3a'][layer];
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 10) {
      g.lineTo(x, baseY + Math.sin(x * 0.018 + t * (1.2 + layer * 0.3) + layer) * (10 + layer * 3));
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    if (layer === 1) {
      const bx = w * 0.32 + Math.sin(t * 0.4) * 30;
      const by = baseY + Math.sin(bx * 0.018 + t * 1.5 + 1) * 13 - 6;
      g.save();
      g.translate(bx, by);
      g.rotate(Math.sin(t * 1.5) * 0.08);
      g.fillStyle = '#f2c14e';
      g.beginPath();
      g.moveTo(-40, 0); g.lineTo(40, 0); g.lineTo(28, 18); g.lineTo(-28, 18);
      g.closePath();
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(0, -4); g.lineTo(0, -70); g.lineTo(34, -8);
      g.closePath();
      g.fill();
      g.restore();
    }
  }
}

const DEMO_WORK = {
  id: 'demo-night-sea',
  title: '살아 움직이는 밤바다 (예시)',
  artist: 'ras_art 예시 작품',
  description: '가까이 다가가면 별이 반짝이고 파도와 배가 움직여요. 여러분도 그림과 함께 움직이는 짧은 영상을 올리면, 작품이 이렇게 살아납니다.',
  point: '정지된 그림과 움직이는 그림은 감상할 때 어떤 차이가 있나요?',
  demo: drawNightSea,
};

// ------------------------------------------------------------
// 5. 작품 데이터 불러오기
// ------------------------------------------------------------
let masterpieces = [];
let curatedStudent = [];
let localWorks = [];
const objectUrls = [];

function studentWorksInOrder() {
  return [DEMO_WORK, ...curatedStudent, ...localWorks];
}

async function loadCatalog() {
  try {
    const res = await fetch('artworks.json', { cache: 'no-cache' });
    const data = await res.json();
    masterpieces = (data.masterpieces || []).map((w) => ({ ...w, imageSrc: w.image, videoSrc: w.video || null }));
    curatedStudent = (data.student || []).map((w) => ({ ...w, imageSrc: w.image, videoSrc: w.video || null }));
  } catch (e) {
    console.error(e);
    $('loadStatus').textContent = 'artworks.json을 읽지 못했어요. 웹 서버(예: GitHub Pages)에서 열어 주세요.';
  }
}

async function loadLocalWorks() {
  for (const u of objectUrls.splice(0)) URL.revokeObjectURL(u);
  const rows = await store.listWorks();
  localWorks = rows.map((r) => {
    const imageSrc = URL.createObjectURL(r.image);
    objectUrls.push(imageSrc);
    let videoSrc = null;
    if (r.video) { videoSrc = URL.createObjectURL(r.video); objectUrls.push(videoSrc); }
    return { id: r.id, title: r.title, artist: r.artist, description: r.description, imageSrc, videoSrc, local: true, createdAt: r.createdAt };
  });
}

function buildHallA() {
  removeHall('A');
  masterpieces.slice(0, SLOTS_A.length).forEach((w, i) => createArtwork(w, SLOTS_A[i], 'A'));
}

function buildHallB() {
  removeHall('B');
  studentWorksInOrder().slice(0, SLOTS_B.length).forEach((w, i) => createArtwork(w, SLOTS_B[i], 'B'));
}

// ------------------------------------------------------------
// 6. 이동과 조작
// ------------------------------------------------------------
const keys = new Set();
let entered = false;
const move = { x: 0, y: 0 }; // 조이스틱 입력 (x: 좌우, y: 앞뒤)

function anyDialogOpen() {
  return Boolean(document.querySelector('dialog[open]')) || !$('intro').hidden;
}

function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

addEventListener('keydown', (e) => {
  if (isTyping(e)) return;
  keys.add(e.code);
  if (e.code === 'KeyE' && entered && !anyDialogOpen()) {
    const hit = pickCenter();
    if (hit) openArt(hit.work);
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

function blocked(x, z) {
  const r = 0.35;
  if (x < -19.9 + r || x > 19.9 - r || z < -7.9 + r || z > 7.9 - r) return true;
  if (Math.abs(x) < 0.1 + r && Math.abs(z) > 2 - r) return true;
  for (const b of benches) {
    if (Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r) return true;
  }
  return false;
}

function updateMovement(dt) {
  if (!entered || anyDialogOpen()) return;
  let f = 0, s = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
  if (keys.has('KeyD')) s += 1;
  if (keys.has('KeyA')) s -= 1;
  if (keys.has('ArrowLeft')) player.yaw += 1.8 * dt;
  if (keys.has('ArrowRight')) player.yaw -= 1.8 * dt;
  f += move.y;
  s += move.x;
  const len = Math.hypot(f, s);
  if (len < 0.01) return;
  if (len > 1) { f /= len; s /= len; }
  const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 5.5 : 3.2;
  const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
  const dx = (-sin * f + cos * s) * speed * dt;
  const dz = (-cos * f - sin * s) * speed * dt;
  if (!blocked(player.x + dx, player.z)) player.x += dx;
  if (!blocked(player.x, player.z + dz)) player.z += dz;
}

function look(dx, dy, k) {
  player.yaw -= dx * k;
  player.pitch = Math.max(-1.2, Math.min(1.2, player.pitch - dy * k));
}

// 고르기(레이캐스트)
const raycaster = new THREE.Raycaster();
raycaster.far = 9;
function pickAt(ndcX, ndcY) {
  raycaster.setFromCamera({ x: ndcX, y: ndcY }, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  return hits.length ? hits[0].object.userData.item : null;
}
const pickCenter = () => pickAt(0, 0);
function pickClient(cx, cy) {
  const r = canvas.getBoundingClientRect();
  return pickAt(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
}

// 컴퓨터: 마우스
const locked = () => document.pointerLockElement === canvas;
canvas.addEventListener('click', (e) => {
  if (isTouch || !entered || anyDialogOpen()) return;
  if (locked()) {
    const hit = pickCenter();
    if (hit) { document.exitPointerLock(); openArt(hit.work); }
    return;
  }
  const hit = pickClient(e.clientX, e.clientY);
  if (hit) openArt(hit.work);
  else canvas.requestPointerLock?.();
});
document.addEventListener('mousemove', (e) => {
  // 포인터 잠금 직후 브라우저가 비정상적으로 큰 값을 보내는 경우가 있어 무시합니다.
  if (locked() && Math.abs(e.movementX) < 200 && Math.abs(e.movementY) < 200) look(e.movementX, e.movementY, 0.0022);
});
document.addEventListener('pointerlockchange', () => {
  $('crosshair').hidden = !(locked() || (isTouch && entered));
});

// 태블릿·휴대폰: 왼쪽 조이스틱, 오른쪽 둘러보기, 톡 눌러 감상
const touches = new Map();
const joy = $('joystick'), knob = $('knob');
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || !entered) return;
  canvas.setPointerCapture(e.pointerId);
  const isJoy = e.clientX < innerWidth * 0.45 && ![...touches.values()].some((t) => t.joy);
  touches.set(e.pointerId, { joy: isJoy, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), moved: 0 });
  if (isJoy) {
    joy.hidden = false;
    joy.style.left = e.clientX + 'px';
    joy.style.top = e.clientY + 'px';
  }
});
canvas.addEventListener('pointermove', (e) => {
  const t = touches.get(e.pointerId);
  if (!t) return;
  if (t.joy) {
    let dx = e.clientX - t.sx, dy = e.clientY - t.sy;
    const d = Math.hypot(dx, dy), max = 50;
    if (d > max) { dx = (dx / d) * max; dy = (dy / d) * max; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    move.x = dx / max;
    move.y = -dy / max;
  } else {
    look(e.clientX - t.lx, e.clientY - t.ly, 0.005);
    t.moved += Math.abs(e.clientX - t.lx) + Math.abs(e.clientY - t.ly);
  }
  t.lx = e.clientX;
  t.ly = e.clientY;
});
function endTouch(e) {
  const t = touches.get(e.pointerId);
  if (!t) return;
  touches.delete(e.pointerId);
  if (t.joy) {
    joy.hidden = true;
    knob.style.transform = '';
    move.x = move.y = 0;
  } else if (e.type === 'pointerup' && t.moved < 12 && performance.now() - t.t < 400 && !anyDialogOpen()) {
    const hit = pickClient(e.clientX, e.clientY);
    if (hit) openArt(hit.work);
  }
}
canvas.addEventListener('pointerup', endTouch);
canvas.addEventListener('pointercancel', endTouch);

function teleportTo(item) {
  const nx = Math.sin(item.slot.r), nz = Math.cos(item.slot.r);
  player.x = item.slot.x + nx * 3.4;
  player.z = item.slot.z + nz * 3.4;
  player.yaw = item.slot.r;
  player.pitch = 0;
}

// ------------------------------------------------------------
// 7. 화면 UI
// ------------------------------------------------------------
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2600);
}

function openDialog(d) {
  if (locked()) document.exitPointerLock();
  keys.clear();
  d.showModal();
}

$('btnEnter').addEventListener('click', () => {
  $('intro').hidden = true;
  entered = true;
  $('crosshair').hidden = !isTouch;
  if (!isTouch) canvas.requestPointerLock?.();
});
$('btnHelp').addEventListener('click', () => {
  if (locked()) document.exitPointerLock();
  $('intro').hidden = false;
  $('btnEnter').textContent = '계속 감상하기';
});

// ---------- 작품 감상 패널 ----------
const STEPS = [
  { key: 'd', name: '1. 묘사', q: '무엇이 보이나요? 보이는 것을 있는 그대로 써 보세요.' },
  { key: 'a', name: '2. 분석', q: '색, 선, 형태, 구도는 어떻게 쓰였나요?' },
  { key: 'i', name: '3. 해석', q: '작가는 무엇을 표현하려 했을까요? 어떤 느낌이 드나요?' },
  { key: 'j', name: '4. 판단', q: '이 작품을 어떻게 평가하나요? 그렇게 생각한 까닭은?' },
];
let currentWork = null;

function workById(id) {
  return [...masterpieces, ...studentWorksInOrder()].find((w) => w.id === id);
}

function openArt(work) {
  currentWork = work;
  $('artTitle').textContent = work.title;
  const img = $('artImg');
  const item = artworks.find((a) => a.work === work);
  if (work.demo && item) img.src = item.demoCanvas.toDataURL('image/png');
  else img.src = work.imageSrc;
  img.onerror = () => {
    img.onerror = null;
    img.src = placeholderCanvas(work, '이미지를 불러오지 못했어요').toDataURL('image/jpeg', 0.8);
  };
  img.alt = work.title;

  const vid = $('artVideo');
  if (work.videoSrc) {
    vid.src = work.videoSrc;
    vid.hidden = false;
    vid.play().catch(() => {});
  } else {
    vid.pause();
    vid.removeAttribute('src');
    vid.hidden = true;
  }

  const meta = [work.artist, work.year, work.movement, work.museum].filter(Boolean).join(' · ');
  $('artMeta').textContent = meta + (work.videoSrc ? '  ✨ 아래 영상은 이 작품이 살아난 모습이에요.' : '');
  $('artDesc').textContent = work.description || '작품 설명이 아직 없어요.';
  $('artPoint').textContent = '감상 포인트: ' + (work.point || '작가가 가장 공들인 부분은 어디일까요? 그 까닭은?');
  $('artPoint').hidden = false;

  const note = store.getNote(work.id) || {};
  const steps = $('steps');
  steps.replaceChildren();
  for (const s of STEPS) {
    const wrap = document.createElement('div');
    wrap.className = 'step';
    const label = document.createElement('label');
    label.htmlFor = 'step-' + s.key;
    label.textContent = s.name + ' ';
    const hint = document.createElement('span');
    hint.textContent = s.q;
    label.append(hint);
    const ta = document.createElement('textarea');
    ta.id = 'step-' + s.key;
    ta.rows = 2;
    ta.maxLength = 500;
    ta.value = note[s.key] || '';
    wrap.append(label, ta);
    steps.append(wrap);
  }
  $('btnDeleteWork').hidden = !work.local;
  openDialog($('artDialog'));
}

$('btnSaveNote').addEventListener('click', () => {
  if (!currentWork) return;
  const note = {};
  for (const s of STEPS) note[s.key] = $('step-' + s.key).value.trim();
  if (!Object.values(note).some(Boolean)) { toast('한 칸 이상 써 주세요.'); return; }
  toast(store.setNote(currentWork.id, note) ? '감상 노트를 저장했어요.' : '저장하지 못했어요. 브라우저 저장 공간을 확인해 주세요.');
});

$('btnDeleteWork').addEventListener('click', async () => {
  if (!currentWork?.local) return;
  if (!confirm(`‘${currentWork.title}’ 작품을 전시실에서 내릴까요? 되돌릴 수 없어요.`)) return;
  await store.deleteWork(currentWork.id);
  $('artDialog').close();
  await loadLocalWorks();
  buildHallB();
  toast('작품을 내렸어요.');
});

$('artDialog').addEventListener('close', () => $('artVideo').pause());

// ---------- 작품 올리기 ----------
const uploadForm = $('uploadForm');
$('btnUpload').addEventListener('click', () => openDialog($('uploadDialog')));
uploadForm.image.addEventListener('change', () => {
  const f = uploadForm.image.files[0];
  const pv = $('uploadPreview');
  if (pv.src) URL.revokeObjectURL(pv.src);
  if (f) { pv.src = URL.createObjectURL(f); pv.hidden = false; } else { pv.hidden = true; pv.removeAttribute('src'); }
});

uploadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = uploadForm.image.files[0];
  const v = uploadForm.video.files[0] || null;
  const title = uploadForm.title.value.trim();
  if (!f || !title) { toast('이미지와 제목은 꼭 넣어 주세요.'); return; }
  if (v && v.size > 20 * 1024 * 1024) { toast('영상은 20MB 이하만 올릴 수 있어요.'); return; }
  const btn = uploadForm.querySelector('button[type=submit]');
  btn.disabled = true;
  btn.textContent = '거는 중…';
  try {
    const image = await store.resizeImage(f);
    const id = 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await store.saveWork({
      id, title,
      artist: uploadForm.artist.value.trim(),
      description: uploadForm.description.value.trim(),
      image, video: v, createdAt: Date.now(),
    });
    await loadLocalWorks();
    buildHallB();
    uploadForm.reset();
    $('uploadPreview').hidden = true;
    $('uploadDialog').close();
    const item = artworks.find((a) => a.work.id === id);
    if (item) { teleportTo(item); toast('우리들의 전시실에 작품을 걸었어요!'); }
    else toast('전시 벽이 가득 찼어요. ‘작품 목록’에서 볼 수 있어요.');
  } catch (err) {
    console.error(err);
    toast('작품을 저장하지 못했어요: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = '전시실에 걸기';
  }
});

// ---------- 작품 목록 ----------
function thumbButton(work) {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.type = 'button';
  const img = document.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  const item = artworks.find((a) => a.work === work);
  img.src = work.demo && item ? item.demoCanvas.toDataURL('image/jpeg', 0.7) : work.imageSrc;
  const t = document.createElement('span');
  t.className = 't';
  t.textContent = (work.videoSrc || work.demo ? '✨ ' : '') + work.title;
  const a = document.createElement('span');
  a.className = 'a';
  a.textContent = work.artist || '작가 미상';
  b.append(img, t, a);
  b.addEventListener('click', () => {
    $('listDialog').close();
    if (item) teleportTo(item);
    else openArt(work); // 벽에 걸 자리가 없는 작품은 바로 감상
  });
  li.append(b);
  return li;
}

$('btnList').addEventListener('click', () => {
  $('listMaster').replaceChildren(...masterpieces.map(thumbButton));
  const sw = studentWorksInOrder();
  $('listStudent').replaceChildren(...sw.map(thumbButton));
  openDialog($('listDialog'));
});

$('btnExport').addEventListener('click', async () => {
  const rows = await store.listWorks();
  if (!rows.length) { toast('이 기기에 올린 작품이 없어요.'); return; }
  const works = [];
  for (const r of rows) {
    works.push({
      title: r.title, artist: r.artist, description: r.description,
      image: await store.blobToDataURL(r.image),
      video: r.video ? await store.blobToDataURL(r.video) : null,
    });
  }
  const blob = new Blob([JSON.stringify({ format: 'ras_art-works', version: 1, exportedAt: new Date().toISOString(), works })], { type: 'application/json' });
  downloadBlob(blob, `ras_art_작품_${new Date().toISOString().slice(0, 10)}.json`);
  toast(`작품 ${works.length}점을 파일로 저장했어요.`);
});

$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data.format !== 'ras_art-works' || !Array.isArray(data.works)) throw new Error('ras_art 작품 파일이 아니에요.');
    let n = 0;
    for (const w of data.works) {
      if (typeof w.image !== 'string' || !/^data:image\/(png|jpeg|gif|webp);base64,/.test(w.image)) continue;
      const video = typeof w.video === 'string' && /^data:video\/(mp4|webm|quicktime);base64,/.test(w.video)
        ? await store.dataURLToBlob(w.video) : null;
      await store.saveWork({
        id: 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        title: String(w.title || '제목 없음').slice(0, 30),
        artist: String(w.artist || '').slice(0, 20),
        description: String(w.description || '').slice(0, 300),
        image: await store.dataURLToBlob(w.image),
        video, createdAt: Date.now() + n,
      });
      n++;
    }
    await loadLocalWorks();
    buildHallB();
    $('listStudent').replaceChildren(...studentWorksInOrder().map(thumbButton));
    toast(`작품 ${n}점을 불러왔어요.`);
  } catch (err) {
    toast('불러오지 못했어요: ' + err.message);
  }
});

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- 감상 노트 모음 ----------
const OWNER_KEY = 'ras_art_owner';
function notesText() {
  const notes = store.allNotes();
  const owner = $('noteOwner').value.trim();
  const lines = ['ras_art 가상 미술관 감상 노트', `이름: ${owner || '(미입력)'}`, `작성일: ${new Date().toLocaleDateString('ko-KR')}`, ''];
  for (const [id, n] of Object.entries(notes)) {
    const w = workById(id);
    lines.push('■ ' + (w ? `${w.title} - ${w.artist || '작가 미상'}` : '(지금은 없는 작품)'));
    for (const s of STEPS) lines.push(`  ${s.name}: ${n[s.key] || ''}`);
    lines.push('');
  }
  return lines.join('\n');
}

function renderNotes() {
  const list = $('notesList');
  list.replaceChildren();
  const entries = Object.entries(store.allNotes());
  if (!entries.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = '아직 저장한 감상 노트가 없어요. 작품을 클릭해 감상 노트를 써 보세요.';
    list.append(p);
    return;
  }
  for (const [id, n] of entries) {
    const w = workById(id);
    const div = document.createElement('div');
    div.className = 'note-item';
    const b = document.createElement('b');
    b.textContent = w ? w.title : '(지금은 없는 작품)';
    div.append(b);
    for (const s of STEPS) {
      if (!n[s.key]) continue;
      const p = document.createElement('div');
      p.textContent = `${s.name}: ${n[s.key]}`;
      div.append(p);
    }
    list.append(div);
  }
}

$('btnNotes').addEventListener('click', () => {
  try { $('noteOwner').value = localStorage.getItem(OWNER_KEY) || ''; } catch {}
  renderNotes();
  openDialog($('notesDialog'));
});
$('noteOwner').addEventListener('change', () => {
  try { localStorage.setItem(OWNER_KEY, $('noteOwner').value.trim()); } catch {}
});
$('btnNotesDownload').addEventListener('click', () => {
  downloadBlob(new Blob([notesText()], { type: 'text/plain;charset=utf-8' }), `감상노트_${$('noteOwner').value.trim() || '이름없음'}.txt`);
});
$('btnNotesCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(notesText()); toast('복사했어요. 학급 게시판에 붙여 넣으세요.'); }
  catch { toast('복사하지 못했어요. 텍스트 파일로 저장해 주세요.'); }
});

// ------------------------------------------------------------
// 8. 그리기 반복
// ------------------------------------------------------------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const clock = new THREE.Clock();
let hintTimer = 0;
let lastRoom = '';
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  updateMovement(dt);
  camera.position.set(player.x, EYE, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);

  for (const a of artworks) a.update(t, player.x, player.z);

  const room = player.x < 0 ? '명화관' : '우리들의 전시실';
  if (room !== lastRoom) { $('roomName').textContent = room; lastRoom = room; }

  hintTimer -= dt;
  if (hintTimer <= 0) {
    hintTimer = 0.15;
    const hint = $('hint');
    const hit = entered && !anyDialogOpen() ? pickCenter() : null;
    if (hit) {
      hint.textContent = isTouch ? `‘${hit.work.title}’ 톡 눌러 감상하기` : `클릭 또는 E: ‘${hit.work.title}’ 감상하기`;
      hint.hidden = false;
    } else hint.hidden = true;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------
// 9. 시작
// ------------------------------------------------------------
(async function start() {
  requestAnimationFrame(frame);
  await loadCatalog();
  await loadLocalWorks();
  buildHallA();
  buildHallB();
  if (!$('loadStatus').textContent.includes('못했')) $('loadStatus').textContent = `명화 ${masterpieces.length}점, 우리들의 작품 ${studentWorksInOrder().length}점이 전시 중이에요.`;
  // 테스트·디버그용 (교사가 콘솔에서 확인할 때)
  window.__rasArt = { player, artworks, teleportTo, openArt };
})();
