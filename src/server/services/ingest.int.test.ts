import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  createTestUser,
  deleteTestUser,
  newClient,
  readLocalSupabase,
  signInTestUser,
  type TestUser,
} from "../../../tests/support/local-supabase";
import { createToken, revokeToken } from "../actions/tokens";
import { getTokens } from "../queries/tokens";
import { getSession } from "../session";
import { getIngestOptions, ingestExpense, readBearer } from "./ingest";

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("../session", () => ({ getSession: vi.fn() }));

const local = readLocalSupabase();
const anon = newClient(local.url, local.publishableKey);
let user: TestUser;
let supabase: Awaited<ReturnType<typeof signInTestUser>>;
let token: string;

async function newToken(label: string): Promise<string> {
  vi.mocked(getSession).mockResolvedValue({ supabase, userId: user.id });
  const result = await createToken(label);
  if (!result.ok) throw new Error(result.error.code);
  return result.data.token;
}

beforeAll(async () => {
  user = await createTestUser(local);
  supabase = await signInTestUser(local, user);
  token = await newToken("iPhone");
});

afterAll(async () => {
  if (user) await deleteTestUser(local, user.id);
});

describe("ingestExpense", () => {
  it("saves one expense when the same request comes twice", async () => {
    const request = { clientId: "twice", amount: "45k", envelope: "food", note: "lunch" };
    const first = await ingestExpense(anon, token, request);
    expect(first).toEqual({
      status: 200,
      body: {
        status: "saved",
        amount: 45_000,
        envelope: "Food & Groceries",
        account: "MoMo",
        message: "Đã lưu 45.000đ vào Food & Groceries",
      },
    });
    expect(await ingestExpense(anon, token, request)).toEqual(first);
    const { data } = await supabase
      .from("transactions")
      .select("amount, source, status")
      .eq("note", "lunch");
    expect(data).toEqual([{ amount: 45_000, source: "shortcut", status: "confirmed" }]);
  });

  it("keeps an expense without a known envelope as pending", async () => {
    const answer = await ingestExpense(anon, token, {
      clientId: "pending",
      amount: 20_000,
      envelope: "không có",
      account: "cash",
    });
    expect(answer.body).toMatchObject({ status: "pending", envelope: null, account: "Cash" });
    const { data } = await supabase.from("transactions").select("note").eq("status", "pending");
    expect(data).toEqual([{ note: "không có" }]);
  });

  it.each([
    [400, { clientId: "a", amount: "abc" }],
    [400, { amount: "45k" }],
    [400, null],
    [422, { clientId: "b", amount: "45k", account: "nope" }],
    [409, { clientId: "twice", amount: "50k" }],
  ])("answers %i to %j", async (status, body) => {
    expect((await ingestExpense(anon, token, body)).status).toBe(status);
  });

  it("saves one row when two requests with the same id arrive together", async () => {
    const request = { clientId: "parallel", amount: "30k", envelope: "food", note: "parallel" };
    const other = await newToken("iPad");
    const answers = await Promise.all([
      ingestExpense(anon, token, request),
      ingestExpense(anon, other, request),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
    const { data } = await supabase.from("transactions").select("id").eq("note", "parallel");
    expect(data).toHaveLength(1);
    const id = (await getTokens(supabase)).find((item) => item.label === "iPad")?.id;
    expect((await revokeToken(id ?? "")).ok).toBe(true);
  });

  it("refuses missing, wrong and revoked tokens", async () => {
    const request = { clientId: "revoked", amount: "45k" };
    expect((await ingestExpense(anon, null, request)).status).toBe(401);
    expect((await ingestExpense(anon, "wrong", request)).status).toBe(401);

    const old = await newToken("old");
    expect((await getIngestOptions(anon, old)).status).toBe(200);
    const id = (await getTokens(supabase)).find((item) => item.label === "old")?.id;
    expect(await revokeToken(id ?? "")).toEqual({ ok: true, data: null });
    expect((await ingestExpense(anon, old, request)).status).toBe(401);
    expect((await getIngestOptions(anon, old)).status).toBe(401);
    expect((await getTokens(supabase)).map((item) => item.label)).toEqual(["iPhone"]);
  });
});

describe("getIngestOptions", () => {
  it("lists the names, the default account first", async () => {
    const { status, body } = await getIngestOptions(anon, token);
    expect(status).toBe(200);
    expect(body.accounts).toEqual(["MoMo", "Cash", "Shopee Later"]);
    expect(body.envelopes).toContain("Food & Groceries");
  });
});

describe("readBearer", () => {
  it("reads only a bearer token", () => {
    expect(readBearer("Bearer abc")).toBe("abc");
    expect(readBearer("bearer  abc ")).toBe("abc");
    for (const header of [null, "", "abc", "Basic abc", "Bearer ", "Bearer a b"]) {
      expect(readBearer(header)).toBeNull();
    }
  });
});
