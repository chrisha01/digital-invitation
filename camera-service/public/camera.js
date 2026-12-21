const app = document.querySelector('#app');
const topNote = document.querySelector('#top-note');
const topbarShell = document.querySelector('#topbar-shell');
const updateTopbarScrollState = () => topbarShell?.setAttribute('data-scrolled', String(window.scrollY > 12));
const eventMatch = location.pathname.match(/^\/(?:event|e)\/([A-Za-z0-9_-]{12,32})$/);
const hostMatch = location.pathname.match(/^\/host\/([A-Za-z0-9_-]{20,32})$/);
const UPLOAD_DB = 'gatherly-moments-uploads';
const UPLOAD_STORE = 'photos';
// The same 24px outline language as the Gatherly workspace. Only static,
// trusted paths are interpolated into markup.
const iconPaths = {
  camera: '<path d="M4 8h3l1.5-2.5h7L17 8h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="14" r="3.5"/>',
  left: '<path d="M19 12H5m7-7-7 7 7 7"/>',
  right: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
  external: '<path d="M7 17 17 7M8 7h9v9"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>',
  link: '<path d="m10 13 4-4m-6 7-1 1a3.5 3.5 0 0 1-5-5l4-4a3.5 3.5 0 0 1 5 0m2 0 1-1a3.5 3.5 0 0 1 5 5l-4 4a3.5 3.5 0 0 1-5 0"/>',
};
const icon = (name) => iconPaths[name]
  ? `<svg class="moments-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${iconPaths[name]}</svg>`
  : '';
let guestQueue = null;
let stagedPhoto = null;
updateTopbarScrollState();
window.addEventListener('scroll', updateTopbarScrollState, { passive: true });
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
})[character]);
const dateText = (value) => {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
};
const dateTimeText = (value) => value ? new Date(value).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
function confirmInApp({ title, message, confirmLabel = 'Continue', danger = false }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'app-confirm-dialog';
    dialog.setAttribute('aria-labelledby', 'app-confirm-title');
    const content = document.createElement('div');
    content.className = 'app-confirm-content';
    const heading = document.createElement('h2');
    heading.id = 'app-confirm-title';
    heading.textContent = title;
    const copy = document.createElement('p');
    copy.textContent = message;
    const actions = document.createElement('div');
    actions.className = 'app-confirm-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'button secondary';
    cancel.textContent = 'Cancel';
    const accept = document.createElement('button');
    accept.type = 'button';
    accept.className = `button${danger ? ' danger' : ''}`;
    accept.textContent = confirmLabel;
    actions.append(cancel, accept);
    content.append(heading, copy, actions);
    dialog.append(content);
    document.body.append(dialog);
    let settled = false;
    const finish = (accepted) => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(accepted);
    };
    cancel.addEventListener('click', () => finish(false));
    accept.addEventListener('click', () => finish(true));
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(false); });
    dialog.addEventListener('click', (event) => { if (event.target === dialog) finish(false); });
    dialog.showModal();
    cancel.focus();
  });
}
const localDateTimeValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};
function scheduleTimeField(prefix, label, value, disabled) {
  return `<div class="schedule-entry">
    <label class="schedule-entry-label" for="${prefix}"><span>${label}</span>${disabled ? '<span class="schedule-locked-tag" aria-label="This field is locked">Locked</span>' : ''}</label>
    <div class="schedule-input-shell${disabled ? ' is-locked' : ''}"><input id="${prefix}" type="datetime-local" value="${escape(localDateTimeValue(value))}" aria-label="${label}" ${disabled ? 'disabled' : ''}></div>
  </div>`;
}
function refreshAtNextEventTime(event, callback) {
  const next = [event.opensAt, event.closesAt, event.revealAt]
    .map((value) => value ? new Date(value).getTime() : 0)
    .filter((time) => time > Date.now())
    .sort((left, right) => left - right)[0];
  if (next) setTimeout(callback, Math.min(2_147_000_000, next - Date.now() + 750));
}

function bindRevealCountdown() {
  const timer = document.querySelector('#reveal-countdown');
  if (!timer) return;
  const revealAt = new Date(timer.dataset.revealAt).getTime();
  const update = () => {
    const seconds = Math.max(0, Math.floor((revealAt - Date.now()) / 1000));
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    timer.textContent = days
      ? `${days}d ${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(remainder).padStart(2, '0')}s`
      : `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(remainder).padStart(2, '0')}s`;
    if (seconds === 0) window.location.reload();
  };
  update();
  window.setInterval(update, 1000);
}

function showPhotoTeaser(photo) {
  if (!photo.teaserBlob || [...document.querySelectorAll('.teaser-frame')].some((frame) => frame.dataset.photoId === photo.id)) return;
  const card = document.querySelector('.album-teaser');
  if (!card) return;
  let grid = card.querySelector('.teaser-grid');
  if (!grid) {
    card.querySelector('.teaser-empty')?.remove();
    grid = document.createElement('div');
    grid.className = 'teaser-grid';
    grid.setAttribute('aria-label', 'Blurred previews of photos waiting in the album');
    card.append(grid);
  }
  const frame = document.createElement('div');
  frame.className = 'teaser-frame';
  frame.dataset.photoId = photo.id;
  const image = document.createElement('img');
  image.src = URL.createObjectURL(photo.teaserBlob);
  image.alt = '';
  image.loading = 'lazy';
  frame.append(image);
  grid.prepend(frame);
  const count = grid.children.length;
  const summary = card.querySelector('#teaser-summary');
  if (summary) summary.textContent = `${count} ${count === 1 ? 'photo is' : 'photos are'} waiting in the album. They’ll come into focus when the host opens it.`;
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || 'That request did not work. Try again.');
    error.status = response.status;
    throw error;
  }
  return body;
}

function openUploadDb() {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(UPLOAD_DB, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(UPLOAD_STORE, { keyPath: 'id' });
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error || new Error('Could not open the photo queue.'));
    opening.onblocked = () => reject(new Error('The photo queue is busy in another tab.'));
  });
}

async function readQueuedPhotos(slug) {
  const db = await openUploadDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(UPLOAD_STORE, 'readonly');
    const reading = transaction.objectStore(UPLOAD_STORE).getAll();
    reading.onsuccess = () => resolve(reading.result.filter((item) => item.slug === slug).sort((a, b) => a.createdAt - b.createdAt));
    reading.onerror = () => reject(reading.error || new Error('Could not read queued photos.'));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}

async function writeQueuedPhoto(photo) {
  const db = await openUploadDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(UPLOAD_STORE, 'readwrite');
    transaction.objectStore(UPLOAD_STORE).put(photo);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error || new Error('Could not queue that photo.')); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Could not queue that photo.')); };
  });
}

async function removeQueuedPhoto(id) {
  const db = await openUploadDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(UPLOAD_STORE, 'readwrite');
    transaction.objectStore(UPLOAD_STORE).delete(id);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error || new Error('Could not update the photo queue.')); };
    transaction.onabort = () => { db.close(); reject(transaction.error || new Error('Could not update the photo queue.')); };
  });
}

function queueStatus(message, canRetry = false) {
  const node = document.querySelector('#upload-status') || document.querySelector('#page-status');
  if (!node) return;
  node.replaceChildren(document.createTextNode(message));
  if (canRetry) {
    const button = document.createElement('button');
    button.className = 'queue-retry';
    button.type = 'button';
    button.textContent = 'Try uploads again';
    button.addEventListener('click', () => {
      if (!guestQueue) return;
      guestQueue.blocked = false;
      guestQueue.failures = 0;
      void uploadQueuedPhotos(guestQueue);
    }, { once: true });
    node.append(' ', button);
  }
}

