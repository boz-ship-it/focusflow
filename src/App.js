import { useState, useEffect, useRef, useCallback } from "react";

const PRESETS = [
  { label: "25 / 5", work: 25, brk: 5 },
  { label: "50 / 10", work: 50, brk: 10 },
  { label: "15 / 3", work: 15, brk: 3 },
];

// --- Utility ---
function formatTime(s) {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// --- Sound ---
function playSound(type) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (type === "task-done") {
      // Celebratory two-note chime with shimmer
      [0, 0.12].forEach((delay, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = [784, 1047][i]; // G5 → C6, a satisfying major jump
        gain.gain.setValueAtTime(0.22, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.35);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.35);
      });
      // Sparkle shimmer on top
      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = "triangle";
      shimmer.frequency.setValueAtTime(1568, ctx.currentTime + 0.18); // G6
      shimmer.frequency.exponentialRampToValueAtTime(2093, ctx.currentTime + 0.35);
      sGain.gain.setValueAtTime(0.08, ctx.currentTime + 0.18);
      sGain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      shimmer.connect(sGain).connect(ctx.destination);
      shimmer.start(ctx.currentTime + 0.18);
      shimmer.stop(ctx.currentTime + 0.5);
    } else if (type === "work-done") {
      // Uplifting chime: three rising notes
      [0, 0.15, 0.3].forEach((delay, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = [523, 659, 784][i]; // C5, E5, G5
        gain.gain.setValueAtTime(0.3, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.5);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.5);
      });
    } else {
      // Gentle double tone for break done
      [0, 0.2].forEach((delay) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = 440; // A4
        gain.gain.setValueAtTime(0.25, ctx.currentTime + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.4);
        osc.connect(gain).connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 0.4);
      });
    }
    setTimeout(() => ctx.close(), 2000);
  } catch (e) {
    // Audio not supported — fail silently
  }
}

// --- SVG Ring ---
function TimerRing({ progress, isBreak, size = 280, stroke = 8 }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - progress);
  return (
    <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="rgba(255,255,255,0.08)"
        strokeWidth={stroke}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={isBreak ? "#34d399" : "#f97316"}
        strokeWidth={stroke}
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        style={{ transition: "stroke-dashoffset 0.4s ease, stroke 0.6s ease" }}
      />
    </svg>
  );
}

// --- Mini Confetti ---
function MiniConfetti() {
  const particles = useRef(
    Array.from({ length: 18 }, (_, i) => ({
      id: i,
      x: (Math.random() - 0.5) * 110,
      y: -(Math.random() * 60 + 15),
      r: Math.random() * 540,
      color: ["#f97316", "#34d399", "#fbbf24", "#818cf8", "#f472b6", "#38bdf8"][i % 6],
      size: Math.random() * 5 + 3,
      delay: Math.random() * 0.15,
    }))
  ).current;

  return (
    <div style={{ position: "absolute", left: 11, top: 11, pointerEvents: "none", zIndex: 10 }}>
      {particles.map((p) => (
        <div
          key={p.id}
          style={{
            position: "absolute",
            width: p.size,
            height: p.size,
            borderRadius: p.size > 5 ? 2 : "50%",
            background: p.color,
            opacity: 0,
            transform: `translate(0, 0) rotate(0deg)`,
            animation: `confetti-pop 0.8s ${p.delay}s ease-out forwards`,
            "--tx": `${p.x}px`,
            "--ty": `${p.y}px`,
            "--tr": `${p.r}deg`,
          }}
        />
      ))}
      <style>{`
        @keyframes confetti-pop {
          0% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(0.6); }
          60% { opacity: 1; }
          100% { opacity: 0; transform: translate(var(--tx), var(--ty)) rotate(var(--tr)) scale(0.15); }
        }
      `}</style>
    </div>
  );
}

