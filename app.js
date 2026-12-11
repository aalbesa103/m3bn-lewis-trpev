/**
 * app.js — Interfaz Web Interactiva de Lewis + TRPEV (VSEPR)
 *   • Diagrama de Lewis 2D HiDPI (enlaces σ/π, pares solitarios, cargas formales, corchetes iónicos y resonancia)
 *   • Visor 3D WebGL (Three.js local): Poliedro ideal, átomos CPK, enlaces múltiples, lóbulos de pares libres E y vector dipolo μ
 *   • Modo Práctica / Autoevaluación con puntaje + Tabla Maestra AXₙEₘ (SN = 2..6)
 *
 * Grupo M3BN · INIFTA (UNLP · CONICET) — Dr. Alberto G. Albesa (https://m3bn.github.io/)
 */

let currentModel = null;
let currentStage = 3; // 1 = Poliedro ideal, 2 = Ideal + Pares E, 3 = TRPEV Real + Dipolo
let stage3D = null;
let rotX = 0.35, rotY = -0.55, zoomFactor = 1.0;

// Quiz state
let quizModel = null;
let quizCorrect = 0, quizTotal = 0;

// ============================================================================
// VISOR 3D WEBGL THREE.JS PARA MODELO TRPEV
// ============================================================================
class TRPEVStage {
  constructor(mountEl) {
    this.mountEl = mountEl;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    this.camera.position.set(0, 0, 7.5);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "default" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x070b14, 1);
    const dom = this.renderer.domElement;
    dom.style.position = "absolute";
    dom.style.inset = "0";
    dom.style.width = "100%";
    dom.style.height = "100%";
    dom.style.display = "block";
    mountEl.innerHTML = "";
    mountEl.appendChild(dom);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const l1 = new THREE.DirectionalLight(0xffffff, 0.95);
    l1.position.set(-4, 6, 8);
    this.scene.add(l1);
    const l2 = new THREE.DirectionalLight(0x93c5fd, 0.45);
    l2.position.set(5, -5, 6);
    this.scene.add(l2);

    this.root = new THREE.Group();
    this.scene.add(this.root);

