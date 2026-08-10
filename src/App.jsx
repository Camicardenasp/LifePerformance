import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Sparkles, Users, MessageCircle, Briefcase, Heart, Compass,
  Activity, Wallet, User, BookOpen, ChevronLeft, ChevronRight,
  Check, X as XIcon, Loader2,
} from "lucide-react";

/* ---------------------------------------------------------------
   Tokens
--------------------------------------------------------------- */
const COLOR = {
  bg: "#10161A",
  surface: "#1A2126",
  surfaceAlt: "#212A30",
  border: "#2A3339",
  text: "#EDE8DC",
  muted: "#8D969B",
  faint: "#5B646A",
  gold: "#E3A23D",     // Camilo
  goldSoft: "#E3A23D33",
  rose: "#C25E76",     // Vale
  roseSoft: "#C25E7633",
  juntos: "#D9793F",   // both
  juntosSoft: "#D9793F33",
};

const DIMENSIONS = [
  { id: "espiritual", label: "Espiritual", Icon: Sparkles },
  { id: "familia", label: "Familia", Icon: Users },
  { id: "social", label: "Social", Icon: MessageCircle },
  { id: "trabajo", label: "Trabajo", Icon: Briefcase },
  { id: "pareja", label: "Pareja", Icon: Heart },
  { id: "vocacional", label: "Vocacional", Icon: Compass },
  { id: "salud", label: "Salud", Icon: Activity },
  { id: "financiera", label: "Financiera", Icon: Wallet },
  { id: "personal", label: "Personal", Icon: User },
  { id: "intelectual", label: "Intelectual", Icon: BookOpen },
];

const WHOAMI_KEY = "life-wheel-whoami";

/* ---------------------------------------------------------------
   Supabase — almacenamiento compartido en la nube (plan Free-friendly)
   Pega aquí tu Project URL y tu anon public key (Supabase → Project
   Settings → API). La anon key está diseñada para ir en código de
   cliente; la protección real la da la Row Level Security de la tabla.
--------------------------------------------------------------- */
const SUPABASE_URL = "https://iuuwulnvwwjreexkqefy.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml1dXd1bG52d3dqcmVleGtxZWZ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYzMjE0NTMsImV4cCI6MjEwMTg5NzQ1M30.HZSoLVZux83CMDFmGVvBFo6UByvQqk08-2MRdJ5GXc4";

async function fetchAllEntries() {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/entries?select=date,dim_id,camilo,vale,note`,
    { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
  );
  if (!res.ok) throw new Error("No se pudo cargar desde Supabase");
  return res.json();
}

async function upsertEntryRow(row) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/entries?on_conflict=date,dim_id`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([row]),
  });
  if (!res.ok) throw new Error("No se pudo guardar en Supabase");
}

function rowsToDays(rows) {
  const days = {};
  for (const r of rows) {
    if (!days[r.date]) days[r.date] = {};
    days[r.date][r.dim_id] = { camilo: !!r.camilo, vale: !!r.vale, note: r.note || "" };
  }
  return { days };
}

/* ---------------------------------------------------------------
   Date helpers
--------------------------------------------------------------- */
function fmt(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function addDays(d, n) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}
function todayStr() {
  return fmt(new Date());
}
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS_SEMANA = ["D", "L", "M", "M", "J", "V", "S"];

/* ---------------------------------------------------------------
   Fonts
--------------------------------------------------------------- */
function useGoogleFonts() {
  useEffect(() => {
    if (document.getElementById("lw-fonts")) return;
    const link = document.createElement("link");
    link.id = "lw-fonts";
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap";
    document.head.appendChild(link);
  }, []);
}

