// ============================================================
// Colour math
// ============================================================

function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if      (h < 60)  { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else              { r = c; g = 0; b = x; }
    return [r + m, g + m, b + m];
}

function rgbToHsv(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    let h = 0;
    if (delta > 0) {
        if      (max === r) h = 60 * (((g - b) / delta) % 6);
        else if (max === g) h = 60 * ((b - r) / delta + 2);
        else                h = 60 * ((r - g) / delta + 4);
    }
    if (h < 0) h += 360;
    return [h, max === 0 ? 0 : delta / max, max];
}

function srgbToLinear(c) {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c) {
    c = Math.max(0, Math.min(1, c));
    return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function hsvToCss(h, s, v) {
    const [r, g, b] = hsvToRgb(h, s / 100, v / 100);
    return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
}

function computeCombinedLightFrom(amb, lgt) {
    const enc = state.linearLight ? srgbToLinear : (c => c);
    const dec = state.linearLight ? linearToSrgb : (c => Math.max(0, Math.min(1, c)));
    const [ar, ag, ab] = hsvToRgb(amb.h, amb.s / 100, amb.v / 100).map(enc);
    const [lr, lg, lb] = hsvToRgb(lgt.h, lgt.s / 100, lgt.v / 100).map(enc);
    const [h, s, v] = rgbToHsv(dec(Math.min(1, ar + lr)), dec(Math.min(1, ag + lg)), dec(Math.min(1, ab + lb)));
    return { h, s: s * 100, v: v * 100 };
}

function computeCombinedLight() {
    return computeCombinedLightFrom(state.ambient, state.light);
}

function computePerceived(obj, amb, lgt) {
    const enc = state.linearLight ? srgbToLinear : (c => c);
    const dec = state.linearLight ? linearToSrgb : (c => Math.max(0, Math.min(1, c)));

    const toWorking = ({ h, s, v }) => {
        const [r, g, b] = hsvToRgb(h, s / 100, v / 100);
        return [enc(r), enc(g), enc(b)];
    };

    const [or, og, ob] = toWorking(obj);
    const [ar, ag, ab] = toWorking(amb);
    const [lr, lg, lb] = toWorking(lgt);

    // Clamp the light sum per channel first so a maxed-out ambient leaves no room for extra light
    const pr = or * Math.min(1, ar + lr);
    const pg = og * Math.min(1, ag + lg);
    const pb = ob * Math.min(1, ab + lb);

    const [h, s, v] = rgbToHsv(dec(pr), dec(pg), dec(pb));
    return { h, s: s * 100, v: v * 100 };
}

// ============================================================
// State
// ============================================================

const state = {
    object:  { h: 25,  s: 85, v: 78 },
    ambient: { h: 220, s: 40, v: 55 },
    light:   { h: 45,  s: 65, v: 78 },
    sweep:   { source: 'object', component: 'h' },
    linearLight: true
};

// ============================================================
// DOM binding
// ============================================================

const SOURCES = ['object', 'ambient', 'light'];

function clamp(val, lo, hi) {
    return Math.max(lo, Math.min(hi, val));
}

function initInputs() {
    SOURCES.forEach(id => {
        const section = document.getElementById(`input-${id}`);
        const sliderH = section.querySelector('.slider-h');
        const sliderS = section.querySelector('.slider-s');
        const sliderV = section.querySelector('.slider-v');
        const numH    = section.querySelector('.num-h');
        const numS    = section.querySelector('.num-s');
        const numV    = section.querySelector('.num-v');

        sliderH.value = numH.value = state[id].h;
        sliderS.value = numS.value = state[id].s;
        sliderV.value = numV.value = state[id].v;

        function set(h, s, v) {
            h = clamp(Math.round(+h), 0, 360);
            s = clamp(Math.round(+s), 0, 100);
            v = clamp(Math.round(+v), 0, 100);
            state[id] = { h, s, v };
            sliderH.value = numH.value = h;
            sliderS.value = numS.value = s;
            sliderV.value = numV.value = v;
            updateAll();
        }

        sliderH.addEventListener('input',  () => set(sliderH.value, state[id].s, state[id].v));
        sliderS.addEventListener('input',  () => set(state[id].h, sliderS.value, state[id].v));
        sliderV.addEventListener('input',  () => set(state[id].h, state[id].s, sliderV.value));
        numH.addEventListener('change', () => set(numH.value, state[id].s, state[id].v));
        numS.addEventListener('change', () => set(state[id].h, numS.value, state[id].v));
        numV.addEventListener('change', () => set(state[id].h, state[id].s, numV.value));
    });

    document.getElementById('sweep-source').addEventListener('change', e => {
        state.sweep.source = e.target.value;
        updateAll();
    });

    document.getElementById('linear-toggle').addEventListener('change', e => {
        state.linearLight = e.target.checked;
        updateAll();
    });

    document.querySelectorAll('.component-btns button').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.component-btns button').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            state.sweep.component = btn.dataset.comp;
            updateAll();
        });
    });
}

