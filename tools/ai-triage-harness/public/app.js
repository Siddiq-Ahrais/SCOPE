const MAX_BYTES = 100 * 1024 * 1024;
const MAX_PHOTOS = 5;

const form = document.getElementById('upload-form');
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
const preview = document.getElementById('preview');
const previewGrid = document.getElementById('preview-grid');
const fileSummary = document.getElementById('file-summary');
const clearBtn = document.getElementById('clear-btn');
const kategoriSelect = document.getElementById('kategori');
const analyzeBtn = document.getElementById('analyze-btn');
const btnLabel = analyzeBtn.querySelector('.btn-label');
const spinner = analyzeBtn.querySelector('.spinner');
const errorMsg = document.getElementById('error-msg');
const result = document.getElementById('result');
const resultBody = document.getElementById('result-body');
const resultMeta = document.getElementById('result-meta');
const resultTitle = document.getElementById('result-title');
const SEVERITY_CLASS = { Ringan: 'sev-low', Sedang: 'sev-medium', Berat: 'sev-high' };

let selectedFiles = [];
let objectUrls = [];

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes;
  let unit = -1;
  do {
    value /= 1024;
    unit += 1;
  } while (value >= 1024 && unit < units.length - 1);
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

function showError(message) {
  errorMsg.textContent = message;
  errorMsg.classList.remove('hidden');
}

function clearError() {
  errorMsg.textContent = '';
  errorMsg.classList.add('hidden');
}

function revokeUrls() {
  for (const url of objectUrls) URL.revokeObjectURL(url);
  objectUrls = [];
}

function clearOverlays() {
  previewGrid.querySelectorAll('.det-overlay').forEach((overlay) => {
    overlay.innerHTML = '';
  });
}

function setLoading(isLoading) {
  analyzeBtn.disabled = isLoading || selectedFiles.length === 0;
  btnLabel.textContent = isLoading ? 'Analyzing…' : 'Analyze';
  spinner.classList.toggle('hidden', !isLoading);
  dropzone.classList.toggle('dimmed', isLoading);
  preview.classList.toggle('dimmed', isLoading);
  kategoriSelect.disabled = isLoading;
  clearBtn.disabled = isLoading;
  if (isLoading) {
    clearError();
    result.classList.add('hidden');
  }
}

function renderPreviews() {
  revokeUrls();
  clearOverlays();
  previewGrid.innerHTML = '';

  selectedFiles.forEach((file, index) => {
    const url = URL.createObjectURL(file);
    objectUrls.push(url);

    const card = document.createElement('div');
    card.className = 'photo-card';
    card.dataset.index = String(index);
    card.innerHTML = `
      <div class="photo-frame">
        <img src="${url}" alt="Photo ${index + 1} preview" />
        <div class="det-overlay"></div>
      </div>
      <div class="photo-caption">
        <span class="photo-label">Foto #${index + 1} · ${index === 0 ? 'wide shot' : 'damage detail'}</span>
        <span class="photo-size">${formatBytes(file.size)}</span>
        <button type="button" class="link-btn" data-remove="${index}">Remove</button>
      </div>
    `;
    previewGrid.appendChild(card);
  });

  if (selectedFiles.length) {
    preview.classList.remove('hidden');
    dropzone.classList.add('hidden');
    const total = selectedFiles.reduce((sum, file) => sum + file.size, 0);
    fileSummary.textContent = `${selectedFiles.length} photo${selectedFiles.length > 1 ? 's' : ''} · ${formatBytes(total)}`;
  } else {
    preview.classList.add('hidden');
    dropzone.classList.remove('hidden');
    fileSummary.textContent = '';
  }

  analyzeBtn.disabled = selectedFiles.length === 0;
}

function resetSelection() {
  selectedFiles = [];
  fileInput.value = '';
  revokeUrls();
  previewGrid.innerHTML = '';
  preview.classList.add('hidden');
  dropzone.classList.remove('hidden');
  fileSummary.textContent = '';
  kategoriSelect.value = '';
  analyzeBtn.disabled = true;
  clearError();
  result.classList.add('hidden');
}

