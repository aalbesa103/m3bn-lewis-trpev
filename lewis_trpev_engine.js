/**
 * lewis_trpev_engine.js — Motor Didáctico Completo de Estructuras de Lewis + TRPEV (VSEPR)
 * =========================================================================================
 * • Deducción paso a paso de Lewis (conteo de e⁻ de valencia, enlaces σ y π, pares libres E,
 *   cargas formales, octetos incompletos/expandidos y resonancia).
 * • Deducción de AXₙEₘ, Número Estérico SN = 2..6, Geometría Electrónica, Geometría Molecular,
 *   Hibridación clásica + nota cuántica, distorsión angular de Gillespie-Nyholm y polaridad μ.
 * • 25 arquetipos clásicos curados + parser de fórmula libre (ej. PCl3, NO2-, ClO4-, XeF4).
 *
 * Grupo M3BN · INIFTA (UNLP · CONICET) — Dr. Alberto G. Albesa (https://m3bn.github.io/)
 */

const VALENCE_E = {
  H: 1, Be: 2, B: 3, C: 4, N: 5, O: 6, F: 7,
  Al: 3, Si: 4, P: 5, S: 6, Cl: 7,
  Ga: 3, Ge: 4, As: 5, Se: 6, Br: 7, Kr: 8,
  Sn: 4, Sb: 5, Te: 6, I: 7, Xe: 8,
};

const PAULING_EN = {
  H: 2.20, Be: 1.57, B: 2.04, C: 2.55, N: 3.04, O: 3.44, F: 3.98,
  Al: 1.61, Si: 1.90, P: 2.19, S: 2.58, Cl: 3.16,
  Ga: 1.81, Ge: 2.01, As: 2.18, Se: 2.55, Br: 2.96, Kr: 3.00,
  Sn: 1.96, Sb: 2.05, Te: 2.10, I: 2.66, Xe: 2.60,
};

const COV_RADII = {
  H: 0.31, Be: 0.96, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57,
  Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02,
  Ga: 1.22, Ge: 1.20, As: 1.19, Se: 1.20, Br: 1.20, Kr: 1.16,
  Sn: 1.39, Sb: 1.39, Te: 1.38, I: 1.39, Xe: 1.40,
};

const CPK_COLORS = {
  H: 0xf8fafc, Be: 0x84cc16, B: 0xfb923c, C: 0x64748b, N: 0x3b82f6,
  O: 0xef4444, F: 0x22c55e, Al: 0x94a3b8, Si: 0xf59e0b, P: 0xf97316,
  S: 0xeab308, Cl: 0x10b981, As: 0xa855f7, Se: 0xf59e0b, Br: 0xb91c1c,
  Kr: 0x38bdf8, Sb: 0x8b5cf6, Te: 0xd97706, I: 0x9333ea, Xe: 0x0ea5e9,
};

const PERIOD_3_OR_MORE = new Set(["Al", "Si", "P", "S", "Cl", "Ga", "Ge", "As", "Se", "Br", "Kr", "Sn", "Sb", "Te", "I", "Xe"]);

const ELECTRONIC_GEOMS = {
  2: { name: "Lineal", hyb: "sp", idealAngles: "180°", desc: "2 dominios opuestos a 180°." },
  3: { name: "Trigonal Plana", hyb: "sp²", idealAngles: "120°", desc: "3 dominios coplanares a 120°." },
  4: { name: "Tetraédrica", hyb: "sp³", idealAngles: "109.5°", desc: "4 dominios hacia vértices de un tetraedro (109.47°)." },
  5: { name: "Bipiramidal Trigonal", hyb: "sp³d (clásico) / 3c-4e", idealAngles: "120° (eq) · 90°/180° (ax)", desc: "3 posiciones ecuatoriales (120°) + 2 axiales (90°/180°)." },
  6: { name: "Octaédrica", hyb: "sp³d² (clásico) / 3c-4e", idealAngles: "90° (cis) · 180° (trans)", desc: "6 posiciones equivalentes a lo largo de los ejes ±x, ±y, ±z." },
};

