const app = document.querySelector('#app');
const topNote = document.querySelector('#top-note');
const eventMatch = location.pathname.match(/^\/event\/([A-Za-z0-9_-]{20,32})$/);
const hostMatch = location.pathname.match(/^\/host\/([A-Za-z0-9_-]{20,32})$/);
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

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...options.headers },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'That request did not work. Try again.');
  return body;
}

function landing() {
  topNote.textContent = 'A little more of the day';
  app.innerHTML = `
    <section class="landing">
      <div class="landing-copy">
        <p class="eyebrow">Gatherly, from another angle</p>
        <h1>The day, as <em>everyone</em> saw it.</h1>
        <p class="lede">A shared camera for the little moments happening around the room. Guests scan one QR, take a few photos, and the album stays private until you open it.</p>
        <div class="landing-actions">
          <a class="button" href="https://withgatherly.com">Make an invitation <span aria-hidden="true">↗</span></a>
          <a class="button secondary" href="https://withgatherly.com/#how">See Gatherly</a>
        </div>
        <p class="landing-footnote">No app download for guests. No public album until you say so.</p>
      </div>
      <div class="camera-art" role="img" aria-label="A minimal illustration of a camera and printed photo cards">
        <span class="camera-flash" aria-hidden="true"></span>
        <span class="camera-mark"></span>
      </div>
    </section>
    <section class="steps" aria-label="How the shared camera works">
      <article class="step"><span class="step-number">01</span><h3>Connect your event</h3><p>Open Moments from a Gatherly invitation to make its private camera.</p></article>
      <article class="step"><span class="step-number">02</span><h3>Let the room in</h3><p>Put the QR on a table or share the link. Guests use the camera already in their phone.</p></article>
      <article class="step"><span class="step-number">03</span><h3>Open the album</h3><p>Review and remove photos first. The album stays sealed until you reveal it.</p></article>
    </section>`;
}

function photoGrid(photos, host) {
  if (!photos.length) return '<p class="notice">No photos yet. The best ones usually arrive between the planned moments.</p>';
  return `<div class="photo-grid">${photos.map((photo) => `
    <figure class="photo-frame">
      <img src="${escape(photo.url)}" loading="lazy" alt="Photo from the event">
      ${host ? `<button class="remove-photo" type="button" data-remove="${escape(photo.id)}" aria-label="Remove this photo">Remove</button>` : ''}
      ${host ? `<figcaption class="guest-id">Guest ${escape(photo.guestId)}</figcaption>` : ''}
    </figure>`).join('')}</div>`;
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
  const { event, shotLimit, shotsUsed, remaining, photos } = data;
  const isCollecting = event.status === 'collecting';
  const message = event.status === 'revealed'
    ? 'The host opened the album. Take a look at the day from around the room.'
    : event.status === 'closed'
      ? 'The camera is closed. The host is looking through the photos.'
      : 'Take a photo of what caught your eye. Each shot is saved as-is, with no retakes.';
  app.innerHTML = `
    <header class="event-head">
      <div><p class="eyebrow">A shared camera for</p><h1>${escape(event.title)}</h1><p class="lede">${escape(dateText(event.startsAt))}</p></div>
      <div class="camera-stats"><strong>${escape(shotsUsed)}<span aria-hidden="true">/</span>${escape(shotLimit)}</strong><span>shots used on this device</span></div>
    </header>
    <section class="event-intro">
      <h2>${event.status === 'revealed' ? 'The album is open.' : 'Find a moment worth keeping.'}</h2>
      <p class="lede">${escape(message)}</p>
    </section>
    ${isCollecting && remaining > 0 ? `
      <section class="capture-card">
        <span class="capture-icon" aria-hidden="true">◎</span>
        <h3>Make one count.</h3>
        <p>${escape(remaining)} ${remaining === 1 ? 'shot' : 'shots'} left on this device. Your photo goes straight to the host’s private album.</p>
        <label for="camera-file">Take a photo <span aria-hidden="true">↗</span></label>
        <input id="camera-file" type="file" accept="image/*" capture="environment">
        <p class="capture-help">One shot at a time · No retakes · Photos are resized before upload</p>
        <p class="status-line" id="upload-status" role="status"></p>
      </section>` : ''}
    ${isCollecting && remaining === 0 ? '<p class="notice">You have used all your shots. Thanks for being part of the day.</p>' : ''}
    ${event.status !== 'revealed' ? '<p class="notice">The host reviews every photo. Nothing is visible to other guests until the album is revealed.</p>' : `
      <section class="public-album"><div class="album-heading"><h2>All around the room</h2><span>${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}</span></div>${photoGrid(photos, false)}</section>`}
    <p class="status-line" id="page-status" role="status"></p>`;
  const input = document.querySelector('#camera-file');
  if (input) input.addEventListener('change', () => upload(slug, input));
}

