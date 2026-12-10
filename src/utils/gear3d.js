// Procedural 3D rental gear geometry & lightweight binary glTF (.glb) mesh parser

function buildBoxMesh(cx, cy, cz, sx, sy, sz, color) {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const vertices = [
    [cx - hx, cy - hy, cz - hz],
    [cx + hx, cy - hy, cz - hz],
    [cx + hx, cy + hy, cz - hz],
    [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz],
    [cx + hx, cy - hy, cz + hz],
    [cx + hx, cy + hy, cz + hz],
    [cx - hx, cy + hy, cz + hz]
  ];
  const faces = [
    [0, 3, 2, 1],
    [4, 5, 6, 7],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [1, 2, 6, 5],
    [3, 0, 4, 7]
  ];
  return { vertices, faces: faces.map((idx) => ({ idx, color })) };
}

function buildCylinderMesh(cx, cy, cz, radius, length, axis = 'z', segments = 14, color = '#1E2A2F') {
  const vertices = [];
  const faces = [];
  const half = length / 2;

  for (let ring = 0; ring < 2; ring += 1) {
    const offset = ring === 0 ? -half : half;
    for (let i = 0; i < segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      const u = Math.cos(a) * radius;
      const v = Math.sin(a) * radius;
      if (axis === 'z') vertices.push([cx + u, cy + v, cz + offset]);
      else if (axis === 'y') vertices.push([cx + u, cy + offset, cz + v]);
      else vertices.push([cx + offset, cy + u, cz + v]);
    }
  }

  for (let i = 0; i < segments; i += 1) {
    const next = (i + 1) % segments;
    const a = i;
    const b = next;
    const c = segments + next;
    const d = segments + i;
    faces.push({ idx: [a, b, c, d], color });
  }

  const backCap = [];
  const frontCap = [];
  for (let i = 0; i < segments; i += 1) {
    backCap.push(segments - 1 - i);
    frontCap.push(segments + i);
  }
  faces.push({ idx: backCap, color });
  faces.push({ idx: frontCap, color });

  return { vertices, faces };
}

function buildDomeMesh(cx, cy, cz, radius, height, color = '#14505C', accent = '#F2B134') {
  const vertices = [[cx, cy + height, cz]];
  const faces = [];
  const rings = 3;
  const segs = 10;

  for (let r = 1; r <= rings; r += 1) {
    const phi = (r / rings) * (Math.PI / 2);
    const y = cy + Math.cos(phi) * height;
    const rad = Math.sin(phi) * radius;
    for (let s = 0; s < segs; s += 1) {
      const theta = (s / segs) * Math.PI * 2;
      vertices.push([cx + Math.cos(theta) * rad, y, cz + Math.sin(theta) * rad]);
    }
  }

  for (let s = 0; s < segs; s += 1) {
    const next = (s + 1) % segs;
    faces.push({ idx: [0, 1 + next, 1 + s], color: accent });
  }

  for (let r = 1; r < rings; r += 1) {
    const startA = 1 + (r - 1) * segs;
    const startB = 1 + r * segs;
    for (let s = 0; s < segs; s += 1) {
      const next = (s + 1) % segs;
      faces.push({
        idx: [startA + s, startA + next, startB + next, startB + s],
        color: s === 0 && r === rings - 1 ? '#FAF5EC' : color
      });
    }
  }

  const baseStart = 1 + (rings - 1) * segs;
  const baseIdx = [];
  for (let s = segs - 1; s >= 0; s -= 1) baseIdx.push(baseStart + s);
  faces.push({ idx: baseIdx, color: '#1E2A2F' });

  return { vertices, faces };
}

function mergeParts(parts) {
  const vertices = [];
  const faces = [];
  for (const part of parts) {
    const baseOffset = vertices.length;
    for (const v of part.vertices) vertices.push(v);
    for (const f of part.faces) {
      faces.push({
        idx: f.idx.map((i) => i + baseOffset),
        color: f.color
      });
    }
  }
  return { vertices, faces };
}