const MOLECULAR_GEOMS = {
  "2,0": {
    notation: "AX₂E₀", name: "Lineal", angles: "180.0°", symmetricApolar: true,
    rule: "Dos dominios enlazantes se repelen al máximo a 180°. Si ambos ligandos son idénticos, los dipolos se cancelan (μ = 0).",
  },
  "3,0": {
    notation: "AX₃E₀", name: "Trigonal Plana", angles: "120.0°", symmetricApolar: true,
    rule: "Tres dominios coplanares a 120°. Un enlace doble (π+σ) ejerce mayor repulsión que uno simple, abriendo su ángulo (>120°) y cerrando el opuesto (<120°).",
  },
  "2,1": {
    notation: "AX₂E₁", name: "Angular (base trigonal)", angles: "< 120° (~115°–119°)", symmetricApolar: false,
    rule: "Un par solitario E ocupa un vértice del triángulo plano. Como la repulsión E–X > X–X, el ángulo X–A–X se cierra por debajo de 120°.",
  },
  "4,0": {
    notation: "AX₄E₀", name: "Tetraédrica", angles: "109.5°", symmetricApolar: true,
    rule: "Cuatro dominios enlazantes hacia los vértices de un tetraedro regular (arccos(-1/3) = 109.47°). Simétrica y apolar si los 4 ligandos son iguales.",
  },
  "3,1": {
    notation: "AX₃E₁", name: "Piramidal Trigonal", angles: "< 109.5° (~107° en 2° per.; ~93° en 3° per.)", symmetricApolar: false,
    rule: "El par solitario E ocupa un vértice del tetraedro y empuja los 3 enlaces hacia abajo (repulsión E–X > X–X). En el 3° período (PH₃), la baja mezcla 3s–3p acerca el ángulo a ~93°.",
  },
  "2,2": {
    notation: "AX₂E₂", name: "Angular (base tetraédrica)", angles: "<< 109.5° (~104.5° en H₂O; ~92° en H₂S)", symmetricApolar: false,
    rule: "Dos pares solitarios ejercen repulsión E–E > E–X > X–X, cerrando el ángulo aún más que en AX₃E₁ (109.5° → 107° → 104.5°).",
  },
  "5,0": {
    notation: "AX₅E₀", name: "Bipiramidal Trigonal", angles: "120° (eq) · 90°/180° (ax)", symmetricApolar: true,
    rule: "Los 2 enlaces axiales sufren 3 repulsiones a 90° (son más largos), mientras que los 3 ecuatoriales solo sufren 2 repulsiones a 90°.",
  },
  "4,1": {
    notation: "AX₄E₁", name: "Balancín (Seesaw)", angles: "Eq–A–Eq < 120° (~102°) · Ax–A–Ax < 180° (~173°)", symmetricApolar: false,
    rule: "El par solitario E se ubica en una posición ECUATORIAL para tener solo 2 vecinos a 90° (en vez de 3 si fuera axial), doblando los enlaces axiales y cerrando el ángulo ecuatorial.",
  },
  "3,2": {
    notation: "AX₃E₂", name: "Forma de T", angles: "Ax–A–Eq < 90° (~87.5°) · Ax–A–Ax < 180°", symmetricApolar: false,
    rule: "Los 2 pares solitarios E ocupan 2 posiciones ECUATORIALES; los 3 ligandos forman una 'T' comprimida ligeramente hacia el ligando ecuatorial.",
  },
  "2,3": {
    notation: "AX₂E₃", name: "Lineal (3 pares libres ecuatoriales)", angles: "180.0°", symmetricApolar: true,
    rule: "Los 3 pares solitarios E ocupan el plano ecuatorial a 120° cancelándose simétricamente y dejando a los 2 ligandos X en el eje axial a 180° exactos.",
  },
  "6,0": {
    notation: "AX₆E₀", name: "Octaédrica", angles: "90.0° · 180.0°", symmetricApolar: true,
    rule: "Seis dominios equivalentes en los vértices de un octaedro regular (90° cis, 180° trans). Apolar si todos los ligandos son idénticos.",
  },
  "5,1": {
    notation: "AX₅E₁", name: "Piramidal Cuadrada", angles: "< 90° (~84°–88°)", symmetricApolar: false,
    rule: "Un par solitario E ocupa un vértice del octaedro y empuja los 4 enlaces ecuatoriales hacia arriba, cerrando el ángulo Ax–A–Eq por debajo de 90° (~84.8° en BrF₅).",
  },
  "4,2": {
    notation: "AX₄E₂", name: "Plana Cuadrada", angles: "90.0° · 180.0°", symmetricApolar: true,
    rule: "Los 2 pares solitarios E se ubican en posiciones TRANS (opuestos a 180°) para minimizar la repulsión E–E, dejando los 4 ligandos en un cuadrado plano perfecto (90°, μ = 0).",
  },
};

function getIdealPolyhedron(sn) {
  const s3 = Math.sqrt(3) / 2;
  if (sn <= 2) {
    return {
      vecs: [[0, 0, 1], [0, 0, -1]],
      edges: [[0, 1]],
    };
  }
  if (sn === 3) {
    return {
      vecs: [[0, 0, 1], [s3, 0, -0.5], [-s3, 0, -0.5]],
      edges: [[0, 1], [1, 2], [2, 0]],
    };
  }
  if (sn === 4) {
    const rxy = Math.sqrt(8 / 9);
    return {
      vecs: [
        [0, 0, 1],
        [rxy, 0, -1 / 3],
        [-0.5 * rxy, s3 * rxy, -1 / 3],
        [-0.5 * rxy, -s3 * rxy, -1 / 3],
      ],
      edges: [[0, 1], [0, 2], [0, 3], [1, 2], [2, 3], [3, 1]],
    };
  }
  if (sn === 5) {
    return {
      // 0,1,2 ecuatoriales (preferidos para pares libres E); 3,4 axiales
      vecs: [
        [1, 0, 0],
        [-0.5, s3, 0],
        [-0.5, -s3, 0],
        [0, 0, 1],
        [0, 0, -1],
      ],
      edges: [[0, 1], [1, 2], [2, 0], [3, 0], [3, 1], [3, 2], [4, 0], [4, 1], [4, 2]],
    };
  }
  // SN = 6: 0,1 axiales (±z, trans para pares libres E), 2,3,4,5 ecuatoriales (±x, ±y)
  return {
    vecs: [
      [0, 0, 1],
      [0, 0, -1],
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
    ],
    edges: [
      [2, 4], [4, 3], [3, 5], [5, 2],
      [0, 2], [0, 3], [0, 4], [0, 5],
      [1, 2], [1, 3], [1, 4], [1, 5],
    ],
  };
}

