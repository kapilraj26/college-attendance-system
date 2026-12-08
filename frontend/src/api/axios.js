import axios from "axios";

function getDeviceId() {
  let deviceId = localStorage.getItem("campus_device_id");
  if (!deviceId) {
    deviceId = "DEV-" + Math.random().toString(36).substring(2, 12).toUpperCase();
    localStorage.setItem("campus_device_id", deviceId);
  }
  return deviceId;
}

const api = axios.create({
  baseURL: "",
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers["X-Device-ID"] = getDeviceId();
  return config;
});

export default api;