function addFiles(fileList) {
  clearError();
  const incoming = Array.from(fileList || []);
  if (!incoming.length) return;

  for (const file of incoming) {
    if (!file.type.startsWith('image/')) {
      showError('Only image files are supported.');
      continue;
    }
    if (file.size > MAX_BYTES) {
      showError(`${file.name} is larger than 100 MB.`);
      continue;
    }
    if (selectedFiles.length >= MAX_PHOTOS) {
      showError(`You can analyze up to ${MAX_PHOTOS} photos at a time.`);
      break;
    }
    selectedFiles.push(file);
  }

  result.classList.add('hidden');
  renderPreviews();
}

function removeFile(index) {
  selectedFiles.splice(index, 1);
  renderPreviews();
  if (!selectedFiles.length) {
    fileInput.value = '';
    clearError();
  }
}

function drawDetections(detections) {
  for (const detection of detections) {
    const card = previewGrid.querySelector(
      `.photo-card[data-index="${detection.photo_index}"]`
    );
    const overlay = card?.querySelector('.det-overlay');
    if (!overlay) continue;

    const box = Array.isArray(detection.box_2d) ? detection.box_2d.map(Number) : [];
    if (box.length !== 4 || box.some((value) => !Number.isFinite(value))) continue;

    const [y1, x1, y2, x2] = box;
    const boxEl = document.createElement('div');
    boxEl.className = 'det-box';
    boxEl.style.top = `${Math.min(y1, y2) / 10}%`;
    boxEl.style.left = `${Math.min(x1, x2) / 10}%`;
    boxEl.style.width = `${Math.abs(x2 - x1) / 10}%`;
    boxEl.style.height = `${Math.abs(y2 - y1) / 10}%`;
    boxEl.title = `${detection.label}: ${detection.hazard_note}`;
    overlay.appendChild(boxEl);

    const point = Array.isArray(detection.point_2d) ? detection.point_2d.map(Number) : [];
    if (point.length === 2 && point.every((value) => Number.isFinite(value))) {
      const pin = document.createElement('div');
      pin.className = 'det-pin';
      pin.style.top = `${point[0] / 10}%`;
      pin.style.left = `${point[1] / 10}%`;
      pin.title = `${detection.label}: ${detection.hazard_note}`;
      overlay.appendChild(pin);
    }
  }
}

