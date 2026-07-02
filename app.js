/* ==========================================================================
   CalcPro — Logique applicative complète
   Dépendance : math.js 12.4 (chargé via CDN dans index.html)
   Toutes les opérations mathématiques passent par math.js (math.evaluate,
   math.sin, math.factorial, math.multiply, math.divide, etc.)
   ========================================================================== */


/* ==========================================================================
   NAVIGATION — BARRE D'ONGLETS
   ========================================================================== */

/**
 * Active l'onglet et le panneau de mode correspondant à l'index i.
 * Appelé par les onclick des boutons dans index.html.
 * @param {number} i - Index du mode (0=Classique, 1=Sci, 2=Bases, 3=Unités)
 */
function switchTab(i) {
  document.querySelectorAll('.tab-btn').forEach((btn, j) => btn.classList.toggle('active', i === j));
  document.querySelectorAll('.mode').forEach((panel, j) => panel.classList.toggle('active', i === j));
}


/* ==========================================================================
   MODE 1 — CALCULATRICE CLASSIQUE
   ========================================================================== */

/**
 * État interne de la calculatrice classique.
 * - expr       : chaîne de l'expression en cours de saisie (ex: "3+4")
 * - display    : texte affiché sur le grand écran
 * - lastResult : dernier résultat calculé (pour chaîner les opérations)
 * - justEval   : true juste après avoir appuyé sur =
 * - history    : tableau des 10 dernières opérations {expr, result}
 */
let cState = {
  expr:       '',
  display:    '0',
  lastResult: null,
  justEval:   false,
  history:    []
};

/**
 * Point d'entrée unique pour tous les boutons de la calculatrice classique.
 * Appelé par onclick="cCalc('...')" dans index.html.
 * @param {string} v - Valeur du bouton pressé ('0'-'9', '+', '-', '*', '/', '.', '=', 'AC', 'backspace', '+/-', '%')
 */
function cCalc(v) {
  const s = cState;

  /* --- AC : remise à zéro complète --- */
  if (v === 'AC') {
    s.expr = '';
    s.display = '0';
    s.lastResult = null;
    s.justEval = false;
  }

  /* --- Backspace : efface le dernier caractère saisi --- */
  else if (v === 'backspace') {
    if (s.justEval) {
      /* Après un =, backspace repart de zéro plutôt que d'effacer le résultat */
      s.expr = '';
      s.display = '0';
      s.justEval = false;
      updateCDisplay();
      return;
    }
    s.expr = s.expr.slice(0, -1);
    if (!s.expr) s.display = '0';
  }

  /* --- +/- : change le signe du dernier nombre saisi --- */
  else if (v === '+/-') {
    if (s.justEval && s.lastResult !== null) {
      /* Après =, on inverse le résultat via math.js */
      const neg = math.multiply(s.lastResult, -1);
      s.display = formatNum(neg);
      s.lastResult = neg;
      s.expr = String(neg);
      updateCDisplay();
      return;
    }
    /* Sinon, on repère le dernier nombre dans l'expression et on l'inverse */
    const m = s.expr.match(/(-?\d+\.?\d*)$/);
    if (m) {
      const n = parseFloat(m[1]) * -1;
      s.expr = s.expr.slice(0, s.expr.length - m[1].length) + n;
    }
  }

  /* --- % : divise la valeur courante par 100 via math.js --- */
  else if (v === '%') {
    try {
      const val = math.evaluate(s.expr || '0');
      const pct = math.divide(val, 100);
      s.expr = String(pct);
      s.display = formatNum(pct);
    } catch (e) { /* expression invalide, on ignore */ }
    updateCDisplay();
    return;
  }

  /* --- = : évalue l'expression complète via math.evaluate() --- */
  else if (v === '=') {
    if (!s.expr) return;
    try {
      const res = math.evaluate(s.expr);
      /* Ajout dans l'historique */
      s.history.unshift({ expr: s.expr + ' =', result: formatNum(res) });
      if (s.history.length > 10) s.history.pop();
      renderCHistory();
      s.display = formatNum(res);
      s.lastResult = res;
      s.expr = '';
      s.justEval = true;
    } catch (e) {
      s.display = 'Erreur';
      s.expr = '';
    }
    updateCDisplay();
    return;
  }

  /* --- Chiffres et opérateurs (+, -, *, /) --- */
  else {
    const ops = ['+', '-', '*', '/'];
    if (s.justEval && s.lastResult !== null) {
      if (ops.includes(v)) {
        /* Après =, si on tape un opérateur, on reprend depuis le résultat */
        s.expr = String(s.lastResult) + v;
      } else {
        /* Nouveau chiffre → on repart d'une nouvelle expression */
        s.expr = v;
        s.display = v;
      }
      s.justEval = false;
    } else {
      s.expr += v;
    }
    s.display = s.expr;
    s.justEval = false;
  }

  updateCDisplay();
}

/**
 * Met à jour le DOM de l'écran classique.
 * Réduit la police si le nombre dépasse 12 caractères.
 */
function updateCDisplay() {
  const s = cState;
  const resEl = document.getElementById('c-result');
  const exEl  = document.getElementById('c-expr');
  exEl.textContent = s.expr;
  resEl.textContent = s.display || '0';
  resEl.className = 'display-result mono' + (String(s.display).length > 12 ? ' small' : '');
}

/**
 * Formate un nombre via math.js.
 * Passe en notation scientifique automatique si le nombre est très grand ou très petit.
 * @param {number|Object} n - Nombre ou objet math.js
 * @returns {string}
 */
function formatNum(n) {
  if (typeof n === 'number' && !isFinite(n)) return 'Erreur';
  return math.format(n, { notation: 'auto', precision: 12 });
}

/**
 * Re-génère la liste HTML de l'historique classique.
 */
function renderCHistory() {
  const el = document.getElementById('c-history');
  el.innerHTML = cState.history
    .map(h => `<div class="history-item"><span>${h.result}</span> &nbsp;(${h.expr})</div>`)
    .join('');
}