function updateGuestQueueUi(context) {
  const queued = context.pending.length;
  const usedOrQueued = Math.min(context.shotLimit, context.serverUsed + queued);
  const available = Math.max(0, context.shotLimit - usedOrQueued);
  const stats = document.querySelector('.camera-stats strong');
  if (stats) stats.textContent = `${usedOrQueued}/${context.shotLimit}`;
  const statsLabel = document.querySelector('.camera-stats > span');
  if (statsLabel) statsLabel.textContent = queued ? 'shots used or queued on this device' : 'shots used on this device';
  const count = document.querySelector('#capture-count');
  if (count) count.textContent = `${available} ${available === 1 ? 'shot' : 'shots'} available.${queued ? ` ${queued} ${queued === 1 ? 'photo is' : 'photos are'} saved on this device; pending uploads resume when this page is online.` : ''}`;
  const card = document.querySelector('.capture-card');
  if (available === 0 && card) {
    card.remove();
    const notice = document.createElement('p');
    notice.className = 'notice';
    notice.textContent = queued
      ? 'All your shots are saved on this device or already uploaded. Pending photos resume when you reopen this link.'
      : 'You have used all your shots. Thanks for being part of the day.';
    document.querySelector('.event-intro')?.after(notice);
  } else if (available > 0 && card && queued) {
    const label = document.querySelector('label[for="camera-file"]');
    if (label && !document.querySelector('#camera-file')?.disabled) {
      label.innerHTML = `Take another photo ${icon('camera')}`;
    }
  }
}

function stagePhoto(input, queueContext) {
  const file = input.files?.[0];
  if (!file || !queueContext) return;
  const review = document.querySelector('#photo-review');
  const image = document.querySelector('#photo-review-image');
  const picker = document.querySelector('#capture-picker');
  if (!review || !image || !picker) return;
  if (stagedPhoto?.previewUrl) URL.revokeObjectURL(stagedPhoto.previewUrl);
  stagedPhoto = { file, input, queueContext, previewUrl: URL.createObjectURL(file) };
  image.src = stagedPhoto.previewUrl;
  picker.hidden = true;
  input.disabled = true;
  review.hidden = false;
  const shotsRemaining = Math.max(0, queueContext.shotLimit - queueContext.serverUsed - queueContext.pending.length);
  document.querySelector('#photo-review-note').textContent = `${shotsRemaining} ${shotsRemaining === 1 ? 'shot' : 'shots'} remain. This shot is used only after you choose “Use this photo.”`;
  document.querySelector('#use-photo')?.focus({ preventScroll: true });
}

function clearStagedPhoto(restoreFocus = true) {
  const { input } = stagedPhoto ?? {};
  if (stagedPhoto?.previewUrl) URL.revokeObjectURL(stagedPhoto.previewUrl);
  stagedPhoto = null;
  const review = document.querySelector('#photo-review');
  const image = document.querySelector('#photo-review-image');
  const picker = document.querySelector('#capture-picker');
  if (image) image.removeAttribute('src');
  if (review) review.hidden = true;
  if (picker) picker.hidden = false;
  if (input) {
    input.value = '';
    input.disabled = false;
    if (restoreFocus) input.focus({ preventScroll: true });
  }
}

async function refreshHostAtPosition(slug, focusId) {
  const scrollTop = window.scrollY;
  await hostPage(slug);
  window.scrollTo(0, scrollTop);
  if (focusId) document.getElementById(focusId)?.focus({ preventScroll: true });
}

async function uploadQueuedPhotos(context) {
  if (context.running || context.blocked) return;
  clearTimeout(context.retryTimer);
  context.running = true;
  try {
    while (context.pending.length) {
      const photo = context.pending[0];
      queueStatus(`Uploading queued photo (${context.pending.length} waiting)…`);
      try {
        const saved = await request(`/api/events/${encodeURIComponent(context.slug)}/photos`, {
          method: 'POST',
          headers: { 'content-type': 'image/jpeg', 'x-upload-id': photo.id, 'x-captured-at': new Date(photo.createdAt).toISOString() },
          body: photo.blob,
        });
        if (photo.teaserBlob) {
          try {
            await request(`/api/events/${encodeURIComponent(context.slug)}/photos/${encodeURIComponent(photo.id)}/teaser`, {
              method: 'POST',
              headers: { 'content-type': 'image/jpeg' },
              body: photo.teaserBlob,
            });
            showPhotoTeaser(photo);
          } catch (error) {
            if (error.status !== 409) throw error;
          }
        }
        context.serverUsed = Math.max(context.serverUsed, Number(saved.shotsUsed) || 0);
        await removeQueuedPhoto(photo.id);
        context.pending.shift();
        context.failures = 0;
        updateGuestQueueUi(context);
      } catch (error) {
        if (error.status && error.status < 500 && error.status !== 408 && error.status !== 429) {
          context.blocked = true;
          queueStatus(`A queued photo needs attention: ${error.message}`, true);
        } else {
          context.failures += 1;
          queueStatus(`${context.pending.length} ${context.pending.length === 1 ? 'photo is' : 'photos are'} safe on this device. Upload will retry when the connection is ready.`);
          clearTimeout(context.retryTimer);
          const delay = Math.min(60_000, 1500 * (2 ** Math.min(context.failures - 1, 6)));
          context.retryTimer = setTimeout(() => void uploadQueuedPhotos(context), delay);
        }
        break;
      }
    }
    if (!context.pending.length) queueStatus('All queued photos are uploaded.');
  } finally {
    context.running = false;
  }
}

function landing() {
  topNote.textContent = 'A little more of the day';
  app.innerHTML = `
    <section class="landing">
      <div class="landing-copy">
        <p class="eyebrow">Gatherly, from another angle</p>
        <h1>The day, as <em>everyone</em> saw it.</h1>
        <p class="lede">A shared camera for the little moments happening around the room. Guests scan one QR, take a few photos, and the album stays private until you open it.</p>
        <p class="plan-availability">Available only on the Suite plan</p>
        <div class="landing-actions">
          <a class="button" href="https://withgatherly.com/create">Make an invitation ${icon('external')}</a>
          <a class="button secondary" href="https://withgatherly.com/#how">See Gatherly</a>
        </div>
        <p class="landing-footnote">No app download for guests. No public album until you say so.</p>
      </div>
      <div class="camera-art" role="img" aria-label="A minimal illustration of a camera and printed photo cards">
        <span class="camera-mark"></span>
      </div>
    </section>
    <section class="steps" aria-label="How the shared camera works">
      <article class="step"><span class="step-number">01</span><h3>Connect your event</h3><p>Open Moments from a Gatherly invitation to make its private camera.</p></article>
      <article class="step"><span class="step-number">02</span><h3>Let the room in</h3><p>Put the QR on a table or share the link. Guests use the camera already in their phone.</p></article>
      <article class="step"><span class="step-number">03</span><h3>Open the album</h3><p>Review and remove photos first. The album stays sealed until you reveal it.</p></article>
    </section>`;
}

function photoGrid(photos, emptyState = '<p class="notice">No photos yet. The best ones usually arrive between the planned moments.</p>') {
  if (!photos.length) return emptyState;
  return `<div class="photo-grid">${photos.map((photo, index) => `
    <figure class="photo-frame">
      <a class="photo-view" href="${escape(photo.url)}" data-photo-index="${index}" aria-label="View photo ${index + 1} full-screen">
        <img src="${escape(photo.url)}" loading="lazy" alt="Photo from the event">
      </a>
    </figure>`).join('')}</div>`;
}