/* ---------------------------------------------------------------
   Main App
--------------------------------------------------------------- */
export default function LifeWheelApp() {
  useGoogleFonts();

  const [data, setData] = useState(null); // { days: { "YYYY-MM-DD": { dim: {camilo, vale, note} } } }
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved
  const [whoami, setWhoami] = useState(null); // 'camilo' | 'vale'
  const [personFilter, setPersonFilter] = useState("ambos"); // camilo | vale | ambos
  const [window_, setWindow_] = useState(30); // 7 | 30 | 90
  const [view, setView] = useState("rueda"); // rueda | calendario
  const [selectedDim, setSelectedDim] = useState("espiritual");
  const [logDate, setLogDate] = useState(todayStr());
  const [error, setError] = useState(null);

  const saveTimer = useRef(null);

  // Load who-am-i (personal, per device — real localStorage now that this runs as a normal website)
  useEffect(() => {
    try {
      const who = localStorage.getItem(WHOAMI_KEY);
      if (who) setWhoami(who);
    } catch {
      // no value set yet
    }
  }, []);

  // Load shared data (Supabase)
  useEffect(() => {
    (async () => {
      try {
        const rows = await fetchAllEntries();
        setData(rowsToDays(rows));
      } catch {
        setError("No se pudo conectar con la base de datos. Revisa la configuración de Supabase (URL/key) arriba en el código.");
        setData({ days: {} });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const saveRow = useCallback((dateStr, dimId, dim) => {
    setSaveState("saving");
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        await upsertEntryRow({
          date: dateStr,
          dim_id: dimId,
          camilo: dim.camilo,
          vale: dim.vale,
          note: dim.note || "",
        });
        setSaveState("saved");
        setTimeout(() => setSaveState("idle"), 1400);
      } catch {
        setError("No se pudo guardar. Revisa tu conexión e intenta de nuevo.");
        setSaveState("idle");
      }
    }, 400);
  }, []);

  const chooseWhoami = (who) => {
    setWhoami(who);
    try {
      localStorage.setItem(WHOAMI_KEY, who);
    } catch {
      /* non-fatal */
    }
  };

  const toggleEntry = (dateStr, dimId, person) => {
    if (!data) return;
    const days = { ...data.days };
    const day = { ...(days[dateStr] || {}) };
    const dim = { ...(day[dimId] || { camilo: false, vale: false, note: "" }) };
    dim[person] = !dim[person];
    day[dimId] = dim;
    days[dateStr] = day;
    setData({ ...data, days });
    saveRow(dateStr, dimId, dim);
  };

  const setNote = (dateStr, dimId, note) => {
    if (!data) return;
    const days = { ...data.days };
    const day = { ...(days[dateStr] || {}) };
    const dim = { ...(day[dimId] || { camilo: false, vale: false, note: "" }) };
    dim.note = note;
    day[dimId] = dim;
    days[dateStr] = day;
    setData({ ...data, days });
    saveRow(dateStr, dimId, dim);
  };

  /* -------------------- score computation -------------------- */
  const scores = useMemo(() => {
    if (!data) return {};
    const end = new Date();
    const result = {};
    for (const dim of DIMENSIONS) {
      let hits = 0;
      for (let i = 0; i < window_; i++) {
        const d = fmt(addDays(end, -i));
        const entry = data.days[d]?.[dim.id];
        if (!entry) continue;
        if (personFilter === "camilo" && entry.camilo) hits++;
        else if (personFilter === "vale" && entry.vale) hits++;
        else if (personFilter === "ambos" && (entry.camilo || entry.vale)) hits++;
      }
      result[dim.id] = hits / window_;
    }
    return result;
  }, [data, personFilter, window_]);

  if (loading) {
    return (
      <Shell>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "70vh", color: COLOR.muted, gap: 10, fontFamily: "Inter, sans-serif" }}>
          <Loader2 size={18} className="lw-spin" />
          Cargando la rueda…
        </div>
      </Shell>
    );
  }

  if (!whoami) {
    return (
      <Shell>
        <WhoAmI onChoose={chooseWhoami} />
      </Shell>
    );
  }

  return (
    <Shell>
      <Header whoami={whoami} onSwitch={() => setWhoami(null)} saveState={saveState} />

      <div style={{ display: "flex", justifyContent: "center", gap: 8, margin: "18px 0 26px" }}>
        <ViewTab active={view === "rueda"} onClick={() => setView("rueda")}>La rueda</ViewTab>
        <ViewTab active={view === "calendario"} onClick={() => setView("calendario")}>Calendario</ViewTab>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginBottom: 28 }}>
        <PersonFilter value={personFilter} onChange={setPersonFilter} />
        {view === "rueda" && <WindowFilter value={window_} onChange={setWindow_} />}
      </div>

      {view === "rueda" ? (
        <>
          <Wheel scores={scores} personFilter={personFilter} selectedDim={selectedDim} onSelectDim={setSelectedDim} />
          <LogPanel
            data={data}
            date={logDate}
            onDateChange={setLogDate}
            onToggle={toggleEntry}
            onNote={setNote}
            highlightDim={selectedDim}
          />
        </>
      ) : (
        <CalendarHeatmap
          data={data}
          selectedDim={selectedDim}
          onSelectDim={setSelectedDim}
          personFilter={personFilter}
          onDayClick={(d) => {
            setLogDate(d);
          }}
        />
      )}

      {view === "calendario" && (
        <LogPanel
          data={data}
          date={logDate}
          onDateChange={setLogDate}
          onToggle={toggleEntry}
          onNote={setNote}
          highlightDim={selectedDim}
        />
      )}

      {error && (
        <div style={{ textAlign: "center", color: COLOR.rose, fontFamily: "Inter, sans-serif", fontSize: 13, marginTop: 12 }}>
          {error}
        </div>
      )}

      <style>{`
        .lw-spin { animation: lw-spin 0.9s linear infinite; }
        @keyframes lw-spin { to { transform: rotate(360deg); } }
        @media (prefers-reduced-motion: reduce) {
          .lw-spin { animation: none; }
        }
        input[type="date"]::-webkit-calendar-picker-indicator { filter: invert(0.7); cursor: pointer; }
      `}</style>
    </Shell>
  );
}

