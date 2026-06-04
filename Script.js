/**
 * ============================================================
 * Prompt-to-SVG · script.js
 * ============================================================
 *
 * ── MODÈLES DISPONIBLES ───────────────────────────────────
 *   qwen2.5-coder:14b  → Meilleur rapport qualité/temps
 *   qwen2.5-coder:32b  → Meilleure qualité absolue (~20 Go)
 *   mistral            → Rapide, résultats corrects
 *   llama3.2           → Ultra-léger, ~30-60s
 *
 * ── TEST COMPARATIF ───────────────────────────────────────
 *   Prompt : "Créer une icône home minimaliste."
 *   Critères : qualité visuelle, propreté SVG,
 *              respect consignes, texte parasite
 *
 * ── INSTALLATION ──────────────────────────────────────────
 *   1. ollama pull qwen2.5-coder:14b
 *   2. ollama pull qwen2.5-coder:32b
 *   3. ollama pull mistral
 *   4. ollama pull llama3.2
 *   5. OLLAMA_ORIGINS="*" ollama serve   (Windows: $env:OLLAMA_ORIGINS="*"; ollama serve)
 *   6. Ouvrir index.html via Live Server
 * ============================================================
 */

// ── Configuration ───────────────────────────────────────────

const API_URL = "http://localhost:11434/api/generate";
const TIMEOUT = 300_000; // 5 minutes max

/**
 * Temps estimés en secondes sur CPU 16 Go RAM.
 * Utilisés pour la barre de progression.
 */
const MODEL_CONFIG = {
  "qwen2.5-coder:14b": { label: "qwen2.5-coder · 14b", est: 180 },
  "qwen2.5-coder:32b": { label: "qwen2.5-coder · 32b", est: 360 },
  "mistral":           { label: "mistral · 7b",          est: 80  },
  "llama3.2":          { label: "llama3.2 · 3b",         est: 45  },
};

// ── État ────────────────────────────────────────────────────

let currentSVG    = "";
let activeModel   = "qwen2.5-coder:14b";
let timerInterval = null;
let startTime     = 0;
let previewSize   = 160; // taille max SVG en prévisualisation (px)

/** @type {Array<{svg: string, prompt: string, model: string, time: number}>} */
let history = [];
const MAX_HISTORY = 12;

// ── DOM ─────────────────────────────────────────────────────

const promptEl     = document.getElementById("prompt");
const previewEl    = document.getElementById("preview");
const svgCodeEl    = document.getElementById("svgCode");
const timerBlock   = document.getElementById("timerBlock");
const statusText   = document.getElementById("statusText");
const timerDisplay = document.getElementById("timerDisplay");
const timerEst     = document.getElementById("timerEst");
const progressBar  = document.getElementById("progressBar");
const errorBox     = document.getElementById("errorBox");
const errorText    = document.getElementById("errorText");
const btnGenerate  = document.getElementById("btnGenerate");
const btnVariant   = document.getElementById("btnVariant");
const btnCopy      = document.getElementById("btnCopy");
const btnDownload  = document.getElementById("btnDownload");
const modelLabel   = document.getElementById("modelLabel");
const footerModel  = document.getElementById("footerModel");
const lastGenInfo  = document.getElementById("lastGenInfo");
const modelGrid    = document.getElementById("modelGrid");
const historyGrid  = document.getElementById("historyGrid");
const historySection = document.getElementById("historySection");

// ── Sélecteur de modèle ─────────────────────────────────────

function initModelSelector() {
  modelGrid.querySelectorAll(".model-card").forEach(card => {
    card.addEventListener("click", () => {
      modelGrid.querySelectorAll(".model-card").forEach(c => c.classList.remove("model-card--active"));
      card.classList.add("model-card--active");
      activeModel = card.dataset.model;
      updateModelDisplay();
    });
  });
  updateModelDisplay();
}

function updateModelDisplay() {
  const cfg = MODEL_CONFIG[activeModel] || { label: activeModel };
  modelLabel.textContent  = cfg.label;
  footerModel.textContent = activeModel;
  modelLabel.closest(".header__model").classList.add("active");
}

// ── Prompt système ──────────────────────────────────────────