export const GEAR_3D_PRESETS = [
  {
    id: 'camera',
    label: 'Cinema Camera Rig',
    category: 'cameras',
    badge: '4K Pro Kit',
    mesh: mergeParts([
      buildBoxMesh(0, 0, -0.18, 1.35, 0.9, 0.82, '#1E2A2F'),
      buildBoxMesh(0, 0.56, -0.12, 0.72, 0.24, 0.55, '#14505C'),
      buildBoxMesh(0.45, 0.78, -0.1, 0.18, 0.22, 0.75, '#1E2A2F'),
      buildBoxMesh(0.18, 0.88, -0.1, 0.65, 0.14, 0.18, '#F2B134'),
      buildCylinderMesh(0, -0.02, 0.55, 0.34, 0.75, 'z', 16, '#14505C'),
      buildCylinderMesh(0, -0.02, 0.96, 0.28, 0.12, 'z', 16, '#F2B134'),
      buildBoxMesh(-0.56, -0.05, 0.15, 0.18, 0.62, 0.34, '#D9674A')
    ])
  },
  {
    id: 'drone',
    label: 'FPV Cinewhoop Drone',
    category: 'drones',
    badge: '4K Stabilized',
    mesh: mergeParts([
      buildBoxMesh(0, 0.04, 0, 0.68, 0.26, 1.0, '#14505C'),
      buildBoxMesh(0, -0.15, 0.42, 0.34, 0.24, 0.34, '#1E2A2F'),
      buildCylinderMesh(0, -0.15, 0.62, 0.11, 0.1, 'z', 12, '#F2B134'),
      buildBoxMesh(0.68, 0.04, 0.68, 0.95, 0.09, 0.14, '#1E2A2F'),
      buildBoxMesh(-0.68, 0.04, 0.68, 0.95, 0.09, 0.14, '#1E2A2F'),
      buildBoxMesh(0.68, 0.04, -0.68, 0.95, 0.09, 0.14, '#1E2A2F'),
      buildBoxMesh(-0.68, 0.04, -0.68, 0.95, 0.09, 0.14, '#1E2A2F'),
      buildCylinderMesh(0.95, 0.14, 0.85, 0.44, 0.05, 'y', 14, '#F2B134'),
      buildCylinderMesh(-0.95, 0.14, 0.85, 0.44, 0.05, 'y', 14, '#F2B134'),
      buildCylinderMesh(0.95, 0.14, -0.85, 0.44, 0.05, 'y', 14, '#8CD843'),
      buildCylinderMesh(-0.95, 0.14, -0.85, 0.44, 0.05, 'y', 14, '#8CD843')
    ])
  },
  {
    id: 'audio',
    label: 'Studio Audio Monitor',
    category: 'audio',
    badge: 'Pro Condenser',
    mesh: mergeParts([
      buildCylinderMesh(0, -0.58, 0, 0.56, 0.1, 'y', 16, '#1E2A2F'),
      buildCylinderMesh(0, -0.22, 0, 0.09, 0.68, 'y', 10, '#14505C'),
      buildBoxMesh(0, 0.16, 0, 0.48, 0.16, 0.48, '#14505C'),
      buildCylinderMesh(0, 0.55, 0, 0.27, 0.66, 'y', 16, '#1E2A2F'),
      buildCylinderMesh(0, 0.72, 0, 0.29, 0.34, 'y', 16, '#F2B134'),
      buildBoxMesh(0, 0.32, 0.32, 0.14, 0.14, 0.2, '#D9674A')
    ])
  },
  {
    id: 'camping',
    label: 'Geodesic 4P Dome Tent',
    category: 'camping',
    badge: 'Weatherproof',
    mesh: mergeParts([
      buildDomeMesh(0, -0.55, 0, 1.18, 1.15, '#14505C', '#F2B134'),
      buildBoxMesh(0, -0.35, 1.04, 0.54, 0.4, 0.38, '#D9674A')
    ])
  }
];

function readComponentValue(view, offset, componentType) {
  if (componentType === 5126) return view.getFloat32(offset, true);
  if (componentType === 5123) return view.getUint16(offset, true);
  if (componentType === 5125) return view.getUint32(offset, true);
  if (componentType === 5121) return view.getUint8(offset);
  if (componentType === 5122) return view.getInt16(offset, true);
  if (componentType === 5120) return view.getInt8(offset);
  return 0;
}

function componentSize(componentType) {
  if (componentType === 5126 || componentType === 5125) return 4;
  if (componentType === 5123 || componentType === 5122) return 2;
  return 1;
}

function linearChannelToHex(c) {
  const srgb = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  const clamped = Math.max(0, Math.min(255, Math.round(srgb * 255)));
  return clamped.toString(16).padStart(2, '0');
}

function materialHex(gltf, materialIndex, fallbackHex) {
  const mat = Array.isArray(gltf.materials) ? gltf.materials[materialIndex] : null;
  const baseColor = mat?.pbrMetallicRoughness?.baseColorFactor;
  if (!Array.isArray(baseColor) || baseColor.length < 3) return fallbackHex;
  return `#${linearChannelToHex(baseColor[0])}${linearChannelToHex(baseColor[1])}${linearChannelToHex(baseColor[2])}`;
}

/**
 * Parses a binary glTF 2.0 (.glb) ArrayBuffer in-browser with zero external deps.
 * Returns normalized mesh geometry (capped for smooth 60fps Canvas rendering) + metadata.
 */