/* ---------------------------------------------------------------
   Shell / layout chrome
--------------------------------------------------------------- */
function Shell({ children }) {
  return (
    <div
      style={{
        minHeight: "100vh",
        background: `radial-gradient(ellipse 900px 500px at 50% -10%, #1C242A 0%, ${COLOR.bg} 60%)`,
        color: COLOR.text,
        padding: "28px 16px 64px",
        fontFamily: "Inter, sans-serif",
      }}
    >
      <div style={{ maxWidth: 720, margin: "0 auto" }}>{children}</div>
    </div>
  );
}

function WhoAmI({ onChoose }) {
  return (
    <div style={{ textAlign: "center", paddingTop: "18vh" }}>
      <div style={{ fontFamily: "'Fraunces', serif", fontSize: 15, letterSpacing: "0.14em", textTransform: "uppercase", color: COLOR.muted, marginBottom: 10 }}>
        Rueda de la Vida
      </div>
      <h1 style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, fontSize: 30, margin: "0 0 30px" }}>
        ¿Quién eres?
      </h1>
      <div style={{ display: "flex", gap: 14, justifyContent: "center" }}>
        <button
          onClick={() => onChoose("camilo")}
          style={{
            fontFamily: "Inter, sans-serif", fontSize: 15, fontWeight: 600, cursor: "pointer",
            padding: "14px 30px", borderRadius: 14, border: `1px solid ${COLOR.gold}66`,
            background: COLOR.goldSoft, color: COLOR.gold,
          }}
        >
          Camilo
        </button>
        <button
          onClick={() => onChoose("vale")}
          style={{
            fontFamily: "Inter, sans-serif", fontSize: 15, fontWeight: 600, cursor: "pointer",
            padding: "14px 30px", borderRadius: 14, border: `1px solid ${COLOR.rose}66`,
            background: COLOR.roseSoft, color: COLOR.rose,
          }}
        >
          Vale
        </button>
      </div>
      <p style={{ color: COLOR.faint, fontSize: 12.5, marginTop: 26, maxWidth: 320, marginInline: "auto", lineHeight: 1.6 }}>
        Este dashboard es compartido — cualquiera con el enlace puede ver y editar los datos de ambos.
      </p>
    </div>
  );
}

