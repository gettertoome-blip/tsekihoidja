// Checks against a running app that P01 cannot read or delete P02's data.
// Needs BASE_URL, P01_PASSWORD and P02_PASSWORD. Creates one test receipt as
// P02 and deletes it at the end. Makes no API calls to Anthropic.
const BASE = process.env.BASE_URL?.replace(/\/$/, "");

// 1x1 pixel PNG
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

let failures = 0;
function check(label: string, ok: boolean, got: unknown) {
  console.log(`${ok ? "OK  " : "VIGA"} ${label} (${got})`);
  if (!ok) failures++;
}

async function login(name: string, password: string): Promise<string> {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login: name, password }),
  });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith("session="));
  if (!res.ok || !cookie) throw new Error(`${name} sisselogimine ebaõnnestus (${res.status}).`);
  return cookie.split(";")[0];
}

const call = (path: string, cookie: string, init: RequestInit = {}) =>
  fetch(BASE + path, { ...init, headers: { ...(init.headers ?? {}), cookie }, redirect: "manual" });

function receiptForm(extra: Record<string, string>) {
  const form = new FormData();
  const year = new Date().getFullYear();
  const fields = {
    seller: "ISOLATION-TEST",
    content: "test",
    category: "Muu",
    purchaseDate: new Date().toISOString().slice(0, 10),
    retainUntil: `${year + 1}-12-31`,
    ...extra,
  };
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return form;
}

async function main() {
  const { P01_PASSWORD, P02_PASSWORD } = process.env;
  if (!BASE || !P01_PASSWORD || !P02_PASSWORD) {
    throw new Error("Määra BASE_URL, P01_PASSWORD ja P02_PASSWORD.");
  }
  const p1 = await login("P01", P01_PASSWORD);
  const p2 = await login("P02", P02_PASSWORD);

  const form = receiptForm({});
  form.set("image", new Blob([PNG], { type: "image/png" }), "t.png");
  const created = await call("/api/receipts", p2, { method: "POST", body: form });
  if (!created.ok) throw new Error(`P02 testkande loomine ebaõnnestus (${created.status}).`);
  const { id, imageId } = await created.json();

  try {
    const denied = async (label: string, res: Promise<Response>) => {
      const { status } = await res;
      check(label, status === 404 || status === 403, status);
    };
    await denied("P01 ei loe P02 kannet", call(`/api/receipts/${id}`, p1));
    await denied("P01 ei loe P02 pilti", call(`/api/receipts/${id}/image`, p1));
    await denied("P01 ei loe P02 eelvaadet", call(`/api/receipts/${id}/image?thumb=1`, p1));
    await denied(
      "P01 ei muuda P02 kannet",
      call(`/api/receipts/${id}`, p1, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(receiptForm({ seller: "MUUDETUD" }))),
      }),
    );
    await denied("P01 ei kustuta P02 kannet", call(`/api/receipts/${id}`, p1, { method: "DELETE" }));
    await denied(
      "P01 ei seo enda kannet P02 pildiga",
      call("/api/receipts", p1, { method: "POST", body: receiptForm({ imageId }) }),
    );
    await denied("P01 ei saa uurimislogi", call("/api/admin/research-log.csv", p1));

    const list = (await (await call("/api/receipts", p1)).json()) as { id: string }[];
    check("P01 nimekirjas pole P02 kannet", !list.some((r) => r.id === id), `${list.length} kannet`);

    const home = await (await call("/api/household", p1)).json();
    const names = (home.members ?? []).map((m: { name: string }) => m.name);
    check("P01 leibkonnas pole P02", names.length > 0 && !names.includes("P02"), names.join(", "));

    const anon = await fetch(`${BASE}/api/receipts/${id}/image`);
    check("Sisse logimata ei saa pilti", anon.status === 401, anon.status);

    const still = await call(`/api/receipts/${id}`, p2);
    const receipt = still.ok ? await still.json() : null;
    check("P02 kanne on alles ja muutmata", receipt?.seller === "ISOLATION-TEST", still.status);
  } finally {
    const removed = await call(`/api/receipts/${id}`, p2, { method: "DELETE" });
    console.log(removed.ok ? "Testkanne kustutatud." : `Testkanne ${id} jäi alles (${removed.status}).`);
  }
  console.log(failures ? `\n${failures} kontrolli ebaõnnestus.` : "\nKõik kontrollid läbitud.");
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error("Viga:", e instanceof Error ? e.message : "tundmatu");
  process.exit(1);
});