// --- Task Item ---
function TaskItem({ task, onToggle, onDelete, muted }) {
  const [hovered, setHovered] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const prevDone = useRef(task.done);

  useEffect(() => {
    if (task.done && !prevDone.current) {
      setShowConfetti(true);
      if (!muted) playSound("task-done");
      const t = setTimeout(() => setShowConfetti(false), 950);
      return () => clearTimeout(t);
    }
    prevDone.current = task.done;
  }, [task.done, muted]);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 16px",
        borderRadius: 12,
        background: task.done ? "rgba(52,211,153,0.07)" : "rgba(255,255,255,0.04)",
        border: "1px solid",
        borderColor: task.done ? "rgba(52,211,153,0.18)" : "rgba(255,255,255,0.07)",
        transition: "all 0.25s ease",
        opacity: task.done ? 0.6 : 1,
      }}
    >
      {showConfetti && <MiniConfetti />}
      {/* checkbox */}
      <button
        onClick={() => onToggle(task.id)}
        style={{
          width: 22,
          height: 22,
          borderRadius: 6,
          border: "2px solid",
          borderColor: task.done ? "#34d399" : "rgba(255,255,255,0.25)",
          background: task.done ? "#34d399" : "transparent",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          transition: "all 0.2s ease",
          padding: 0,
        }}
      >
        {task.done && (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path
              d="M2.5 6.5L5 9L9.5 3.5"
              stroke="#0f172a"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>
      <span
        style={{
          flex: 1,
          fontSize: 15,
          fontFamily: "'DM Sans', sans-serif",
          color: task.done ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.88)",
          textDecoration: task.done ? "line-through" : "none",
          letterSpacing: 0.2,
        }}
      >
        {task.text}
      </span>
      {/* delete */}
      <button
        onClick={() => onDelete(task.id)}
        style={{
          background: "none",
          border: "none",
          cursor: "pointer",
          padding: 4,
          opacity: hovered ? 0.7 : 0,
          transition: "opacity 0.2s",
          color: "#ef4444",
          fontSize: 16,
          lineHeight: 1,
        }}
        aria-label="Delete task"
      >
        ✕
      </button>
    </div>
  );
}

