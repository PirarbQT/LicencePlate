const ROBFLOW_CONFIG = {
  apiKey: "ใส่ API Key ของ roboflow",
  modelId: "your-model-id",
  version: "1",
  endpoint: "mock", // deteck ใช้งานจริง , "mock" ใช้ผลลัพธ์จำลอง (สำหรับทดสอบโดยไม่ต้องเชื่อมต่อ API จริง)
};

const imageInput = document.getElementById("imageInput");
const cameraInput = document.getElementById("cameraInput");
const previewImage = document.getElementById("previewImage");
const previewWrap = document.getElementById("previewWrap");
const analyzeBtn = document.getElementById("analyzeBtn");
const uploadPanel = document.getElementById("uploadPanel");
const resultPanel = document.getElementById("resultPanel");
const resetBtn = document.getElementById("resetBtn");
const resetTopBtn = document.getElementById("resetTopBtn");
const statusText = document.getElementById("statusText");

const plateNumber = document.getElementById("plateNumber");
const plateProvince = document.getElementById("plateProvince");
const metaProvince = document.getElementById("metaProvince");
const metaType = document.getElementById("metaType");
const metaColor = document.getElementById("metaColor");
const metaUsage = document.getElementById("metaUsage");
const resultCanvas = document.getElementById("resultCanvas");
const canvasCtx = resultCanvas.getContext("2d");

let selectedFile = null;

function onSelectFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  selectedFile = file;
  const imageUrl = URL.createObjectURL(file);
  previewImage.src = imageUrl;
  previewWrap.classList.remove("hidden");
  analyzeBtn.disabled = false;
  statusText.textContent = "พร้อมวิเคราะห์รูปป้ายทะเบียน";
}

imageInput.addEventListener("change", onSelectFile);
cameraInput.addEventListener("change", onSelectFile);

analyzeBtn.addEventListener("click", async () => {
  if (!selectedFile) return;

  analyzeBtn.disabled = true;
  statusText.textContent = "กำลังวิเคราะห์...";

  try {
    const rfResponse = await inferPlate(selectedFile);
    const normalized = normalizeResult(rfResponse);

    if (!normalized.plateText) {
      normalized.plateText = "ไม่พบหมายเลข";
    }

    const selectedImage = await loadImageFromFile(selectedFile);
    drawResult(selectedImage, normalized.predictions);

    renderResult(normalized);
    uploadPanel.classList.add("hidden");
    resultPanel.classList.remove("hidden");

    statusText.textContent = `ประมวลผลสำเร็จ (confidence: ${(normalized.confidence * 100).toFixed(1)}%)`;
  } catch (error) {
    statusText.textContent = `เกิดข้อผิดพลาด: ${error.message}`;
    analyzeBtn.disabled = false;
  }
});

[resetBtn, resetTopBtn].forEach((btn) => {
  btn.addEventListener("click", resetView);
});

function resetView() {
  uploadPanel.classList.remove("hidden");
  resultPanel.classList.add("hidden");
  statusText.textContent = "* ระบบจำลองรอการเชื่อมต่อโมเดล Roboflow";
  analyzeBtn.disabled = !selectedFile;
}

