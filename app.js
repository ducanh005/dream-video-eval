const CLASS_KEYS = ["publish_ready", "needs_polish", "reject"];
const CLASS_LABELS = {
  publish_ready: "Đăng được",
  needs_polish: "Sửa nhẹ",
  reject: "Loại hẳn",
};

function pillClass(verdict) {
  if (verdict === "publish_ready") return "pill pill-pass";
  if (verdict === "needs_polish") return "pill pill-warn";
  return "pill pill-fail";
}

function pillClassFromLabel(label) {
  if (label.includes("Đăng được")) return "pill pill-pass";
  if (label.includes("Sửa") || label.includes("sửa")) return "pill pill-warn";
  return "pill pill-fail";
}

function formatAudioLabel(l1) {
  if (l1.audioStatus === "missing") return "Im tiếng (0/15đ)";
  if (l1.meanVolumeDb === null || l1.meanVolumeDb === undefined) return "Có tiếng";
  return `${l1.meanVolumeDb} dB (${l1.audioScore}/15đ)`;
}

function buildSafezoneOverlayDom() {
  const overlay = document.createElement("div");
  overlay.className = "tiktok-overlay";
  overlay.setAttribute("aria-hidden", "true");
  overlay.innerHTML = `
    <div class="sz-zone sz-top">15% trên · Theo dõi / Tìm kiếm</div>
    <div class="sz-zone sz-right">♥<br>💬<br>🔖<br>↗</div>
    <div class="sz-zone sz-bottom">26% dưới · Tên kênh &amp; Caption</div>
  `;
  return overlay;
}

function makeVideoPlayer(videoSrc, posterSrc, id) {
  const wrap = document.createElement("div");
  wrap.className = "video-frame";
  wrap.dataset.videoId = id;

  const video = document.createElement("video");
  video.controls = true;
  video.preload = "metadata";
  video.playsInline = true;
  video.poster = posterSrc;
  video.src = videoSrc;

  wrap.appendChild(video);
  wrap.appendChild(buildSafezoneOverlayDom());
  return wrap;
}