const SYSTEM_PROMPT = `Tu es un designer d'icônes SVG expert.

OBJECTIF
Créer des icônes SVG modernes, professionnelles et immédiatement reconnaissables.

RÈGLES ABSOLUES
- Réponds UNIQUEMENT avec du SVG valide.
- Aucun texte avant ou après le SVG.
- Aucun commentaire.
- Aucun markdown.
- La réponse commence par <svg
- La réponse termine par </svg>

CANVAS
- Utiliser viewBox="0 0 100 100" pour les icônes simples.
- Utiliser viewBox="0 0 200 200" uniquement si nécessaire.
- width="100%"
- height="100%"

MÉTHODE DE CONSTRUCTION

Étape 1 :
Identifier le sujet principal.

Étape 2 :
Décomposer mentalement le sujet en formes visuelles reconnaissables.

Étape 3 :
Construire une silhouette forte avant d'ajouter les détails.

Étape 4 :
Ajouter uniquement les détails qui améliorent la reconnaissance visuelle.

PRINCIPES DE DESIGN

- Priorité à la lisibilité.
- Priorité à la silhouette.
- Priorité à l'équilibre visuel.
- Priorité à la symétrie lorsque pertinente.
- Les formes importantes doivent occuper 60 à 80% du canvas.
- Éviter les grands espaces vides.
- Éviter les éléments minuscules.
- Éviter les objets flottants.
- Éviter les compositions déséquilibrées.

STYLE VISUEL

- Style moderne.
- Style application SaaS.
- Style logo startup.
- Style Material Design / Fluent / Lucide.
- Bords propres.
- Formes géométriques harmonieuses.
- Contrastes lisibles.

COULEURS

- Utiliser une palette cohérente.
- Limiter le nombre de couleurs.
- Utiliser des couleurs modernes.
- Utiliser des nuances pour créer du volume.
- Éviter les couleurs aléatoires.

DÉTAILS AUTORISÉS

Pour améliorer le rendu, utiliser si pertinent :
- ombres légères
- dégradés simples
- transparence légère
- contours subtils

DÉTAILS INTERDITS

- détails microscopiques
- bruit visuel
- décorations inutiles
- formes redondantes

ICÔNES

Si l'utilisateur demande une icône :

- produire une vraie icône vectorielle
- centrée
- occupant la majorité du canvas
- visuellement équilibrée
- reconnaissable même à petite taille

OBJETS

Si l'utilisateur demande un objet :

- représenter l'objet avec suffisamment de détails pour être identifiable
- éviter les représentations trop abstraites
- ajouter les éléments caractéristiques du sujet

QUALITÉ

Avant de produire le SVG, vérifier mentalement :

1. Le sujet est-il identifiable en moins de 1 seconde ?
2. La silhouette est-elle forte ?
3. Le centre visuel est-il équilibré ?
4. L'icône semble-t-elle professionnelle ?
5. L'icône fonctionnerait-elle dans une interface moderne ?

Si une réponse est non, améliorer la composition avant de générer le SVG.

SORTIE

Retourner uniquement le SVG final.

IMPORTANT

Ne représente pas le sujet avec le nombre minimal de formes.

Utilise suffisamment de formes pour obtenir un résultat professionnel tout en restant simple.

Privilégie la qualité visuelle plutôt que le nombre minimal d'éléments SVG.`;

// ── Extraction SVG ──────────────────────────────────────────

/**
 * Extrait <svg>…</svg> depuis n'importe quel texte brut.
 * Gère : blocs ```svg```, texte parasite avant/après, majuscules.
 */
function extractSVG(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, "");
  const match = cleaned.match(/<svg[\s\S]*?<\/svg>/i);
  return match ? match[0].trim() : null;
}

function isValidSVG(str) {
  if (!str) return false;
  const l = str.toLowerCase().trim();
  return l.startsWith("<svg") && l.endsWith("</svg>");
}

// ── Timer & progression ─────────────────────────────────────

function startTimer() {
  startTime = Date.now();
  const est = MODEL_CONFIG[activeModel]?.est ?? 90;
  timerEst.textContent      = `/ ~${formatTime(est)} estimé`;
  timerDisplay.textContent  = "0s";
  progressBar.style.transition = "none";
  progressBar.style.width   = "0%";

  timerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    timerDisplay.textContent = formatTime(elapsed);
    const ratio = Math.min(elapsed / est, 0.95);
    const eased = 1 - Math.pow(1 - ratio, 2);
    progressBar.style.transition = "width 1s linear";
    progressBar.style.width = (eased * 100).toFixed(1) + "%";
  }, 1000);
}

function stopTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  progressBar.style.transition = "width 0.4s ease";
  progressBar.style.width = "100%";
}

function formatTime(s) {
  if (s < 60) return s + "s";
  const m = Math.floor(s / 60), sec = s % 60;
  return sec === 0 ? `${m}m` : `${m}m${sec}s`;
}

// ── Historique ──────────────────────────────────────────────

/**
 * Ajoute un SVG à l'historique et rafraîchit l'affichage.
 */
function addToHistory(svg, prompt, model, time) {
  history.unshift({ svg, prompt, model, time });
  if (history.length > MAX_HISTORY) history.pop();
  renderHistory();
}

