export default function LoginPage() {
  return (
    <main style={{ display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center" }}>
      <section
        style={{
          width: "100%",
          maxWidth: "420px",
          padding: "3rem 2.5rem",
          borderRadius: "24px",
          backgroundColor: "#ffffff",
          boxShadow: "0 18px 48px rgba(15, 23, 42, 0.12)",
          display: "flex",
          flexDirection: "column",
          gap: "2rem",
        }}
      >
        <header style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <h1 style={{ margin: 0, fontSize: "1.75rem", fontWeight: 600 }}>Qyzmet AI</h1>
          <p style={{ margin: 0, fontSize: "1rem", color: "#4b5563" }}>
            Войдите с паролем или через ЭЦП/Aitu, чтобы продолжить работу.
          </p>
        </header>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <button
            type="button"
            style={{
              padding: "0.875rem",
              borderRadius: "16px",
              border: "none",
              backgroundColor: "#1f2937",
              color: "#ffffff",
              fontSize: "1rem",
              fontWeight: 600,
              cursor: "not-allowed",
            }}
          >
            Пароль
          </button>
          <button
            type="button"
            style={{
              padding: "0.875rem",
              borderRadius: "16px",
              border: "1px solid #1f2937",
              backgroundColor: "transparent",
              color: "#1f2937",
              fontSize: "1rem",
              fontWeight: 600,
              cursor: "not-allowed",
            }}
          >
            ЭЦП / Aitu
          </button>
        </div>
        <footer style={{ fontSize: "0.875rem", color: "#6b7280" }}>
          Доступ ограничен сотрудниками госорганов. Поддержка: support@qyzmet.example.
        </footer>
      </section>
    </main>
  );
}
