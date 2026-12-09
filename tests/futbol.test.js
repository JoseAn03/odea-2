import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  FUTBOL_ROUTINES, FUTBOL_PHASES, FUTBOL_UNLOCK_TARGET,
  futbolView, futbolRewards, futbolProblems, futbolPhaseProgress
} from "../src/futbol-state.js";
import { ianView, ianRewards } from "../src/ian-state.js";
import { STORAGE_KEYS, createMemoryStorage, importBundle, applyGameplayMutation } from "../src/storage.js";
import { derive, sourcesFromMigrated } from "../src/derive.js";
import { validatePlayState } from "../src/validate.js";

const catalog = JSON.parse(fs.readFileSync(new URL("../data/xp-catalog.json", import.meta.url)));
const fixture = JSON.parse(fs.readFileSync(new URL("../fixtures/odea-progreso-sintetico.json", import.meta.url)));
function fresh() {
  const storage = createMemoryStorage();
  const imported = importBundle(structuredClone(fixture), {
    storage, catalog, referenceDate: "2026-11-10", migratedAt: "2026-11-10T12:00:00.000Z"
  });
  assert.equal(imported.status, "active");
  return storage;
}
const saved = (s) => JSON.parse(s.getItem(STORAGE_KEYS.bundle));
let seq = 0;
const hecho = (s, id, d) =>
  applyGameplayMutation(s, catalog, { type: "futbol.complete", routineId: id }, {
    date: d,
    at: new Date(Date.parse(`${d}T12:00:00Z`) + (seq++) * 60000).toISOString()
  });
const derived = (s) => derive(sourcesFromMigrated(saved(s), catalog), catalog, "2026-11-10");
const rutina = (view, id) => view.routines.find((r) => r.id === id);
const fase = (view, id) => view.phases.find((p) => p.id === id);

test("fútbol: el catálogo es el del diseño — 10 rutinas, 5 fases, ciclos y pagos exactos", () => {
  assert.equal(FUTBOL_ROUTINES.length, 10);
  assert.equal(FUTBOL_PHASES.length, 5);
  assert.equal(FUTBOL_UNLOCK_TARGET, 6);
  const tabla = Object.fromEntries(FUTBOL_ROUTINES.map((r) => [r.id, [r.phase, r.days, r.xp, r.coins]]));
  assert.deepEqual(tabla["futbol-toques"], [0, 1, 10, 1], "toque diario");
  assert.deepEqual(tabla["futbol-tiburones"], [1, 3, 20, 1]);
  assert.deepEqual(tabla["futbol-caminito"], [1, 3, 20, 1]);
  assert.deepEqual(tabla["futbol-rey"], [2, 3, 20, 1]);
  assert.deepEqual(tabla["futbol-mirar"], [2, 3, 20, 1]);
  assert.deepEqual(tabla["futbol-semaforo"], [2, 7, 25, 2]);
  assert.deepEqual(tabla["futbol-tiro"], [3, 3, 20, 1]);
  assert.deepEqual(tabla["futbol-duelo"], [3, 7, 30, 2]);
  assert.deepEqual(tabla["futbol-partido"], [3, 7, 30, 2]);
  assert.deepEqual(tabla["futbol-revision"], [4, 30, 40, 3], "la revisión del mes");
  const revision = FUTBOL_ROUTINES.find((r) => r.id === "futbol-revision");
  assert.equal(revision.checklist.length, 5, "la lista de observación del plan");
});

test("fútbol: sin estado previo, la vista abre con la Fase 1 y los candados puestos", () => {
  const s = fresh();
  const bundle = saved(s);
  assert.equal(bundle.play?.ian?.futbol, undefined, "el save importado no trae la pestaña");
  const view = futbolView(bundle, "2026-12-08");
  assert.equal(fase(view, 0).unlocked, true);
  assert.equal(fase(view, 1).unlocked, true);
  assert.equal(fase(view, 2).unlocked, false);
  assert.equal(fase(view, 2).faltan, 6);
  assert.equal(fase(view, 3).unlocked, false);
  assert.equal(fase(view, 4).unlocked, true);
  assert.equal(rutina(view, "futbol-tiburones").state, "sin-registro");
  assert.equal(rutina(view, "futbol-rey").unlocked, false);
  const hoyIds = view.hoy.map((r) => r.id);
  assert.ok(hoyIds.includes("futbol-toques") && hoyIds.includes("futbol-tiburones") &&
    hoyIds.includes("futbol-caminito") && hoyIds.includes("futbol-revision"),
    "hoy toca lo abierto y sin hacer");
  assert.ok(!hoyIds.includes("futbol-rey"), "lo bloqueado no entra a «Hoy toca»");
  assert.deepEqual(futbolRewards(bundle), { xp: 0, coins: 0 });
  assert.deepEqual(futbolProblems(bundle), [], "una partida vieja sin el campo no reporta problemas de fútbol");
});

