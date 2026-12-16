import { LoginForm } from "@/components/login-form";

export default function Page() {
  return (
    <main className="flex flex-1 items-start justify-center py-10">
      <div className="w-full max-w-sm">
        <LoginForm />
      </div>
    </main>
  );
}