// ============================================================
// UI update
// ============================================================

function updateAll() {
    SOURCES.forEach(id => {
        const { h, s, v } = state[id];
        document.getElementById(`swatch-${id}`).style.background = hsvToCss(h, s, v);
        updateSliderGradients(id, h, s, v);
    });

    const p = computePerceived(state.object, state.ambient, state.light);
    document.getElementById('swatch-perceived').style.background = hsvToCss(p.h, p.s, p.v);
    document.getElementById('out-h').textContent = `H: ${Math.round(p.h)}°`;
    document.getElementById('out-s').textContent = `S: ${Math.round(p.s)}%`;
    document.getElementById('out-v').textContent = `V: ${Math.round(p.v)}%`;

    drawGraphs();
}

function updateSliderGradients(id, h, s, v) {
    const section = document.getElementById(`input-${id}`);

    const hueGrad = 'linear-gradient(to right,hsl(0,100%,50%),hsl(60,100%,50%),hsl(120,100%,50%),hsl(180,100%,50%),hsl(240,100%,50%),hsl(300,100%,50%),hsl(360,100%,50%))';
    setGradient(section.querySelector('.slider-h'), hueGrad);

    const grey    = hsvToCss(h, 0, v);
    const fullSat = hsvToCss(h, 100, v);
    setGradient(section.querySelector('.slider-s'), `linear-gradient(to right,${grey},${fullSat})`);

    const fullBright = hsvToCss(h, s, 100);
    setGradient(section.querySelector('.slider-v'), `linear-gradient(to right,#000,${fullBright})`);
}

function setGradient(el, gradient) {
    el.style.setProperty('--track-bg', gradient);
    el.style.background = gradient;
}

// ============================================================
// D3 graphs
// ============================================================

const MARGIN = { top: 12, right: 14, bottom: 38, left: 42 };
const GRAPH_H = 170;

const GRAPH_CONFIGS = [
    { id: 'graph-h', acc: d => d.dH, refAcc: null,           includeZero: true,  fixedY: null, yLabel: 'Hue shift (°)',  color: '#ff6b9d' },
    { id: 'graph-s', acc: d => d.dS, refAcc: null,           includeZero: true,  fixedY: null, yLabel: 'Sat change (%)', color: '#00d4ff' },
    { id: 'graph-v', acc: d => d.dV, refAcc: d => d.naiveDV, includeZero: true,  fixedY: null, yLabel: 'Value change (%)', color: '#ffd166' },
];

function buildSweepData() {
    const { source, component } = state.sweep;
    const xMax = component === 'h' ? 360 : 100;
    const data = [];
    for (let i = 0; i <= xMax; i++) {
        const modified = { ...state[source], [component]: i };
        const obj = source === 'object'  ? modified : state.object;
        const amb = source === 'ambient' ? modified : state.ambient;
        const lgt = source === 'light'   ? modified : state.light;
        const p = computePerceived(obj, amb, lgt);

        // Hue shift: circular difference, suppressed when object or perceived is near-achromatic
        let dH = 0;
        if (obj.s > 3 && p.s > 3) {
            dH = p.h - obj.h;
            if (dH > 180) dH -= 360;
            if (dH < -180) dH += 360;
        }

        // Saturation change vs object saturation
        const dS = p.s - obj.s;

        // Value change vs object value
        const dV = p.v - obj.v;

        // Naive expected change: greyscale-only prediction minus original value
        const naiveV = (obj.v / 100) * Math.min((amb.v + lgt.v) / 100, 1) * 100;
        const naiveDV = naiveV - obj.v;

        // Input position: object (if sweeping object) or combined light (if sweeping a light)
        let iH, iS, iV;
        if (source === 'object') {
            iH = obj.h; iS = obj.s; iV = obj.v;
        } else {
            const cl = computeCombinedLightFrom(amb, lgt);
            iH = cl.h; iS = cl.s; iV = cl.v;
        }

        data.push({ x: i, dH, dS, dV, naiveDV, pH: p.h, pS: p.s, pV: p.v, iH, iS, iV });
    }
    return data;
}