/* ==========================================================================
   MODE 2 — CALCULATRICE SCIENTIFIQUE
   ========================================================================== */

/**
 * État interne de la calculatrice scientifique.
 * - memory    : valeur stockée en mémoire (M+, M-, MR, MS, MC)
 * - hasMemory : true si une valeur est en mémoire (affiche l'indicateur)
 * - angle     : 'deg' ou 'rad' — unité pour les fonctions trigo
 * - pendingFn : utilisé pour xʸ (en attente de l'exposant)
 */
let sState = {
  expr:       '',
  display:    '0',
  lastResult: null,
  justEval:   false,
  memory:     0,
  hasMemory:  false,
  angle:      'deg',
  history:    [],
  pendingFn:  null
};

/**
 * Bascule entre degrés et radians pour les fonctions trigonométriques.
 * @param {string} a - 'deg' ou 'rad'
 */
function setAngle(a) {
  sState.angle = a;
  document.getElementById('btn-deg').classList.toggle('active', a === 'deg');
  document.getElementById('btn-rad').classList.toggle('active', a === 'rad');
}

/**
 * Point d'entrée unique pour la calculatrice scientifique.
 * Gère les mêmes touches que cCalc() + mémoire + fonctions scientifiques.
 * @param {string} v - Identifiant du bouton
 */
function sCalc(v) {
  const s = sState;
  const ops    = ['+', '-', '*', '/'];
  const mathFns = ['sin','cos','tan','asin','acos','atan','log','ln','sqrt','cbrt','sq','cube','pow','fact','abs'];
  const memOps = ['MC', 'MS', 'MR', 'M+', 'M-'];

  /* ---- MÉMOIRE ---- */
  if (memOps.includes(v)) {
    /* Évalue l'expression courante pour obtenir la valeur à mémoriser */
    const cur = (() => {
      try { return math.evaluate(s.expr || '0'); }
      catch (e) { return s.lastResult || 0; }
    })();

    if      (v === 'MC') { s.memory = 0; s.hasMemory = false; }
    else if (v === 'MS') { s.memory = cur; s.hasMemory = true; }
    else if (v === 'MR') { s.expr += String(s.memory); s.display = s.expr; }
    else if (v === 'M+') { s.memory = math.add(s.memory, cur); s.hasMemory = true; }
    else if (v === 'M-') { s.memory = math.subtract(s.memory, cur); s.hasMemory = true; }

    /* Met à jour l'indicateur "M = xxx" au-dessus de l'écran */
    document.getElementById('s-mem-ind').textContent =
      s.hasMemory ? `M = ${formatNum(s.memory)}` : '';
    updateSDisplay();
    return;
  }

  /* ---- AC --- */
  if (v === 'AC') {
    s.expr = ''; s.display = '0'; s.lastResult = null;
    s.justEval = false; s.pendingFn = null;
    updateSDisplay(); return;
  }

  /* ---- Backspace ---- */
  if (v === 'backspace') {
    if (s.justEval) { s.expr = ''; s.display = '0'; s.justEval = false; updateSDisplay(); return; }
    s.expr = s.expr.slice(0, -1);
    if (!s.expr) s.display = '0';
    updateSDisplay(); return;
  }

  /* ---- +/- ---- */
  if (v === '+/-') {
    if (s.justEval && s.lastResult !== null) {
      const neg = math.multiply(s.lastResult, -1);
      s.display = formatNum(neg); s.lastResult = neg; s.expr = String(neg);
      updateSDisplay(); return;
    }
    const m = s.expr.match(/(-?\d+\.?\d*)$/);
    if (m) s.expr = s.expr.slice(0, s.expr.length - m[1].length) + (parseFloat(m[1]) * -1);
    updateSDisplay(); return;
  }

  /* ---- % ---- */
  if (v === '%') {
    try {
      const val = math.evaluate(s.expr || '0');
      const p   = math.divide(val, 100);
      s.expr = String(p); s.display = formatNum(p);
    } catch (e) { /* ignore */ }
    updateSDisplay(); return;
  }

  /* ---- Constante π ---- */
  if (v === 'pi') {
    const piStr = String(math.pi);
    s.expr = s.justEval ? piStr : s.expr + piStr;
    s.justEval = false; s.display = s.expr;
    updateSDisplay(); return;
  }

  /* ---- Constante e ---- */
  if (v === 'e') {
    const eStr = String(math.e);
    s.expr = s.justEval ? eStr : s.expr + eStr;
    s.justEval = false; s.display = s.expr;
    updateSDisplay(); return;
  }

  /* ---- Parenthèses ---- */
  if (v === '(' || v === ')') {
    if (s.justEval) { s.expr = v; s.justEval = false; }
    else s.expr += v;
    s.display = s.expr;
    updateSDisplay(); return;
  }

  /* ---- mod : reste de la division euclidienne (opérateur %) ---- */
  if (v === 'mod') {
    if (s.justEval && s.lastResult !== null) s.expr = String(s.lastResult);
    s.expr += '%';
    s.justEval = false; s.display = s.expr;
    updateSDisplay(); return;
  }

  /* ---- FONCTIONS SCIENTIFIQUES (unaires) ---- */
  if (mathFns.includes(v)) {
    let base = s.justEval && s.lastResult !== null ? String(s.lastResult) : s.expr;
    if (!base) base = '0';

    try {
      const val   = math.evaluate(base);
      const isDeg = s.angle === 'deg';
      let res;

      /* Trigonométrie directe — math.js accepte les objets unit pour les degrés */
      if      (v === 'sin')  res = isDeg ? math.sin(math.unit(val, 'deg')) : math.sin(val);
      else if (v === 'cos')  res = isDeg ? math.cos(math.unit(val, 'deg')) : math.cos(val);
      else if (v === 'tan')  res = isDeg ? math.tan(math.unit(val, 'deg')) : math.tan(val);

      /* Trigonométrie inverse — résultat converti en degrés si mode DEG */
      else if (v === 'asin') { const r = math.asin(val); res = isDeg ? math.multiply(r, 180 / math.pi) : r; }
      else if (v === 'acos') { const r = math.acos(val); res = isDeg ? math.multiply(r, 180 / math.pi) : r; }
      else if (v === 'atan') { const r = math.atan(val); res = isDeg ? math.multiply(r, 180 / math.pi) : r; }

      /* Logarithmes */
      else if (v === 'log')  res = math.log10(val);           /* log en base 10 */
      else if (v === 'ln')   res = math.log(val);             /* logarithme naturel */

      /* Racines */
      else if (v === 'sqrt') {
        if (val < 0) throw new Error('Racine d\'un nombre négatif');
        res = math.sqrt(val);
      }
      else if (v === 'cbrt') res = math.cbrt(val);            /* racine cubique */

      /* Puissances */
      else if (v === 'sq')   res = math.pow(val, 2);          /* x² */
      else if (v === 'cube') res = math.pow(val, 3);          /* x³ */
      else if (v === 'pow') {
        /* xʸ : on insère "^" dans l'expression et on attend la saisie de l'exposant */
        s.pendingFn = 'pow';
        s.expr      = String(val) + '^';
        s.display   = s.expr;
        s.justEval  = false;
        updateSDisplay();
        return;
      }

      /* Factorielle — math.factorial() n'accepte que les entiers positifs */
      else if (v === 'fact') {
        if (!Number.isInteger(Number(val)) || val < 0)
          throw new Error('Factorielle non entier positif');
        res = math.factorial(Number(val));
      }

      /* Valeur absolue */
      else if (v === 'abs')  res = math.abs(val);

      /* Label pour l'historique */
      const label =
        v === 'sq'   ? `(${formatNum(val)})²` :
        v === 'cube' ? `(${formatNum(val)})³` :
                       `${v}(${formatNum(val)})`;

      s.history.unshift({ expr: label, result: formatNum(res) });
      if (s.history.length > 10) s.history.pop();
      renderSHistory();

      s.display    = formatNum(res);
      s.lastResult = res;
      s.expr       = String(res);
      s.justEval   = true;

    } catch (err) {
      /* Affiche l'erreur en rouge 1,5 s puis revient à la normale */
      const resEl = document.getElementById('s-result');
      resEl.textContent = err.message || 'Erreur';
      resEl.className   = 'display-result mono error';
      setTimeout(() => { resEl.className = 'display-result mono'; }, 1500);
      s.expr = ''; s.justEval = false;
    }

    updateSDisplay(); return;
  }

  /* ---- = : évaluation de l'expression complète via math.evaluate() ---- */
  if (v === '=') {
    if (!s.expr) return;
    try {
      const res = math.evaluate(s.expr);
      s.history.unshift({ expr: s.expr + ' =', result: formatNum(res) });
      if (s.history.length > 10) s.history.pop();
      renderSHistory();
      s.display = formatNum(res); s.lastResult = res; s.expr = ''; s.justEval = true;
    } catch (err) {
      const resEl = document.getElementById('s-result');
      resEl.textContent = err.message || 'Erreur';
      resEl.className   = 'display-result mono error';
      setTimeout(() => { resEl.className = 'display-result mono'; }, 1500);
      s.expr = '';
    }
    updateSDisplay(); return;
  }

  /* ---- Chiffres et opérateurs --- */
  if (s.justEval && s.lastResult !== null) {
    s.expr     = ops.includes(v) ? String(s.lastResult) + v : v;
    s.justEval = false;
  } else {
    s.expr += v;
  }
  s.display  = s.expr;
  s.justEval = false;
  updateSDisplay();
}

