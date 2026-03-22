const authStatus = document.getElementById("auth-status");
const authPanel = document.getElementById("auth-panel");
const familyPanel = document.getElementById("family-panel");
const familyStatus = document.getElementById("family-status");
const familyEmpty = document.getElementById("family-empty");
const familyReady = document.getElementById("family-ready");
const familyNameValue = document.getElementById("family-name-value");
const inviteCodeValue = document.getElementById("invite-code-value");
const authForm = document.getElementById("auth-form");
const signupButton = document.getElementById("signup-button");
const createFamilyForm = document.getElementById("create-family-form");
const joinFamilyForm = document.getElementById("join-family-form");
const monthForm = document.getElementById("month-form");
const logoutButton = document.getElementById("logout-button");

const setStatus = (element, message, isError = false) => {
  element.textContent = message;
  element.classList.toggle("status-error", isError);
};

const renderFamily = async () => {
  try {
    const family = await window.supabaseApi.getCurrentFamily();

    if (!family) {
      familyEmpty.hidden = false;
      familyReady.hidden = true;
      setStatus(familyStatus, "家族グループが未設定です。新規作成または招待コードで参加してください。");
      return;
    }

    familyEmpty.hidden = true;
    familyReady.hidden = false;
    familyNameValue.textContent = family.name;
    inviteCodeValue.textContent = family.invite_code;
    setStatus(familyStatus, `${family.name} に参加しています。`);
  } catch (error) {
    setStatus(familyStatus, error.message, true);
  }
};

const renderSession = async () => {
  try {
    const user = await window.supabaseApi.getCurrentUser();

    if (!user) {
      authPanel.hidden = false;
      familyPanel.hidden = true;
      setStatus(authStatus, "ログインしてください。");
      return;
    }

    authPanel.hidden = true;
    familyPanel.hidden = false;
    setStatus(authStatus, `${user.email} でログイン中です。`);
    await renderFamily();
  } catch (error) {
    setStatus(authStatus, error.message, true);
  }
};

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const formData = new FormData(authForm);
  const loginId = String(formData.get("loginId")).trim();
  const password = String(formData.get("password"));

  try {
    setStatus(authStatus, "ログインしています...");
    await window.supabaseApi.signIn(loginId, password);
    authForm.reset();
    await renderSession();
  } catch (error) {
    setStatus(authStatus, error.message, true);
  }
});

signupButton.addEventListener("click", async () => {
  const formData = new FormData(authForm);
  const loginId = String(formData.get("loginId")).trim();
  const password = String(formData.get("password"));

  try {
    setStatus(authStatus, "新規登録しています...");
    await window.supabaseApi.signUp(loginId, password);
    setStatus(authStatus, "新規登録しました。確認設定がある場合は確認後にログインしてください。");
  } catch (error) {
    setStatus(authStatus, error.message, true);
  }
});

createFamilyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(createFamilyForm);

  try {
    setStatus(familyStatus, "家族グループを作成しています...");
    await window.supabaseApi.createFamily(String(formData.get("familyName")).trim());
    createFamilyForm.reset();
    await renderFamily();
  } catch (error) {
    setStatus(familyStatus, error.message, true);
  }
});

joinFamilyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(joinFamilyForm);

  try {
    setStatus(familyStatus, "家族グループへ参加しています...");
    await window.supabaseApi.joinFamily(String(formData.get("inviteCode")).trim().toUpperCase());
    joinFamilyForm.reset();
    await renderFamily();
  } catch (error) {
    setStatus(familyStatus, error.message, true);
  }
});

monthForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  try {
    const family = await window.supabaseApi.getCurrentFamily();
    if (!family) {
      throw new Error("先に家族グループへ参加してください。");
    }

    const formData = new FormData(monthForm);
    const targetUrl = new URL("./list.html", window.location.href);
    targetUrl.searchParams.set("year", String(formData.get("year")));
    targetUrl.searchParams.set("month", String(formData.get("month")));
    window.location.href = targetUrl.toString();
  } catch (error) {
    setStatus(familyStatus, error.message, true);
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await window.supabaseApi.signOut();
    await renderSession();
  } catch (error) {
    setStatus(authStatus, error.message, true);
  }
});

renderSession();