function posterMotifMarkup(motif) {
  const art = {
    balloons: '<g fill="var(--card-art-accent)" fill-opacity=".18" stroke="var(--card-art-ink)" stroke-width="1.2" opacity=".6"><ellipse cx="424" cy="132" rx="29" ry="35"/><ellipse cx="470" cy="180" rx="23" ry="28"/><ellipse cx="384" cy="190" rx="25" ry="30"/></g><g fill="var(--card-art-ink)" opacity=".5"><path d="M420 165l4 7h-8z"/><path d="M466 206l4 6h-8z"/><path d="M380 218l4 6h-8z"/></g><g fill="none" stroke="var(--card-art-ink)" stroke-width=".9" opacity=".4"><path d="M424 172c-10 42-18 76-26 110"/><path d="M470 212c-6 30-10 58-16 84"/><path d="M384 224c-4 26-6 50-4 72"/></g><circle cx="74" cy="630" r="15" fill="var(--card-art-accent)" fill-opacity=".22" stroke="var(--card-art-ink)" stroke-width="1" opacity=".5"/><path d="M74 645c2 18 4 30 6 42" fill="none" stroke="var(--card-art-ink)" stroke-width=".8" opacity=".35"/>',
    arch: '<path d="M150 500V260a100 100 0 0 1 200 0v240" fill="none" stroke="var(--card-art-ink)" stroke-width="1.4" opacity=".55"/><path d="M168 500V262a82 82 0 0 1 164 0v238" fill="none" stroke="var(--card-art-ink)" stroke-width=".8" opacity=".35"/><circle cx="250" cy="142" r="3.2" fill="var(--card-art-accent)"/><path d="M120 512h260" stroke="var(--card-art-ink)" stroke-width=".8" opacity=".35"/>',
    frame: '<rect x="28" y="28" width="444" height="644" fill="none" stroke="var(--card-art-ink)" stroke-width="1.2" opacity=".55"/><rect x="36" y="36" width="428" height="628" fill="none" stroke="var(--card-art-ink)" stroke-width=".6" opacity=".35"/><g fill="var(--card-art-accent)" opacity=".9"><circle cx="28" cy="28" r="3"/><circle cx="472" cy="28" r="3"/><circle cx="28" cy="672" r="3"/><circle cx="472" cy="672" r="3"/></g>',
    rule: '<g stroke="var(--card-art-ink)" opacity=".5" fill="none"><path d="M150 92h200" stroke-width=".9"/><path d="M150 620h200" stroke-width=".9"/></g><path d="M250 84l6 8-6 8-6-8z" fill="var(--card-art-accent)"/><path d="M250 612l6 8-6 8-6-8z" fill="var(--card-art-accent)"/>',
    sun: '<circle cx="250" cy="196" r="126" fill="var(--card-art-accent)" opacity=".22"/><circle cx="250" cy="196" r="126" fill="none" stroke="var(--card-art-accent)" stroke-width=".9" opacity=".55"/><path d="M60 470h380" stroke="var(--card-art-ink)" stroke-width=".8" opacity=".25"/><path d="M104 250c60-34 232-34 292 0" fill="none" stroke="var(--card-art-ink)" stroke-width=".7" opacity=".2"/>',
    bunting: '<path d="M0 74c84 46 166 46 250 8 84 38 166 38 250-8" fill="none" stroke="var(--card-art-ink)" stroke-width="1" opacity=".45"/><g fill="var(--card-art-accent)" fill-opacity=".16" stroke="var(--card-art-ink)" stroke-width="1" opacity=".55"><path d="M47 87h26L60 119z"/><path d="M97 97h26l-13 32z"/><path d="M147 104h26l-13 32z"/><path d="M197 109h26l-13 32z"/><path d="M247 110h26l-13 32z"/><path d="M297 107h26l-13 32z"/><path d="M347 102h26l-13 32z"/><path d="M397 93h26l-13 32z"/><path d="M447 83h26l-13 32z"/></g>',
    stars: '<g fill="var(--card-art-accent)" opacity=".8"><path d="M86 96l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/><path d="M414 138l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/><path d="M402 568l4 12 12 4-12 4-4 12-4-12-12-4 12-4z"/></g>',
    trellis: '<g fill="none" stroke="var(--card-art-ink)" stroke-width="1.1" opacity=".5"><path d="M28 700V120M472 700V120M28 210c40 6 60 26 66 66M472 210c-40 6-60 26-66 66M28 380c40 6 60 26 66 66M472 380c-40 6-60 26-66 66"/></g><g fill="var(--card-art-accent)" opacity=".7"><circle cx="94" cy="276" r="4"/><circle cx="406" cy="276" r="4"/><circle cx="94" cy="446" r="4"/><circle cx="406" cy="446" r="4"/></g>',
    deco: '<g fill="none" stroke="var(--card-art-accent)" stroke-width="1.2" opacity=".85"><path d="M250 78v-38M210 78l-18-34M290 78l18-34M172 82l-32-26M328 82l32-26M140 92l-40-12M360 92l40-12M250 622v38M210 622l-18 34M290 622l18 34M172 618l-32 26M328 618l32 26M140 608l-40 12M360 608l40 12"/></g><rect x="34" y="34" width="432" height="632" fill="none" stroke="var(--card-art-accent)" stroke-width=".8" opacity=".5"/>',
    terrazzo: '<g opacity=".55"><circle cx="74" cy="96" r="9" fill="var(--card-art-accent)"/><circle cx="418" cy="128" r="5" fill="var(--card-art-ink)"/><circle cx="60" cy="300" r="4" fill="var(--card-art-ink)"/><circle cx="446" cy="360" r="8" fill="var(--card-art-accent)"/><circle cx="96" cy="552" r="6" fill="var(--card-art-accent)"/><circle cx="404" cy="596" r="4" fill="var(--card-art-ink)"/><path d="M392 236l14 8-6 15zM86 440l16 4-4 14z" fill="var(--card-art-accent)"/></g>',
    bloom: '<g fill="none" stroke="var(--card-art-ink)" stroke-width="1.1" opacity=".6"><path d="M68 656c0-70 22-118 54-152M96 570c-22-8-32-28-26-46 20 2 32 20 26 46zM110 546c22-10 32-30 24-48-20 4-30 22-24 48z"/><circle cx="122" cy="498" r="15"/><circle cx="122" cy="498" r="7" fill="var(--card-art-accent)" stroke="none"/></g>',
    candles: '<g fill="none" stroke="var(--card-art-ink)" stroke-width="1.2" opacity=".5"><path d="M26 700V486h16v214M458 700V540h16v160"/></g><g fill="var(--card-art-accent)"><circle cx="34" cy="466" r="30" opacity=".1"/><ellipse cx="34" cy="470" rx="5.5" ry="10" opacity=".85"/><circle cx="466" cy="522" r="26" opacity=".1"/><ellipse cx="466" cy="526" rx="5" ry="9" opacity=".85"/></g>',
    rings: '<g fill="none" stroke="var(--card-art-accent)" stroke-width="2" opacity=".7"><circle cx="228" cy="350" r="105"/><circle cx="290" cy="350" r="105"/></g><path d="M247 245l22 20-22 20-22-20z" fill="var(--card-art-ink)" opacity=".5"/>',
    mobile: '<g fill="none" stroke="var(--card-art-ink)" stroke-width="1" opacity=".5"><path d="M250 0v125M120 150l-40 170M380 150l40 170M170 340v150M330 340v150"/></g><g fill="var(--card-art-accent)" opacity=".75"><circle cx="250" cy="146" r="28"/><path d="M80 326l26-43 26 43zM394 326l26-43 26 43z"/><circle cx="170" cy="510" r="18"/><circle cx="330" cy="510" r="18"/></g>',
    fir: '<path d="M78 700C92 566 96 430 88 296 84 214 76 150 66 100" fill="none" stroke="var(--card-art-ink)" stroke-width="1.1" opacity=".5"/><g fill="none" stroke="var(--card-art-ink)" stroke-width=".9" opacity=".4"><path d="M86 180l-28-15M86 180l26-17M84 250l-28-15M84 250l26-17M82 320l-28-15M82 320l26-17M80 390l-28-15M80 390l26-17M78 460l-28-15M78 460l26-17M76 530l-28-15M76 530l26-17M74 600l-28-15M74 600l26-17"/></g>',
    tree: '<g fill="var(--card-art-ink)" fill-opacity=".09" stroke="var(--card-art-ink)" stroke-width="1.5" stroke-opacity=".4"><path d="M250 142l108 168H142zM250 236l150 196H100zM250 344l196 228H54zM232 566h36v58h-36z"/></g><path d="M250 112l5 13 13 5-13 5-5 13-5-13-13-5 13-5z" fill="var(--card-art-accent)"/>',
    forest: '<g fill="var(--card-art-ink)" fill-opacity=".12" stroke="var(--card-art-ink)" stroke-width="1.1" stroke-opacity=".35"><path d="M-4 700l58-142 62 142zM92 700l44-96 46 96zM202 700l40-76 42 76zM298 700l46-100 48 100zM368 700l70-152 70 152z"/></g>',
    fireworks: '<g stroke="var(--card-art-accent)" stroke-width="1" fill="none" opacity=".75"><path d="M82 112l-22-22M82 112V76M82 112l26-22M82 112l36 0M82 112l25 25M82 112v36M82 112l-25 26M82 112H44M424 158l-18-18M424 158v-30M424 158l22-18M424 158h32M424 158l22 22M424 158v30M424 158l-18 20M424 158h-32M386 596l-12-12M386 596v-20M386 596l15-12M386 596h22M386 596l15 15M386 596v22M386 596l-12 15M386 596h-22"/></g>',
    tassel: '<g fill="none" stroke="var(--card-art-ink)" stroke-width="1" opacity=".45"><path d="M418 34c-8 44-12 80-12 108"/></g><circle cx="406" cy="150" r="6.5" fill="none" stroke="var(--card-art-accent)" stroke-width="1.4"/><g stroke="var(--card-art-accent)" stroke-width="1.1" fill="none" opacity=".8"><path d="M406 158l-15 44M406 158l-10 44M406 158l-5 44M406 158v44M406 158l5 44M406 158l10 44M406 158l15 44"/></g>',
    coupe: '<g fill="none" stroke="var(--card-art-ink)" stroke-width="1.2" opacity=".55"><path d="M118 238h88c0 44-18 65-44 70-26-5-44-26-44-70zM294 238h88c0 44-18 65-44 70-26-5-44-26-44-70zM162 308v62m-22 0h44m66 0v-62m-22 62h44"/></g><g fill="var(--card-art-accent)" opacity=".45"><path d="M120 246h84c-4 28-18 44-42 48-24-4-38-20-42-48zM296 246h84c-4 28-18 44-42 48-24-4-38-20-42-48z"/></g>',
    branch: '<path d="M56 700C98 556 122 386 148 120" fill="none" stroke="var(--card-art-ink)" stroke-width="1.1" opacity=".5"/><g fill="none" stroke="var(--card-art-ink)" stroke-width=".9" opacity=".45"><path d="M92 570c-40-12-55-38-48-68 31 3 51 27 48 68zM111 470c40-16 55-42 45-72-31 6-51 31-45 72zM126 352c-38-13-53-38-47-67 31 4 49 28 47 67zM138 248c36-14 50-37 42-65-28 5-46 27-42 65z"/></g>',
    wheat: '<g fill="none" stroke="var(--card-art-ink)" stroke-width="1" opacity=".45"><path d="M66 700C74 600 86 520 104 468M104 700c4-84 12-158 26-204M142 700c0-70-2-134-8-182"/></g><g fill="none" stroke="var(--card-art-accent)" stroke-width="1.1" opacity=".8"><path d="M102 486l-13 9m17-5 13 9m-13 7-13 9m17-5 13 9m-13 7-13 9m17-5 13 9M130 520l-12 8m16-4 12 8m-16 8-12 8m16-4 12 8"/></g>',
    key: '<g transform="rotate(-14 380 606)" fill="none" stroke="var(--card-art-ink)" stroke-width="1.2" opacity=".5"><circle cx="330" cy="606" r="17"/><circle cx="330" cy="606" r="7"/><path d="M347 606h84m-27 0v15m18-15v-13"/></g><circle cx="300" cy="576" r="2" fill="var(--card-art-accent)"/>',
  }[motif];
  return art ? `<svg class="poster-card-motif" viewBox="0 0 500 700" aria-hidden="true">${art}</svg>` : '';
}