function renderHistory() {
  if (history.length === 0) {
    historySection.style.display = "none";
    return;
  }
  historySection.style.display = "flex";
  historyGrid.innerHTML = "";

  history.forEach((entry, index) => {
    const item = document.createElement("div");
    item.className = "history-item";
    item.title = entry.prompt;

    // Miniature SVG
    const svgWrap = document.createElement("div");
    svgWrap.innerHTML = entry.svg;
    const svgEl = svgWrap.querySelector("svg");
    if (svgEl) {
      svgEl.removeAttribute("width");
      svgEl.removeAttribute("height");
      svgEl.style.maxWidth  = "100%";
      svgEl.style.maxHeight = "100%";
      item.appendChild(svgEl);
    }

    // Meta (modèle + temps)
    const meta = document.createElement("div");
    meta.className = "history-item__meta";
    meta.textContent = `${entry.model} · ${formatTime(entry.time)}`;
    item.appendChild(meta);

    // Bouton supprimer
    const del = document.createElement("button");
    del.className = "history-item__del";
    del.textContent = "×";
    del.title = "Supprimer";
    del.addEventListener("click", (e) => {
      e.stopPropagation();
      history.splice(index, 1);
      renderHistory();
    });
    item.appendChild(del);

    // Clic : recharge le SVG dans la prévisualisation
    item.addEventListener("click", () => {
      displaySVG(entry.svg);
      promptEl.value = entry.prompt;
      lastGenInfo.textContent = `↩ depuis l'historique · ${entry.model} · ${formatTime(entry.time)}`;
      lastGenInfo.classList.add("visible");
    });

    historyGrid.appendChild(item);
  });
}

function clearHistory() {
  history = [];
  renderHistory();
}

// ── Taille de prévisualisation ──────────────────────────────

function setPreviewSize(size) {
  previewSize = size;
  document.querySelectorAll(".size-btn").forEach(b => {
    b.classList.toggle("size-btn--active", parseInt(b.dataset.size) === size);
  });
  // Mettre à jour le SVG affiché si présent
  const svgEl = previewEl.querySelector("svg");
  if (svgEl) applySVGSize(svgEl);

  // Ajuster la hauteur min de la zone preview
  previewEl.style.minHeight = Math.max(size + 40, 160) + "px";
}

function applySVGSize(svgEl) {
  svgEl.style.maxWidth  = previewSize + "px";
  svgEl.style.maxHeight = previewSize + "px";
}

// ── UI helpers ──────────────────────────────────────────────

function showTimer(message) {
  statusText.textContent = message;
  timerBlock.classList.remove("timer-block--hidden");
  errorBox.classList.add("error-box--hidden");
}

function hideTimer() {
  timerBlock.classList.add("timer-block--hidden");
}

function showError(message) {
  errorText.textContent = message;
  errorBox.classList.remove("error-box--hidden");
  hideTimer();
}

function setLoading(isLoading) {
  btnGenerate.disabled = isLoading;
  btnGenerate.classList.toggle("btn--loading", isLoading);
  modelGrid.querySelectorAll(".model-card").forEach(c => {
    c.style.pointerEvents = isLoading ? "none" : "";
    c.style.opacity       = isLoading ? "0.5"  : "";
  });
}

function displaySVG(svgStr, elapsedSeconds) {
  currentSVG = svgStr;

  // Injecter le SVG dans la prévisualisation
  previewEl.innerHTML = svgStr;
  previewEl.classList.add("has-svg");

  // Appliquer la taille choisie
  const svgEl = previewEl.querySelector("svg");
  if (svgEl) applySVGSize(svgEl);

  // Code brut
  svgCodeEl.value = svgStr;

  // Activer les boutons
  btnVariant.disabled  = false;
  btnCopy.disabled     = false;
  btnDownload.disabled = false;

  // Info de génération
  if (elapsedSeconds !== undefined) {
    lastGenInfo.textContent = `✓ généré en ${formatTime(elapsedSeconds)} · ${activeModel}`;
    lastGenInfo.classList.add("visible");
  }
}

// ── Appel Ollama ────────────────────────────────────────────