/**
 * Met à jour le DOM de l'écran scientifique.
 * Ne touche pas à l'affichage si la classe "error" est en cours (laisser le rouge visible).
 */
function updateSDisplay() {
  const s     = sState;
  const resEl = document.getElementById('s-result');
  const exEl  = document.getElementById('s-expr');
  if (resEl.className.includes('error')) return;
  exEl.textContent  = s.expr;
  resEl.textContent = s.display || '0';
  resEl.className   = 'display-result mono' + (String(s.display).length > 12 ? ' small' : '');
}

/**
 * Re-génère la liste HTML de l'historique scientifique.
 */
function renderSHistory() {
  const el = document.getElementById('s-history');
  el.innerHTML = sState.history
    .map(h => `<div class="history-item"><span>${h.result}</span> &nbsp;(${h.expr})</div>`)
    .join('');
}


/* ==========================================================================
   SUPPORT CLAVIER — modes Classique et Scientifique
   ========================================================================== */

document.addEventListener('keydown', function (e) {
  /* Détecte le mode actif (0 = classique, 1 = scientifique) */
  const mode = [...document.querySelectorAll('.mode')].findIndex(m => m.classList.contains('active'));
  if (mode > 1) return; /* pas de saisie clavier pour les convertisseurs */

  const fn = mode === 0 ? cCalc : sCalc;
  const k  = e.key;

  if (k >= '0' && k <= '9') fn(k);
  else if (k === '+') fn('+');
  else if (k === '-') fn('-');
  else if (k === '*') fn('*');
  else if (k === '/') { e.preventDefault(); fn('/'); } /* évite la recherche rapide du navigateur */
  else if (k === '.') fn('.');
  else if (k === 'Enter' || k === '=') fn('=');
  else if (k === 'Escape')    fn('AC');
  else if (k === 'Backspace') fn('backspace');
  else if (k === '%') fn('%');
  else if (mode === 1) {
    if (k === '(') fn('(');
    if (k === ')') fn(')');
  }
});


/* ==========================================================================
   MODE 3 — CONVERTISSEUR DE BASES NUMÉRIQUES
   Utilise BigInt natif pour supporter de très grands entiers sans perte de précision.
   ========================================================================== */

/** Nombre de bits actif pour le calcul du complément à 2 (8 / 16 / 32 / 64) */
let bitsMode = 16;

/**
 * Change le mode de bits et recalcule si un champ est déjà rempli.
 * @param {number} n - 8, 16, 32 ou 64
 */
