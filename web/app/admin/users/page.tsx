import UserTable from "../../../features/admin/UserTable";

const mainStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "2rem",
  padding: "4rem 3rem",
} as const;

const cardStyle = {
  display: "flex",
  flexDirection: "column",
  gap: "0.75rem",
  padding: "2.5rem",
  borderRadius: "24px",
  backgroundColor: "#ffffff",
  boxShadow: "0 18px 48px rgba(15, 23, 42, 0.08)",
} as const;

export default function AdminUsersPage() {
  return (
    <main style={mainStyle}>
      <section style={cardStyle}>
        <h1 style={{ margin: 0, fontSize: "1.75rem", fontWeight: 600 }}>Пользователи / Роли / Департаменты</h1>
        <p style={{ margin: 0, color: "#4b5563" }}>
          Управляйте пользователями: назначайте роли, меняйте департаменты, создавайте и удаляйте записи.
        </p>
      </section>

      <section style={cardStyle}>
        <UserTable />
      </section>
    </main>
  );
}
