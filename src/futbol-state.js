/**
 * Costa Neón: la pestaña «Fútbol» del Mundo de Ian (v0.60.0), sin DOM ni
 * almacenamiento. El Plan de Fútbol de Ian (diseño aprobado 2026-12-08)
 * convertido en sistema vivo, hermano de las rutinas de Ian: cada juego
 * del plan es una rutina con su propio reloj que se repite y paga UNA
 * vez por ciclo. Las fases 2 y 3 se desbloquean por práctica real: 6
 * completadas PAGAS de la fase anterior (los registros son la única
 * fuente; registrar antes de tiempo mueve el reloj pero no cuenta).
 *
 * El estado vive en `play.ian.futbol` — dentro del mundo de Ian, pero
 * con su propio log y sus propios registros: completar fútbol NO toca
 * `play.ian.log` ni las 54 misiones `mundoian`. Sus recompensas se
 * suman al componente «ian» de derive vía futbolRewards (como las
 * rutinas de Ian, congelan reward y rulesVersion al escribirse).
 *
 * Un save viejo sin `play.ian.futbol` carga igual: el estado se lee
 * como vacío y se crea perezosamente en la primera escritura.
 */
export const FUTBOL_VERSION = 1;
export const FUTBOL_UNLOCK_TARGET = 6;

export const FUTBOL_PHASES = [
  { id: 0, title: "Toque diario", subtitle: "Cinco minutos de bola, todos los días" },
  { id: 1, title: "Fase 1 · Amigo de la bola", subtitle: "Toques, control y perderle el miedo a la bola" },
  { id: 2, title: "Fase 2 · Protejo y decido", subtitle: "Cuerpo entre el rival y la bola, y ojos arriba" },
  { id: 3, title: "Fase 3 · Juego real", subtitle: "Lo aprendido, en el partido de verdad" },
  { id: 4, title: "Revisión", subtitle: "La mirada del mes, sin números fríos" }
];

/* El catálogo vive aquí (única fuente): el plan de fútbol es contenido
   fijo del juego, como el META de ritmos de ian-state. `tip` es la línea
   práctica para el papá; `checklist` solo va en la Revisión del mes. */
export const FUTBOL_ROUTINES = [
  {
    id: "futbol-toques", phase: 0, days: 1, xp: 10, coins: 1,
    name: "Toques del día",
    brief: "Campanitas y toques alternando pies: ¡a romper su propio récord!",
    tip: "Papá: 5 minutos contando en voz alta; el rival de Ian es su récord de ayer."
  },
  {
    id: "futbol-tiburones", phase: 1, days: 3, xp: 20, coins: 1,
    name: "Tiburones y Pececitos",
    brief: "Ian cruza la zona con la bola y papá es el tiburón que lo persigue.",
    tip: "Papá: empezá caminando y dejalo pasar; subí la presión de a poco."
  },
  {
    id: "futbol-caminito", phase: 1, days: 3, xp: 20, coins: 1,
    name: "El Caminito",
    brief: "Zigzag entre conos: ida con un pie, vuelta con el otro.",
    tip: "Papá: a tu señal «¡ya!», Ian frena la bola con la planta del pie."
  },
  {
    id: "futbol-rey", phase: 2, days: 3, xp: 20, coins: 1,
    name: "El Rey del Círculo",
    brief: "Dentro del círculo, Ian protege la bola con el cuerpo como un rey.",
    tip: "Papá: intentá tocársela sin empujar fuerte; él gana si aguanta 10–20 segundos."
  },
  {
    id: "futbol-mirar", phase: 2, days: 3, xp: 20, coins: 1,
    name: "Mirar Antes",
    brief: "Antes de recibir el pase, Ian dice qué vio: ¡ojos arriba!",
    tip: "Papá: levantá 1 o 2 manos (o mostrá un color) justo antes de pasarle la bola."
  },
  {
    id: "futbol-semaforo", phase: 2, days: 7, xp: 25, coins: 2,
    name: "Semáforo",
    brief: "A jugar en su zona: cuando papá grita «¡rojo!», Ian se congela.",
    tip: "Papá: al congelarse, revisen juntos: «¿estoy en mi zona?»"
  },
  {
    id: "futbol-tiro", phase: 3, days: 3, xp: 20, coins: 1,
    name: "Tiro y Rebote",
    brief: "Ian tira a la portería… ¡y corre siempre tras el rebote!",
    tip: "Papá: punto extra por cada gol que salga del rebote."
  },
  {
    id: "futbol-duelo", phase: 3, days: 7, xp: 30, coins: 2,
    name: "Duelo de porterías",
    brief: "Uno contra uno contra papá, a dos porterías pequeñas.",
    tip: "Papá: duelos cortos; Ian ataca una portería y defiende la otra."
  },
  {
    id: "futbol-partido", phase: 3, days: 7, xp: 30, coins: 2,
    name: "Partido del fin de semana",
    brief: "El partido real de Ian: a jugar con todo y a contarlo después.",
    tip: "Papá: solo animar desde la línea; las correcciones quedan fuera del partido."
  },
  {
    id: "futbol-revision", phase: 4, days: 30, xp: 40, coins: 3,
    name: "Revisión del mes",
    brief: "La mirada del mes: cómo va creciendo el jugador, sin números fríos.",
    tip: "Papá: basta observar un partido y repasar la lista con calma.",
    checklist: [
      "¿Protegió la bola con el cuerpo?",
      "¿Miró alrededor antes de recibir?",
      "¿Siguió su tiro alguna vez?",
      "¿Volvió a su zona sin que se lo dijeran?",
      "¿Salió del partido contento, queriendo volver?"
    ]
  }
];
const byId = new Map(FUTBOL_ROUTINES.map((r) => [r.id, r]));

const plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const DAY_MS = 86400000;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY_MS);
export const futbolDaysBetween = (a, b) => dayNum(b) - dayNum(a);
const addDays = (d, n) => new Date((dayNum(d) + n) * DAY_MS).toISOString().slice(0, 10);
const validDate = (d) => typeof d === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(`${d}T00:00:00Z`)) &&
  new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

export function futbolStateOf(bundle) {
  const value = bundle?.play?.ian?.futbol;
  return plain(value) ? value : { version: FUTBOL_VERSION, log: {}, records: {} };
}

/* Completadas PAGAS por fase: los registros congelados son la única
   fuente del contador de desbloqueo (registrar antes de tiempo no
   crea registro, así que no infla el avance de fase). */
export function futbolPhaseProgress(bundle) {
  const state = futbolStateOf(bundle);
  const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const record of Object.values(plain(state.records) ? state.records : {})) {
    const routine = byId.get(record?.routineId);
    if (routine) counts[routine.phase] += 1;
  }
  return counts;
}

export function futbolPhaseUnlocked(bundle, phase) {
  if (phase === 2) return futbolPhaseProgress(bundle)[1] >= FUTBOL_UNLOCK_TARGET;
  if (phase === 3) return futbolPhaseProgress(bundle)[2] >= FUTBOL_UNLOCK_TARGET;
  return true;
}

function routineStatus(routine, entry, today) {
  if (!entry) return { state: "sin-registro", label: "SIN HACER", dueIn: null, paysNow: true };
  const due = addDays(entry.lastDate, routine.days);
  const dueIn = futbolDaysBetween(today, due);
  if (dueIn < 0) return { state: "vencida", label: "VENCIDA", dueIn, paysNow: true };
  if (dueIn === 0) return { state: "toca-hoy", label: "¡TOCA HOY!", dueIn, paysNow: true };
  return { state: "al-dia", label: "AL DÍA", dueIn, paysNow: false };
}

export function futbolView(bundle, today) {
  const state = futbolStateOf(bundle);
  const log = plain(state.log) ? state.log : {};
  const progress = futbolPhaseProgress(bundle);
  const routines = FUTBOL_ROUTINES.map((r) => {
    const entry = plain(log[r.id]) ? log[r.id] : null;
    const status = routineStatus(r, entry, today);
    return {
      ...r,
      lastDate: entry?.lastDate || null,
      times: entry?.times || 0,
      unlocked: futbolPhaseUnlocked(bundle, r.phase),
      ...status
    };
  });
  const byRoutineId = new Map(routines.map((r) => [r.id, r]));
  const phases = FUTBOL_PHASES.map((phase) => {
    const unlocked = futbolPhaseUnlocked(bundle, phase.id);
    const needsPhase = phase.id === 2 ? 1 : phase.id === 3 ? 2 : null;
    return {
      ...phase,
      routines: routines.filter((r) => r.phase === phase.id),
      unlocked,
      done: needsPhase == null ? null : progress[phase.id - 1],
      target: needsPhase == null ? null : FUTBOL_UNLOCK_TARGET,
      faltan: needsPhase == null ? null : Math.max(0, FUTBOL_UNLOCK_TARGET - progress[phase.id - 1])
    };
  });
  const hoy = routines.filter((r) => r.unlocked && r.paysNow);
  return {
    today,
    routines,
    phases,
    byRoutineId,
    hoy,
    progress,
    faseActual: !futbolPhaseUnlocked(bundle, 2) ? 1 : !futbolPhaseUnlocked(bundle, 3) ? 2 : 3
  };
}

