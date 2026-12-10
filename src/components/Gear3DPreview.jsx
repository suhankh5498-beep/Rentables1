import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { GEAR_3D_PRESETS, parseGlbBuffer } from '../utils/gear3d';

const RENDER_MODES = [
  { id: 'studio', label: 'Studio' },
  { id: 'clay', label: 'Clay' },
  { id: 'wireframe', label: 'Wireframe' }
];

function shadeHex(hex, intensity) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r * intensity)}, ${clamp(g * intensity)}, ${clamp(b * intensity)})`;
}

export default function Gear3DPreview({ initialCategory = 'camera', glbUrl = '' }) {
  const canvasRef = useRef(null);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const fileInputRef = useRef(null);

  const [selectedPresetId, setSelectedPresetId] = useState(
    GEAR_3D_PRESETS.some((p) => p.id === initialCategory) ? initialCategory : 'camera'
  );
  const [customAsset, setCustomAsset] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [renderMode, setRenderMode] = useState('studio');
  const [autoRotate, setAutoRotate] = useState(true);
  const [rotation, setRotation] = useState({ yaw: -0.62, pitch: 0.36 });
  const [zoom, setZoom] = useState(1.0);
  const [viewportTick, setViewportTick] = useState(0);

  const activePreset =
    GEAR_3D_PRESETS.find((p) => p.id === selectedPresetId) || GEAR_3D_PRESETS[0];
  const activeMesh = customAsset ? customAsset.mesh : activePreset.mesh;

  // Attach non-passive wheel zoom and resize observer on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const handleWheel = (e) => {
      e.preventDefault();
      setZoom((prev) => Math.max(0.6, Math.min(2.0, prev - e.deltaY * 0.001)));
    };
    canvas.addEventListener('wheel', handleWheel, { passive: false });

    let observer;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => setViewportTick((t) => t + 1));
      observer.observe(canvas);
    }

    return () => {
      canvas.removeEventListener('wheel', handleWheel);
      if (observer) observer.disconnect();
    };
  }, []);

  // Optional auto-load when a Blender-exported .glb URL is passed in
  const loadGlbFromUrl = async (url, label) => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Unable to fetch ${url}`);
      const buf = await res.arrayBuffer();
      const parsed = parseGlbBuffer(buf, label || url.split('/').pop() || 'blender-asset.glb');
      setCustomAsset(parsed);
      setLoadError('');
      setRotation({ yaw: -0.62, pitch: 0.36 });
      setZoom(1.0);
    } catch (err) {
      setLoadError(err.message);
    }
  };

  useEffect(() => {
    if (!glbUrl) return undefined;
    void loadGlbFromUrl(glbUrl);
    return undefined;
  }, [glbUrl]);

  // Turntable auto-rotation loop
  useEffect(() => {
    if (!autoRotate) return undefined;
    let frameId;
    const tick = () => {
      if (!dragRef.current.active) {
        setRotation((prev) => ({ ...prev, yaw: prev.yaw + 0.008 }));
      }
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [autoRotate]);

  // 3D projection & painter's algorithm rendering on <canvas>
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 420;
    const height = canvas.clientHeight || 300;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Studio backdrop
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      20,
      width * 0.5,
      height * 0.5,
      width * 0.72
    );
    grad.addColorStop(0, '#1B6472');
    grad.addColorStop(1, '#0E2930');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle Blender viewport grid floor
    const cosY = Math.cos(rotation.yaw);
    const sinY = Math.sin(rotation.yaw);
    const cosX = Math.cos(rotation.pitch);
    const sinX = Math.sin(rotation.pitch);
    const fov = Math.min(width, height) * 0.92 * zoom;
    const camDist = 4.2;

    const project = ([vx, vy, vz]) => {
      const rx = vx * cosY - vz * sinY;
      const rz = vx * sinY + vz * cosY;
      const ry = vy * cosX - rz * sinX;
      const fz = vy * sinX + rz * cosX;
      const depth = camDist - fz;
      const scale = fov / Math.max(0.5, depth);
      return {
        x: width / 2 + rx * scale,
        y: height / 2 - ry * scale,
        z: fz,
        rx,
        ry,
        fz
      };
    };

    ctx.strokeStyle = 'rgba(250, 245, 236, 0.08)';
    ctx.lineWidth = 1;
    for (let g = -2; g <= 2; g += 0.5) {
      const a = project([g, -0.82, -2]);
      const b = project([g, -0.82, 2]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const c = project([-2, -0.82, g]);
      const d = project([2, -0.82, g]);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    const projectedVerts = activeMesh.vertices.map(project);
    const lightDir = [0.45, 0.72, -0.52];
    const lightLen = Math.hypot(...lightDir);
    const lx = lightDir[0] / lightLen;
    const ly = lightDir[1] / lightLen;
    const lz = lightDir[2] / lightLen;

    const sortedFaces = activeMesh.faces
      .map((face) => {
        const pts = face.idx.map((i) => projectedVerts[i]).filter(Boolean);
        if (pts.length < 3) return null;
        const avgZ = pts.reduce((acc, p) => acc + p.z, 0) / pts.length;

        const p0 = pts[0];
        const p1 = pts[1];
        const p2 = pts[2];
        const ux = p1.rx - p0.rx;
        const uy = p1.ry - p0.ry;
        const uz = p1.fz - p0.fz;
        const vx = p2.rx - p0.rx;
        const vy = p2.ry - p0.ry;
        const vz = p2.fz - p0.fz;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const dot = Math.abs((nx / nLen) * lx + (ny / nLen) * ly + (nz / nLen) * lz);
        const shade = 0.42 + dot * 0.72;

        return { pts, avgZ, color: face.color, shade };
      })
      .filter(Boolean)
      .sort((a, b) => a.avgZ - b.avgZ);

    for (const face of sortedFaces) {
      ctx.beginPath();
      ctx.moveTo(face.pts[0].x, face.pts[0].y);
      for (let i = 1; i < face.pts.length; i += 1) {
        ctx.lineTo(face.pts[i].x, face.pts[i].y);
      }
      ctx.closePath();

      if (renderMode === 'wireframe') {
        ctx.fillStyle = 'rgba(20, 80, 92, 0.14)';
        ctx.fill();
        ctx.strokeStyle = '#F2B134';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else {
        const baseColor = renderMode === 'clay' ? '#E7DDD0' : face.color;
        ctx.fillStyle = shadeHex(baseColor, face.shade);
        ctx.fill();
        ctx.strokeStyle =
          renderMode === 'clay' ? 'rgba(30, 42, 47, 0.25)' : 'rgba(250, 245, 236, 0.12)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    ctx.restore();
  }, [activeMesh, rotation, zoom, renderMode, viewportTick]);

  const handleFileLoad = async (file) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseGlbBuffer(buffer, file.name);
      setCustomAsset(parsed);
      setLoadError('');
      setRotation({ yaw: -0.62, pitch: 0.36 });
      setZoom(1.0);
    } catch (err) {
      setLoadError(err.message || 'Could not parse .glb file');
    }
  };

  return (
    <section
      aria-label="3D Gear Inspection Lab"
      className="bg-white rounded-3xl border border-[#14505C]/15 shadow-sm overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Interactive 3D Viewport */}
        <div className="lg:col-span-7 relative bg-[#0E2930] min-h-[290px] sm:min-h-[340px]">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.lastX;
              const dy = e.clientY - dragRef.current.lastY;
              dragRef.current.lastX = e.clientX;
              dragRef.current.lastY = e.clientY;
              setRotation((prev) => ({
                yaw: prev.yaw + dx * 0.01,
                pitch: Math.max(-1.2, Math.min(1.2, prev.pitch + dy * 0.01))
              }));
            }}
            onPointerUp={() => {
              dragRef.current.active = false;
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = e.dataTransfer?.files?.[0];
              if (dropped) void handleFileLoad(dropped);
            }}
            className="w-full h-full block cursor-grab active:cursor-grabbing touch-none"
          />

          {/* Top Viewport Badges */}
          <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2 pointer-events-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <span className="px-2.5 py-1 rounded-full bg-[#1E2A2F]/85 backdrop-blur-xs border border-white/15 text-[#F2B134] text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1">
                <span className="material-symbols-outlined text-[13px]">view_in_ar</span>
                Blender 3D Viewport
              </span>
              <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-[#8CD843] text-[#1E2A2F] text-[10px] font-extrabold">
                {customAsset ? customAsset.fileName : activePreset.badge}
              </span>
            </div>

            <div className="flex items-center gap-1 bg-[#1E2A2F]/85 backdrop-blur-xs p-1 rounded-full border border-white/15 pointer-events-auto">
              {RENDER_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setRenderMode(m.id)}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                    renderMode === m.id
                      ? 'bg-[#F2B134] text-[#1E2A2F]'
                      : 'text-[#FAF5EC]/80 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Orbit Controls */}
          <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold text-[#FAF5EC]/75 bg-[#1E2A2F]/75 px-2.5 py-1 rounded-full border border-white/10">
              Drag to orbit · Scroll to zoom · Drop .glb
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                  autoRotate
                    ? 'bg-[#14505C] text-[#FAF5EC] border-[#8CD843]/50'
                    : 'bg-[#1E2A2F]/85 text-[#FAF5EC]/75 border-white/15'
                }`}
              >
                {autoRotate ? 'Spin On' : 'Spin Off'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRotation({ yaw: -0.62, pitch: 0.36 });
                  setZoom(1.0);
                }}
                aria-label="Reset 3D view"
                className="px-2.5 py-1 rounded-full bg-[#1E2A2F]/85 text-[#FAF5EC] border border-white/15 text-[10px] font-bold hover:bg-[#14505C]"
              >
                Reset
              </button>
            </div>
          </div>
        </div>

        {/* Right: Gear Presets + Blender Lab MCP .glb Bridge */}
        <div className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between gap-5 bg-[#FAF5EC]/45">
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[#14505C]">
                <span className="material-symbols-outlined text-[16px] text-[#D9674A]">deployed_code</span>
                <span>360° Gear Inspection Preview</span>
              </div>
              <h2 className="font-heading font-extrabold text-xl sm:text-2xl text-[#1E2A2F] mt-1">
                {customAsset ? customAsset.fileName : activePreset.label}
              </h2>
              <p className="text-xs text-[#1E2A2F]/70 mt-1">
                Inspect hardware geometry before paying 50% escrow, or preview binary{' '}
                <code className="px-1.5 py-0.5 rounded bg-[#EFE7D6] text-[#14505C] font-semibold">.glb</code>{' '}
                models exported via <code className="px-1.5 py-0.5 rounded bg-[#EFE7D6] text-[#14505C] font-semibold">/blender-mcp</code>.
              </p>
            </div>

            {/* Category 3D Presets */}
            <div>
              <span className="block text-[10px] font-extrabold uppercase tracking-wider text-[#1E2A2F]/60 mb-2">
                Select Gear Model
              </span>
              <div className="flex flex-wrap gap-2">
                {GEAR_3D_PRESETS.map((preset) => {
                  const active = !customAsset && selectedPresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setCustomAsset(null);
                        setLoadError('');
                        setSelectedPresetId(preset.id);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                        active
                          ? 'bg-[#14505C] text-[#FAF5EC] border-[#14505C] shadow-xs'
                          : 'bg-white text-[#1E2A2F] border-[#14505C]/15 hover:border-[#14505C]/45'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => void loadGlbFromUrl('/public/models/cat.glb', 'cat.glb')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    customAsset?.fileName === 'cat.glb'
                      ? 'bg-[#D9674A] text-white border-[#D9674A] shadow-xs'
                      : 'bg-white text-[#1E2A2F] border-[#14505C]/15 hover:border-[#D9674A]'
                  }`}
                >
                  Blender Cat (.glb)
                </button>
              </div>
            </div>

            {/* Mesh & GLB Telemetry */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white rounded-xl p-2.5 border border-[#14505C]/12">
                <span className="block text-[10px] font-semibold text-[#1E2A2F]/55">Vertices</span>
                <span className="font-heading font-extrabold text-sm text-[#14505C]">
                  {customAsset ? customAsset.stats.vertices : activeMesh.vertices.length}
                </span>
              </div>
              <div className="bg-white rounded-xl p-2.5 border border-[#14505C]/12">
                <span className="block text-[10px] font-semibold text-[#1E2A2F]/55">Faces</span>
                <span className="font-heading font-extrabold text-sm text-[#14505C]">
                  {customAsset ? customAsset.stats.triangles : activeMesh.faces.length}
                </span>
              </div>
              <div className="bg-white rounded-xl p-2.5 border border-[#14505C]/12">
                <span className="block text-[10px] font-semibold text-[#1E2A2F]/55">Source</span>
                <span className="font-heading font-extrabold text-sm text-[#D9674A]">
                  {customAsset ? 'GLB' : 'Studio'}
                </span>
              </div>
            </div>

            {loadError && (
              <div className="rounded-xl bg-[#D9674A]/10 border border-[#D9674A]/30 px-3 py-2 text-[11px] font-semibold text-[#D9674A]">
                {loadError}
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#14505C]/10">
            <Link
              to={`/browse?category=${customAsset ? 'all' : activePreset.category}`}
              className="px-5 py-2.5 rounded-full bg-[#14505C] hover:bg-[#0f3f49] text-[#FAF5EC] text-xs font-extrabold transition-colors shadow-xs"
            >
              Browse {customAsset ? 'Verified Gear' : activePreset.category.toUpperCase()} →
            </Link>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2.5 rounded-full bg-[#F2B134] hover:bg-[#e3a327] text-[#1E2A2F] text-xs font-extrabold transition-colors flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">upload_file</span>
              Load Blender .glb
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".glb"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleFileLoad(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