function normVec(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function formatFormulaPretty(central, ligands, charge) {
  const counts = {};
  const order = [];
  for (const x of ligands) {
    if (!counts[x]) { counts[x] = 0; order.push(x); }
    counts[x]++;
  }
  const sub = n => String(n).replace(/[0-9]/g, d => "₀₁₂₃₄₅₆₇₈₉"[d]);
  const sup = q => {
    if (q === 0) return "";
    const abs = Math.abs(q);
    const digits = abs > 1 ? String(abs).replace(/[0-9]/g, d => "⁰¹²³⁴⁵⁶⁷⁸⁹"[d]) : "";
    return digits + (q > 0 ? "⁺" : "⁻");
  };
  let s = central;
  if (order.length === 1 && order[0] === central) {
    s = central + sub(counts[central] + 1);
  } else if (central === "O" && order.length === 1 && order[0] === "H") {
    s = "H" + (counts.H > 1 ? sub(counts.H) : "") + "O";
  } else if (central === "S" && order.length === 1 && order[0] === "H") {
    s = "H" + (counts.H > 1 ? sub(counts.H) : "") + "S";
  } else if (central === "C" && counts.H === 2 && counts.O === 1 && order.length === 2) {
    s = "H₂CO";
  } else if (central === "C" && counts.H === 1 && counts.N === 1 && order.length === 2) {
    s = "HCN";
  } else {
    for (const el of order) s += el + (counts[el] > 1 ? sub(counts[el]) : "");
  }
  return s + sup(charge);
}

/**
 * Deduce automáticamente la estructura de Lewis (enlaces σ/π, pares libres, cargas formales y resonancia)
 * y la geometría 3D TRPEV (ideal y distorsionada por Gillespie-Nyholm).
 */
function solveLewisAndTRPEV(central, ligands, charge = 0, metaOverride = null) {
  const n = ligands.length;
  const vA = VALENCE_E[central] ?? 4;
  const vLig = ligands.map(x => VALENCE_E[x] ?? 7);
  const totalValence = vA + vLig.reduce((a, b) => a + b, 0) - charge;

  // Paso 2: enlaces sigma simples A-X
  const bondOrders = new Array(n).fill(1);
  let remE = totalValence - 2 * n;

  // Paso 3: completar octetos (o duetos en H) de los ligandos periféricos X
  const ligLonePairs = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    const need = ligands[i] === "H" ? 0 : 6;
    const give = Math.max(0, Math.min(need, remE));
    ligLonePairs[i] = Math.floor(give / 2);
    remE -= ligLonePairs[i] * 2;
  }

  // Electrones restantes van como pares solitarios sobre el átomo central A
  let centralLP = Math.max(0, Math.floor(remE / 2));
  const unpairedCentral = Math.max(0, remE % 2);

  // Paso 4: formar enlaces múltiples (pi) para completar octeto de A o reducir cargas formales
  const fcCentral = () => vA - (2 * centralLP + unpairedCentral) - bondOrders.reduce((a, b) => a + b, 0);
  const fcLig = i => vLig[i] - 2 * ligLonePairs[i] - bondOrders[i];
  const centralElectronCount = () => 2 * (bondOrders.reduce((a, b) => a + b, 0) + centralLP) + unpairedCentral;

  const isElectronDeficient = (central === "Be" || central === "B" || central === "Al");
  const canExpand = PERIOD_3_OR_MORE.has(central);

  // 4a. Completar octeto de A sin superar NUNCA 8 e⁻ en elementos del 2° período (ej. •NO₂ queda con 7 e⁻ en N, nunca 9 e⁻)
  if (!isElectronDeficient) {
    let guard = 0;
    while (centralElectronCount() + 2 <= 8 && guard++ < 6) {
      // Elegir ligando con par libre disponible y menor electronegatividad (o mayor carga formal negativa), nunca F si hay otra opción
      let bestI = -1, bestScore = -999;
      for (let i = 0; i < n; i++) {
        if (ligLonePairs[i] <= 0 || ligands[i] === "H" || bondOrders[i] >= 3) continue;
        const score = -fcLig(i) * 10 - (PAULING_EN[ligands[i]] || 3.0) - (ligands[i] === "F" ? 5 : 0);
        if (score > bestScore) { bestScore = score; bestI = i; }
      }
      if (bestI < 0) break;
      ligLonePairs[bestI]--;
      bondOrders[bestI]++;
    }
  }

  // 4b. Minimizar carga formal positiva en átomos del 3° período o superior (ej. SO2, SO3, SO4^2-, PO4^3-, ClO4-)
  if (canExpand) {
    let guard = 0;
    while (fcCentral() > 0 && guard++ < 6) {
      let bestI = -1, bestScore = -999;
      for (let i = 0; i < n; i++) {
        if (ligLonePairs[i] <= 0 || ligands[i] === "H" || ligands[i] === "F" || bondOrders[i] >= 3) continue;
        if (fcLig(i) >= 0) continue;
        const score = -fcLig(i) * 10 - bondOrders[i] * 2;
        if (score > bestScore) { bestScore = score; bestI = i; }
      }
      if (bestI < 0) break;
      ligLonePairs[bestI]--;
      bondOrders[bestI]++;
    }
  }

  // Aplicar órdenes de enlace explícitos si el arquetipo los provee (ej. O3, SO2)
  if (metaOverride && metaOverride.bondOrders) {
    for (let i = 0; i < n; i++) {
      const bo = metaOverride.bondOrders[i];
      bondOrders[i] = bo;
      ligLonePairs[i] = ligands[i] === "H" ? 0 : Math.max(0, 4 - bo);
    }
    const usedByLig = bondOrders.reduce((s, bo, i) => s + 2 * bo + 2 * ligLonePairs[i], 0);
    centralLP = Math.max(0, Math.floor((totalValence - usedByLig) / 2));
  }

  const fcA = fcCentral();
  const fcX = ligands.map((_, i) => fcLig(i));
  const m = centralLP;
  const eRad = unpairedCentral; // 1 si es radical libre (número impar de e⁻), 0 si es capa cerrada
  const nbDomains = m + eRad;   // Dominios no enlazantes totales (pares libres E + electrón desapareado e)
  const sn = Math.max(2, Math.min(6, n + nbDomains));

  // Detectar resonancia (ligandos del mismo elemento con distintos órdenes de enlace)
  let resonanceCount = 0;
  const byElem = {};
  for (let i = 0; i < n; i++) {
    if (!byElem[ligands[i]]) byElem[ligands[i]] = [];
    byElem[ligands[i]].push(bondOrders[i]);
  }
  for (const el of Object.keys(byElem)) {
    const uniq = new Set(byElem[el]);
    if (uniq.size > 1) resonanceCount = Math.max(resonanceCount, byElem[el].length);
  }

  const eGeom = ELECTRONIC_GEOMS[sn] || ELECTRONIC_GEOMS[4];
  const mKey = `${n},${nbDomains}`;
  const baseMGeom = MOLECULAR_GEOMS[mKey] || {
    notation: `AX${n}E${m}`,
    name: eGeom.name,
    angles: eGeom.idealAngles,
    symmetricApolar: nbDomains === 0,
    rule: eGeom.desc,
  };
  const subDig = v => String(v).replace(/[0-9]/g, d => "₀₁₂₃₄₅₆₇₈₉"[d]);
  const notation = eRad > 0
    ? `AX${subDig(n)}E${subDig(m)}e${subDig(eRad)}`
    : baseMGeom.notation;
  const mGeom = {
    ...baseMGeom,
    notation,
    rule: eRad > 0
      ? `¡Especie RADICAL LIBRE (${totalValence} e⁻, número impar)! El electrón desapareado (•) sobre ${central} ocupa un dominio estérico propio (SN = ${n} + ${m}E + 1e = ${sn}, base ${eGeom.name.toLowerCase()} → geometría ${baseMGeom.name}), aunque repele algo menos que un par solitario completo (E–X > X–X ≳ e–X).`
      : baseMGeom.rule,
  };

  // Construcción de vectores 3D: ideales y distorsionados por Gillespie-Nyholm
  const poly = getIdealPolyhedron(sn);
  const lpIndices = [];
  const radIndices = [];
  const ligIndices = [];
  // En SN=5: 0,1,2 son ecuatoriales (preferidos para E y e•); en SN=6: 0,1 son trans (±z)
  for (let i = 0; i < m && i < poly.vecs.length; i++) lpIndices.push(i);
  for (let i = m; i < nbDomains && i < poly.vecs.length; i++) radIndices.push(i);
  for (let i = nbDomains; i < sn && ligIndices.length < n; i++) ligIndices.push(i);

  const idealLigVecs = ligIndices.map(idx => normVec(poly.vecs[idx]));
  const idealLpVecs = lpIndices.map(idx => normVec(poly.vecs[idx]));
  const idealRadVecs = radIndices.map(idx => normVec(poly.vecs[idx]));

  // Aplicar distorsión física de Gillespie-Nyholm sobre los vectores unitarios
  let realLigVecs = idealLigVecs.map(v => [...v]);
  let realLpVecs = idealLpVecs.map(v => [...v]);
  let realRadVecs = idealRadVecs.map(v => [...v]);

  const allNbVecs = [...idealLpVecs, ...idealRadVecs];
  if (nbDomains > 0 && !(sn === 5 && nbDomains === 3) && !(sn === 6 && nbDomains === 2)) {
    let lpSum = [0, 0, 0];
    for (const lv of allNbVecs) { lpSum[0] += lv[0]; lpSum[1] += lv[1]; lpSum[2] += lv[2]; }
    const lpDir = normVec(lpSum);
    const isDrago = PERIOD_3_OR_MORE.has(central) && ligands.every(x => x === "H") && sn === 4 && eRad === 0;
    // Un electrón desapareado (•) repele menos que un par solitario completo (••):
    // •NO2 (SN=3): ∠O-N-O ≈ 134° (>120°); •ClO2 (SN=4, 1E+1e): ∠O-Cl-O ≈ 117.5° (>109.5°); •CF3 (SN=4, 1e): ~111°
    let push = isDrago ? 0.36 : (sn === 4 && nbDomains === 2 ? 0.14 : (sn === 5 && nbDomains === 1 ? 0.20 : 0.10));
    if (eRad > 0 && m === 0 && sn === 3) push = -0.14;
    else if (eRad > 0 && m === 1 && sn === 4) push = -0.09; // •ClO2: ángulo abierto ~117.5° (> 109.5°)
    else if (eRad > 0 && m === 0 && sn === 4) push = 0.04;  // •CF3: piramidal suave
    else if (eRad > 0 && m === 0) push *= 0.65;
    realLigVecs = idealLigVecs.map(v => normVec([
      v[0] - push * lpDir[0],
      v[1] - push * lpDir[1],
      v[2] - push * lpDir[2],
    ]));
  } else if (sn === 3 && nbDomains === 0 && bondOrders.some(b => b > 1) && bondOrders.some(b => b === 1)) {
    const dblIdx = bondOrders.findIndex(b => b > 1);
    const dblDir = idealLigVecs[dblIdx];
    realLigVecs = idealLigVecs.map((v, i) => i === dblIdx ? v : normVec([
      v[0] - 0.06 * dblDir[0],
      v[1] - 0.06 * dblDir[1],
      v[2] - 0.06 * dblDir[2],
    ]));
  }

  // Distancias de enlace realistas (Å) — axiales ligeramente más largas en SN=5
  const rA = COV_RADII[central] || 0.85;
  const bondLengths = ligands.map((el, i) => {
    const rX = COV_RADII[el] || 0.75;
    const multFactor = bondOrders[i] >= 3 ? 0.79 : (bondOrders[i] === 2 ? 0.88 : 1.0);
    const isAxial5 = (sn === 5 && ligIndices[i] >= 3);
    return (rA + rX) * multFactor * (isAxial5 ? 1.045 : 1.0);
  });

  // Calcular ángulos reales X-A-X y momento dipolar cualitativo
  const anglesDeg = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = realLigVecs[i], b = realLigVecs[j];
      const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
      anglesDeg.push(Math.acos(dot) * (180 / Math.PI));
    }
  }
  const minAngle = anglesDeg.length ? Math.min(...anglesDeg) : 180;
  const maxAngle = anglesDeg.length ? Math.max(...anglesDeg) : 180;

  // Vector dipolo molecular neto (suma de dipolos de enlace + contribución de pares libres / radical)
  const enA = PAULING_EN[central] || 2.5;
  const dip = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const dEn = (PAULING_EN[ligands[i]] || 2.5) - enA;
    dip[0] += dEn * realLigVecs[i][0];
    dip[1] += dEn * realLigVecs[i][1];
    dip[2] += dEn * realLigVecs[i][2];
  }
  for (const lv of realLpVecs) {
    dip[0] += 0.55 * lv[0];
    dip[1] += 0.55 * lv[1];
    dip[2] += 0.55 * lv[2];
  }
  for (const rv of realRadVecs) {
    dip[0] += 0.28 * rv[0];
    dip[1] += 0.28 * rv[1];
    dip[2] += 0.28 * rv[2];
  }
  const dipMag = Math.hypot(dip[0], dip[1], dip[2]);
  const allSameLig = new Set(ligands).size === 1;
  const isPolar = !(allSameLig && mGeom.symmetricApolar) && (dipMag > 0.04 || !mGeom.symmetricApolar);
  const dipDir = dipMag > 0.04 ? normVec(dip) : (allNbVecs.length > 0 ? normVec(allNbVecs.reduce((a, v) => [a[0] - v[0], a[1] - v[1], a[2] - v[2]], [0, 0, 0])) : [0, 0, 1]);

  // Pasos pedagógicos de Lewis
  const chargeTxt = charge === 0 ? "" : (charge < 0 ? ` + ${-charge} (carga ${charge})` : ` − ${charge} (carga +${charge})`);
  const totalBonds = bondOrders.reduce((a, b) => a + b, 0);
  const piBonds = totalBonds - n;
  const fcAStr = fcA > 0 ? `+${fcA}` : `${fcA}`;
  const pairsStr = eRad > 0 ? `${Math.floor(totalValence / 2)} pares + 1 e⁻ desapareado` : `${totalValence / 2} pares`;
  const steps = [
    `<b>1. Electrones de valencia:</b> ${central} (${vA}) + ${ligands.map((x, i) => `${x}(${vLig[i]})`).join(" + ")}${chargeTxt} = <b>${totalValence} e⁻</b> (${pairsStr}).`,
    `<b>2. Esqueleto σ:</b> ${n} enlace(s) simple(s) ${central}–X usan ${2 * n} e⁻ → quedan ${totalValence - 2 * n} e⁻.`,
    `<b>3. Octetos periféricos y no enlazantes:</b> los ligandos toman ${ligLonePairs.reduce((a, b) => a + b, 0)} pares solitarios; al átomo central ${central} le quedan <b>${m} par(es) libre(s) (E = ${m})${eRad > 0 ? " + 1 e⁻ desapareado (•, radical libre)" : ""}</b>.`,
    piBonds > 0
      ? `<b>4. Enlaces múltiples π:</b> se promueven ${piBonds} par(es) para formar enlaces múltiples (órdenes: ${bondOrders.join(", ")}) ${canExpand ? "reduciendo cargas formales" : "completando el octeto"}.`
      : `<b>4. Enlaces y cargas formales:</b> todos son enlaces simples σ; q_f(${central}) = ${fcAStr}${resonanceCount > 1 ? ` · Resonancia (${resonanceCount} formas)` : ""}.`,
    `<b>5. Clasificación TRPEV:</b> n = ${n} ligandos + ${m}E${eRad > 0 ? " + 1e•" : ""} → <b>SN = ${sn} (${mGeom.notation})</b> → Electrónica: <b>${eGeom.name}</b> · Molecular: <b>${mGeom.name}</b>.`,
  ];

  const formula = (metaOverride && metaOverride.formula) || formatFormulaPretty(central, ligands, charge);
  const radicalNote = eRad > 0
    ? `⚠️ Especie de capa abierta (RADICAL LIBRE con ${totalValence} e⁻ impares): el electrón desapareado (•) sobre ${central} ocupa un dominio estérico propio (lóbulo naranja con 1 e⁻). Si buscabas el ion estable de capa cerrada, ajustá la Carga a +1 (${formatFormulaPretty(central, ligands, charge + 1)}, ${totalValence - 1} e⁻) o −1 (${formatFormulaPretty(central, ligands, charge - 1)}, ${totalValence + 1} e⁻).`
    : null;

  const radicalAnglesStr =
    (eRad > 0 && sn === 3 && m === 0) ? "> 120° (~134°, radical •NO₂)"
    : (eRad > 0 && sn === 4 && m === 1) ? "> 109.5° (~117.5° en •ClO₂; e• repele menos que E)"
    : (eRad > 0 && sn === 4 && m === 0) ? "~109°–112° (piramidal suave, radical)"
    : mGeom.angles;

  return {
    formula,
    name: (metaOverride && metaOverride.name) || (eRad > 0 ? `Radical libre •${formula}` : `Especie ${formula}`),
    central,
    ligands,
    charge,
    totalValence,
    bondOrders,
    ligLonePairs,
    centralLP: m,
    unpairedCentral: eRad,
    fcA,
    fcX,
    resonanceCount,
    n,
    m,
    eRad,
    sn,
    notation: mGeom.notation,
    electronicGeom: eGeom.name,
    molecularGeom: mGeom.name,
    hybridization: eGeom.hyb,
    idealAnglesStr: eGeom.idealAngles,
    trpevAnglesStr: radicalAnglesStr,
    modelAngleMin: minAngle,
    modelAngleMax: maxAngle,
    isPolar,
    dipoleVec: isPolar ? dipDir : [0, 0, 0],
    poly,
    idealLigVecs,
    idealLpVecs,
    idealRadVecs,
    realLigVecs,
    realLpVecs,
    realRadVecs,
    bondLengths,
    steps,
    ruleText: mGeom.rule,
    expAngle: metaOverride ? metaOverride.expAngle : null,
    expBond: metaOverride ? metaOverride.expBond : null,
    expDipole: metaOverride ? metaOverride.expDipole : null,
    highlight: (metaOverride && metaOverride.highlight) || radicalNote ||
      (resonanceCount > 1
        ? `Presenta ${resonanceCount} estructuras resonantes equivalentes: en la molécula real todos los enlaces del mismo tipo tienen igual longitud y orden fraccionario.`
        : `En el modelo TRPEV, los ${sn} dominios electrónicos minimizan su repulsión electrostática dando geometría ${mGeom.name.toLowerCase()} (${isPolar ? "polar" : "apolar"}).`),
  };
}