function posterDesignMarkup(event, poster, cardClass = '') {
  const card = poster.card ?? { motif: '' };
  return `<article class="poster-preview ${cardClass}" data-size="${cardClass ? '5x7' : 'a4'}">
    <div class="poster-inner">
      <div class="poster-background-art" data-motif="${escape(card.motif)}">${card.photo ? `<img class="poster-background-photo" src="${escape(card.photo)}" alt="">` : ''}${posterMotifMarkup(card.motif)}</div>
      <span class="poster-kicker">${escape(poster.occasion || 'GATHERLY MOMENTS')}</span>
      <div class="poster-rule"></div>
      <h1>${escape(poster.eventTitle || event.title)}</h1>
      <p class="poster-date">${escape(dateText(event.startsAt))}</p>
      <p class="poster-invite">Be part of the story.<br>Share the moments as they happen.</p>
      <div class="poster-qr"><img src="/api/host/events/${escape(event.slug)}/qr.svg" alt="Scan to open the event camera"></div>
      <p class="poster-scan">SCAN TO ADD YOUR PHOTOS</p>
      <span class="poster-wordmark">Gatherly <i>Moments</i></span>
    </div>
  </article>`;
}

function photoViewer(canRemove = false, guestModeration = false) {
  return `<dialog class="photo-viewer" id="photo-viewer" aria-label="Photo viewer">
    <div class="photo-viewer-shell">
      <button class="photo-viewer-close" type="button" aria-label="Close photo viewer">${icon('close')}</button>
      <button class="photo-viewer-step photo-viewer-prev" type="button" aria-label="Previous photo">${icon('left')}</button>
      <figure class="photo-viewer-content">
        <img id="photo-viewer-image" alt="Full-size event photo">
        <figcaption id="photo-viewer-caption" aria-live="polite"></figcaption>
      </figure>
      <button class="photo-viewer-step photo-viewer-next" type="button" aria-label="Next photo">${icon('right')}</button>
      <div class="photo-viewer-actions">
        <a class="button photo-viewer-download" id="photo-viewer-download" download>${icon('download')} Download photo</a>
        ${canRemove ? `<button class="button secondary photo-viewer-remove" id="photo-viewer-remove" type="button">${icon('trash')} Remove photo</button>` : ''}
        ${guestModeration ? '<button class="button secondary" id="photo-report" type="button">Report</button><button class="button secondary" id="photo-block" type="button">Block contributor</button>' : ''}
      </div>
      ${guestModeration ? `<form id="photo-moderation" hidden>
        <label id="photo-reason-label">Reason <select id="photo-reason">
          <option value="spam">Spam</option><option value="harassment">Harassment</option>
          <option value="sexual">Sexual content</option><option value="privacy">Privacy concern</option><option value="other">Other</option>
        </select></label>
        <label id="photo-details-label">Details (optional) <textarea id="photo-details" maxlength="1000"></textarea></label>
        <button class="button" id="photo-moderation-submit" type="submit">Send report</button>
        <button class="button secondary" id="photo-moderation-cancel" type="button">Cancel</button>
        <p id="photo-moderation-status" role="status"></p>
      </form>` : ''}
    </div>
  </dialog>`;
}