function setBits(n) {
  bitsMode = n;
  ['8', '16', '32', '64'].forEach(b => {
    document.getElementById('bits' + b).classList.toggle('active', String(n) === b);
  });
  const dec = document.getElementById('b-dec').value;
  if (dec) convertBase('dec');
}

/**
 * Expressions régulières de validation par base.
 * Accepte les nombres négatifs (préfixe "-").
 */
const baseValidators = {
  bin: /^-?[01]+$/,
  dec: /^-?\d+(\.\d+)?$/,
  hex: /^-?[0-9A-Fa-f]+$/,
  oct: /^-?[0-7]+$/
};

/**
 * Formate une chaîne binaire en groupes de 4 bits séparés par des espaces.
 * Ex: "11001111" → "1100 1111"
 * @param {string} bin - Chaîne binaire (avec possible "-" en préfixe)
 * @returns {string}
 */
function groupBits(bin) {
  const neg    = bin.startsWith('-');
  const b      = neg ? bin.slice(1) : bin;
  const padded = b.padStart(Math.ceil(b.length / 4) * 4, '0');
  const grouped = padded.match(/.{1,4}/g).join(' ');
  return neg ? '-' + grouped : grouped;
}

/**
 * Convertit la valeur du champ `from` et remplit les 3 autres champs.
 * Appelle groupBits() pour le binaire.
 * Calcule le complément à 2 pour les négatifs.
 * @param {string} from - 'dec', 'bin', 'hex' ou 'oct'
 */
function convertBase(from) {
  const ids    = { dec: 'b-dec', bin: 'b-bin', hex: 'b-hex', oct: 'b-oct' };
  const errors = { dec: 'e-dec', bin: 'e-bin', hex: 'e-hex', oct: 'e-oct' };
  const val    = document.getElementById(ids[from]).value.trim();

  /* Réinitialise les messages d'erreur et bordures invalides */
  Object.keys(ids).forEach(k => {
    document.getElementById(errors[k]).textContent = '';
    document.getElementById(ids[k]).classList.remove('invalid');
  });

  /* Champ vide → on efface les autres */
  if (!val) {
    Object.keys(ids).filter(k => k !== from).forEach(k => document.getElementById(ids[k]).value = '');
    document.getElementById('complement-info').style.display = 'none';
    return;
  }

  /* Validation de la saisie selon la base */
  if (!baseValidators[from].test(val)) {
    const names = { dec: 'décimal', bin: 'binaire (0-1)', hex: 'hexadécimal (0-9, A-F)', oct: 'octal (0-7)' };
    document.getElementById(errors[from]).textContent = `Saisie invalide pour le ${names[from]}`;
    document.getElementById(ids[from]).classList.add('invalid');
    return;
  }

  /* Conversion en BigInt (passage par la base native) */
  let intVal;
  try {
    const neg    = val.startsWith('-');
    const absVal = neg ? val.slice(1) : val;
    if      (from === 'dec') intVal = BigInt(val.split('.')[0]);         /* ignore la partie décimale */
    else if (from === 'bin') intVal = neg ? -BigInt('0b' + absVal) : BigInt('0b' + absVal);
    else if (from === 'hex') intVal = neg ? -BigInt('0x' + absVal) : BigInt('0x' + absVal);
    else if (from === 'oct') intVal = neg ? -BigInt('0o' + absVal) : BigInt('0o' + absVal);
  } catch (e) {
    document.getElementById(errors[from]).textContent = 'Valeur hors plage';
    return;
  }

  /* Calcul des représentations dans chaque base */
  const binStr = intVal < 0n ? '-' + (-intVal).toString(2) : intVal.toString(2);
  const hexStr = intVal < 0n ? '-' + (-intVal).toString(16).toUpperCase() : intVal.toString(16).toUpperCase();
  const octStr = intVal < 0n ? '-' + (-intVal).toString(8)  : intVal.toString(8);
  const decStr = intVal.toString();

  /* Remplissage des champs (on ne re-touche pas le champ source) */
  if (from !== 'dec') document.getElementById(ids.dec).value = decStr;
  if (from !== 'bin') document.getElementById(ids.bin).value = groupBits(binStr);
  if (from !== 'hex') document.getElementById(ids.hex).value = hexStr;
  if (from !== 'oct') document.getElementById(ids.oct).value = octStr;

  /* Pour les décimaux saisis, on précise que seule la partie entière est convertie */
  if (from === 'dec' && val.includes('.')) {
    document.getElementById(ids.bin).value = groupBits(binStr) + ' (partie entière)';
  }

  /* Complément à 2 — uniquement pour les négatifs et sur le nombre de bits sélectionné */
  if (intVal < 0n) {
    const bits     = BigInt(bitsMode);
    const twosComp = (2n ** bits + intVal).toString(2).padStart(Number(bits), '0');
    const grouped  = twosComp.match(/.{1,4}/g).join(' ');
    document.getElementById('complement-info').style.display = 'block';
    document.getElementById('comp-val').textContent = `${grouped}  (${bitsMode} bits)`;
  } else {
    document.getElementById('complement-info').style.display = 'none';
  }
}


/* ==========================================================================
   MODE 4 — CONVERTISSEUR D'UNITÉS
   Principe : chaque unité stocke un facteur de conversion vers l'unité SI de base.
   Conversion : valeur × facteur_source ÷ facteur_cible
   La température est un cas spécial (formules non linéaires via Kelvin).
   math.js est utilisé pour toutes les multiplications/divisions (math.multiply, math.divide).
   ========================================================================== */

/**
 * Base de données de toutes les catégories et unités.
 * Chaque unité : { k: acronyme, n: nom complet, si: info préfixe, f: facteur SI }
 * Le facteur `f` est le multiplicateur pour convertir vers l'unité de base SI :
 *   Ex: 1 km → 1000 m, donc f = 1000 pour la longueur (base = mètre)
 */