async function upload(slug, input) {
  const file = input.files?.[0];
  if (!file) return;
  input.disabled = true;
  const status = document.querySelector('#upload-status');
  const label = document.querySelector('label[for="camera-file"]');
  if (label) label.textContent = 'Saving your photo…';
  status.textContent = 'Sending one shot to the host’s sealed album…';
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not prepare that photo.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const compressed = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84));
    if (!compressed) throw new Error('Your browser could not prepare that photo.');
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read that photo. Try another one.'));
      reader.readAsDataURL(compressed);
    });
    await request(`/api/events/${encodeURIComponent(slug)}/photos`, {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    });
    await guestPage(slug);
    const pageStatus = document.querySelector('#page-status');
    if (pageStatus) pageStatus.textContent = 'Saved. That moment is now in the host’s album.';
  } catch (error) {
    status.textContent = error.message;
    input.disabled = false;
    if (label) label.textContent = 'Try another photo';
  }
}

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
  app.innerHTML = `
    <header class="event-head">
      <div><p class="eyebrow">Your Gatherly Moments album</p><h1>${escape(event.title)}</h1><p class="lede">${escape(dateText(event.startsAt))}</p></div>
      <div class="camera-stats"><strong>${escape(stats.photos)}</strong><span>${escape(stats.guests)} ${stats.guests === 1 ? 'guest' : 'guests'} shared</span></div>
    </header>
    <div class="host-tools">
      <section class="host-panel">
        <span class="host-status">${revealed ? 'Album revealed' : collecting ? 'Camera open' : 'Camera closed'}</span>
        <h2>${revealed ? 'Your album is out in the world.' : 'The album is yours to open.'}</h2>
        <p>${revealed ? 'Guests with the event link can now see the photos. The album can no longer be changed.' : 'Review the photos below, remove anything you do not want to share, then reveal the album when you are ready.'}</p>
        <label for="shot-limit">Shots per guest</label>
        <select id="shot-limit" ${collecting ? '' : 'disabled'}>
          ${[3, 5, 8, 10].map((limit) => `<option value="${limit}" ${event.shotLimit === limit ? 'selected' : ''}>${limit} shots</option>`).join('')}
        </select>
        <div class="host-actions">
          <button class="button secondary" type="button" id="copy-link">Copy guest link</button>
          ${collecting ? '<button class="button secondary" type="button" id="close-camera">Close camera</button>' : ''}
          ${!revealed ? '<button class="button" type="button" id="reveal-album">Reveal album</button>' : ''}
        </div>
        <p class="status-line" id="host-status-line" role="status">${collecting ? 'Guests can keep adding photos until you close the camera.' : revealed ? 'Photos are visible to guests now.' : 'No new photos can be added.'}</p>
        <label class="sr-only" for="guest-url">Guest camera link</label>
        <input class="guest-url" id="guest-url" value="${escape(guestUrl)}" readonly>
      </section>
      <aside class="qr-panel"><img src="/api/host/events/${escape(event.slug)}/qr.svg" alt="QR code for the guest camera"><p>Share this QR or print the event poster below.</p></aside>
    </div>
    <section class="poster-workspace" aria-labelledby="poster-title">
      <div class="poster-workspace-head"><p class="eyebrow">Ready for the room</p><h2 id="poster-title">Your camera poster</h2><p>Guests can scan this QR code to add photos to your event album.</p>
        <div class="poster-controls"><label for="poster-size">Print size</label><select id="poster-size"><option value="a4">A4 · 210 × 297 mm</option><option value="letter">US Letter · 8.5 × 11 in</option><option value="5x7">5 × 7 in</option></select><label class="poster-design-choice"><input id="poster-use-design" type="checkbox" checked><span>Use invitation card design</span></label><span id="poster-theme-note" aria-live="polite">${designName ? `Styled for ${escape(designName)}` : 'Styled for your invitation'}</span><button class="button" id="print-poster" type="button">Print poster</button></div>
      </div>
      <article class="poster-preview" data-size="a4" data-card-paper="${escape(poster.background)}" data-card-ink="${escape(poster.ink)}" data-card-accent="${escape(poster.accent)}" style="--poster-paper:${escape(poster.background)};--poster-ink:${escape(poster.ink)};--poster-accent:${escape(poster.accent)}">
        <div class="poster-inner">
          <span class="poster-kicker">${escape(poster.occasion || 'GATHERLY MOMENTS')}</span>
          <div class="poster-rule"></div>
          <h1>${escape(poster.eventTitle || event.title)}</h1>
          <p class="poster-date">${escape(dateText(event.startsAt))}</p>
          <p class="poster-invite">Be part of the story.<br>Share the moments as they happen.</p>
          <div class="poster-qr"><img src="/api/host/events/${escape(event.slug)}/qr.svg" alt="Scan to open the event camera"></div>
          <p class="poster-scan">SCAN TO ADD YOUR PHOTOS</p>
          <span class="poster-wordmark">Gatherly <i>Moments</i></span>
        </div>
      </article>
    </section>
    <section>
      <div class="album-heading"><h2>${revealed ? 'Revealed photos' : 'Private preview'}</h2><span>${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}</span></div>
      ${photoGrid(photos, !revealed)}
    </section>`;

  document.querySelector('#copy-link')?.addEventListener('click', async () => {
    const field = document.querySelector('#guest-url');
    try {
      await navigator.clipboard.writeText(guestUrl);
      document.querySelector('#host-status-line').textContent = 'Guest link copied.';
    } catch {
      field.focus();
      field.select();
      document.querySelector('#host-status-line').textContent = 'Select and copy the guest link above.';
    }
  });
  const posterPreview = document.querySelector('.poster-preview');
  const sizePicker = document.querySelector('#poster-size');
  const designToggle = document.querySelector('#poster-use-design');
  const themeNote = document.querySelector('#poster-theme-note');
  const applyPosterTheme = () => {
    if (!designToggle || !posterPreview || !themeNote) return;
    const palette = designToggle.checked
      ? { paper: posterPreview.dataset.cardPaper, ink: posterPreview.dataset.cardInk, accent: posterPreview.dataset.cardAccent }
      : { paper: '#fffefa', ink: '#17261f', accent: '#355545' };
    posterPreview.style.setProperty('--poster-paper', palette.paper);
    posterPreview.style.setProperty('--poster-ink', palette.ink);
    posterPreview.style.setProperty('--poster-accent', palette.accent);
    themeNote.textContent = designToggle.checked
      ? `${designName ? `Using ${designName}` : 'Using invitation'} card colors`
      : 'Using Gatherly Moments colors';
  };
  designToggle?.addEventListener('input', applyPosterTheme);
  designToggle?.addEventListener('change', applyPosterTheme);
  applyPosterTheme();
  const printPage = document.querySelector('#poster-page-size') ?? document.createElement('style');
  printPage.id = 'poster-page-size';
  document.head.append(printPage);
  const setPosterSize = (size) => {
    const dimensions = { a4: '210mm 297mm', letter: '8.5in 11in', '5x7': '5in 7in' };
    posterPreview.dataset.size = size;
    printPage.textContent = `@page { size: ${dimensions[size] ?? dimensions.a4}; margin: 0; }`;
  };
  sizePicker?.addEventListener('change', () => setPosterSize(sizePicker.value));
  document.querySelector('#print-poster')?.addEventListener('click', () => window.print());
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
    if (!confirm('Close the camera? Guests will not be able to add more photos.')) return;
    await hostAction(`/api/host/events/${encodeURIComponent(event.slug)}/close`, 'Camera closed.');
  });
  document.querySelector('#reveal-album')?.addEventListener('click', async () => {
    if (!confirm('Reveal the album to everyone who has the guest link? This cannot be undone.')) return;
    await hostAction(`/api/host/events/${encodeURIComponent(event.slug)}/reveal`, 'The album is now visible to guests.');
  });
  document.querySelectorAll('[data-remove]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!confirm('Remove this photo from the album? The guest will not get the shot back.')) return;
      try {
        await request(`/api/host/photos/${encodeURIComponent(button.dataset.remove)}`, { method: 'DELETE' });
        await hostPage(event.slug);
      } catch (error) {
        document.querySelector('#host-status-line').textContent = error.message;
      }
    });
  });
}

async function hostAction(path, message) {
  const status = document.querySelector('#host-status-line');
  try {
    await request(path, { method: 'POST' });
    status.textContent = message;
    const slug = hostMatch?.[1];
    if (slug) await hostPage(slug);
  } catch (error) {
    status.textContent = error.message;
  }
}

if (eventMatch) void guestPage(eventMatch[1]);
else if (hostMatch) void hostPage(hostMatch[1]);
else landing();