// --- Main App ---
export default function PomodoroApp() {
  const [workSecs, setWorkSecs] = useState(25 * 60);
  const [breakSecs, setBreakSecs] = useState(5 * 60);
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [isBreak, setIsBreak] = useState(false);
  const [sessions, setSessions] = useState(0);
  const [tasks, setTasks] = useState([]);
  const [newTask, setNewTask] = useState("");
  const [muted, setMuted] = useState(false);
  const [flash, setFlash] = useState(false);
  const [showCustom, setShowCustom] = useState(false);
  const [customWorkMin, setCustomWorkMin] = useState("25");
  const [customWorkSec, setCustomWorkSec] = useState("0");
  const [customBreakMin, setCustomBreakMin] = useState("5");
  const [customBreakSec, setCustomBreakSec] = useState("0");
  const [autoLoop, setAutoLoop] = useState(false);
  const intervalRef = useRef(null);
  const totalTime = isBreak ? breakSecs : workSecs;
  const progress = 1 - timeLeft / totalTime;

  const applyDuration = useCallback((wSecs, bSecs) => {
    setRunning(false);
    setWorkSecs(wSecs);
    setBreakSecs(bSecs);
    setIsBreak(false);
    setTimeLeft(wSecs);
    setShowCustom(false);
  }, []);

  const applyPreset = useCallback((workM, breakM) => {
    applyDuration(workM * 60, breakM * 60);
  }, [applyDuration]);

  const applyCustom = useCallback(() => {
    const wm = Math.max(0, Math.min(120, parseInt(customWorkMin) || 0));
    const ws = Math.max(0, Math.min(59, parseInt(customWorkSec) || 0));
    const bm = Math.max(0, Math.min(30, parseInt(customBreakMin) || 0));
    const bs = Math.max(0, Math.min(59, parseInt(customBreakSec) || 0));
    const totalWork = Math.max(5, wm * 60 + ws); // minimum 5 seconds
    const totalBreak = Math.max(5, bm * 60 + bs);
    applyDuration(totalWork, totalBreak);
  }, [customWorkMin, customWorkSec, customBreakMin, customBreakSec, applyDuration]);

  // Tick
  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(intervalRef.current);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(intervalRef.current);
  }, [running]);

  // Session complete
  useEffect(() => {
    if (timeLeft === 0 && running) {
      // Play sound & flash
      if (!muted) playSound(isBreak ? "break-done" : "work-done");
      setFlash(true);
      setTimeout(() => setFlash(false), 1200);
      if (!isBreak) {
        setSessions((s) => s + 1);
        setIsBreak(true);
        setTimeLeft(breakSecs);
      } else {
        setIsBreak(false);
        setTimeLeft(workSecs);
      }
      if (autoLoop) {
        // Force interval restart by toggling running
        setRunning(false);
        setTimeout(() => setRunning(true), 50);
      } else {
        setRunning(false);
      }
    }
  }, [timeLeft, running, isBreak, muted, breakSecs, workSecs, autoLoop]);

  const toggle = useCallback(() => setRunning((r) => !r), []);
  const reset = useCallback(() => {
    setRunning(false);
    setTimeLeft(isBreak ? breakSecs : workSecs);
  }, [isBreak, breakSecs, workSecs]);
  const skip = useCallback(() => {
    setRunning(false);
    if (!isBreak) {
      setIsBreak(true);
      setTimeLeft(breakSecs);
    } else {
      setIsBreak(false);
      setTimeLeft(workSecs);
    }
  }, [isBreak, breakSecs, workSecs]);

  const addTask = useCallback(() => {
    const text = newTask.trim();
    if (!text) return;
    setTasks((t) => [...t, { id: uid(), text, done: false }]);
    setNewTask("");
  }, [newTask]);

  const toggleTask = useCallback(
    (id) => setTasks((t) => t.map((x) => (x.id === id ? { ...x, done: !x.done } : x))),
    []
  );
  const deleteTask = useCallback(
    (id) => setTasks((t) => t.filter((x) => x.id !== id)),
    []
  );

  const doneCount = tasks.filter((t) => t.done).length;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(160deg, #0f172a 0%, #1e1b4b 50%, #0f172a 100%)",
        color: "#fff",
        fontFamily: "'DM Sans', sans-serif",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "40px 16px 60px",
      }}
    >
      <link
        href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Mono:wght@700&display=swap"
        rel="stylesheet"
      />

      {/* Flash overlay */}
      {flash && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: isBreak
              ? "radial-gradient(circle, rgba(249,115,22,0.25) 0%, transparent 70%)"
              : "radial-gradient(circle, rgba(52,211,153,0.25) 0%, transparent 70%)",
            pointerEvents: "none",
            zIndex: 100,
            animation: "flashFade 1.2s ease-out forwards",
          }}
        />
      )}
      <style>{`
        @keyframes flashFade {
          0% { opacity: 1; }
          100% { opacity: 0; }
        }
      `}</style>

      {/* Mute toggle */}
      <button
        onClick={() => setMuted((m) => !m)}
        title={muted ? "Unmute sounds" : "Mute sounds"}
        style={{
          position: "fixed",
          top: 16,
          right: 16,
          background: "rgba(255,255,255,0.06)",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 10,
          width: 40,
          height: 40,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          color: "rgba(255,255,255,0.45)",
          fontSize: 18,
          zIndex: 50,
          transition: "all 0.2s ease",
        }}
      >
        {muted ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <line x1="23" y1="9" x2="17" y2="15" />
            <line x1="17" y1="9" x2="23" y2="15" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          </svg>
        )}
      </button>

      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: 8 }}>
        <h1
          style={{
            fontFamily: "'Space Mono', monospace",
            fontSize: 28,
            fontWeight: 700,
            letterSpacing: -1,
            margin: 0,
            background: "linear-gradient(135deg, #f97316, #fb923c, #fbbf24)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          FOCUSFLOW
        </h1>
        <p
          style={{
            fontSize: 13,
            color: "rgba(255,255,255,0.35)",
            margin: "4px 0 0",
            letterSpacing: 3,
            textTransform: "uppercase",
          }}
        >
          Pomodoro Timer
        </p>
      </div>

      {/* Mode pill */}
      <div
        style={{
          marginTop: 20,
          marginBottom: 28,
          padding: "6px 20px",
          borderRadius: 100,
          background: isBreak ? "rgba(52,211,153,0.12)" : "rgba(249,115,22,0.12)",
          border: "1px solid",
          borderColor: isBreak ? "rgba(52,211,153,0.25)" : "rgba(249,115,22,0.25)",
          fontSize: 13,
          fontWeight: 600,
          color: isBreak ? "#34d399" : "#fb923c",
          letterSpacing: 1.5,
          textTransform: "uppercase",
          transition: "all 0.5s ease",
        }}
      >
        {isBreak ? "Break Time" : "Focus Time"}
      </div>

      {/* Duration presets */}
      <div style={{ display: "flex", gap: 8, marginBottom: 24, flexWrap: "wrap", justifyContent: "center" }}>
        {PRESETS.map((p) => {
          const active = workSecs === p.work * 60 && breakSecs === p.brk * 60 && !showCustom;
          return (
            <button
              key={p.label}
              onClick={() => applyPreset(p.work, p.brk)}
              style={{
                padding: "7px 16px",
                borderRadius: 10,
                border: "1px solid",
                borderColor: active ? "rgba(249,115,22,0.5)" : "rgba(255,255,255,0.1)",
                background: active ? "rgba(249,115,22,0.15)" : "rgba(255,255,255,0.04)",
                color: active ? "#fb923c" : "rgba(255,255,255,0.5)",
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                transition: "all 0.2s ease",
                letterSpacing: 0.3,
              }}
            >
              {p.label}
            </button>
          );
        })}
        <button
          onClick={() => setShowCustom((s) => !s)}
          style={{
            padding: "7px 16px",
            borderRadius: 10,
            border: "1px solid",
            borderColor: showCustom ? "rgba(129,140,248,0.5)" : "rgba(255,255,255,0.1)",
            background: showCustom ? "rgba(129,140,248,0.15)" : "rgba(255,255,255,0.04)",
            color: showCustom ? "#818cf8" : "rgba(255,255,255,0.5)",
            fontFamily: "'DM Sans', sans-serif",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            transition: "all 0.2s ease",
            letterSpacing: 0.3,
          }}
        >
          Custom
        </button>
      </div>

      {/* Custom duration panel */}
      {showCustom && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
            marginBottom: 24,
            padding: "16px 20px",
            borderRadius: 14,
            background: "rgba(129,140,248,0.08)",
            border: "1px solid rgba(129,140,248,0.2)",
            width: "100%",
            maxWidth: 340,
          }}
        >
          {/* Work row */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", width: 42 }}>Work</label>
            <input type="number" min="0" max="120" value={customWorkMin} onChange={(e) => setCustomWorkMin(e.target.value)} style={numInputStyle} />
            <span style={unitStyle}>min</span>
            <input type="number" min="0" max="59" value={customWorkSec} onChange={(e) => setCustomWorkSec(e.target.value)} style={numInputStyle} />
            <span style={unitStyle}>sec</span>
          </div>
          {/* Break row */}
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label style={{ fontSize: 13, color: "rgba(255,255,255,0.5)", width: 42 }}>Break</label>
            <input type="number" min="0" max="30" value={customBreakMin} onChange={(e) => setCustomBreakMin(e.target.value)} style={numInputStyle} />
            <span style={unitStyle}>min</span>
            <input type="number" min="0" max="59" value={customBreakSec} onChange={(e) => setCustomBreakSec(e.target.value)} style={numInputStyle} />
            <span style={unitStyle}>sec</span>
          </div>
          <button
            onClick={applyCustom}
            style={{
              padding: "8px 20px",
              borderRadius: 8,
              border: "none",
              background: "#818cf8",
              color: "#fff",
              fontFamily: "'DM Sans', sans-serif",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
              alignSelf: "flex-end",
            }}
          >
            Set
          </button>
        </div>
      )}

      {/* Timer ring */}
      <div style={{ position: "relative", width: 280, height: 280, marginBottom: 32 }}>
        <TimerRing progress={progress} isBreak={isBreak} />
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 56,
              fontWeight: 700,
              letterSpacing: 2,
              lineHeight: 1,
              color: "#fff",
            }}
          >
            {formatTime(timeLeft)}
          </span>
          <span
            style={{
              fontSize: 12,
              color: "rgba(255,255,255,0.3)",
              marginTop: 8,
              letterSpacing: 2,
            }}
          >
            {isBreak ? "RELAX" : "STAY FOCUSED"}
          </span>
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
        <button onClick={reset} style={btnStyle("#334155")}>
          Reset
        </button>
        <button
          onClick={toggle}
          style={{
            ...btnStyle(running ? "#dc2626" : isBreak ? "#059669" : "#ea580c"),
            minWidth: 120,
            fontSize: 16,
            fontWeight: 700,
          }}
        >
          {running ? "Pause" : "Start"}
        </button>
        <button onClick={skip} style={btnStyle("#334155")}>
          Skip
        </button>
      </div>

      {/* Auto-loop toggle */}
      <button
        onClick={() => setAutoLoop((a) => !a)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "8px 18px",
          borderRadius: 100,
          border: "1px solid",
          borderColor: autoLoop ? "rgba(52,211,153,0.4)" : "rgba(255,255,255,0.1)",
          background: autoLoop ? "rgba(52,211,153,0.1)" : "rgba(255,255,255,0.03)",
          color: autoLoop ? "#34d399" : "rgba(255,255,255,0.4)",
          fontFamily: "'DM Sans', sans-serif",
          fontSize: 13,
          fontWeight: 600,
          cursor: "pointer",
          transition: "all 0.25s ease",
          marginBottom: 40,
          letterSpacing: 0.3,
        }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="17 1 21 5 17 9" />
          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
          <polyline points="7 23 3 19 7 15" />
          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
        </svg>
        {autoLoop ? "Loop On" : "Loop Off"}
      </button>

      {/* Sessions badge */}
      <div
        style={{
          display: "flex",
          gap: 24,
          marginBottom: 40,
          fontSize: 14,
          color: "rgba(255,255,255,0.5)",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <div
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 28,
              fontWeight: 700,
              color: "#fb923c",
            }}
          >
            {sessions}
          </div>
          <div style={{ letterSpacing: 1, textTransform: "uppercase", fontSize: 11 }}>
            Sessions
          </div>
        </div>
        <div
          style={{
            width: 1,
            background: "rgba(255,255,255,0.1)",
            alignSelf: "stretch",
          }}
        />
        <div style={{ textAlign: "center" }}>
          <div
            style={{
              fontFamily: "'Space Mono', monospace",
              fontSize: 28,
              fontWeight: 700,
              color: "#34d399",
            }}
          >
            {doneCount}/{tasks.length}
          </div>
          <div style={{ letterSpacing: 1, textTransform: "uppercase", fontSize: 11 }}>
            Tasks Done
          </div>
        </div>
      </div>

      {/* Task section */}
      <div style={{ width: "100%", maxWidth: 420 }}>
        <h2
          style={{
            fontSize: 16,
            fontWeight: 600,
            marginBottom: 14,
            color: "rgba(255,255,255,0.7)",
            letterSpacing: 0.5,
          }}
        >
          Today's Tasks
        </h2>

        {/* Add task */}
        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <input
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addTask()}
            placeholder="Add a task..."
            style={{
              flex: 1,
              padding: "12px 16px",
              borderRadius: 12,
              border: "1px solid rgba(255,255,255,0.1)",
              background: "rgba(255,255,255,0.05)",
              color: "#fff",
              fontSize: 15,
              fontFamily: "'DM Sans', sans-serif",
              outline: "none",
            }}
          />
          <button
            onClick={addTask}
            style={{
              padding: "12px 20px",
              borderRadius: 12,
              border: "none",
              background: "linear-gradient(135deg, #f97316, #ea580c)",
              color: "#fff",
              fontWeight: 700,
              fontSize: 18,
              cursor: "pointer",
              lineHeight: 1,
            }}
          >
            +
          </button>
        </div>

        {/* Task list */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {tasks.length === 0 && (
            <p
              style={{
                textAlign: "center",
                color: "rgba(255,255,255,0.2)",
                fontSize: 14,
                padding: "20px 0",
                fontStyle: "italic",
              }}
            >
              No tasks yet — add one above to get started
            </p>
          )}
          {tasks.map((t) => (
            <TaskItem
              key={t.id}
              task={t}
              onToggle={toggleTask}
              onDelete={deleteTask}
              muted={muted}
            />
          ))}
        </div>
      </div>

      {/* Footer */}
      <div
        style={{
          marginTop: 48,
          fontSize: 11,
          color: "rgba(255,255,255,0.15)",
          letterSpacing: 1,
          textAlign: "center",
        }}
      >
        FOCUSFLOW — Built to help you do deep work
      </div>
    </div>
  );
}

function btnStyle(bg) {
  return {
    padding: "12px 22px",
    borderRadius: 12,
    border: "none",
    background: bg,
    color: "#fff",
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    letterSpacing: 0.5,
    transition: "transform 0.15s ease, opacity 0.2s ease",
  };
}

const numInputStyle = {
  width: 48,
  padding: "6px 4px",
  borderRadius: 8,
  border: "1px solid rgba(255,255,255,0.15)",
  background: "rgba(255,255,255,0.06)",
  color: "#fff",
  fontSize: 14,
  fontFamily: "'DM Sans', sans-serif",
  textAlign: "center",
  outline: "none",
};

const unitStyle = {
  fontSize: 12,
  color: "rgba(255,255,255,0.3)",
  minWidth: 22,
};