const UNITS = {

  /* ---- Longueur (base : mètre) ---- */
  length: {
    label: 'Longueur',
    units: [
      { k: 'fm',  n: 'Femtomètre',          si: 'femto = 10⁻¹⁵', f: 1e-15 },
      { k: 'pm',  n: 'Picomètre',           si: 'pico = 10⁻¹²',  f: 1e-12 },
      { k: 'nm',  n: 'Nanomètre',           si: 'nano = 10⁻⁹',   f: 1e-9  },
      { k: 'µm',  n: 'Micromètre',          si: 'micro = 10⁻⁶',  f: 1e-6  },
      { k: 'mm',  n: 'Millimètre',          si: 'milli = 10⁻³',  f: 1e-3  },
      { k: 'cm',  n: 'Centimètre',          si: 'centi = 10⁻²',  f: 1e-2  },
      { k: 'dm',  n: 'Décimètre',           si: 'déci = 10⁻¹',   f: 1e-1  },
      { k: 'm',   n: 'Mètre',               si: 'base',           f: 1     },
      { k: 'dam', n: 'Décamètre',           si: 'déca = 10¹',    f: 10    },
      { k: 'hm',  n: 'Hectomètre',          si: 'hecto = 10²',   f: 100   },
      { k: 'km',  n: 'Kilomètre',           si: 'kilo = 10³',    f: 1e3   },
      { k: 'Mm',  n: 'Mégamètre',           si: 'méga = 10⁶',   f: 1e6   },
      { k: 'Gm',  n: 'Gigamètre',           si: 'giga = 10⁹',   f: 1e9   },
      { k: 'au',  n: 'Unité astronomique',  si: '',               f: 1.495978707e11     },
      { k: 'ly',  n: 'Année-lumière',       si: '',               f: 9.4607304725808e15 },
      { k: 'pc',  n: 'Parsec',              si: '',               f: 3.085677581e16     },
      { k: 'in',  n: 'Pouce',              si: '',               f: 0.0254  },
      { k: 'ft',  n: 'Pied',               si: '',               f: 0.3048  },
      { k: 'yd',  n: 'Yard',               si: '',               f: 0.9144  },
      { k: 'mi',  n: 'Mile terrestre',     si: '',               f: 1609.344 },
      { k: 'nmi', n: 'Mille marin',        si: '',               f: 1852    }
    ]
  },

  /* ---- Masse (base : kilogramme) ---- */
  mass: {
    label: 'Masse',
    units: [
      { k: 'pg',        n: 'Picogramme',       si: 'pico = 10⁻¹²', f: 1e-15          },
      { k: 'ng',        n: 'Nanogramme',       si: 'nano = 10⁻⁹',  f: 1e-12          },
      { k: 'µg',        n: 'Microgramme',      si: 'micro = 10⁻⁶', f: 1e-9           },
      { k: 'mg',        n: 'Milligramme',      si: 'milli = 10⁻³', f: 1e-6           },
      { k: 'cg',        n: 'Centigramme',      si: 'centi = 10⁻²', f: 1e-5           },
      { k: 'dg',        n: 'Décigramme',       si: 'déci = 10⁻¹',  f: 1e-4           },
      { k: 'g',         n: 'Gramme',           si: 'base (g)',      f: 1e-3           },
      { k: 'dag',       n: 'Décagramme',       si: 'déca = 10¹',   f: 1e-2           },
      { k: 'hg',        n: 'Hectogramme',      si: 'hecto = 10²',  f: 0.1            },
      { k: 'kg',        n: 'Kilogramme',       si: 'kilo = 10³',   f: 1              },
      { k: 't',         n: 'Tonne métrique',   si: 'méga = 10⁶ (g)',f: 1e3           },
      { k: 'kt',        n: 'Kilotonne',        si: '',              f: 1e6            },
      { k: 'Mt',        n: 'Mégatonne',        si: '',              f: 1e9            },
      { k: 'Gt',        n: 'Gigatonne',        si: '',              f: 1e12           },
      { k: 'oz',        n: 'Once',             si: '',              f: 0.028349523125 },
      { k: 'lb',        n: 'Livre',            si: '',              f: 0.45359237     },
      { k: 'st',        n: 'Stone',            si: '',              f: 6.35029318     },
      { k: 'short ton', n: 'Tonne courte US',  si: '',              f: 907.18474      },
      { k: 'long ton',  n: 'Tonne longue UK',  si: '',              f: 1016.0469088   },
      { k: 'gr',        n: 'Grain',            si: '',              f: 0.00006479891  }
    ]
  },

  /* ---- Température (cas spécial : formules non linéaires) ---- */
  temperature: {
    label: 'Température',
    special: true, /* flag indiquant que la conversion passe par toKelvin/fromKelvin */
    units: [
      { k: '°C',  n: 'Celsius'   },
      { k: '°F',  n: 'Fahrenheit'},
      { k: 'K',   n: 'Kelvin'    },
      { k: '°R',  n: 'Rankine'   },
      { k: '°Ré', n: 'Réaumur'   }
    ]
  },

  /* ---- Vitesse (base : m/s) ---- */
  speed: {
    label: 'Vitesse',
    units: [
      { k: 'mm/s', n: 'Millimètre/seconde',  si: '', f: 1e-3       },
      { k: 'cm/s', n: 'Centimètre/seconde',  si: '', f: 1e-2       },
      { k: 'm/s',  n: 'Mètre/seconde',       si: '', f: 1          },
      { k: 'km/h', n: 'Kilomètre/heure',     si: '', f: 1 / 3.6    },
      { k: 'mph',  n: 'Miles/heure',         si: '', f: 0.44704    },
      { k: 'kn',   n: 'Nœud',               si: '', f: 0.514444   },
      { k: 'ft/s', n: 'Pied/seconde',        si: '', f: 0.3048     },
      { k: 'Mach', n: 'Mach (à 20°C)',       si: '', f: 343        },
      { k: 'c',    n: 'Vitesse de la lumière',si:'', f: 299792458  }
    ]
  },

  /* ---- Surface (base : m²) ---- */
  area: {
    label: 'Surface',
    units: [
      { k: 'mm²',  n: 'Millimètre carré',        si: '', f: 1e-6           },
      { k: 'cm²',  n: 'Centimètre carré',        si: '', f: 1e-4           },
      { k: 'dm²',  n: 'Décimètre carré',         si: '', f: 1e-2           },
      { k: 'm²',   n: 'Mètre carré',             si: '', f: 1              },
      { k: 'dam²', n: 'Are (décamètre carré)',   si: '', f: 100            },
      { k: 'hm²',  n: 'Hectare',                si: '', f: 1e4            },
      { k: 'km²',  n: 'Kilomètre carré',         si: '', f: 1e6            },
      { k: 'in²',  n: 'Pouce carré',            si: '', f: 6.4516e-4      },
      { k: 'ft²',  n: 'Pied carré',             si: '', f: 0.09290304     },
      { k: 'yd²',  n: 'Yard carré',             si: '', f: 0.83612736     },
      { k: 'acre', n: 'Acre',                   si: '', f: 4046.8564224   },
      { k: 'mi²',  n: 'Mile carré',             si: '', f: 2589988.110336 }
    ]
  },

  /* ---- Volume (base : m³) ---- */
  volume: {
    label: 'Volume',
    units: [
      { k: 'µL',      n: 'Microlitre',       si: '', f: 1e-9              },
      { k: 'mL',      n: 'Millilitre',       si: '', f: 1e-6              },
      { k: 'cL',      n: 'Centilitre',       si: '', f: 1e-5              },
      { k: 'dL',      n: 'Décilitre',        si: '', f: 1e-4              },
      { k: 'L',       n: 'Litre',            si: '', f: 1e-3              },
      { k: 'daL',     n: 'Décalitre',        si: '', f: 1e-2              },
      { k: 'hL',      n: 'Hectolitre',       si: '', f: 0.1               },
      { k: 'm³',      n: 'Mètre cube',       si: '', f: 1                 },
      { k: 'in³',     n: 'Pouce cube',       si: '', f: 1.6387064e-5      },
      { k: 'ft³',     n: 'Pied cube',        si: '', f: 0.028316846592    },
      { k: 'yd³',     n: 'Yard cube',        si: '', f: 0.764554857984    },
      { k: 'fl oz US',n: 'Once liquide US',  si: '', f: 2.95735295625e-5  },
      { k: 'fl oz UK',n: 'Once liquide UK',  si: '', f: 2.84130625e-5     },
      { k: 'cup US',  n: 'Tasse US',         si: '', f: 2.365882365e-4    },
      { k: 'pt US',   n: 'Pinte US',         si: '', f: 4.73176473e-4     },
      { k: 'qt US',   n: 'Quart US',         si: '', f: 9.46352946e-4     },
      { k: 'gal US',  n: 'Gallon US',        si: '', f: 3.785411784e-3    },
      { k: 'gal UK',  n: 'Gallon UK',        si: '', f: 4.54609e-3        },
      { k: 'bbl',     n: 'Baril pétrole',    si: '', f: 0.158987294928    }
    ]
  },

  /* ---- Temps (base : seconde) ---- */
  time: {
    label: 'Temps',
    units: [
      { k: 'ns',        n: 'Nanoseconde',    si: '', f: 1e-9       },
      { k: 'µs',        n: 'Microseconde',   si: '', f: 1e-6       },
      { k: 'ms',        n: 'Milliseconde',   si: '', f: 1e-3       },
      { k: 's',         n: 'Seconde',        si: '', f: 1          },
      { k: 'min',       n: 'Minute',         si: '', f: 60         },
      { k: 'h',         n: 'Heure',          si: '', f: 3600       },
      { k: 'j',         n: 'Jour',           si: '', f: 86400      },
      { k: 'sem',       n: 'Semaine',        si: '', f: 604800     },
      { k: 'mois',      n: 'Mois (30.44 j)', si: '', f: 2629958.4  },
      { k: 'a',         n: 'Année',          si: '', f: 31557600   },
      { k: 'déc',       n: 'Décennie',       si: '', f: 315576000  },
      { k: 'siècle',    n: 'Siècle',         si: '', f: 3155760000 },
      { k: 'millénaire',n: 'Millénaire',     si: '', f: 31557600000}
    ]
  },

  /* ---- Données numériques (base : bit) ---- */
  data: {
    label: 'Données numériques',
    units: [
      { k: 'bit', n: 'Bit',                  si: '',            f: 1                  },
      { k: 'B',   n: 'Octet',                si: '',            f: 8                  },
      { k: 'KB',  n: 'Kilooctet (10³)',      si: 'kilo = 10³',  f: 8e3                },
      { k: 'KiB', n: 'Kibioctet (2¹⁰)',     si: '',            f: 8 * 1024           },
      { k: 'MB',  n: 'Mégaoctet (10⁶)',     si: 'méga = 10⁶', f: 8e6                },
      { k: 'MiB', n: 'Mébioctet (2²⁰)',     si: '',            f: 8 * 1048576        },
      { k: 'GB',  n: 'Gigaoctet (10⁹)',     si: 'giga = 10⁹', f: 8e9                },
      { k: 'GiB', n: 'Gibioctet (2³⁰)',     si: '',            f: 8 * 1073741824     },
      { k: 'TB',  n: 'Téraoctet (10¹²)',    si: 'téra = 10¹²', f: 8e12               },
      { k: 'TiB', n: 'Tébioctet (2⁴⁰)',    si: '',            f: 8 * 1099511627776  },
      { k: 'PB',  n: 'Pétaoctet (10¹⁵)',   si: 'péta = 10¹⁵', f: 8e15               },
      { k: 'PiB', n: 'Pébioctet (2⁵⁰)',    si: '',            f: 8 * 1125899906842624 }
    ]
  },

  /* ---- Pression (base : Pascal) ---- */
  pressure: {
    label: 'Pression',
    units: [
      { k: 'Pa',   n: 'Pascal',                   si: '', f: 1              },
      { k: 'hPa',  n: 'Hectopascal',              si: '', f: 100            },
      { k: 'kPa',  n: 'Kilopascal',               si: '', f: 1e3            },
      { k: 'MPa',  n: 'Mégapascal',               si: '', f: 1e6            },
      { k: 'bar',  n: 'Bar',                      si: '', f: 1e5            },
      { k: 'mbar', n: 'Millibar',                 si: '', f: 100            },
      { k: 'atm',  n: 'Atmosphère standard',      si: '', f: 101325         },
      { k: 'at',   n: 'Atmosphère technique',     si: '', f: 98066.5        },
      { k: 'mmHg', n: 'Millimètre de mercure',    si: '', f: 133.322387415  },
      { k: 'psi',  n: 'Livre/pouce² (psi)',       si: '', f: 6894.757       },
      { k: 'ksi',  n: 'Kilopsi',                  si: '', f: 6894757        }
    ]
  },

  /* ---- Énergie (base : Joule) ---- */
  energy: {
    label: 'Énergie',
    units: [
      { k: 'eV',  n: 'Électronvolt',              si: '', f: 1.602176634e-19 },
      { k: 'J',   n: 'Joule',                     si: '', f: 1               },
      { k: 'kJ',  n: 'Kilojoule',                 si: '', f: 1e3             },
      { k: 'MJ',  n: 'Mégajoule',                 si: '', f: 1e6             },
      { k: 'GJ',  n: 'Gigajoule',                 si: '', f: 1e9             },
      { k: 'cal', n: 'Calorie',                   si: '', f: 4.184           },
      { k: 'kcal',n: 'Kilocalorie',               si: '', f: 4184            },
      { k: 'Wh',  n: 'Watt-heure',               si: '', f: 3600            },
      { k: 'kWh', n: 'Kilowatt-heure',            si: '', f: 3.6e6           },
      { k: 'MWh', n: 'Mégawatt-heure',            si: '', f: 3.6e9           },
      { k: 'BTU', n: 'British Thermal Unit',      si: '', f: 1055.05585262   },
      { k: 'toe', n: 'Tonne équivalent pétrole',  si: '', f: 4.1868e10       },
      { k: 'tce', n: 'Tonne équivalent charbon',  si: '', f: 2.93076e10      }
    ]
  },

  /* ---- Puissance (base : Watt) ---- */
  power: {
    label: 'Puissance',
    units: [
      { k: 'µW',    n: 'Microwatt',           si: '', f: 1e-6       },
      { k: 'mW',    n: 'Milliwatt',           si: '', f: 1e-3       },
      { k: 'W',     n: 'Watt',               si: '', f: 1          },
      { k: 'kW',    n: 'Kilowatt',            si: '', f: 1e3        },
      { k: 'MW',    n: 'Mégawatt',            si: '', f: 1e6        },
      { k: 'GW',    n: 'Gigawatt',            si: '', f: 1e9        },
      { k: 'CV',    n: 'Cheval-vapeur (metric)',si:'', f: 735.49875 },
      { k: 'hp',    n: 'Horsepower (US)',     si: '', f: 745.69987  },
      { k: 'BTU/h', n: 'BTU par heure',       si: '', f: 0.29307107 }
    ]
  },

  /* ---- Angle (base : radian) ---- */
  angle: {
    label: 'Angle',
    units: [
      { k: 'µrad', n: 'Microradian',      si: '', f: 1e-6              },
      { k: 'mrad', n: 'Milliradian',      si: '', f: 1e-3              },
      { k: 'rad',  n: 'Radian',           si: '', f: 1                 },
      { k: '°',    n: 'Degré',            si: '', f: Math.PI / 180     },
      { k: "'",    n: "Minute d'arc",     si: '', f: Math.PI / 10800   },
      { k: "''",   n: "Seconde d'arc",    si: '', f: Math.PI / 648000  },
      { k: 'tr',   n: 'Tour complet',     si: '', f: 2 * Math.PI       },
      { k: 'grad', n: 'Grade (gon)',      si: '', f: Math.PI / 200     }
    ]
  },

  /* ---- Fréquence (base : Hertz) ---- */
  frequency: {
    label: 'Fréquence',
    units: [
      { k: 'µHz',   n: 'Microhertz',          si: '', f: 1e-6  },
      { k: 'mHz',   n: 'Millihertz',          si: '', f: 1e-3  },
      { k: 'Hz',    n: 'Hertz',               si: '', f: 1     },
      { k: 'kHz',   n: 'Kilohertz',           si: '', f: 1e3   },
      { k: 'MHz',   n: 'Mégahertz',           si: '', f: 1e6   },
      { k: 'GHz',   n: 'Gigahertz',           si: '', f: 1e9   },
      { k: 'THz',   n: 'Térahertz',           si: '', f: 1e12  },
      { k: 'tr/min',n: 'Tours par minute (RPM)',si:'', f: 1/60 }
    ]
  },

  /* ---- Force (base : Newton) ---- */
  force: {
    label: 'Force',
    units: [
      { k: 'µN',  n: 'Micronewton',      si: '', f: 1e-6              },
      { k: 'mN',  n: 'Millinewton',      si: '', f: 1e-3              },
      { k: 'N',   n: 'Newton',           si: '', f: 1                 },
      { k: 'kN',  n: 'Kilonewton',       si: '', f: 1e3               },
      { k: 'MN',  n: 'Méganewton',       si: '', f: 1e6               },
      { k: 'kgf', n: 'Kilogramme-force', si: '', f: 9.80665           },
      { k: 'lbf', n: 'Livre-force',      si: '', f: 4.4482216152605   },
      { k: 'dyn', n: 'Dyne',             si: '', f: 1e-5              }
    ]
  }
};

