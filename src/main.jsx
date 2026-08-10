import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

window.storage={
  get: async (key, shared) => {
    const raw=localStorage.getItem(`lw_${key}`);
    if (raw===null) throw new Error("not found");
    return { key, value: raw, shared: !!shared };
  },
  set: async (key, value, shared) => {
    localStorage.setItem(`lw_${key}`, value);
    return { key, value, shared: !!shared };
  },
  delete: async (key, shared) => {
    localStorage.removeItem(`lw_${key}`);
    return { key, deleted: true, shared: !!shared };
  },
  list: async (prefix="", shared) => {
    const keys=Object.keys(localStorage)
      .filter((k) => k.startsWith(`lw_${prefix}`))
      .map((k) => k.replace("lw_", ""));
    return { keys, prefix, shared: !!shared };
  },
};

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
