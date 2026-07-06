import { useEffect, useRef, useImperativeHandle, forwardRef, useState } from 'react';
import * as NGL from 'ngl';

const POCKET_COLORS = [
  [0.96, 0.5, 0.0],   // A — orange
  [0.2, 0.7, 1.0],    // B — blue
  [0.6, 0.9, 0.2],    // C — green
  [0.9, 0.3, 0.8],    // D — purple
];

export const ProteinViewer = forwardRef(function ProteinViewer(
  { pdbString, pockets = [], selectedPocket = 0, drugSdf = null, viewMode = 'protein' },
  ref
) {
  const containerRef = useRef();
  const stageRef = useRef(null);
  const compRef = useRef(null);       // protein component
  const drugCompRef = useRef(null);   // drug component
  const shapeCompRef = useRef(null);  // pocket spheres
  const [legVisible, setLegVisible] = useState(true);

  useImperativeHandle(ref, () => ({
    reset: () => stageRef.current?.autoView(500),
  }));

  // Init stage once
  useEffect(() => {
    if (!containerRef.current) return;
    const stage = new NGL.Stage(containerRef.current, {
      backgroundColor: '#0a0f1e',
      quality: 'medium',
    });
    stageRef.current = stage;

    const onResize = () => stage.handleResize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  // Load protein when pdbString changes
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !pdbString) return;

    if (compRef.current) { stage.removeComponent(compRef.current); compRef.current = null; }

    const blob = new Blob([pdbString], { type: 'text/plain' });
    stage.loadFile(blob, { ext: 'pdb' }).then(comp => {
      compRef.current = comp;
      comp.addRepresentation('cartoon', {
        colorScheme: 'bfactor',
        colorScale: 'RdYlGn',
        colorDomain: [0, 100],
        opacity: 0.92,
        smoothSheet: true,
      });
      comp.addRepresentation('surface', {
        colorScheme: 'bfactor',
        colorScale: 'RdYlGn',
        colorDomain: [0, 100],
        opacity: 0.08,
        surfaceType: 'av',
      });
      stage.autoView(600);
    });
  }, [pdbString]);

  // Update pocket spheres when pockets or selection changes
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !pockets.length) return;

    if (shapeCompRef.current) { stage.removeComponent(shapeCompRef.current); shapeCompRef.current = null; }

    const shape = new NGL.Shape('pockets');
    pockets.forEach((p, i) => {
      const color = POCKET_COLORS[i] || [0.7, 0.7, 0.7];
      const isSelected = i === selectedPocket;
      const radius = isSelected ? 5.0 : 3.0;
      const alpha = isSelected ? 1.0 : 0.45;
      shape.addSphere([p.center_x, p.center_y, p.center_z], color, radius, p.label || `Pocket ${i + 1}`);
      if (isSelected) {
        // Larger ghost sphere for glow effect
        shape.addSphere([p.center_x, p.center_y, p.center_z], [...color, alpha * 0.3], radius * 2.2, '');
      }
    });
    const sc = stage.addComponentFromObject(shape);
    sc.addRepresentation('buffer', { opacity: 0.85 });
    shapeCompRef.current = sc;
  }, [pockets, selectedPocket]);

  // Load drug SDF when viewMode is drug or fitpreview
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    if (drugCompRef.current) { stage.removeComponent(drugCompRef.current); drugCompRef.current = null; }

    if (!drugSdf || viewMode === 'protein') return;

    let sdfData = drugSdf;
    if (viewMode === 'fitpreview' && pockets[selectedPocket]) {
      sdfData = translateSdf(drugSdf, pockets[selectedPocket].center_x, pockets[selectedPocket].center_y, pockets[selectedPocket].center_z);
    }

    if (!sdfData) return;
    const blob = new Blob([sdfData], { type: 'text/plain' });
    stage.loadFile(blob, { ext: 'sdf' }).then(comp => {
      drugCompRef.current = comp;
      comp.addRepresentation('ball+stick', {
        colorScheme: 'element',
        colorValue: '#ffb340',
        multipleBond: true,
        bondScale: 0.3,
        radiusScale: 0.5,
      });
      if (viewMode === 'drug') stage.autoView(400);
    });
  }, [drugSdf, viewMode, selectedPocket, pockets]);

  const placeholder = (
    <div style={{
      width: '100%', height: '100%', background: '#0a0f1e',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 12, color: '#334155',
    }}>
      <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="28" stroke="#1e3a5f" strokeWidth="2" strokeDasharray="6 4" />
        <circle cx="32" cy="32" r="6" fill="#1e3a5f" />
        {[0, 60, 120, 180, 240, 300].map(a => {
          const r = 18, rad = a * Math.PI / 180;
          return <circle key={a} cx={32 + r * Math.cos(rad)} cy={32 + r * Math.sin(rad)} r="3" fill="#1e3a5f" />;
        })}
      </svg>
      <span style={{ fontSize: 13 }}>3D viewer loads after analysis starts</span>
    </div>
  );

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      {!pdbString && placeholder}

      {/* Legend */}
      {pdbString && legVisible && (
        <div style={{
          position: 'absolute', bottom: 12, left: 12,
          background: 'rgba(0,0,0,0.72)', borderRadius: 8, padding: '8px 12px',
          backdropFilter: 'blur(4px)',
        }}>
          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 4 }}>Confidence (pLDDT)</div>
          <div style={{ display: 'flex', gap: 10 }}>
            {[['#22c55e', '≥90'], ['#eab308', '70–90'], ['#f97316', '50–70'], ['#ef4444', '<50']].map(([c, l]) => (
              <div key={l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <div style={{ width: 10, height: 10, borderRadius: 2, background: c }} />
                <span style={{ fontSize: 10, color: '#94a3b8' }}>{l}</span>
              </div>
            ))}
          </div>
          {viewMode !== 'protein' && (
            <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
              <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#ffb340' }} />
              <span style={{ fontSize: 10, color: '#94a3b8' }}>Drug molecule</span>
            </div>
          )}
        </div>
      )}

      {/* Pocket badges */}
      {pockets.length > 0 && (
        <div style={{
          position: 'absolute', top: 12, right: 12,
          display: 'flex', flexDirection: 'column', gap: 4,
        }}>
          {pockets.slice(0, 4).map((p, i) => {
            const clr = `rgb(${(POCKET_COLORS[i] || [0.7, 0.7, 0.7]).map(v => Math.round(v * 255)).join(',')})`;
            return (
              <div key={i} style={{
                background: 'rgba(0,0,0,0.7)', borderRadius: 6,
                padding: '4px 8px', display: 'flex', alignItems: 'center', gap: 6,
                border: `1px solid ${i === selectedPocket ? clr : 'transparent'}`,
              }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: clr }} />
                <span style={{ fontSize: 11, color: '#e2e8f0' }}>Pocket {p.label || chr(65 + i)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

// Translate SDF atom coordinates to place drug centroid at target point
function translateSdf(sdf, tx, ty, tz) {
  if (!sdf) return sdf;
  const lines = sdf.split('\n');
  if (lines.length < 5) return sdf;
  const countsLine = lines[3];
  const atomCount = parseInt(countsLine.substring(0, 3));
  if (isNaN(atomCount) || atomCount <= 0) return sdf;

  let sumX = 0, sumY = 0, sumZ = 0;
  for (let i = 4; i < 4 + atomCount && i < lines.length; i++) {
    sumX += parseFloat(lines[i].substring(0, 10)) || 0;
    sumY += parseFloat(lines[i].substring(10, 20)) || 0;
    sumZ += parseFloat(lines[i].substring(20, 30)) || 0;
  }
  const cx = sumX / atomCount, cy = sumY / atomCount, cz = sumZ / atomCount;
  const dx = tx - cx, dy = ty - cy, dz = tz - cz;

  const out = lines.slice(0, 4);
  for (let i = 4; i < 4 + atomCount && i < lines.length; i++) {
    const x = (parseFloat(lines[i].substring(0, 10)) + dx).toFixed(4).padStart(10);
    const y = (parseFloat(lines[i].substring(10, 20)) + dy).toFixed(4).padStart(10);
    const z = (parseFloat(lines[i].substring(20, 30)) + dz).toFixed(4).padStart(10);
    out.push(x + y + z + lines[i].substring(30));
  }
  for (let i = 4 + atomCount; i < lines.length; i++) out.push(lines[i]);
  return out.join('\n');
}

function chr(n) { return String.fromCharCode(n); }