/**
 * Convertit une température quelconque en Kelvin (pivot de toutes les conversions).
 * @param {number} val  - Valeur à convertir
 * @param {string} unit - Unité source ('°C', '°F', 'K', '°R', '°Ré')
 * @returns {number} Valeur en Kelvin
 */
function toKelvin(val, unit) {
  switch (unit) {
    case '°C':  return val + 273.15;
    case '°F':  return (val - 32) * 5 / 9 + 273.15;
    case 'K':   return val;
    case '°R':  return val * 5 / 9;
    case '°Ré': return val * 5 / 4 + 273.15;
  }
}

/**
 * Convertit une valeur en Kelvin vers une unité de température cible.
 * @param {number} k    - Valeur en Kelvin
 * @param {string} unit - Unité cible
 * @returns {number}
 */
function fromKelvin(k, unit) {
  switch (unit) {
    case '°C':  return k - 273.15;
    case '°F':  return (k - 273.15) * 9 / 5 + 32;
    case 'K':   return k;
    case '°R':  return k * 9 / 5;
    case '°Ré': return (k - 273.15) * 4 / 5;
  }
}

/**
 * Peuple les menus déroulants "De" et "Vers" selon la catégorie sélectionnée,
 * puis déclenche une conversion initiale.
 */
function loadCategory() {
  const cat     = document.getElementById('u-cat').value;
  const catData = UNITS[cat];
  const fromSel = document.getElementById('u-from');
  const toSel   = document.getElementById('u-to');

  fromSel.innerHTML = '';
  toSel.innerHTML   = '';

  catData.units.forEach(u => {
    const si  = u.si ? ` (${u.si})` : '';
    const opt = `<option value="${u.k}">${u.k} — ${u.n}${si}</option>`;
    fromSel.insertAdjacentHTML('beforeend', opt);
    toSel.insertAdjacentHTML('beforeend', opt);
  });

  /* Sélectionne la 2e unité par défaut pour éviter "même unité de chaque côté" */
  toSel.selectedIndex = Math.min(1, catData.units.length - 1);
  document.getElementById('u-val-from').value = '1';
  convertUnits('from');
}