test("fútbol: completar paga una vez por ciclo; registrar antes mueve el reloj sin pagar", () => {
  const s = fresh();
  assert.equal(hecho(s, "futbol-tiburones", "2026-12-08").status, "applied");
  assert.deepEqual(futbolRewards(saved(s)), { xp: 20, coins: 1 });
  assert.equal(hecho(s, "futbol-tiburones", "2026-12-08").status, "duplicate", "el mismo día no se registra dos veces");
  const early = hecho(s, "futbol-tiburones", "2026-12-09");
  assert.equal(early.status, "applied");
  assert.deepEqual(futbolRewards(saved(s)), { xp: 20, coins: 1 }, "fuera de ciclo no paga");
  const view = futbolView(saved(s), "2026-12-09");
  assert.equal(rutina(view, "futbol-tiburones").lastDate, "2026-12-09");
  assert.equal(rutina(view, "futbol-tiburones").times, 2);
  assert.equal(rutina(view, "futbol-tiburones").state, "al-dia");
  assert.equal(hecho(s, "futbol-tiburones", "2026-12-12").status, "applied", "a los 3 días del último registro toca de nuevo");
  assert.deepEqual(futbolRewards(saved(s)), { xp: 40, coins: 2 }, "el nuevo ciclo sí paga");
});

test("fútbol: el toque diario paga todos los días y la revisión del mes paga 40/₡3", () => {
  const s = fresh();
  assert.equal(hecho(s, "futbol-toques", "2026-12-08").status, "applied");
  assert.equal(hecho(s, "futbol-toques", "2026-12-09").status, "applied");
  assert.deepEqual(futbolRewards(saved(s)), { xp: 20, coins: 2 }, "dos días de toques");
  assert.equal(hecho(s, "futbol-revision", "2026-12-09").status, "applied");
  assert.deepEqual(futbolRewards(saved(s)), { xp: 60, coins: 5 });
  const view = futbolView(saved(s), "2026-12-10");
  assert.equal(rutina(view, "futbol-revision").state, "al-dia");
  assert.equal(rutina(view, "futbol-revision").dueIn, 29);
});

test("fútbol: una rutina de fase bloqueada se rechaza con PHASE_LOCKED y no escribe nada", () => {
  const s = fresh();
  const before = s.getItem(STORAGE_KEYS.bundle);
  const result = hecho(s, "futbol-rey", "2026-12-08");
  assert.notEqual(result.status, "applied");
  assert.equal(result.error.code, "PHASE_LOCKED");
  assert.equal(s.getItem(STORAGE_KEYS.bundle), before, "el save queda intacto");
  assert.deepEqual(futbolRewards(saved(s)), { xp: 0, coins: 0 });
  assert.equal(hecho(s, "futbol-no-existe", "2026-12-08").error.code, "UNKNOWN_ROUTINE");
});

test("fútbol: 6 completadas pagas de una fase abren la siguiente (y cuentan solo las pagas)", () => {
  const s = fresh();
  /* Registrar fuera de ciclo NO suma al contador: dos registros el
     mismo ciclo cuentan una sola vez hacia el desbloqueo. */
  hecho(s, "futbol-tiburones", "2026-12-08");
  hecho(s, "futbol-tiburones", "2026-12-09");
  assert.equal(futbolPhaseProgress(saved(s))[1], 1, "solo el pago del 8 cuenta");
  hecho(s, "futbol-caminito", "2026-12-08");
  hecho(s, "futbol-tiburones", "2026-12-12");
  hecho(s, "futbol-caminito", "2026-12-11");
  let view = futbolView(saved(s), "2026-12-11");
  assert.equal(futbolPhaseProgress(saved(s))[1], 4);
  assert.equal(fase(view, 2).unlocked, false);
  assert.equal(fase(view, 2).faltan, 2);
  assert.equal(hecho(s, "futbol-rey", "2026-12-11").error.code, "PHASE_LOCKED");
  hecho(s, "futbol-tiburones", "2026-12-15");
  hecho(s, "futbol-caminito", "2026-12-14");
  view = futbolView(saved(s), "2026-12-14");
  assert.equal(futbolPhaseProgress(saved(s))[1], 6);
  assert.equal(fase(view, 2).unlocked, true, "con 6 pagas la Fase 2 abre");
  assert.equal(fase(view, 3).unlocked, false);
  /* Fase 2: rey y mirar cada 3 días, tres rondas = 6 pagas. */
  hecho(s, "futbol-rey", "2026-12-14");
  hecho(s, "futbol-mirar", "2026-12-14");
  hecho(s, "futbol-rey", "2026-12-17");
  hecho(s, "futbol-mirar", "2026-12-17");
  assert.equal(hecho(s, "futbol-tiro", "2026-12-17").error.code, "PHASE_LOCKED", "la Fase 3 sigue cerrada con 4");
  hecho(s, "futbol-rey", "2026-12-20");
  hecho(s, "futbol-mirar", "2026-12-20");
  view = futbolView(saved(s), "2026-12-20");
  assert.equal(fase(view, 3).unlocked, true, "con 6 pagas de la Fase 2 abre la Fase 3");
  assert.equal(hecho(s, "futbol-tiro", "2026-12-20").status, "applied");
  assert.deepEqual(futbolRewards(saved(s)), { xp: 260, coins: 13 },
    "6×20 + 6×20 de fases 1 y 2, más el primer tiro y rebote");
});