async function inferPlate(file) {
  const { endpoint, apiKey, modelId, version } = ROBFLOW_CONFIG;

  if (endpoint === "mock") {
    await wait(700);
    return mockResult();
  }

  if (!apiKey || apiKey === "PUT_YOUR_API_KEY_HERE") {
    throw new Error("ยังไม่ได้ตั้งค่า ROBFLOW_CONFIG.apiKey");
  }

  if (!modelId || modelId === "your-model-id") {
    throw new Error("ยังไม่ได้ตั้งค่า ROBFLOW_CONFIG.modelId");
  }

  const url = `https://detect.roboflow.com/${modelId}/${version}?api_key=${apiKey}`;
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(url, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Roboflow API error (${response.status}): ${text}`);
  }

  return response.json();
}

function normalizeResult(raw) {
  const predictions = Array.isArray(raw.predictions) ? raw.predictions : [];

  const chars = predictions
    .filter((item) => typeof item.class === "string" && typeof item.x === "number")
    .sort((a, b) => a.x - b.x)
    .map((item) => item.class.trim())
    .filter(Boolean);

  const plateTextFromChars = chars.length ? chars.join("") : "";
  const plateText = raw.plate_text || raw.license_plate || plateTextFromChars || "";

  const confidenceList = predictions
    .map((item) => (typeof item.confidence === "number" ? item.confidence : null))
    .filter((value) => value !== null);

  const avgConfidence = confidenceList.length
    ? confidenceList.reduce((sum, value) => sum + value, 0) / confidenceList.length
    : 0;

  return {
    plateText,
    province: raw.province || raw.region || "ไม่ระบุ",
    vehicleType: raw.vehicle_type || raw.type || "ไม่ระบุ",
    plateColor: raw.plate_color || raw.color || "ไม่ระบุ",
    usage: raw.usage || raw.purpose || "ไม่ระบุ",
    confidence: avgConfidence,
    predictions,
  };
}

function renderResult(data) {
  plateNumber.textContent = data.plateText;
  plateProvince.textContent = data.province;
  metaProvince.textContent = data.province;
  metaType.textContent = data.vehicleType;
  metaColor.textContent = data.plateColor;
  metaUsage.textContent = data.usage;
}

function drawResult(img, predictions) {
  resultCanvas.width = img.naturalWidth;
  resultCanvas.height = img.naturalHeight;
  canvasCtx.drawImage(img, 0, 0);

  canvasCtx.lineWidth = Math.max(2, Math.round(img.naturalWidth / 240));
  canvasCtx.font = `${Math.max(14, Math.round(img.naturalWidth / 35))}px Kanit`;

  predictions.forEach((item) => {
    if (
      typeof item.x !== "number" ||
      typeof item.y !== "number" ||
      typeof item.width !== "number" ||
      typeof item.height !== "number"
    ) {
      return;
    }

    const x = item.x - item.width / 2;
    const y = item.y - item.height / 2;

    canvasCtx.strokeStyle = "#00c0ff";
    canvasCtx.fillStyle = "rgba(0, 192, 255, 0.15)";
    canvasCtx.strokeRect(x, y, item.width, item.height);
    canvasCtx.fillRect(x, y, item.width, item.height);

    const label = `${item.class || "obj"} ${(item.confidence || 0).toFixed(2)}`;
    const padding = 5;
    const textWidth = canvasCtx.measureText(label).width;

    canvasCtx.fillStyle = "#11449e";
    canvasCtx.fillRect(x, Math.max(0, y - 26), textWidth + padding * 2, 24);
    canvasCtx.fillStyle = "#ffffff";
    canvasCtx.fillText(label, x + padding, Math.max(18, y - 9));
  });
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = URL.createObjectURL(file);
  });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mockResult() {
  return {
    plate_text: "กว 3437",
    province: "น่าน",
    vehicle_type: "รถยนต์นั่งส่วนบุคคล",
    plate_color: "ขาว (ส่วนบุคคล)",
    usage: "ส่วนบุคคล",
    predictions: [
      { class: "ก", confidence: 0.96, x: 235, y: 90, width: 40, height: 58 },
      { class: "ว", confidence: 0.95, x: 286, y: 90, width: 40, height: 58 },
      { class: "3", confidence: 0.99, x: 350, y: 90, width: 40, height: 58 },
      { class: "4", confidence: 0.98, x: 398, y: 90, width: 40, height: 58 },
      { class: "3", confidence: 0.99, x: 448, y: 90, width: 40, height: 58 },
      { class: "7", confidence: 0.97, x: 500, y: 90, width: 40, height: 58 },
    ],
  };
}