function renderConfusionMatrices(data) {
  const root = document.getElementById("confusion-matrices");
  const specs = [
    {
      title: "Máy chấm v1 (chỉ 6 khung hình thô)",
      sub: `Khớp nhị phân: ${data.validation.v1VsHuman.binaryPublishAgreementPct}% · Lọt lưới hỏng: ${data.validation.v1VsHuman.falsePassNonRejectRatePct}%`,
      matrix: data.validation.v1VsHuman.confusionMatrix,
    },
    {
      title: "Máy chấm v2 (thêm ảnh kẻ vạch 15% / 26% / 16%)",
      sub: `Khớp nhị phân: ${data.validation.v2VsHuman.binaryPublishAgreementPct}% · Lọt lưới hỏng: ${data.validation.v2VsHuman.falsePassNonRejectRatePct}%`,
      matrix: data.validation.v2VsHuman.confusionMatrix,
    },
  ];

  root.innerHTML = specs
    .map((spec) => {
      const rowsHtml = CLASS_KEYS.map((hk) => {
        const cells = CLASS_KEYS.map((mk) => {
          const val = spec.matrix[hk][mk];
          let cls = "";
          if (hk === mk) cls = "cell-diag";
          else if (hk === "reject" && mk !== "reject" && val > 0) cls = "cell-falsepass";
          else if (hk === "needs_polish" && mk === "reject" && val > 0) cls = "cell-strict";
          return `<td class="${cls}">${val}</td>`;
        }).join("");
        return `<tr><th>Người: ${CLASS_LABELS[hk]}</th>${cells}</tr>`;
      }).join("");

      return `
        <div class="matrix-card">
          <h4>${spec.title}</h4>
          <p class="matrix-sub">${spec.sub}</p>
          <div class="table-wrap">
            <table class="matrix-table">
              <thead>
                <tr>
                  <th>Mắt người \\ Máy chấm</th>
                  <th>Máy: Đăng được</th>
                  <th>Máy: Sửa nhẹ</th>
                  <th>Máy: Loại hẳn</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderValidationTable(videos) {
  const tbody = document.getElementById("validation-tbody");
  tbody.innerHTML = videos
    .map((v) => {
      const audio = v.layer1.audioStatus === "missing" ? "Im tiếng" : `${v.layer1.meanVolumeDb} dB`;
      const v1Fail = v.machineV1.failedGateLabels.length ? ` (trượt: ${v.machineV1.failedGateLabels.join(", ")})` : "";
      const v2Fail = v.machineV2.failedGateLabels.length ? ` (trượt: ${v.machineV2.failedGateLabels.join(", ")})` : "";
      return `
        <tr>
          <td><code>${v.id}</code></td>
          <td>${v.layer1.width}×${v.layer1.height} · ${v.layer1.durationSec}s · ${audio} · ${v.creditsSpent} cr</td>
          <td>
            <span class="${pillClass(v.human.round2)}">${v.human.round2Vi}</span>
            <div class="muted-note">Vòng 1: ${v.human.round1Vi}</div>
          </td>
          <td>
            <span class="${pillClass(v.machineV1.verdict)}">${v.machineV1.run1Score}đ · ${v.machineV1.verdictVi}</span>${v1Fail}
          </td>
          <td>
            <span class="${pillClass(v.machineV2.verdict)}">${v.machineV2.score}đ · ${v.machineV2.verdictVi}</span>${v2Fail}
          </td>
          <td>${v.machineV2.failureStageVi}</td>
        </tr>
      `;
    })
    .join("");
}

function renderVideoList(videos, filter = "all") {
  const list = document.getElementById("video-list");
  list.innerHTML = "";
  const filtered = filter === "all" ? videos : videos.filter((v) => v.human.round2 === filter);

  filtered.forEach((v) => {
    const card = document.createElement("article");
    card.className = "evidence-card";

    // Left media column
    const mediaCol = document.createElement("div");
    mediaCol.className = "media-col";
    const player = makeVideoPlayer(v.videoSrc, v.posterSrc, v.id);

    const actions = document.createElement("div");
    actions.className = "media-actions";

    const szBtn = document.createElement("button");
    szBtn.type = "button";
    szBtn.className = "btn-small single-sz-btn";
    szBtn.setAttribute("aria-pressed", "false");
    szBtn.textContent = "Hiện vùng nút TikTok che";
    szBtn.addEventListener("click", () => {
      const active = player.classList.toggle("show-safezone");
      szBtn.setAttribute("aria-pressed", String(active));
      szBtn.textContent = active ? "Ẩn vùng nút TikTok che" : "Hiện vùng nút TikTok che";
    });

    const maskBtn = document.createElement("button");
    maskBtn.type = "button";
    maskBtn.className = "btn-small";
    maskBtn.textContent = "Xem ảnh đo Lớp 1 (kẻ đỏ)";
    maskBtn.addEventListener("click", () => {
      openLightbox(v.safezoneSrc, `${v.id} · Ảnh đo vùng che TikTok/Reels (Lớp 1)`);
    });

    actions.appendChild(szBtn);
    actions.appendChild(maskBtn);

    const specs = document.createElement("div");
    specs.className = "spec-line";
    specs.innerHTML = `
      <div><strong>File:</strong> ${v.layer1.width}×${v.layer1.height}, ${v.layer1.fps}fps, ${v.layer1.durationSec}s (${v.layer1.sizeMB} MB)</div>
      <div><strong>Âm thanh:</strong> ${formatAudioLabel(v.layer1)}</div>
      <div><strong>Chi phí &amp; chạy:</strong> ${v.creditsSpent} credit · ${v.elapsedSec}s</div>
      <div><strong>Màu lệch / Nét đáy 26%:</strong> ${v.layer1.offBrandPct}% · ${v.layer1.bottom26Edge}%</div>
    `;

    mediaCol.appendChild(player);
    mediaCol.appendChild(actions);
    mediaCol.appendChild(specs);

    // Right info column
    const infoCol = document.createElement("div");
    infoCol.className = "info-col";

    const v1Gates = v.machineV1.failedGateLabels.length
      ? `Trượt: ${v.machineV1.failedGateLabels.join(", ")}`
      : "Qua hết 6 cổng";
    const v2Gates = v.machineV2.failedGateLabels.length
      ? `Trượt: ${v.machineV2.failedGateLabels.join(", ")}`
      : "Qua hết 6 cổng";

    infoCol.innerHTML = `
      <div class="card-head">
        <div class="card-title-group">
          <span class="video-id">${v.id}</span>
          <span class="card-approach">${v.approachShort}</span>
        </div>
        <span class="${pillClass(v.human.round2)}">Người duyệt: ${v.human.round2Vi}</span>
      </div>
      <div class="prompt-box">
        <span class="prompt-label">Prompt đã ghi trên Dream</span>
        ${escapeHtml(v.prompt)}
      </div>
      <p class="how-text"><strong>Cách Dream làm thật:</strong> ${escapeHtml(v.howDreamRan)}</p>
      <div class="judge-grid">
        <div class="judge-box">
          <div class="judge-box-title">
            <span>Người duyệt 2 vòng</span>
            <span class="${pillClass(v.human.round2)}">${v.human.round2Vi}</span>
          </div>
          <div>Vòng 1: ${v.human.round1Vi}</div>
          <p class="judge-note">${formatInlineNote(v.human.noteVi)}</p>
        </div>
        <div class="judge-box">
          <div class="judge-box-title">
            <span>Máy v1 (${v.machineV1.run1Score}/${v.machineV1.run2Score}đ)</span>
            <span class="${pillClass(v.machineV1.verdict)}">${v.machineV1.verdictVi}</span>
          </div>
          <div>${v1Gates}</div>
          <p class="judge-note">${formatInlineNote(v.machineV1.summaryVi)}</p>
        </div>
        <div class="judge-box">
          <div class="judge-box-title">
            <span>Máy v2 (${v.machineV2.score}đ)</span>
            <span class="${pillClass(v.machineV2.verdict)}">${v.machineV2.verdictVi}</span>
          </div>
          <div>${v2Gates}</div>
          <p class="judge-note">${formatInlineNote(v.machineV2.safezoneEvidenceVi)}</p>
        </div>
      </div>
    `;

    const stripBlock = document.createElement("div");
    stripBlock.className = "strip-block";
    const stripHead = document.createElement("div");
    stripHead.className = "strip-head";
    stripHead.innerHTML = `<span>Dải 6 khung hình cắt theo từng giây (bấm vào ảnh để phóng to)</span><span>Khâu gắn lỗi: <strong>${v.machineV2.failureStageVi}</strong></span>`;
    const stripImg = document.createElement("img");
    stripImg.className = "strip-img";
    stripImg.src = v.stripSrc;
    stripImg.alt = `Dải 6 khung hình của video ${v.id}`;
    stripImg.loading = "lazy";
    stripImg.addEventListener("click", () => {
      openLightbox(v.stripSrc, `${v.id} · Dải 6 khung hình cắt theo thời gian`);
    });

    stripBlock.appendChild(stripHead);
    stripBlock.appendChild(stripImg);
    infoCol.appendChild(stripBlock);

    card.appendChild(mediaCol);
    card.appendChild(infoCol);
    list.appendChild(card);
  });

  // Sync with global safezone button if currently active
  const globalBtn = document.getElementById("toggle-all-safezone");
  if (globalBtn.getAttribute("aria-pressed") === "true") {
    list.querySelectorAll(".video-frame").forEach((el) => el.classList.add("show-safezone"));
    list.querySelectorAll(".single-sz-btn").forEach((btn) => {
      btn.setAttribute("aria-pressed", "true");
      btn.textContent = "Ẩn vùng nút TikTok che";
    });
  }
}

function renderBeforeAfter(pairs) {
  const root = document.getElementById("before-after-list");
  root.innerHTML = "";

  pairs.forEach((p, idx) => {
    const card = document.createElement("article");
    card.className = "ba-card";

    const title = idx === 0
      ? `Cặp 1 · Sửa ${p.beforeId} → ${p.fixId} (lỗi 720p + im tiếng + chữ/logo lọt vùng che)`
      : `Cặp 2 · Sửa ${p.beforeId} → ${p.fixId} (lỗi nghe theo yêu cầu đẩy CTA sát đáy 60px)`;

    const header = document.createElement("div");
    header.innerHTML = `
      <h3>${title}</h3>
      <div class="prompt-box">
        <span class="prompt-label">Prompt đã ghi cho bản sửa lại (${p.fixId})</span>
        ${escapeHtml(p.promptAfter)}
      </div>
    `;

    const grid = document.createElement("div");
    grid.className = "ba-compare-grid";

    [
      { label: `Trước · ${p.beforeId}`, data: p.before, badge: `${p.before.v1Score}đ · ${p.before.v1VerdictVi}` },
      { label: `Sau · ${p.fixId}`, data: p.after, badge: `${p.after.v1Score}đ · ${p.after.v1VerdictVi}` },
    ].forEach((side) => {
      const col = document.createElement("div");
      col.className = "ba-side";

      const head = document.createElement("div");
      head.className = "ba-side-head";
      head.innerHTML = `<span>${side.label}</span><span class="${pillClassFromLabel(side.data.v1VerdictVi)}">${side.badge}</span>`;

      const player = makeVideoPlayer(side.data.videoSrc, side.data.posterSrc, side.data.id);
      const szBtn = document.createElement("button");
      szBtn.type = "button";
      szBtn.className = "btn-small";
      szBtn.setAttribute("aria-pressed", "false");
      szBtn.textContent = "Hiện vùng nút TikTok che";
      szBtn.addEventListener("click", () => {
        const on = player.classList.toggle("show-safezone");
        szBtn.setAttribute("aria-pressed", String(on));
        szBtn.textContent = on ? "Ẩn vùng nút TikTok che" : "Hiện vùng nút TikTok che";
      });

      const maskBtn = document.createElement("button");
      maskBtn.type = "button";
      maskBtn.className = "btn-small";
      maskBtn.textContent = "Xem ảnh đo vùng che (Lớp 1)";
      maskBtn.addEventListener("click", () => {
        openLightbox(side.data.safezoneSrc, `${side.label} · Ảnh đo vùng che TikTok/Reels`);
      });

      const btnRow = document.createElement("div");
      btnRow.style.display = "flex";
      btnRow.style.gap = "6px";
      btnRow.style.flexWrap = "wrap";
      btnRow.style.justifyContent = "center";
      btnRow.appendChild(szBtn);
      btnRow.appendChild(maskBtn);

      const audioStr = side.data.audioStatus === "missing" ? "Im tiếng (0/15đ)" : `${side.data.meanVolumeDb} dB (15/15đ)`;
      const v2Text = `${side.data.v2Score}đ · ${side.data.v2VerdictVi}` +
        (side.data.v2FailedLabels.length ? ` (trượt: ${side.data.v2FailedLabels.join(", ")})` : "");

      const metrics = document.createElement("ul");
      metrics.className = "ba-metrics";
      metrics.innerHTML = `
        <li><span>Độ phân giải</span><strong>${side.data.width}×${side.data.height} (${side.data.durationSec}s)</strong></li>
        <li><span>Âm thanh</span><strong>${audioStr}</strong></li>
        <li><span>Mật độ nét vùng 26% đáy</span><strong>${side.data.bottom26Edge}%</strong></li>
        <li><span>Kết luận Máy v1</span><strong>${side.data.v1Score}đ · ${side.data.v1VerdictVi}</strong></li>
        <li><span>Kết luận Máy v2</span><strong>${v2Text}</strong></li>
        <li><span>Chi phí &amp; Thời gian</span><strong>${side.data.creditsSpent} cr · ${side.data.elapsedSec}s</strong></li>
      `;

      col.appendChild(head);
      col.appendChild(player);
      col.appendChild(btnRow);
      col.appendChild(metrics);
      grid.appendChild(col);
    });

    const lessonHtml = idx === 0
      ? `<strong>Nhận xét Trước → Sau (${p.beforeId} → ${p.fixId}):</strong> Khắc phục triệt để cả 3 lỗi cũ: nâng lên <code>1080×1920</code>, thêm nhạc nền <code>-18,2 dB</code>, mật độ nét ở 26% đáy giảm gần 7 lần (<code>6,65% → 0,96%</code>). Toàn bộ chữ và logo nằm gọn giữa khung an toàn (đã xác nhận bằng mắt ở ảnh Lớp 1), nhưng <strong>Máy v2 lại đánh trượt oan</strong> (<code>69đ</code>) vì nhìn nhầm ánh sáng phòng máy bên dưới — chứng minh vì sao luôn cần <strong>Lớp 3 người duyệt ca bị gắn cờ</strong>.`
      : `<strong>Nhận xét Trước → Sau (${p.beforeId} → ${p.fixId}):</strong> Đẩy logo dưới vạch <code>16%</code> và cụm CTA lên cao hơn đáy <code>30,5%</code> (vừa không che mặt nhân vật, vừa thoát nút TikTok; nét ở 26% đáy giảm từ <code>4,52% → 1,86%</code>). Cả Máy v1 lẫn Máy v2 đều chuyển từ <em>Loại hẳn</em> sang <strong>Đăng được ngay (80đ)</strong>. Tuy nhiên Dream tự quay lại nền lần 2 nên tốn <code>10.803 credit</code> — bài học rõ ràng để thêm giới hạn chi phí cho agent.`;

    const note = document.createElement("p");
    note.className = "ba-note";
    note.innerHTML = `${lessonHtml}<br><span class="muted-note">Chi tiết thao tác bản sửa: ${escapeHtml(p.howDreamFixed)}</span>`;

    card.appendChild(header);
    card.appendChild(grid);
    card.appendChild(note);
    root.appendChild(card);
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatInlineNote(str) {
  return escapeHtml(str).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function openLightbox(src, title) {
  const lb = document.getElementById("lightbox");
  document.getElementById("lightbox-img").src = src;
  document.getElementById("lightbox-img").alt = title;
  document.getElementById("lightbox-title").textContent = title;
  lb.hidden = false;
}

function setupLightbox() {
  const lb = document.getElementById("lightbox");
  lb.querySelectorAll("[data-close-lightbox]").forEach((el) => {
    el.addEventListener("click", () => {
      lb.hidden = true;
      document.getElementById("lightbox-img").src = "";
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !lb.hidden) {
      lb.hidden = true;
      document.getElementById("lightbox-img").src = "";
    }
  });
}

async function init() {
  setupLightbox();
  const res = await fetch("data/report-data.json");
  const data = await res.json();

  renderConfusionMatrices(data);
  renderValidationTable(data.videos);
  renderVideoList(data.videos, "all");
  renderBeforeAfter(data.fixPairs);

  document.querySelectorAll(".btn-filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".btn-filter").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      renderVideoList(data.videos, btn.dataset.filter);
    });
  });

  const globalSzBtn = document.getElementById("toggle-all-safezone");
  globalSzBtn.addEventListener("click", () => {
    const next = globalSzBtn.getAttribute("aria-pressed") !== "true";
    globalSzBtn.setAttribute("aria-pressed", String(next));
    globalSzBtn.textContent = next
      ? "Ẩn vùng nút TikTok che trên tất cả video"
      : "Hiện vùng nút TikTok che trên tất cả video";

    document.querySelectorAll("#video-list .video-frame").forEach((el) => {
      el.classList.toggle("show-safezone", next);
    });
    document.querySelectorAll("#video-list .single-sz-btn").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(next));
      btn.textContent = next ? "Ẩn vùng nút TikTok che" : "Hiện vùng nút TikTok che";
    });
  });
}

init().catch((err) => {
  console.error("Failed to initialize report:", err);
  document.getElementById("video-list").innerHTML =
    "<p class='muted-note'>Không đọc được dữ liệu báo cáo. Vui lòng kiểm tra file data/report-data.json.</p>";
});
