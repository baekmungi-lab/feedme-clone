import { SignUpForm } from "@/components/sign-up-form";

export default function Page() {
  return (
    <main className="flex flex-1 items-start justify-center py-10">
      <div className="w-full max-w-sm">
        <SignUpForm />
      </div>
    </main>
  );
}