function Header({ whoami, onSwitch, saveState }) {
  return (
    <div style={{ textAlign: "center", position: "relative" }}>
      <div style={{ fontFamily: "'Fraunces', serif", fontSize: 13, letterSpacing: "0.16em", textTransform: "uppercase", color: COLOR.muted }}>
        Rueda de la Vida
      </div>
      <h1 style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, fontSize: 34, margin: "6px 0 2px" }}>
        {whoami === "camilo" ? "Camilo" : "Vale"} &amp; el equilibrio
      </h1>
      <button
        onClick={onSwitch}
        style={{
          position: "absolute", top: 0, right: 0, background: "none", border: "none",
          color: COLOR.faint, fontFamily: "Inter, sans-serif", fontSize: 12, cursor: "pointer",
          textDecoration: "underline", textUnderlineOffset: 3,
        }}
      >
        cambiar
      </button>
      <div style={{ height: 16, fontSize: 11.5, color: COLOR.faint, fontFamily: "IBM Plex Mono, monospace", marginTop: 6 }}>
        {saveState === "saving" ? "guardando…" : saveState === "saved" ? "guardado" : "\u00A0"}
      </div>
    </div>
  );
}

function ViewTab({ active, children, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        fontFamily: "Inter, sans-serif", fontSize: 13.5, fontWeight: 600, cursor: "pointer",
        padding: "8px 18px", borderRadius: 999,
        border: `1px solid ${active ? COLOR.gold + "66" : COLOR.border}`,
        background: active ? COLOR.goldSoft : "transparent",
        color: active ? COLOR.gold : COLOR.muted,
        transition: "all 0.15s",
      }}
    >
      {children}
    </button>
  );
}