function bindPhotoViewer(photos, canRemove = false, eventSlug = '', guestSlug = '') {
  const dialog = document.querySelector('#photo-viewer');
  const image = document.querySelector('#photo-viewer-image');
  const caption = document.querySelector('#photo-viewer-caption');
  const download = document.querySelector('#photo-viewer-download');
  const remove = document.querySelector('#photo-viewer-remove');
  if (!dialog || !image || !caption || !download || !photos.length) return;
  let active = 0;
  const show = (index) => {
    active = (index + photos.length) % photos.length;
    const photo = photos[active];
    image.src = photo.url;
    image.alt = `Full-size event photo ${active + 1}`;
    caption.textContent = `Photo ${active + 1} of ${photos.length}${canRemove && photo.guestId ? ` · Guest ${photo.guestId}` : ''}`;
    download.href = `${photo.url}?download=1`;
    download.download = `gatherly-moments-${photo.id}.jpg`;
    if (remove) remove.dataset.photoId = photo.id;
    const moderation = document.querySelector('#photo-moderation');
    if (moderation) moderation.hidden = true;
    const multiple = photos.length > 1;
    document.querySelector('.photo-viewer-prev').hidden = !multiple;
    document.querySelector('.photo-viewer-next').hidden = !multiple;
  };
  document.querySelectorAll('.photo-view').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      show(Number(link.dataset.photoIndex) || 0);
      dialog.showModal();
    });
  });
  document.querySelector('.photo-viewer-close').addEventListener('click', () => dialog.close());
  document.querySelector('.photo-viewer-prev').addEventListener('click', () => show(active - 1));
  document.querySelector('.photo-viewer-next').addEventListener('click', () => show(active + 1));
  if (guestSlug) {
    const form = document.querySelector('#photo-moderation');
    const submit = document.querySelector('#photo-moderation-submit');
    const status = document.querySelector('#photo-moderation-status');
    let action = 'report';
    let sent = false;
    const open = (next) => {
      action = next;
      sent = false;
      form.hidden = false;
      document.querySelector('#photo-reason-label').hidden = next === 'block';
      document.querySelector('#photo-details-label').hidden = next === 'block';
      submit.textContent = next === 'report' ? 'Send report' : 'Confirm block';
      status.textContent = next === 'block' ? 'Hide this contributor’s photos from your view.' : '';
      submit.focus();
    };
    document.querySelector('#photo-report').addEventListener('click', () => open('report'));
    document.querySelector('#photo-block').addEventListener('click', () => open('block'));
    document.querySelector('#photo-moderation-cancel').addEventListener('click', () => { form.hidden = true; });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (sent) { form.hidden = true; return; }
      submit.disabled = true;
      try {
        await request('/api/events/' + encodeURIComponent(guestSlug) + '/moderation', {
          method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, photoId: photos[active].id,
            reason: document.querySelector('#photo-reason').value, details: document.querySelector('#photo-details').value }),
        });
        if (action === 'block') { dialog.close(); await guestPage(guestSlug); }
        else { sent = true; status.textContent = 'Report sent for review.'; submit.textContent = 'Done'; }
      } catch (error) { status.textContent = error.message; }
      finally { submit.disabled = false; }
    });
  }
  if (canRemove && remove) {
    remove.addEventListener('click', async () => {
      if (!await confirmInApp({ title: 'Remove this photo?', message: 'The guest will not get this shot back.', confirmLabel: 'Remove photo', danger: true })) return;
      remove.disabled = true;
      try {
        await request(`/api/host/photos/${encodeURIComponent(remove.dataset.photoId)}`, { method: 'DELETE' });
        dialog.close();
        await refreshHostAtPosition(eventSlug, 'photos-heading');
      } catch (error) {
        remove.disabled = false;
        caption.textContent = error.message;
      }
    });
  }
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' && photos.length > 1) show(active - 1);
    if (event.key === 'ArrowRight' && photos.length > 1) show(active + 1);
  });
}