// ============================================================================
// 25 ARQUETIPOS DIDÁCTICOS CURADOS (SN = 2 .. 6)
// ============================================================================
const PRESETS = [
  { id: "CO2", label: "CO₂ — AX₂E₀ · Lineal (SN=2, doble enlace)", central: "C", ligands: ["O", "O"], charge: 0, formula: "CO₂", name: "Dióxido de carbono", expAngle: "180.0°", expBond: "1.160 Å", expDipole: "0.00 D (Apolar)", highlight: "Cada doble enlace C=O cuenta como 1 solo dominio (SN = 2). Los dos dipolos intensos son opuestos a 180° y se cancelan exactamente (μ = 0 D)." },
  { id: "BeH2", label: "BeH₂ — AX₂E₀ · Lineal (octeto incompleto)", central: "Be", ligands: ["H", "H"], charge: 0, formula: "BeH₂", name: "Hidruro de berilio", expAngle: "180.0°", expBond: "1.326 Å", expDipole: "0.00 D (Apolar)", highlight: "El Be tiene solo 2 e⁻ de valencia y forma 2 enlaces simples (octeto incompleto de 4 e⁻, E = 0): geometría lineal perfecta de 180°." },
  { id: "HCN", label: "HCN — AX₂E₀ · Lineal polar (enlace triple)", central: "C", ligands: ["N", "H"], charge: 0, formula: "HCN", name: "Cianuro de hidrógeno", expAngle: "180.0°", expBond: "1.153 Å (C≡N)", expDipole: "2.99 D (Polar)", highlight: "El enlace triple C≡N cuenta como 1 dominio y el C–H como otro (SN = 2, 180°). Al ser ligandos distintos, los dipolos NO se cancelan y resulta fuertemente polar." },
  { id: "BF3", label: "BF₃ — AX₃E₀ · Trigonal Plana (SN=3)", central: "B", ligands: ["F", "F", "F"], charge: 0, formula: "BF₃", name: "Trifluoruro de boro", expAngle: "120.0°", expBond: "1.313 Å", expDipole: "0.00 D (Apolar)", highlight: "El B (3 e⁻) forma 3 enlaces B–F con octeto incompleto (6 e⁻, E = 0): triángulo equilátero plano de 120° y momento dipolar neto nulo." },
  { id: "H2CO", label: "H₂CO — AX₃E₀ · Efecto doble enlace C=O", central: "C", ligands: ["O", "H", "H"], charge: 0, formula: "H₂CO", name: "Formaldehído (metanal)", expAngle: "116.5° (H-C-H) · 121.8° (H-C=O)", expBond: "1.203 Å (C=O)", expDipole: "2.33 D (Polar)", highlight: "El dominio del doble enlace C=O (4 e⁻) es más voluminoso que los simples C–H (2 e⁻), abriendo ∠H-C=O a 121.8° y cerrando ∠H-C-H a 116.5°." },
  { id: "CO3_2-", label: "CO₃²⁻ — AX₃E₀ · Ion Carbonato (Resonancia)", central: "C", ligands: ["O", "O", "O"], charge: -2, formula: "CO₃²⁻", name: "Ion carbonato", expAngle: "120.0°", expBond: "1.286 Å (orden 1.33)", expDipole: "0.00 D (Ion D₃h)", highlight: "24 e⁻ de valencia y 3 estructuras resonantes equivalentes (1 C=O y 2 C–O⁻). En la realidad cuántica los 3 enlaces C–O son idénticos a 120.0°." },
  { id: "NO3-", label: "NO₃⁻ — AX₃E₀ · Ion Nitrato (Resonancia)", central: "N", ligands: ["O", "O", "O"], charge: -1, formula: "NO₃⁻", name: "Ion nitrato", expAngle: "120.0°", expBond: "1.243 Å (orden 1.33)", expDipole: "0.00 D (Ion D₃h)", highlight: "Isoelectrónico con CO₃²⁻ (24 e⁻): el N lleva carga formal +1, dos O llevan −1 y un O es neutro, deslocalizado por resonancia en los 3 enlaces." },
  { id: "SO2", label: "SO₂ — AX₂E₁ · Angular Trigonal (SN=3)", central: "S", ligands: ["O", "O"], charge: 0, formula: "SO₂", name: "Dióxido de azufre", bondOrders: [2, 2], expAngle: "119.3°", expBond: "1.431 Å", expDipole: "1.63 D (Polar)", highlight: "El S (6 e⁻) retiene 1 par solitario E (AX₂E₁, SN = 3) que cierra el ángulo ideal de 120° a 119.3° y vuelve polar a la molécula (a diferencia del CO₂)." },
  { id: "O3", label: "O₃ — AX₂E₁ · Ozono (Resonancia + Par libre)", central: "O", ligands: ["O", "O"], charge: 0, formula: "O₃", name: "Ozono", bondOrders: [2, 1], expAngle: "116.8°", expBond: "1.278 Å (orden 1.5)", expDipole: "0.53 D (Polar)", highlight: "El O central tiene carga formal +1 y 1 par solitario E (AX₂E₁); la resonancia iguala ambos enlaces O–O con ángulo de 116.8°." },
  { id: "CH4", label: "CH₄ — AX₄E₀ · Tetraedro Regular (SN=4)", central: "C", ligands: ["H", "H", "H", "H"], charge: 0, formula: "CH₄", name: "Metano", expAngle: "109.47°", expBond: "1.087 Å", expDipole: "0.00 D (Apolar)", highlight: "Arquetipo sp³ perfecto: los 4 pares enlazantes idénticos adoptan exactamente arccos(−1/3) = 109.47° con simetría Td y dipolo nulo." },
  { id: "NH4+", label: "NH₄⁺ — AX₄E₀ · Ion Amonio (Catión Tetraédrico)", central: "N", ligands: ["H", "H", "H", "H"], charge: 1, formula: "NH₄⁺", name: "Ion amonio", expAngle: "109.47°", expBond: "1.021 Å", expDipole: "0.00 D (Ion Td)", highlight: "Isoelectrónico con CH₄ (8 e⁻): al protonarse NH₃, el par libre pasa a ser un cuarto enlace N–H y el ángulo se abre de 106.7° a 109.47° exactos." },
  { id: "NH3", label: "NH₃ — AX₃E₁ · Piramidal Trigonal (SN=4)", central: "N", ligands: ["H", "H", "H"], charge: 0, formula: "NH₃", name: "Amoníaco", expAngle: "106.7°", expBond: "1.012 Å", expDipole: "1.47 D (Polar)", highlight: "1 par solitario E sobre el N comprime los 3 enlaces N–H por repulsión E–X > X–X, cerrando el ángulo tetraédrico de 109.47° a 106.7°." },
  { id: "PH3", label: "PH₃ — AX₃E₁ · Fosfina (Efecto Drago ~93.5°)", central: "P", ligands: ["H", "H", "H"], charge: 0, formula: "PH₃", name: "Fosfina", expAngle: "93.5°", expBond: "1.420 Å", expDipole: "0.57 D (Polar)", highlight: "¡Contraste clave con NH₃! En el 3° período el orbital 3s se mezcla muy poco con los 3p: el par libre queda casi puro en 3s y los enlaces P–H usan 3p (~90°)." },
  { id: "H3O+", label: "H₃O⁺ — AX₃E₁ · Ion Hidronio (Piramidal)", central: "O", ligands: ["H", "H", "H"], charge: 1, formula: "H₃O⁺", name: "Ion hidronio", expAngle: "111.3°", expBond: "0.976 Å", expDipole: "Polar (C₃v)", highlight: "Isoelectrónico con NH₃ (8 e⁻): el O lleva carga formal +1 y conserva 1 par solitario E, dando geometría piramidal trigonal." },
  { id: "H2O", label: "H₂O — AX₂E₂ · Angular con 2 Pares Libres (SN=4)", central: "O", ligands: ["H", "H"], charge: 0, formula: "H₂O", name: "Agua", expAngle: "104.5°", expBond: "0.958 Å", expDipole: "1.85 D (Polar)", highlight: "Secuencia clásica SN = 4: CH₄ (0E: 109.5°) → NH₃ (1E: 106.7°) → H₂O (2E: 104.5°). La doble repulsión E–E > E–X > X–X comprime aún más el ángulo." },
  { id: "H2S", label: "H₂S — AX₂E₂ · Sulfuro de H (~92.1°, 3° per.)", central: "S", ligands: ["H", "H"], charge: 0, formula: "H₂S", name: "Sulfuro de hidrógeno", expAngle: "92.1°", expBond: "1.336 Å", expDipole: "0.98 D (Polar)", highlight: "Al bajar de O (104.5°) a S (92.1°), los orbitales 3s y 3p casi no hibridan y los enlaces S–H quedan casi ortogonales (90°)." },
  { id: "OF2", label: "OF₂ — AX₂E₂ · Regla de Bent / Electronegatividad", central: "O", ligands: ["F", "F"], charge: 0, formula: "OF₂", name: "Difluoruro de oxígeno", expAngle: "103.1°", expBond: "1.409 Å", expDipole: "0.30 D (Polar)", highlight: "El F (χ = 3.98) atrae los pares enlazantes lejos del O central, reduciendo la repulsión X–X y cerrando ∠F–O–F a 103.1° (< 104.5° del H₂O)." },
  { id: "SO4_2-", label: "SO₄²⁻ — AX₄E₀ · Ion Sulfato (Tetraédrico)", central: "S", ligands: ["O", "O", "O", "O"], charge: -2, formula: "SO₄²⁻", name: "Ion sulfato", expAngle: "109.47°", expBond: "1.490 Å", expDipole: "0.00 D (Ion Td)", highlight: "32 e⁻ de valencia. Minimizar cargas formales da 2 S=O y 2 S–O⁻ en resonancia (6 formas equivalentes), produciendo un tetraedro perfecto de 109.47°." },
  { id: "PF5", label: "PF₅ — AX₅E₀ · Bipirámide Trigonal (SN=5)", central: "P", ligands: ["F", "F", "F", "F", "F"], charge: 0, formula: "PF₅", name: "Pentafluoruro de fósforo", expAngle: "120° (eq) · 90°/180° (ax)", expBond: "1.534 Å (eq) / 1.577 Å (ax)", expDipole: "0.00 D (Apolar)", highlight: "Los 2 enlaces axiales (1.577 Å) son más largos que los 3 ecuatoriales (1.534 Å) por sufrir 3 repulsiones a 90° en vez de 2. En cuántica el eje axial es un enlace 3c-4e." },
  { id: "SF4", label: "SF₄ — AX₄E₁ · Balancín / Seesaw (SN=5)", central: "S", ligands: ["F", "F", "F", "F"], charge: 0, formula: "SF₄", name: "Tetrafluoruro de azufre", expAngle: "101.6° (eq) · 173.1° (ax)", expBond: "1.545 Å (eq) / 1.646 Å (ax)", expDipole: "0.63 D (Polar)", highlight: "El par solitario E ocupa una posición ECUATORIAL (solo 2 interacciones a 90°), empujando el eje axial de 180° a 173.1° y cerrando F_eq–S–F_eq de 120° a 101.6°." },
  { id: "ClF3", label: "ClF₃ — AX₃E₂ · Forma de T (SN=5)", central: "Cl", ligands: ["F", "F", "F"], charge: 0, formula: "ClF₃", name: "Trifluoruro de cloro", expAngle: "87.5° (Ax-Cl-Eq) · 175°", expBond: "1.598 Å (eq) / 1.698 Å (ax)", expDipole: "0.60 D (Polar)", highlight: "Los 2 pares solitarios del Cl ocupan 2 sitios ecuatoriales, dejando 2 F axiales y 1 F ecuatorial en 'T' con ángulo comprimido a 87.5°." },
  { id: "XeF2", label: "XeF₂ — AX₂E₃ · Lineal con 3 Pares Libres (SN=5)", central: "Xe", ligands: ["F", "F"], charge: 0, formula: "XeF₂", name: "Difluoruro de xenón", expAngle: "180.0°", expBond: "1.977 Å", expDipole: "0.00 D (Apolar)", highlight: "Los 3 pares solitarios del Xe (8 e⁻) ocupan las 3 posiciones ecuatoriales a 120° cancelándose mutuamente: los 2 enlaces Xe–F quedan lineales a 180.0° exactos." },
  { id: "SF6", label: "SF₆ — AX₆E₀ · Octaedro Regular (SN=6)", central: "S", ligands: ["F", "F", "F", "F", "F", "F"], charge: 0, formula: "SF₆", name: "Hexafluoruro de azufre", expAngle: "90.0° · 180.0°", expBond: "1.561 Å", expDipole: "0.00 D (Apolar)", highlight: "6 dominios equivalentes en octaedro perfecto (μ = 0 D). En química cuántica se explica por 3 enlaces 3c-4e altamente polarizados sin necesitar orbitales 3d." },
  { id: "BrF5", label: "BrF₅ — AX₅E₁ · Piramidal Cuadrada (SN=6)", central: "Br", ligands: ["F", "F", "F", "F", "F"], charge: 0, formula: "BrF₅", name: "Pentafluoruro de bromo", expAngle: "84.8° (Ax-Br-Eq)", expBond: "1.689 Å (ax) / 1.774 Å (eq)", expDipole: "1.51 D (Polar)", highlight: "1 par solitario E en la base del octaedro empuja los 4 átomos de F ecuatoriales hacia arriba, cerrando el ángulo de 90° a 84.8°." },
  { id: "XeF4", label: "XeF₄ — AX₄E₂ · Plana Cuadrada (SN=6)", central: "Xe", ligands: ["F", "F", "F", "F"], charge: 0, formula: "XeF₄", name: "Tetrafluoruro de xenón", expAngle: "90.0° · 180.0°", expBond: "1.953 Å", expDipole: "0.00 D (Apolar)", highlight: "Los 2 pares solitarios E se ubican en posiciones opuestas (TRANS, 180°) para minimizar la repulsión E–E, dejando los 4 F en un plano cuadrado perfecto (μ = 0 D)." },
];

