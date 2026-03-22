const DB_NAME = "kakeibo-db";
const DB_VERSION = 1;
const STORE_NAME = "entries";
const DEFAULT_OPENING_BALANCE = 100000;

const defaultEntries = [
  { year: 2026, month: 3, day: 1, expense: 1800, income: 0, memo: "\u30b9\u30fc\u30d1\u30fc\u3067\u98df\u6750\u3092\u8cfc\u5165" },
  { year: 2026, month: 3, day: 3, expense: 720, income: 0, memo: "\u99c5\u524d\u30ab\u30d5\u30a7" },
  { year: 2026, month: 3, day: 7, expense: 5400, income: 0, memo: "\u65e5\u7528\u54c1\u307e\u3068\u3081\u8cb7\u3044" },
  { year: 2026, month: 3, day: 12, expense: 1280, income: 0, memo: "\u30e9\u30f3\u30c1\u4ee3" },
  { year: 2026, month: 3, day: 18, expense: 9600, income: 0, memo: "\u96fb\u6c17\u30fb\u30ac\u30b9\u652f\u6255\u3044" },
  { year: 2026, month: 3, day: 24, expense: 2500, income: 0, memo: "\u66f8\u7c4d\u8cfc\u5165" },
  { year: 2026, month: 3, day: 29, expense: 4300, income: 0, memo: "\u5916\u98df" },
  { year: 2026, month: 4, day: 2, expense: 1200, income: 0, memo: "\u30c9\u30e9\u30c3\u30b0\u30b9\u30c8\u30a2" },
  { year: 2026, month: 4, day: 10, expense: 3200, income: 0, memo: "\u5b9a\u671f\u5238\u30c1\u30e3\u30fc\u30b8" }
];

const createId = () => `entry-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const getWeekday = (year, month, day) => {
  const names = [
    "\u65e5",
    "\u6708",
    "\u706b",
    "\u6c34",
    "\u6728",
    "\u91d1",
    "\u571f"
  ];
  return names[new Date(year, month - 1, day).getDay()];
};

const validateEntry = ({ day, memo, expense, income }) => {
  if (!day || !memo) {
    throw new Error("\u5165\u529b\u9805\u76ee\u3092\u3059\u3079\u3066\u8a2d\u5b9a\u3057\u3066\u304f\u3060\u3055\u3044\u3002");
  }

  if (day < 1 || day > 31) {
    throw new Error("\u65e5\u4ed8\u306f1\u304b\u308931\u306e\u7bc4\u56f2\u3067\u5165\u529b\u3057\u3066\u304f\u3060\u3055\u3044\u3002");
  }

  if (expense <= 0 && income <= 0) {
    throw new Error("\u4f7f\u3063\u305f\u91d1\u984d\u304b\u5897\u3048\u305f\u91d1\u984d\u306e\u3069\u3061\u3089\u304b\u3092\u5165\u529b\u3057\u3066\u304f\u3060\u3055\u3044\u3002");
  }
};

const openDatabase = () =>
  new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("byYearMonth", ["year", "month"], { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB\u306e\u521d\u671f\u5316\u306b\u5931\u6557\u3057\u307e\u3057\u305f\u3002"));
  });

const withStore = async (mode, callback) => {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    const store = transaction.objectStore(STORE_NAME);

    let callbackResult;
    try {
      callbackResult = callback(store);
    } catch (error) {
      reject(error);
      db.close();
      return;
    }

    transaction.oncomplete = async () => {
      db.close();
      try {
        resolve(await callbackResult);
      } catch (error) {
        reject(error);
      }
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error ?? new Error("IndexedDB\u306e\u66f8\u304d\u8fbc\u307f\u306b\u5931\u6557\u3057\u307e\u3057\u305f\u3002"));
    };
  });
};

const requestToPromise = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const getAllEntries = async () =>
  withStore("readonly", async (store) => {
    const request = store.getAll();
    return requestToPromise(request);
  });

const seedIfEmpty = async () => {
  const entries = await getAllEntries();

  if (entries.length > 0) {
    return;
  }

  await withStore("readwrite", (store) => {
    defaultEntries.forEach((entry) => {
      store.put({
        id: createId(),
        year: entry.year,
        month: entry.month,
        day: entry.day,
        weekday: getWeekday(entry.year, entry.month, entry.day),
        expense: entry.expense,
        income: entry.income,
        balance: 0,
        memo: entry.memo
      });
    });
  });
};

const sortEntries = (items) =>
  [...items].sort((left, right) => left.day - right.day || left.id.localeCompare(right.id));

const buildMonthItems = async (year, month) => {
  const entries = await getAllEntries();
  const monthEntries = sortEntries(
    entries.filter((item) => Number(item.year) === year && Number(item.month) === month)
  );

  let balance = DEFAULT_OPENING_BALANCE;
  return monthEntries.map((item) => {
    balance = balance - Number(item.expense) + Number(item.income);
    return {
      ...item,
      weekday: getWeekday(year, month, Number(item.day)),
      balance
    };
  });
};

const getMonth = async (year, month) => {
  await seedIfEmpty();
  return {
    year,
    month,
    items: await buildMonthItems(year, month)
  };
};

const createEntry = async ({ year, month, day, expense, income, memo }) => {
  validateEntry({ day, memo, expense, income });

  await seedIfEmpty();
  await withStore("readwrite", (store) => {
    store.put({
      id: createId(),
      year,
      month,
      day,
      weekday: getWeekday(year, month, day),
      expense,
      income,
      balance: 0,
      memo
    });
  });

  return getMonth(year, month);
};

const updateEntry = async ({ id, year, month, day, expense, income, memo }) => {
  validateEntry({ day, memo, expense, income });

  await seedIfEmpty();
  const entries = await getAllEntries();
  const target = entries.find((item) => item.id === id);

  if (!target) {
    throw new Error("\u7de8\u96c6\u5bfe\u8c61\u306e\u30c7\u30fc\u30bf\u304c\u898b\u3064\u304b\u308a\u307e\u305b\u3093\u3002");
  }

  await withStore("readwrite", (store) => {
    store.put({
      ...target,
      year,
      month,
      day,
      weekday: getWeekday(year, month, day),
      expense,
      income,
      memo
    });
  });

  return getMonth(year, month);
};

const deleteEntry = async ({ id, year, month }) => {
  await seedIfEmpty();
  const entries = await getAllEntries();
  const target = entries.find((item) => item.id === id);

  if (!target) {
    throw new Error("\u524a\u9664\u5bfe\u8c61\u306e\u30c7\u30fc\u30bf\u304c\u898b\u3064\u304b\u308a\u307e\u305b\u3093\u3002");
  }

  await withStore("readwrite", (store) => {
    store.delete(id);
  });

  return getMonth(year, month);
};

window.householdApi = {
  getMonth,
  createEntry,
  updateEntry,
  deleteEntry
};