async function guestPage(slug) {
  topNote.textContent = 'Your event camera';
  let data;
  try {
    data = await request(`/api/events/${encodeURIComponent(slug)}`);
  } catch (error) {
    app.innerHTML = `<section class="error-card"><p class="eyebrow">Event camera</p><h1>Not quite in focus.</h1><p>${escape(error.message)}</p><a class="button secondary" href="/">Back</a></section>`;
    return;
  }
  const { event, shotLimit, shotsUsed, photos, teasers = [], contentRules } = data;
  let pending;
  try {
    pending = await readQueuedPhotos(slug);
  } catch (error) {
    app.innerHTML = `<section class="error-card"><p class="eyebrow">Photo queue</p><h1>We couldn’t open your saved photos.</h1><p>${escape(error.message)}</p><a class="button secondary" href="${escape(location.href)}">Try again</a></section>`;
    return;
  }
  const remaining = Math.max(0, shotLimit - shotsUsed - pending.length);
  guestQueue = { slug, shotLimit, serverUsed: shotsUsed, pending, running: false, blocked: !contentRules?.accepted, failures: 0, retryTimer: null };
  const isCollecting = event.status === 'collecting';
  const message = event.status === 'revealed'
    ? 'The host opened the album. Take a look at the day from around the room.'
    : event.status === 'scheduled'
      ? `The camera opens ${dateTimeText(event.opensAt)}. Come back then to add your photos.`
    : event.status === 'closed'
      ? event.revealAt ? `The camera is closed. The album will open for everyone ${dateTimeText(event.revealAt)}.` : 'The camera is closed. The host is looking through the photos.'
      : 'Take a photo of what caught your eye. Review it before using one of your shots; confirmed photos upload while this page is open.';
  app.innerHTML = `
    <header class="event-head">
      <div><p class="eyebrow">A shared camera for</p><h1>${escape(event.title)}</h1><p class="lede">${escape(dateText(event.startsAt))}</p></div>
      <div class="camera-stats"><strong>${escape(shotsUsed)}<span aria-hidden="true">/</span>${escape(shotLimit)}</strong><span>shots used on this device</span></div>
    </header>
    <section class="event-intro">
      <h2>${event.status === 'revealed' ? 'The album is open.' : 'Find a moment worth keeping.'}</h2>
      <p class="lede">${escape(message)}</p>
    </section>
    ${event.status !== 'revealed' && event.revealAt ? `<p class="schedule-note">${event.status === 'scheduled' ? `Camera opens ${escape(dateTimeText(event.opensAt))}` : event.status === 'closed' ? `Album reveals ${escape(dateTimeText(event.revealAt))}` : `Camera closes ${escape(dateTimeText(event.closesAt))} · Album reveals ${escape(dateTimeText(event.revealAt))}`}</p>` : ''}
    ${event.status !== 'revealed' && event.revealAt ? `<section class="reveal-countdown-card"><p class="eyebrow">The album opens in</p><strong id="reveal-countdown" data-reveal-at="${escape(event.revealAt)}"></strong><p>Every photo is waiting for its moment.</p></section>` : ''}
    ${!contentRules?.accepted && (isCollecting || pending.length) ? `
      <section class="capture-card">
        <h3>Before you share</h3>
        <p>Keep Gatherly respectful. Do not share abusive, hateful, sexually explicit, exploitative, illegal or privacy-violating content.</p>
        <p><a href="${escape(contentRules?.termsUrl || 'https://withgatherly.com/terms')}" target="_blank" rel="noopener noreferrer">Read the terms of use</a></p>
        <button class="button" id="accept-content-rules" type="button">Accept content rules</button>
        <p class="status-line" id="rules-status" role="status"></p>
      </section>` : ''}
    ${contentRules?.accepted && isCollecting && remaining > 0 ? `
      <section class="capture-card">
        <span class="capture-icon" aria-hidden="true">${icon('camera')}</span>
        <h3>Make one count.</h3>
        <p id="capture-count">${escape(remaining)} ${remaining === 1 ? 'shot' : 'shots'} available. Review each photo before using a shot.</p>
        <div class="capture-picker" id="capture-picker">
          <input id="camera-file" type="file" accept="image/*" capture="environment">
          <label for="camera-file">Take a photo ${icon('camera')}</label>
        </div>
        <section class="photo-review" id="photo-review" aria-labelledby="photo-review-title" hidden>
          <div class="photo-review-image"><img id="photo-review-image" alt="Selected photo preview"></div>
          <div class="photo-review-copy"><h4 id="photo-review-title">Use this photo?</h4><p id="photo-review-note">Review before using one of your shots.</p></div>
          <div class="photo-review-actions"><button class="button" id="use-photo" type="button">Use this photo</button><button class="button secondary" id="retake-photo" type="button">Retake</button></div>
        </section>
        <p class="capture-help">Review before using a shot. Uploads run while this page is open; pending photos resume when you reopen this link.</p>
        <p class="status-line" id="upload-status" role="status" tabindex="-1"></p>
      </section>` : ''}
    ${isCollecting && remaining === 0 ? `<p class="notice">${pending.length ? 'All your shots are saved on this device or already uploaded. Pending photos resume when you reopen this link.' : 'You have used all your shots. Thanks for being part of the day.'}</p>` : ''}
    ${event.status !== 'revealed' ? `<section class="album-teaser"><div class="album-teaser-copy"><p class="eyebrow">A little anticipation</p><h3>The room is filling with moments.</h3><p id="teaser-summary">${teasers.length ? `${teasers.length} ${teasers.length === 1 ? 'photo is' : 'photos are'} waiting in the album. They’ll come into focus when the host opens it.` : 'The first photos will appear here as guests capture them. They’ll come into focus when the host opens the album.'}</p></div>${teasers.length ? `<div class="teaser-grid" aria-label="Blurred previews of photos waiting in the album">${teasers.map((photo) => `<div class="teaser-frame" data-photo-id="${escape(photo.id)}"><img src="${escape(photo.url)}" alt="" loading="lazy"></div>`).join('')}</div>` : '<div class="teaser-empty" aria-hidden="true"><span>✦</span><span>✧</span><span>✦</span><span>✧</span><span>✦</span></div>'}</section>` : `
      <section class="public-album"><div class="album-heading"><h2>All around the room</h2><span>${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}</span></div>${photoGrid(photos)}</section>`}
    ${photos.length ? photoViewer(false, true) : ''}
    ${event.status === 'revealed' ? '<button class="button secondary" id="manage-camera-blocks" type="button">Manage blocked contributors</button>' : ''}
    <p class="status-line" id="page-status" role="status"></p>`;
  updateGuestQueueUi(guestQueue);
  bindRevealCountdown();
  bindPhotoViewer(photos, false, '', slug);
  document.querySelector('#accept-content-rules')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const status = document.querySelector('#rules-status');
    button.disabled = true;
    try {
      await request(`/api/events/${encodeURIComponent(slug)}/content-rules`, {
        method: 'POST', body: JSON.stringify({ version: contentRules.version, accepted: true }),
      });
      await guestPage(slug);
    } catch (error) { button.disabled = false; status.textContent = error.message; }
  });
  document.querySelector('#manage-camera-blocks')?.addEventListener('click', async () => {
    const endpoint = '/api/events/' + encodeURIComponent(slug) + '/moderation';
    const status = document.querySelector('#page-status');
    try {
      const { blocks } = await request(endpoint);
      if (!blocks.length) { status.textContent = 'No blocked contributors.'; return; }
      const dialog = document.createElement('dialog');
      const heading = document.createElement('h2');
      heading.textContent = 'Blocked contributors';
      dialog.append(heading);
      for (const block of blocks) {
        const button = document.createElement('button');
        button.className = 'button secondary';
        button.textContent = 'Unblock ' + block.label;
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            await request(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action: 'unblock', blockId: block.id }) });
            dialog.close(); await guestPage(slug);
          } catch (error) { button.disabled = false; button.textContent = error.message; }
        });
        dialog.append(button);
      }
      const close = document.createElement('button');
      close.className = 'button'; close.textContent = 'Close'; close.onclick = () => dialog.close();
      dialog.append(close); document.body.append(dialog);
      dialog.addEventListener('close', () => dialog.remove(), { once: true }); dialog.showModal();
    } catch (error) { status.textContent = error.message; }
  });
  const input = document.querySelector('#camera-file');
  if (input) input.addEventListener('change', () => stagePhoto(input, guestQueue));
  document.querySelector('#use-photo')?.addEventListener('click', () => {
    if (!stagedPhoto) return;
    const { file, input: selectedInput, queueContext } = stagedPhoto;
    clearStagedPhoto(false);
    void upload(selectedInput, queueContext, file);
  });
  document.querySelector('#retake-photo')?.addEventListener('click', () => clearStagedPhoto());
  if (pending.length && contentRules?.accepted) void uploadQueuedPhotos(guestQueue);
  if (event.status !== 'revealed') refreshAtNextEventTime(event, () => { void guestPage(slug); });
}

async function upload(input, queueContext, file = input.files?.[0]) {
  if (!file || !queueContext) return;
  const capturedAt = Date.now();
  input.disabled = true;
  const status = document.querySelector('#upload-status');
  const label = document.querySelector('label[for="camera-file"]');
  if (label) label.textContent = 'Preparing your photo…';
  status.textContent = 'Preparing your photo…';
  status.focus({ preventScroll: true });
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const canvasContext = canvas.getContext('2d');
    if (!canvasContext) {
      bitmap.close();
      throw new Error('Your browser could not prepare that photo.');
    }
    canvasContext.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const teaserCanvas = document.createElement('canvas');
    const teaserScale = Math.min(1, 32 / Math.max(canvas.width, canvas.height));
    teaserCanvas.width = Math.max(1, Math.round(canvas.width * teaserScale));
    teaserCanvas.height = Math.max(1, Math.round(canvas.height * teaserScale));
    const teaserContext = teaserCanvas.getContext('2d');
    if (teaserContext) {
      teaserContext.filter = 'blur(3px)';
      teaserContext.drawImage(canvas, 0, 0, teaserCanvas.width, teaserCanvas.height);
    }
    bitmap.close();
    const compressed = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    const teaserBlob = teaserContext
      ? await new Promise((resolve) => teaserCanvas.toBlob(resolve, 'image/jpeg', 0.55))
      : null;
    teaserCanvas.width = 0;
    teaserCanvas.height = 0;
    if (!compressed) throw new Error('Your browser could not prepare that photo.');
    const queued = { id: crypto.randomUUID(), slug: queueContext.slug, blob: compressed, teaserBlob, createdAt: capturedAt };
    await writeQueuedPhoto(queued);
    queueContext.pending.push(queued);
    input.value = '';
    input.disabled = false;
    if (label) label.innerHTML = `Take another photo ${icon('camera')}`;
    updateGuestQueueUi(queueContext);
    queueStatus('Photo saved on this device. Uploading while this page is open…');
    void uploadQueuedPhotos(queueContext);
  } catch (error) {
    status.textContent = error.message;
    input.disabled = false;
    input.value = '';
    if (label) label.innerHTML = `Try another photo ${icon('camera')}`;
  }
}