/**
 * Effectue la conversion d'unités et met à jour le champ opposé.
 * Utilise math.multiply et math.divide pour la précision.
 * @param {string} direction - 'from' (champ gauche modifié) ou 'to' (champ droit modifié)
 */
function convertUnits(direction) {
  const cat     = document.getElementById('u-cat').value;
  const catData = UNITS[cat];
  const fromKey = document.getElementById('u-from').value;
  const toKey   = document.getElementById('u-to').value;

  const inputId  = direction === 'from' ? 'u-val-from' : 'u-val-to';
  const outputId = direction === 'from' ? 'u-val-to'   : 'u-val-from';

  const val = parseFloat(document.getElementById(inputId).value);
  if (isNaN(val)) { document.getElementById(outputId).value = ''; return; }

  let result;

  if (catData.special) {
    /* Cas température : conversion via Kelvin comme pivot */
    const srcUnit  = direction === 'from' ? fromKey : toKey;
    const destUnit = direction === 'from' ? toKey   : fromKey;
    const kelvin   = toKelvin(val, srcUnit);
    result         = fromKelvin(kelvin, destUnit);
  } else {
    /* Cas général : valeur → unité SI → unité cible */
    const srcUnit  = catData.units.find(u => u.k === (direction === 'from' ? fromKey : toKey));
    const destUnit = catData.units.find(u => u.k === (direction === 'from' ? toKey   : fromKey));
    if (!srcUnit || !destUnit) return;
    const base = math.multiply(val, srcUnit.f);
    result     = math.divide(base, destUnit.f);
  }

  document.getElementById(outputId).value = math.format(result, { notation: 'auto', precision: 10 });
}