    // Interacción táctil (1 dedo rotar, 2 dedos pellizco zoom) y mouse
    const ptrs = new Map();
    let prevPinch = 0;
    dom.addEventListener("pointerdown", e => {
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { dom.setPointerCapture(e.pointerId); } catch (_) {}
      if (ptrs.size === 2) {
        const [p1, p2] = [...ptrs.values()];
        prevPinch = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      }
    });
    dom.addEventListener("pointermove", e => {
      if (!ptrs.has(e.pointerId)) return;
      const prev = ptrs.get(e.pointerId);
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) {
        rotY += dx * 0.011;
        rotX += dy * 0.011;
        this.applyCamera();
      } else if (ptrs.size === 2) {
        const [p1, p2] = [...ptrs.values()];
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (prevPinch > 5) {
          zoomFactor = Math.max(0.55, Math.min(2.4, zoomFactor * (dist / prevPinch)));
          this.applyCamera();
        }
        prevPinch = dist;
      }
    });
    const endPtr = e => {
      ptrs.delete(e.pointerId);
      if (ptrs.size < 2) prevPinch = 0;
    };
    dom.addEventListener("pointerup", endPtr);
    dom.addEventListener("pointercancel", endPtr);
    dom.addEventListener("wheel", e => {
      e.preventDefault();
      zoomFactor = Math.max(0.55, Math.min(2.4, zoomFactor * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
      this.applyCamera();
    }, { passive: false });

    dom.addEventListener("webglcontextlost", e => e.preventDefault(), false);
    dom.addEventListener("webglcontextrestored", () => this.resize(), false);

    new ResizeObserver(() => this.resize()).observe(mountEl);
    this.resize();
  }

  resize() {
    const w = this.mountEl.clientWidth;
    const h = this.mountEl.clientHeight;
    if (w < 10 || h < 10) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.applyCamera();
  }

  clear() {
    while (this.root.children.length > 0) {
      const obj = this.root.children[0];
      obj.traverse(ch => {
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) {
          if (Array.isArray(ch.material)) ch.material.forEach(m => m.dispose());
          else ch.material.dispose();
        }
      });
      this.root.remove(obj);
    }
  }

  addBondCylinder(p1, p2, order) {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len < 1e-4) return;
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());

    // Vector perpendicular para separar cilindros en enlaces dobles/triples
    let perp = new THREE.Vector3(1, 0, 0).cross(dir);
    if (perp.lengthSq() < 1e-4) perp = new THREE.Vector3(0, 0, 1).cross(dir);
    perp.normalize();

    const offsets = order >= 3 ? [-0.11, 0, 0.11] : (order === 2 ? [-0.075, 0.075] : [0]);
    const rad = order >= 3 ? 0.042 : (order === 2 ? 0.052 : 0.075);

    for (const off of offsets) {
      const geom = new THREE.CylinderGeometry(rad, rad, len, 14);
      const mat = new THREE.MeshPhongMaterial({ color: 0xcbd5e1, shininess: 45 });
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.copy(mid).addScaledVector(perp, off);
      mesh.quaternion.copy(quat);
      this.root.add(mesh);
    }
  }

  addLonePairLobe(unitDir, isRadical = false) {
    const dir = new THREE.Vector3(unitDir[0], unitDir[1], unitDir[2]).normalize();
    const grp = new THREE.Group();

    // Lóbulo translúcido: dorado para par libre (2 e⁻), naranja más fino para radical desapareado (1 e⁻)
    const lobeGeom = new THREE.SphereGeometry(isRadical ? 0.36 : 0.46, 22, 18);
    lobeGeom.scale(0.76, 1.32, 0.76);
    const lobeMat = new THREE.MeshPhongMaterial({
      color: isRadical ? 0xf97316 : 0xfacc15,
      emissive: isRadical ? 0x7c2d12 : 0x713f12,
      specular: 0xfef08a,
      shininess: 70,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const lobe = new THREE.Mesh(lobeGeom, lobeMat);
    lobe.position.set(0, isRadical ? 0.85 : 0.92, 0);
    grp.add(lobe);

    // 2 electrones brillantes (••) para par libre, o 1 solo electrón (•) para radical
    const eMat = new THREE.MeshPhongMaterial({
      color: isRadical ? 0xfdba74 : 0xfef08a,
      emissive: isRadical ? 0xea580c : 0xca8a04,
      shininess: 90,
    });
    const xs = isRadical ? [0] : [-0.14, 0.14];
    for (const ex of xs) {
      const eMesh = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 14), eMat);
      eMesh.position.set(ex, isRadical ? 0.98 : 1.05, 0);
      grp.add(eMesh);
    }

    grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    this.root.add(grp);
  }

  buildModel(model, stage, showPoly, showLP, showDipole) {
    this.clear();
    if (!model) return;

    const polyR = 1.65;
    // 1. Poliedro electrónico ideal (aristas celestes + esfera de valencia)
    if (showPoly || stage === 1) {
      const sph = new THREE.Mesh(
        new THREE.SphereGeometry(polyR, 24, 18),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: stage === 1 ? 0.14 : 0.06 })
      );
      this.root.add(sph);

      const linePts = [];
      for (const [i, j] of model.poly.edges) {
        const a = model.poly.vecs[i], b = model.poly.vecs[j];
        linePts.push(new THREE.Vector3(a[0] * polyR, a[1] * polyR, a[2] * polyR));
        linePts.push(new THREE.Vector3(b[0] * polyR, b[1] * polyR, b[2] * polyR));
      }
      const edgeGeom = new THREE.BufferGeometry().setFromPoints(linePts);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: stage === 1 ? 0.85 : 0.45 });
      this.root.add(new THREE.LineSegments(edgeGeom, edgeMat));

      // Vértices del poliedro en Etapa 1
      if (stage === 1) {
        for (const v of model.poly.vecs) {
          const vm = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 16, 16),
            new THREE.MeshPhongMaterial({ color: 0x38bdf8, emissive: 0x0369a1 })
          );
          vm.position.set(v[0] * polyR, v[1] * polyR, v[2] * polyR);
          this.root.add(vm);
        }
      }
    }

    // 2. Átomo central A
    const rA = Math.max(0.28, Math.min(0.46, (COV_RADII[model.central] || 0.85) * 0.38));
    const meshA = new THREE.Mesh(
      new THREE.SphereGeometry(rA, 28, 22),
      new THREE.MeshPhongMaterial({ color: CPK_COLORS[model.central] ?? 0x38bdf8, shininess: 65 })
    );
    this.root.add(meshA);

    if (stage === 1) {
      this.applyCamera();
      return;
    }

    // 3. Ligandos X y enlaces (Etapa 2 = direcciones ideales del poliedro; Etapa 3 = distorsionadas Gillespie-Nyholm)
    const ligVecs = stage === 2 ? model.idealLigVecs : model.realLigVecs;
    const lpVecs = stage === 2 ? model.idealLpVecs : model.realLpVecs;
    const radVecs = stage === 2 ? (model.idealRadVecs || []) : (model.realRadVecs || []);

    const origin = new THREE.Vector3(0, 0, 0);
    for (let i = 0; i < model.n; i++) {
      const el = model.ligands[i];
      const v = ligVecs[i];
      const dist = Math.max(1.25, Math.min(2.15, model.bondLengths[i] * 1.15));
      const pX = new THREE.Vector3(v[0] * dist, v[1] * dist, v[2] * dist);
      const rX = el === "H" ? 0.22 : Math.max(0.26, Math.min(0.40, (COV_RADII[el] || 0.72) * 0.36));

      const meshX = new THREE.Mesh(
        new THREE.SphereGeometry(rX, 24, 20),
        new THREE.MeshPhongMaterial({ color: CPK_COLORS[el] ?? 0x94a3b8, shininess: 65 })
      );
      meshX.position.copy(pX);
      this.root.add(meshX);
      this.addBondCylinder(origin, pX, model.bondOrders[i]);
    }

    // 4. Lóbulos de pares solitarios E (dorado, 2 e⁻) y electrón radical desapareado e• (naranja, 1 e⁻)
    if (showLP) {
      for (const lv of lpVecs) this.addLonePairLobe(lv, false);
      for (const rv of radVecs) this.addLonePairLobe(rv, true);
    }

    // 5. Flecha del vector momento dipolar neto μ (en Etapa 3 cuando es polar)
    if (stage === 3 && showDipole && model.isPolar) {
      const dv = new THREE.Vector3(model.dipoleVec[0], model.dipoleVec[1], model.dipoleVec[2]).normalize();
      const arrow = new THREE.ArrowHelper(dv, new THREE.Vector3(0, 0, 0), 2.25, 0xf472b6, 0.36, 0.20);
      this.root.add(arrow);
    }

    this.applyCamera();
  }

  applyCamera() {
    this.root.rotation.set(rotX, rotY, 0);
    const fovRad = (this.camera.fov * Math.PI) / 180;
    const minAspect = Math.min(1.0, this.camera.aspect);
    const dist = (3.15) / (Math.tan(fovRad / 2) * minAspect) / zoomFactor;
    this.camera.position.set(0, 0, Math.max(4.0, dist));
    this.camera.lookAt(0, 0, 0);
    this.renderer.render(this.scene, this.camera);
  }
}