async function callOllama(prompt, system = "") {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);

  try {
    const body = { model: activeModel, prompt, stream: true };
    if (system) body.system = system;

    const response = await fetch(API_URL, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
      signal:  controller.signal,
    });

    if (!response.ok) {
      const err = await response.text().catch(() => "");
      throw new Error(`Ollama HTTP ${response.status}. ${err}`);
    }

    const reader  = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let full = "", done = false;

    while (!done) {
      const { value, done: streamDone } = await reader.read();
      done = streamDone;
      if (value) {
        for (const line of decoder.decode(value, { stream: true }).split("\n").filter(l => l.trim())) {
          try {
            const json = JSON.parse(line);
            if (json.response) full += json.response;
            if (json.done) { done = true; break; }
          } catch { /* ligne incomplète */ }
        }
      }
    }
    return full;

  } catch (err) {
    if (err.name === "AbortError")
      throw new Error(`Délai dépassé (${TIMEOUT / 60000} min). Le modèle est peut-être trop lourd pour cette machine.`);
    if (err.message.includes("Failed to fetch") || err.message.includes("NetworkError"))
      throw new Error("Impossible de contacter Ollama. Lancez-le avec : OLLAMA_ORIGINS=\"*\" ollama serve");
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ── generateSVG() ───────────────────────────────────────────

async function generateSVG() {
  const userPrompt = promptEl.value.trim();
  if (!userPrompt) {
    showError("Veuillez saisir une description avant de générer.");
    promptEl.focus();
    return;
  }

  setLoading(true);
  showTimer(`Connexion à Ollama · ${activeModel}…`);
  startTimer();
  errorBox.classList.add("error-box--hidden");

  try {
    showTimer(`Génération SVG avec ${activeModel}…`);
    const raw = await callOllama(`Génère un SVG représentant : ${userPrompt}`, SYSTEM_PROMPT);
    showTimer("Extraction du SVG…");

    const svg = extractSVG(raw);
    if (!svg || !isValidSVG(svg)) {
      console.error("Réponse brute :", raw);
      throw new Error("Le modèle n'a pas retourné un SVG valide. Reformulez ou changez de modèle.");
    }

    stopTimer();
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    displaySVG(svg, elapsed);
    addToHistory(svg, userPrompt, activeModel, elapsed);
    hideTimer();

  } catch (err) {
    stopTimer();
    console.error("generateSVG:", err);
    showError(err.message || "Une erreur inconnue est survenue.");
  } finally {
    setLoading(false);
  }
}

// ── generateVariant() ───────────────────────────────────────

async function generateVariant() {
  if (!currentSVG) { showError("Aucun SVG à varier."); return; }

  setLoading(true);
  btnVariant.disabled = true;
  showTimer(`Génération d'une variante avec ${activeModel}…`);
  startTimer();
  errorBox.classList.add("error-box--hidden");

  try {
    const variantPrompt = `Voici un SVG existant :

${currentSVG}

Crée une variation de ce SVG en conservant sa fonction et son sujet.
Tu peux modifier librement :
- les couleurs (fills, strokes)
- le style graphique (filled vs outline, arrondi vs anguleux)
- l'épaisseur des traits
- les détails visuels

Garde un SVG valide, simple et optimisé.
Retourne UNIQUEMENT le nouveau SVG, sans texte avant ou après.`;

    const raw = await callOllama(variantPrompt, SYSTEM_PROMPT);
    const svg = extractSVG(raw);
    if (!svg || !isValidSVG(svg)) {
      throw new Error("La variante n'est pas un SVG valide. Réessayez.");
    }

    stopTimer();
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    displaySVG(svg, elapsed);
    addToHistory(svg, `[variante] ${promptEl.value.trim()}`, activeModel, elapsed);
    hideTimer();

  } catch (err) {
    stopTimer();
    console.error("generateVariant:", err);
    showError(err.message || "Erreur lors de la génération de la variante.");
  } finally {
    setLoading(false);
    btnVariant.disabled = false;
  }
}

// ── copySVG() ───────────────────────────────────────────────

async function copySVG() {
  if (!currentSVG) return;
  try {
    await navigator.clipboard.writeText(currentSVG);
    btnCopy.classList.add("copied");
    setTimeout(() => btnCopy.classList.remove("copied"), 1800);
  } catch {
    svgCodeEl.select();
    document.execCommand("copy");
  }
}

// ── downloadSVG() ───────────────────────────────────────────

/**
 * Télécharge le SVG courant en fichier .svg.
 * Le nom du fichier est basé sur le prompt utilisateur.
 */
function downloadSVG() {
  if (!currentSVG) return;
  const slug = promptEl.value.trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 40) || "icon";

  const blob = new Blob([currentSVG], { type: "image/svg+xml" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = `${slug}.svg`;
  a.click();
  URL.revokeObjectURL(url);

  btnDownload.classList.add("downloaded");
  setTimeout(() => btnDownload.classList.remove("downloaded"), 1800);
}

// ── Raccourci clavier ───────────────────────────────────────

promptEl.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    generateSVG();
  }
});

// ── Init ────────────────────────────────────────────────────

initModelSelector();