window.addEventListener('online', () => {
  if (guestQueue && !guestQueue.blocked) void uploadQueuedPhotos(guestQueue);
});

async function hostPage(slug) {
  topNote.textContent = 'Host album';
  let data;
  try {
    data = await request(`/api/host/events/${encodeURIComponent(slug)}`);
  } catch (error) {
    app.innerHTML = `<section class="error-card"><p class="eyebrow">Host album</p><h1>Not quite in focus.</h1><p>${escape(error.message)}</p><a class="button secondary" href="https://withgatherly.com">Back to Gatherly</a></section>`;
    return;
  }
  renderHost(data);
}

function renderHost(data) {
  const { event, guestUrl, stats, photos } = data;
  const poster = data.poster ?? { design: '', eventTitle: event.title, occasion: '', background: '#f5f2e9', ink: '#17261f', accent: '#b47750' };
  const designName = poster.design.split('-').filter(Boolean).map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');
  const collecting = event.status === 'collecting';
  const revealed = event.status === 'revealed';
  const cameraWindowLocked = event.status === 'closed' || Boolean(event.opensAt && Date.now() >= new Date(event.opensAt).getTime());
  app.innerHTML = `
    <header class="event-head">
      <div><a class="button secondary return-to-gatherly" href="${escape(event.returnUrl)}">${icon('left')} Back to invitation</a><p class="eyebrow">Your Gatherly Moments album</p><h1>${escape(event.title)}</h1><p class="lede">${escape(dateText(event.startsAt))}</p></div>
      <div class="camera-stats"><strong>${escape(stats.photos)}</strong><span>${escape(stats.guests)} ${stats.guests === 1 ? 'guest' : 'guests'} shared</span></div>
    </header>
    <div class="host-tools">
      <section class="host-panel">
        <span class="host-status">${revealed ? 'Album revealed' : event.manualRevealPaused ? 'Album hidden' : event.status === 'scheduled' ? 'Starts soon' : collecting ? 'Camera open' : 'Camera closed'}</span>
        <h2>${revealed ? 'Your album is out in the world.' : 'The album is yours to open.'}</h2>
        <p>${revealed ? 'Guests can see the album now. Hide it any time to review or remove photos again.' : event.manualRevealPaused ? 'The album is hidden from guests. Reveal it again whenever you are ready.' : event.status === 'scheduled' ? `The camera opens ${escape(dateTimeText(event.opensAt))}. Set the shot limit and print table cards before the event.` : collecting && event.revealAt ? 'Photos stay private while the camera is open. You can close it early if the room is done.' : 'Review the photos below and remove anything you do not want to share before the album is revealed.'}</p>
        <label for="shot-limit">Shots per guest</label>
        <select id="shot-limit" ${collecting || event.status === 'scheduled' ? '' : 'disabled'}>
          ${[3, 5, 8, 10].map((limit) => `<option value="${limit}" ${event.shotLimit === limit ? 'selected' : ''}>${limit} shots</option>`).join('')}
        </select>
        <div class="schedule-settings">
          <h3>Event timing</h3>
          <p>Set when guests can shoot and when everyone sees the album.</p>
          ${scheduleTimeField('camera-opens', 'Camera opens', event.opensAt, revealed || cameraWindowLocked)}
          ${scheduleTimeField('camera-closes', 'Camera closes', event.closesAt, revealed || cameraWindowLocked)}
          ${scheduleTimeField('album-reveals', 'Album reveals to everyone', event.revealAt, revealed)}
          <div class="schedule-actions"><button class="button secondary" type="button" id="save-schedule" ${revealed ? 'disabled' : ''}>Save timing</button><button class="text-button" type="button" id="clear-schedule" ${revealed ? 'disabled' : ''}>Use manual controls</button></div>
          ${cameraWindowLocked && !revealed ? '<p class="schedule-lock-note">The camera window has started or closed, so its opening and closing times are fixed. You can still change the reveal time or switch to manual controls.</p>' : ''}
          <p class="schedule-help">Queued photos taken during the camera window can upload until the reveal. Any still waiting when the album opens stay on that guest’s device. Times use your device’s timezone.</p>
        </div>
        <div class="host-actions">
          <button class="button secondary" type="button" data-copy-link>${icon('link')} Copy guest link</button>
          ${collecting ? '<button class="button secondary" type="button" id="close-camera">Close camera</button>' : ''}
          <label class="album-visibility-toggle" for="toggle-album-reveal"><input id="toggle-album-reveal" type="checkbox" role="switch" ${revealed ? 'checked' : ''}><span class="album-toggle-track" aria-hidden="true"><span></span></span><span id="album-visibility-label">${revealed ? 'Album visible to guests' : 'Album private'}</span></label>
        </div>
        <p class="status-line" id="host-status-line" role="status">${revealed ? 'Photos are visible to guests now. Use “Hide album from guests” to make it private again.' : event.manualRevealPaused ? 'Album hidden from guests. Reveal it again whenever you are ready.' : event.status === 'scheduled' ? `Camera opens ${escape(dateTimeText(event.opensAt))}.` : collecting ? event.closesAt ? `Camera closes ${escape(dateTimeText(event.closesAt))}; album reveals ${escape(dateTimeText(event.revealAt))}.` : 'Guests can keep adding photos until you close the camera.' : event.revealAt ? `Camera closed. Album reveals ${escape(dateTimeText(event.revealAt))}.` : 'No new photos can be added.'}</p>
        <label class="sr-only" for="guest-url">Guest camera link</label>
        <input class="guest-url" id="guest-url" value="${escape(guestUrl)}" readonly>
      </section>
      <aside class="qr-panel"><img src="/api/host/events/${escape(event.slug)}/qr.svg" alt="QR code for the guest camera"><p>Share this QR or print the event poster below.</p></aside>
    </div>
    <section class="poster-workspace" aria-labelledby="poster-title">
      <div class="poster-workspace-head"><p class="eyebrow">Ready for the room</p><h2 id="poster-title">Your camera poster</h2><p>Guests can scan this QR code to add photos to your event album.</p>
        <div class="poster-controls"><label for="poster-layout">Print layout</label><select id="poster-layout"><option value="poster">One poster</option><option value="cards">Four table cards · A4</option></select><label for="poster-size">Print size</label><select id="poster-size"><option value="a4">A4 · 210 × 297 mm</option><option value="letter">US Letter · 8.5 × 11 in</option><option value="5x7">5 × 7 in</option></select><label class="poster-design-choice"><input id="poster-use-design" type="checkbox" checked><span>Use invitation card design</span></label><span id="poster-theme-note" aria-live="polite">${designName ? `Styled for ${escape(designName)}` : 'Styled for your invitation'}</span><button class="button" id="print-poster" type="button">Print poster</button></div>
      </div>
      ${posterDesignMarkup(event, poster)}
      <div class="table-card-sheet" aria-hidden="true">${Array.from({ length: 4 }, () => posterDesignMarkup(event, poster, 'table-card')).join('')}</div>
    </section>
    <section>
      <div class="album-heading"><h2 id="photos-heading" tabindex="-1">${revealed ? 'Revealed photos' : 'Private preview'}</h2><span>${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}</span></div>
      ${photoGrid(photos, `<div class="notice empty-album"><p>No photos yet. Share the QR code or guest link to start collecting.</p><button class="button secondary" type="button" data-copy-link>Copy guest link</button></div>`)}
    </section>`;
  if (photos.length) {
    app.insertAdjacentHTML('beforeend', photoViewer());
    bindPhotoViewer(photos, !revealed, event.slug);
  }
  document.querySelectorAll('[data-copy-link]').forEach((button) => button.addEventListener('click', async () => {
    const field = document.querySelector('#guest-url');
    try {
      await navigator.clipboard.writeText(guestUrl);
      document.querySelector('#host-status-line').textContent = 'Guest link copied.';
    } catch {
      field.focus();
      field.select();
      document.querySelector('#host-status-line').textContent = 'Select and copy the guest link above.';
    }
  }));
  const posterPreview = document.querySelector('.poster-preview');
  const sizePicker = document.querySelector('#poster-size');
  const layoutPicker = document.querySelector('#poster-layout');
  const designToggle = document.querySelector('#poster-use-design');
  const themeNote = document.querySelector('#poster-theme-note');
  const themeStylesheet = document.querySelector('#poster-theme-stylesheet');
  const posterCssUrl = () => {
    if (!themeStylesheet) return;
    const size = layoutPicker?.value === 'cards' ? 'a4' : sizePicker?.value ?? 'a4';
    const layout = layoutPicker?.value === 'cards' ? 'cards' : 'poster';
    themeStylesheet.href = `/api/host/events/${encodeURIComponent(data.event.slug)}/poster-theme.css?size=${encodeURIComponent(size)}&layout=${layout}`;
  };
  const applyPosterTheme = () => {
    if (!designToggle || !posterPreview || !themeNote) return;
    document.querySelectorAll('.poster-preview').forEach((preview) => {
      preview.classList.toggle('use-card-design', designToggle.checked);
    });
    posterCssUrl();
    themeNote.textContent = designToggle.checked
      ? `${designName ? `Using ${designName}` : 'Using invitation'} card background`
      : 'Using Gatherly Moments background';
  };
  designToggle?.addEventListener('input', applyPosterTheme);
  designToggle?.addEventListener('change', applyPosterTheme);
  applyPosterTheme();
  const setPosterSize = (size) => {
    posterPreview.dataset.size = size;
    posterCssUrl();
  };
  sizePicker?.addEventListener('change', () => setPosterSize(sizePicker.value));
  const applyPrintLayout = () => {
    const cards = layoutPicker?.value === 'cards';
    document.body.dataset.printLayout = cards ? 'cards' : 'poster';
    if (sizePicker) sizePicker.disabled = cards;
    const printButton = document.querySelector('#print-poster');
    if (printButton) printButton.textContent = cards ? 'Print table cards' : 'Print poster';
    posterCssUrl();
  };
  layoutPicker?.addEventListener('change', applyPrintLayout);
  applyPrintLayout();
  document.querySelector('#print-poster')?.addEventListener('click', () => window.print());
  window.addEventListener('afterprint', () => { delete document.body.dataset.printLayout; });
  document.querySelector('#shot-limit')?.addEventListener('change', async (event) => {
    const status = document.querySelector('#host-status-line');
    try {
      await request(`/api/host/events/${encodeURIComponent(data.event.slug)}`, {
        method: 'PATCH',
        body: JSON.stringify({ shotLimit: Number(event.target.value) }),
      });
      status.textContent = 'Shot limit updated for this event.';
    } catch (error) {
      status.textContent = error.message;
      event.target.value = String(data.event.shotLimit);
    }
  });
  document.querySelector('#close-camera')?.addEventListener('click', async () => {
    if (!await confirmInApp({ title: 'Close the camera?', message: 'Guests will not be able to add more photos.', confirmLabel: 'Close camera', danger: true })) return;
    await hostAction(`/api/host/events/${encodeURIComponent(event.slug)}/close`, 'Camera closed.');
  });
  const saveSchedule = async (values, focusId) => {
    const status = document.querySelector('#host-status-line');
    try {
      const payload = Object.fromEntries(Object.entries(values).map(([key, id]) => {
        const value = document.querySelector(`#${id}`)?.value ?? '';
        return [key, value ? new Date(value).toISOString() : null];
      }));
      await request(`/api/host/events/${encodeURIComponent(event.slug)}/settings`, { method: 'PATCH', body: JSON.stringify(payload) });
      await refreshHostAtPosition(event.slug, focusId);
    } catch (error) {
      status.textContent = error.message;
    }
  };
  document.querySelector('#save-schedule')?.addEventListener('click', () => saveSchedule({ opensAt: 'camera-opens', closesAt: 'camera-closes', revealAt: 'album-reveals' }, 'save-schedule'));
  document.querySelector('#clear-schedule')?.addEventListener('click', () => {
    ['camera-opens', 'camera-closes', 'album-reveals'].forEach((id) => {
      const input = document.querySelector(`#${id}`);
      input.value = '';
      input.dispatchEvent(new Event('change'));
    });
    void saveSchedule({ opensAt: 'camera-opens', closesAt: 'camera-closes', revealAt: 'album-reveals' }, 'clear-schedule');
  });
  document.querySelector('#toggle-album-reveal')?.addEventListener('change', async (change) => {
    const toggle = change.currentTarget;
    const show = toggle.checked;
    const confirmed = await confirmInApp({
      title: show ? 'Reveal the album?' : 'Hide the album?',
      message: show ? 'Everyone with the guest link will be able to see the photos.' : 'Guests will no longer be able to see the photos. You can reveal the album again whenever you are ready.',
      confirmLabel: show ? 'Reveal album' : 'Hide album',
      danger: !show,
    });
    if (!confirmed) {
      toggle.checked = !show;
      return;
    }
    toggle.disabled = true;
    const completed = await hostAction(`/api/host/events/${encodeURIComponent(event.slug)}/${show ? 'reveal' : 'unreveal'}`, show ? 'The album is now visible to guests.' : 'The album is hidden from guests.');
    if (!completed) {
      toggle.checked = !show;
      toggle.disabled = false;
    }
  });
  if (event.status !== 'revealed') refreshAtNextEventTime(event, () => { void hostPage(event.slug); });
}

async function hostAction(path, message) {
  const status = document.querySelector('#host-status-line');
  try {
    await request(path, { method: 'POST' });
    status.textContent = message;
    const slug = hostMatch?.[1];
    if (slug) await refreshHostAtPosition(slug, path.includes('/close') ? 'photos-heading' : 'toggle-album-reveal');
    return true;
  } catch (error) {
    status.textContent = error.message;
    return false;
  }
}

if (eventMatch) void guestPage(eventMatch[1]);
else if (hostMatch) void hostPage(hostMatch[1]);
else landing();