export function futbolRewards(bundle) {
  const state = futbolStateOf(bundle);
  const out = { xp: 0, coins: 0 };
  for (const record of Object.values(plain(state.records) ? state.records : {})) {
    out.xp += Number(record?.reward?.xp) || 0;
    out.coins += Number(record?.reward?.coins) || 0;
  }
  return out;
}

export function futbolProblems(bundle) {
  const state = bundle?.play?.ian?.futbol;
  if (state == null) return [];
  const errors = [];
  if (!plain(state) || state.version !== FUTBOL_VERSION ||
      !plain(state.log) || !plain(state.records)) {
    return ["ian.futbol: forma o versión inválida"];
  }
  for (const [id, e] of Object.entries(state.log)) {
    if (!byId.has(id) || !plain(e) || !validDate(e.lastDate) ||
        !Number.isSafeInteger(e.times) || e.times < 0 ||
        !Number.isSafeInteger(e.paidTimes) || e.paidTimes < 0) {
      errors.push(`ian.futbol.log.${id}: registro inválido`);
    }
  }
  for (const [id, r] of Object.entries(state.records)) {
    if (!plain(r) || !byId.has(r.routineId) || !validDate(r.date) ||
        typeof r.at !== "string" || !Number.isFinite(Date.parse(r.at)) ||
        !plain(r.reward) || !Number.isSafeInteger(r.reward.xp) || r.reward.xp < 0 ||
        !Number.isSafeInteger(r.reward.coins) || r.reward.coins < 0 || r.rulesVersion !== 1) {
      errors.push(`ian.futbol.records.${id}: registro inválido`);
    }
  }
  return errors;
}

function ensureState(draft) {
  if (!plain(draft.play)) draft.play = {};
  if (!plain(draft.play.ian)) {
    draft.play.ian = { version: 1, log: {}, records: {} };
  }
  const ian = draft.play.ian;
  if (!plain(ian.futbol)) {
    ian.futbol = { version: FUTBOL_VERSION, log: {}, records: {} };
  }
  const state = ian.futbol;
  if (!plain(state.log)) state.log = {};
  if (!plain(state.records)) state.records = {};
  return state;
}

/** Called only by gameplay.applyMutation after it has checked the date. */
export function applyFutbolMutation(draft, mutation, { at, date }) {
  const no = (reason, duplicate = false) => ({ changed: false, duplicate, reason, paths: [] });
  if (futbolProblems(draft).length) return no("SCHEMA_INVALID");

  if (mutation.type === "futbol.complete") {
    const routine = byId.get(mutation.routineId);
    if (!routine) return no("UNKNOWN_ROUTINE");
    if (!futbolPhaseUnlocked(draft, routine.phase)) return no("PHASE_LOCKED");
    const state = ensureState(draft);
    const entry = plain(state.log[routine.id]) ? state.log[routine.id] : null;
    if (entry && entry.lastDate === date) return no("DUPLICATE", true);
    const status = routineStatus(routine, entry, date);
    const own = entry
      ? entry
      : { lastDate: date, times: 0, paidTimes: 0 };
    own.lastDate = date;
    own.times = (own.times || 0) + 1;
    if (status.paysNow) {
      own.paidTimes = (own.paidTimes || 0) + 1;
      const recordId = `${routine.id}@${date}#${own.paidTimes}`;
      state.records[recordId] = {
        routineId: routine.id, date, at,
        reward: { xp: routine.xp, coins: routine.coins }, rulesVersion: 1
      };
    }
    state.log[routine.id] = own;
    return { changed: true, duplicate: false, reason: null, paths: [`play.ian.futbol.log.${routine.id}`] };
  }

  return no("UNKNOWN_MUTATION");
}