/**
 * Parsea una fórmula libre como "PCl3", "NO2-", "CO3^2-", "SO42-", "NH4+", "H3O+", "XeF4", "ICl4-".
 */
function parseAndSolveFormula(raw) {
  let s = (raw || "").trim()
    .replace(/₀/g, "0").replace(/₁/g, "1").replace(/₂/g, "2").replace(/₃/g, "3").replace(/₄/g, "4")
    .replace(/₅/g, "5").replace(/₆/g, "6").replace(/₇/g, "7").replace(/₈/g, "8").replace(/₉/g, "9")
    .replace(/⁰/g, "0").replace(/¹/g, "1").replace(/²/g, "2").replace(/³/g, "3")
    .replace(/⁺/g, "+").replace(/⁻/g, "-").replace(/−/g, "-").replace(/\s+/g, "");

  if (!s) return { error: "Ingresá una fórmula química (ej: H2O, PCl3, NO2-, CO3^2-, XeF4)." };

  // Coincidencia directa con arquetipos
  const normKey = s.replace(/\^/g, "").toLowerCase();
  const matchPreset = PRESETS.find(p => p.id.replace("_", "").toLowerCase() === normKey ||
    p.formula.replace(/₀/g, "0").replace(/₁/g, "1").replace(/₂/g, "2").replace(/₃/g, "3").replace(/₄/g, "4").replace(/₅/g, "5").replace(/₆/g, "6").replace(/²/g, "2").replace(/⁺/g, "+").replace(/⁻/g, "-").toLowerCase() === normKey);
  if (matchPreset) {
    return solveLewisAndTRPEV(matchPreset.central, matchPreset.ligands, matchPreset.charge, matchPreset);
  }

  // Extraer carga al final distinguiendo subíndices (NO2-, ClO4-, NH4+) de cargas explícitas (CO3^2-, SO42-, PO4^3-)
  let charge = 0;
  const mExplicit = s.match(/\^([0-9]*)([+-])$/);
  if (mExplicit) {
    const mag = mExplicit[1] ? parseInt(mExplicit[1], 10) : 1;
    charge = mExplicit[2] === "+" ? mag : -mag;
    s = s.slice(0, mExplicit.index);
  } else {
    const mDoubleDigit = s.match(/([0-9])([2-4])([+-])$/);
    if (mDoubleDigit) {
      charge = mDoubleDigit[3] === "+" ? parseInt(mDoubleDigit[2], 10) : -parseInt(mDoubleDigit[2], 10);
      s = s.slice(0, mDoubleDigit.index + 1); // conservar el primer dígito como subíndice del átomo
    } else {
      const mSignOnly = s.match(/([+-])$/);
      if (mSignOnly) {
        charge = mSignOnly[1] === "+" ? 1 : -1;
        s = s.slice(0, mSignOnly.index);
      }
    }
  }

  // Tokenizar elementos y subíndices
  const tokens = [];
  const re = /([A-Z][a-z]?)([0-9]*)/g;
  let m, consumed = 0;
  while ((m = re.exec(s)) !== null) {
    if (m.index !== consumed) return { error: `No se reconoció la fórmula "${raw}". Usá símbolos químicos válidos (ej: PCl3, SO3, NO2-, ClO4-).` };
    consumed = re.lastIndex;
    const el = m[1];
    if (!(el in VALENCE_E)) return { error: `Elemento "${el}" no soportado en el modelo representativo TRPEV (s/p).` };
    const cnt = m[2] ? parseInt(m[2], 10) : 1;
    tokens.push({ el, cnt });
  }
  if (consumed !== s.length || tokens.length === 0) {
    return { error: `Formato inválido "${raw}". Ejemplos: CH4, NH3, NO2-, ClO4-, XeF4, I3-.` };
  }

  // Expandir lista de átomos
  const allAtoms = [];
  for (const t of tokens) for (let i = 0; i < t.cnt; i++) allAtoms.push(t.el);
  if (allAtoms.length < 3 || allAtoms.length > 7) {
    return { error: `El modelo AXₙEₘ soporta entre 3 y 7 átomos (1 central A + 2 a 6 ligandos X). "${raw}" tiene ${allAtoms.length} átomos.` };
  }

  // Elegir átomo central: nunca H ni F (si hay otro), preferir el que aparece 1 sola vez y tiene menor electronegatividad
  const counts = {};
  for (const a of allAtoms) counts[a] = (counts[a] || 0) + 1;
  let centralIdx = 0, bestScore = -1e9;
  for (let i = 0; i < allAtoms.length; i++) {
    const el = allAtoms[i];
    if (el === "H") continue;
    let sc = 0;
    if (counts[el] === 1) sc += 20;
    if (el === "F") sc -= 15;
    sc -= (PAULING_EN[el] || 2.5) * 3;
    if (sc > bestScore) { bestScore = sc; centralIdx = i; }
  }
  const central = allAtoms[centralIdx];
  const ligands = allAtoms.filter((_, i) => i !== centralIdx);
  return solveLewisAndTRPEV(central, ligands, charge, null);
}