function PersonFilter({ value, onChange }) {
  const opts = [
    { id: "camilo", label: "Camilo", c: COLOR.gold },
    { id: "ambos", label: "Ambos", c: COLOR.juntos },
    { id: "vale", label: "Vale", c: COLOR.rose },
  ];
  return (
    <div style={{ display: "flex", gap: 4, background: COLOR.surface, border: `1px solid ${COLOR.border}`, borderRadius: 10, padding: 3 }}>
      {opts.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          style={{
            fontFamily: "Inter, sans-serif", fontSize: 12.5, fontWeight: 600, cursor: "pointer",
            padding: "6px 14px", borderRadius: 7, border: "none",
            background: value === o.id ? o.c + "26" : "transparent",
            color: value === o.id ? o.c : COLOR.muted,
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function WindowFilter({ value, onChange }) {
  return (
    <div style={{ display: "flex", gap: 4, background: COLOR.surface, border: `1px solid ${COLOR.border}`, borderRadius: 10, padding: 3 }}>
      {[7, 30, 90].map((w) => (
        <button
          key={w}
          onClick={() => onChange(w)}
          style={{
            fontFamily: "IBM Plex Mono, monospace", fontSize: 12, fontWeight: 500, cursor: "pointer",
            padding: "6px 12px", borderRadius: 7, border: "none",
            background: value === w ? COLOR.surfaceAlt : "transparent",
            color: value === w ? COLOR.text : COLOR.muted,
          }}
        >
          {w}d
        </button>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------
   The Wheel (signature element)
--------------------------------------------------------------- */
function Wheel({ scores, personFilter, selectedDim, onSelectDim }) {
  const size = 340;
  const cx = size / 2;
  const cy = size / 2;
  const rMax = 138;
  const rMin = 30;
  const n = DIMENSIONS.length;
  const gap = 0.045; // radians of gap between wedges

  const accent = personFilter === "camilo" ? COLOR.gold : personFilter === "vale" ? COLOR.rose : COLOR.juntos;

  const wedges = DIMENSIONS.map((dim, i) => {
    const score = scores[dim.id] || 0;
    const r = rMin + (rMax - rMin) * score;
    const a0 = (i / n) * Math.PI * 2 - Math.PI / 2 + gap / 2;
    const a1 = ((i + 1) / n) * Math.PI * 2 - Math.PI / 2 - gap / 2;
    const x0 = cx + r * Math.cos(a0);
    const y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy + r * Math.sin(a1);
    const xr0 = cx + rMin * Math.cos(a0);
    const yr0 = cy + rMin * Math.sin(a0);
    const xr1 = cx + rMin * Math.cos(a1);
    const yr1 = cy + rMin * Math.sin(a1);
    const path = `M ${xr0} ${yr0} L ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} L ${xr1} ${yr1} A ${rMin} ${rMin} 0 0 0 ${xr0} ${yr0} Z`;

    const midA = (a0 + a1) / 2;
    const labelR = rMax + 26;
    const lx = cx + labelR * Math.cos(midA);
    const ly = cy + labelR * Math.sin(midA);

    return { dim, path, score, lx, ly, midA, key: dim.id };
  });

  return (
    <div style={{ display: "flex", justifyContent: "center", marginBottom: 4 }}>
      <svg width={size + 90} height={size + 40} viewBox={`-45 -20 ${size + 90} ${size + 40}`}>
        {/* guide rings */}
        {[0.33, 0.66, 1].map((f) => (
          <circle key={f} cx={cx} cy={cy} r={rMin + (rMax - rMin) * f} fill="none" stroke={COLOR.border} strokeWidth="1" />
        ))}
        {wedges.map((w) => (
          <path
            key={w.key}
            d={w.path}
            fill={w.dim.id === selectedDim ? accent : accent + "55"}
            stroke={COLOR.bg}
            strokeWidth="2"
            style={{ cursor: "pointer", transition: "fill 0.2s" }}
            onClick={() => onSelectDim(w.dim.id)}
          />
        ))}
        {wedges.map((w) => {
          const anchor = Math.cos(w.midA) > 0.15 ? "start" : Math.cos(w.midA) < -0.15 ? "end" : "middle";
          return (
            <g key={w.key + "-label"} style={{ cursor: "pointer" }} onClick={() => onSelectDim(w.dim.id)}>
              <text
                x={w.lx}
                y={w.ly}
                textAnchor={anchor}
                dominantBaseline="middle"
                fontFamily="Inter, sans-serif"
                fontSize="11.5"
                fontWeight={w.dim.id === selectedDim ? 700 : 500}
                fill={w.dim.id === selectedDim ? COLOR.text : COLOR.muted}
              >
                {w.dim.label}
              </text>
              <text
                x={w.lx}
                y={w.ly + 13}
                textAnchor={anchor}
                fontFamily="IBM Plex Mono, monospace"
                fontSize="10"
                fill={COLOR.faint}
              >
                {Math.round(w.score * 100)}%
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ---------------------------------------------------------------
   Calendar heatmap
--------------------------------------------------------------- */
function CalendarHeatmap({ data, selectedDim, onSelectDim, personFilter, onDayClick }) {
  const weeks = 26; // ~6 months, fits mobile better than a full year
  const today = new Date();
  const days = [];
  // align end to the coming Saturday so the grid is clean
  const endPad = 6 - today.getDay();
  const gridEnd = addDays(today, endPad);
  const gridStart = addDays(gridEnd, -(weeks * 7 - 1));

  for (let i = 0; i < weeks * 7; i++) {
    days.push(addDays(gridStart, i));
  }
  const cols = [];
  for (let w = 0; w < weeks; w++) cols.push(days.slice(w * 7, w * 7 + 7));

  const cellColor = (d) => {
    const dstr = fmt(d);
    if (d > today) return "transparent";
    const entry = data.days[dstr]?.[selectedDim];
    const c = !!entry?.camilo;
    const v = !!entry?.vale;
    if (personFilter === "camilo") return c ? COLOR.gold : COLOR.surfaceAlt;
    if (personFilter === "vale") return v ? COLOR.rose : COLOR.surfaceAlt;
    if (c && v) return COLOR.juntos;
    if (c) return COLOR.gold + "99";
    if (v) return COLOR.rose + "99";
    return COLOR.surfaceAlt;
  };

  // month labels above columns where month changes
  const monthLabels = cols.map((week, i) => {
    const first = week[0];
    const prevWeek = cols[i - 1];
    if (i === 0 || (prevWeek && prevWeek[0].getMonth() !== first.getMonth())) {
      return MESES[first.getMonth()];
    }
    return null;
  });

  return (
    <div style={{ background: COLOR.surface, border: `1px solid ${COLOR.border}`, borderRadius: 16, padding: "18px 16px 20px" }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
        {DIMENSIONS.map((d) => (
          <button
            key={d.id}
            onClick={() => onSelectDim(d.id)}
            style={{
              display: "flex", alignItems: "center", gap: 5,
              fontFamily: "Inter, sans-serif", fontSize: 11.5, fontWeight: 600, cursor: "pointer",
              padding: "5px 10px", borderRadius: 8, border: `1px solid ${d.id === selectedDim ? COLOR.gold + "66" : COLOR.border}`,
              background: d.id === selectedDim ? COLOR.goldSoft : "transparent",
              color: d.id === selectedDim ? COLOR.gold : COLOR.muted,
            }}
          >
            <d.Icon size={12} /> {d.label}
          </button>
        ))}
      </div>

      <div style={{ overflowX: "auto" }}>
        <div style={{ display: "flex", gap: 3, minWidth: weeks * 15 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginRight: 4, paddingTop: 16 }}>
            {DIAS_SEMANA.map((d, i) => (
              <div key={i} style={{ height: 12, fontSize: 9, color: COLOR.faint, fontFamily: "IBM Plex Mono, monospace", lineHeight: "12px" }}>
                {i % 2 === 1 ? d : ""}
              </div>
            ))}
          </div>
          {cols.map((week, wi) => (
            <div key={wi} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <div style={{ height: 12, fontSize: 9.5, color: COLOR.faint, fontFamily: "IBM Plex Mono, monospace" }}>
                {monthLabels[wi] || ""}
              </div>
              {week.map((d, di) => {
                const isFuture = d > today;
                return (
                  <div
                    key={di}
                    title={fmt(d)}
                    onClick={() => !isFuture && onDayClick(fmt(d))}
                    style={{
                      width: 12, height: 12, borderRadius: 3,
                      background: cellColor(d),
                      cursor: isFuture ? "default" : "pointer",
                      opacity: isFuture ? 0.25 : 1,
                    }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 16, fontSize: 11, color: COLOR.faint, fontFamily: "Inter, sans-serif" }}>
        <LegendDot color={COLOR.gold + "99"} label="Camilo" />
        <LegendDot color={COLOR.rose + "99"} label="Vale" />
        <LegendDot color={COLOR.juntos} label="Juntos" />
        <LegendDot color={COLOR.surfaceAlt} label="Nada" />
      </div>
    </div>
  );
}

function LegendDot({ color, label }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
      <span style={{ width: 9, height: 9, borderRadius: 2.5, background: color, display: "inline-block" }} />
      {label}
    </span>
  );
}

/* ---------------------------------------------------------------
   Log panel — record today (or any date)
--------------------------------------------------------------- */
function LogPanel({ data, date, onDateChange, onToggle, onNote, highlightDim }) {
  const dim = DIMENSIONS.find((d) => d.id === highlightDim) || DIMENSIONS[0];
  const entry = data.days[date]?.[dim.id] || { camilo: false, vale: false, note: "" };
  const [noteDraft, setNoteDraft] = useState(entry.note || "");
  const noteTimer = useRef(null);

  useEffect(() => {
    setNoteDraft(entry.note || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, highlightDim]);

  const shiftDate = (n) => onDateChange(fmt(addDays(new Date(date + "T00:00:00"), n)));

  const handleNoteChange = (v) => {
    setNoteDraft(v);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => onNote(date, dim.id, v), 500);
  };

  return (
    <div style={{ background: COLOR.surface, border: `1px solid ${COLOR.border}`, borderRadius: 16, padding: 18, marginTop: 22 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <dim.Icon size={16} color={COLOR.gold} />
          <span style={{ fontFamily: "'Fraunces', serif", fontWeight: 600, fontSize: 17 }}>{dim.label}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <IconBtn onClick={() => shiftDate(-1)}><ChevronLeft size={14} /></IconBtn>
          <input
            type="date"
            value={date}
            max={todayStr()}
            onChange={(e) => onDateChange(e.target.value)}
            style={{
              background: COLOR.surfaceAlt, border: `1px solid ${COLOR.border}`, borderRadius: 8,
              color: COLOR.text, fontFamily: "IBM Plex Mono, monospace", fontSize: 12.5, padding: "5px 8px",
            }}
          />
          <IconBtn onClick={() => shiftDate(1)} disabled={date >= todayStr()}><ChevronRight size={14} /></IconBtn>
        </div>
      </div>

      <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
        <PersonToggle
          label="Camilo" color={COLOR.gold} active={entry.camilo}
          onClick={() => onToggle(date, dim.id, "camilo")}
        />
        <PersonToggle
          label="Vale" color={COLOR.rose} active={entry.vale}
          onClick={() => onToggle(date, dim.id, "vale")}
        />
      </div>

      <textarea
        value={noteDraft}
        onChange={(e) => handleNoteChange(e.target.value)}
        placeholder={`¿Qué pasó en ${dim.label.toLowerCase()} ese día? (opcional)`}
        rows={2}
        style={{
          width: "100%", resize: "vertical", background: COLOR.surfaceAlt, border: `1px solid ${COLOR.border}`,
          borderRadius: 10, color: COLOR.text, fontFamily: "Inter, sans-serif", fontSize: 13,
          padding: "9px 11px", boxSizing: "border-box",
        }}
      />

      <MiniDimGrid data={data} date={date} highlightDim={highlightDim} />
    </div>
  );
}

function MiniDimGrid({ data, date, highlightDim }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, marginTop: 14 }}>
      {DIMENSIONS.map((d) => {
        const e = data.days[date]?.[d.id];
        const c = !!e?.camilo;
        const v = !!e?.vale;
        const bg = c && v ? COLOR.juntosSoft : c ? COLOR.goldSoft : v ? COLOR.roseSoft : "transparent";
        const border = d.id === highlightDim ? COLOR.gold + "88" : COLOR.border;
        return (
          <div
            key={d.id}
            title={d.label}
            style={{
              display: "flex", flexDirection: "column", alignItems: "center", gap: 3,
              padding: "7px 2px", borderRadius: 9, border: `1px solid ${border}`, background: bg,
            }}
          >
            <d.Icon size={13} color={c || v ? COLOR.text : COLOR.faint} />
            <span style={{ fontSize: 8.5, color: COLOR.faint, fontFamily: "Inter, sans-serif", textAlign: "center" }}>
              {d.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function PersonToggle({ label, color, active, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
        fontFamily: "Inter, sans-serif", fontSize: 13, fontWeight: 600, cursor: "pointer",
        padding: "9px 0", borderRadius: 10,
        border: `1px solid ${active ? color + "aa" : COLOR.border}`,
        background: active ? color + "22" : "transparent",
        color: active ? color : COLOR.muted,
        transition: "all 0.15s",
      }}
    >
      {active ? <Check size={14} /> : <XIcon size={14} />}
      {label}
    </button>
  );
}

function IconBtn({ children, onClick, disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        width: 26, height: 26, borderRadius: 7, border: `1px solid ${COLOR.border}`,
        background: "transparent", color: disabled ? COLOR.faint : COLOR.muted,
        cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.4 : 1,
      }}
    >
      {children}
    </button>
  );
}