// ============================================================================
// RENDERIZADOR DE ESTRUCTURA DE LEWIS 2D (CANVAS HiDPI)
// ============================================================================
function drawLewis2D(model) {
  const cv = document.getElementById("cv-lewis");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = cv.getBoundingClientRect();
  const w = Math.max(260, Math.round(rect.width));
  const h = Math.max(210, Math.round(rect.height));
  if (cv.width !== w * dpr || cv.height !== h * dpr) {
    cv.width = w * dpr;
    cv.height = h * dpr;
  }
  const ctx = cv.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = "#070b14";
  ctx.fillRect(0, 0, w, h);
  if (!model) return;

  const showFC = document.getElementById("chk-fc").checked;
  const cx = w * 0.5, cy = h * 0.52;
  const bondR = Math.min(w, h) * 0.31;
  const n = model.n;

  // Ángulos 2D didácticos para los n ligandos
  let angles = [];
  if (n === 2) {
    angles = model.m > 0 && !(model.sn === 5 && model.m === 3)
      ? [Math.PI * 0.22, Math.PI * 0.78] // Angular (ej. H2O, SO2, O3)
      : [0, Math.PI];                     // Lineal (CO2, BeH2, HCN, XeF2)
  } else if (n === 3) {
    angles = model.m > 0
      ? [Math.PI * 0.18, Math.PI * 0.50, Math.PI * 0.82] // Piramidal / T
      : [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];  // Trigonal plana
  } else if (n === 4) {
    angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
  } else {
    for (let i = 0; i < n; i++) angles.push(-Math.PI / 2 + (2 * Math.PI * i) / n);
  }

  // Enlaces (simples, dobles o triples)
  for (let i = 0; i < n; i++) {
    const th = angles[i];
    const x2 = cx + Math.cos(th) * bondR;
    const y2 = cy + Math.sin(th) * bondR;
    const ux = Math.cos(th), uy = Math.sin(th);
    const px = -uy, py = ux;
    const bo = model.bondOrders[i];
    const offs = bo >= 3 ? [-6, 0, 6] : (bo === 2 ? [-3.8, 3.8] : [0]);

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = bo >= 3 ? 2.1 : 2.5;
    for (const off of offs) {
      ctx.beginPath();
      ctx.moveTo(cx + ux * 20 + px * off, cy + uy * 20 + py * off);
      ctx.lineTo(x2 - ux * 18 + px * off, y2 - uy * 18 + py * off);
      ctx.stroke();
    }
  }

  // Pares solitarios (E) y electrón radical desapareado (•) sobre el átomo central A
  const nbTotal = model.centralLP + (model.eRad || 0);
  const nbAngles = [];
  if (nbTotal > 0) {
    if (n === 2 && nbTotal === 1) nbAngles.push(-Math.PI / 2);
    else if (n === 2 && nbTotal === 2) nbAngles.push(-Math.PI * 0.68, -Math.PI * 0.32);
    else if (n === 3 && nbTotal === 1) nbAngles.push(-Math.PI / 2);
    else if (n === 3 && nbTotal === 2) nbAngles.push(-Math.PI * 0.68, -Math.PI * 0.32);
    else if (n === 2 && nbTotal === 3) nbAngles.push(-Math.PI / 2, Math.PI * 0.36, Math.PI * 0.64);
    else if (n === 4 && nbTotal === 1) nbAngles.push(-Math.PI * 0.25);
    else if (n === 4 && nbTotal === 2) nbAngles.push(-Math.PI * 0.25, Math.PI * 0.75);
    else {
      for (let k = 0; k < nbTotal; k++) nbAngles.push(-Math.PI * 0.25 + k * 0.7);
    }
  }

  for (let k = 0; k < nbAngles.length; k++) {
    const la = nbAngles[k];
    const isRad = k >= model.centralLP;
    const lx = cx + Math.cos(la) * 28;
    const ly = cy + Math.sin(la) * 28;
    const tx = -Math.sin(la) * 4.5, ty = Math.cos(la) * 4.5;
    ctx.fillStyle = isRad ? "rgba(249, 115, 22, 0.24)" : "rgba(250, 204, 21, 0.18)";
    ctx.strokeStyle = isRad ? "rgba(249, 115, 22, 0.90)" : "rgba(250, 204, 21, 0.75)";
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(lx, ly, isRad ? 8.5 : 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = isRad ? "#fb923c" : "#facc15";
    if (isRad) {
      ctx.beginPath(); ctx.arc(lx, ly, 3.4, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(lx - tx, ly - ty, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(lx + tx, ly + ty, 2.8, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Dibujar átomo central A
  ctx.fillStyle = "#101a31";
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 15px Segoe UI, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(model.central, cx, cy);

  if (showFC && model.fcA !== 0) {
    drawFormalChargeBadge(ctx, cx + 17, cy - 16, model.fcA);
  }

  // Dibujar ligandos X, sus pares libres periféricos y sus cargas formales
  for (let i = 0; i < n; i++) {
    const th = angles[i];
    const x2 = cx + Math.cos(th) * bondR;
    const y2 = cy + Math.sin(th) * bondR;

    ctx.fillStyle = "#0e1729";
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x2, y2, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(model.ligands[i], x2, y2);

    // Pares libres periféricos (hasta 3 pares en direcciones alejadas del enlace)
    const lpCount = model.ligLonePairs[i];
    const lpDirs = lpCount === 1 ? [th] : (lpCount === 2 ? [th - 0.85, th + 0.85] : [th, th - Math.PI / 2, th + Math.PI / 2]);
    ctx.fillStyle = "#38bdf8";
    for (let k = 0; k < lpCount && k < lpDirs.length; k++) {
      const da = lpDirs[k];
      const dx = x2 + Math.cos(da) * 21;
      const dy = y2 + Math.sin(da) * 21;
      const tx = -Math.sin(da) * 3.8, ty = Math.cos(da) * 3.8;
      ctx.beginPath(); ctx.arc(dx - tx, dy - ty, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(dx + tx, dy + ty, 2.3, 0, Math.PI * 2); ctx.fill();
    }

    if (showFC && model.fcX[i] !== 0) {
      drawFormalChargeBadge(ctx, x2 + 15, y2 - 14, model.fcX[i]);
    }
  }

  // Corchetes de ion [ ... ]^q si charge !== 0
  if (model.charge !== 0) {
    const bx0 = 18, bx1 = w - 34, by0 = 18, by1 = h - 18;
    ctx.strokeStyle = "#f472b6"; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx0 + 10, by0); ctx.lineTo(bx0, by0); ctx.lineTo(bx0, by1); ctx.lineTo(bx0 + 10, by1);
    ctx.moveTo(bx1 - 10, by0); ctx.lineTo(bx1, by0); ctx.lineTo(bx1, by1); ctx.lineTo(bx1 - 10, by1);
    ctx.stroke();

    const qTxt = (Math.abs(model.charge) > 1 ? String(Math.abs(model.charge)) : "") + (model.charge > 0 ? "+" : "−");
    ctx.fillStyle = "#f472b6"; ctx.font = "bold 15px Segoe UI, sans-serif";
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(qTxt, bx1 + 5, by0 - 4);
  }

  // Aviso de radical libre o resonancia
  if (model.eRad > 0) {
    ctx.fillStyle = "#fb923c"; ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`⚠️ Radical libre (${model.totalValence} e⁻ impares · 1 e⁻ desapareado •)`, 10, h - 7);
  } else if (model.resonanceCount > 1) {
    ctx.fillStyle = "#fde68a"; ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`⇄ Resonancia (${model.resonanceCount} estructuras equivalentes)`, 10, h - 7);
  }
}

function drawFormalChargeBadge(ctx, x, y, fc) {
  const txt = fc > 0 ? `+${fc}` : `${fc}`;
  ctx.fillStyle = fc > 0 ? "#be185d" : "#0284c7";
  ctx.beginPath(); ctx.arc(x, y, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 10px Consolas, monospace";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(txt, x, y);
}

// ============================================================================
// ACTUALIZACIÓN DE LA INTERFAZ DEL LABORATORIO
// ============================================================================
function renderModel(model) {
  currentModel = model;

  const radBadge = model.eRad > 0 ? " + 1 e⁻ (radical)" : "";
  document.getElementById("lewis-badge").textContent = `${model.totalValence} e⁻ · E = ${model.centralLP}${radBadge}`;
  document.getElementById("trpev-3d-title").textContent = `${model.formula} — ${model.notation} · ${model.molecularGeom}`;
  document.getElementById("axem-pill").textContent = model.notation;
  document.getElementById("hud-formula").textContent = `${model.formula} (${model.name})`;
  document.getElementById("hud-geom").textContent = `Electrónica: ${model.electronicGeom} (SN=${model.sn}) · Molecular: ${model.molecularGeom}`;
  document.getElementById("hud-bot").textContent =
    `Ángulos: ${model.expAngle || model.trpevAnglesStr}  |  ${model.isPolar ? "POLAR (μ > 0)" : "APOLAR (μ = 0)"}`;

  // Pasos de Lewis
  const stepsEl = document.getElementById("lewis-steps");
  stepsEl.innerHTML = model.steps.map(s => `<div class="step-item">${s}</div>`).join("");

  // Tabla TRPEV
  const pairsLabel = model.eRad > 0
    ? `${Math.floor(model.totalValence / 2)} pares + 1 e⁻ desapareado`
    : `${model.totalValence / 2} pares`;
  const fcAStr = model.fcA > 0 ? `+${model.fcA}` : `${model.fcA}`;
  const rows = [
    ["Fórmula / Especie", `${model.formula} (${model.name})`],
    ["Electrones de valencia", `${model.totalValence} e⁻ (${pairsLabel})`],
    ["Notación TRPEV", `${model.notation}  (n = ${model.n} ligandos, m = ${model.m}E${model.eRad > 0 ? ", 1e•" : ""})`],
    ["Número Estérico (SN)", `${model.sn} dominios electrónicos`],
    ["Geometría Electrónica", `${model.electronicGeom} (${model.idealAnglesStr})`],
    ["Geometría Molecular", model.molecularGeom],
    ["Hibridación (clásica)", model.hybridization],
    ["Ángulos TRPEV / Exp.", model.expAngle ? `${model.expAngle} (exp.)` : `${model.trpevAnglesStr}`],
    ["Polaridad neta (μ)", model.expDipole || (model.isPolar ? "Polar (μ > 0)" : "Apolar por simetría (μ = 0)")],
    ["Carga formal central", `q_f(${model.central}) = ${fcAStr}${model.resonanceCount > 1 ? ` · Resonancia (${model.resonanceCount}×)` : ""}`],
  ];
  document.getElementById("trpev-tbody").innerHTML = rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join("");
  document.getElementById("rule-text").textContent = model.ruleText;
  document.getElementById("highlight-text").textContent = model.highlight;

  drawLewis2D(model);
  refresh3DOnly();
}

function refresh3DOnly() {
  if (!currentModel || !stage3D) return;
  const showPoly = document.getElementById("chk-poly").checked;
  const showLP = document.getElementById("chk-lp").checked;
  const showDip = document.getElementById("chk-dipole").checked;
  stage3D.buildModel(currentModel, currentStage, showPoly, showLP, showDip);
}

// ============================================================================
// MODO PRÁCTICA / AUTOEVALUACIÓN (QUIZ)
// ============================================================================
function initQuiz() {
  const axemSet = [...new Set(Object.values(MOLECULAR_GEOMS).map(g => g.notation))];
  const eGeomSet = [...new Set(Object.values(ELECTRONIC_GEOMS).map(g => g.name))];
  const mGeomSet = [...new Set(Object.values(MOLECULAR_GEOMS).map(g => g.name))];

  document.getElementById("q-axem").innerHTML = axemSet.map(v => `<option value="${v}">${v}</option>`).join("");
  document.getElementById("q-egeom").innerHTML = eGeomSet.map(v => `<option value="${v}">${v}</option>`).join("");
  document.getElementById("q-mgeom").innerHTML = mGeomSet.map(v => `<option value="${v}">${v}</option>`).join("");

  document.getElementById("btn-quiz-next").onclick = nextQuizQuestion;
  document.getElementById("btn-quiz-hint").onclick = () => {
    if (!quizModel) return;
    const h = document.getElementById("quiz-hint-text");
    h.textContent = `Pista: ${quizModel.formula} tiene ${quizModel.totalValence} e⁻ de valencia, ${quizModel.n} ligandos alrededor de ${quizModel.central} y ${quizModel.m} par(es) solitario(s) en el átomo central.`;
    h.classList.remove("hidden");
  };
  document.getElementById("btn-quiz-check").onclick = checkQuizAnswers;
  document.getElementById("btn-quiz-open").onclick = () => {
    if (!quizModel) return;
    switchTab("lab");
    renderModel(quizModel);
  };
  nextQuizQuestion();
}

function nextQuizQuestion() {
  const pick = PRESETS[Math.floor(Math.random() * PRESETS.length)];
  quizModel = solveLewisAndTRPEV(pick.central, pick.ligands, pick.charge, pick);
  document.getElementById("quiz-formula").textContent = quizModel.formula;
  document.getElementById("quiz-sub").textContent = `${quizModel.name} — Predecí su clasificación de Lewis y TRPEV.`;
  document.getElementById("quiz-hint-text").classList.add("hidden");
  document.getElementById("quiz-feedback").classList.add("hidden");
}

function checkQuizAnswers() {
  if (!quizModel) return;
  const a1 = document.getElementById("q-axem").value === quizModel.notation;
  const a2 = document.getElementById("q-egeom").value === quizModel.electronicGeom;
  const a3 = document.getElementById("q-mgeom").value === quizModel.molecularGeom;
  const expectedPol = quizModel.isPolar ? "polar" : "apolar";
  const a4 = document.getElementById("q-polar").value === expectedPol;

  const allOk = a1 && a2 && a3 && a4;
  quizTotal++;
  if (allOk) quizCorrect++;
  document.getElementById("quiz-score").textContent = `Puntaje: ${quizCorrect} / ${quizTotal}`;

  const fb = document.getElementById("quiz-feedback");
  fb.className = "quiz-feedback " + (allOk ? "ok" : "bad");
  fb.innerHTML =
    (allOk ? "<b>¡Excelente! 4/4 respuestas correctas.</b><br>" : "<b>Revisá los ítems marcados:</b><br>") +
    `• Notación: ${a1 ? "✓" : "✕"} <b>${quizModel.notation}</b><br>` +
    `• Geometría Electrónica: ${a2 ? "✓" : "✕"} <b>${quizModel.electronicGeom}</b> (SN = ${quizModel.sn})<br>` +
    `• Geometría Molecular: ${a3 ? "✓" : "✕"} <b>${quizModel.molecularGeom}</b><br>` +
    `• Polaridad: ${a4 ? "✓" : "✕"} <b>${quizModel.isPolar ? "Polar (μ > 0)" : "Apolar (μ = 0)"}</b><br>` +
    `<span style="opacity:0.9">${quizModel.highlight}</span>`;
  fb.classList.remove("hidden");
}

// ============================================================================
// TABLA MAESTRA AXₙEₘ (CLIC PARA ABRIR EN 3D)
// ============================================================================
function buildMasterTable() {
  const examples = {
    "2,0": "CO2", "3,0": "BF3", "2,1": "SO2", "4,0": "CH4", "3,1": "NH3",
    "2,2": "H2O", "5,0": "PF5", "4,1": "SF4", "3,2": "ClF3", "2,3": "XeF2",
    "6,0": "SF6", "5,1": "BrF5", "4,2": "XeF4",
  };
  const tbody = document.getElementById("master-tbody");
  tbody.innerHTML = "";
  for (const [key, mg] of Object.entries(MOLECULAR_GEOMS)) {
    const [n, m] = key.split(",").map(Number);
    const sn = n + m;
    const eg = ELECTRONIC_GEOMS[sn];
    const exId = examples[key];
    const exPreset = PRESETS.find(p => p.id === exId);
    const tr = document.createElement("tr");
    tr.innerHTML =
      `<td><b>${sn}</b></td>` +
      `<td style="color:#facc15;font-family:Consolas,monospace;font-weight:700">${mg.notation}</td>` +
      `<td>${eg.name}</td>` +
      `<td><b>${mg.name}</b></td>` +
      `<td>${eg.hyb}</td>` +
      `<td>${mg.angles}</td>` +
      `<td style="color:#38bdf8;font-weight:700">${exPreset ? exPreset.formula : ""} ↗</td>`;
    tr.onclick = () => {
      if (exPreset) {
        document.getElementById("sel-preset").value = exPreset.id;
        document.getElementById("inp-formula").value = exPreset.formula;
        switchTab("lab");
        renderModel(solveLewisAndTRPEV(exPreset.central, exPreset.ligands, exPreset.charge, exPreset));
      }
    };
    tbody.appendChild(tr);
  }
}

function switchTab(tabId) {
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === `tab-${tabId}`));
  if (tabId === "lab" && stage3D) {
    setTimeout(() => {
      stage3D.resize();
      drawLewis2D(currentModel);
    }, 30);
  }
}

// ============================================================================
// INICIALIZACIÓN
// ============================================================================
function init() {
  // Poblar presets y selectores del constructor
  const selPreset = document.getElementById("sel-preset");
  selPreset.innerHTML = PRESETS.map(p => `<option value="${p.id}">${p.label}</option>`).join("");
  selPreset.value = "H2O";

  const centrals = ["Be", "B", "C", "N", "O", "Al", "Si", "P", "S", "Cl", "As", "Se", "Br", "I", "Xe"];
  const ligands = ["H", "F", "Cl", "Br", "I", "O", "S", "N"];
  document.getElementById("sel-central").innerHTML = centrals.map(e => `<option value="${e}">${e}</option>`).join("");
  document.getElementById("sel-ligand").innerHTML = ligands.map(e => `<option value="${e}">${e}</option>`).join("");
  document.getElementById("sel-central").value = "P";
  document.getElementById("sel-ligand").value = "Cl";
  document.getElementById("sel-n").value = "3";

  stage3D = new TRPEVStage(document.getElementById("gl-trpev"));

  // Pestañas
  document.querySelectorAll(".tab-btn").forEach(b => {
    b.onclick = () => switchTab(b.dataset.tab);
  });

  // Selector de biblioteca didáctica
  selPreset.onchange = e => {
    const p = PRESETS.find(x => x.id === e.target.value);
    if (!p) return;
    document.getElementById("inp-formula").value = p.formula;
    renderModel(solveLewisAndTRPEV(p.central, p.ligands, p.charge, p));
  };

  // Fórmula libre
  const solveInp = () => {
    const raw = document.getElementById("inp-formula").value;
    const res = parseAndSolveFormula(raw);
    if (res.error) { alert(res.error); return; }
    renderModel(res);
  };
  document.getElementById("btn-solve-formula").onclick = solveInp;
  document.getElementById("inp-formula").addEventListener("keydown", e => { if (e.key === "Enter") solveInp(); });

  // Constructor rápido AXn^q
  document.getElementById("btn-build-custom").onclick = () => {
    const central = document.getElementById("sel-central").value;
    const lig = document.getElementById("sel-ligand").value;
    const n = parseInt(document.getElementById("sel-n").value, 10);
    const charge = parseInt(document.getElementById("sel-charge").value, 10);
    const res = solveLewisAndTRPEV(central, new Array(n).fill(lig), charge, null);
    document.getElementById("inp-formula").value = res.formula;
    renderModel(res);
  };

  // Botones de etapas 1 / 2 / 3
  document.querySelectorAll(".stage-btn").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll(".stage-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      currentStage = parseInt(btn.dataset.stage, 10);
      refresh3DOnly();
    };
  });

  // Checkboxes
  for (const id of ["chk-poly", "chk-lp", "chk-dipole"]) {
    document.getElementById(id).onchange = refresh3DOnly;
  }
  document.getElementById("chk-fc").onchange = () => drawLewis2D(currentModel);

  window.addEventListener("resize", () => { if (currentModel) drawLewis2D(currentModel); });
  window.addEventListener("orientationchange", () => setTimeout(() => {
    stage3D.resize();
    if (currentModel) drawLewis2D(currentModel);
  }, 150));

  buildMasterTable();
  initQuiz();

  // Cargar H2O al inicio
  const initP = PRESETS.find(p => p.id === "H2O");
  renderModel(solveLewisAndTRPEV(initP.central, initP.ligands, initP.charge, initP));
}

init();