test("fútbol: completar rutinas no altera las misiones mundoian ni su campaña", () => {
  const s = fresh();
  const ianLogBefore = JSON.stringify(saved(s).play?.ian?.log || {});
  const campaignsBefore = JSON.stringify(saved(s).play?.campaigns || {});
  const before = derived(s);
  hecho(s, "futbol-toques", "2026-12-08");
  hecho(s, "futbol-tiburones", "2026-12-08");
  hecho(s, "futbol-revision", "2026-12-08");
  const bundle = saved(s);
  assert.equal(JSON.stringify(bundle.play?.ian?.log || {}), ianLogBefore, "el log de misiones de Ian no se toca");
  assert.equal(JSON.stringify(bundle.play?.campaigns || {}), campaignsBefore, "la campaña no se toca");
  assert.equal(ianView(bundle, "2026-12-08").probadas, 0, "ninguna misión mundoian se marca probada");
  assert.deepEqual(ianRewards(bundle), { xp: 0, coins: 0 }, "las recompensas de misiones Ian quedan en cero");
  const after = derived(s);
  assert.equal(after.totalXP - before.totalXP, 70, "10 + 20 + 40 de fútbol");
  assert.equal(after.coins.balance - before.coins.balance, 5);
  assert.equal(after.xpBreakdown.ian, 70, "el fútbol suma dentro del componente del Mundo de Ian");
});

test("fútbol: convive con el Ian vivo — un save con misiones Ian y sin fútbol carga y juega", () => {
  const s = fresh();
  const ianDone = applyGameplayMutation(s, catalog,
    { type: "ian.complete", missionId: "mundoian-02" },
    { date: "2026-12-08", at: "2026-12-08T12:00:00.000Z" });
  assert.equal(ianDone.status, "applied");
  const bundle = saved(s);
  assert.equal(bundle.play.ian.futbol, undefined, "el save trae Ian vivo pero no la pestaña");
  assert.deepEqual(futbolProblems(bundle), []);
  assert.equal(validatePlayState(bundle, catalog).ok, true);
  assert.equal(hecho(s, "futbol-caminito", "2026-12-08").status, "applied", "la primera escritura crea la pestaña sin romper nada");
  assert.deepEqual(ianRewards(saved(s)), { xp: 55, coins: 4 }, "lo de Ian sigue intacto");
  assert.deepEqual(futbolRewards(saved(s)), { xp: 20, coins: 1 });
  assert.equal(derived(s).xpBreakdown.ian, 75, "55 de misiones + 20 de fútbol en el mismo componente");
});

test("fútbol: un registro corrupto se detecta y bloquea la escritura", () => {
  const s = fresh();
  hecho(s, "futbol-tiburones", "2026-12-08");
  const bundle = saved(s);
  const key = Object.keys(bundle.play.ian.futbol.records)[0];
  bundle.play.ian.futbol.records[key].reward.xp = -5;
  assert.ok(futbolProblems(bundle).length > 0);
  assert.equal(validatePlayState(bundle, catalog).ok, false);
  s.setItem(STORAGE_KEYS.bundle, JSON.stringify(bundle));
  const result = hecho(s, "futbol-caminito", "2026-12-08");
  assert.equal(result.error.code, "SCHEMA_INVALID", "con el estado corrupto no se escribe");
});