export function parseGlbBuffer(arrayBuffer, fileName = 'model.glb') {
  if (!arrayBuffer || arrayBuffer.byteLength < 20) {
    throw new Error('File is too small to be a valid .glb asset.');
  }
  const view = new DataView(arrayBuffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  if (magic !== 0x46546c67 || version !== 2) {
    throw new Error('Only glTF 2.0 binary (.glb) files are supported.');
  }

  let offset = 12;
  let gltf = null;
  let binOffset = 0;
  let binLength = 0;

  while (offset + 8 <= arrayBuffer.byteLength) {
    const chunkLen = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const dataStart = offset + 8;
    if (chunkType === 0x4e4f534a) {
      const jsonText = new TextDecoder().decode(new Uint8Array(arrayBuffer, dataStart, chunkLen));
      gltf = JSON.parse(jsonText);
    } else if (chunkType === 0x004e4942) {
      binOffset = dataStart;
      binLength = chunkLen;
    }
    offset = dataStart + chunkLen;
  }

  if (!gltf) throw new Error('Missing JSON chunk inside .glb file.');

  const meshes = Array.isArray(gltf.meshes) ? gltf.meshes : [];
  const accessors = Array.isArray(gltf.accessors) ? gltf.accessors : [];
  const bufferViews = Array.isArray(gltf.bufferViews) ? gltf.bufferViews : [];

  const vertices = [];
  const faces = [];
  let totalTriangles = 0;
  const maxRenderFaces = 5000;
  const palette = ['#14505C', '#F2B134', '#8CD843', '#D9674A', '#1E2A2F'];

  for (let mIdx = 0; mIdx < meshes.length; mIdx += 1) {
    const primitives = meshes[mIdx].primitives || [];
    for (let pIdx = 0; pIdx < primitives.length; pIdx += 1) {
      const prim = primitives[pIdx];
      const posAccIdx = prim.attributes?.POSITION;
      if (posAccIdx === undefined || binLength === 0) continue;

      const posAcc = accessors[posAccIdx];
      const posBv = bufferViews[posAcc?.bufferView];
      if (!posAcc || !posBv || posAcc.componentType !== 5126) continue;

      const stride = posBv.byteStride || 12;
      const startByte = binOffset + (posBv.byteOffset || 0) + (posAcc.byteOffset || 0);
      const vertBase = vertices.length;

      for (let i = 0; i < posAcc.count; i += 1) {
        const ptr = startByte + i * stride;
        if (ptr + 12 > arrayBuffer.byteLength) break;
        vertices.push([
          view.getFloat32(ptr, true),
          view.getFloat32(ptr + 4, true),
          view.getFloat32(ptr + 8, true)
        ]);
      }

      const fallbackColor = palette[(mIdx + pIdx) % palette.length];
      const color =
        prim.material !== undefined
          ? materialHex(gltf, prim.material, fallbackColor)
          : fallbackColor;
      if (prim.indices !== undefined) {
        const idxAcc = accessors[prim.indices];
        const idxBv = bufferViews[idxAcc?.bufferView];
        if (!idxAcc || !idxBv) continue;
        const cSize = componentSize(idxAcc.componentType);
        const idxStride = idxBv.byteStride || cSize;
        const idxStart = binOffset + (idxBv.byteOffset || 0) + (idxAcc.byteOffset || 0);
        const triCount = Math.floor(idxAcc.count / 3);
        totalTriangles += triCount;
        const step = Math.max(1, Math.ceil(triCount / maxRenderFaces));

        for (let t = 0; t < triCount; t += step) {
          if (faces.length >= maxRenderFaces) break;
          const b0 = idxStart + t * 3 * idxStride;
          const b1 = idxStart + (t * 3 + 1) * idxStride;
          const b2 = idxStart + (t * 3 + 2) * idxStride;
          if (b2 + cSize > arrayBuffer.byteLength) break;
          const a = vertBase + readComponentValue(view, b0, idxAcc.componentType);
          const b = vertBase + readComponentValue(view, b1, idxAcc.componentType);
          const c = vertBase + readComponentValue(view, b2, idxAcc.componentType);
          if (a < vertices.length && b < vertices.length && c < vertices.length) {
            faces.push({ idx: [a, b, c], color });
          }
        }
      } else {
        const triCount = Math.floor(posAcc.count / 3);
        totalTriangles += triCount;
        const step = Math.max(1, Math.ceil(triCount / maxRenderFaces));
        for (let t = 0; t < triCount; t += step) {
          if (faces.length >= maxRenderFaces) break;
          faces.push({
            idx: [vertBase + t * 3, vertBase + t * 3 + 1, vertBase + t * 3 + 2],
            color
          });
        }
      }
    }
  }

  // Center and normalize bounding box to [-1.1, 1.1] for viewport framing
  if (vertices.length > 0) {
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    for (const [x, y, z] of vertices) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;
    const span = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 0.0001);
    const scale = 2.1 / span;
    for (let i = 0; i < vertices.length; i += 1) {
      vertices[i] = [
        (vertices[i][0] - cx) * scale,
        (vertices[i][1] - cy) * scale,
        (vertices[i][2] - cz) * scale
      ];
    }
  }

  return {
    fileName,
    mesh: { vertices, faces },
    stats: {
      meshes: meshes.length,
      nodes: Array.isArray(gltf.nodes) ? gltf.nodes.length : 0,
      materials: Array.isArray(gltf.materials) ? gltf.materials.length : 0,
      vertices: vertices.length,
      triangles: totalTriangles || faces.length
    }
  };
}