/**
 * Échange les unités "De" et "Vers" et recalcule.
 */
function swapUnits() {
  const fromSel = document.getElementById('u-from');
  const toSel   = document.getElementById('u-to');
  const tmp     = fromSel.value;
  fromSel.value = toSel.value;
  toSel.value   = tmp;
  convertUnits('from');
}


/* ==========================================================================
   TABLEAU DES PRÉFIXES SI
   Affiché en bas du convertisseur d'unités pour référence rapide.
   ========================================================================== */

/** Liste des 18 préfixes SI du plus petit au plus grand */
const SI_PREFIXES = [
  { p: 'yocto', s: 'y',  e: '10⁻²⁴' }, { p: 'zepto', s: 'z',  e: '10⁻²¹' },
  { p: 'atto',  s: 'a',  e: '10⁻¹⁸' }, { p: 'femto', s: 'f',  e: '10⁻¹⁵' },
  { p: 'pico',  s: 'p',  e: '10⁻¹²' }, { p: 'nano',  s: 'n',  e: '10⁻⁹'  },
  { p: 'micro', s: 'µ',  e: '10⁻⁶'  }, { p: 'milli', s: 'm',  e: '10⁻³'  },
  { p: 'centi', s: 'c',  e: '10⁻²'  }, { p: 'déci',  s: 'd',  e: '10⁻¹'  },
  { p: '(base)',s: '—',  e: '10⁰'   }, { p: 'déca',  s: 'da', e: '10¹'   },
  { p: 'hecto', s: 'h',  e: '10²'   }, { p: 'kilo',  s: 'k',  e: '10³'   },
  { p: 'méga',  s: 'M',  e: '10⁶'   }, { p: 'giga',  s: 'G',  e: '10⁹'   },
  { p: 'téra',  s: 'T',  e: '10¹²'  }, { p: 'péta',  s: 'P',  e: '10¹⁵'  }
];

/**
 * Génère les pastilles SI dans le DOM (#si-grid).
 */
function renderSI() {
  const el = document.getElementById('si-grid');
  el.innerHTML = SI_PREFIXES
    .map(p => `<div class="si-pill"><strong>${p.p}</strong> (<span>${p.s}</span>) ${p.e}</div>`)
    .join('');
}


/* ==========================================================================
   INITIALISATION AU CHARGEMENT DE LA PAGE
   ========================================================================== */

/* Peuple le convertisseur d'unités avec la catégorie par défaut (Longueur) */
loadCategory();

/* Génère le tableau des préfixes SI */
renderSI();
