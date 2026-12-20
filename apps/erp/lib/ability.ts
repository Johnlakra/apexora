/** Tiny CASL-style ability built from the API's compact permission map {"leads":"l_v_c_u"} (DOJ-FE pattern). UX only. */
export type Action = "list" | "view" | "create" | "update" | "delete" | "export" | "publish" | "assign";
const L: Record<string, Action> = { l: "list", v: "view", c: "create", u: "update", d: "delete", x: "export", p: "publish", a: "assign" };

export class Ability {
  private rules = new Map<string, Set<Action>>();
  constructor(map: Record<string, string> = {}, public superuser = false, public scopes: Record<string, string> = {}) {
    Object.entries(map).forEach(([m, s]) => this.rules.set(m, new Set(s.split("_").map((x) => L[x]).filter(Boolean))));
  }
  can(action: Action, subject: string) { return this.superuser || !!this.rules.get(subject)?.has(action); }
  scope(subject: string) { return this.superuser ? "all" : this.scopes[subject] ?? "own"; }
}
