const SUPABASE_URL = "https://jvxxgnliojsdwnrdjwqv.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp2eHhnbmxpb2pzZHducmRqd3F2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQxNTc5NzYsImV4cCI6MjA4OTczMzk3Nn0.JOiGvl1Zm6R5e0uVeWsFdVovYvGpUulnrHFL1_7Ueu8";
const SESSION_STORAGE_KEY = "kakeibo-supabase-session";

const hasSupabaseConfig = () =>
  !SUPABASE_URL.includes("YOUR_PROJECT_ID") && !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY");

const createInviteCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
const normalizeLoginId = (loginId) => loginId.trim().toLowerCase();
const isValidLoginId = (loginId) => /^[a-zA-Z0-9_-]{4,24}$/.test(loginId);
const loginIdToEmail = (loginId) => `${normalizeLoginId(loginId)}@kakeibo.app`;

const readSession = () => {
  const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
  return raw ? JSON.parse(raw) : null;
};

const writeSession = (session) => {
  if (!session) {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    return;
  }

  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
};

const request = async (path, options = {}) => {
  if (!hasSupabaseConfig()) {
    throw new Error("supabase-client.js に Supabase URL と anon key を設定してください。");
  }

  const session = readSession();
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    "Content-Type": "application/json",
    ...options.headers
  };

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers
  });

  if (!response.ok) {
    let message = "Supabase への接続に失敗しました。";
    try {
      const errorData = await response.json();
      message = errorData.msg || errorData.message || errorData.error_description || errorData.error || message;
    } catch (_error) {
      // ignore parse error
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
};

const getCurrentUser = async () => {
  const session = readSession();
  if (!session?.access_token) {
    return null;
  }

  return request("/auth/v1/user", { method: "GET" });
};

const signUp = async (loginId, password) => {
  if (!loginId || !password) {
    throw new Error("ログインIDとパスワードを入力してください。");
  }

  if (!isValidLoginId(loginId)) {
    throw new Error("ログインIDは4〜24文字の英数字、ハイフン、アンダースコアで入力してください。");
  }

  return request("/auth/v1/signup", {
    method: "POST",
    body: JSON.stringify({
      email: loginIdToEmail(loginId),
      password,
      data: { login_id: normalizeLoginId(loginId) }
    })
  });
};

const signIn = async (loginId, password) => {
  if (!loginId || !password) {
    throw new Error("ログインIDとパスワードを入力してください。");
  }

  if (!isValidLoginId(loginId)) {
    throw new Error("ログインIDは4〜24文字の英数字、ハイフン、アンダースコアで入力してください。");
  }

  const session = await request("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: JSON.stringify({ email: loginIdToEmail(loginId), password })
  });

  writeSession(session);
  return session;
};

const signOut = async () => {
  const session = readSession();
  if (session?.access_token) {
    await request("/auth/v1/logout", { method: "POST" });
  }
  writeSession(null);
};

const getCurrentFamily = async () => {
  const user = await getCurrentUser();
  if (!user) {
    return null;
  }

  const memberRows = await request(
    `/rest/v1/family_members?user_id=eq.${user.id}&select=family_id,families(id,name,invite_code)&limit=1`,
    { method: "GET" }
  );

  if (!memberRows.length) {
    return null;
  }

  return memberRows[0].families;
};

const createFamily = async (name) => {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("ログインしてください。");
  }

  if (!name) {
    throw new Error("家族名を入力してください。");
  }

  const inviteCode = createInviteCode();
  const [family] = await request("/rest/v1/families", {
    method: "POST",
    headers: {
      Prefer: "return=representation"
    },
    body: JSON.stringify([{ name, invite_code: inviteCode, created_by: user.id }])
  });

  await request("/rest/v1/family_members", {
    method: "POST",
    headers: {
      Prefer: "return=representation"
    },
    body: JSON.stringify([{ family_id: family.id, user_id: user.id, role: "owner" }])
  });

  return family;
};

const joinFamily = async (inviteCode) => {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("ログインしてください。");
  }

  const families = await request(
    `/rest/v1/families?invite_code=eq.${inviteCode}&select=id,name,invite_code&limit=1`,
    { method: "GET" }
  );

  if (!families.length) {
    throw new Error("招待コードが見つかりません。");
  }

  await request("/rest/v1/family_members", {
    method: "POST",
    headers: {
      Prefer: "resolution=ignore-duplicates,return=representation"
    },
    body: JSON.stringify([{ family_id: families[0].id, user_id: user.id, role: "member" }])
  });

  return families[0];
};

const getWeekday = (year, month, day) => {
  const names = ["日", "月", "火", "水", "木", "金", "土"];
  return names[new Date(year, month - 1, day).getDay()];
};

const mapEntriesWithBalance = (entries) => {
  let balance = 0;
  return entries.map((entry) => {
    balance = balance - Number(entry.expense) + Number(entry.income);
    return {
      ...entry,
      weekday: getWeekday(entry.entry_year, entry.entry_month, entry.entry_day),
      balance
    };
  });
};

const getMonthEntries = async (year, month) => {
  const family = await getCurrentFamily();
  if (!family) {
    throw new Error("家族グループが未設定です。");
  }

  const entries = await request(
    `/rest/v1/ledger_entries?family_id=eq.${family.id}&entry_year=eq.${year}&entry_month=eq.${month}&select=id,entry_year,entry_month,entry_day,expense,income,memo,created_by,created_at&order=entry_day.asc,created_at.asc`,
    { method: "GET" }
  );

  return {
    family,
    items: mapEntriesWithBalance(
      entries.map((entry) => ({
        id: entry.id,
        day: entry.entry_day,
        entry_year: entry.entry_year,
        entry_month: entry.entry_month,
        expense: Number(entry.expense),
        income: Number(entry.income),
        memo: entry.memo
      }))
    )
  };
};

const saveEntry = async (payload, method) => {
  const family = await getCurrentFamily();
  const user = await getCurrentUser();

  if (!family || !user) {
    throw new Error("ログインと家族グループ設定が必要です。");
  }

  if (!payload.day || !payload.memo) {
    throw new Error("日付とメモを入力してください。");
  }

  if (payload.expense <= 0 && payload.income <= 0) {
    throw new Error("使った金額か増えた金額のどちらかを入力してください。");
  }

  const entryBody = {
    family_id: family.id,
    entry_year: payload.year,
    entry_month: payload.month,
    entry_day: payload.day,
    expense: payload.expense,
    income: payload.income,
    memo: payload.memo,
    created_by: user.id
  };

  if (method === "POST") {
    await request("/rest/v1/ledger_entries", {
      method: "POST",
      headers: {
        Prefer: "return=representation"
      },
      body: JSON.stringify([entryBody])
    });
  } else {
    await request(`/rest/v1/ledger_entries?id=eq.${payload.id}`, {
      method: "PATCH",
      headers: {
        Prefer: "return=representation"
      },
      body: JSON.stringify(entryBody)
    });
  }

  return getMonthEntries(payload.year, payload.month);
};

const createEntry = (payload) => saveEntry(payload, "POST");
const updateEntry = (payload) => saveEntry(payload, "PATCH");

const deleteEntry = async ({ id, year, month }) => {
  await request(`/rest/v1/ledger_entries?id=eq.${id}`, {
    method: "DELETE"
  });

  return getMonthEntries(year, month);
};

window.supabaseApi = {
  signUp,
  signIn,
  signOut,
  getCurrentUser,
  getCurrentFamily,
  createFamily,
  joinFamily,
  getMonthEntries,
  createEntry,
  updateEntry,
  deleteEntry
};
