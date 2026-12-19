const API_BASE = "/api";
const selected = new Map();
let cameras = [];

const fa = value => new Intl.NumberFormat("fa-IR").format(value);
const byId = id => document.getElementById(id);

function setStatus(online, message) {
  const node = byId("connectionStatus");
  node.innerHTML = '<i></i> ' + message;
  node.querySelector("i").style.background = online ? "#36c98a" : "#d39b35";
}

function render() {
  byId("selectedCount").textContent = fa(selected.size) + " از ۶ انتخاب شده";
  byId("cameraCount").textContent = fa(cameras.length) + " دوربین";
  const list = byId("cameraList");
  if (!cameras.length) {
    list.innerHTML = '<div class="loading">فهرست دوربین از سرور دریافت نشد یا هنوز دوربینی ثبت نشده است.</div>';
  } else {
    list.innerHTML = "";
    cameras.forEach(camera => {
      const item = document.createElement("label");
      item.className = "camera-item";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(String(camera.id));
      checkbox.disabled = !checkbox.checked && selected.size >= 6;
      checkbox.addEventListener("change", () => {
        const id = String(camera.id);
        if (checkbox.checked && selected.size < 6) selected.set(id, camera);
        else selected.delete(id);
        render();
      });
      const info = document.createElement("span");
      info.className = "camera-info";
      const name = document.createElement("strong");
      name.textContent = camera.name || "دوربین بدون نام";
      const detail = document.createElement("small");
      detail.textContent = camera.location || camera.host || "محل نصب ثبت نشده";
      info.append(name, detail);
      const tag = document.createElement("span");
      tag.className = "camera-tag";
      tag.textContent = camera.type === "dvr" ? "DVR" : "IP";
      item.append(checkbox, info, tag);
      list.append(item);
    });
  }

  const grid = byId("viewerGrid");
  grid.innerHTML = "";
  if (!selected.size) {
    grid.innerHTML = '<div class="empty-state"><span>▣</span><strong>هنوز دوربینی انتخاب نشده است</strong><small>از فهرست پایین، دوربین‌ها را انتخاب کنید.</small></div>';
    return;
  }
  selected.forEach(camera => {
    const card = document.createElement("article");
    card.className = "viewer-card";
    const screen = document.createElement("div");
    screen.className = "viewer-screen";
    screen.textContent = "تصویر پس از اتصال سرویس پخش نمایش داده می‌شود";
    const meta = document.createElement("div");
    meta.className = "viewer-meta";
    const title = document.createElement("strong");
    title.textContent = camera.name || "دوربین";
    const save = document.createElement("button");
    save.className = "secondary";
    save.type = "button";
    save.textContent = "ذخیره عکس";
    save.addEventListener("click", () => saveSnapshot(camera));
    meta.append(title, save);
    card.append(screen, meta);
    grid.append(card);
  });
}

async function loadCameras() {
  setStatus(false, "در حال اتصال به سرور");
  try {
    const response = await fetch(API_BASE + "/cameras", { headers: { "Accept": "application/json" } });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const data = await response.json();
    cameras = Array.isArray(data) ? data : (Array.isArray(data.cameras) ? data.cameras : []);
    const valid = new Set(cameras.map(camera => String(camera.id)));
    [...selected.keys()].forEach(id => { if (!valid.has(id)) selected.delete(id); });
    setStatus(true, "اتصال به سرور برقرار است");
    byId("notice").textContent = "اتصال برقرار شد. نمایش زنده و ذخیره عکس پس از راه‌اندازی سرویس پخش و تکمیل API فعال می‌شود.";
  } catch (error) {
    cameras = [];
    setStatus(false, "سرور در دسترس نیست");
    byId("notice").textContent = "ارتباط با API سرور برقرار نشد. آدرس سرویس باید روی سرور معدن تنظیم و راه‌اندازی شود.";
  }
  render();
}

async function saveSnapshot(camera) {
  try {
    const response = await fetch(API_BASE + "/cameras/" + encodeURIComponent(camera.id) + "/snapshot");
    if (!response.ok) throw new Error("Snapshot unavailable");
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = (camera.name || "camera-" + camera.id) + "-" + new Date().toISOString().replace(/[:.]/g, "-") + ".jpg";
    link.click();
    URL.revokeObjectURL(url);
  } catch {
    byId("notice").textContent = "ذخیره عکس هنوز فعال نیست؛ ابتدا باید API عکس فوری روی سرور راه‌اندازی شود.";
  }
}

byId("refreshBtn").addEventListener("click", loadCameras);
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./service-worker.js").catch(() => {}));
}
loadCameras();