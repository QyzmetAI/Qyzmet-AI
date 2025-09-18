import { AuthForm } from "../../components/AuthForm";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-surface via-surface-subtle to-white px-4 py-16">
      <section className="w-full max-w-content-md rounded-3xl bg-white p-8 shadow-lg ring-1 ring-border-subtle sm:p-10">
        <AuthForm />
      </section>
    </main>
  );
}