function renderResult(data) {
  const meta = data.meta || {};
  const seconds = meta.duration_ms ? `${(meta.duration_ms / 1000).toFixed(1)}s` : '';
  const confidencePct = Math.round((Number(data.confidence_score) || 0) * 100);
  const isFallback = data.ai_status === 'fallback_manual';
  const modelLabel = meta.model
    ? `${meta.model}${meta.fallback_used ? ' (fallback)' : ''}`
    : '';

  result.classList.remove('refused', 'fallback', 'sev-low', 'sev-medium', 'sev-high');
  clearOverlays();

  if (isFallback) {
    result.classList.add('fallback');
    resultTitle.textContent = 'AI unavailable — manual review';
    resultMeta.textContent = [meta.primary_model, seconds].filter(Boolean).join(' · ');
    resultBody.innerHTML = `
      <p class="review-flag">The AI could not complete the triage. Save the report as <code>fallback_manual</code> and continue with manual verification.</p>
      <h3>Hazard summary</h3>
      <p>${escapeHtml(data.hazard_summary || 'No AI analysis available.')}</p>
      ${meta.error ? `<p class="muted">Detail: ${escapeHtml(meta.error)}</p>` : ''}
    `;
  } else {
    result.classList.add(SEVERITY_CLASS[data.severity_label] || 'sev-medium');
    resultTitle.textContent = 'AI triage result';
    resultMeta.textContent = [
      meta.reported_category || 'no category reported',
      modelLabel,
      seconds
    ].filter(Boolean).join(' · ');

    const checklist = (data.inspection_checklist || [])
      .map((item) => `<li>${escapeHtml(item)}</li>`)
      .join('');

    const detections = Array.isArray(data.damage_detections)
      ? data.damage_detections
      : [];
    const detectionsHtml = detections.length
      ? `<ul class="det-list">${detections
          .map(
            (detection) =>
              `<li><strong>Foto #${Number(detection.photo_index) + 1}</strong> — ${escapeHtml(
                detection.label
              )} (severity ${escapeHtml(String(detection.severity_point))}/5): ${escapeHtml(
                detection.hazard_note
              )}</li>`
          )
          .join('')}</ul>`
      : '<p class="muted">No distinct damage points returned.</p>';

    const kValue = data.recommended_k == null ? '—' : `${data.recommended_k}/5`;
    const bValue = data.recommended_b == null ? '—' : `${data.recommended_b}/5`;

    resultBody.innerHTML = `
      <div class="triage-grid">
        <div class="triage-stat">
          <span class="triage-label">Severity</span>
          <span class="triage-value">${escapeHtml(data.severity_label || '—')}</span>
        </div>
        <div class="triage-stat">
          <span class="triage-label">Damage K</span>
          <span class="triage-value">${escapeHtml(kValue)}</span>
        </div>
        <div class="triage-stat">
          <span class="triage-label">Safety B</span>
          <span class="triage-value">${escapeHtml(bValue)}</span>
        </div>
        <div class="triage-stat">
          <span class="triage-label">Confidence</span>
          <span class="triage-value">${confidencePct}%</span>
        </div>
      </div>
      ${
        data.needs_manual_review
          ? '<p class="review-flag">Flagged for manual review by a field officer.</p>'
          : ''
      }
      <h3>Hazard summary</h3>
      <p>${escapeHtml(data.hazard_summary || 'No clear hazards visible.')}</p>
      <h3>Damage points</h3>
      ${detectionsHtml}
      <h3>Field inspection checklist</h3>
      <ul>${checklist || '<li>No checklist items returned.</li>'}</ul>
    `;

    drawDetections(detections);
  }

  result.classList.remove('hidden');
  result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

previewGrid.addEventListener('click', (event) => {
  const button = event.target.closest('[data-remove]');
  if (!button) return;
  removeFile(Number(button.dataset.remove));
});

fileInput.addEventListener('change', () => {
  addFiles(fileInput.files);
  fileInput.value = '';
});

['dragenter', 'dragover'].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add('dragover');
  });
});

['dragleave', 'drop'].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove('dragover');
  });
});

dropzone.addEventListener('drop', (event) => {
  addFiles(event.dataTransfer?.files);
});

dropzone.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    fileInput.click();
  }
});

document.addEventListener('paste', (event) => {
  const items = Array.from(event.clipboardData?.items || []);
  const files = items
    .filter((item) => item.type.startsWith('image/'))
    .map((item) => item.getAsFile())
    .filter(Boolean);
  addFiles(files);
});

clearBtn.addEventListener('click', resetSelection);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!selectedFiles.length) return;

  setLoading(true);
  const body = new FormData();
  selectedFiles.forEach((file) => body.append('media', file));
  if (kategoriSelect.value) body.append('kategori', kategoriSelect.value);

  try {
    const response = await fetch('/api/analyze', { method: 'POST', body });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 422 && data.code === 'PRIVACY_REJECTED') {
        const indices = (data.flagged_photo_indices || [])
          .map((index) => `#${Number(index) + 1}`)
          .join(', ');
        throw new Error(
          `${data.error || 'Identifiable face detected.'}${indices ? ` (Foto ${indices})` : ''}`
        );
      }
      throw new Error(data.error || `Request failed with status ${response.status}.`);
    }

    renderResult(data);
  } catch (err) {
    showError(err.message || 'Something went wrong. Please try again.');
  } finally {
    setLoading(false);
  }
});

window.addEventListener('dragover', (event) => event.preventDefault());
window.addEventListener('drop', (event) => event.preventDefault());