function drawColourWheel(data, currentVal) {
    const canvas = document.getElementById('canvas-wheel');
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const ds = Math.max(canvas.clientWidth || 0, 60);
    canvas.width = canvas.height = Math.round(ds * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, ds, ds);
    const cx = ds / 2, cy = ds / 2;
    const maxR = ds / 2 - 6;

    // Background rendered at reduced resolution then scaled for performance.
    // A 2-pixel soft alpha falloff is baked into the source pixels so that
    // bilinear upscaling produces a naturally smooth edge at any display size —
    // no clipping or compositing mask needed.
    const BG = 200;
    const bk = document.createElement('canvas');
    bk.width = bk.height = BG;
    const bc = bk.getContext('2d');
    const bx = BG / 2, by = BG / 2, br = BG / 2 - 2;
    const img = bc.createImageData(BG, BG);
    for (let y = 0; y < BG; y++) {
        for (let x = 0; x < BG; x++) {
            const dx = x - bx, dy = y - by;
            const r = Math.sqrt(dx * dx + dy * dy);
            if (r > br + 1) continue;
            const hue = ((-Math.atan2(dy, dx) * 180 / Math.PI) + 360) % 360;
            const [R, G, B] = hsvToRgb(hue, Math.min(r / br, 1), 1.0);
            // Smooth alpha over the outermost 2 source pixels
            const alpha = r < br - 1 ? 1 : Math.max(0, (br + 1 - r) / 2);
            const i4 = (y * BG + x) * 4;
            img.data[i4]   = R * 255 | 0;
            img.data[i4+1] = G * 255 | 0;
            img.data[i4+2] = B * 255 | 0;
            img.data[i4+3] = alpha * 255 | 0;
        }
    }
    bc.putImageData(img, 0, 0);
    ctx.drawImage(bk, 0, 0, ds, ds);

    // H(°), S(0-100) → canvas coords; H goes counter-clockwise from right
    function hsToXY(h, s) {
        const r = (s / 100) * maxR;
        const a = h * Math.PI / 180;
        return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
    }

    const cl = computeCombinedLight();
    const objCss = hsvToCss(state.object.h, state.object.s, state.object.v);
    const clCss  = hsvToCss(cl.h, cl.s, cl.v);
    const isObjSweep = state.sweep.source === 'object';

    // Input sweep trace (drawn before dots so dots sit on top)
    if (data.length > 1) {
        const inputCss = isObjSweep ? objCss : clCss;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur  = 4;
        ctx.strokeStyle = inputCss;
        ctx.lineWidth   = 1.5;
        ctx.lineJoin    = 'round';
        ctx.lineCap     = 'round';
        ctx.beginPath();
        data.forEach((pt, i) => {
            const [px, py] = hsToXY(pt.iH, pt.iS);
            i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
    }

    // Object colour ring
    const [ox, oy] = hsToXY(state.object.h, state.object.s);
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.fillStyle   = objCss;
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.arc(ox, oy, 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();

    // Combined light ring
    if (cl.v > 0.5) {
        const [lx, ly] = hsToXY(cl.h, cl.s);
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.fillStyle   = clCss;
        ctx.lineWidth   = 1.5;
        ctx.beginPath();
        ctx.arc(lx, ly, 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
    }

    // Perceived sweep curve
    if (data.length > 1) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur  = 4;
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth   = 1.5;
        ctx.lineJoin    = 'round';
        ctx.lineCap     = 'round';
        ctx.beginPath();
        data.forEach((pt, i) => {
            const [px, py] = hsToXY(pt.pH, pt.pS);
            i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
    }

    // Current value dot
    const curW = data.find(d => d.x === currentVal);
    if (curW) {
        const [px, py] = hsToXY(curW.pH, curW.pS);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur  = 5;
        ctx.fillStyle   = '#fff';
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth   = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    // Rim drawn last so it always sits on top of the sweep curve
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, 2 * Math.PI);
    ctx.stroke();
}

function drawSVBox(data, currentVal) {
    const canvas = document.getElementById('canvas-sv');
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const ds = Math.max(canvas.clientWidth || 0, 60);
    canvas.width = canvas.height = Math.round(ds * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, ds, ds);

    // Background at reduced resolution, scaled up
    const percH = computePerceived(state.object, state.ambient, state.light).h;
    const BG = 200;
    const bk = document.createElement('canvas');
    bk.width = bk.height = BG;
    const bc = bk.getContext('2d');
    const img = bc.createImageData(BG, BG);
    for (let y = 0; y < BG; y++) {
        for (let x = 0; x < BG; x++) {
            const [R, G, B] = hsvToRgb(percH, x / (BG - 1), 1 - y / (BG - 1));
            const i4 = (y * BG + x) * 4;
            img.data[i4]   = R * 255 | 0;
            img.data[i4+1] = G * 255 | 0;
            img.data[i4+2] = B * 255 | 0;
            img.data[i4+3] = 255;
        }
    }
    bc.putImageData(img, 0, 0);
    ctx.drawImage(bk, 0, 0, ds, ds);

    // S(0-100), V(0-100) → canvas coords; V=100% at top (y=0)
    function svToXY(s, v) {
        return [(s / 100) * (ds - 1), (1 - v / 100) * (ds - 1)];
    }

    const clSV = computeCombinedLight();
    const objCssSV = hsvToCss(state.object.h, state.object.s, state.object.v);
    const clCssSV  = hsvToCss(clSV.h, clSV.s, clSV.v);
    const isObjSweepSV = state.sweep.source === 'object';

    // Input sweep trace (drawn before dots so dots sit on top)
    if (data.length > 1) {
        const inputCss = isObjSweepSV ? objCssSV : clCssSV;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur  = 4;
        ctx.strokeStyle = inputCss;
        ctx.lineWidth   = 1.5;
        ctx.lineJoin    = 'round';
        ctx.lineCap     = 'round';
        ctx.beginPath();
        data.forEach((pt, i) => {
            const [px, py] = svToXY(pt.iS, pt.iV);
            i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
    }

    // Object colour ring
    const [ox, oy] = svToXY(state.object.s, state.object.v);
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.fillStyle   = objCssSV;
    ctx.lineWidth   = 1.5;
    ctx.beginPath();
    ctx.arc(ox, oy, 5, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();

    // Combined light ring
    if (clSV.v > 0.5) {
        const [lx, ly] = svToXY(clSV.s, clSV.v);
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.fillStyle   = clCssSV;
        ctx.lineWidth   = 1.5;
        ctx.beginPath();
        ctx.arc(lx, ly, 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
    }

    // Perceived sweep curve
    if (data.length > 1) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur  = 4;
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth   = 1.5;
        ctx.lineJoin    = 'round';
        ctx.lineCap     = 'round';
        ctx.beginPath();
        data.forEach((pt, i) => {
            const [px, py] = svToXY(pt.pS, pt.pV);
            i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
    }

    // Current value dot
    const curSV = data.find(d => d.x === currentVal);
    if (curSV) {
        const [px, py] = svToXY(curSV.pS, curSV.pV);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur  = 5;
        ctx.fillStyle   = '#fff';
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth   = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }
}

function drawGraphs() {
    const data = buildSweepData();
    const { source, component } = state.sweep;
    const currentVal = state[source][component];
    const xMax  = component === 'h' ? 360 : 100;
    const xUnit = component === 'h' ? '°' : '%';
    const compName = { h: 'Hue', s: 'Saturation', v: 'Value' }[component];
    const srcName  = { object: 'Object', ambient: 'Ambient', light: 'Light' }[source];
    const xLabel = `${srcName} ${compName} (${xUnit === '°' ? '°' : '%'})`;

    const xTickValues = component === 'h' ? [0, 60, 120, 180, 240, 300, 360] : null;
    GRAPH_CONFIGS.forEach(cfg => drawOneGraph(cfg, data, xMax, xLabel, currentVal, xTickValues));
    drawColourWheel(data, currentVal);
    drawSVBox(data, currentVal);
}

function drawOneGraph({ id, acc, refAcc, includeZero, fixedY, yLabel, color }, data, xMax, xLabel, currentVal, xTickValues) {
    const svgEl = document.getElementById(id);
    const panel = svgEl.closest('.graph-panel');
    const totalW = Math.max(180, panel.clientWidth - 24);
    const totalH = Math.max(120, svgEl.clientHeight || GRAPH_H);
    const innerW = totalW - MARGIN.left - MARGIN.right;
    const innerH = totalH - MARGIN.top - MARGIN.bottom;

    d3.select(svgEl).selectAll('*').remove();

    const root = d3.select(svgEl)
        .append('g')
        .attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);

    // Clip path so lines don't bleed outside the plot area
    const clipId = `clip-${id}`;
    root.append('defs').append('clipPath')
        .attr('id', clipId)
        .append('rect').attr('width', innerW).attr('height', innerH);

    const xScale = d3.scaleLinear().domain([0, xMax]).range([0, innerW]);

    // Y domain: fixed or dynamic
    let yDomain;
    if (fixedY) {
        yDomain = fixedY;
    } else {
        const vals = data.map(acc);
        const refVals = refAcc ? data.map(refAcc) : [];
        const combined = includeZero ? [...vals, ...refVals, 0] : [...vals, ...refVals];
        const lo = Math.min(...combined);
        const hi = Math.max(...combined);
        const pad = Math.max((hi - lo) * 0.12, 2);
        yDomain = [lo - pad, hi + pad];
    }
    const yScale = d3.scaleLinear().domain(yDomain).range([innerH, 0]);
    if (!fixedY) yScale.nice();

    // Grid lines
    root.append('g')
        .selectAll('line')
        .data(yScale.ticks(4))
        .join('line')
        .attr('x1', 0).attr('x2', innerW)
        .attr('y1', d => yScale(d)).attr('y2', d => yScale(d))
        .attr('stroke', 'rgba(255,255,255,0.05)')
        .attr('stroke-width', 1);

    // Zero reference line (only for deviation charts)
    if (includeZero) {
        root.append('line')
            .attr('x1', 0).attr('x2', innerW)
            .attr('y1', yScale(0)).attr('y2', yScale(0))
            .attr('stroke', 'rgba(255,255,255,0.22)')
            .attr('stroke-width', 1)
            .attr('stroke-dasharray', '4,3');
    }

    // Axes
    const xAxisFn = xTickValues
        ? d3.axisBottom(xScale).tickValues(xTickValues).tickSize(3).tickPadding(5)
        : d3.axisBottom(xScale).ticks(5).tickSize(3).tickPadding(5);
    const yAxisFn = d3.axisLeft(yScale).ticks(4).tickSize(3).tickPadding(5);

    styleAxis(root.append('g').attr('transform', `translate(0,${innerH})`).call(xAxisFn));
    styleAxis(root.append('g').call(yAxisFn));

    // Axis labels
    root.append('text')
        .attr('x', innerW / 2).attr('y', innerH + 30)
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--text-muted)')
        .attr('font-size', 10)
        .attr('font-family', 'Segoe UI, system-ui, sans-serif')
        .text(xLabel);

    root.append('text')
        .attr('transform', 'rotate(-90)')
        .attr('x', -(innerH / 2)).attr('y', -30)
        .attr('text-anchor', 'middle')
        .attr('fill', 'var(--text-muted)')
        .attr('font-size', 10)
        .attr('font-family', 'Segoe UI, system-ui, sans-serif')
        .text(yLabel);

    // Current-value vertical marker
    root.append('line')
        .attr('x1', xScale(currentVal)).attr('x2', xScale(currentVal))
        .attr('y1', 0).attr('y2', innerH)
        .attr('class', 'current-marker');

    // Naive reference line (greyscale expectation)
    if (refAcc) {
        const refLineFn = d3.line()
            .x(d => xScale(d.x))
            .y(d => yScale(refAcc(d)))
            .curve(d3.curveMonotoneX);
        root.append('path')
            .datum(data)
            .attr('clip-path', `url(#${clipId})`)
            .attr('fill', 'none')
            .attr('stroke', 'rgba(180,180,200,0.55)')
            .attr('stroke-width', 1.5)
            .attr('stroke-dasharray', '5,4')
            .attr('d', refLineFn);
    }

    // Data line (clipped)
    const lineFn = d3.line()
        .x(d => xScale(d.x))
        .y(d => yScale(acc(d)))
        .curve(d3.curveMonotoneX);

    root.append('path')
        .datum(data)
        .attr('clip-path', `url(#${clipId})`)
        .attr('class', 'graph-line')
        .attr('stroke', color)
        .attr('d', lineFn);

    // Dot at current value
    const cur = data.find(d => d.x === currentVal);
    if (cur) {
        root.append('circle')
            .attr('clip-path', `url(#${clipId})`)
            .attr('cx', xScale(currentVal))
            .attr('cy', yScale(acc(cur)))
            .attr('r', 4)
            .attr('fill', color)
            .attr('stroke', '#fff')
            .attr('stroke-width', 1.5);
    }
}

function styleAxis(g) {
    g.selectAll('text')
        .attr('fill', 'var(--text-muted)')
        .attr('font-size', 10)
        .attr('font-family', 'Segoe UI, system-ui, sans-serif');
    g.selectAll('path, line')
        .attr('stroke', 'var(--border)');
}

// ============================================================
// Resize handling
// ============================================================

let resizeTimer;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(drawGraphs, 120);
});

// ============================================================
// Init
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    initInputs();
    updateAll();
});
