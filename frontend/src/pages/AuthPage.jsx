import { useState, useRef, useEffect } from "react";
import { api } from "../utils/viewHelpers";
import { GraduationCap, BookOpen, ShieldCheck, ArrowRight, CheckCircle2 } from "lucide-react";
import { fallbackCatalog } from "../utils/catalogData";
import BrandMark from "../components/BrandMark";

export default function AuthPage({ onDone, notice }) {
  const [mode, setMode] = useState("login");
  const [role, setRole] = useState("student");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    teacherRegistrationCode: ""
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [demoRole, setDemoRole] = useState("");
  const authRequest = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    api("/auth/demo-accounts", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted && data?.enabled) setDemoAccounts(data.accounts || []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const finishLogin = async (payload, loginMode, demo = false) => {
    const data = await api(loginMode === "login" ? "/auth/login" : "/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    await onDone(
      data.user,
      data.token,
      loginMode,
      data.needsInterestSelection,
      demo ? data.user.role : ""
    );
  };

  const enterDemo = async (selectedRole) => {
    if (authRequest.current) return;
    authRequest.current = true;
    setError("");
    setSubmitting(true);
    setDemoRole(selectedRole);
    try {
      const credentials = await api(`/auth/demo-accounts/${selectedRole}`, { method: "POST" });
      setMode("login");
      setForm((current) => ({
        ...current,
        email: credentials.email,
        password: credentials.password,
        teacherRegistrationCode: ""
      }));
      await finishLogin(
        { email: credentials.email, password: credentials.password },
        "login",
        true
      );
    } catch (err) {
      setError(err?.message || "演示登录失败，请稍后重试。");
    } finally {
      authRequest.current = false;
      setSubmitting(false);
      setDemoRole("");
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (authRequest.current) return;
    authRequest.current = true;
    setError("");
    setSubmitting(true);
    try {
      const payload =
        mode === "login"
          ? { email: form.email, password: form.password }
          : {
              name: form.name,
              email: form.email,
              password: form.password,
              role,
              ...(role === "teacher"
                ? { teacherRegistrationCode: form.teacherRegistrationCode.trim() }
                : {})
            };
      await finishLogin(payload, mode);
    } catch (err) {
      setError(err?.message || "登录请求失败，请稍后重试");
    } finally {
      authRequest.current = false;
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-hero">
        <div className="auth-hero-constellation" aria-hidden="true">
          <svg viewBox="0 0 800 620" preserveAspectRatio="xMidYMid slice" focusable="false">
            <defs>
              <pattern id="authGrid" width="44" height="44" patternUnits="userSpaceOnUse">
                <circle cx="2" cy="2" r="1.1" fill="rgba(148,184,255,0.2)" />
              </pattern>
            </defs>
            <rect width="800" height="620" fill="url(#authGrid)" />
            <g className="auth-constellation-edges">
              <line x1="180" y1="150" x2="360" y2="115" />
              <line x1="360" y1="115" x2="545" y2="180" />
              <line x1="360" y1="115" x2="420" y2="270" />
              <line x1="180" y1="150" x2="245" y2="305" />
              <line x1="245" y1="305" x2="420" y2="270" />
              <line x1="420" y1="270" x2="625" y2="310" />
              <line x1="545" y1="180" x2="625" y2="310" />
              <line x1="545" y1="180" x2="680" y2="105" />
            </g>
            <g className="auth-constellation-nodes">
              <circle cx="180" cy="150" r="6" />
              <circle cx="360" cy="115" r="8" className="is-accent" />
              <circle cx="545" cy="180" r="7" />
              <circle cx="680" cy="105" r="5" />
              <circle cx="245" cy="305" r="6" />
              <circle cx="420" cy="270" r="11" className="is-core" />
              <circle cx="625" cy="310" r="6" />
            </g>
            <g className="auth-constellation-labels">
              <rect x="316" y="72" width="88" height="28" rx="14" />
              <text x="360" y="91">专业图谱</text>
              <rect x="502" y="138" width="86" height="28" rx="14" />
              <text x="545" y="157">智能规划</text>
              <rect x="135" y="108" width="90" height="28" rx="14" />
              <text x="180" y="127">课程体系</text>
              <rect x="582" y="328" width="86" height="28" rx="14" />
              <text x="625" y="347">学情洞察</text>
            </g>
          </svg>
        </div>
        <div className="hero-copy">
          <span className="eyebrow">ZHIDU LEARNING · 智慧学习平台</span>
          <h1>
            让每一次学习
            <br />
            都有清晰的方向
          </h1>
          <p className="auth-hero-sub">
            融合结构化课程、专业知识图谱与个性化路径规划，伴随每一次练习与复盘。
          </p>
          <div className="auth-proof" aria-label="平台能力">
            <span>
              <b>6</b> 大学习领域
            </span>
            <span>
              <b>100+</b> 知识节点
            </span>
            <span>
              <b>持续</b> 记录进度
            </span>
          </div>
        </div>
      </section>
      <section className="auth-panel">
        <div className="auth-panel-head">
          <BrandMark />
          <div>
            <span className="eyebrow">欢迎回来</span>
            <h2>{mode === "login" ? "登录学习空间" : "创建你的学习空间"}</h2>
          </div>
        </div>
        <div className="segmented">
          <button
            disabled={submitting}
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            登录
          </button>
          <button
            disabled={submitting}
            className={mode === "register" ? "active" : ""}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            注册
          </button>
        </div>
        <form onSubmit={submit}>
          {mode === "register" && (
            <label className="field-label">
              <span>姓名</span>
              <input
                placeholder="请输入姓名"
                value={form.name}
                disabled={submitting}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </label>
          )}
          <label className="field-label">
            <span>邮箱</span>
            <input
              type="email"
              placeholder="name@example.com"
              value={form.email}
              autoComplete="username"
              disabled={submitting}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </label>
          <label className="field-label">
            <span>密码</span>
            <input
              type="password"
              placeholder="请输入密码"
              value={form.password}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              disabled={submitting}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
          </label>
          {mode === "register" && (
            <div className="role-field">
              <span>使用身份</span>
              <div className="role-picker">
                <button
                  type="button"
                  disabled={submitting}
                  className={role === "student" ? "active" : ""}
                  onClick={() => setRole("student")}
                >
                  学生
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  className={role === "teacher" ? "active" : ""}
                  onClick={() => setRole("teacher")}
                >
                  教师
                </button>
              </div>
            </div>
          )}
          {mode === "register" && role === "teacher" && (
            <label className="field-label">
              <span>教师注册码</span>
              <input
                type="password"
                autoComplete="off"
                disabled={submitting}
                placeholder="请输入教师注册码"
                value={form.teacherRegistrationCode}
                onChange={(event) =>
                  setForm({ ...form, teacherRegistrationCode: event.target.value })
                }
                required
              />
            </label>
          )}
          {(error || notice) && (
            <p className="error" role="alert">
              {error || notice}
            </p>
          )}
          <button className="primary-btn" data-action="primary" type="submit" disabled={submitting}>
            {submitting ? "正在提交..." : mode === "login" ? "登录系统" : "创建账号"}
            <ArrowRight size={18} />
          </button>
        </form>
        {mode === "login" && demoAccounts.length > 0 && (
          <details className="demo-login">
            <summary>查看演示</summary>
            <section aria-label="演示账号登录">
              <div className="demo-login-options">
                {demoAccounts.map((account) => {
                  const identity = account.id || account.role;
                  const Icon =
                    account.role === "student"
                      ? GraduationCap
                      : account.role === "teacher"
                        ? BookOpen
                        : ShieldCheck;
                  return (
                    <button
                      type="button"
                      key={identity}
                      disabled={submitting}
                      onClick={() => enterDemo(identity)}
                      aria-label={account.label}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <strong>
                        {submitting && demoRole === identity ? "登录中…" : account.label}
                      </strong>
                      <small>
                        {account.description ||
                          (account.role === "student"
                            ? "学习与练习"
                            : account.role === "teacher"
                              ? "课程工作台"
                              : "管理控制台")}
                      </small>
                    </button>
                  );
                })}
              </div>
              <p aria-live="polite">
                {demoRole ? "正在自动填写并登录演示账号…" : "点击后自动填写账号和密码，并直接登录。"}
              </p>
            </section>
          </details>
        )}
      </section>
    </main>
  );
}

export function InterestSetupPage({ selected, catalogSubjects, onSave, logout }) {
  const [items, setItems] = useState(() =>
    [...new Set(Array.isArray(selected) ? selected : [])].slice(0, 3)
  );
  const catalog = catalogSubjects.length ? catalogSubjects : fallbackCatalog;
  const toggle = (subject) =>
    setItems((prev) => {
      if (prev.includes(subject)) return prev.filter((item) => item !== subject);
      return prev.length >= 3 ? prev : [...prev, subject];
    });
  return (
    <main className="preference-page-react">
      <div className="preference-top-react">
        <div className="page-title">
          <span className="eyebrow">首次兴趣选择</span>
          <h2>选择你感兴趣的学习方向</h2>
          <p>选择 1–3 个学习方向</p>
        </div>
        <button className="preference-logout-react" onClick={logout}>
          退出登录
        </button>
      </div>
      <div className="subject-grid">
        {catalog.map((subject) => (
          <button
            className={items.includes(subject.name) ? "subject-card active" : "subject-card"}
            key={subject.name}
            onClick={() => toggle(subject.name)}
          >
            <CheckCircle2 size={22} />
            <strong>{subject.name}</strong>
            <span>
              {(subject.nodes || [])
                .slice(0, 3)
                .map((node) => node.title)
                .join(" / ")}
            </span>
          </button>
        ))}
      </div>
      <button
        className="primary-btn floating-save-react"
        data-action="primary"
        disabled={!items.length}
        onClick={() => onSave(items)}
      >
        保存选择，进入学习空间
      </button>
    </main>
  );
}
